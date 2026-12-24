// The `browser.*` namespace for a plain web page: just the parts the
// shared modules use (the session cache, the recents, the stored picker
// choices). Imported FOR ITS SIDE EFFECT as the very first import of
// main.ts, like ../lib/platform/globals.ts in the extension.
//
// Both storage areas sit in localStorage. The extension's session area
// lives as long as the browser does; a phone drops a page's
// sessionStorage each time the tab goes, which would empty «Nylig sett»
// and refetch everything on every visit. The cache keeps its own 24 h
// expiry and sweep (session-cache.ts), so nothing here outlives that
// except the five recents and the choices the user made.

type Area = Pick<browser.storage.StorageArea, 'get' | 'set' | 'remove'>;

// Storage can be refused outright (blocked cookies, a private window):
// the page then remembers for as long as it is open.
function backing(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> & { names(): string[] } {
  try {
    const store = window.localStorage;
    store.getItem('');
    return {
      getItem: (k) => store.getItem(k),
      setItem: (k, v) => store.setItem(k, v),
      removeItem: (k) => store.removeItem(k),
      names: () => Object.keys(store),
    };
  } catch {
    const map = new Map<string, string>();
    return {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => void map.set(k, v),
      removeItem: (k) => void map.delete(k),
      names: () => [...map.keys()],
    };
  }
}

function createArea(prefix: string, store = backing()): Area {
  const read = (key: string): unknown => {
    const raw = store.getItem(prefix + key);
    if (raw === null) return undefined;
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return undefined;
    }
  };
  const listed = (keys: unknown): string[] => {
    if (typeof keys === 'string') return [keys];
    if (Array.isArray(keys)) return keys as string[];
    if (keys && typeof keys === 'object') return Object.keys(keys);
    return store
      .names()
      .filter((name) => name.startsWith(prefix))
      .map((name) => name.slice(prefix.length));
  };
  return {
    get(keys?: unknown) {
      const out: Record<string, unknown> = {};
      for (const key of listed(keys)) {
        const value = read(key);
        if (value !== undefined) out[key] = value;
      }
      return Promise.resolve(out);
    },
    // A full quota rejects, as storage.session's does: the cache sweeps
    // and tries once more.
    set(items: Record<string, unknown>) {
      return new Promise<void>((done) => {
        for (const [key, value] of Object.entries(items)) {
          store.setItem(prefix + key, JSON.stringify(value));
        }
        done();
      });
    },
    remove(keys: string | string[]) {
      for (const key of listed(keys)) store.removeItem(prefix + key);
      return Promise.resolve();
    },
  };
}

(globalThis as { browser?: unknown }).browser = {
  storage: { session: createArea('snap:s:'), local: createArea('snap:l:') },
};

export {};
