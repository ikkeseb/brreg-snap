// @vitest-environment happy-dom
//
// The panel painter (src/details/painter.ts) on details.html's roots
// with a fake controller: each state's markup contract, every tab's
// content, the tablist, the compact head, the search view opened from
// the masthead (keep + restore, no repaint), the consent band, and the
// a11y contract — one live region, role=alert only on the stamp,
// sr-only tone text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CompanyData } from '../src/lib/company-load.js';
import { deriveKonsern } from '../src/lib/konsern.js';
import { createSwitchAutoSyncUi } from '../src/details/auto-sync-switch.js';
import { createPanelPainter, type PainterRoots } from '../src/details/painter.js';
import type { PanelIntents, ResultPaint } from '../src/details/view.js';
import { COPY } from '../src/lib/view/copy.js';
import { appendName, baseName } from '../src/lib/view/components/dom.js';
import { liveRegionOf } from '../src/lib/view/components/live.js';
import { renderMasthead } from '../src/lib/view/components/masthead.js';
import type { Enhet, KonsernNode } from '../src/types/brreg.js';
import { fakeBrowser } from './helpers/fake-browser.js';
import enhetEquinor from './fixtures/brreg/enhet-923609016-equinor.json';
import enhetKonkurs from './fixtures/brreg/enhet-915330193-konkurs.json';
import enhetPaategning from './fixtures/brreg/enhet-935864879-paategning.json';
import konsernEquinor from './fixtures/brreg/konsernstruktur-923609016-equinor.json';
import regnskapEquinor from './fixtures/brreg/regnskap-923609016-usd.json';
import rollerEquinor from './fixtures/brreg/roller-923609016-equinor.json';
import rollerKonkurs from './fixtures/brreg/roller-915330193-konkurs.json';

const NOW = new Date(2026, 8, 30, 12);
const NBSP = ' ';

function equinor(): CompanyData {
  const tree = konsernEquinor as KonsernNode;
  return {
    enhet: enhetEquinor,
    roller: rollerEquinor,
    regnskap: { items: regnskapEquinor },
    underenheter: {
      items: [
        {
          organisasjonsnummer: '973118402',
          navn: 'EQUINOR ASA AVD FORUS',
          beliggenhetsadresse: { adresse: ['Forusbeen 50'], postnummer: '4035', poststed: 'STAVANGER' },
          antallAnsatte: 1840,
        },
        { organisasjonsnummer: '975002318', navn: 'EQUINOR ASA AVD BERGEN', slettedato: '2025-02-03' },
      ],
      total: 133,
    },
    endringer: [],
    aarsregnskapYears: ['2025', '2024', '2023', '2022', '2021', '2020', '2019'],
    konsern: deriveKonsern(tree, '923609016'),
    konsernTree: tree,
    fetchedAt: NOW.getTime() - 120_000,
  };
}

function konkurs(): CompanyData {
  return {
    enhet: enhetKonkurs,
    roller: rollerKonkurs,
    regnskap: undefined,
    underenheter: undefined,
    endringer: undefined,
    aarsregnskapYears: undefined,
    konsern: null,
    fetchedAt: NOW.getTime(),
  };
}

function mount() {
  document.body.className = 'app app--panel';
  document.body.dataset.answer = 'loading';
  const live = document.createElement('p');
  live.id = 'live';
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  const mast = document.createElement('header');
  mast.className = 'mast';
  const underMast = document.createElement('div');
  const stick = document.createElement('div');
  stick.className = 'stick';
  stick.hidden = true;
  const back = document.createElement('button');
  back.className = 'back';
  back.hidden = true;
  const backNav = document.createElement('nav');
  backNav.className = 'back-nav';
  backNav.hidden = true;
  backNav.appendChild(back);
  const main = document.createElement('main');
  main.id = 'app';
  main.dataset.state = 'loading';
  const foot = document.createElement('footer');
  foot.className = 'foot';
  document.body.replaceChildren(live, mast, underMast, stick, backNav, main, foot);
  const masthead = renderMasthead(mast, { kind: 'panel', autoSync: { on: false } });
  const roots: PainterRoots = {
    body: document.body,
    search: masthead.input!,
    stick,
    back,
    main,
    foot,
    live: liveRegionOf(live),
  };
  return { roots, underMast, toggle: masthead.toggle!, live };
}

function fakeIntents(): PanelIntents {
  return {
    drill: vi.fn(),
    back: vi.fn(),
    reject: vi.fn(async () => {}),
    forget: vi.fn(async () => {}),
    retry: vi.fn(),
    refresh: vi.fn(),
    grantAccess: vi.fn(async () => true),
    pick: vi.fn(),
    none: vi.fn(),
    manual: vi.fn(),
    recent: vi.fn(),
    selectTab: vi.fn(),
  };
}

function setup(
  opts: { initialTab?: string; recents?: Array<{ orgnr: string; navn: string; ts: number }>; now?: () => Date } = {},
) {
  const mounted = mount();
  const intents = fakeIntents();
  const deps = {
    copy: vi.fn(async () => true),
    getRecent: vi.fn(async () => opts.recents ?? []),
    getRememberedChoice: vi.fn(async () => undefined),
    setPickerChoice: vi.fn(async () => {}),
    setBadge: vi.fn(async () => {}),
    env: { version: '1.4.0', browser: 'Chrome' },
    now: opts.now ?? (() => NOW),
  };
  const painter = createPanelPainter(mounted.roots, intents, {
    ...(opts.initialTab ? { initialTab: opts.initialTab } : {}),
    deps,
  });
  return { ...mounted, intents, deps, painter };
}

function resultPaint(company: CompanyData, extra: Partial<ResultPaint> = {}): ResultPaint {
  return {
    company,
    method: 'host-auto',
    host: 'www.equinor.com',
    fetchedAt: company.fetchedAt,
    isStale: () => false,
    focus: 'none',
    ...extra,
  };
}

const q = <T extends Element = HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);
const qa = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)];
const app = () => document.getElementById('app')!;
const tabs = () => qa('[role="tab"]');
const selectedTab = () => tabs().find((t) => t.getAttribute('aria-selected') === 'true')?.id;
const shownPanel = () => qa('[role="tabpanel"]').find((p) => !p.hidden)?.id;
const byText = (text: string): HTMLElement | undefined =>
  qa('button, a').find((el) => el.textContent?.trim() === text);

