// Resolve-from-active-tab cascade shared by the popup and the sidebar.
// The tabs.query itself stays at the call sites: the popup captures
// windowId/tabId for the gesture-bound side-panel open, the sidebar
// wraps the query in its own error handling — only the band-aware
// cascade over the already-read tab fields is shared here.

import {
  getRejectedChoices,
  searchByHostnameDetailed,
  type Candidate,
} from '../hostname-search.js';
import { isNotFoundError, lookupOrgnr } from '../company-load.js';
import { resolveOrgnr } from '../orgnr.js';
import type { ResolutionMethod } from '../resolution-method.js';

export {
  isHostDerived,
  RESOLUTION_METHODS,
  UNKNOWN_URL_METHOD,
  type ResolutionMethod,
} from '../resolution-method.js';

export interface TabContext {
  orgnr?: string;
  host?: string;
  pickerCandidates?: Candidate[];
  // How we landed on this orgnr (see ResolutionMethod).
  method?: ResolutionMethod;
  // True when the hostname search came back empty-handed because one
  // or more brreg queries FAILED — "we couldn't check", not "no
  // match". The empty state must not claim the host is unknown.
  degraded?: boolean;
}

// The hostname of a tab URL; undefined for none or an unparsable one.
export function hostOf(url: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname || undefined;
  } catch {
    return undefined;
  }
}

// False only when brreg answered that the orgnr is neither an enhet
// nor an underenhet.
async function exists(orgnr: string): Promise<boolean> {
  try {
    await lookupOrgnr(orgnr);
    return true;
  } catch (err) {
    return !isNotFoundError(err);
  }
}

// Band-aware cascade: sync regex first (URL/title), then a
// picker-aware hostname search that tells us whether to auto-resolve,
// show the picker, or fall through to the empty/manual-search state.
// An orgnr the user rejected for this site («Feil bedrift?») is not
// taken from the URL/title again, and neither is one brreg doesn't
// know (a chance-valid product id): the hostname search decides
// instead. The existence check is the enhet fetch the view needs
// anyway, cached for the load that follows; a network failure keeps
// the orgnr so the load shows the real error.
// `readOrgnr: false` leaves the first step out: the web page is handed
// links by strangers (docs/notes/web.md § address).
// The title rides along to the hostname search as a word-boundary hint
// (hostname-search.ts § title segmentation).
export async function resolveTabContext(
  url: string,
  title: string,
  opts: { readOrgnr: boolean } = { readOrgnr: true },
): Promise<TabContext> {
  if (!url && !title) return {};
  const host = hostOf(url);
  const sync = opts.readOrgnr ? resolveOrgnr({ url, title }) : undefined;
  if (sync && !(host && (await getRejectedChoices(host)).includes(sync.orgnr))) {
    if (await exists(sync.orgnr)) {
      return { orgnr: sync.orgnr, host, method: sync.method };
    }
  }
  if (!host) return {};
  const detailed = await searchByHostnameDetailed(host, title || undefined);
  if (detailed.band === 'auto') {
    // detailed.choice may have been written by an earlier picker pick
    // (positive picker-choice short-circuit) — distinguish via
    // candidates.
    const method: ResolutionMethod =
      detailed.candidates.length === 0 ? 'host-pick' : 'host-auto';
    return { orgnr: detailed.choice, host, method };
  }
  if (detailed.band === 'picker') {
    return { host, pickerCandidates: detailed.candidates };
  }
  return { host, degraded: !detailed.complete || undefined };
}
