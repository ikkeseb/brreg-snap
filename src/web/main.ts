// The web page's entry: the panel, for a phone. Extensions don't run in
// a phone's browser, and that is where most doubtful links are opened.
//
// Everything past the front page is the panel itself: its controller,
// its painter, its registry code (../details/). A lookup here plays the
// part a tab plays there: a url, maybe a title, an id. So the races, the
// picker, «Feil bedrift?» and the drill-ins behave the same, and a fix
// in one is a fix in both.
//
// What is the page's own: reading what the user pasted (lookup.ts),
// saying where the link goes (address.ts), the addresses and the Back
// button (web-history.ts), and the front page.

// Side-effect import: must stay first (platform.ts).
import './platform.js';
import { createPanelController } from '../details/controller.js';
import { createPanelHistory } from '../details/history.js';
import { createPanelPainter } from '../details/painter.js';
import type { PanelPainter } from '../details/view.js';
import { invalidateCache } from '../lib/brreg.js';
import { loadCompany } from '../lib/company-load.js';
import { writeClipboard } from '../lib/copy-orgnr.js';
import {
  forgetHost,
  getRememberedChoice,
  searchByHostnameDetailed,
  setPickerChoice,
} from '../lib/hostname-search.js';
import type { TabFields } from '../lib/panel-follow.js';
import { rejectChoice } from '../lib/ui/reject-flow.js';
import { getRecent, pushRecent } from '../lib/ui/recent.js';
import { hostOf, resolveTabContext } from '../lib/ui/resolve-tab.js';
import { button, el, glyph, icon, link } from '../lib/view/components/dom.js';
import { liveRegionOf } from '../lib/view/components/live.js';
import { brandMark } from '../lib/view/components/masthead.js';
import { COPY, WEB_COPY } from '../lib/view/copy.js';
import { readAddress, type Address } from './address.js';
import { wireInstall } from './install.js';
import { readLookup } from './lookup.js';
import { createWebHistory } from './web-history.js';

const EXAMPLES = [
  { text: 'dnb.no', what: WEB_COPY.exampleReal },
  { text: 'brreg.no.example.com', what: WEB_COPY.exampleDisguised },
];

