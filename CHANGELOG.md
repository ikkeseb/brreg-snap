# Changelog

All notable changes to brreg-snap are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/).
Browser-specific lines are prefixed `[chrome]` / `[firefox]`.

## [Unreleased]

## [1.6.6] — 2026-12-29

### Changed

- Searching by name shows the largest companies that begin with it
  first: «tine» gives TINE SA, «telenor» Telenor Norge. The register's
  own order is alphabetical and hid both. Up to three small
  companies named exactly what you typed keep their rows.
- «Ingen varsler i registeret» is now «Ingen varsler om selskapet», and
  with a website on screen it adds «Registeret vurderer ikke
  nettstedet.»: the green check is about the company, never the site.

### Fixed

- The panel keeps the most recent company picked in the popup even
  when an earlier check for an open panel finishes last.
- Changing a search immediately clears the old hits and retry button.
- A search started in the panel stays while the site it opened on is
  looked up, and while a slow company lookup is running.
- «Oppdater» in the popup no longer interrupts a newer search.
- A repeat lookup on the same site updates the suggested companies
  and their keyboard shortcuts without clearing a search.
- Revoking tab access keeps «Auto-oppdater» off even if an earlier
  permission check finishes later.
- Økonomi names the years with losses when a year is missing from
  the comparison.
- Økonomi keeps a filed report neutral when the company is bankrupt,
  deleted or under compulsory dissolution.

## [1.6.5] — 2026-12-06

### Changed

- The answer now arrives in the manner of its tone: checks are drawn, a
  warning is pressed in and a serious verdict is stamped.
- The panel shows where you move: the tab underline travels, tabs and
  drilled-into companies slide in from their side, and buttons and rows
  respond to a press. All of it is off with reduced motion.

### Fixed

- Switching tabs in the panel no longer loses the scroll position.

## [1.6.4] — 2026-11-18

### Fixed

- A branch opened from the popup stays the branch in the panel, with its
  «Avdeling» line.
- A failed drill-in keeps Back, Oppdater keeps the origin company's name
  on it, and «Glem valget» updates the panel's empty state.
- «Feil bedrift?» offers the company still remembered for the site
  instead of an empty result.
- The mail from «Rapporter feil treff» after «Feil bedrift?» no longer
  names the rejected result's method.
- The popup treats browser and extension pages as no site.
- «Rapporter feil treff» names the site's domain, as the privacy policy
  says, not the full hostname, and no site at all for an IP address or
  a local name.
- Lookups explicitly send no cookies.
- A company removed from the register (410) reads as not found, and an
  unexpected answer about accounts is no longer kept as «nothing filed».
- A hjemmeside field with several sites links to the first one, and
  Norwegian domains read decoded in the trust copy.

## [1.6.3] — 2026-10-25

### Changed

- The welcome page opens with «Slå opp bedriften med ett klikk.», the
  same line as the store listing, instead of «Hvem står bak nettsiden?».

## [1.6.2] — 2026-10-16

### Changed

- Dark mode is a cool graphite instead of a warm near-black, and the
  rules that open a table (the ledger, section heads, figures) are a
  mid-grey there instead of near-white lines. «Ingen varsler i
  registeret» is no longer a tinted green band: a plain divider, the
  green seal, nothing else. Warn and danger look as before.

### Fixed

- With access to data.brreg.no switched off for the extension
  (about:addons → Permissions in Firefox, site access in Chrome),
  Økonomi said «Kunne ikke hente regnskapstallene. Prøv igjen senere.»,
  and trying again never helped: the accounts register only answers an
  extension that holds that access. Økonomi now says «brreg-snap har
  ikke tilgang til data.brreg.no, så regnskapstallene kan ikke
  hentes.», and «Gi tilgang» asks for it and loads the figures. The
  popup says «Mangler tilgang til regnskapstallene.» with the same
  button; the prompt closes the popup, and the figures are there the
  next time you open it. Access given in the browser's own settings
  fills in the figures in an open panel too.

## [1.6.1] — 2026-10-16

### Changed

- `[firefox]` The add-on now also declares `websiteContent` data
  collection: the text you select and look up with «Slå opp «…» i
  brreg-snap» goes to data.brreg.no. Firefox asks once on update.

