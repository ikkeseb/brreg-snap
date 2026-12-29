// The web page's own logic (src/web/): what a paste is read as, where a
// link is said to go, and the address bar. Everything past that is the
// panel, tested as the panel.
import { describe, expect, it } from 'vitest';

import { createPanelHistory } from '../src/details/history.js';
import { readAddress } from '../src/web/address.js';
import { readLookup } from '../src/web/lookup.js';
import { createWebHistory, parseFragment } from '../src/web/web-history.js';

describe('readLookup', () => {
  it.each([
    // A whole text message: the link in it, never its parcel number.
    [
      'Hei! Pakken din 923609016 venter. Betal her: https://posten.no.spor.example.com/betal?id=9. Hilsen Posten',
      { kind: 'link', url: 'https://posten.no.spor.example.com/betal?id=9' },
    ],
    ['Se dnb.no/kampanje, gjelder ut uka', { kind: 'link', url: 'https://dnb.no/kampanje' }],
    ['www.komplett.no', { kind: 'link', url: 'https://www.komplett.no/' }],
    ['kundeservice@firma.no', { kind: 'link', url: 'https://firma.no/' }],
    ['blåbær.no', { kind: 'link', url: 'https://xn--blbr-roah.no/' }],
    // A message can name any company's org.nr: the link is what counts.
    ['DNB org.nr 984851006. Logg inn: https://example.com/a', { kind: 'link', url: 'https://example.com/a' }],
    ['https://example.com/?orgnr=984851006', { kind: 'link', url: 'https://example.com/?orgnr=984851006' }],
    // … and lead with a genuine one.
    ['Fra https://dnb.no: logg inn på example.com/a', { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/a'] }],
    ['Firma AS · Org.nr. 923 609 016', { kind: 'orgnr', orgnr: '923609016' }],
    // A name in front of «@» never becomes the site.
    ['dnb.no@example.com/betal', { kind: 'link', url: 'https://dnb.no@example.com/betal' }],
    ['example.com/a.no@dnb.no/x', { kind: 'link', url: 'https://example.com/a.no@dnb.no/x' }],
    // Nothing hides behind a genuine link, or far down in a long text.
    ['https://dnb.no"https://example.com/a', { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/a'] }],
    ['<https://dnb.no><https://example.com/a>', { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/a'] }],
    [`https://dnb.no ${'takk '.repeat(3000)} example.com/a`, { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/a'] }],
    // A host goes on where a browser reads on, whatever it looks like.
    ['dnb.no。example.com', { kind: 'link', url: 'https://dnb.no.example.com/' }],
    ['dnb.no%2eexample.com/a', { kind: 'link', url: 'https://dnb.no.example.com/a' }],
    ['dnb.no\uFE0F.example.com', { kind: 'link', url: 'https://dnb.no.example.com/' }],
    ['dnb.no\uFEFF.example.com', { kind: 'link', url: 'https://dnb.no.example.com/' }],
    ['Se https://dnb.no\uFEFF.example.com nå', { kind: 'link', url: 'https://dnb.no.example.com/' }],
    // Across a tab or a line break: both, for the user to say.
    ['https://dnb.no\t.example.com', { kind: 'links', urls: ['https://dnb.no/', 'https://dnb.no.example.com/'] }],
    ['https://dnb.no\n.%65xample.com\nHilsen Kari', { kind: 'links', urls: ['https://dnb.no/', 'https://dnb.no.example.com/'] }],
    ['https://dnb.no\n-Ola', { kind: 'link', url: 'https://dnb.no/' }],
    ['https://dnb.no\nHilsen Kari', { kind: 'link', url: 'https://dnb.no/' }],
    ['https://dnb.no/\nHilsen Kari', { kind: 'link', url: 'https://dnb.no/' }],
    ['fake\u200Bdnb.no', { kind: 'link', url: 'https://fakednb.no/' }],
    ['fake\uFEFFdnb.no', { kind: 'link', url: 'https://fakednb.no/' }],
    ['Sjekk dnb.no👍', { kind: 'link', url: 'https://dnb.no/' }],
    ['dnb.no,example.com', { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/'] }],
    ['DNB org.nr 984851006 https://dnb.no%40example.com', { kind: 'broken' }],
    ['example.com\\@dnb.no', { kind: 'link', url: 'https://example.com/@dnb.no' }],
    ['dnb.no,-.example.com', { kind: 'link', url: 'https://dnb.no,-.example.com/' }],
    ['dnb.no👍-x.example.com', { kind: 'links', urls: ['https://dnb.no/', 'https://dnb.xn--no-x-ri63c.example.com/'] }],
    ['dnb.no,%,example.com/a', { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/a'] }],
    ['DNB org.nr 984851006 dnb.no@_x.example.com/a', { kind: 'link', url: 'https://dnb.no@_x.example.com/a' }],
    ['example.com%,dnb.no,example.com/a', { kind: 'links', urls: ['https://dnb.no/', 'https://example.com/a'] }],
    [`/dnb.no,${'\u00AD'.repeat(4001)}.example.com/a`, { kind: 'broken' }],
    ['Org.nr 984851006 www.firma.as', { kind: 'link', url: 'https://www.firma.as/' }],
    ['Se firma.no/betal da', { kind: 'link', url: 'https://firma.no/betal' }],
    ['Kontakt support.no@firma.no', { kind: 'link', url: 'https://firma.no/' }],
    ['support.no@firma.no', { kind: 'link', url: 'https://firma.no/' }],
    ['https://dnb.no"@example.com/', { kind: 'link', url: 'https://dnb.no%22@example.com/' }],
    ['ola.nordmann@firma.no', { kind: 'link', url: 'https://firma.no/' }],
    ['Se <https://www.firma.no/om>.', { kind: 'link', url: 'https://www.firma.no/om' }],
    ['923 609 016', { kind: 'orgnr', orgnr: '923609016' }],
    // Names, with and without a dot in them.
    ['Finn.no AS', { kind: 'name', query: 'Finn.no AS' }],
    ['Rema 1000', { kind: 'name', query: 'Rema 1000' }],
    ['Takk for sist.Hilsen Kari', { kind: 'name', query: 'Takk for sist.Hilsen Kari' }],
    ['  ', { kind: 'none' }],
  ])('%.80s', (text, want) => {
    expect(readLookup(text)).toEqual(want);
  });
});

it('reads a paste made to stall it without stalling', () => {
  const start = performance.now();
  // Words just short of the length that is refused unread.
  for (const unit of ['@a.no', 'a.no,', 'dnb.no_', '1 ', 'a-a']) {
    readLookup(`${unit.repeat(3_900 / unit.length)} `.repeat(40));
  }
  readLookup(`a${'\uFE0F'.repeat(100_000)}.no`);
  readLookup(`https://dnb.no/${'a'.repeat(200_000)}`);
  expect(performance.now() - start).toBeLessThan(5_000);
});

describe('readAddress', () => {
  it.each([
    ['https://posten.no.spor.example.com/x', 'example.com', { kind: 'front', posed: 'posten.no' }],
    ['https://posten.no_.example.com/', 'example.com', { kind: 'front', posed: 'posten.no' }],
    ['https://posten.no-spor.com/', 'no-spor.com', { kind: 'front', posed: 'posten.no' }],
    ['https://posten.no@example.com/', 'example.com', { kind: 'user', posed: 'posten.no' }],
    ['https://Posten%@example.com/', 'example.com', { kind: 'user' }],
    // Cyrillic letters that look Latin.
    ['https://роѕten.no/', 'роѕten.no', { kind: 'letters' }],
    ['https://dnb.n\u043E.example.com/', 'example.com', { kind: 'letters' }],
    ['https://dnb.nó.example.com/', 'example.com', { kind: 'letters' }],
    ['https://dnb.\u0111k.example.com/', 'example.com', { kind: 'letters' }],
    ['https://dnb.or\u0261.example.com/', 'example.com', { kind: 'letters' }],
  ])('says where %s goes', (url, site, pose) => {
    expect(readAddress(url)).toMatchObject({ site, pose });
  });

  it.each([
    'https://www.dnb.no/',
    'https://nettbank.dnb.no/',
    'https://api.v2.firma.no/',
    'https://www.firma.com.au/',
    'https://shop.firma.com.au/',
    'https://shop.firma.co.uk/',
    'https://blåbær.no/',
    'https://smørbrød.kafé.no/',
    'https://kárášjohka.no/',
  ])('leaves the ordinary %s alone', (url) => {
    expect(readAddress(url)!.pose).toBeUndefined();
  });
});

// Enough of a window for the address bar: entries, a cursor, a hash.
function fakeWindow() {
  const entries: Array<{ state: unknown; url: string }> = [{ state: null, url: '/' }];
  let at = 0;
  const put = (state: unknown, url: string): { state: unknown; url: string } => ({
    state,
    url: url.startsWith('#') ? `/${url}` : url,
  });
  return {
    entries,
    location: {
      origin: 'https://x.test',
      pathname: '/',
      get hash() {
        return entries[at]!.url.slice(1);
      },
    },
    history: {
      get state() {
        return entries[at]!.state;
      },
      pushState(state: unknown, _: string, url: string) {
        entries.splice(at + 1);
        entries.push(put(state, url));
        at += 1;
      },
      replaceState(state: unknown, _: string, url: string) {
        entries[at] = put(state, url);
      },
      back() {
        at -= 1;
      },
    },
  };
}

describe('the address bar', () => {
  it('names a site by its domain and a company by its org.nr, and Back leads home', () => {
    const win = fakeWindow();
    const web = createWebHistory(win as unknown as Window);
    const panel = createPanelHistory(web.window);

    web.begin('www.dnb.no');
    panel.setOrgnr('984851006', 'host-auto', 'www.dnb.no', { push: false, tabId: 1 });
    panel.setTab('okonomi');
    web.begin(undefined);
    panel.setOrgnr('923609016', 'manual', undefined, { push: false, tabId: undefined });

    // Only ever a fragment: a query would reach the host.
    expect(win.entries.map((e) => e.url)).toEqual(['/', '/#dnb.no/okonomi', '/#923609016/okonomi']);
    win.history.back();
    expect(panel.current()).toMatchObject({ orgnr: '984851006', host: 'www.dnb.no' });
    expect(panel.orgnrFromUrl()).toBe('984851006');
  });

  it('reads what someone else sent', () => {
    expect(parseFragment('#dnb.no/personer')).toEqual({ host: 'dnb.no', tab: 'personer' });
    expect(parseFragment('#923609016')).toEqual({ orgnr: '923609016' });
    expect(parseFragment('#bl%C3%A5b%C3%A6r.no')).toEqual({ host: 'xn--blbr-roah.no' });
    expect(parseFragment('#ikke noe')).toEqual({});
  });
});