beforeEach(() => {
  fakeBrowser({ engine: 'chrome' });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('result: the dossier', () => {
  it('paints identity, answer, ledger, konsern row, tabs with counts and the Oversikt sections', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    expect(app().dataset.state).toBe('result');
    expect(document.body.dataset.answer).toBe('ok');
    expect(app().hasAttribute('inert')).toBe(false);
    expect(app().classList.contains('reveal')).toBe(true);

    expect(q('h1.ident__name')?.textContent).toBe('EQUINOR ASA');
    expect(q('.ident__row .ident__flags')?.textContent).toBe('MVA-registrert · Foretaksregisteret');
    expect(q('.ident__row .text-btn')?.textContent).toBe('Kopier sammendrag');
    expect(q('.answer--ok h2')?.textContent).toBe('Ingen varsler om selskapet');
    expect(qa('.ledger-row').map((r) => r.dataset.key)).toEqual(['kobling', 'status', 'alder', 'ansatte', 'regnskap']);
    expect(q('.konsern__text')?.textContent).toBe('Morselskap i et konsern med 55 selskaper');

    const tablist = q('[role="tablist"]')!;
    expect(tablist.getAttribute('aria-label')).toBe('Detaljer');
    expect(tabs().map((t) => t.id)).toEqual(['tab-oversikt', 'tab-personer', 'tab-okonomi', 'tab-enheter']);
    expect(q('#tab-personer .tab__count')?.textContent).toBe('6');
    expect(q('#tab-enheter .tab__count')?.textContent).toBe('133');
    expect(q('#tab-okonomi .tab__count')).toBeNull();
    expect(selectedTab()).toBe('tab-oversikt');
    expect(shownPanel()).toBe('panel-oversikt');
    expect(q('#tab-oversikt')?.getAttribute('aria-controls')).toBe('panel-oversikt');
    expect(q('#panel-oversikt')?.getAttribute('aria-labelledby')).toBe('tab-oversikt');

    const heads = [...document.querySelectorAll('#panel-oversikt .section__head')].map((h) => h.textContent);
    expect(heads).toEqual(['Registrering', 'Ledelse', 'Kontakt']);
    const labels = [...document.querySelectorAll('#panel-oversikt .section:first-child dt')].map((d) => d.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Organisasjonsform', 'Stiftet', 'Registrert', 'Næring', 'Formål', 'Tidligere navn']));
    // The revisor is an entity: a drill-in button inside the value.
    expect(q('#panel-oversikt button.ent')?.textContent).toBe('ERNST & YOUNG AS');
  });

  it('the compact head carries seal, name and org.nr, and is hidden until scrolled', () => {
    const { painter, roots } = setup();
    painter.result(resultPaint(equinor()));
    expect(roots.stick.hidden).toBe(true);
    expect(roots.stick.querySelector('.answer__seal')?.getAttribute('data-tone')).toBe('ok');
    expect(roots.stick.querySelector('.stick__name')?.textContent).toBe('EQUINOR ASA');
    expect(roots.stick.querySelector('.stick__num')?.textContent).toBe(`923${NBSP}609${NBSP}016`);
  });

  it('a11y: one live region, role=alert only on the stamp, sr-only tone text per row', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    expect(qa('[aria-live]')).toHaveLength(1);
    expect(q('[role="alert"]')).toBeNull();
    expect(q('.ledger-row[data-key="status"] dt .sr-only')?.textContent).toBe(', ok');

    painter.result(resultPaint(konkurs(), { host: undefined, method: 'manual' }));
    expect(document.body.dataset.answer).toBe('danger');
    expect(qa('[role="alert"]')).toHaveLength(1);
    expect(q('[role="alert"] .stamp-word')?.textContent).toBe('Konkurs');
    expect(q('.ledger-row[data-key="status"] dt .sr-only')?.textContent).toBe(', alvorlig');
    expect(qa('[aria-live]')).toHaveLength(1);
  });

  it('Personer: groups with counts, «Avregistrert» struck, entities drill in', () => {
    const { painter, intents } = setup({ initialTab: 'personer' });
    painter.result(resultPaint(equinor()));
    expect(selectedTab()).toBe('tab-personer');
    expect(shownPanel()).toBe('panel-personer');
    const heads = [...document.querySelectorAll('#panel-personer .section__head')].map((h) => h.firstChild?.textContent);
    expect(heads).toEqual(expect.arrayContaining(['Daglig leder', 'Styre', 'Revisor']));
    const gone = q('#panel-personer .person--gone')!;
    expect(gone.querySelector('.person__role')?.textContent).toBe('Avregistrert');
    const entity = q<HTMLButtonElement>('#panel-personer button.entity-row')!;
    expect(entity.querySelector('b')?.textContent).toBe('ERNST & YOUNG\u00A0AS');
    expect(entity.querySelector('small')?.textContent).toMatch(/^Org\.nr .* · åpne$/);
    entity.click();
    expect(intents.drill).toHaveBeenCalledWith('976389387');
  });

  it('Økonomi with the data.brreg.no grant withheld: the reason and «Gi tilgang», one prompt per click', async () => {
    const { painter, intents } = setup({ initialTab: 'okonomi' });
    let answer: (granted: boolean) => void = () => {};
    vi.mocked(intents.grantAccess).mockImplementation(() => new Promise<boolean>((r) => (answer = r)));
    painter.result(resultPaint({ ...equinor(), regnskap: undefined, noHostAccess: true }));
    expect(qa('#panel-okonomi .section__text').map((p) => p.textContent)).toEqual([
      'brreg-snap har ikke tilgang til data.brreg.no, så regnskapstallene kan ikke hentes.',
    ]);
    const grant = q<HTMLButtonElement>('#panel-okonomi .section__act button')!;
    expect(grant.textContent).toBe('Gi tilgang');
    grant.click();
    // Synchronously: the click's own call stack reaches the request.
    expect(intents.grantAccess).toHaveBeenCalledTimes(1);
    expect(grant.getAttribute('aria-disabled')).toBe('true');
    grant.click();
    expect(intents.grantAccess).toHaveBeenCalledTimes(1);
    // Refused: the state stays, and the button works again.
    answer(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(grant.hasAttribute('aria-disabled')).toBe(false);
    grant.click();
    expect(intents.grantAccess).toHaveBeenCalledTimes(2);
  });

  it('Økonomi with a plain regnskap failure offers no grant', () => {
    const { painter } = setup({ initialTab: 'okonomi' });
    painter.result(resultPaint({ ...equinor(), regnskap: undefined }));
    expect(q('#panel-okonomi .section__text')?.textContent).toBe(COPY.regnskapFailed);
    expect(q('#panel-okonomi .section__act')).toBeNull();
  });

  it('a reload after the grant lands on the open tab, focus on its tab button', () => {
    const { painter } = setup({ initialTab: 'okonomi' });
    painter.result(resultPaint(equinor(), { focus: 'tab' }));
    expect(document.activeElement?.id).toBe('tab-okonomi');
  });

  it('Økonomi: figures with currency, the equity bar via --share, the honest note, PDF years, kunngjøringer', () => {
    const { painter } = setup({ initialTab: 'okonomi' });
    painter.result(resultPaint(equinor()));
    expect(shownPanel()).toBe('panel-okonomi');
    expect(q('#panel-okonomi .fig-head h2')?.textContent).toBe('Årsregnskap 2025');
    expect(q('#panel-okonomi .fig-head .cap')?.textContent).toBe('Beløp i USD');
    expect(q('#panel-okonomi .fig-status')?.textContent).toBe('Levert til Regnskapsregisteret');
    const rows = [...document.querySelectorAll('#panel-okonomi .fig-row dt')].map((d) => d.textContent);
    expect(rows).toEqual(expect.arrayContaining(['Driftsinntekter', 'Årsresultat', 'Sum eiendeler', 'Egenkapitalandel']));
    expect(q('#panel-okonomi .fig-row--total dd')?.querySelector('.fig-row__unit')?.textContent).toBe('mrd');
    // The company's own 68,0 mrd, not the group's 106,5 from the rows before it.
    expect(q('#panel-okonomi .fig-row dd')?.textContent).toBe('68,0mrd');
    const fill = q('#panel-okonomi .equity__fill')!;
    expect(fill.getAttribute('style')).toMatch(/--share:\s*\d+%/);
    // The bar is decoration; the legend is read (the only place Gjeld is said).
    expect(q('#panel-okonomi .equity__track')?.getAttribute('aria-hidden')).toBe('true');
    const legend = q('#panel-okonomi .equity__legend')!;
    expect(legend.closest('[aria-hidden]')).toBeNull();
    expect(legend.textContent).toMatch(/^Egenkapital .+Gjeld .+/);
    // The trend: the company's own three years, oldest first, as a
    // labelled table read in a sentence; the group's rows never enter.
    const trend = q('#panel-okonomi .trend__table')!;
    expect(trend.getAttribute('aria-labelledby')).toBe(q('#panel-okonomi .trend h3')?.id);
    expect(q('#panel-okonomi .trend h3')?.textContent).toBe('Utvikling 2023–2025');
    expect(qa('#panel-okonomi .trend__table thead th').map((t) => t.textContent)).toEqual(['2023', '2024', '2025']);
    // One unit per row, beside the label; the cells hold numbers only.
    const first = qa('#panel-okonomi .trend__table tbody tr')[0]!;
    const rowHead = first.querySelector('th[scope="row"]')!;
    expect(rowHead.querySelector('.fig-row__unit')?.textContent).toBe('mrd');
    // Real whitespace before the unit, and a name that says it in words.
    expect(rowHead.textContent).toBe('Driftsinntekter mrd');
    expect(rowHead.getAttribute('aria-label')).toBe('Driftsinntekter, milliarder USD');
    expect([...first.querySelectorAll('td')].map((td) => td.textContent)).toEqual(['72,4', '72,5', '68,0']);
    expect(first.querySelector('td .fig-row__unit')).toBeNull();
    // The figures head already says USD: the trend head carries no currency.
    expect(q('#panel-okonomi .trend__cur')).toBeNull();
    expect(qa('#panel-okonomi .trend__read').map((p) => p.textContent)).toEqual([
      'Driftsinntekter ned 6\u00a0%.',
      'Årsresultat ned 51\u00a0%.',
    ]);
    expect(q('#panel-okonomi .honest')?.textContent).toBe(
      'Åpne data dekker 2023–2025. Eldre år finnes som PDF.',
    );
    // A plain sentence like the trend's: no tone, so no glyph.
    expect(q('#panel-okonomi .honest .glyph')).toBeNull();
    expect(q('#panel-okonomi .honest')?.hasAttribute('data-tone')).toBe(false);
    const years = qa('#panel-okonomi .years a');
    expect(years.map((a) => a.textContent)).toEqual(['2025', '2024', '2023', '2022', '2021', '2020', '2019']);
    expect(years[0]?.getAttribute('title')).toBe('PDF, lastes ned — kan ta litt tid');
    expect(years.filter((a) => !a.hidden)).toHaveLength(5);
    const more = q<HTMLButtonElement>('#panel-okonomi .years__more')!;
    expect(more.textContent).toBe('eldre…');
    more.click();
    expect(years.filter((a) => !a.hidden)).toHaveLength(7);
    expect(q('#panel-okonomi .years__more')).toBeNull();
    const ext = q<HTMLAnchorElement>('#panel-okonomi .ext-row a')!;
    expect(ext.textContent).toBe('Kunngjøringer ↗');
    expect(ext.href).toContain('w2.brreg.no/kunngjoring');
  });

  it('Økonomi: a latest filing without figures still paints the trend, with its own currency', () => {
    const { painter } = setup({ initialTab: 'okonomi' });
    const company = equinor();
    // The 2025 SELSKAP row keeps its date and loses its figures.
    const items = (regnskapEquinor as Array<Record<string, unknown>>).map((r) =>
      r.regnskapstype === 'SELSKAP' && String((r.regnskapsperiode as { tilDato: string }).tilDato).startsWith('2025')
        ? { regnskapstype: 'SELSKAP', regnskapsperiode: r.regnskapsperiode, valuta: r.valuta }
        : r,
    );
    painter.result(resultPaint({ ...company, regnskap: { items } }));
    expect(q('#panel-okonomi .fig-head')).toBeNull();
    expect(q('#panel-okonomi .section__text')?.textContent).toBe('Regnskap registrert, men uten utdrag.');
    expect(q('#panel-okonomi .trend h3')?.textContent).toBe('Utvikling 2023–2024Beløp i USD');
    expect(qa('#panel-okonomi .trend__table thead th').map((t) => t.textContent)).toEqual(['2023', '2024']);
    expect(q('#panel-okonomi .honest')?.textContent).toBe('Åpne data dekker 2023–2024. Eldre år finnes som PDF.');
  });

  it('Økonomi: a trend cell too small for the row unit reads «<0,1», the exact amount in title and name', () => {
    const { painter } = setup({ initialTab: 'okonomi' });
    const items = (regnskapEquinor as Array<Record<string, unknown>>).map((r) =>
      r.regnskapstype === 'SELSKAP' && String((r.regnskapsperiode as { tilDato: string }).tilDato).startsWith('2023')
        ? { ...r, resultatregnskapResultat: { driftsresultat: { driftsinntekter: { sumDriftsinntekter: 2 } }, aarsresultat: 1 } }
        : r,
    );
    painter.result(resultPaint({ ...equinor(), regnskap: { items } }));
    const cell = qa('#panel-okonomi .trend__table tbody tr')[0]!.querySelector('td')!;
    expect(cell.textContent).toBe('<0,1');
    expect(cell.title).toBe('2 USD');
    expect(cell.getAttribute('aria-label')).toBe('2 USD');
    expect(cell.hasAttribute('style')).toBe(false);
  });

  it('Enheter: the Konsern section (path, children capped at 20, «Vis alle»), then the units', () => {
    const { painter, intents } = setup({ initialTab: 'enheter' });
    painter.result(resultPaint(equinor()));
    expect(shownPanel()).toBe('panel-enheter');
    const sections = qa('#panel-enheter > .section');
    expect(sections.map((s) => s.querySelector('.section__head')?.firstChild?.textContent)).toEqual(['Konsern', 'Underenheter']);

    const konsern = sections[0]!;
    expect(konsern.querySelector('.entity-row--self b')?.textContent).toBe('EQUINOR\u00A0ASA');
    expect(konsern.querySelector('.entity-row--self small')?.textContent).toBe('Dette selskapet');
    const children = [...konsern.querySelectorAll('ul:not(.konsern-path) li')];
    expect(children).toHaveLength(34);
    expect(children.filter((li) => !(li as HTMLElement).hidden)).toHaveLength(20);
    const showAll = byText('Vis alle 34')!;
    showAll.click();
    expect(children.filter((li) => !(li as HTMLElement).hidden)).toHaveLength(34);
    (children[0]!.querySelector('button') as HTMLButtonElement).click();
    expect(intents.drill).toHaveBeenCalledWith(expect.stringMatching(/^\d{9}$/));

    const units = sections[1]!;
    expect(units.querySelector('.section__head .tab__count')?.textContent).toBe('133');
    expect(units.querySelector('.units-count')?.textContent).toBe('Viser 2 av 133 · Se alle på brreg.no ↗');
    const first = units.querySelector('.unit')!;
    // The parent's name is a quieter prefix; the text stays whole.
    expect(first.querySelector('.unit__name')?.textContent).toBe('EQUINOR ASA AVD FORUS');
    expect(first.querySelector('.unit__name .name-prefix')?.textContent).toBe('EQUINOR ASA ');
    expect(first.querySelector('.unit__meta')?.textContent).toBe(`Forusbeen 50, 4035${NBSP}Stavanger · 1${NBSP}840 ansatte`);
    expect(first.querySelector('button.orgnr--sm')?.textContent).toBe(`973${NBSP}118${NBSP}402`);
    expect(first.querySelector('.orgnr__label')).toBeNull();
    // The reading order at every width (the narrow stack is CSS only).
    expect([...first.querySelectorAll('.unit__name, .unit__meta, button')].map((n) => n.className)).toEqual([
      'unit__name',
      'unit__meta',
      'orgnr orgnr--sm',
    ]);
    const gone = units.querySelector('.unit--gone')!;
    expect(gone.querySelector('.unit__meta')?.textContent).toBe('Slettet 3. feb. 2025');
  });

  it('a failed roller fetch: Ledelse says it in the Personer tab\'s sentence, not as a data row', () => {
    const { painter } = setup();
    painter.result(resultPaint({ ...konkurs(), roller: undefined }));
    const ledelse = qa('#panel-oversikt .section').find((sec) => sec.querySelector('.section__head')?.textContent === 'Ledelse')!;
    expect(ledelse.querySelector('dl')).toBeNull();
    expect(ledelse.querySelector('p.section__text')?.textContent).toBe('Kunne ikke hente roller. Prøv igjen senere.');
    expect(q('#panel-personer p.section__text')?.textContent).toBe('Kunne ikke hente roller. Prøv igjen senere.');
  });

  it('merknader and «Endret nylig» come after the ledger, before the tabs', () => {
    const { painter } = setup();
    const company: CompanyData = {
      ...konkurs(),
      enhet: enhetPaategning,
      roller: undefined,
      endringer: [],
    };
    painter.result(resultPaint(company));
    const order = [...app().children].map((c) => c.className.split(' ')[0]);
    const ledger = order.indexOf('ledger');
    const notes = order.indexOf('notes');
    const tabsAt = order.indexOf('tabs');
    expect(ledger).toBeGreaterThan(-1);
    expect(notes).toBeGreaterThan(ledger);
    expect(tabsAt).toBeGreaterThan(notes);
    expect(q('.notes .quote p')?.textContent).toMatch(/^Foretaksregisteret har grunn til å anta/);
    expect(q('.notes .quote__date time')?.getAttribute('datetime')).toBe('2026-09-01');
    expect(q<HTMLElement>('.notes')?.dataset.tone).toBe('warn');
    // The answer never repeats the merknad the quote below carries.
    expect(q('.answer--warn')?.textContent).not.toContain('Foretaksregisteret');
    expect(q('.answer--warn')?.textContent).toContain('merknad i registeret');
    // Aktivitet and Formål say the same thing: Formål is left out, and
    // the one shown is a clamped value with its (measured) «Vis mer».
    const labels = qa('#panel-oversikt .def-row dt').map((d) => d.textContent);
    expect(labels).toContain('Aktivitet');
    expect(labels).not.toContain('Formål');
    const clamp = q('#panel-oversikt .clamp')!;
    expect(clamp.textContent).toBe('Budbil transport.');
    const more = q<HTMLButtonElement>('#panel-oversikt .clamp__btn')!;
    expect(more.hidden).toBe(true);
    expect(more.getAttribute('aria-controls')).toBe(clamp.id);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    more.click();
    expect(clamp.classList.contains('is-open')).toBe(true);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(more.textContent).toBe('Vis mindre');
    more.click();
    expect(clamp.classList.contains('is-open')).toBe(false);
    expect(more.textContent).toBe('Vis mer');
  });

  it('a failed konsern tree and change feed are said, not shown as absent', () => {
    const { painter } = setup({ initialTab: 'enheter' });
    const company: CompanyData = { ...equinor(), konsern: undefined, konsernTree: undefined, endringer: undefined };
    painter.result(resultPaint(company));
    const sections = qa('#panel-enheter > .section');
    expect(sections.map((s) => s.querySelector('.section__head')?.firstChild?.textContent)).toEqual(['Konsern', 'Underenheter']);
    expect(sections[0]!.querySelector('.section__text')?.textContent).toBe(COPY.konsernFailed);
    expect(q('.notes .note-head')?.textContent).toBe('Endret nylig');
    // Changes are information, not a warning: no amber «!» without a merknad.
    expect(q<HTMLElement>('.notes')?.dataset.tone).toBe('neutral');
    expect(q('.notes .note-head use')?.getAttribute('href')).toBe('#g-dot');
    expect(q('.notes .section__text')?.textContent).toBe(COPY.endringerFailed);
    // What the roller still tell (a board change) is listed under it.
    expect(q('.notes .changes li b')?.textContent).toBe('Endret styre');
    // The panel's band stays clean: the tabs carry the messages.
    expect(q('.answer__note')).toBeNull();
    // A company in no group, with the feed in hand: neither line.
    painter.result(resultPaint({ ...equinor(), konsern: null, konsernTree: undefined }));
    expect(qa('#panel-enheter > .section')).toHaveLength(1);
    expect(q('.notes .section__text')).toBeNull();
  });

  it('Kontakt rows title-case the place, street lines as brreg writes them', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    const kontakt = qa('#panel-oversikt .section')[2]!;
    const address = kontakt.querySelector('.def-row dd')!;
    expect(address.textContent).toBe('Forusbeen 504035 Stavanger');
    expect(address.querySelector('br')).not.toBeNull();
  });

  it('the tab panels sit in one region the deep link can scroll under the head', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    const region = q('.tab-panels')!;
    expect(region.previousElementSibling?.getAttribute('role')).toBe('tablist');
    expect([...region.children].map((c) => c.id)).toEqual(['panel-oversikt', 'panel-personer', 'panel-okonomi', 'panel-enheter']);
  });

  it('the region holds its min-height only once the tabs are in use, so a plain load ends at its footer', () => {
    const held = () => q('.tab-panels')!.classList.contains('tab-panels--held');
    const plain = setup();
    plain.painter.result(resultPaint(equinor()));
    expect(held()).toBe(false);
    q<HTMLButtonElement>('#tab-okonomi')!.click();
    expect(held()).toBe(true);
    // A new company starts plain again, on the tab kept from before.
    plain.painter.result(resultPaint(konkurs()));
    expect(held()).toBe(false);
    plain.painter.selectTab('personer');
    expect(held()).toBe(true);
    // A deep link lands on the tabs: held from the first paint.
    const landed = setup({ initialTab: 'enheter' });
    landed.painter.result(resultPaint(equinor()));
    expect(held()).toBe(true);
  });

  it('a tab selected while loading (Back/Forward) holds the region on the result that follows', () => {
    const held = () => q('.tab-panels')!.classList.contains('tab-panels--held');
    const { painter } = setup();
    painter.loading('923609016', { kobling: false });
    painter.selectTab('enheter');
    painter.result(resultPaint(equinor()));
    expect(q('#tab-enheter')!.getAttribute('aria-selected')).toBe('true');
    expect(held()).toBe(true);
    // Used once: the next company starts plain again.
    painter.loading('923609016', { kobling: false });
    painter.result(resultPaint(konkurs()));
    expect(held()).toBe(false);
  });

  it('a tab click persists the key; a restored ?tab= only reflects it; the key survives a new company', () => {
    const { painter, intents } = setup();
    painter.result(resultPaint(equinor()));
    q<HTMLButtonElement>('#tab-okonomi')!.click();
    expect(intents.selectTab).toHaveBeenCalledWith('okonomi');
    expect(shownPanel()).toBe('panel-okonomi');
    painter.selectTab('enheter');
    expect(shownPanel()).toBe('panel-enheter');
    expect(intents.selectTab).toHaveBeenCalledTimes(1);
    painter.result(resultPaint(konkurs()));
    expect(selectedTab()).toBe('tab-enheter');
  });

  it('the konsern row opens the Enheter tab', () => {
    const { painter, intents } = setup();
    painter.result(resultPaint(equinor()));
    q<HTMLButtonElement>('button.konsern')!.click();
    expect(shownPanel()).toBe('panel-enheter');
    expect(intents.selectTab).toHaveBeenCalledWith('enheter');
  });

  it('a drill-in labels the back bar with the company it came from; focus lands on the heading', () => {
    const { painter, intents, roots } = setup({ initialTab: 'personer' });
    painter.result(resultPaint(equinor()));
    // No drill-in, no back: the nav landmark is hidden with its button.
    expect(q<HTMLElement>('nav.back-nav')?.hidden).toBe(true);
    q<HTMLButtonElement>('#panel-personer button.entity-row')!.click();
    expect(intents.drill).toHaveBeenCalled();
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined, focus: 'heading' }));
    painter.setBack(true);
    expect(roots.back.hidden).toBe(false);
    expect(q<HTMLElement>('nav.back-nav')?.hidden).toBe(false);
    expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');
    expect(document.activeElement).toBe(q('h1.ident__name'));
    roots.back.click();
    expect(intents.back).toHaveBeenCalled();
    // A Back restore has no known origin: the plain label.
    painter.result(resultPaint(equinor(), { method: 'drill-in', focus: 'heading' }));
    expect(roots.back.textContent).toBe('Tilbake');
  });

  it('«Oppdater» and a heal on a drilled-in company keep the origin on the back bar', () => {
    const { painter, roots, intents } = setup();
    painter.result(resultPaint(equinor()));
    q<HTMLButtonElement>('#panel-personer button.entity-row')!.click();
    painter.loading(vi.mocked(intents.drill).mock.lastCall![0], { kobling: false });
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined }));
    painter.setBack(true);
    expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');

    // «Oppdater»: the same company through the skeleton.
    painter.loading('915330193', { kobling: false });
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined }));
    expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');

    // A heal: no skeleton.
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined, heal: true }));
    expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');

    // A failed «Oppdater», then «Prøv igjen».
    painter.loading('915330193', { kobling: false });
    painter.error(new Error('network'), { retry: true, focus: false });
    expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');
    painter.loading('915330193', { kobling: false });
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined }));
    expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');
  });

  describe('a failed drill-in', () => {
    // EQUINOR ASA → (drill-in) ANNET AS, the second company has rows to
    // drill on from.
    const annet = (): CompanyData => ({
      ...equinor(),
      enhet: { ...enhetEquinor, organisasjonsnummer: '915330193', navn: 'ANNET AS' },
    });
    function drilledIn(): ReturnType<typeof setup> & { target: () => string } {
      const s = setup();
      const target = (): string => vi.mocked(s.intents.drill).mock.lastCall![0];
      s.painter.result(resultPaint(equinor()));
      q<HTMLButtonElement>('#panel-personer button.entity-row')!.click();
      s.painter.loading(target(), { kobling: false });
      s.painter.result(resultPaint(annet(), { method: 'drill-in', host: undefined }));
      expect(s.roots.back.textContent).toBe('Tilbake til EQUINOR ASA');
      return { ...s, target };
    }

    it('labels the back bar with the company it left, also after «Prøv igjen»', () => {
      const { painter, roots, target } = drilledIn();
      q<HTMLButtonElement>('#panel-personer button.entity-row')!.click();
      painter.loading(target(), { kobling: false });
      painter.error(new Error('network'), { retry: true, focus: false });
      expect(roots.back.textContent).toBe('Tilbake til ANNET AS');

      painter.loading(target(), { kobling: false });
      painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined }));
      expect(roots.back.textContent).toBe('Tilbake til ANNET AS');
    });

    it('Back from it restores the company with the origin that company had', () => {
      const { painter, roots, target } = drilledIn();
      q<HTMLButtonElement>('#panel-personer button.entity-row')!.click();
      painter.loading(target(), { kobling: false });
      painter.error(new Error('network'), { retry: true, focus: false });

      painter.loading('915330193', { kobling: false });
      painter.result(resultPaint(annet(), { method: 'drill-in', host: undefined, focus: 'heading' }));
      expect(roots.back.textContent).toBe('Tilbake til EQUINOR ASA');
    });
  });

  it('a result comes in from the side its load lies on; any other load has no side', () => {
    const { painter } = setup();
    painter.loading('923609016', { kobling: true });
    painter.result(resultPaint(equinor()));
    expect(app().dataset.nav).toBeUndefined();
    painter.loading('915330193', { kobling: false, nav: 'forward' });
    expect(app().dataset.nav).toBeUndefined();
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined }));
    expect(app().dataset.nav).toBe('forward');
    // A heal of it is no second arrival.
    painter.result(resultPaint(konkurs(), { method: 'drill-in', host: undefined, heal: true }));
    expect(app().dataset.nav).toBeUndefined();
    painter.loading('923609016', { kobling: true, nav: 'back' });
    painter.result(resultPaint(equinor()));
    expect(app().dataset.nav).toBe('back');
    // «Oppdater».
    painter.loading('923609016', { kobling: true });
    painter.result(resultPaint(equinor()));
    expect(app().dataset.nav).toBeUndefined();
    // A load that failed leaves no side to the next one.
    painter.loading('915330193', { kobling: false, nav: 'forward' });
    painter.error(new Error('network'), { retry: true, focus: false });
    painter.loading('923609016', { kobling: true });
    painter.result(resultPaint(equinor()));
    expect(app().dataset.nav).toBeUndefined();
  });

  it('a replaced dossier stops watching its tabs: company switch, refresh, heal, and a view without tabs', () => {
    const live = new Set<object>();
    class FakeResizeObserver {
      observe(target: Element): void {
        // The tablist's; a long text in Oversikt has its own.
        if (target.getAttribute('role') === 'tablist') live.add(this);
      }
      unobserve(): void {}
      disconnect(): void {
        live.delete(this);
      }
    }
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    expect(live.size).toBe(1);
    painter.loading('915330193', { kobling: false });
    expect(live.size).toBe(0);
    painter.result(resultPaint(konkurs()));
    expect(live.size).toBe(1);
    painter.result(resultPaint(konkurs(), { heal: true }));
    expect(live.size).toBe(1);
    // A provenance swap keeps the dossier, so the watch too.
    painter.provenance({ method: 'manual', host: undefined });
    expect(live.size).toBe(1);
    painter.empty({ degraded: false, focus: false });
    expect(live.size).toBe(0);
  });

  it('a rejected ?tab= write leaves the remembered tab and the tab on screen the same', () => {
    const { painter, intents } = setup();
    painter.result(resultPaint(equinor()));
    vi.mocked(intents.selectTab).mockImplementation(() => {
      throw new DOMException('throttled', 'SecurityError');
    });
    const swallow = (ev: Event): void => ev.preventDefault();
    window.addEventListener('error', swallow);
    try {
      q<HTMLButtonElement>('#tab-okonomi')!.click();
    } catch {
      // The write's own error, as the engine reports it.
    }
    window.removeEventListener('error', swallow);
    expect(intents.selectTab).toHaveBeenCalledWith('okonomi');
    expect(shownPanel()).toBe('panel-okonomi');
    expect(selectedTab()).toBe('tab-okonomi');
    expect(q('.tab-panels')!.classList.contains('tab-panels--held')).toBe(true);
    painter.result(resultPaint(konkurs()));
    expect(selectedTab()).toBe('tab-okonomi');
  });

  it('a search opened mid-slide ends the slide: the restored panel does not play it again', () => {
    const { painter, roots } = setup();
    painter.result(resultPaint(equinor()));
    q<HTMLButtonElement>('#tab-okonomi')!.click();
    expect(q('#panel-okonomi')!.dataset.enter).toBe('next');
    roots.search.value = 'kiwi';
    roots.search.dispatchEvent(new Event('input', { bubbles: true }));
    expect(app().dataset.state).toBe('search');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(shownPanel()).toBe('panel-okonomi');
    expect(q('#panel-okonomi')!.dataset.enter).toBeUndefined();
  });

  it('a provenance swap does not replay the arrival', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    expect(app().classList.contains('reveal')).toBe(true);
    painter.provenance({ method: 'manual', host: undefined });
    expect(app().classList.contains('reveal')).toBe(false);
  });

  it('provenance swaps what is above the tabs and keeps the tab panels', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    const panel = q('#panel-oversikt');
    expect(byText('Feil bedrift?')).toBeDefined();
    painter.provenance({ method: 'manual', host: undefined });
    expect(byText('Feil bedrift?')).toBeUndefined();
    expect(q('.ledger-row[data-key="kobling"]')).toBeNull();
    expect(q('#panel-oversikt')).toBe(panel);
    expect(qa('h1')).toHaveLength(1);
  });

  it('badges the followed tab like the popup: warn/danger for the tab’s own company, cleared otherwise', () => {
    const { painter, deps } = setup();
    const scan: CompanyData = { ...konkurs(), enhet: enhetPaategning, roller: undefined };
    painter.result(resultPaint(scan, { tabId: 7 }));
    expect(deps.setBadge).toHaveBeenLastCalledWith(7, 'warn');
    painter.result(resultPaint(konkurs(), { tabId: 7, method: 'url-param', host: 'example.no' }));
    expect(deps.setBadge).toHaveBeenLastCalledWith(7, 'danger');
    // An ok answer clears; so does a company that is not the tab's own.
    painter.result(resultPaint(equinor(), { tabId: 7 }));
    expect(deps.setBadge).toHaveBeenLastCalledWith(7, undefined);
    painter.result(resultPaint(konkurs(), { tabId: 7, method: 'drill-in', host: undefined }));
    expect(deps.setBadge).toHaveBeenLastCalledWith(7, undefined);
    // A same-company keep on another tab re-judges for that tab.
    painter.result(resultPaint(scan, { tabId: 7 }));
    painter.provenance({ method: 'host-auto', host: 'www.equinor.com', tabId: 8 });
    expect(deps.setBadge).toHaveBeenLastCalledWith(8, 'warn');
    // Picker, empty and error paints clear it; no tab id, no call.
    painter.picker('nrk.no', [], { focus: false, tabId: 7 });
    expect(deps.setBadge).toHaveBeenLastCalledWith(7, undefined);
    vi.mocked(deps.setBadge).mockClear();
    painter.empty({ host: 'x.no', degraded: false, focus: false, tabId: 9 });
    expect(deps.setBadge).toHaveBeenLastCalledWith(9, undefined);
    painter.error(new Error('x'), { retry: false, focus: false, tabId: 9 });
    expect(deps.setBadge).toHaveBeenCalledTimes(2);
    painter.result(resultPaint(scan));
    expect(deps.setBadge).toHaveBeenCalledTimes(2);
    // A kept picker / empty state that now follows another tab clears
    // that tab's badge and repaints nothing.
    const main = app().innerHTML;
    painter.clearBadge(11);
    expect(deps.setBadge).toHaveBeenLastCalledWith(11, undefined);
    expect(app().innerHTML).toBe(main);
  });

  it('the freshness tick moves the footer text on in place: focus on «Oppdater» survives', async () => {
    vi.useFakeTimers();
    let current = NOW.getTime();
    const { painter } = setup({ now: () => new Date(current) });
    painter.result(resultPaint(equinor(), { focus: 'refresh' }));
    const refresh = byText('Oppdater')!;
    expect(document.activeElement).toBe(refresh);
    expect(q('.foot')?.textContent).toContain('Hentet for 2 min siden');
    current += 60_000;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(q('.foot')?.textContent).toContain('Hentet for 3 min siden');
    expect(document.activeElement).toBe(refresh);
    expect(byText('Oppdater')).toBe(refresh);
  });

  it('a same-view keep puts focus back on the equivalent control it rebuilt, or leaves it alone', () => {
    const { painter } = setup();
    painter.result(resultPaint(equinor()));
    const reject = byText('Feil bedrift?')!;
    reject.focus();
    expect(document.activeElement).toBe(reject);
    painter.provenance({ method: 'host-auto', host: 'nettbank.equinor.com' });
    const again = byText('Feil bedrift?')!;
    expect(again).not.toBe(reject);
    expect(document.activeElement).toBe(again);
    // The footer is rebuilt too (its report link changes with the host).
    byText('Oppdater')!.focus();
    painter.provenance({ method: 'host-auto', host: 'www.equinor.com' });
    expect(document.activeElement).toBe(byText('Oppdater'));
    // Focus outside the rebuilt blocks is not touched…
    q<HTMLButtonElement>('#tab-personer')!.focus();
    painter.provenance({ method: 'host-auto', host: 'www.equinor.com' });
    expect(document.activeElement).toBe(q('#tab-personer'));
    // …and a control that is gone (no «Feil bedrift?» on a manual pick) drops focus to the body.
    byText('Feil bedrift?')!.focus();
    painter.provenance({ method: 'manual', host: undefined });
    expect(byText('Feil bedrift?')).toBeUndefined();
    expect(document.activeElement).toBe(document.body);
  });

  it('«Feil bedrift?» and «Oppdater» reach the controller; the footer carries the freshness', () => {
    const { painter, intents } = setup();
    painter.result(resultPaint(equinor()));
    byText('Feil bedrift?')!.click();
    expect(intents.reject).toHaveBeenCalledOnce();
    expect(q('.foot')?.textContent).toContain('Hentet for 2 min siden');
    byText('Oppdater')!.click();
    expect(intents.refresh).toHaveBeenCalledOnce();
    painter.result(resultPaint(equinor(), { focus: 'refresh' }));
    expect(document.activeElement).toBe(byText('Oppdater'));
  });
});

