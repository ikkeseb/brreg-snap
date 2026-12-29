// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeBrowser } from './helpers/fake-browser.js';
import {
  attachManualSearch,
  parseOrgnrQuery,
} from '../src/lib/ui/manual-search.js';
import { searchPainter } from '../src/lib/view/components/search.js';
import type { SearchHit } from '../src/types/brreg.js';
import enhetDnb from './fixtures/brreg/enhet-984851006-dnb.json';
import enhetEquinor from './fixtures/brreg/enhet-923609016-equinor.json';
import underenhetAlta from './fixtures/brreg/underenhet-973160834.json';

const API = 'https://data.brreg.no/enhetsregisteret/api';
// A non-breaking space, as in a rendered footer's "923 609 016".
const NBSP = String.fromCharCode(0xa0);

describe('parseOrgnrQuery', () => {
  it.each([
    ['923609016'],
    ['923 609 016'],
    ['923.609.016'],
    [['923', '609', '016'].join(NBSP)],
    ['NO 923 609 016 MVA'],
    ['no923609016mva'],
    ['  923 609 016  '],
    // The label a site footer prints before the number.
    ['Org.nr. 923 609 016'],
    ['Org nr: 923609016'],
    ['Org.nr: 923 609 016'],
    ['Orgnr 923609016'],
    ['ORG.NR.923609016'],
    ['org. nr. 923.609.016'],
    ['Org.nr.: NO 923 609 016 MVA'],
    [`Org.nr.${NBSP}${['923', '609', '016'].join(NBSP)}`],
  ])('reads %j as orgnr 923609016', (query) => {
    expect(parseOrgnrQuery(query)).toEqual({ kind: 'orgnr', orgnr: '923609016' });
  });

  it('flags nine digits that fail the check digit', () => {
    expect(parseOrgnrQuery('923 609 017')).toEqual({
      kind: 'invalid',
      digits: '923609017',
    });
  });

  it('flags a labelled number that fails the check digit', () => {
    expect(parseOrgnrQuery('Org.nr. 923 609 017')).toEqual({
      kind: 'invalid',
      digits: '923609017',
    });
  });

  it.each([
    ['Equinor'],
    ['dnb bank'],
    ['12345'],
    ['9236090161'],
    ['7-eleven'],
    ['Orgnr'],
    ['Org.nr. 12345'],
    ['Organic 923609016'],
  ])(
    'leaves %j to the name search',
    (query) => {
      expect(parseOrgnrQuery(query)).toBeUndefined();
    },
  );
});

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fetchMock = vi.fn();

function routeBrreg(routes: Record<string, () => Response>): void {
  fetchMock.mockImplementation(async (input: string | URL) => {
    return routes[String(input)]?.() ?? new Response('', { status: 404 });
  });
}

// The two requests a name search can make (src/lib/name-search.ts).
const bySize = (navn: string): string =>
  `${API}/enheter?navn=${navn}&navnMetodeForSoek=FORTLOEPENDE&sort=antallAnsatte%2CDESC&size=20`;
const byMatch = (navn: string): string => `${API}/enheter?navn=${navn}&size=10`;

let nextOrgnr = 900000000;
const company = (navn: string, antallAnsatte?: number): SearchHit => ({
  organisasjonsnummer: String((nextOrgnr += 1)),
  navn,
  ...(antallAnsatte === undefined ? {} : { antallAnsatte }),
});

const names = (rows: Iterable<Element>): (string | undefined)[] =>
  [...rows].map((row) => row.querySelector('b')?.textContent?.replace(/\u00a0/g, ' '));

function fetchedUrls(): string[] {
  return fetchMock.mock.calls.map(([u]) => String(u));
}

// The rows are the shared search rows (components/search.ts): a
// <button class="recent"> per hit, a .results__note line for a note or
// an error (with its «Prøv igjen» text button).
function setup() {
  const inputEl = document.createElement('input');
  const resultsEl = document.createElement('ul');
  document.body.replaceChildren(inputEl, resultsEl);
  const selected: SearchHit[] = [];
  const announced: string[] = [];
  const controller = attachManualSearch({
    inputEl,
    resultsEl,
    paint: searchPainter,
    announce: (text) => announced.push(text),
    onSelect: (hit) => selected.push(hit),
  });
  // Type, then let the 250 ms debounce elapse.
  const type = async (value: string) => {
    inputEl.value = value;
    inputEl.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(250);
  };
  const hits = () => [...resultsEl.querySelectorAll<HTMLButtonElement>('button.recent')];
  return { inputEl, resultsEl, selected, announced, type, controller, hits };
}

