# Cache + race guards

Source: `src/lib/brreg.ts`, `src/lib/hostname-search.ts`,
`src/popup/popup.ts`, `src/details/controller.ts`.

<!-- SECTION: 24h-session -->
## 24h session cache

`src/lib/brreg.ts` caches every detail fetch (enhet, underenhet,
roller, underenheter, regnskap) in `browser.storage.session`, 24h by
default (per-entry TTL below). The search call
(`searchEnheterWithParams`) is not cached there; the hostname
pipeline caches its own outcome (below). `storage.session` is
in-memory, process-local, and cleared when the browser shuts down —
*not* `storage.local`. Cache writes are typed (`CacheEntry<T>` with
`expiresAt` + `storedAt`) and fetchers validate the response shape
via `isUnit` / `isRollerResponse` before caching
(no blind `as Enhet` cast).

The module is `src/lib/session-cache.ts`. Its rules:

- **Best-effort both ways.** A storage error on read is a miss; a
  failed write is swallowed (after one sweep-and-retry). A full quota
  must never turn a successful brreg fetch into an error.
- **Per-entry TTL.** `cacheSet(key, value, ttlMs?)` defaults to 24h;
  callers pass less for outcomes that shouldn't stick for a day.
- **Sweep.** Reads evict only the key they touch, so `cacheSet` also
  sweeps every expired entry (`get(null)`), at most once per 10 min
  per page. The sweep only removes values shaped like a `CacheEntry`,
  so the recents list (a bare array) is safe.
- **Data age.** `storedAt` is the fetch time. `cacheStoredAt(keys)`
  returns the oldest live one; `getFetchedAt(orgnr)` in `brreg.ts`
  wraps it for one company's keys, and `invalidateCache(orgnr)` drops
  them for a refetch. `loadCompany` (`src/lib/company-load.ts`) turns
  it into the view's `fetchedAt`, across the orgnr asked for and the
  enhet shown (they differ for an underenhet). The panel footer shows
  it as «Data hentet …», and its «Oppdater» button invalidates both
  orgnrs and reloads.

`fetchRegnskap` caches empty results (404, normal for small AS) for
24h and "unavailable" results (500, banks/insurers) for 6h, so opening
the company again within that time doesn't re-hit; «Oppdater» drops
them with the rest (see `docs/notes/brreg-api.md`
§ regnskap-500-unsupported-plan).

`hostname-search.ts` caches under three keys, all per SITE — the
registrable domain (`siteKey`: `www.dnb.no`, `dnb.no` and
`nettbank.dnb.no` are all `dnb.no`; `docs/notes/resolution.md`
§ undo):

- `band:<site>` → `HostnameResult` = `{band: 'auto' | 'picker' |
  'none', candidates: Candidate[]}` (orgnr is included on the auto
  variant; each candidate carries its `evidence`; a picker whose rows
  were capped carries `cut`). A read that fails the shape guard (an
  older build's entry) is a miss. A new banding rule moves the prefix
  (`hostname:` until 1.4.2): Chrome clears `storage.session` when the
  extension updates, but Firefox documents clearing only when the
  browser stops or the extension is disabled, so an old build's band
  could otherwise answer for up to 24h. Entries under an old prefix
  are never read and age out. The title
  segmentation run caches under `band:<site>[:rej:…]:seg:<queries>`.
- `picker-choice:<site>` → `string | null` (null = "Ingen av disse").
  Set by the picker (either surface) when the user resolves it. Wins
  over the band cache: if a choice is cached,
  `searchByHostnameDetailed` short-circuits before running the
  pipeline.
- `rejected:<site>` → `string[]`. Orgnrs the user said "Feil bedrift?"
  on for this site. The pipeline filters these out before scoring,
  and the band cache key folds the sorted set in
  (`band:<site>:rej:<a>|<b>`) so a fresh rejection doesn't serve
  the stale pre-rejection result. `addRejectedChoice` also clears the
  positive `picker-choice:<site>` if it equals the rejected orgnr —
  otherwise the choice would keep short-circuiting future
  resolutions back to the rejected entity.

All three keys honor the same 24h TTL; `forgetHost` removes all of
them for one site.

<!-- SECTION: failure-no-cache -->
## Failures never enter the band cache

`searchEnheterWithParams` THROWS on network failure,
timeout, or any non-2xx (429/503 included). `[]` means a genuine
2xx response with zero hits, nothing else — the pipeline must be able
to tell "no hits" from "couldn't ask".

The pipeline (`runPipeline` in `hostname-search.ts`) settles each
constituent query individually (`Promise.allSettled` via
`settleSearches`) and tracks a `complete` flag:

- **All queries succeeded** → result cached under the band key,
  exactly as before.
- **Partial failure** (some queries failed, others returned hits) →
  the best-effort result from the successful queries is returned to
  the caller, but the band cache is NOT written.
- **All queries failed** → `{band: 'none', candidates: []}` is
  returned, NOT cached.

The title segmentation run (`runSegmented`) re-scores the plain run's
candidates, so it is complete only when its own queries AND that plain
run were: a failed plain query may hide a rival, and its `:seg:` entry
would otherwise serve a day-old answer the full run wouldn't give.

In both failure cases the next visit re-runs the pipeline instead of
serving a 24h "no match" — an offline or throttled moment must never
pin `{band: 'none'}` for a day. IP literals, intranet names and hosts
with no usable brand label are decided locally: never sent and never
cached, since internal host names have no business in storage (see
resolution.md § label-extraction). Picker-choice and rejected caches
are written only on explicit user action and are unaffected by query
failures.

All brreg fetches carry `AbortSignal.timeout(8000)`; a timeout rejects
the fetch and counts as a failure like any other (no retries).

<!-- SECTION: search-runid -->
## Search debounce + race guard

`src/lib/ui/manual-search.ts` (shared by popup and sidebar) uses a
monotonic `runId` token to drop stale search results when
the user keeps typing — the network can land calls out of order
otherwise. Changing the query clears the old rows immediately, since
a retry or selection on those rows would still act on the old query.

<!-- SECTION: load-runid -->
## Load-run-id guards

Both surfaces guard their loads with a monotonic token (same pattern
as manual search's `runId`): `src/details/controller.ts` with the one load sequence
from `src/lib/panel-follow.ts` (every flow that paints claims it — see
sidebar-sync.md § load-race-guards), so a sync or tab event that lands
while an older load is still fetching can't be overwritten by the
older response; `src/popup/popup.ts` with `loadRunId`, so rapid clicks
(manual hit → recent entry) can't paint the first-clicked, stale
company. In the popup every flow that awaits before it paints claims
it (`claim()` / `stale(id)`): a load, `init` before the tab resolves,
`reject`, `forget`, the picker's `pick` / `none` (claimed on the click,
before the stored choice lands), and `showEmpty` / `showError` before
their storage reads — so opening the search view over a load keeps the
load from painting over it (Escape then re-runs the load), and a pick
made from the search wins over a host lookup that lands late. Refresh
and the host grant check the same token before reloading. Panel
messages have their own sequence across the asynchronous open check:
opening search alone leaves the intended panel target unchanged.
