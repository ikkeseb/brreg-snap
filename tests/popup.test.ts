// @vitest-environment happy-dom
//
// The popup controller (src/popup/popup.ts) on the popup.html roots,
// with the network and the browser faked: which state it paints, the
// undo actions («Feil bedrift?», «Glem valget», «Tilbake til treffet»),
// the search view over any state, and the toolbar badge gating.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CompanyData } from '../src/lib/company-load.js';
import { deriveKonsern } from '../src/lib/konsern.js';
import type { Enhet, KonsernNode, RollerResponse } from '../src/types/brreg.js';
import { fakeBrowser } from './helpers/fake-browser.js';
import enhetDnb from './fixtures/brreg/enhet-984851006-dnb.json';
import enhetKonkurs from './fixtures/brreg/enhet-915330193-konkurs.json';
import konsernEquinor from './fixtures/brreg/konsernstruktur-923609016-equinor.json';
import rollerKonkurs from './fixtures/brreg/roller-915330193-konkurs.json';

const mocks = vi.hoisted(() => ({
  resolveTabContext: vi.fn(),
  loadCompany: vi.fn(),
  setTrustBadge: vi.fn(async () => {}),
  getRememberedChoice: vi.fn(async () => undefined as unknown),
  forgetHost: vi.fn(async () => {}),
  setPickerChoice: vi.fn(async () => {}),
  rejectChoice: vi.fn(),
  getRecent: vi.fn(async (): Promise<Array<{ orgnr: string; navn: string; ts: number; status?: string }>> => []),
  pushRecent: vi.fn(async () => {}),
  invalidateCache: vi.fn(async () => {}),
  sidebar: { setPanel: vi.fn(), open: vi.fn(), isOpen: vi.fn(async () => false) },
}));

vi.mock('../src/lib/ui/resolve-tab.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/ui/resolve-tab.js')>()),
  resolveTabContext: mocks.resolveTabContext,
}));
vi.mock('../src/lib/company-load.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/company-load.js')>()),
  loadCompany: mocks.loadCompany,
}));
vi.mock('../src/lib/platform/badge.js', () => ({ setTrustBadge: mocks.setTrustBadge }));
vi.mock('../src/lib/hostname-search.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/hostname-search.js')>()),
  getRememberedChoice: mocks.getRememberedChoice,
  forgetHost: mocks.forgetHost,
  setPickerChoice: mocks.setPickerChoice,
}));
vi.mock('../src/lib/ui/reject-flow.js', () => ({ rejectChoice: mocks.rejectChoice }));
vi.mock('../src/lib/ui/recent.js', () => ({ getRecent: mocks.getRecent, pushRecent: mocks.pushRecent }));
vi.mock('../src/lib/brreg.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/brreg.js')>()),
  invalidateCache: mocks.invalidateCache,
}));
vi.mock('../src/lib/platform/sidebar.js', () => ({ sidebar: mocks.sidebar }));

function company(enhet: unknown, roller?: unknown): CompanyData {
  return {
    enhet: enhet as Enhet,
    roller: roller as RollerResponse | undefined,
    regnskap: undefined,
    underenheter: undefined,
    endringer: undefined,
    aarsregnskapYears: undefined,
    konsern: undefined,
    fetchedAt: Date.now(),
  };
}

const DNB_TAB = { id: 7, windowId: 1, url: 'https://www.dnb.no/', title: 'DNB' };

function mountRoots(): void {
  document.body.className = 'app app--popup';
  document.body.dataset.answer = 'loading';
  const live = document.createElement('p');
  live.id = 'live';
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  const mast = document.createElement('header');
  mast.id = 'mast';
  mast.className = 'mast';
  const main = document.createElement('main');
  main.id = 'app';
  main.dataset.state = 'loading';
  const foot = document.createElement('footer');
  foot.id = 'foot';
  foot.className = 'foot';
  document.body.replaceChildren(live, mast, main, foot);
}

const app = () => document.getElementById('app')!;
const state = () => app().dataset.state;
const waitState = (s: string) => vi.waitFor(() => expect(state()).toBe(s));
const byText = (text: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('button, a')].find((el) => el.textContent?.trim() === text);