beforeEach(() => {
  // Only the debounce timer is faked; response bodies still stream.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  // The lookups cache in storage.session; start every test cold.
  fakeBrowser();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('manual search', () => {
  it('removes the previous hits as soon as the user types a different query', async () => {
    routeBrreg({ [`${API}/enheter/923609016`]: () => json(enhetEquinor) });
    const { inputEl, type, hits } = setup();
    await type('923609016');
    await vi.waitFor(() => expect(hits()).toHaveLength(1));

    inputEl.value = '984851006';
    inputEl.dispatchEvent(new Event('input'));
    expect(hits()).toHaveLength(0);
  });

  it('looks a spaced orgnr up directly and shows the company as the hit', async () => {
    routeBrreg({ [`${API}/enheter/923609016`]: () => json(enhetEquinor) });
    const { selected, announced, type, hits } = setup();
    await type('923 609 016');
    await vi.waitFor(() => expect(hits()).toHaveLength(1));

    const [hit] = hits();
    expect(hit!.querySelector('b')?.textContent).toBe('EQUINOR\u00A0ASA');
    expect(hit!.querySelector('.recent__on')?.textContent).toBe(`923${NBSP}609${NBSP}016`);
    expect(announced.at(-1)).toBe('1 treff.');
    // Straight to the entity, never a fuzzy name search on the digits.
    expect(fetchedUrls()).toEqual([`${API}/enheter/923609016`]);

    hit!.click();
    expect(selected.map((h) => h.organisasjonsnummer)).toEqual(['923609016']);
  });

  it('accepts the MVA form printed on invoices', async () => {
    routeBrreg({ [`${API}/enheter/923609016`]: () => json(enhetEquinor) });
    const { resultsEl, type, hits } = setup();
    await type('NO 923 609 016 MVA');
    await vi.waitFor(() => expect(hits()).toHaveLength(1));
    expect(resultsEl.textContent).toContain('EQUINOR\u00A0ASA');
  });

  it('shows an underenhet with its parent, and selecting it loads the branch orgnr', async () => {
    routeBrreg({
      [`${API}/underenheter/973160834`]: () => json(underenhetAlta),
      [`${API}/enheter/984851006`]: () => json(enhetDnb),
    });
    const { selected, type, hits } = setup();
    await type('973160834');
    await vi.waitFor(() => expect(hits()).toHaveLength(1));

    const [hit] = hits();
    expect(hit!.querySelector('b')?.textContent).toBe(
      'DNB BANK ASA AVD ALTA — avdeling av DNB BANK\u00A0ASA',
    );
    hit!.click();
    // The load falls back to the parent the same way (company-load).
    expect(selected.map((h) => h.organisasjonsnummer)).toEqual(['973160834']);
  });

  it('says so when the orgnr is neither an enhet nor an underenhet', async () => {
    routeBrreg({});
    const { resultsEl, type, hits } = setup();
    await type('984851006');
    await vi.waitFor(() =>
      expect(resultsEl.textContent).toBe(
        'Fant ikke noe selskap med org.nr 984851006.',
      ),
    );
    expect(hits()).toHaveLength(0);
  });

  it('rejects a bad check digit without asking brreg', async () => {
    routeBrreg({});
    const { resultsEl, type } = setup();
    await type('923609017');
    await vi.waitFor(() =>
      expect(resultsEl.textContent).toBe(
        '923609017 er ikke et gyldig org.nr.',
      ),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still searches names', async () => {
    routeBrreg({
      [bySize('dnb+bank')]: () => json({}),
      [byMatch('dnb+bank')]: () => json({ _embedded: { enheter: [enhetDnb] } }),
    });
    const { resultsEl, type, hits } = setup();
    await type('dnb bank');
    await vi.waitFor(() => expect(hits()).toHaveLength(1));
    expect(resultsEl.textContent).toContain('DNB BANK\u00A0ASA');
  });

  it('puts the largest companies that begin with the word first, the rest under', async () => {
    // The register's own answers for «tine», shortened: by employees it
    // mixes in look-alikes, by match it leaves TINE SA out.
    const tineSa = company('TINE SA', 4914);
    const hedsten = company('TINE HEDSTEN AS', 20);
    routeBrreg({
      [bySize('tine')]: () =>
        json({ _embedded: { enheter: [tineSa, company('TINDE HYTTER AS', 114), hedsten] } }),
      [byMatch('tine')]: () =>
        json({
          _embedded: {
            enheter: [company('TINEJOSSI'), company('SENIORKLUBBEN TINE'), company('TINE BERGLI'), hedsten],
          },
        }),
    });
    const { type, hits } = setup();
    await type('tine');
    await vi.waitFor(() => expect(hits()).toHaveLength(5));
    expect(names(hits())).toEqual([
      'TINE SA',
      'TINE HEDSTEN AS',
      'TINE BERGLI',
      'SENIORKLUBBEN TINE',
      'TINEJOSSI',
    ]);
  });

  it('finds the words in another order before a larger company with one of them', async () => {
    routeBrreg({
      [bySize('norge+telenor')]: () => json({}),
      [byMatch('norge+telenor')]: () =>
        json({ _embedded: { enheter: [company('TELENOR ASA', 9000), company('TELENOR NORGE AS', 2737)] } }),
    });
    const { type, hits } = setup();
    await type('norge telenor');
    await vi.waitFor(() => expect(names(hits())).toEqual(['TELENOR NORGE AS', 'TELENOR ASA']));
  });

  it('asks brreg once when the largest fill the list and one has the very name', async () => {
    const enheter = Array.from({ length: 12 }, (_, i) => company(`TELENOR ${i} AS`, 100 - i));
    enheter[1] = company('TELENOR ASA', 99);
    routeBrreg({ [bySize('telenor')]: () => json({ _embedded: { enheter } }) });
    const { type, hits } = setup();
    await type('telenor');
    await vi.waitFor(() => expect(hits()).toHaveLength(10));
    expect(fetchedUrls()).toEqual([bySize('telenor')]);
  });

  it('keeps a small company with the very name under ten larger that begin with it', async () => {
    const larger = Array.from({ length: 20 }, (_, i) => company(`FOKUS ${i} AS`, 100 - i));
    routeBrreg({
      [bySize('fokus')]: () => json({ _embedded: { enheter: larger } }),
      [byMatch('fokus')]: () => json({ _embedded: { enheter: [company('FOKUS'), company('FOKUS AS')] } }),
    });
    const { type, hits } = setup();
    await type('fokus');
    await vi.waitFor(() => expect(hits()).toHaveLength(10));
    expect(names(hits()).slice(0, 2)).toEqual(['FOKUS 0 AS', 'FOKUS 1 AS']);
    expect(names(hits()).slice(-2)).toEqual(['FOKUS', 'FOKUS AS']);
  });

  it('keeps the names it found when only the second request fails', async () => {
    routeBrreg({
      [bySize('tine')]: () => json({ _embedded: { enheter: [company('TINE SA', 4914)] } }),
      [byMatch('tine')]: () => new Response('', { status: 500 }),
    });
    const { type, hits } = setup();
    await type('tine');
    await vi.waitFor(() => expect(names(hits())).toEqual(['TINE SA']));
  });

  it('a failed orgnr lookup is a search error with a retry, not «no hits»', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const { resultsEl, type, hits, announced } = setup();
    await type('923609016');
    await vi.waitFor(() => expect(resultsEl.querySelectorAll('.results__note')).toHaveLength(1));
    expect(resultsEl.textContent).toContain('Søket feilet.');
    expect(resultsEl.querySelector('.results__note button')?.textContent).toBe('Prøv igjen');
    expect(hits()).toHaveLength(0);
    expect(announced.at(-1)).toBe('Søket feilet.');
  });

  it('search() prefills the input and searches at once (selection lookup)', async () => {
    routeBrreg({
      [bySize('Kiwi+Norge')]: () => json({ _embedded: { enheter: [company('KIWI NORGE AS')] } }),
      [byMatch('Kiwi+Norge')]: () => json({}),
    });
    const { inputEl, controller, hits } = setup();
    controller.search('Kiwi Norge');
    expect(inputEl.value).toBe('Kiwi Norge');
    // No debounce: the request is already out.
    expect(fetchedUrls()).toEqual([bySize('Kiwi+Norge')]);
    await vi.waitFor(() => expect(hits()).toHaveLength(1));
  });

  it('search() of selected orgnr text looks it up directly', async () => {
    routeBrreg({ [`${API}/enheter/923609016`]: () => json(enhetEquinor) });
    const { controller, hits } = setup();
    controller.search('Org.nr. 923 609 016');
    await vi.waitFor(() => expect(hits()).toHaveLength(1));
    expect(fetchedUrls()).toEqual([`${API}/enheter/923609016`]);
  });

  it('search() below the minimum length prefills but asks brreg nothing', async () => {
    routeBrreg({});
    const { inputEl, controller } = setup();
    controller.search('K');
    expect(inputEl.value).toBe('K');
    await vi.advanceTimersByTimeAsync(300);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