- The welcome page leads with the lookup itself: «brreg-snap slår opp
  bedriften bak siden i Brønnøysundregistrene: org.nr, status, ledelse,
  regnskap, konsern og eventuelle varsler.», instead of a line that
  ended «… og sier fra når noe er galt.»

## [1.6.0] — 2026-10-15

### Added

- Økonomi shows how the company has done over the last few years:
  «Utvikling 2022–2024», driftsinntekter and årsresultat for up to
  three years in aligned columns, with the unit once beside each label,
  and a plain sentence under them («Driftsinntekter ned 26 %, høyest i
  2024.») that also says when the result turned from profit to loss or
  back. A sentence never claims more than the years on screen show. A
  latest filing without figures still shows the years before it.

### Changed

- A new logo: a blue ribbon tied in an overhand knot replaces the gold
  «B», on the toolbar and store icons and at the head of the popup, the
  panel and the welcome page.
- The store name and short description say what you get for the
  company behind the site you are on, instead of the bare «brreg-snap»
  and «Slå opp norske bedrifter i Brønnøysundregistrene med ett klikk.»
- A danger verdict is a field framed in thin red on a faint tint: a red
  «✕ Alvorlig» kicker, then the sentence in large type with only the
  key word in red.
- When brreg can't be reached to check a site, the answer comes first:
  «Fikk ikke svar fra Brønnøysundregistrene» with «Prøv igjen», then
  the search. The heading «Fikk ikke sjekket …» that said the same is
  gone.
- A sole proprietorship names its owner: «Innehaver» in the popup and
  first under Ledelse in the panel.
- One way of saying things: every date reads «26. aug. 2026», every
  search field says «Navn eller org.nr», an org.nr that finds nothing
  reads «Fant ikke noe selskap med org.nr …», and missing accounts are
  explained in the register's words instead of «brreg sitt åpne API».
- Less repetition: the popup's search view drops the line under its
  heading that repeated the placeholder, the picker's «Eller søk selv»
  field starts empty instead of holding the site's name, and on a tab
  with no address the popup shows the logo alone over «Ingen nettside
  å slå opp».
- An org.nr that belongs to a branch: the «Avdeling: …» line mutes the
  part of the branch's name it shares with the parent, as Enheter does.
- The popup shows the loading outline under the site's name as soon as
  it opens, instead of a blank strip while it finds the company.
- The panel's back bar underlines on hover, «Kopier sammendrag» sits
  at the right edge with or without registry flags before it, and the
  equity bar's empty part is a hairline grey, not the loading grey.
- [chrome] Search fields no longer show Chrome's built-in clear «×»,
  the one control not drawn in the extension's own colours.

### Fixed

- With auto-sync off, a lookup in the popup could set or clear the
  toolbar badge of the tab the panel followed before. The badge now
  marks only the tab whose company is on screen.
- The focus ring inside a danger verdict is clearly visible; screen
  readers hear the equity bar's legend; «Endret nylig» keeps its
  neutral mark next to a merknad; the panel's back navigation no longer
  leaves an empty landmark.
- A site whose lookup partly failed could keep a cached direct answer
  where a complete lookup shows a picker.
- Short subsidiary keywords no longer match inside longer words (IT in
  SPIRIT, CARE in SKINCARE), and a site with æ, ø or å in its domain
  ties to the company that registered it.
- A failed roles fetch showed as a row that read like data («Roller:
  Kunne ikke hentes»); Ledelse now says it in a sentence, as Personer
  does: «Kunne ikke hente roller. Prøv igjen senere.»
