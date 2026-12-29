# Sidebar sync

Source: `src/details/{controller,main,painter}.ts`, `src/lib/panel-follow.ts`,
`src/lib/panel-protocol.ts`, `src/lib/tab-sync.ts`,
`src/popup/popup.ts`, `src/background/background.ts`.

<!-- SECTION: panel-hosted-auto-sync -->
## Auto-sync runs in the panel, never in the background

With «Auto-oppdater» on (stored toggle + runtime `tabs` grant), the
panel page itself registers `tabs.onActivated` / `tabs.onUpdated`
(`createTabWatcher` in `tab-sync.ts`), filtered to its own window
(`windows.getCurrent()` from a sidebar / side-panel document returns
the window hosting it), and resolves with the same picker-aware
`resolveTabContext` it uses at startup. The panel document exists only
while the sidebar / side panel is open, so closing it stops every tab
lookup and every brreg request by construction — the promise
PRIVACY.md makes. The background registers no tab listeners at all
(pinned by `tests/background-module.test.ts`), so the Chrome service
worker isn't woken on every tab switch either.

The toggle, an external revoke (`permissions.onRemoved`) and a flip in
another window's panel (`storage.onChanged`) attach / detach the
listeners live. The listeners for permission and settings changes are
registered before reading the initial state. A revoke invalidates any
pending read or grant so it cannot reattach the watcher.
`onUpdated` follows only URL changes of the active tab
in this window: `followsUpdate` is the gate on both engines, and only
Firefox also gets a registration filter (Chrome throws on one; see
`docs/notes/platform.md` § onupdated-filter).

<!-- SECTION: sendmessage-not-setpanel -->
## Messages repaint an open panel; each names its window

A global `sidebarAction.setPanel({panel: url})` repaints an open
sidebar in one window only. Firefox keeps one panel URL per extension
(`this.panel` in `ext-sidebarAction.js`); `updateOnChange(null)` walks
the windows oldest first, and only the first sees the URL change and
reloads its open sidebar. That need not be the sender's window. So the
popup (after resolving the tab, and on «Ingen av disse») and the
context menu send a `runtime.sendMessage` the open panel applies in
place. The shape lives in `panel-protocol.ts`: `{type:'sync', windowId,
tabId, orgnr, host, method}`, `{type:'no-match', windowId, tabId, host}`,
or `{type:'search', windowId, tabId, query}` (the selection lookup's
text, see permissions-model.md § commands-and-selection). Don't
switch to a per-window `setPanel({windowId})`: against the one shared
`this.panel`, every tab switch in the other window would then count as
a URL change and reload that window's open sidebar.

`runtime.sendMessage` reaches every extension page, and each browser
window has its own panel document, so every message carries the
sender's `windowId` and the panel drops the rest (`isForWindow`; a
panel that couldn't learn its window takes none). `method` travels
with a sync so «Feil bedrift?» shows in the panel exactly when it
shows on the sender. `tabId` (optional; dropped unless a non-negative
integer) names the tab the message is about, which the panel follows
from then on (ui.md § badge). A missing listener (panel closed) rejects
`sendMessage` — expected, swallowed in `notifyPanel`.

The popup only messages an open panel; it no longer calls `setPanel`
for that (it only left a global panel URL behind for a later open).

<!-- SECTION: active-tab-on-load -->
## On open the active tab wins; the panel URL is a stamped hint

`sidebar.setPanel` sets the GLOBAL panel URL on both engines, and it
outlives the open it was set for. Only gestures that also open the
panel set it (popup link, context menu, Chrome's open-panel command),
via `panelPath(target, now, windowId)`:
`details.html?orgnr=…&at=<ms>&w=<id>`, `?nomatch=<host>&at=…&w=…`, or
from the selection lookup `?orgnr=…&m=manual&at=…&w=…` / `?q=<text>&at=…&w=…`.

`w` is the window the open was for. The same global URL can load in
another window: a later open there, or the Firefox reload above, which
hits the oldest window's open sidebar. `readPanelHint` then returns no
hint at all, fresh or leftover, so that panel shows its own tab (or
the empty state), never the other window's company. A panel that
couldn't learn its window takes no hint that names one. The popup's
plain `href` (middle- or shift-click, maybe into a new window) names
none.

Known limit: every open stamps a new `at`, so on Firefox a context-menu
or popup-link open also reloads the sidebar that is already open in
the oldest window, losing its drill-in history, open tab and scroll.
When that is the opener's own window, the reload lands on the requested
company. Skipping `setPanel` when the panel is already open would need
`isOpen`, which can't be awaited inside the gesture.

On load (`chooseStart` in `panel-follow.ts`, tested there):

1. A fresh hint (`at` within `PANEL_HINT_FRESH_MS`) wins unless the
   active tab already resolves to it — then the tab's resolution is
   used, since it carries the host label and method. This keeps e.g. a
   manual pick in the popup when the user opens it in the panel.
2. Otherwise a readable active tab wins. A leftover `?nomatch=X` or
   `?orgnr=A` never overrides the page the user is on now.
3. Only when the tab can't be read (no `activeTab` grant, no `tabs`
   opt-in) does a leftover hint apply. A hint orgnr is shown without a
   host label: it didn't come from this tab.