// Every boot re-imports the popup module cold (`vi.resetModules`), and on a
// loaded machine that first transform has run past Vitest's 5 s default.
vi.setConfig({ testTimeout: 30_000 });

async function boot(tab: unknown = DNB_TAB): Promise<ReturnType<typeof fakeBrowser>> {
  // A fresh controller instance per boot (the module runs init on import).
  vi.resetModules();
  mountRoots();
  const browser = fakeBrowser({ engine: 'chrome' });
  browser.tabs.query.mockResolvedValue([tab]);
  await import('../src/popup/popup.js');
  return browser;
}

beforeEach(() => {
  // mockReset, not mockClear: a queued mockResolvedValueOnce must not
  // leak into the next test.
  for (const m of Object.values(mocks)) if (typeof m === 'function') m.mockReset();
  mocks.setTrustBadge.mockResolvedValue(undefined);
  mocks.forgetHost.mockResolvedValue(undefined);
  mocks.setPickerChoice.mockResolvedValue(undefined);
  mocks.pushRecent.mockResolvedValue(undefined);
  mocks.invalidateCache.mockResolvedValue(undefined);
  mocks.sidebar.isOpen.mockResolvedValue(false);
  mocks.getRememberedChoice.mockResolvedValue(undefined);
  mocks.getRecent.mockResolvedValue([]);
  mocks.resolveTabContext.mockResolvedValue({ orgnr: '984851006', host: 'www.dnb.no', method: 'host-auto' });
  mocks.loadCompany.mockResolvedValue(company(enhetDnb));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

// loadCompany by orgnr, so two companies can be told apart on screen.
function loadByOrgnr(): void {
  mocks.loadCompany.mockImplementation(async (orgnr: string) =>
    orgnr === '915330193' ? company(enhetKonkurs, rollerKonkurs) : company(enhetDnb),
  );
}

describe('popup controller — result', () => {
  it('paints a host-derived ok result with «Feil bedrift?» and clears the badge', async () => {
    await boot();
    await waitState('result');
    expect(document.body.dataset.answer).toBe('ok');
    expect(app().hasAttribute('inert')).toBe(false);
    expect(app().getAttribute('aria-busy')).toBe('false');
    expect(document.querySelector('h1')?.textContent).toBe('DNB BANK ASA');
    expect(document.querySelector('.answer--ok')).not.toBeNull();
    // Roller, regnskap and the konsern tree failed here: the band says so.
    expect(document.querySelector('.answer--ok .answer__note')?.textContent).toBe(
      'Noe kunne ikke hentes: roller, regnskapstall, konsern',
    );
    expect(byText('Feil bedrift?')).toBeDefined();
    expect(byText('Glem valget for dnb.no')).toBeUndefined();
    expect(mocks.loadCompany).toHaveBeenCalledWith('984851006', { konsern: true });
    expect(mocks.setTrustBadge).toHaveBeenCalledWith(7, undefined);
    expect(mocks.pushRecent).toHaveBeenCalledWith('984851006', 'DNB BANK ASA', undefined);
    // The initial load is not user-initiated: focus stays where it was.
    expect(document.activeElement).toBe(document.body);
    // The masthead names the site with the registrable domain in <b>.
    expect(document.querySelector('.mast__site b')?.textContent).toBe('dnb.no');
  });

  it('paints the skeleton under the site\'s masthead while the tab resolves, not a blank strip', async () => {
    const tab = deferred<unknown>();
    mocks.resolveTabContext.mockReturnValueOnce(tab.promise);
    await boot();
    await vi.waitFor(() => expect(mocks.resolveTabContext).toHaveBeenCalled());
    expect(state()).toBe('loading');
    expect(document.querySelector('.mast__site b')?.textContent).toBe('dnb.no');
    expect(app().querySelectorAll('.ledger-row')).toHaveLength(5);
    expect(document.querySelector('.foot')?.textContent).toContain('Henter …');
    await vi.waitFor(() =>
      expect(document.getElementById('live')?.textContent).toBe('Henter fra Brønnøysundregistrene …'),
    );
    tab.resolve({ orgnr: '984851006', host: 'www.dnb.no', method: 'host-auto' });
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe('DNB BANK ASA');
  });

  it('the search view opened over the resolving skeleton keeps the late answer off it; Escape resolves again', async () => {
    const tab = deferred<unknown>();
    mocks.resolveTabContext.mockReturnValueOnce(tab.promise);
    await boot();
    await vi.waitFor(() => expect(state()).toBe('loading'));
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await waitState('empty');
    tab.resolve({ orgnr: '984851006', host: 'www.dnb.no', method: 'host-auto' });
    await new Promise((r) => setTimeout(r, 10));
    expect(state()).toBe('empty');
    expect(mocks.loadCompany).not.toHaveBeenCalled();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await waitState('result');
    expect(mocks.resolveTabContext).toHaveBeenCalledTimes(2);
  });

  it('badges the tab for a danger answer on a host-derived result, and remembers the status', async () => {
    mocks.resolveTabContext.mockResolvedValue({ orgnr: '915330193', host: 'example.no', method: 'url-param' });
    mocks.loadCompany.mockResolvedValue(company(enhetKonkurs, rollerKonkurs));
    await boot({ ...DNB_TAB, url: 'https://example.no/?orgnr=915330193' });
    await waitState('result');
    expect(document.body.dataset.answer).toBe('danger');
    expect(document.querySelector('[role="alert"] .stamp-word')?.textContent).toBe('Konkurs');
    expect(mocks.setTrustBadge).toHaveBeenCalledWith(7, 'danger');
    expect(mocks.pushRecent).toHaveBeenCalledWith('915330193', enhetKonkurs.navn, 'Konkurs');
    // No leaders line under a stamp; the bostyrer is in it.
    expect(document.querySelector('.ident__leaders')).toBeNull();
    expect(document.querySelector('.answer__support')?.textContent).toMatch(/^Bostyrer: /);
  });

  it('a manual pick with a site on screen offers the way back, and never badges', async () => {
    mocks.resolveTabContext.mockResolvedValueOnce({ host: 'www.dnb.no' });
    await boot();
    await waitState('empty');
    expect(document.querySelector('h1')?.textContent).toBe('Fant ikke selskapet bak dnb.no');
    expect(mocks.setTrustBadge).toHaveBeenLastCalledWith(7, undefined);

    // Pick from the search: a manual load.
    mocks.getRecent.mockResolvedValue([{ orgnr: '984851006', navn: 'DNB BANK ASA', ts: 1 }]);
    mocks.resolveTabContext.mockResolvedValueOnce({ host: 'www.dnb.no' });
    await boot();
    await waitState('empty');
    document.querySelector<HTMLButtonElement>('button.recent')!.click();
    await waitState('result');
    expect(mocks.setTrustBadge).toHaveBeenLastCalledWith(7, undefined);
    expect(byText('Feil bedrift?')).toBeUndefined();
    const back = byText('Tilbake til treffet for dnb.no')!;
    expect(back).toBeDefined();
    // A user-initiated transition focuses the result heading.
    expect(document.activeElement).toBe(document.querySelector('h1'));

    mocks.resolveTabContext.mockResolvedValueOnce({ orgnr: '984851006', host: 'www.dnb.no', method: 'host-auto' });
    back.click();
    await vi.waitFor(() => expect(byText('Feil bedrift?')).toBeDefined());
    expect(mocks.resolveTabContext).toHaveBeenCalledTimes(3);
  });

  it('«Glem valget for <site>» forgets the site and resolves it again', async () => {
    mocks.getRememberedChoice.mockResolvedValue({ kind: 'choice', orgnr: '984851006' });
    mocks.resolveTabContext.mockResolvedValue({ orgnr: '984851006', host: 'www.dnb.no', method: 'host-pick' });
    await boot();
    await waitState('result');
    const forget = byText('Glem valget')!;
    expect(forget).toBeDefined();
    mocks.getRememberedChoice.mockResolvedValue(undefined);
    forget.click();
    await vi.waitFor(() => expect(mocks.forgetHost).toHaveBeenCalledWith('www.dnb.no'));
    await vi.waitFor(() => expect(mocks.resolveTabContext).toHaveBeenCalledTimes(2));
    await waitState('result');
    expect(byText('Glem valget')).toBeUndefined();
  });

  it('«Feil bedrift?» records the rejection and shows what is left', async () => {
    mocks.rejectChoice.mockResolvedValue({
      kind: 'picker',
      candidates: [{ ...(enhetKonkurs as Enhet), evidence: 'navn' }],
    });
    await boot();
    await waitState('result');
    byText('Feil bedrift?')!.click();
    await waitState('picker');
    expect(mocks.rejectChoice).toHaveBeenCalledWith('www.dnb.no', ['984851006'], 'DNB', expect.any(Function));
    expect(document.body.dataset.answer).toBe('pick');
    // «Eller søk selv» starts empty: the rows are the search for the name.
    expect(document.querySelector<HTMLInputElement>('.pick-search input')?.value).toBe('');
    const first = document.querySelector<HTMLButtonElement>('button.pick')!;
    expect(document.activeElement).toBe(first);
    expect(mocks.setTrustBadge).toHaveBeenLastCalledWith(7, undefined);

    mocks.loadCompany.mockResolvedValue(company(enhetKonkurs));
    first.click();
    await vi.waitFor(() => expect(mocks.setPickerChoice).toHaveBeenCalledWith('www.dnb.no', '915330193'));
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe(enhetKonkurs.navn);
  });

  it('the picker after «Feil bedrift?» reports no method: the rejected match is gone', async () => {
    mocks.rejectChoice.mockResolvedValue({
      kind: 'picker',
      candidates: [{ ...(enhetKonkurs as Enhet), evidence: 'navn' }],
    });
    await boot();
    await waitState('result');
    byText('Feil bedrift?')!.click();
    await waitState('picker');
    const body = new URL((byText('Rapporter feil treff') as HTMLAnchorElement).href).searchParams.get('body');
    expect(body).toContain('Org.nr vist: (ingen)');
    expect(body).toContain('Funnet via: (ukjent)');
  });

  it('«Ingen av disse» remembers it and lands on the empty state with «Glem valget»', async () => {
    mocks.resolveTabContext.mockResolvedValue({
      host: 'www.nrk.no',
      pickerCandidates: [{ ...(enhetDnb as Enhet), evidence: 'navn' }],
    });
    await boot({ ...DNB_TAB, url: 'https://www.nrk.no/' });
    await waitState('picker');
    mocks.getRememberedChoice.mockResolvedValue({ kind: 'none' });
    document.querySelector<HTMLButtonElement>('button.pick--none')!.click();
    await waitState('empty');
    expect(mocks.setPickerChoice).toHaveBeenCalledWith('www.nrk.no', null);
    expect(document.querySelector('h1')?.textContent).toBe('Du valgte «Ingen av disse» for nrk.no');
    expect(byText('Glem valget for nrk.no')).toBeDefined();
  });
});

describe('popup controller — search view, error, refresh', () => {
  it('the masthead search opens the search view over a result; Escape returns to it', async () => {
    await boot();
    await waitState('result');
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await waitState('empty');
    expect(document.querySelector('h1')?.textContent).toBe('Søk i Brønnøysundregistrene');
    // The head, the placeholder and the hint introduce the field; no
    // sub line repeats the placeholder.
    expect(document.querySelector('.empty > p:not(.hint)')).toBeNull();
    expect(document.querySelector<HTMLInputElement>('main input[type="search"]')?.placeholder).toBe('Navn eller org.nr');
    expect(document.querySelector('.empty .hint')).not.toBeNull();
    expect(document.querySelector('button.back')?.textContent).toBe('Tilbake til DNB BANK ASA');
    expect(document.activeElement).toBe(document.querySelector('input[type="search"]'));
    // No icon while the field itself is on screen.
    expect(document.querySelector('.mast .icon-btn')).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe('DNB BANK ASA');
    // Painted from memory: no second load.
    expect(mocks.loadCompany).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(document.querySelector('.mast .icon-btn'));
  });

  it('a failed load is a calm warn band with «Prøv igjen», and a retry loads again', async () => {
    mocks.loadCompany.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await boot();
    await waitState('error');
    expect(document.body.dataset.answer).toBe('warn');
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(document.querySelector('.answer--warn h2')?.textContent).toBe('Fikk ikke svar fra Brønnøysundregistrene');
    expect(document.querySelector('.context')?.textContent).toBe('Oppslag på org.nr 984 851 006');
    expect(mocks.setTrustBadge).toHaveBeenLastCalledWith(7, undefined);
    // The initial load is not the user's: focus stays where the browser put it.
    expect(document.activeElement).toBe(document.body);
    byText('Prøv igjen')!.click();
    await waitState('result');
    expect(mocks.loadCompany).toHaveBeenCalledTimes(2);
  });

  it('a retry or a pick that fails again moves focus to the error band', async () => {
    mocks.getRecent.mockResolvedValue([{ orgnr: '984851006', navn: 'DNB BANK ASA', ts: 1 }]);
    mocks.loadCompany.mockRejectedValue(new TypeError('Failed to fetch'));
    await boot();
    await waitState('error');
    const band = () => document.querySelector('.answer--warn h2');

    byText('Prøv igjen')!.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(band()));
    expect(mocks.loadCompany).toHaveBeenCalledTimes(2);

    // A recent picked from the error state, failing too.
    document.querySelector<HTMLButtonElement>('button.recent')!.click();
    await vi.waitFor(() => expect(mocks.loadCompany).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(document.activeElement).toBe(band()));
  });

  it('a not-found orgnr offers no retry', async () => {
    mocks.loadCompany.mockRejectedValueOnce(new Error('No entity found for orgnr 984851006.'));
    await boot();
    await waitState('error');
    expect(byText('Prøv igjen')).toBeUndefined();
  });

  it('a host check that failed leads with the error band, then the search; no head repeats the band', async () => {
    mocks.resolveTabContext.mockResolvedValue({ host: 'www.dnb.no', degraded: true });
    await boot();
    await waitState('empty');
    expect(document.body.dataset.answer).toBe('warn');
    const main = app();
    expect(main.firstElementChild?.matches('section.answer--warn')).toBe(true);
    expect(main.querySelector('.answer--warn h2')?.textContent).toBe('Fikk ikke svar fra Brønnøysundregistrene');
    expect(main.querySelector('h1')).toBeNull();
    expect(main.querySelector('.empty > p')?.textContent).toBe('Søk etter et selskap i stedet.');
    expect(main.querySelector('.empty input[type="search"]')).not.toBeNull();
    byText('Prøv igjen')!.click();
    await vi.waitFor(() => expect(mocks.resolveTabContext).toHaveBeenCalledTimes(2));
  });

  it('«Oppdater» drops the cache, reloads, and puts focus back on «Oppdater»', async () => {
    await boot();
    await waitState('result');
    const first = byText('Oppdater')!;
    first.click();
    await vi.waitFor(() => expect(mocks.invalidateCache).toHaveBeenCalledWith('984851006'));
    await vi.waitFor(() => expect(mocks.loadCompany).toHaveBeenCalledTimes(2));
    // The button was torn down with the footer: focus lands on the new one.
    await vi.waitFor(() => expect(document.activeElement).toBe(byText('Oppdater')));
    expect(document.activeElement).not.toBe(first);
  });

  it('«Oppdater» finishing its cache clear leaves a newer search in place', async () => {
    const clear = deferred<void>();
    mocks.invalidateCache.mockReturnValueOnce(clear.promise);
    await boot();
    await waitState('result');
    byText('Oppdater')!.click();
    expect(mocks.invalidateCache).toHaveBeenCalledWith('984851006');
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await waitState('empty');
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'bank';

    clear.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(state()).toBe('empty');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('bank');
  });

  it('a withheld data.brreg.no grant is said under the answer with «Gi tilgang», which asks and reloads', async () => {
    mocks.loadCompany.mockResolvedValueOnce({ ...company(enhetDnb, { rollegrupper: [] }), konsern: null, noHostAccess: true });
    const browser = await boot();
    await waitState('result');
    const note = document.querySelector('.answer__note')!;
    expect(note.textContent).toBe('Mangler tilgang til regnskapstallene. Gi tilgang');
    // Never the «couldn't fetch» line for the same failure.
    expect(document.querySelectorAll('.answer__note')).toHaveLength(1);
    byText('Gi tilgang')!.click();
    // Synchronously, in the click's own call stack.
    expect(browser.permissions.request).toHaveBeenCalledWith({ origins: ['https://data.brreg.no/*'] });
    await vi.waitFor(() => expect(mocks.loadCompany).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(app().textContent).not.toContain('Mangler tilgang'));
    expect(state()).toBe('result');
  });

  it('a refused grant leaves the popup as it was', async () => {
    mocks.loadCompany.mockResolvedValueOnce({ ...company(enhetDnb, { rollegrupper: [] }), konsern: null, noHostAccess: true });
    const browser = await boot();
    browser.permissions.request.mockResolvedValueOnce(false);
    await waitState('result');
    byText('Gi tilgang')!.click();
    await vi.waitFor(() => expect(byText('Gi tilgang')?.hasAttribute('aria-disabled')).toBe(false));
    expect(mocks.loadCompany).toHaveBeenCalledTimes(1);
  });

  it('«Åpne i sidepanel» docks the panel in the popup\'s window and the konsern row opens Enheter', async () => {
    await boot();
    await waitState('result');
    const open = byText('Åpne i sidepanel') as HTMLAnchorElement;
    expect(open.href).toMatch(/details\/details\.html\?orgnr=984851006&at=\d+$/);
    open.click();
    expect(mocks.sidebar.setPanel).toHaveBeenCalledWith(expect.stringMatching(/orgnr=984851006&at=\d+&w=1$/));
    expect(mocks.sidebar.open).toHaveBeenCalledWith({ windowId: 1, tabId: 7 });
  });

  it('an underenhet opens in the panel as itself, so the panel shows its «Avdeling» line', async () => {
    const tree = konsernEquinor as KonsernNode;
    mocks.resolveTabContext.mockResolvedValue({ orgnr: '973160834', host: 'www.dnb.no', method: 'url-param' });
    mocks.loadCompany.mockResolvedValue({
      ...company(enhetDnb),
      avdeling: { organisasjonsnummer: '973160834', navn: 'DNB BANK ASA AVD ALTA', overordnetEnhet: '984851006' },
      konsern: deriveKonsern(tree, '923609016'),
    });
    await boot({ ...DNB_TAB, url: 'https://www.dnb.no/?orgnr=973160834' });
    await waitState('result');
    const open = byText('Åpne i sidepanel') as HTMLAnchorElement;
    expect(open.href).toMatch(/details\/details\.html\?orgnr=973160834&at=\d+$/);
    document.querySelector<HTMLElement>('button.konsern')!.click();
    expect(mocks.sidebar.setPanel).toHaveBeenLastCalledWith(
      expect.stringMatching(/orgnr=973160834&.*tab=enheter/),
    );
    open.click();
    expect(mocks.sidebar.setPanel).toHaveBeenLastCalledWith(expect.stringMatching(/orgnr=973160834&at=\d+&w=1$/));
  });

  it('an open panel is told what this tab shows, naming the tab, so it badges no other', async () => {
    mocks.sidebar.isOpen.mockResolvedValue(true);
    const { runtime } = await boot();
    await waitState('result');
    expect(runtime.sendMessage).toHaveBeenCalledWith({
      type: 'sync',
      windowId: 1,
      tabId: 7,
      orgnr: '984851006',
      host: 'www.dnb.no',
      method: 'host-auto',
    });
  });

  it('a late panel check for the site cannot overwrite a newer manual pick', async () => {
    loadByOrgnr();
    mocks.getRecent.mockResolvedValue([{ orgnr: '915330193', navn: enhetKonkurs.navn, ts: 1 }]);
    const first = deferred<boolean>();
    mocks.sidebar.isOpen.mockReturnValueOnce(first.promise).mockResolvedValue(true);
    const { runtime } = await boot();
    await waitState('result');
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await waitState('empty');
    document.querySelector<HTMLButtonElement>('button.recent')!.click();
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe(enhetKonkurs.navn);
    const pick = expect.objectContaining({ type: 'sync', orgnr: '915330193', method: 'manual' });
    expect(runtime.sendMessage).toHaveBeenCalledWith(pick);

    first.resolve(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(runtime.sendMessage).toHaveBeenLastCalledWith(pick);
  });

  it('no address to look up: the empty state, no badge, no site', async () => {
    mocks.resolveTabContext.mockResolvedValue({});
    mocks.getRecent.mockResolvedValue([{ orgnr: '984851006', navn: 'DNB BANK ASA', ts: 1 }]);
    await boot({ id: 7, windowId: 1, url: '', title: '' });
    await waitState('empty');
    expect(document.querySelector('h1')?.textContent).toBe('Ingen nettside å slå opp');
    // The masthead is the mark alone; the heading says there is no site.
    expect(document.querySelector('.mast__site')).toBeNull();
    expect(document.querySelector('.mast__mark')).not.toBeNull();
    expect(document.body.dataset.answer).toBe('empty');
    // A pick from there: no heading says it any more, the masthead does.
    document.querySelector<HTMLButtonElement>('button.recent')!.click();
    await waitState('result');
    expect(document.querySelector('.mast__site')?.textContent).toBe('Ingen nettside');
  });
});

describe('popup controller — a tab that is no web page', () => {
  it.each([
    ['an extension page', 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/welcome/welcome.html'],
    ['a Firefox extension page', 'moz-extension://3f1c0d2e-aaaa-bbbb-cccc-1234567890ab/details/details.html'],
    ['a browser page', 'chrome://settings/'],
  ])('%s is the no-site state and asks brreg nothing', async (_name, url) => {
    const real = await vi.importActual<typeof import('../src/lib/ui/resolve-tab.js')>('../src/lib/ui/resolve-tab.js');
    mocks.resolveTabContext.mockImplementation(real.resolveTabContext);
    const fetchStub = vi.fn();
    vi.stubGlobal('fetch', fetchStub);
    await boot({ id: 7, windowId: 1, url, title: 'Innstillinger' });
    await waitState('empty');
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('Ingen nettside å slå opp'));
    expect(document.querySelector('.mast__site')).toBeNull();
    expect(byText('Rapporter feil treff')).toBeUndefined();
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it('a page with no host keeps its address for the org.nr resolution', async () => {
    mocks.resolveTabContext.mockResolvedValue({ orgnr: '984851006', method: 'url-param' });
    await boot({ id: 7, windowId: 1, url: 'file:///tmp/orgnr=984851006.html', title: '' });
    await waitState('result');
    expect(mocks.resolveTabContext).toHaveBeenCalledWith('file:///tmp/orgnr=984851006.html', '');
  });
});

describe('popup controller — races', () => {
  it('«Feil bedrift?» on an underenhet URL rejects the orgnr the site gave and the parent shown', async () => {
    mocks.resolveTabContext.mockResolvedValue({ orgnr: '973160834', host: 'www.dnb.no', method: 'url-param' });
    mocks.loadCompany.mockResolvedValue({
      ...company(enhetDnb),
      avdeling: { organisasjonsnummer: '973160834', navn: 'DNB BANK ASA AVD ALTA', overordnetEnhet: '984851006' },
    });
    mocks.rejectChoice.mockResolvedValue({ kind: 'empty' });
    await boot({ ...DNB_TAB, url: 'https://www.dnb.no/?orgnr=973160834' });
    await waitState('result');
    byText('Feil bedrift?')!.click();
    await waitState('empty');
    expect(mocks.rejectChoice).toHaveBeenCalledWith(
      'www.dnb.no',
      ['973160834', '984851006'],
      'DNB',
      expect.any(Function),
    );
  });

  it('a pick made while «Tilbake til treffet» resolves the tab wins over the host\'s late answer', async () => {
    loadByOrgnr();
    mocks.getRecent.mockResolvedValue([
      { orgnr: '915330193', navn: enhetKonkurs.navn, ts: 2, status: 'Konkurs' },
      { orgnr: '984851006', navn: 'DNB BANK ASA', ts: 1 },
    ]);
    mocks.resolveTabContext.mockResolvedValueOnce({ host: 'www.dnb.no' });
    await boot();
    await waitState('empty');
    document.querySelector<HTMLButtonElement>('button.recent')!.click();
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe(enhetKonkurs.navn);

    // Back to the site: the host lookup hangs.
    const tab = deferred<unknown>();
    mocks.resolveTabContext.mockReturnValueOnce(tab.promise);
    byText('Tilbake til treffet for dnb.no')!.click();
    await vi.waitFor(() => expect(mocks.resolveTabContext).toHaveBeenCalledTimes(2));
    // Meanwhile: open the search and pick DNB from the recents.
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await vi.waitFor(() => expect(document.querySelector('button.back')).not.toBeNull());
    document.querySelectorAll<HTMLButtonElement>('button.recent')[1]!.click();
    await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('DNB BANK ASA'));

    // The host's answer lands late: it must not replace the pick.
    tab.resolve({ orgnr: '915330193', host: 'www.dnb.no', method: 'host-auto' });
    await new Promise((r) => setTimeout(r, 10));
    expect(document.querySelector('h1')?.textContent).toBe('DNB BANK ASA');
    expect(mocks.loadCompany.mock.calls.filter(([o]) => o === '915330193')).toHaveLength(1);
  });

  it('the search view opened over a load keeps the load from painting over it; Escape re-runs the load', async () => {
    const load = deferred<CompanyData>();
    mocks.loadCompany.mockReturnValueOnce(load.promise);
    const recents = deferred<never[]>();
    mocks.getRecent.mockReturnValueOnce(recents.promise);
    await boot();
    await waitState('loading');
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await vi.waitFor(() => expect(mocks.getRecent).toHaveBeenCalled());

    // The load lands while the search view waits for storage.
    load.resolve(company(enhetDnb));
    await new Promise((r) => setTimeout(r, 10));
    expect(state()).toBe('loading');

    recents.resolve([]);
    await waitState('empty');
    expect(document.activeElement).toBe(document.querySelector('input[type="search"]'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    // Escape returns to the load, which is re-run (the cache makes it instant).
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe('DNB BANK ASA');
    expect(mocks.loadCompany).toHaveBeenCalledTimes(2);
  });

  it('a picker choice still being stored yields to a newer pick', async () => {
    loadByOrgnr();
    mocks.resolveTabContext.mockResolvedValue({
      host: 'www.nrk.no',
      pickerCandidates: [
        { ...(enhetDnb as Enhet), evidence: 'navn' },
        { ...(enhetKonkurs as Enhet), evidence: 'navn' },
      ],
    });
    await boot({ ...DNB_TAB, url: 'https://www.nrk.no/' });
    await waitState('picker');
    const write = deferred<void>();
    mocks.setPickerChoice.mockReturnValueOnce(write.promise);
    const rows = document.querySelectorAll<HTMLButtonElement>('button.pick');
    rows[0]!.click();
    rows[1]!.click();
    await waitState('result');
    expect(document.querySelector('h1')?.textContent).toBe(enhetKonkurs.navn);
    write.resolve();
    await new Promise((r) => setTimeout(r, 10));
    expect(document.querySelector('h1')?.textContent).toBe(enhetKonkurs.navn);
    expect(mocks.loadCompany).toHaveBeenCalledTimes(1);
    expect(mocks.loadCompany).toHaveBeenCalledWith('915330193', { konsern: true });
  });

  it('opening and closing the search keeps a danger badge on the tab', async () => {
    mocks.resolveTabContext.mockResolvedValue({ orgnr: '915330193', host: 'example.no', method: 'url-param' });
    mocks.loadCompany.mockResolvedValue(company(enhetKonkurs, rollerKonkurs));
    await boot({ ...DNB_TAB, url: 'https://example.no/?orgnr=915330193' });
    await waitState('result');
    expect(mocks.setTrustBadge).toHaveBeenLastCalledWith(7, 'danger');
    mocks.setTrustBadge.mockClear();
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await waitState('empty');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await waitState('result');
    expect((mocks.setTrustBadge.mock.calls as unknown[][]).filter((c) => c[1] === undefined)).toEqual([]);
  });

  it('a search closed before its response lands announces nothing', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const response = deferred<Response>();
    vi.stubGlobal('fetch', vi.fn(() => response.promise));
    await boot();
    await waitState('result');
    document.querySelector<HTMLButtonElement>('.mast .icon-btn')!.click();
    await waitState('empty');
    const input = document.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'equinor';
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await waitState('result');
    response.resolve(
      new Response(JSON.stringify({ _embedded: { enheter: [enhetDnb] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await vi.advanceTimersByTimeAsync(50);
    expect(document.getElementById('live')?.textContent).toBe('');
    expect(document.querySelector('.results button.recent')).toBeNull();
  });
});
