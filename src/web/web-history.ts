// The page's address bar. Every view has one short address, and it lives
// in the fragment, which a browser never sends to the server that hosts
// the page:
//
//   /#dnb.no              the site was looked up, and answers by itself
//   /#984851006           this company (picked, searched or drilled into)
//   /#984851006/okonomi   … with a tab open
//   /                     the front page
//
// The panel's history (../details/history.ts) speaks ?orgnr= / ?nomatch=
// / ?tab= to a window; this is that window, translating. It also adds
// the one thing a panel lacks and a phone has: a Back button that leads
// out of a result to the front page. The panel replaces its entry for
// each new company, so a replace on the front page becomes a push.

import { isHistoryEntry, type HistoryWindow } from '../details/history.js';
import { isValidOrgnr } from '../lib/mod11.js';

export interface WebAddress {
  orgnr?: string;
  host?: string;
  tab?: string;
}

const HOST = /^(?=.{3,253}$)[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const DEFAULT_TAB = 'oversikt';

export function parseFragment(hash: string): WebAddress {
  let text = hash.replace(/^#/, '');
  try {
    text = decodeURIComponent(text);
  } catch {
    return {};
  }
  const [key = '', tab] = text.toLowerCase().split('/');
  const out: WebAddress = {};
  if (isValidOrgnr(key)) out.orgnr = key;
  else {
    // The URL parser turns «blåbær.no» into the form the lookup uses.
    let host = '';
    try {
      host = new URL(`https://${key}`).hostname;
    } catch {
      /* no address: the front page */
    }
    if (HOST.test(host)) out.host = host;
  }
  if (tab && (out.orgnr || out.host)) out.tab = tab;
  return out;
}

export interface WebHistory {
  // For createPanelHistory.
  window: HistoryWindow;
  address(): WebAddress;
  // A new lookup, of a site or (undefined) of a company: its own entry,
  // so Back leads to what was on screen before it.
  // `link`: the whole link, when its host alone does not tell what was
  // wrong with it. Kept in the entry, never in the address.
  begin(host: string | undefined, link?: string): void;
  // The link the entry on screen was looked up from.
  link(): string | undefined;
  // A Back / Forward landed on an entry written earlier.
  moved(): void;
  home(): void;
}

function linkOf(state: unknown): string | undefined {
  const link = (state as { link?: unknown } | null)?.link;
  return typeof link === 'string' ? link : undefined;
}

export function createWebHistory(win: Window): WebHistory {
  let host = parseFragment(win.location.hash).host;
  // The next entry the panel writes is a new lookup, not a correction of
  // the one on screen.
  let pushNext = false;
  let begun = linkOf(win.history.state);

  const address = (): WebAddress => parseFragment(win.location.hash);

  function fragment(url: string, state: unknown): string {
    const params = new URL(url).searchParams;
    const orgnr = params.get('orgnr');
    const tab = params.get('tab');
    // A site that answered by itself keeps its own address: whoever
    // opens it gets the same lookup, link to the site included. A picked
    // company would not come back that way, so it is named by org.nr.
    const auto = isHistoryEntry(state) && state.method === 'host-auto' ? state.host : undefined;
    const key = orgnr ? (auto?.replace(/^www\./, '') ?? orgnr) : host?.replace(/^www\./, '');
    if (!key) return win.location.pathname;
    return `#${key}${tab && tab !== DEFAULT_TAB ? `/${tab}` : ''}`;
  }

  // The panel's entries for this lookup carry its link too; a company
  // reached in another way has no host, and gets none.
  function withLink(state: unknown): unknown {
    if (!begun || typeof state !== 'object' || state === null) return state;
    if (isHistoryEntry(state) && state.host === undefined) return state;
    return { ...state, link: begun };
  }

  function search(): string {
    const now = address();
    const state: unknown = win.history.state;
    const orgnr = isHistoryEntry(state) ? state.orgnr : now.orgnr;
    const params = new URLSearchParams();
    if (orgnr) params.set('orgnr', orgnr);
    else if (now.host) params.set('nomatch', now.host);
    if (now.tab) params.set('tab', now.tab);
    const text = params.toString();
    return text ? `?${text}` : '';
  }

  return {
    window: {
      history: {
        get state(): unknown {
          return win.history.state as unknown;
        },
        pushState(state, unused, url) {
          win.history.pushState(withLink(state), unused, fragment(url, state));
        },
        replaceState(state, unused, url) {
          const next = fragment(url, state);
          const leavesHome = !win.location.hash && next.startsWith('#');
          const push = leavesHome || (pushNext && next !== win.location.hash);
          pushNext = false;
          if (push) win.history.pushState(withLink(state), unused, next);
          else win.history.replaceState(withLink(state), unused, next);
        },
        back: () => win.history.back(),
      },
      location: {
        get href() {
          return `${win.location.origin}/${search()}`;
        },
        get search() {
          return search();
        },
      },
    },
    address,
    link: () => linkOf(win.history.state),
    begin(next, link) {
      host = next;
      begun = link;
      const key = next?.replace(/^www\./, '');
      pushNext = key === undefined;
      if (key && win.location.hash !== `#${key}`) win.history.pushState(withLink({}), '', `#${key}`);
    },
    moved() {
      const state: unknown = win.history.state;
      host = isHistoryEntry(state) ? state.host : address().host;
      begun = linkOf(state);
    },
    home() {
      host = undefined;
      begun = undefined;
      pushNext = false;
      if (win.location.hash) win.history.pushState(null, '', win.location.pathname);
    },
  };
}