function main(): void {
  const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const { body } = document;
  const app = byId('app');
  const field = byId<HTMLInputElement>('field');
  const go = byId<HTMLButtonElement>('go');
  const paste = byId<HTMLButtonElement>('paste');
  const share = byId<HTMLButtonElement>('share');
  const addressEl = byId('address');
  const live = liveRegionOf(byId('live'));
  const web = createWebHistory(window);

  byId('home').prepend(brandMark());

  // A mouse and a keyboard: the field may take focus by itself. On a
  // phone that would throw the keyboard over the answer.
  const desk = window.matchMedia('(hover: hover) and (pointer: fine)');

  // --- which of the page's faces is showing -------------------------------
  // home: the headline and the big field. search: a name being typed.
  // lookup: everything the panel paints. The painter owns
  // main[data-state]; this follows it.
  let atHome = true;
  function syncView(): void {
    const view = app.dataset.state === 'search' ? 'search' : atHome ? 'home' : 'lookup';
    body.toggleAttribute('data-from-home', atHome);
    if (body.dataset.view === view) return;
    body.dataset.view = view;
  }
  new MutationObserver(syncView).observe(app, { attributeFilter: ['data-state'] });

  // The field glides between its two places where the browser can.
  function glide(change: () => void): void {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || typeof document.startViewTransition !== 'function') {
      change();
      return;
    }
    // Skipped (a hidden tab, a new one on top): the change is made all
    // the same, only the movement is not.
    document.startViewTransition(change).ready.catch(() => {});
  }

  // --- the address, read out ----------------------------------------------

  function paintAddress(address: Address | undefined): void {
    addressEl.replaceChildren();
    addressEl.hidden = address === undefined;
    delete addressEl.dataset.tone;
    if (!address) return;
    const { pose } = address;
    addressEl.dataset.tone = pose ? 'warn' : 'neutral';
    const head = el('p', 'address__label');
    if (pose) head.appendChild(glyph('warn'));
    head.append(WEB_COPY.goesTo);
    const line = el('p', 'address__host');
    if (address.before) line.appendChild(el('span', 'address__before', address.before));
    line.appendChild(el('b', undefined, address.site));
    addressEl.append(head, line);
    if (!pose) return;
    const say =
      pose.kind === 'front'
        ? WEB_COPY.posesInFront(pose.posed, address.site)
        : pose.kind === 'user'
          ? WEB_COPY.posesAsUser(pose.posed, address.site)
          : WEB_COPY.foreignLetters;
    addressEl.appendChild(el('p', 'address__say', say));
    if (pose.kind !== 'letters' && pose.posed.includes('.')) {
      addressEl.appendChild(el('p', 'address__do', WEB_COPY.goYourself(pose.posed)));
    }
  }

  // --- the panel ------------------------------------------------------------

  // The lookups made, as the tabs the controller asks about.
  const tabs = new Map<number, TabFields>();
  let lastTab = 0;
  // While a lookup clears the panel, before its skeleton shows.
  let clearing = false;
  let company: string | undefined;

  let painter!: PanelPainter;
  const controller = createPanelController({
    painter: (intents) => {
      painter = createPanelPainter(
        {
          body,
          search: field,
          stick: byId('stick'),
          back: byId<HTMLButtonElement>('back'),
          main: app,
          foot: byId('foot'),
          live,
        },
        {
          ...intents,
          // A company chosen by hand is a new page, with a way back.
          manual: (orgnr) => leaveAddress(() => intents.manual(orgnr)),
          recent: (orgnr) => leaveAddress(() => intents.recent(orgnr)),
          drill: (orgnr) => {
            paintAddress(undefined);
            intents.drill(orgnr);
          },
        },
        {
          initialTab: web.address().tab,
          deps: {
            copy: writeClipboard,
            getRecent,
            getRememberedChoice,
            setPickerChoice,
            setBadge: () => Promise.resolve(),
            env: { version: __APP_VERSION__, browser: 'nettsiden' },
          },
        },
      );
      return {
        ...painter,
        loading(orgnr, opts) {
          atHome = false;
          setCompany(undefined);
          painter.loading(orgnr, opts);
        },
        result(paint) {
          atHome = false;
          setCompany(paint.company.enhet.navn);
          painter.result(paint);
          tellAnswer();
        },
        picker(...args) {
          // «Feil bedrift?»: the company turned down is not the one to share.
          setCompany(undefined);
          painter.picker(...args);
          tellAnswer();
        },
        empty(paint) {
          atHome = paint.host === undefined && !clearing;
          setCompany(undefined);
          painter.empty({ ...paint, focus: paint.focus && desk.matches && !clearing });
          if (paint.host !== undefined && !paint.degraded) adviseNoMatch();
          if (!clearing) tellAnswer();
        },
      };
    },
    history: createPanelHistory(web.window),
    hasFocus: () => document.hasFocus(),
    // Links to this page never get this far (submit).
    ownUrlPrefix: `${window.location.origin}/`,
    queryActiveTab: () => Promise.resolve(undefined),
    getTab: (id) => Promise.resolve(tabs.get(id) ?? {}),
    // A lookup always answers for its host, a failed one included: with
    // no host the panel would think it is still where it was.
    resolveTab: async (url, title) => {
      const host = hostOf(url);
      try {
        // Who owns the host stands behind a link: an org.nr in it or in
        // its title is only what its writer put there.
        return { host, ...(await resolveTabContext(url, title, { readOrgnr: false })) };
      } catch {
        return { host, degraded: true };
      }
    },
    searchHost: searchByHostnameDetailed,
    loadCompany: (orgnr, opts) => loadCompany(orgnr, { ...opts, regnskap: false }),
    invalidateCache,
    permissions: { request: () => Promise.resolve(false) },
    pushRecent,
    rejectChoice,
    forgetHost,
    getRememberedChoice,
  });

  function setCompany(name: string | undefined): void {
    company = name;
    share.hidden = name === undefined;
    document.title = name === undefined ? WEB_COPY.title : WEB_COPY.titleFor(name);
  }

  function leaveAddress(then: () => void): void {
    paintAddress(undefined);
    web.begin(undefined);
    then();
  }

  // Nothing found says little about a site, and a phone user can do
  // something about it: the shop must state its org.nr. The painter's
  // own line stays the node it is: «Glem valget» is hung after it.
  function adviseNoMatch(): void {
    const text = app.querySelector<HTMLElement>('.empty > p');
    if (!text) return;
    // The address already says what there is to say, and what to do.
    if (addressEl.dataset.tone === 'warn') {
      text.textContent = '';
      return;
    }
    text.textContent = WEB_COPY.noMatchMeans;
    text.after(el('p', 'empty__next', WEB_COPY.noMatchNext));
  }

  // A lookup moves no focus (a phone's keyboard, a reader's place), so
  // the answer is said: who, and the headline.
  function tellAnswer(): void {
    if (atHome) return;
    const heads = app.querySelectorAll('h1, .answer__head');
    live.announce([...heads].map((h) => h.textContent).join('. '));
  }

  // --- lookups ----------------------------------------------------------------

  function lookUpSite(url: string, title = ''): void {
    const address = readAddress(url);
    if (!address) return;
    const id = (lastTab += 1);
    tabs.set(id, { id, url, title });
    glide(() => {
      // Off the company on screen first: the same one again would be
      // kept as it is, under this lookup's skeleton.
      clearing = true;
      controller.follow({ kind: 'empty' });
      clearing = false;
      atHome = false;
      setCompany(undefined);
      painter.loading(undefined, { kobling: true });
      paintAddress(address);
      syncView();
      window.scrollTo(0, 0);
      live.announce(WEB_COPY.resolving(address.site));
      // In here, not after: a view transition runs this callback a frame
      // later, and the clearing above must not outrun its own lookup.
      void controller.followTab(id, { id, url, title });
    });
  }

  function submit(text: string, title?: string): void {
    const lookup = readLookup(text);
    choose.hidden = true;
    if (lookup.kind === 'none') {
      field.focus();
      return;
    }
    if (lookup.kind === 'broken') {
      say(WEB_COPY.brokenLink);
      return;
    }
    if (lookup.kind === 'name') {
      field.value = lookup.query;
      field.focus();
      field.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    field.value = '';
    field.blur();
    offer(undefined);
    if (lookup.kind === 'orgnr') {
      leaveAddress(() => controller.follow({ kind: 'company', orgnr: lookup.orgnr, method: 'manual' }));
      return;
    }
    if (lookup.kind === 'links') {
      askWhich(lookup.urls);
      return;
    }
    // An answer someone shared («Del svaret»): open it, don't look up
    // the page itself. The address change comes back as a popstate.
    const { origin, hash } = new URL(lookup.url);
    if (origin === window.location.origin) {
      if (hash && hash !== window.location.hash) window.location.hash = hash;
      else if (hash) showAddress();
      else goHome();
      return;
    }
    const address = readAddress(lookup.url);
    web.begin(address?.host, address?.pose?.kind === 'user' ? lookup.url : undefined);
    lookUpSite(lookup.url, title);
  }

  // A message with links to several sites: which one is being asked
  // about is not for the page to guess.
  const choose = byId('choose');
  function askWhich(urls: string[]): void {
    goHome();
    showChoice(urls);
  }

  function showChoice(urls: string[]): void {
    // On the front page's own entry, so Back from one of them is back to
    // the choice, every time: the panel wipes the entry when it clears.
    window.history.replaceState({ choose: urls }, '');
    choose.replaceChildren(el('h2', 'cap', WEB_COPY.whichLink), ...urls.map((url) => linkRow(url)));
    choose.hidden = false;
    live.announce(WEB_COPY.whichLink);
  }

  function linkRow(url: string, what?: string): HTMLElement {
    const address = readAddress(url)!;
    const row = button('example');
    const name = el('span', 'example__host');
    if (address.before) name.appendChild(el('span', 'address__before', address.before));
    name.appendChild(el('b', undefined, address.site));
    row.append(name, icon('i-chev'));
    if (what) row.appendChild(el('span', 'example__what', what));
    row.addEventListener('click', () => submit(url));
    return row;
  }

  // The front page, also from a result (the mark).
  function showHome(): void {
    choose.hidden = true;
    live.announce('');
    paintAddress(undefined);
    controller.follow({ kind: 'empty' });
    // Again, by hand: a panel already empty is kept as it is, and here
    // a name search may lie on top of it.
    atHome = true;
    painter.empty({ degraded: false, focus: false });
    syncView();
  }

  function goHome(): void {
    web.home();
    showHome();
  }

  // What the address bar says: on load, and after Back / Forward.
  function showAddress(): void {
    const { host, orgnr } = web.address();
    const state: unknown = window.history.state;
    choose.hidden = true;
    if (orgnr || (host && (state as { orgnr?: unknown } | null)?.orgnr)) {
      const from = (state as { host?: string } | null)?.host;
      paintAddress(from ? readAddress(web.link() ?? `https://${from}/`) : undefined);
      controller.restore(state);
    } else if (host) {
      lookUpSite(web.link() ?? `https://${host}/`);
    } else {
      showHome();
      const urls = (state as { choose?: unknown } | null)?.choose;
      if (Array.isArray(urls)) showChoice(urls.filter((u): u is string => typeof u === 'string'));
    }
  }

  // --- the field ---------------------------------------------------------------

  // A link in the field is looked up, not searched for as a name: the
  // button says so, and a paste goes ahead by itself.
  let offered: string | undefined;
  function offer(text: string | undefined): void {
    offered = text;
    go.hidden = text === undefined;
    body.toggleAttribute('data-offer', text !== undefined);
  }

  // Capture at the document runs before the painter's own listener on
  // the field, so a link never reaches the name search.
  document.addEventListener(
    'input',
    (ev) => {
      if (ev.target !== field) return;
      const lookup = readLookup(field.value);
      choose.hidden = true;
      if (lookup.kind === 'name' || lookup.kind === 'orgnr' || lookup.kind === 'none') {
        offer(undefined);
        // Emptied again on the front page: the front page is back.
        if (lookup.kind === 'none' && atHome) showHome();
        // A name typed over a lookup still under way: the name is what
        // the user wants now, and a late answer must not wipe it.
        if (lookup.kind === 'name' && app.dataset.state === 'loading') goHome();
        return;
      }
      ev.stopPropagation();
      if ((ev).inputType === 'insertFromPaste') submit(field.value);
      else offer(field.value);
    },
    true,
  );
  byId<HTMLFormElement>('ask').addEventListener('submit', (ev) => {
    ev.preventDefault();
    submit(offered ?? field.value);
  });

  // A paste lands wherever the focus is.
  document.addEventListener('paste', (ev) => {
    const text = ev.clipboardData?.getData('text') ?? '';
    if (ev.target === field && /[\r\n]/.test(text)) {
      // The field drops line breaks, which would glue the link on one
      // line to the one on the next.
      ev.preventDefault();
      const { selectionStart: from, selectionEnd: to } = field;
      field.setRangeText(text.replace(/[\r\n]+/g, ' '), from ?? 0, to ?? field.value.length, 'end');
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
      return;
    }
    if (ev.target instanceof HTMLInputElement) return;
    if (text.trim()) submit(text);
  });

  if (typeof navigator.clipboard?.readText === 'function') {
    paste.addEventListener('click', () => {
      navigator.clipboard.readText().then(
        (text) => {
          if (text.trim()) submit(text);
          else say(WEB_COPY.pasteEmpty);
        },
        () => {
          say(WEB_COPY.pasteRefused);
          field.focus();
        },
      );
    });
  } else {
    paste.hidden = true;
  }

  // One line under the field, for what a button could not do.
  const note = byId('note');
  function say(text: string): void {
    note.textContent = text;
    live.announce(text);
    setTimeout(() => {
      if (note.textContent === text) note.textContent = '';
    }, 5000);
  }

  // --- sharing ------------------------------------------------------------------

  share.addEventListener('click', () => {
    const data = { title: company ?? COPY.brand, url: window.location.href };
    if (typeof navigator.share === 'function') {
      navigator.share(data).catch(() => {
        /* closed without choosing */
      });
      return;
    }
    void writeClipboard(data.url).then((ok) => {
      share.classList.toggle('is-copied', ok);
      live.announce(ok ? WEB_COPY.linkCopied : COPY.copyFailedLive);
      setTimeout(() => share.classList.remove('is-copied'), 1400);
    });
  });

  // --- the front page -------------------------------------------------------------

  byId('home').addEventListener('click', (ev) => {
    ev.preventDefault();
    if (body.dataset.view === 'home') return;
    glide(() => {
      goHome();
      window.scrollTo(0, 0);
    });
  });

  const examples = byId('examples');
  for (const { text, what } of EXAMPLES) examples.appendChild(linkRow(`https://${text}/`, what));
  const desktop = byId('desktop');
  desktop.append(
    `${WEB_COPY.desktop} `,
    link('Firefox', WEB_COPY.firefoxUrl),
    ' og ',
    link('Chrome', WEB_COPY.chromeUrl),
    '.',
  );

  // --- start --------------------------------------------------------------------------

  window.addEventListener('popstate', () => {
    web.moved();
    showAddress();
  });

  // A link shared from another app arrives in the query (the manifest's
  // share_target). It leaves the address bar at once.
  const shared = new URLSearchParams(window.location.search);
  const text = [shared.get('url'), shared.get('text')].filter(Boolean).join(' ');
  if (text || shared.get('title')) {
    window.history.replaceState(null, '', window.location.pathname);
    showHome();
    submit(text || shared.get('title')!, shared.get('title') ?? undefined);
  } else {
    showAddress();
  }

  if (body.dataset.view === 'home' && desk.matches) field.focus();
  wireInstall(byId('install'));
}

main();
