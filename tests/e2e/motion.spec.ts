// The arrival never hides what it brings (docs/notes/ui.md § motion):
// frozen on the first painted frame, every warning and every control is
// there, and nothing plays past a second. Each page freezes its
// animations before the app's first paint can advance them.
import { expect, test, type Page } from '@playwright/test';
import { settle, watchPage } from './invariants';
import { STATES } from './states.mjs';

declare global {
  interface Window {
    __frozen: boolean;
  }
}

const path = (name: string): string => {
  const found = STATES.find((s) => s.name === name);
  if (!found) throw new Error(`no smoke state ${name}`);
  return found.path;
};

// Freeze on the first frame: every animation is paused at time zero, its
// delay still ahead of it (a delayed one shows its from-keyframe).
async function freeze(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__frozen = true;
    const hold = (): void => {
      if (!window.__frozen) return;
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = 0;
      }
    };
    new MutationObserver(hold).observe(document, { subtree: true, childList: true, attributes: true });
    document.addEventListener('animationstart', hold, true);
  });
}

interface Seen {
  what: string;
  opacity: number;
  scale: number;
  masked: boolean;
  delayed: boolean;
}

// What can be seen of each element now: its opacity through every
// ancestor, the smallest scale on the way, a clip or mask, and whether
// an animation on it or around it has yet to start.
async function look(page: Page, selector: string): Promise<Seen[]> {
  return page.evaluate((sel) => {
    const rows: Array<{ what: string; opacity: number; scale: number; masked: boolean; delayed: boolean }> = [];
    for (const target of document.querySelectorAll<HTMLElement>(sel)) {
      if (target.getClientRects().length === 0) continue;
      let opacity = 1;
      let scale = 1;
      let masked = false;
      let delayed = false;
      for (let e: Element | null = target; e; e = e.parentElement) {
        const cs = getComputedStyle(e);
        opacity *= parseFloat(cs.opacity);
        if (cs.transform !== 'none') scale = Math.min(scale, new DOMMatrix(cs.transform).a);
        if (cs.clipPath !== 'none' || cs.maskImage !== 'none' || cs.visibility !== 'visible') masked = true;
        for (const a of e.getAnimations()) if ((a.effect?.getTiming().delay ?? 0) > 0) delayed = true;
      }
      rows.push({
        what: `${target.tagName.toLowerCase()}.${target.getAttribute('class') ?? ''} ${(target.textContent ?? '').trim().slice(0, 30)}`,
        opacity,
        scale,
        masked,
        delayed,
      });
    }
    return rows;
  }, selector);
}

const WARNINGS =
  '.answer--danger, .answer--danger *, .answer--warn, .answer--warn *, .stick .answer__seal, ' +
  '.ledger-row:is([data-tone="warn"], [data-tone="danger"]) :is(.glyph, dd, dd *), .ledger-row--danger-value dd';
const CONTROLS = 'a[href], button, input, [tabindex], h1[tabindex]';

async function expectSeen(page: Page, warnings: boolean): Promise<void> {
  const found = await look(page, WARNINGS);
  if (warnings) expect(found.length, 'a warning on the page').toBeGreaterThan(0);
  for (const s of found) {
    expect.soft(s, s.what).toMatchObject({ opacity: 1, masked: false, delayed: false });
    expect.soft(s.scale, `${s.what}: never shrunk away`).toBeGreaterThanOrEqual(0.95);
  }
  const controls = await look(page, CONTROLS);
  expect(controls.length, 'a control on the page').toBeGreaterThan(0);
  for (const s of controls) expect.soft(s, s.what).toMatchObject({ opacity: 1, masked: false });
}