Selection-lookup hints bend two of these: a `?q=` query applies only
while fresh (a leftover never re-sends the selected text, even with an
unreadable tab), and an orgnr carrying `m=manual` is never "explained"
by the tab — it stays the user's pick, with no host label.

The tab is readable when `tabs.query` returns a URL — Firefox grants
`activeTab` on the user action that toggles the sidebar (sidebar icon,
toolbar action, shortcut) and on the context-menu click. The panel's
own page (opened as a normal tab) counts as unreadable, so it never
sends its extension id to brreg as a hostname.

<!-- SECTION: no-match-broadcast -->
## `no-match` makes the panel resolve the host itself

The context menu resolves only synchronously (gesture stack, see
permissions-model.md § gesture-stack). On a miss it sends
`{type:'no-match', windowId, tabId, host}` and the panel runs the picker-aware
host search — the one resolver, which can show the picker and keeps
the resolution method. The popup sends `no-match` after «Ingen av
disse» so an open panel clears the stale company.

<!-- SECTION: load-race-guards -->
## One load token; every flow that paints checks it

`controller.ts` has one `createLoadSequence()` (`panel-follow.ts`). The
painters (`loadOrgnr`, `showPicker`, `showEmpty`) claim a token
themselves; flows that await before painting — startup, a tab event,
a no-match probe, the «Feil bedrift?» reject flow (the `reject`
intent) — claim one when they start and return after any
await once it's stale. A sync message claims one even when it keeps
the view, so an older tab event can't paint over it. Arrival order,
not network order, decides what ends up on screen. There are no manual
bumps to forget. Races pinned in `tests/panel-follow.test.ts` and
`tests/reject-flow.test.ts`. A picker choice is applied only while that picker is
still on screen. A painter that fetches after painting checks its
result's `isStale()`, which compares with the load on screen
(`shownLoad`), not the token, so a sync that keeps the same company
doesn't cut it off.

The popup's `loadAndRender` keeps its own `loadRunId` (manual result
then a recent entry in quick succession must paint the second). Stale
runs return silently after every await — including the error path.

<!-- SECTION: same-view-keep -->
## A sync or tab event for what's on screen keeps it

`sameView` compares the incoming view with the settled one (company by
orgnr, picker by host and displayed rows, empty state by host and
degraded flag; an empty state that carries a
search query never matches, since the user asked for that search). A
match keeps the rendered
content — no skeleton, scroll, focus, open tab and «Data hentet» stamp
stay put, a half-typed manual search survives — and only refreshes the
footer host, method and history entry. Auto-sync fires on every URL
change of the active tab, most of which stay on the same company.
If a retry changes the picker rows on the same host, the panel updates
the rows and their digit shortcuts in place, preserving a manual search.

<!-- SECTION: background-repaint-etiquette -->
## Background repaints must not steal focus or lie in the footer

With auto-sync on, the panel repaints on tab switches while the user
is working in the page. The rules, in `controller.ts` and `painter.ts` unless noted:

- `showEmpty` focuses the manual-search input only when
  `document.hasFocus()` — an unconditional `focus()` yanked the
  keyboard out of the page on every switch to an unresolvable site.
- Every non-result paint re-renders the footer without the «Hentet
  for … · Oppdater» freshness row, which described an entity no longer
  on screen, and its 30 s tick runs only in the result state.
  `paintResult` puts the row back on the next successful load.
- The stamp is the data's age (`loadCompany`'s `fetchedAt`, the
  oldest cached part), never the paint time: a cache hit can be a
  day old. See `docs/notes/cache.md` § 24h-session.
- The site travels with a view only when the company was resolved
  from the page: it drives the Kobling row, the eyebrow and «Feil
  bedrift?» (`docs/notes/resolution.md` § kobling). A drill-in, a
  manual-search pick and a recents pick clear it (the `drill` intent,
  `loadPick`), and the popup sends no host with a manual pick
  (`syncSidebar` in `popup.ts`).

<!-- SECTION: shared-ui-modules -->
## Popup and sidebar share their resolution UX via `src/lib/ui/` and `src/lib/view/`

The "Feil bedrift?" reject flow (`rejectChoice`), the debounced manual
search (incl. inline error + "Prøv igjen" retry — manual-search
failures never flip the panel to the full error state), the recents
stack and the active-tab resolution cascade (`resolveTabContext`,
`TabContext`, `ResolutionMethod`) live in `src/lib/ui/{reject-flow,
manual-search,recent,resolve-tab,flags}.ts`. The markup — picker rows
with digit shortcuts and «Ingen av disse», search rows, the identity,
answer and ledger — is the pure components in
`src/lib/view/components/`. The surfaces keep only their side effects
(URL params, load tokens, panel messages) in callbacks. Fixes to that
UX land there, once.

The panel's masthead field is its manual search from every state:
typing keeps the current view aside as live DOM and shows the search
view; Escape or the back bar puts it back without a refetch. Any paint
from the controller (a sync, a tab event, a pick) discards the aside.