describe('loading, error, empty, picker', () => {
  it('loading: the skeleton, main inert and busy, the live region says «Henter»', async () => {
    vi.useFakeTimers();
    const { painter, live } = setup();
    painter.loading('923609016', { kobling: true });
    expect(app().dataset.state).toBe('loading');
    expect(app().hasAttribute('inert')).toBe(true);
    expect(app().getAttribute('aria-busy')).toBe('true');
    expect(q('.answer--loading')).not.toBeNull();
    expect(qa('.ledger-row dt').map((d) => d.textContent)).toEqual(['Kobling', 'Status', 'Alder', 'Ansatte', 'Regnskap']);
    // No site in play (a recent, a drill-in, an org.nr): the result has
    // no Kobling row, so neither has the skeleton.
    painter.loading('923609016', { kobling: false });
    expect(qa('.ledger-row dt').map((d) => d.textContent)).toEqual(['Status', 'Alder', 'Ansatte', 'Regnskap']);
    expect(q('[role="tablist"]')).toBeNull();
    expect(q('.foot')?.textContent).toContain('Henter …');
    await vi.advanceTimersByTimeAsync(0);
    expect(live.textContent).toBe(`Henter 923${NBSP}609${NBSP}016 fra Brønnøysundregistrene …`);
  });

  it('error: the org.nr context, a warn band (never a stamp) with «Prøv igjen» only when retry is possible', () => {
    const { painter, intents } = setup();
    painter.loading('984851006', { kobling: false });
    painter.error(new TypeError('Failed to fetch'), { retry: true, focus: true });
    expect(app().dataset.state).toBe('error');
    expect(document.body.dataset.answer).toBe('warn');
    expect(q('[role="alert"]')).toBeNull();
    expect(q('.context')?.textContent).toBe(`Oppslag på org.nr 984${NBSP}851${NBSP}006`);
    expect(q('.answer--warn h2')?.textContent).toBe('Fikk ikke svar fra Brønnøysundregistrene');
    expect(document.activeElement).toBe(q('.answer--warn h2'));
    expect(q('.answer--warn')?.textContent).toContain('Sjekk nettverkstilkoblingen og prøv igjen.');
    // A failed lookup has no match to report.
    expect(byText(COPY.report)).toBeUndefined();
    byText('Prøv igjen')!.click();
    expect(intents.retry).toHaveBeenCalledOnce();
    painter.error(new Error('No entity found for orgnr 984851006.'), { retry: false, focus: false });
    expect(byText('Prøv igjen')).toBeUndefined();
  });

  it('empty: no site, a site without a match, and a degraded check with its way out', async () => {
    const { painter, intents, roots } = setup({ recents: [{ orgnr: '984851006', navn: 'DNB BANK ASA', ts: 1 }] });
    painter.empty({ degraded: false, focus: true });
    expect(app().dataset.state).toBe('empty');
    expect(q('.empty h1')?.textContent).toBe('Ingen nettside å slå opp');
    expect(q('.empty p')?.textContent).toBe(COPY.emptyPanelText);
    expect(document.activeElement).toBe(roots.search);
    await vi.waitFor(() => expect(q('button.recent')).not.toBeNull());
    q<HTMLButtonElement>('button.recent')!.click();
    expect(intents.recent).toHaveBeenCalledWith('984851006');

    painter.empty({ host: 'www.example.com', degraded: false, focus: false });
    expect(q('.empty h1')?.textContent).toBe('Fant ikke selskapet bak example.com');
    expect(q('.answer--warn')).toBeNull();

    // A failed check leads with the error band; no h1 repeats it, one
    // line points at the masthead field.
    painter.empty({ host: 'www.example.com', degraded: true, focus: false });
    expect(document.body.dataset.answer).toBe('warn');
    expect(app().firstElementChild?.matches('section.answer--warn')).toBe(true);
    expect(q('.answer--warn h2')?.textContent).toBe('Fikk ikke svar fra Brønnøysundregistrene');
    expect(q('main h1')).toBeNull();
    expect(q('.empty > p')?.textContent).toBe(COPY.emptyPanelText);
    byText('Prøv igjen')!.click();
    expect(intents.retry).toHaveBeenCalledOnce();
  });

  it('empty for a site with a stored «Ingen av disse» says so and offers «Glem valget»', async () => {
    const { painter, intents, deps } = setup();
    deps.getRememberedChoice.mockResolvedValue({ kind: 'none' } as never);
    painter.empty({ host: 'www.nrk.no', degraded: false, focus: false });
    await vi.waitFor(() => expect(byText('Glem valget for nrk.no')).toBeDefined());
    expect(q('.empty h1')?.textContent).toBe('Du valgte «Ingen av disse» for nrk.no');
    byText('Glem valget for nrk.no')!.click();
    expect(intents.forget).toHaveBeenCalledOnce();
  });

  it('picker: the first row clicked wins while its choice is being stored', async () => {
    const { painter, intents, deps } = setup();
    const candidates = [
      { ...(enhetEquinor as Enhet), evidence: 'navn' as const },
      { ...(enhetKonkurs as Enhet), evidence: 'navn' as const },
    ];
    let stored!: () => void;
    deps.setPickerChoice.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        stored = resolve;
      }),
    );
    painter.picker('www.nrk.no', candidates, { focus: false });
    const rows = qa('button.pick');
    rows[0]!.click();
    rows[1]!.click();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true, cancelable: true }));
    expect(deps.setPickerChoice).toHaveBeenCalledTimes(1);
    expect(deps.setPickerChoice).toHaveBeenCalledWith('www.nrk.no', '923609016');
    stored();
    await vi.waitFor(() => expect(intents.pick).toHaveBeenCalledWith('www.nrk.no', '923609016'));
    expect(intents.none).not.toHaveBeenCalled();
    expect(intents.pick).toHaveBeenCalledTimes(1);
  });

  it('updates picker shortcuts without dropping a search on the same site', () => {
    const { painter, deps } = setup();
    const first = { ...(enhetEquinor as Enhet), evidence: 'navn' as const };
    const second = { ...(enhetKonkurs as Enhet), evidence: 'navn' as const };
    painter.picker('example.no', [first], { focus: false });
    const input = q<HTMLInputElement>('.pick-search input')!;
    input.focus();
    input.value = 'bank';
    painter.picker('example.no', [second, first], { focus: false });
    expect(document.activeElement).toBe(input);
    expect(q<HTMLInputElement>('.pick-search input')?.value).toBe('bank');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(deps.setPickerChoice).toHaveBeenCalledWith('example.no', second.organisasjonsnummer);
  });

  it('keeps keyboard focus in the picker when the focused company drops out', () => {
    const { painter } = setup();
    const first = { ...(enhetEquinor as Enhet), evidence: 'navn' as const };
    const second = { ...(enhetKonkurs as Enhet), evidence: 'navn' as const };
    painter.picker('example.no', [first, second], { focus: true });
    painter.picker('example.no', [second], { focus: false });
    expect(document.activeElement).toBe(q('.pick-head h1'));
  });

  it('picker: the choice is persisted before the controller hears of it', async () => {
    const { painter, intents, deps } = setup();
    const candidates = [{ ...(enhetEquinor as Enhet), evidence: 'navn' as const }];
    painter.picker('www.nrk.no', candidates, { focus: true });
    expect(app().dataset.state).toBe('picker');
    expect(document.body.dataset.answer).toBe('pick');
    expect(q('.pick-head h1')?.textContent).toBe('Fant ikke selskapet bak nrk.no');
    expect(q<HTMLInputElement>('.pick-search input')?.value).toBe('');
    const first = q<HTMLButtonElement>('button.pick')!;
    expect(document.activeElement).toBe(first);
    first.click();
    expect(intents.pick).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(intents.pick).toHaveBeenCalledWith('www.nrk.no', '923609016'));
    expect(deps.setPickerChoice).toHaveBeenCalledWith('www.nrk.no', '923609016');
    q<HTMLButtonElement>('button.pick--none')!.click();
    await vi.waitFor(() => expect(intents.none).toHaveBeenCalledWith('www.nrk.no'));
    expect(deps.setPickerChoice).toHaveBeenLastCalledWith('www.nrk.no', null);
  });
});