// A warn band's tint is on it from the start: nothing in the page's own
// colour lies over it.
async function expectTint(page: Page): Promise<void> {
  const cover = await page.locator('.answer--warn').first().evaluate((band) => {
    const c = document.createElement('canvas').getContext('2d')!;
    const px = (layers: string[]): number[] => {
      c.clearRect(0, 0, 1, 1);
      for (const l of layers) {
        c.fillStyle = l;
        c.fillRect(0, 0, 1, 1);
      }
      return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const paper = getComputedStyle(document.body).backgroundColor;
    const tint = getComputedStyle(band).backgroundColor;
    const before = getComputedStyle(band, '::before');
    const over = before.content === 'none' ? 'transparent' : before.backgroundColor;
    const off = (a: number[], b: number[]): number => a.reduce((n, v, i) => n + Math.abs(v - b[i]!), 0);
    return { rest: off(px([paper, tint]), px([paper])), now: off(px([paper, tint, over]), px([paper])) };
  });
  expect(cover.rest).toBeGreaterThan(0);
  expect(cover.now, 'the band is at least as tinted as at rest').toBeGreaterThanOrEqual(cover.rest);
}

const last = (page: Page): Promise<number> =>
  page.evaluate(() =>
    Math.max(
      0,
      ...document
        .getAnimations()
        .map((a) => a.effect?.getComputedTiming())
        .filter((t) => t !== undefined && t.iterations !== Infinity)
        .map((t) => Number(t!.endTime)),
    ),
  );

// Moves every paused animation to the same moment.
const seek = (page: Page, ms: number): Promise<void> =>
  page.evaluate((t) => {
    window.__frozen = false;
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = t;
    }
  }, ms);

const FRAMES = [0, 20, 40, 80, 120, 180, 240, 300, 400];

// Every tab, seal and control that has room at rest (its focus outline
// included: 2 px at an offset of 2) keeps it inside the scroll container
// on every frame of the move.
async function expectUnclipped(page: Page, move: string): Promise<void> {
  const measure = (): Promise<Array<{ what: string; room: number }>> =>
    page.evaluate(() => {
      const box = document.querySelector('main#app')!.getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('[role="tab"], .answer__seal, a[href], button, input, h1[tabindex]')]
        .filter((e) => e.closest('main#app') && e.getClientRects().length > 0)
        .map((e) => {
          const r = e.getBoundingClientRect();
          const ring = e.matches('.answer__seal') ? 0 : 4;
          return {
            what: `${e.tagName.toLowerCase()}.${e.getAttribute('class') ?? ''} ${(e.textContent ?? '').trim().slice(0, 30)}`,
            room: Math.min(r.left - ring - box.left, box.right - r.right - ring),
          };
        });
    });
  const frames: Array<Array<{ what: string; room: number }>> = [];
  for (const t of FRAMES) {
    await seek(page, t);
    frames.push(await measure());
  }
  await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  const rest = await measure();
  expect(rest.length, 'something to clip').toBeGreaterThan(0);
  for (const [i, frame] of frames.entries()) {
    expect(frame.length).toBe(rest.length);
    const clipped = frame.filter((s, n) => rest[n]!.room >= 0 && s.room < -0.5);
    expect.soft(clipped, `${move} at ${FRAMES[i]} ms`).toEqual([]);
  }
  await page.evaluate(() => {
    window.__frozen = true;
  });
}

test('320 px: no tab, seal or focus outline is clipped by a move sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await freeze(page);
  await page.goto(path('equinor-usd'));
  await expect(page.locator('main#app.reveal')).toHaveAttribute('data-state', 'result');
  await expectUnclipped(page, 'arrival');
  for (const [tab, from] of [['enheter', 'next'], ['personer', 'prev']] as const) {
    await page.evaluate((id) => document.getElementById(`tab-${id}`)!.click(), tab);
    await expect(page.locator(`#panel-${tab}`)).toHaveAttribute('data-enter', from);
    await expectUnclipped(page, `tab ${tab}`);
  }
  await page.evaluate(() => document.querySelector<HTMLElement>('#panel-personer button.entity-row')!.click());
  await expect(page.locator('main#app.reveal[data-nav="forward"]')).toHaveAttribute('data-state', 'result');
  await expectUnclipped(page, 'drill-in');
  await page.evaluate(() => document.getElementById('back')!.click());
  await expect(page.locator('main#app.reveal[data-nav="back"]')).toHaveAttribute('data-state', 'result');
  await expectUnclipped(page, 'back');
  await page.evaluate(() => history.forward());
  await expect(page.locator('main#app.reveal[data-nav="forward"]')).toHaveAttribute('data-state', 'result');
  await expectUnclipped(page, 'forward');
});

