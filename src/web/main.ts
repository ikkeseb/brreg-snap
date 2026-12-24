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
import { resolveTabContext } from '../lib/ui/resolve-tab.js';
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
    if (still || typeof document.startViewTransition !== 'function') change();
    else document.startViewTransition(change);
  }

  // --- the address, read out ----------------------------------------------

  function paintAddress(address: Address | undefined): void {
    addressEl.replaceChildren();
    addressEl.hidden = address === undefined;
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
        },
        empty(paint) {
          atHome = paint.host === undefined && !clearing;
          setCompany(undefined);
          painter.empty({ ...paint, focus: paint.focus && desk.matches && !clearing });
          if (paint.host !== undefined && !paint.degraded) adviseNoMatch();
        },
      };
    },
    history: createPanelHistory(web.window),
    hasFocus: () => document.hasFocus(),
    ownUrlPrefix: `${window.location.origin}/`,
    queryActiveTab: () => Promise.resolve(undefined),
    getTab: (id) => Promise.resolve(tabs.get(id) ?? {}),
    resolveTab: resolveTabContext,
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
  // something about it: the shop must state its org.nr.
  function adviseNoMatch(): void {
    const text = app.querySelector('.empty > p');
    text?.replaceWith(
      el('p', undefined, WEB_COPY.noMatchMeans),
      el('p', 'empty__next', WEB_COPY.noMatchNext),
    );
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
    if (lookup.kind === 'none') {
      field.focus();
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
    web.begin(readAddress(lookup.url)?.host);
    lookUpSite(lookup.url, title);
  }

  // The front page, also from a result (the mark).
  function showHome(): void {
    paintAddress(undefined);
    controller.follow({ kind: 'empty' });
    // Again, by hand: a panel already empty is kept as it is, and here
    // a name search may lie on top of it.
    atHome = true;
    painter.empty({ degraded: false, focus: false });
    syncView();
  }

  // What the address bar says: on load, and after Back / Forward.
  function showAddress(): void {
    const { host, orgnr } = web.address();
    const state: unknown = window.history.state;
    if (orgnr || (host && (state as { orgnr?: unknown } | null)?.orgnr)) {
      const from = (state as { host?: string } | null)?.host;
      paintAddress(from ? readAddress(`https://${from}/`) : undefined);
      controller.restore(state);
    } else if (host) {
      lookUpSite(`https://${host}/`);
    } else {
      showHome();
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
      if (lookup.kind !== 'link') {
        offer(undefined);
        // Emptied again on the front page: the front page is back.
        if (lookup.kind === 'none' && atHome) showHome();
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
    if (ev.target instanceof HTMLInputElement) return;
    const text = ev.clipboardData?.getData('text') ?? '';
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
      web.home();
      showHome();
      window.scrollTo(0, 0);
    });
  });

  const examples = byId('examples');
  for (const { text, what } of EXAMPLES) {
    const address = readAddress(`https://${text}/`);
    if (!address) continue;
    const row = button('example');
    const name = el('span', 'example__host');
    if (address.before) name.appendChild(el('span', 'address__before', address.before));
    name.appendChild(el('b', undefined, address.site));
    row.append(name, el('span', 'example__what', what), icon('i-chev'));
    row.addEventListener('click', () => submit(text));
    examples.appendChild(row);
  }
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