describe('the masthead search view', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () =>
      new Response(JSON.stringify({ _embedded: { enheter: [enhetEquinor] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  it('typing swaps main for results with a back bar; Escape puts the previous DOM back untouched', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots, intents } = setup({ recents: [{ orgnr: '984851006', navn: 'DNB BANK ASA', ts: 1 }] });
    painter.result(resultPaint(equinor()));
    q<HTMLButtonElement>('#tab-personer')!.click();
    const panel = q('#panel-personer');
    painter.setBack(false);

    roots.search.value = 'equinor';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    expect(app().dataset.state).toBe('search');
    expect(q('h1')).toBeNull();
    expect(q('.search-view button.back')?.textContent).toBe('Tilbake til EQUINOR ASA');
    await vi.waitFor(() => expect(q('.results button.recent')).not.toBeNull());
    expect(q('.results button.recent b')?.textContent).toBe('EQUINOR\u00A0ASA');

    // An empty field shows the recents instead of the results.
    roots.search.value = '';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(() => expect(q('.search-view .section:not([hidden]) .section__head')?.textContent).toBe('Nylig sett'));

    // The footer's freshness row describes the result kept aside, not
    // the search: only the attribution stays while the search is open.
    expect(roots.foot.textContent).not.toContain('Hentet');
    expect(roots.foot.textContent).toContain('NLOD 2.0');

    // The way back asks the register for nothing.
    const asked = fetchMock.mock.calls.length;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(app().dataset.state).toBe('result');
    expect(document.body.dataset.answer).toBe('ok');
    expect(roots.foot.textContent).toContain('Hentet for 2 min siden');
    expect(q('#panel-personer')).toBe(panel);
    expect(shownPanel()).toBe('panel-personer');
    expect(roots.search.value).toBe('');
    expect(document.activeElement).toBe(roots.search);
    expect(fetchMock).toHaveBeenCalledTimes(asked);
    expect(intents.manual).not.toHaveBeenCalled();
  });

  it('a heal (the figures after a grant) never closes the search; it lands when the search closes back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots } = setup({ initialTab: 'okonomi' });
    const blocked = { ...equinor(), regnskap: undefined, noHostAccess: true as const };
    painter.result(resultPaint(blocked));
    expect(q('#panel-okonomi .section__act')).not.toBeNull();

    roots.search.value = 'Tomra';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    expect(app().dataset.state).toBe('search');

    painter.result(resultPaint(equinor(), { heal: true, focus: 'tab' }));
    expect(app().dataset.state).toBe('search');
    expect(roots.search.value).toBe('Tomra');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(app().dataset.state).toBe('result');
    expect(q('#panel-okonomi .section__act')).toBeNull();
    expect(q('#panel-okonomi .fig-head h2')?.textContent).toBe('Årsregnskap 2025');
    expect(document.activeElement).toBe(roots.search);
  });

  it('a waiting heal lands with the provenance that came after it, not the old site', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots, deps } = setup({ initialTab: 'okonomi' });
    painter.result(resultPaint({ ...equinor(), regnskap: undefined, noHostAccess: true }, { tabId: 1 }));
    roots.search.value = 'Tomra';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    painter.result(resultPaint(equinor(), { heal: true, tabId: 1 }));
    // A tab switch to the same company from another site (keepView).
    painter.provenance({ method: 'manual', host: undefined, tabId: 2 });
    vi.mocked(deps.setBadge).mockClear();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(q('#panel-okonomi .fig-head h2')?.textContent).toBe('Årsregnskap 2025');
    // No Kobling row for a manual pick: the old site's row is gone.
    expect(qa('.ledger-row').map((r) => r.dataset.key)).not.toContain('kobling');
    const badged = (vi.mocked(deps.setBadge).mock.calls as unknown[][]).map((c) => c[0]);
    expect(badged.length).toBeGreaterThan(0);
    expect(badged.every((tabId) => tabId === 2)).toBe(true);
  });

  it('a heal kept for a search that a new paint replaces is dropped', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots } = setup({ initialTab: 'okonomi' });
    painter.result(resultPaint({ ...equinor(), regnskap: undefined, noHostAccess: true }));
    roots.search.value = 'Tomra';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    painter.result(resultPaint(equinor(), { heal: true }));
    painter.loading('984851006', { kobling: false });
    expect(app().dataset.state).toBe('loading');
    expect(q('#panel-okonomi')).toBeNull();
  });

  it('choosing a hit is a manual pick; a paint from the controller discards the search', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots, intents } = setup();
    painter.result(resultPaint(equinor()));
    roots.search.value = 'equinor';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(() => expect(q('.results button.recent')).not.toBeNull());
    q<HTMLButtonElement>('.results button.recent')!.click();
    expect(intents.manual).toHaveBeenCalledWith('923609016');
    painter.loading('923609016', { kobling: false });
    expect(app().dataset.state).toBe('loading');
    expect(roots.search.value).toBe('');
  });

  it('a search opened over a load is operable: inert and busy step aside with the skeleton', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots } = setup();
    painter.loading('923609016', { kobling: false });
    expect(app().hasAttribute('inert')).toBe(true);
    roots.search.value = 'equinor';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    expect(app().dataset.state).toBe('search');
    expect(app().hasAttribute('inert')).toBe(false);
    expect(app().getAttribute('aria-busy')).toBe('false');
    await vi.waitFor(() => expect(q('.results button.recent')).not.toBeNull());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(app().dataset.state).toBe('loading');
    expect(app().hasAttribute('inert')).toBe(true);
    expect(app().getAttribute('aria-busy')).toBe('true');
  });

  it.each(['result', 'error'] as const)('keeps a search typed during a load until Escape reveals its %s', (outcome) => {
    const { painter, roots, deps } = setup();
    painter.loading('923609016', { kobling: false });
    roots.search.value = 'bank';
    roots.search.dispatchEvent(new Event('input'));
    if (outcome === 'result') painter.result(resultPaint(equinor(), { tabId: 7 }));
    else painter.error(new Error('offline'), { focus: true, retry: true, tabId: 7 });

    expect(deps.setBadge).toHaveBeenCalledOnce();
    expect(roots.search.value).toBe('bank');
    expect(app().dataset.state).toBe('search');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(app().dataset.state).toBe(outcome);
    expect(app().hasAttribute('inert')).toBe(false);
    // By Escape the tab might have navigated elsewhere.
    expect(deps.setBadge).toHaveBeenCalledOnce();
  });

  it.each(['picker', 'empty', 'result'] as const)('keeps a search typed before the panel has painted, until Escape reveals its %s', (outcome) => {
    const { painter, roots } = setup();
    roots.search.value = 'bank';
    roots.search.dispatchEvent(new Event('input'));
    if (outcome === 'picker') painter.picker('example.no', [{ ...(enhetEquinor as Enhet), evidence: 'navn' as const }], { focus: true });
    else if (outcome === 'empty') painter.empty({ host: 'example.no', degraded: false, focus: true });
    else {
      painter.loading('923609016', { kobling: false });
      painter.result(resultPaint(equinor()));
    }
    expect(roots.search.value).toBe('bank');
    expect(app().dataset.state).toBe('search');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(app().dataset.state).toBe(outcome);
    expect(app().hasAttribute('inert')).toBe(false);
  });

  it('a hit chosen before the panel has painted closes the search', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots, intents } = setup();
    roots.search.value = 'equinor';
    roots.search.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(() => expect(q('.results button.recent')).not.toBeNull());
    q<HTMLButtonElement>('.results button.recent')!.click();
    expect(intents.manual).toHaveBeenCalledWith('923609016');
    painter.loading('923609016', { kobling: false });
    expect(app().dataset.state).toBe('loading');
    expect(roots.search.value).toBe('');
  });

  it('a search request prefills the field and runs it over the empty state', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { painter, roots } = setup();
    painter.empty({ degraded: false, query: 'equinor', focus: true });
    expect(roots.search.value).toBe('equinor');
    expect(app().dataset.state).toBe('search');
    expect(q('.search-view button.back')?.textContent).toBe('Tilbake');
    await vi.waitFor(() => expect(q('.results button.recent')).not.toBeNull());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(app().dataset.state).toBe('empty');
    expect(q('.empty h1')?.textContent).toBe('Ingen nettside å slå opp');
  });
});