// The lowest contrast of each small note in a warning band, over the
// band's tint and whatever coat lies on it on any frame of the arrival.
async function noteContrast(page: Page): Promise<Array<{ what: string; ratio: number }>> {
  const worst = new Map<string, number>();
  for (const t of FRAMES) {
    await seek(page, t);
    const seen = await page.locator('.answer--warn').first().evaluate((band) => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const paint = (layers: Array<[string, number]>): number => {
        c.clearRect(0, 0, 1, 1);
        for (const [fill, alpha] of layers) {
          c.globalAlpha = alpha;
          c.fillStyle = fill;
          c.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const before = getComputedStyle(band, '::before');
      const under: Array<[string, number]> = [
        [getComputedStyle(document.body).backgroundColor, 1],
        [getComputedStyle(band).backgroundColor, 1],
      ];
      if (before.content !== 'none') under.push([before.backgroundColor, parseFloat(before.opacity)]);
      const back = paint(under);
      return [...band.querySelectorAll<HTMLElement>('.answer__note, .answer__note .text-btn')].map((e) => {
        const ink = paint([[getComputedStyle(e).color, 1]]);
        return {
          what: (e.textContent ?? '').trim().slice(0, 40),
          ratio: (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05),
        };
      });
    });
    for (const s of seen) worst.set(s.what, Math.min(s.ratio, worst.get(s.what) ?? Infinity));
  }
  return [...worst].map(([what, ratio]) => ({ what, ratio }));
}

for (const theme of ['light', 'dark'] as const) {
  // Only the popup writes notes in its band.
  test(`a warning band's small notes stay readable on every frame: ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 380, height: 600 });
    await freeze(page);
    // A part that cannot be fetched, and the grant withheld.
    await page.route('**/brreg/**/roller', (route) => route.fulfill({ status: 500 }));
    await page.goto('/popup/popup.html?taburl=https://example.no/?orgnr=935864879&hostaccess=withheld');
    await expect(page.locator('main#app.reveal')).toHaveAttribute('data-state', 'result');
    const notes = await noteContrast(page);
    expect(notes.length, 'both notes in the band').toBeGreaterThanOrEqual(2);
    for (const n of notes) expect.soft(n.ratio, n.what).toBeGreaterThanOrEqual(4.5);
  });
}

const ARRIVALS: Array<{ name: string; width: number; warnings: boolean; warnBand?: boolean }> = [
  { name: 'popup-spoof', width: 380, warnings: true },
  { name: 'popup-konkurs', width: 380, warnings: true },
  { name: 'popup-dnb', width: 380, warnings: false },
  { name: 'konkurs', width: 400, warnings: true },
  { name: 'slettet', width: 400, warnings: true },
  { name: 'paategning', width: 400, warnings: true, warnBand: true },
  { name: 'equinor-usd', width: 400, warnings: false },
];

for (const s of ARRIVALS) {
  test(`arrival: ${s.name}`, async ({ page }) => {
    await page.setViewportSize({ width: s.width, height: 800 });
    await freeze(page);
    await page.goto(path(s.name));
    await expect(page.locator('main#app.reveal')).toHaveAttribute('data-state', 'result');
    // The arrival is still on its first frame, or this proves nothing.
    expect(await last(page)).toBeGreaterThan(0);
    await expectSeen(page, s.warnings);
    if (s.warnBand) await expectTint(page);
    expect(await last(page), 'over within a second').toBeLessThanOrEqual(1000);
  });
}

test('arrival: a tab switch, and a drill-in and the way back', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  await freeze(page);
  await page.goto(path('equinor-usd'));
  await expect(page.locator('main#app.reveal')).toHaveAttribute('data-state', 'result');
  await page.evaluate(() => document.getElementById('tab-personer')!.click());
  await expect(page.locator('#panel-personer')).toHaveAttribute('data-enter', 'next');
  await expectSeen(page, false);
  await page.evaluate(() => document.querySelector<HTMLElement>('#panel-personer button.entity-row')!.click());
  await expect(page.locator('main#app.reveal[data-nav="forward"]')).toHaveAttribute('data-state', 'result');
  await expectSeen(page, false);
  await page.evaluate(() => document.getElementById('back')!.click());
  await expect(page.locator('main#app.reveal[data-nav="back"]')).toHaveAttribute('data-state', 'result');
  await expectSeen(page, false);
});

test('the compact head shows its tone from its first frame', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 500 });
  await freeze(page);
  await page.goto(path('konkurs'));
  await expect(page.locator('main#app.reveal')).toHaveAttribute('data-state', 'result');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.locator('#stick')).toBeVisible();
  expect((await look(page, '#stick .answer__seal')).length).toBe(1);
  await expectSeen(page, true);
  const top = await page.locator('#stick').evaluate((e) => e.getBoundingClientRect().top);
  expect(top, 'not slid in from off the page').toBeGreaterThan(-12);
});

test('welcome: everything is there from the first frame, and over within a second', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await freeze(page);
  await page.goto('/welcome/welcome.html');
  await expect(page.locator('main#app.reveal .example')).toHaveCount(2);
  expect(await last(page)).toBeGreaterThan(0);
  expect(await last(page), 'over within a second').toBeLessThanOrEqual(1000);
  // Examples, not findings: theirs may wait their turn, in plain sight.
  const seen = await look(page, '.example[data-answer="danger"] :is(.answer__seal, .answer--danger, .answer--danger *)');
  expect(seen.length).toBeGreaterThan(0);
  for (const s of seen) expect.soft(s, s.what).toMatchObject({ opacity: 1, masked: false });
  for (const s of await look(page, CONTROLS)) expect.soft(s, s.what).toMatchObject({ opacity: 1, masked: false });
  // While the second card waits its turn it sits as it will rest: no
  // frame or seal held enlarged until the stamp starts.
  const waiting = await page
    .locator('.example[data-answer="danger"]')
    .locator('.answer--danger, .answer__seal, .ledger-row[data-tone="danger"] dt .glyph')
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).transform));
  expect(waiting.length).toBeGreaterThan(0);
  for (const t of waiting) expect.soft(['none', 'matrix(1, 0, 0, 1, 0, 0)']).toContain(t);
});

test('a search opened mid-slide does not replay the slide when it closes', async ({ page }) => {
  const watch = await watchPage(page);
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(path('equinor-usd'));
  await expect(page.locator('main#app')).toHaveAttribute('data-state', 'result');
  await settle(page, watch);
  const replayed = await page.evaluate(async () => {
    const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
    document.getElementById('tab-personer')!.click();
    await frame();
    await frame();
    const search = document.querySelector<HTMLInputElement>('.mast input[type=search]')!;
    search.value = 'kiwi';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await frame();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await frame();
    const panel = document.getElementById('panel-personer')!;
    return { hidden: panel.hidden, enter: panel.dataset.enter, playing: panel.getAnimations().length };
  });
  expect(replayed).toEqual({ hidden: false, enter: undefined, playing: 0 });
});

test('reduced motion: a tab switch leaves nothing to play when motion returns', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(path('equinor-usd'));
  await expect(page.locator('main#app')).toHaveAttribute('data-state', 'result');
  await page.locator('#tab-personer').click();
  await expect(page.locator('#panel-personer')).toBeVisible();
  await expect(page.locator('[role="tabpanel"][data-enter]')).toHaveCount(0);
});

test('reduced motion: a press moves nothing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 400, height: 800 });
  await page.goto(path('equinor-usd'));
  await expect(page.locator('main#app')).toHaveAttribute('data-state', 'result');
  for (const selector of ['#tab-personer', '.konsern']) {
    const el = page.locator(selector).first();
    await el.hover();
    await page.mouse.down();
    const moved = await el.evaluate((e) =>
      [e, ...e.querySelectorAll('*')].map((n) => getComputedStyle(n).transform).filter((t) => t !== 'none'),
    );
    expect.soft(moved, selector).toEqual([]);
    await page.mouse.move(1, 1);
    await page.mouse.up();
  }
});
