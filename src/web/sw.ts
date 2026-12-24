// The web page's service worker: keeps the page's own files, so it opens
// offline and a shared link stays on the phone. The share target puts the
// link in the query string (/?url=...), and answering every navigation
// from the cache is what keeps that query away from the host.
//
// vite.web.config.ts stamps both names below at build time, from the
// files in the finished dist-web/ (this one included in the version).
declare const __SHELL_VERSION__: string;
declare const __SHELL_FILES__: readonly string[];

// The few worker types used here: TypeScript's WebWorker lib cannot be
// loaded next to the DOM lib the rest of src needs.
interface ExtendableEvent extends Event {
  waitUntil(work: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface WorkerScope {
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
}
const worker = globalThis as unknown as WorkerScope;

const PREFIX = 'shell-';
const CACHE = PREFIX + __SHELL_VERSION__;
// index.html under the address the host serves it at: /index.html itself
// redirects there, and a redirected response cannot answer a navigation.
const PAGE = '/';

// All or nothing. A rejected install leaves the previous worker and its
// cache in charge, and the browser tries again on a later visit.
async function install(): Promise<void> {
  const files = await Promise.all(
    __SHELL_FILES__.map(async (path) => {
      // no-cache: ask the host, never trust the browser's HTTP cache.
      const response = await fetch(path, { cache: 'no-cache' });
      // A static host may answer a missing file with the page and a 200.
      const isPage = response.headers.get('content-type')?.startsWith('text/html') ?? false;
      if (!response.ok || response.redirected || isPage !== (path === PAGE)) {
        throw new Error(`shell file not served as expected: ${path}`);
      }
      return [path, response] as const;
    }),
  );
  try {
    const cache = await caches.open(CACHE);
    await Promise.all(files.map(([path, response]) => cache.put(path, response)));
  } catch (error) {
    // A download that broke off midway, or a full disk.
    await caches.delete(CACHE);
    throw error;
  }
  // Take over at once: an installed app may stay open for weeks. An open
  // page is safe, since it loaded all its code at the start (the build
  // refuses lazily loaded chunks).
  await worker.skipWaiting();
}

async function dropOldCaches(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)),
  );
}

async function cached(key: string | Request): Promise<Response | undefined> {
  return (await caches.open(CACHE)).match(key);
}

// The fallback, for a cache the browser has thrown out, asks for the bare
// page: never event.request, whose query may hold the shared link.
async function page(): Promise<Response> {
  return (await cached(PAGE)) ?? fetch(PAGE);
}

async function asset(request: Request): Promise<Response> {
  return (await cached(request)) ?? fetch(request);
}

worker.addEventListener('install', (event) => event.waitUntil(install()));
worker.addEventListener('activate', (event) => event.waitUntil(dropOldCaches()));
worker.addEventListener('fetch', (event) => {
  const { request } = event;
  // Lookups go straight from the page to the register.
  if (new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') event.respondWith(page());
  else if (request.method === 'GET') event.respondWith(asset(request));
});

// A module to TypeScript, so these names stay in this file; the build
// drops the export and the output is a classic script.
export {};