describe('the auto-sync switch and consent band', () => {
  it('flips aria-checked like a checkbox, shows the exact disclosure, and «Slå på» fires synchronously', () => {
    const { toggle, underMast, roots } = setup();
    const ui = createSwitchAutoSyncUi(toggle, underMast, roots.live);
    const change = vi.fn();
    const accept = vi.fn();
    const cancel = vi.fn();
    ui.onChange(change);
    ui.onConsentAccept(accept);
    ui.onConsentCancel(cancel);
    expect(toggle.getAttribute('role')).toBe('switch');
    toggle.click();
    expect(ui.checked).toBe(true);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(change).toHaveBeenCalledOnce();

    const band = underMast.querySelector<HTMLElement>('.consent')!;
    expect(band.hidden).toBe(true);
    ui.showConsent(true);
    expect(band.hidden).toBe(false);
    expect(band.getAttribute('role')).toBe('group');
    expect(band.querySelector('.consent__text')?.textContent).toBe(
      'Auto-oppdater slår opp siden du ser på hver gang du bytter fane eller åpner en ny side, ' +
        'så lenge et brreg-snap-panel er åpent: domenet sendes til Brønnøysundregistrene (data.brreg.no). ' +
        'Ingenting sendes til utvikleren. Nettleseren spør deretter om tilgang til fanene.',
    );
    const on = band.querySelector<HTMLButtonElement>('.btn--primary')!;
    expect(on.textContent).toBe('Slå på');
    expect(document.activeElement).toBe(on);
    on.click();
    expect(accept).toHaveBeenCalledOnce();
    band.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cancel).toHaveBeenCalledOnce();
    band.querySelector<HTMLButtonElement>('.text-btn')!.click();
    expect(cancel).toHaveBeenCalledTimes(2);

    ui.checked = false;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    ui.disabled = true;
    toggle.click();
    expect(change).toHaveBeenCalledOnce();
    ui.showStatus('Tilgang avvist');
    expect(underMast.querySelector('.consent__status')?.textContent).toBe('Tilgang avvist');
    ui.showStatus(null);
    expect(underMast.querySelector<HTMLElement>('.consent__status')?.hidden).toBe(true);
    expect(qa('[aria-live]')).toHaveLength(1);
  });
});

