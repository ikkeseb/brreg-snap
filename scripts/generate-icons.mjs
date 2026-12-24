// Renders every shipped brand file from the masters in assets/brand/.
// One command, four kinds of output:
//
//   public/icons/icon-<size>.png   the manifests' icons (ICONS below)
//   public/web/icons/*.png         the web page's icons (WEB_ICONS below)
//   src/lib/view/mark-data.ts      the in-UI mark's paths (UI_MARK below)
//   assets/brand/icons.lock.json   sha256 of every master read and every
//                                  file above (tests/brand.test.ts)
//
//   pnpm icons
//
// Each size is rendered from the master assets/brand/README.md assigns
// it: 16, 32 and 128 from their own drawing, 48 from mark.svg scaled
// down (off its grid). Playwright's
// Chromium rasterises (already the smoke's browser, so no image library
// enters the toolchain): one page per icon at 1 CSS px per pixel, on a
// transparent ground unless the icon has a tile. Once: `pnpm exec playwright install chromium`.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
export const BRAND_DIR = resolve(ROOT, 'assets', 'brand');
export const MARK_MODULE = resolve(ROOT, 'src', 'lib', 'view', 'mark-data.ts');
export const LOCK_FILE = 'assets/brand/icons.lock.json';

/**
 * Icon size (px) → the master drawn for it. Every size a manifest
 * references must be here (tests/brand.test.ts).
 * @type {Record<number, string>}
 */
export const ICONS = {
  16: 'mark-16.svg',
  32: 'mark-32.svg',
  48: 'mark.svg',
  128: 'mark-128.svg',
};

/**
 * The web page's icons (public/web/): the mark on a dark tile, so its
 * contrast does not depend on the wallpaper. `art` is the width of the
 * master's canvas as a share of the icon, `radius` the tile's corner as a
 * share of it. The maskable and apple icons are square: the phone cuts
 * them. At 0.72 the whole mark stays inside the circle of 80 % of the
 * width that a maskable icon is guaranteed to keep.
 * @type {{ path: string, size: number, art: number, radius: number }[]}
 */
export const WEB_ICONS = [
  { path: 'icons/icon-192.png', size: 192, art: 0.84, radius: 0.22 },
  { path: 'icons/icon-512.png', size: 512, art: 0.84, radius: 0.22 },
  { path: 'icons/icon-maskable-512.png', size: 512, art: 0.72, radius: 0 },
  { path: 'icons/apple-touch-icon.png', size: 180, art: 0.8, radius: 0 },
];
export const WEB_ICON_SOURCE = 'mark.svg';
const WEB_ICON_GROUND = '#0F1012';

/**
 * The in-UI mark: one drawing per pixel density. `scale` is master units
 * per CSS px, the density the drawing is for: there, one unit is one
 * device px (the masthead CSS in brreg.css picks one by resolution).
 * @type {{ source: string, scale: number }[]}
 */
export const UI_MARK = [
  { source: 'mark-16.svg', scale: 1 },
  { source: 'mark-32.svg', scale: 2 },
];

/** @param {number} size */
export const iconPath = (size) => `icons/icon-${size}.png`;

/**
 * The `d` of every <path> in a fill-only master, in document order.
 * @param {string} svg
 * @returns {string[]}
 */
export function pathData(svg) {
  return [...svg.matchAll(/<path\b[^>]*?\sd="([^"]+)"/g)].map((m) => m[1]);
}

/** @param {string} file */
export const readMaster = (file) => readFileSync(resolve(BRAND_DIR, file), 'utf8');

/**
 * Repo-relative paths the lock pins, sorted: every master the generator
 * reads and every file it writes (the lock itself aside).
 * @returns {string[]}
 */
export function lockedPaths() {
  const masters = new Set([...Object.values(ICONS), WEB_ICON_SOURCE, ...UI_MARK.map((m) => m.source)]);
  return [
    ...[...masters].map((file) => `assets/brand/${file}`),
    ...Object.keys(ICONS).map((size) => `public/${iconPath(Number(size))}`),
    ...WEB_ICONS.map((icon) => `public/web/${icon.path}`),
    'src/lib/view/mark-data.ts',
  ].sort();
}

/**
 * sha256 (hex) of a file's bytes. .gitattributes keeps the text files LF
 * and the PNGs binary in every checkout, so the hashes match across
 * machines.
 * @param {string} path repo-relative
 */
export const sha256 = (path) => createHash('sha256').update(readFileSync(resolve(ROOT, path))).digest('hex');

