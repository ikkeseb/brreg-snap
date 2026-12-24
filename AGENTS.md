# AGENTS.md

Guidance for coding agents in this repository. `CLAUDE.md` only imports
this file; edit this one. Machine- and account-specific rules for the
maintainer's own sessions live in a local, gitignored
`maintainer/AGENTS.md`: read it when it exists. A linked worktree has
no copy; read the main checkout's (the first path `git worktree list`
prints).

## Active work + release rules

The backlog lives in the maintainer's gitignored `maintainer/` folder,
named in `maintainer/AGENTS.md`. Release state lives in git tags
(`v*` = tagged release, `amo-submission-*` / `cws-submission-*` = what
was uploaded to each store) and GitHub Releases. Store state is never
written down; run `pnpm store-status` (`--deep` compares the served
packages with the Release).

- Work lands on `dev`: a feature branch merges into `dev` once reviewed
  and its fast checks are green (the pre-push hook runs them). CI is the
  full gate: `pnpm verify` and the browser smoke on every push and PR to
  `main` and `dev`, and red there is fixed forward first. `dev` → `main`
  only on the maintainer's explicit word, after green CI on the commit
  `main` moves to; releases are cut from `main` (`docs/release.md`): the
  release commit is the one push to `main` ahead of its CI, since
  `pnpm release` runs the full gate on it before tagging and
  `release.yml` runs it again on the `v*` tag.
- A user-visible change adds its line under `## [Unreleased]` in
  `CHANGELOG.md` on the same branch; the release notes are built from
  that section.
- The one public contact, everywhere: `sebastian@nuez.no`.
- Releasing and store publishing (`pnpm release`, the generated
  submission kit, `release.yml`, `publish.yml`): `docs/release.md`.

## Definition of done

The verification rungs, lowest first; they are the surfaces to name
when reporting a change as done:

1. **Fast checks pass locally, then CI is green once it lands on `dev`.**
   Locally that is `pnpm verify:fast` (the pre-push hook runs it), plus
   the one full-gate step that covers what changed when the fast set
   cannot see it (`pnpm check:docs` for a doc reference, a build and
   `pnpm verify:dist` for a manifest or build change). The full
   `pnpm verify` runs in CI and the release workflow.
2. **Data-dependent or visual change: checked against the live API**
   in `scripts/preview/` (both themes, popup and the 320 px panel), and
   `pnpm smoke` for the recorded state matrix. Synthetic fixtures and
   the preview harness have both passed while the live data shape broke
   a feature, so fixtures alone never count. Cloud sessions may block
   `data.brreg.no`.
3. **Real extension load:** `pnpm dev` (Firefox) or `dist-chrome/`
   loaded unpacked.
4. **Maintainer only:** real permission prompts, the gesture-gated
   panel open anywhere but the popup's button in Chromium (the smoke
   clicks that one), store credentials and listings, approving each
   `publish.yml` run.

## Commands

`package.json` lists every script; these are the ones with a catch.
`pnpm install` points git at the committed hooks in `.githooks/`.
pre-push (`scripts/lib/pre-push.mjs`) refuses unless every pushed ref
is the checked-out HEAD and the tree is clean, then runs
`pnpm verify:fast`, so the fast checks test what is pushed: push each
ref from a clean checkout of its commit. `git push --no-verify` is the
conscious bypass.
pre-commit, pre-merge-commit and commit-msg run the maintainer's
public-hygiene check on staged added lines, paths and the message when
the local `maintainer/` folder carries it (rule and setup there), and
do nothing elsewhere.

```bash
pnpm verify:fast                # pre-push: typecheck, lint, test
pnpm verify                     # the full gate (CI, release.yml): verify:fast, check:docs, both builds, verify:dist, lint:ext, the web page's build
pnpm exec vitest run tests/orgnr.test.ts                                 # one file
pnpm exec vitest run -t "rejects numbers whose check digit would be 10"  # one test
pnpm smoke                      # Playwright: harness states x widths x themes + a real Chromium load (toolbar click, popup, side panel); not in the gate (CI runs it); once: pnpm exec playwright install chromium
pnpm smoke:record               # re-record tests/e2e/fixtures/ from the live API; review the diff
pnpm test:live                  # live brreg canary: API contracts + resolver corpus (network; not in the gate)
pnpm preview                    # the built pages in a plain tab against the live API (scripts/preview/README.md)
pnpm preview:web                # the phone page (src/web/), built and served with its own headers
pnpm icons                      # brand masters → public/icons/ + the in-UI mark + the hash lock (assets/brand/README.md); needs the smoke's Chromium
pnpm dev                        # the real extension in a Firefox profile (dev:chrome for Chromium)
pnpm release X.Y.Z [--dry-run]  # then --tag; docs/release.md
pnpm store-status [--deep]      # live AMO/CWS versions vs the tags
```