describe('appendName (name-prefix muting)', () => {
  // `text` is what the name renders as: a trailing legal form follows a no-break space.
  const muted = (name: string, parent: string, text = name) => {
    const b = document.createElement('b');
    appendName(b, name, parent);
    expect(b.textContent).toBe(text);
    return b.querySelector('.name-prefix')?.textContent ?? null;
  };

  it('mutes the parent prefix only when the name continues after it', () => {
    expect(muted('NORDVIK ENERGI ASA AVD FORUS', 'NORDVIK ENERGI ASA')).toBe('NORDVIK ENERGI ASA ');
    expect(muted('NORDVIK ENERGI ASA', 'NORDVIK ENERGI ASA', 'NORDVIK ENERGI\u00A0ASA')).toBeNull();
    expect(muted('NORDVIK ENERGISERVICE AS', 'NORDVIK ENERGI', 'NORDVIK ENERGISERVICE\u00A0AS')).toBeNull();
  });

  it('also mutes the parent’s base name (minus its legal form), whole words only', () => {
    expect(muted('EQUINOR ALGERIA AS', 'EQUINOR ASA', 'EQUINOR ALGERIA\u00A0AS')).toBe('EQUINOR ');
    expect(muted('EQUINOR ASA AVD BERGEN', 'EQUINOR ASA')).toBe('EQUINOR ASA ');
    expect(muted('EQUINORSK AS', 'EQUINOR ASA', 'EQUINORSK\u00A0AS')).toBeNull();
    expect(muted('Equinor Energy AS', 'EQUINOR ASA', 'Equinor Energy\u00A0AS')).toBe('Equinor ');
    // The base name must not swallow the whole child name.
    expect(muted('EQUINOR', 'EQUINOR ASA')).toBeNull();
    expect(muted('EQUINOR AS', 'EQUINOR ASA', 'EQUINOR\u00A0AS')).toBeNull();
    expect(muted('EQUINOR ASA', 'EQUINOR ASA', 'EQUINOR\u00A0ASA')).toBeNull();
    // A parent whose last word is not a legal form has no base name.
    expect(muted('KIWI NORGE BUTIKK AS', 'KIWI NORGE', 'KIWI NORGE BUTIKK\u00A0AS')).toBe('KIWI NORGE ');
    expect(muted('KIWI BUTIKK AS', 'KIWI NORGE', 'KIWI BUTIKK\u00A0AS')).toBeNull();
    expect(baseName('EQUINOR ASA')).toBe('EQUINOR');
    expect(baseName('OBOS BBL')).toBe('OBOS');
    expect(baseName('AS')).toBe('AS');
    expect(baseName('KIWI NORGE')).toBe('KIWI NORGE');
  });
});