- The panel's loading outline has a Kobling row only when the answer
  will, so the rows no longer jump when it fills in. A short company
  (a deleted one's Registrering) no longer scrolls into blank space
  before you use its tabs.
- Choosing a company from the picker, a search or the recent list
  with the keyboard puts focus on the result, and a failed lookup puts
  it on the error; «Oppdater» in the popup keeps focus on itself.
- At narrow panel widths a «·» no longer starts a line, a postcode
  stays with its place, a legal form («AS») or a count is no longer
  left alone on a line, and «Rapporter feil treff» stays at the right.
  In the picker, every row's tag sits in the same place.
- An amount too small for the Økonomi trend's unit («<0,1») reads
  exactly on hover and to screen readers («12 345 kr»), not rounded.

## [1.5.0] — 2026-10-06

### Changed

- More sites answer directly. A company that has the site registered
  and is named after it is the answer even when the domain runs the
  name together (alnaregnskap.no → ALNA REGNSKAP AS) or abbreviates it
  (vg.no → VERDENS GANG AS), and for sole proprietors and associations
  too.
- A company with the site registered is never «Fant ikke selskapet»:
  when nothing else supports it, it is a one-row picker to confirm.
- Fewer arbitrary answers: when several companies share a site and none
  carries its name, a shorter company name no longer decides
  (bunnpris.no is a picker).
- The picker says what it found: «Fant ikke selskapet bak …» when no
  row has the site as registered hjemmeside, «Står dette selskapet bak
  …?» when the one row has it, and a line of its own when several
  companies share the site. Every evidence tag explains itself on
  hover.
- Late accounts name the year that is missing («2025 ikke levert ·
  siste er 2023», «Regnskap for 2025 er ikke levert») instead of only
  the last year filed.
- A filed year without figures says why («tall ikke i åpne data»), and
  Økonomi no longer calls an older year «Siste innsendte» beside a
  newer filed one.
- A failed lookup says what to do instead of repeating its headline,
  and no longer offers «Rapporter feil treff».
- «Org.nr funnet i nettadressen» (was «adressen»); one person as daglig
  leder and styreleder is one line; the group's list is headed «N
  direkte datterselskaper».

### Fixed

- «Endret nylig» carried the amber warning mark under «Ingen varsler i
  registeret». Changes are information, not a warning.
- Long words in the panel broke mid-word at Chrome's side panel width;
  they now hyphenate.
- The panel's footer floated under short states; it sits at the bottom.
- «Rapporter feil treff» appeared twice on a mismatched site.
- The popup stays within the 600 px a browser gives it. A state that
  would pass it sheds detail in a fixed order until it fits: the year's
  money, a picker row's second line of activity, then where the org.nr
  was found. vg.no, bunnpris.no and a company in tvangsavvikling with a
  long name had their buttons under the footer.
- «TVANGSAVVIKLING» ran out of its stamp in both the popup and the
  panel; it is now set to fit.

## [1.4.2] — 2026-10-06

### Fixed

- A parent company's Økonomi figures and the popup's omsetning/resultat
  were the whole group's. brreg's open API now returns the group's
  consolidated accounts beside the company's own (and several years of
  each); the extension took the first row of the newest year, which was
  the consolidated one. It now always shows the company's own accounts
  (Telenor ASA: 678 mill. kr, not the group's 81 mrd.).
- The Økonomi note no longer claims the registry shares only the latest
  year as open data; it says the view shows the latest year.

## [1.4.1] — 2026-10-01

### Fixed

- Picker rows: the hover fill ran flush against the digit key on the
  left and the keyboard focus ring covered it. Hover and focus now
  underline the name and invert the key, and the ring sits outside the
  row like on every other list row.

## [1.4.0] — 2026-09-30

### Changed — the 1.4 design («Dossier, stamped») on both surfaces

- Loudness follows severity. When nothing is wrong the popup and the
  panel are a calm registry extract: paper, ink, hairlines, one quiet
  green band («Ingen varsler i registeret»). A warning gets a firmer
  band with the way out inside it («Feil bedrift? Velg en annen»). A
  bankruptcy, a deletion or a site claiming a company it isn't
  registered for is stamped: KONKURS, SLETTET, TVANGSAVVIKLING, IKKE
  KOBLET.
- The popup: form · city over the name, the org.nr as a copy button
  with «brreg.no ↗» beside it, daglig leder and styreleder on one
  line, then the answer, the ledger (Kobling · Status · Alder ·
  Ansatte · Regnskap with the latest omsetning and resultat), the
  konsern row, and «Åpne i sidepanel» + «Kopier sammendrag». Every
  state fits Firefox's 600 px popup cap. When the org.nr came from the
  page's address or title, an eyebrow says so («Org.nr funnet i
  sidetittelen»). On a spoofed site the company's facts sit under «Om
  selskapet — sier ingenting om dette nettstedet».
- The panel is rebuilt on the same view model and components: identity
  with the registry flags and «Kopier sammendrag», the answer, the
  ledger, the konsern row, merknader and «Endret nylig» after the
  ledger, then Oversikt · Personer · Økonomi · Enheter as a real
  tablist with counts.
