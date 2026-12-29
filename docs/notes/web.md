# The web page

`src/web/`, built by `vite.web.config.ts` into `dist-web/`: brreg-snap
for a phone, where extensions don't run. Paste or share a link, get the
panel's answer. A static page; every lookup goes from the visitor's
browser to `data.brreg.no`.

<!-- SECTION: one-panel -->
## It is the panel

Past the front page the page runs the panel's controller and painter
(`src/details/`) with its own dependencies (`src/web/main.ts`). A lookup
plays the part a tab plays in the extension: a url, maybe a title, an id.
`controller.followTab` resolves it, so load tokens, the picker, «Feil
bedrift?», «Glem valget» and drill-ins are the panel's, and a change to
them is a change here. Check both when you change `src/details/`.

`src/web/platform.ts` supplies the `browser.*` the shared modules use,
which is storage and nothing else. Both areas sit in `localStorage`: a
phone drops `sessionStorage` with the tab. The cache keeps its own
expiry (`docs/notes/cache.md`).

What differs from the panel:

- **No figures.** Regnskapsregisteret sends no CORS header
  (`docs/notes/brreg-api.md` § `cors`), so `loadCompany` is called with
  `regnskap: false`, nothing is requested, and Økonomi points at the
  annual report's PDF. The ledger's Regnskap row comes from the Enhet and
  still says which year is filed. A proxy would give the figures and cost
  the page its one promise: that no one but the register sees the lookup.
- **Always dark.** Firefox with `privacy.resistFingerprinting` reports a
  light preference whatever the user chose, so `src/web/web.css` sets the
  dark tokens itself. They repeat the dark block in
  `src/styles/brreg.css`.
- **Focus.** A phone's field never takes focus by itself: the keyboard
  would cover the answer.

<!-- SECTION: address -->
## Reading a paste, and where a link goes

`src/web/lookup.ts` reads what was pasted. A link always wins over an
org.nr beside it or inside it, however the text names it: whoever wrote
the message chose both, and only the link is where you end up. So
`main.ts` resolves with `readOrgnr: false`, where the extension also reads
an org.nr from the url and the title. Links to more than one
site are put to the user, since a message can lead with a genuine one,
and nothing in the text is skipped, since the other could hide there.

The rule for a change here: the page may never name another site than the
one `new URL()` opens for the same text, unless it warns or asks. A link
no browser could open is said to be broken, never guessed at.
`addWhole` in `lookup.ts` is the net: it reads each word as a browser
would and asks when that leads elsewhere, and `acrossBreak` does the same
for a host cut by a tab or a line break, as far as it goes (§ before-deploy). Try a change against `new URL()` over many separators between a known name and
another domain, bare and wrapped in a message, before you trust it.

`src/web/address.ts` says where the link goes: the registrable domain in
ink, what stands before it muted, and a warning when that part poses as a
domain of its own (`brreg.no.example.com`), when anything stands before
an «@» (`brreg.no@example.com`), or when characters pass for others: any that
no .no domain can have, or an accent on a posed ending
(`brreg.nó.example.com`).

When nothing is found, the page says what that does and does not mean,
and that a shop must state its org.nr. Under a posed address it says
neither, since both would send people into the site: it says to type the
posed address by hand.

It states what the address says and never judges the site. There is no
list of good or bad sites, for the reason there is no hostname → orgnr
table (`AGENTS.md` § No curated data).

<!-- SECTION: address-bar -->
## The address bar

`/#dnb.no`, `/#984851006`, `/#984851006/okonomi`
(`src/web/web-history.ts`). The lookup lives in the fragment, which a
browser does not send, so the host of the page never sees it. A site that
answered by itself keeps its domain in the address; a company someone
picked is named by its org.nr, since a picker choice stays on the device.

A new lookup is a new history entry, so the phone's Back leads from a
result to what was there before it.

<!-- SECTION: install -->
## Installed, and shared to

The manifest's `share_target` puts what was shared in the query of `/`.
`src/web/sw.ts` answers every navigation from its own cache, so with the
worker in place that query never leaves the phone, and `main.ts` moves it
out of the address bar at once. If the browser has dropped the worker and
kept the app, the next share does reach the host of the page, once: a
static host, whose request log is then the place it could show. Android's Chrome is the one that
offers both the install and the share target; iOS and Firefox have no
`share_target`, and there the clipboard is the way in.

That one share breaks a promise: § before-deploy.

The worker lists every built file and is stamped at build time
(`vite.web.config.ts`). Headers, the strict CSP among them, are in
`public/web/_headers`; `pnpm preview:web` serves `dist-web/` with them.

<!-- SECTION: before-deploy -->
## Open: settle before the page is deployed anywhere

- **A share can reach the host.** After the browser has dropped the worker
  (§ install) the next share goes to the host of the page, against «ikke
  innom oss» on the front page (`src/web/index.html`). Drop the share
  target, or say so where the user meets it. A POST would not help:
  without the worker the host gets the body too.
- **A host cut by a line break can still be named wrong.** A browser joins
  the lines. `acrossBreak` asks when the next line brings a dot of its own,
  so a cut inside or right before the last label passes («dnb.co», «m»):
  it looks like a link with a word under it. It also looks only when one
  link was found, gives the first other reading only, and stops at a
  length. Consider refusing a link whose host ends at a break and asking
  for the link alone, instead of one more rule.