There is no Vite dev server for an extension popup: use `pnpm dev` or
`pnpm preview`. Chrome's side panel needs `dist-chrome/` loaded
unpacked (`chrome://extensions` → Developer mode → Load unpacked).
Under WSL, `pnpm dev:chrome` fails (web-ext's chrome-launcher starts
the Windows Chrome and loses its debugging pipe); the Chromium real
load there is `pnpm smoke` or `dist-chrome/` loaded unpacked in the
Windows Chrome.

One source tree, two extension targets (`--mode firefox|chrome` →
`dist-firefox/`, `dist-chrome/`) and a web page for phones
(`pnpm build:web` → `dist-web/`, `docs/notes/web.md`). Between the two
extensions only the manifest and the compiler target differ at
build time (`docs/notes/build.md` § dual-browser-build), and engine
differences are runtime checks (`docs/notes/platform.md`). Store
uploads are the CI release artifacts only; `.gitattributes` forces LF
so local and CI builds match.

## Architecture — routing table

Topic notes live in `docs/notes/`. Each note has stable
`<!-- SECTION: ... -->` anchors that `grep` can target. Read the
note before changing what it covers.

| Concern                                       | Source                          | Note                              |
| --------------------------------------------- | ------------------------------- | --------------------------------- |
| Resolution cascade, provenance (resolution method), Kobling, scoring bands + hjemmeside ties, registrable domain + site keys, picker choice + undo, title word hints, orgnr → underenhet fallback | `src/lib/orgnr.ts`, `mod11.ts`, `resolution-method.ts`, `hostname-search.ts`, `hostname-score.ts`, `company-load.ts`, `trust/kobling.ts` | `docs/notes/resolution.md`        |
| Session cache (TTL, sweep, data age), failures never cached, race guards (manual search `runId`, popup `loadRunId`, the panel's load token) | `src/lib/session-cache.ts`, `brreg.ts`, `hostname-search.ts`, `ui/manual-search.ts`, `panel-follow.ts`, `src/popup/popup.ts`, `src/details/controller.ts` | `docs/notes/cache.md`             |
| Sidebar sync: panel-hosted auto-sync, window-scoped messages, same-view keep | `src/details/{controller,main,painter}.ts`, `src/lib/panel-protocol.ts`, `panel-follow.ts`, `tab-sync.ts`, `popup/popup.ts`, `background/background.ts` | `docs/notes/sidebar-sync.md`      |
| Engines: manifest split, the in-house `browser` shim (no polyfill), runtime `isFirefox` checks, sidebar vs side panel + the `sidePanel.open` gesture, `menus` vs `contextMenus`, the `onUpdated` filter, event page vs service worker, `lint:ext` Firefox-only | `src/lib/platform/*.ts`, `public/manifest.*.json`, `src/background/background.ts`, `src/lib/tab-sync.ts`, `scripts/lint-ext.mjs` | `docs/notes/platform.md`          |
| Permissions: `activeTab` limits, runtime `tabs` opt-in + consent step, gesture-stack rules, background wake-up, the `browsingActivity` + `websiteContent` declaration, the withheld data.brreg.no grant + «Gi tilgang», selection lookup + `commands` + toolbar badge (no new permission) | `public/manifest.*.json`, `src/background/background.ts`, `src/details/auto-sync-switch.ts`, `src/lib/auto-sync-*.ts`, `src/lib/platform/{badge,permissions}.ts` | `docs/notes/permissions-model.md` |
| brreg API: regnskap base URL + several years and group (KONSERN) rows, regnskap 500 = not in the open API, regnskap sends no CORS header (needs the host permission), error contract (search throws, `[]` = real empty), no signatur, name search matches a dot literally (finn.no misses because FINN was renamed), konsernstruktur (whole group, duplicate parents), annual-report copies + kunngjøringer links, live canary | `src/lib/brreg.ts`, `regnskap.ts`, `konsern.ts`, `aarsregnskap.ts`, `tests/live/` | `docs/notes/brreg-api.md`         |
| Build/tooling: Vite popup.html relocation, clipboard without `clipboardWrite` | `vite.config.ts`, `src/lib/copy-orgnr.ts` | `docs/notes/build.md`             |
| Trust view: answer priority, signals (deadline-aware regnskap, rekonstruksjon, NUF), merknader (påtegninger), endringer + the change feed | `src/lib/trust/*.ts`, `src/lib/brreg-endringer.ts`, `company-load.ts` | `docs/notes/trust.md`             |
| Stores: store-status probe + verdict rules, what AMO/CWS change in a package; listing text lives in `docs/amo-submission.md` / `docs/cws-submission.md` (the kit renders from their anchors) | `scripts/store-status.mjs`, `scripts/lib/store-status.mjs`, `.github/workflows/store-status.yml` | `docs/notes/stores.md`            |
| UI system: the loudness rule, tokens + type scale, font + CSP, the component inventory (module → API → markup), the a11y contract, the popup's 600 px budget, the Økonomi trend, design decisions, the panel's search view + compact head + tab landing, the badge rule, the welcome page, the brand mark + icon pipeline | `src/styles/brreg.css`, `src/lib/view/{trust-view,dossier-view,trend,copy}.ts`, `src/lib/view/components/*.ts`, `src/popup/views.ts`, `src/details/{painter,tabs}.ts`, `src/welcome/`, `scripts/generate-icons.mjs`, `src/lib/view/mark-data.ts`, `assets/brand/` | `docs/notes/ui.md`                |
| The web page for phones: the panel's controller and painter behind a front page, reading a paste, where a link goes, fragment addresses, no figures, service worker + share target | `src/web/`, `vite.web.config.ts`, `public/web/`, `scripts/serve-web.mjs` | `docs/notes/web.md`               |

UI work starts in `docs/notes/ui.md`. Three rules bite most often:
a new user-facing string goes in `src/lib/view/copy.ts` (standing
exceptions: the trust wording in `src/lib/trust/`, the menu titles in
`src/background/background.ts`, the number and date words in
`src/lib/format.ts`); no `style` attributes (CSP), so state is classes
and `data-*` / `aria-*` and computed widths go through
`style.setProperty`; a signal whose fetch failed is omitted, never
rendered as "not filed".

### Docs conventions

- Cross-doc references read `path` § `slug`, where the slug is a
  `<!-- SECTION: slug -->` anchor in the target; `pnpm check:docs`
  (in `pnpm verify`) fails on unresolved references it recognizes in
  the docs it scans.
- Cite files, symbols or tags, never short commit hashes. History
  lives in git and `CHANGELOG.md`.
- Tracked docs are public: name the maintainer's role, not their
  machines, profiles or accounts (those go in `maintainer/AGENTS.md`).

## No curated data

Every orgnr resolves via the live brreg API only — no static
hostname → orgnr table, even for hard cases (FINN.no, regulated
subsidiaries). Hosts brreg can't disambiguate fall through to the
inline manual search in both popup and sidebar empty states.

## Security constraints

These are the product differentiator, not preferences (`README.md`
§ Security model says it to users). Relaxing one is the maintainer's
product decision: it needs their explicit OK and an edited invariant,
never a workaround.

| Rule | Enforced by |
| --- | --- |
| No content scripts; no `web_accessible_resources`, `externally_connectable` or any other unlisted manifest key | exact key lists in `scripts/lib/manifest-invariants.mjs`, run on the source manifests by `tests/manifest.test.ts` and on the built ones by `pnpm verify:dist` |
| Install-time permissions exactly: Firefox `activeTab` + `storage` + `menus`; Chrome `activeTab` + `storage` + `contextMenus` + `sidePanel`. No `<all_urls>`, `cookies`, `webRequest` | same |
| `tabs` is `optional_permissions` only, requested at runtime (below) | same |
| `data.brreg.no` is the only host permission | same |
| CSP is exactly the strict policy: `default-src 'self'`, `base-uri` / `form-action` / `frame-ancestors` all `'none'`, no `'unsafe-inline'`, no remote script hosts | same |
| Firefox declares exactly `browsingActivity` + `websiteContent` as required data collection (lookups send the site's domain, and the selection lookup sends the selected text); Chrome ships no gecko block (the CWS privacy tab discloses web history + website content) | `tests/manifest.test.ts` (data collection declaration) |
| No `eval`, no `Function()`, no remote-loaded code | `src` lint rules in `eslint.config.js` (pinned by `tests/lint-security.test.ts`) and the AST scan of the built JS (`scripts/lib/codegen-scan.mjs`, in `verify:dist`) |
| No HTML sinks (`innerHTML` & co.) in `src`: brreg text is written by the registrants themselves | `src` lint rules, `tests/lint-security.test.ts` |

The `tabs` opt-in flow (a runtime request from the panel's
«Auto-oppdater» consent step, `permissions.remove` on off) is
`docs/notes/permissions-model.md` § tabs-runtime-optin; why the data
declarations read as they do is § data-collection-declaration there.

## Dependencies

Zero runtime dependencies in the shipped bundle (everything is
inlined TypeScript). `pnpm verify` enforces it: the build fails when
any module outside `src/`, or any non-`.ts` script, enters the bundle
graph (`scripts/lib/build-graph.mjs`); ESLint bans non-relative imports in
`src/`; `verify:dist` fails if `package.json` gains a `dependencies`
field. Every package is a dev dependency, so `pnpm audit` advisories
concern the toolchain, not the extension. `@types/node` follows the
Node major in `.node-version` (`.github/dependabot.yml` holds the
bound).