- Oversikt gains Stiftet, Registrert, Aktivitet, Formål and Tidligere
  navn; Formål is shown only when it says something Aktivitet doesn't,
  and long texts fold to four lines with «Vis mer». Økonomi shows the
  latest filing with its currency, the equity share as a proportion
  bar, the «Årsregnskap (PDF)» years and «Kunngjøringer»; Enheter opens
  on the Konsern section (path to the top, direct subsidiaries, each a
  drill-in with «Tilbake til <selskap>») and lists the underenheter
  with copyable org.nr. Names that repeat the parent's («EQUINOR ASA
  AVD FORUS», «EQUINOR ALGERIA AS») show the shared part quieter.
- Place names read like names: «4035 Stavanger», «Mo i Rana», in the
  identity line, every address and the copied summary.
- The panel's masthead field is the search from every state: typing
  shows the hits (or «Nylig sett» while it is empty), Escape or
  «Tilbake» puts the previous view back without a new lookup — the
  open tab, the scroll position and the picker's digit keys included.
  The popup has the same search behind the magnifier.
- A compact head (seal · name · org.nr) sticks to the top of the panel
  once the identity is scrolled past; opening a tab from a link (the
  popup's konsern row) lands the tabs right under it. «Auto-oppdater»
  is a switch in the masthead with its consent as a band under it.
- The picker names its evidence per row: «hjemmeside» (the site is the
  company's registered website), «underside» (a page on it) or
  «navnetreff» (the name alone), with a digit key on each row and «0»
  for «Ingen av disse».
- Merknader from the registry (påtegninger) are quoted verbatim with
  their date, under the ledger; the answer counts them («1 merknad i
  registeret») instead of repeating the text.
- The toolbar button of the tab shows «!» or «✕» when the company
  behind the site has a warning or a stamp — from the popup and now
  from the side panel too, for the tab it follows. Cleared for
  everything else.
- Copying (the org.nr, «Kopier sammendrag») confirms on the button
  itself — the icon becomes a check, the text reads «Kopiert» — and is
  read out to screen readers; no floating toast.
- Light and dark follow the system; both measure ≥ 4.5:1 on every
  text, the stamp included. One focus ring everywhere.
- Fixed in both surfaces: a wrapped ledger action («Feil bedrift?») no
  longer starts its line indented, and «brreg.no ↗» never lands alone
  on a line under a provenance eyebrow.

### Added — a welcome page

- Installing brreg-snap opens one page, once: what it does, a calm and
  a stamped example (fictional companies, marked as such), the three
  ways to look a site up — the toolbar button (with the pin step on
  Chrome), the keyboard shortcuts as they are actually bound, the
  right-click menu — and the privacy line. It makes no request and
  stores nothing.

## [1.3.1] — 2026-09-23

Correctness and privacy patch. brreg's open API changed after 1.3.0
shipped, and several facts on screen had quietly become wrong.

### Fixed — wrong data

- Board members who have left were shown as current: brreg now marks
  them `avregistrert` instead of `fratraadt`. They are shown as
  resigned again and never picked as daglig leder or styreleder.
- Accounts filed in USD or EUR (Equinor, Aker BP, Mowi …) were
  labelled «kr». Amounts now carry the filing's currency.
- Banks and insurers got «Prøv igjen senere» in Nøkkeltall, which could
  never succeed — brreg's open API doesn't serve their special
  accounts. The tab now says so, and the verdict's Regnskap cell reads
  the latest filed year from the company record, so it is back for
  banks too.
- «Ansatte: Ingen» for companies with 1–4 employees (brreg only flags
  "has employees" below five). Now «1–4».
- «Alder» counted from the register's 1995 start date for every older
  company; it now uses the founding date (Equinor: stiftet 1972).
- Underenheter were cut at 100 with a wrong count; now «Viser 100 av
  133». A failed roller/underenheter fetch said «Ingen registrerte»;
  it now says it couldn't be fetched.
- Konkurs, avvikling and slettet show their date where brreg has one;
  a deleted entity no longer gets a guessed employee count; the
  bostyrer's name shows for bankruptcies.
- A part that couldn't be fetched is never shown as absent: the
  popup's ok and warn bands say «Noe kunne ikke hentes: roller,
  regnskapstall, konsern»; the panel's Konsern section says the tree
  couldn't be fetched (retry via «Oppdater») and «Endret nylig» says
  when the change feed failed.
- «Feil bedrift?» on a page that carries an underenhet's org.nr now
  rejects that org.nr, not only the parent shown, so the site is not
  matched to the same company again. It is also offered under a
  KONKURS / SLETTET stamp when the site isn't the company's registered
  website.
- The panel stamps a bankrupt company's status into «Nylig sett» like
  the popup does, so the mark no longer disappears after a panel visit.
- Races: a company picked from the popup's search while «Tilbake til
  treffet» or a picker choice was still resolving is no longer replaced
  by the late answer; the search view opened over a load is not torn
  down by it; a closed search can't announce its late result; a picker
  row clicked while the previous choice was being stored is ignored
  (the company stored is the company loaded). Opening and closing the
  popup's search keeps the tab's badge.
- Keyboard focus survives the panel's background rebuilds: the 30 s
  «Hentet for …» tick updates the text in place, and a same-company
  sync puts focus back on the equivalent control. The panel's search
  view opened during a load is operable (main is no longer inert).
- Confident wrong matches: sbanken.no → Tidsbanken, obos.no → OBOS
  Felleskost (now OBOS BBL), medium.com / bbc.* → unrelated Norwegian
  namesakes. An automatic match now needs the company's registered
  website to match the site; name-only guesses go to the picker. A
  site's own company under avvikling or konkurs is no longer hidden.

### Privacy

- Auto-sync (opt-in) looked up tabs even with the sidebar / side panel
  closed. The open panel now owns the tab listeners, so a closed panel
  looks nothing up, and each panel follows only its own window.
- Turning auto-sync on first says what is sent and to whom, before the
  browser asks for tab access.
- Only the site's registrable domain is sent (dnb.no, not
  nettbank.dnb.no). IP addresses and reserved local names (localhost,
  .local, .lokal, .internal, .intern, .lan, .home.arpa, .priv …) are
  never sent.
- `[firefox]` The add-on now declares `browsingActivity` data collection:
  the visited site's domain goes to data.brreg.no, never to the
  developer. Earlier versions declared "none", which was wrong. Firefox
  140+ asks existing users to accept this once when updating.
- PRIVACY.md and both store listings rewritten against the code.

### Added

- Typing or pasting an orgnr in search (also «Org.nr. 984 851 006» or
  «NO 984 851 006 MVA») opens the company. A branch (underenhet) orgnr
  opens its parent with an «Avdeling» note — also when the orgnr comes
  from the page itself.
- The sidebar footer says when the data was fetched, with «Oppdater».
- The popup shows «Omsetning» for the latest year.
- Brønnøysundregistrene / NLOD 2.0 attribution in both footers.

### Changed

- Escape in the picker no longer records «Ingen av disse».
- Narrow side panels stack the Oversikt rows; the underenheter table
  scrolls inside its card instead of the whole panel.
- The orgnr copy button can no longer get stuck on «Kopiert!».

### Internal

- Store uploads come from the CI release artifacts only; LF line
  endings are enforced, and `package:source` archives the tag.
- Session cache: best-effort writes, expiry sweep, per-entry TTL.
- Anonymised, live-shaped fixtures for every fixed case (571 tests).

## [1.3.0] — 2026-07-05

Frontend overhaul release — the first store release since 1.1.0
(1.2.0 was tagged but deliberately not submitted; its changes ship
here).

### Added

- **Verdict strip**: a row of status / age / employee-count / filing
  cells under the company name on both surfaces, answering "can I
  trust this company?" at a glance. Age under 1 year and a missing
  filing for an accounting-obliged form (AS/ASA/SE, past the 2-year
  grace) are flagged amber; konkurs/slettet red. A signal whose fetch
  failed is omitted entirely — never rendered as "not filed". The
  popup now also fetches regnskap (same 24h cache) to feed it.
- **Light theme**: both surfaces follow the OS via
  `prefers-color-scheme` (shared semantic token layer; amber accent
  darkened in light mode for contrast).
- The sidebar empty state now shows the same "Nylig sett" recents list
  the popup has.
- A "← Tilbake" link on drilled-in entities (parent / role-holder) —
  the sidebar has no browser chrome, so Back was effectively
  unreachable without it.
- Picker candidates show their keyboard-shortcut digits (1–4, 0) as
  visible badges.

### Changed

- All load errors now map to plain-Norwegian messages (timeout,
  offline, unknown orgnr, rate-limit, brreg 5xx) instead of raw API
  errors, in both surfaces.
- When the hostname lookup itself fails (offline, brreg down), the
  empty state now says the check could not be performed instead of
  claiming "Ingen bedrift identifisert" — a failed search is not a
  confirmed no-match. Same principle in the Nøkkeltall tab: a failed
  regnskap fetch says so instead of "Ingen regnskap registrert".
- Dates render as "12. sep. 2002" and counts with Norwegian
  thousand-separators across both surfaces.
- System font stack replaces the Inter declaration (Inter was never
  bundled and the CSP blocks remote fonts — it rendered for nobody).
- Manual-search and recents rows are real buttons with aria-live
  result announcements; copy-to-clipboard failures now give visible
  feedback.

### Fixed

- Registry pill spelling: "Foretaksregistret" → "Foretaksregisteret"
  (likewise Stiftelses- and Frivillighetsregisteret).
- Deleted entities no longer render an empty "Kontakt" card.

### Internal

- One shared CSS token layer (`src/styles/shared.css`) replaces the
  copy-pasted component styles; surface CSS keeps layout/scale only.
- Shared flag derivation (`primaryStatusFlag`, `deriveRegistryFlags`)
  ends the popup/sidebar duplication of status-pill logic.
- A browser preview harness (`scripts/preview/`) runs the real built
  bundles against the live brreg API in a plain tab for visual work
  and screenshot automation.
- 232 → 340 tests.

## [1.2.0] — 2026-07-04

### Added

- Side-panel Nøkkeltall now derives **Gjeld** and **Egenkapitalandel**
  from the latest filing, with losses and negative equity flagged in
  red. (A multi-year trend table with year-over-year deltas is also
  built when brreg returns more than one filed year, but the open
  Regnskapsregisteret API currently serves only the latest year, so the
  single-year detail view is what renders in practice — see
  `docs/notes/brreg-api.md`.)
- **Styreleder**, **Revisor** and **Regnskapsfører** are surfaced in the
  side-panel overview (and Styreleder in the popup) from the roller
  response already fetched for daglig leder.
- Næringskode now shows its code next to the description
  ("… (62.020)").
- The popup reached registry-flag parity with the side panel
  (Stiftelsesregistret, Frivillighetsregistret).
- A skeleton loader in the popup, matching the side panel.
- **In-panel drill-in**: clicking a parent enhet or a company
  role-holder (auditor / accountant / corporate board member) loads it
  in place, with browser Back/Forward support. Dissolved entities stay
  plain text (they would 404). The active tab is deep-linked via `?tab=`
  and restored on load.
- Role rows flag deceased persons (død) and dissolved entities
  (slettet); the underenheter table flags wound-down sub-units
  (Nedlagt).
- Keyboard: manual-search and recents rows are now operable with Space
  as well as Enter and expose a button role; Home/End jump to the
  first/last side-panel tab.
- Empty tabs (no roles / no underenheter / no regnskap) now show a quiet
  inline placeholder icon above the message, built CSP-safely with no
  external asset.

### Changed

- The UI accent is now the amber brand colour across both surfaces; the
  exploratory teal `data-accent` override is no longer shipped.
- Visual polish from a side-panel-width design review: the side-panel
  tablist now fits all four tabs without clipping "Enheter"; the
  Nøkkeltall trend figures drop the repeated " kr" (kept in the balance
  block) and no longer wrap mid-number; and registry-membership flags
  (MVA / Foretaks- / Stiftelses- / Frivillighetsregistret) render as
  quiet outlines so the status pill (Aktiv / Konkurs / …) reads first.
- Egenkapitalandel that is thin but non-negative (below 15 %) is now
  flagged amber as a caution; negative equity stays red. This is a
  two-band caution, not a full green/amber/red rubric.
- Role rows now split the muted role label from the strong subject name
  ("Styreleder: **Kari Nordmann**") so the eye lands on the name rather
  than the repeated role boilerplate.
- The redundant card heading on single-card tabs (Roller / Nøkkeltall /
  Underenheter) is now hidden visually — the tab already labels the
  panel — while staying in the accessibility tree for screen readers.

### Fixed

- A dissolved (slettet) entity no longer shows a green "Aktiv" flag in
  the popup or side panel. The registry returns a minimal body with a
  `slettedato` for deleted entities — where the konkurs/avvikling
  booleans the status pill used to check are absent — so both surfaces
  now derive status through a shared helper that flags these
  **Slettet** (red). Present since 1.1.0.

### Internal

- Consolidated the duplicated `storage.session` TTL cache into
  `src/lib/session-cache.ts`, the two `makeFlag` copies into one shared
  pill, and added `findRoleHolder` (generalising `findDagligLeder`) plus
  a DOM-free `src/lib/regnskap.ts`. New unit tests cover the cache,
  role-holder lookup, regnskap derivations, and the næring/percent
  formatters.

## [1.1.0] — 2026-06-10

### Added

- `[chrome]` Chrome / Chromium support from the same source tree
  (`BROWSER=chrome` build). Chrome's side panel (`sidePanel`) replaces
  the Firefox sidebar; popup lookup, context menu, manual search,
  picker, recents and click-to-copy all work. Engine differences are
  isolated in `src/lib/platform/` with no third-party polyfill (a
  ~3-line `browser`→`chrome` shim), preserving the zero-runtime-
  dependency guarantee. Live on the Chrome Web Store since 2026-06-07.
- `[chrome]` Auto-update on tab switch ("Auto-oppdater ved fane-bytte")
  is now at parity with Firefox — `tabs` is a runtime opt-in in the
  Chrome manifest, requested only when the user enables the toggle.

### Changed

- Hostname→orgnr resolution improvements (no curated data, as
  always): orgnr extraction now accepts the canonical spaced format
  ("982 463 718"), requires the first digit to be 8/9 (matches the
  entire live registry; cuts chance-valid junk), normalizes brreg's
  free-text `hjemmeside` field before scoring, handles multi-part
  TLDs (`company.co.uk` no longer searches for "co"), and decodes
  punycode hostnames so æ/ø/å domains resolve.
- Manual-search failures now show an inline error with "Prøv igjen"
  instead of wiping the search UI; the full error state also gained a
  retry button.
- Removed the manual refresh button from the side panel (both engines).
  It couldn't follow the active tab without `tabs`, and with auto-sync
  on the panel already follows live, so the refresh icon promised a sync
  it couldn't deliver; the footer "Oppdatert" freshness stamp stays.
- `[firefox]` Packaged `.xpi` no longer ships sourcemaps or
  `icons/README.md` (~263 KB → 43 KB). No change to executed code —
  maps remain in the build dir for local debugging and the full
  TypeScript source ships in the source zip used for AMO review.

### Fixed

- `[firefox]` Auto-update on tab switch (and the context-menu item)
  silently broke on Firefox during the Chrome port: the background
  switched to `browser.contextMenus`, which is `undefined` on Firefox
  under the `menus` permission, so the top-level access threw and
  aborted background-module evaluation before the auto-sync tab
  listeners registered. The context-menu API is now selected per engine
  (`browser.menus` on Firefox, `chrome.contextMenus` on Chromium) via
  `src/lib/platform/menus.ts`. Caught in pre-release testing — never
  shipped; the background test mock now mirrors each engine's namespace
  so a regression can't slip through again.
- Network failures (offline, timeouts, 429/5xx) are no longer cached
  as "no match" for 24h — the brreg search client now distinguishes
  errors from genuinely-empty results, and the resolution pipeline
  only caches a verdict when every constituent query succeeded. The
  next visit retries.
- All brreg fetches now carry an 8s timeout (`AbortSignal.timeout`),
  so a hung connection can't leave the popup/sidebar spinner running
  forever.
- Out-of-order auto-sync broadcasts: a slow resolution for a previous
  tab can no longer overwrite the sidebar after a fast tab switch
  (monotonic event sequencing in the background script).
- Popup gained the same load-race guard the sidebar has — rapid
  clicks can't paint a stale company.
- The sidebar no longer steals keyboard focus from the page when
  auto-sync lands on an unresolvable site, and stale footer metadata
  ("Synket fra …") no longer survives into empty/picker states.

### Internal

- ~300 lines of duplicated popup/sidebar UI logic consolidated into
  shared `src/lib/ui/` modules (picker, manual search, tab
  resolution, source label).
- GitHub Actions CI: typecheck, lint, tests, both builds, web-ext
  lint, `pnpm audit --prod`, and a manifest-invariants step that
  enforces the security non-negotiables on every push.
- Manifest version is now stamped from `package.json` at build time
  (single source of truth; Firefox manifest stays byte-identical when
  versions match).
- Builds work in a native Windows shell (`.npmrc` `shell-emulator`).
- Characterization tests for `format` and `recent`, platform-layer
  tests (engine detection + sidebar adapter), Chrome-mode background
  dispatch, and a new `brreg.ts` error-contract suite. 105 → 232 tests.
- Removed an inert `web-ext-config.cjs` (was never loaded; packaging
  options are now explicit CLI flags).

## [1.0.1] — 2026-06-06

### Fixed

- More reliable org-number resolution: a chance-valid 9-digit number in
  a URL or page title no longer shadows the real company. An explicit
  named `?orgnr=` parameter wins; otherwise a bare 9-digit is trusted
  only when it is the single mod-11-valid candidate, else the extension
  abstains to the hostname search / picker rather than showing a
  confidently-wrong hit. Reconciled the hostname benchmark to import the
  shipped scoring (confirms 0 auto-wrong resolutions).

## [1.0.0] — 2026-05-16

First public release. Renamed from the internal `brreg-now` working
name; functionality unchanged from the pre-1.0 development branch.

### Features

- Popup-only architecture: click the toolbar icon on any Norwegian
  company website to get a snapshot from Brønnøysundregistrene —
  legal name, status flags, business and postal address, NACE code,
  employee count.
- Sidebar panel with a deeper layout: board members (`STYR` /
  `LEDE`), latest filed regnskap with key figures, underenheter,
  parent enhet.
- Hostname → orgnr resolution via a multi-query brreg pipeline with
  confidence scoring. Three outcomes: auto-resolve when one
  candidate is clearly ahead, surface a "Mente du …?" picker when
  several plausible companies tie, fall back to inline manual
  search when none match confidently.
- "Feil bedrift? Vis alternativer" override on host-resolved auto
  matches — re-runs the pipeline with the rejected candidate
  filtered out.
- Click-to-copy on orgnr digits anywhere in the popup or sidebar.
- Optional auto-update on tab switch via a runtime-requested `tabs`
  permission (off by default, toggle in the sidebar header).
- Context-menu item ("Vis i brreg-snap sidebar") on any http(s) page.
- Responses cached in `storage.session` for 24h.

### Security

- No content scripts. No DOM access on the pages you browse.
- Only `data.brreg.no` in `host_permissions`. No third-party calls,
  no analytics, no telemetry.
- CSP keeps `default-src 'self'` with `base-uri`, `form-action`, and
  `frame-ancestors` all `'none'`. No `unsafe-inline`, no remote
  scripts, no `eval`.
- `tabs` is the only optional permission and is runtime-requested
  via Firefox's prompt — install-time permissions stay
  `activeTab` + `storage` + `menus` + the brreg host.
- Zero runtime dependencies in the shipped bundle.

[Unreleased]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.6...HEAD
[1.6.6]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.5...v1.6.6
[1.6.5]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.4...v1.6.5
[1.6.4]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.3...v1.6.4
[1.6.3]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.2...v1.6.3
[1.6.2]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/ikkeseb/brreg-snap/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/ikkeseb/brreg-snap/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/ikkeseb/brreg-snap/compare/v1.4.2...v1.5.0
[1.4.2]: https://github.com/ikkeseb/brreg-snap/compare/v1.4.1...v1.4.2
[1.4.1]: https://github.com/ikkeseb/brreg-snap/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/ikkeseb/brreg-snap/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/ikkeseb/brreg-snap/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/ikkeseb/brreg-snap/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/ikkeseb/brreg-snap/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/ikkeseb/brreg-snap/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/ikkeseb/brreg-snap/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/ikkeseb/brreg-snap/releases/tag/v1.0.0