/**
 * The master as a <svg> drawn at size×size CSS px (its own width/height
 * dropped, the viewBox kept).
 * @param {string} svg
 * @param {number} size
 */
function sized(svg, size) {
  return svg
    .replace(/\s(width|height)="[^"]*"/g, '')
    .replace(/<svg\b/, `<svg width="${size}" height="${size}"`);
}

async function main() {
  const { chromium } = await import('@playwright/test');
  // Headless, so no display server: under WSLg the screenshots stall
  // while DISPLAY and WAYLAND_DISPLAY are set (same fix as
  // playwright.config.ts).
  if (process.platform === 'linux') {
    delete process.env.DISPLAY;
    delete process.env.WAYLAND_DISPLAY;
  }
  const browser = await chromium.launch();
  try {
    /**
     * @param {string} path repo-relative output
     * @param {string} file master
     * @param {number} px
     * @param {string} [body] what to draw, when not the bare master
     */
    const render = async (path, file, px, body = sized(readMaster(file), px)) => {
      const page = await browser.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
      await page.setContent(
        `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${body}`,
      );
      const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: px, height: px } });
      await page.close();
      const out = resolve(ROOT, path);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, png);
      console.log(`${file} → ${path} (${png.length} bytes)`);
    };
    for (const [size, file] of Object.entries(ICONS)) {
      await render(`public/${iconPath(Number(size))}`, file, Number(size));
    }
    for (const { path, size, art, radius } of WEB_ICONS) {
      const tile = `width:${size}px;height:${size}px;border-radius:${size * radius}px;background:${WEB_ICON_GROUND}`;
      const mark = sized(readMaster(WEB_ICON_SOURCE), size * art);
      await render(
        `public/web/${path}`,
        WEB_ICON_SOURCE,
        size,
        `<div style="${tile};display:grid;place-items:center">${mark}</div>`,
      );
    }

    // The UI mark: each drawing cropped to its ink, rounded out to whole
    // master units so the crop stays on the pixel grid.
    const page = await browser.newPage();
    const drawings = [];
    for (const { source, scale } of UI_MARK) {
      const svg = readMaster(source);
      await page.setContent(svg);
      const box = await page.locator('svg').evaluate((el) => {
        const b = /** @type {SVGGraphicsElement} */ (/** @type {unknown} */ (el)).getBBox();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      });
      const x0 = Math.floor(box.x + 1e-6);
      const y0 = Math.floor(box.y + 1e-6);
      const x1 = Math.ceil(box.x + box.width - 1e-6);
      const y1 = Math.ceil(box.y + box.height - 1e-6);
      drawings.push({
        scale,
        viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`,
        width: (x1 - x0) / scale,
        height: (y1 - y0) / scale,
        d: pathData(svg),
      });
    }
    await page.close();
    const width = Math.max(...drawings.map((m) => m.width));
    const height = Math.max(...drawings.map((m) => m.height));
    const placed = drawings.map((m) => ({
      ...m,
      // Centred in the shared box; whole CSS px when the sizes allow.
      x: (width - m.width) / 2,
      y: (height - m.height) / 2,
    }));
    writeFileSync(
      MARK_MODULE,
      `// Generated by scripts/generate-icons.mjs from assets/brand/ (pnpm icons).
// Do not edit: change the master and regenerate.

export interface MarkDrawing {
  // Master units per CSS px: the pixel density this drawing is for.
  scale: number;
  viewBox: string;
  // Placement in the shared box, CSS px.
  x: number;
  y: number;
  width: number;
  height: number;
  d: readonly string[];
}

export const MARK: { width: number; height: number; drawings: readonly MarkDrawing[] } = ${JSON.stringify(
        { width, height, drawings: placed },
        null,
        2,
      ).replace(/"(\w+)":/g, '$1:')};
`,
    );
    console.log(`${UI_MARK.map((m) => m.source).join(' + ')} → src/lib/view/mark-data.ts (${width}×${height} CSS px)`);

    const lock = Object.fromEntries(lockedPaths().map((path) => [path, sha256(path)]));
    writeFileSync(resolve(ROOT, LOCK_FILE), `${JSON.stringify(lock, null, 2)}\n`);
    console.log(`${Object.keys(lock).length} hashes → ${LOCK_FILE}`);
  } finally {
    await browser.close();
  }
}

if (resolve(process.argv[1] ?? '') === resolve(import.meta.filename)) await main();
