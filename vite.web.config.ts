import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

import { buildGraphGuard } from './scripts/lib/build-graph.mjs';

// The third target: src/web as a static, installable page in dist-web/
// (`pnpm build:web`). The two extension targets are vite.config.ts.
const ROOT = import.meta.dirname;
const DIST = resolve(ROOT, 'dist-web');

const { version } = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
  version: string;
};

export default defineConfig({
  // Makes src/web/index.html come out as dist-web/index.html.
  root: resolve(ROOT, 'src/web'),
  publicDir: false, // public/ belongs to three targets; copied below
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: {
    outDir: DIST,
    emptyOutDir: true,
    // The oldest engines with color-mix() and the rest of the shared CSS.
    target: ['chrome111', 'firefox115', 'safari16.4'],
    sourcemap: false,
    // The CSP has no data:, so nothing may be inlined as one.
    assetsInlineLimit: 0,
    // All code is loaded at the start, so there is nothing to preload.
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: {
        index: resolve(ROOT, 'src/web/index.html'),
        sw: resolve(ROOT, 'src/web/sw.ts'),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  plugins: [
    buildGraphGuard({ root: resolve(ROOT, 'src/web'), srcDir: resolve(ROOT, 'src') }),
    {
      name: 'web-shell',
      apply: 'build',
      generateBundle(_options, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== 'chunk') continue;
          // An update deletes the old files, so a page left open could
          // not load a chunk it had put off.
          if (chunk.isDynamicEntry) {
            this.error(`${chunk.fileName} is loaded with import(): the web page must load all its code at the start`);
          }
          // sw.js is registered as a classic script.
          if (chunk.fileName === 'sw.js' && (chunk.imports.length > 0 || chunk.exports.length > 0)) {
            this.error('sw.js must be one file with no imports or exports');
          }
        }
      },
      // Runs only after a successful write.
      writeBundle() {
        cpSync(resolve(ROOT, 'public/web'), DIST, { recursive: true });
        // The tab icon is the extension's own 32 px drawing.
        cpSync(resolve(ROOT, 'public/icons/icon-32.png'), join(DIST, 'icons/icon-32.png'));
        // Unhashed: brreg.css names the font by this path. The licence
        // has to travel with it.
        cpSync(resolve(ROOT, 'public/fonts'), join(DIST, 'fonts'), { recursive: true });
        checkReferences();
        stampServiceWorker();
      },
    },
  ],
});

/** Every same-origin file index.html and the manifest name must be there. */
function checkReferences(): void {
  const html = readFileSync(join(DIST, 'index.html'), 'utf8');
  const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8')) as {
    icons: { src: string }[];
  };
  const paths = [
    ...[...html.matchAll(/<(?:link|script|img|source)\b[^>]*?\s(?:href|src)="(\/[^"?#]*)/g)].map((m) => m[1] ?? ''),
    ...manifest.icons.map((icon) => icon.src),
  ];
  const missing = paths.filter((path) => path !== '/' && !existsSync(join(DIST, path)));
  if (missing.length > 0) throw new Error(`dist-web/ lacks files the page names: ${missing.join(', ')}`);
}

/**
 * Writes the cache list and its version into sw.js, from what is on disk:
 * everything the page can ask for. The version covers sw.js too, so a
 * changed worker never shares a cache with the one it replaces.
 */
function stampServiceWorker(): void {
  const notShell = ['_headers', 'sw.js', 'fonts/OFL.txt'];
  const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(DIST.length + 1).split(sep).join('/'))
    .filter((file) => !notShell.includes(file))
    .sort();
  const swPath = join(DIST, 'sw.js');
  const sw = readFileSync(swPath, 'utf8');

  // _headers too: the cached page keeps the CSP it was served with.
  const hash = createHash('sha256').update(sw).update(readFileSync(join(DIST, '_headers')));
  for (const file of files) hash.update(`\0${file}\0`).update(readFileSync(join(DIST, file)));

  const stamps: Record<string, string> = {
    __SHELL_VERSION__: JSON.stringify(hash.digest('hex').slice(0, 16)),
    // index.html goes by /, where hosts serve it (src/web/sw.ts, PAGE).
    __SHELL_FILES__: JSON.stringify(files.map((file) => (file === 'index.html' ? '/' : `/${file}`))),
  };
  let out = sw;
  for (const [name, value] of Object.entries(stamps)) {
    if (!out.includes(name)) throw new Error(`sw.js: ${name} not found, nothing to stamp`);
    out = out.replaceAll(name, () => value);
  }
  writeFileSync(swPath, out);
}
