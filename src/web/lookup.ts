// What the user pasted, typed or shared, read as one lookup. People
// paste what they have: a link, the whole text message it came in, an
// e-mail address, a footer with an org.nr in it, or a name.

import { extractOrgnrFromText } from '../lib/orgnr.js';
import { parseOrgnrQuery } from '../lib/ui/manual-search.js';
import { readAddress } from './address.js';

export type Lookup =
  | { kind: 'link'; url: string }
  // Links to more than one site: a message can lead with a genuine one.
  | { kind: 'links'; urls: string[] }
  // Something that claims to be a link, and is none.
  | { kind: 'broken' }
  | { kind: 'orgnr'; orgnr: string }
  | { kind: 'name'; query: string }
  | { kind: 'none' };

// Slashes as a browser takes them: any number, either way.
const HTTP = /https?:[/\\]*/gi;
// The longest word looked through for a bare address: a host has at most
// 253 characters, and the pattern walks a word more than once.
const WORD_MAX = 2000;
// An org.nr by itself, however it is spaced and labelled, is short.
const ORGNR_MAX = 60;
const CLOSES = /[<>"«»]/;
// Punctuation a sentence puts after a link, not part of it.
const TRAILING = /[.,;:!?)\]}'’”*_<>"«»]+$/;
// A bare address: labels, a TLD, maybe a port and a path. «@» may come
// before it (an e-mail address names its sender's domain) but never
// after it: «dnb.no@example.com» leads to example.com.
const LABEL = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?';
const BARE = new RegExp(
  `(?:^|\\/\\/|[\\s(\\[«"'<@:])((?:${LABEL}\\.)+(\\p{L}[\\p{L}\\p{N}-]*\\p{L}))(?![^\\s/?#]*@)(?::\\d+)?((?:[/?#][^\\s<>"«»]*)?)`,
  'gu',
);
// What a browser counts as part of a host though it looks like its end:
// escapes, other scripts' full stops, characters nobody sees.
const READS_ON = /^[%\u3002\uFF0E\uFF61\u00AD\u200B-\u200F\u2060\uFEFF]/;
// Inside running text a missing space after a full stop looks like an
// address («Hei.Takk»), so there the TLD must be one links really use,
// or the address must go on with a path.
const COMMON_TLD =
  /^(?:no|com|net|org|se|dk|fi|eu|de|uk|io|co|me|app|info|biz|shop|store|online|site|top|xyz|club|link|live|vip|cc|ru|cn|icu|click|cfd|sbs)$/i;
const NAMED_ORGNR = /org(?:anisasjons)?\.?\s*(?:nr|nummer|no)/i;
// «Finn.no AS» is a company's name, not a visit to finn.no.
const COMPANY_FORM = /\s(?:AS|ASA|ENK|DA|ANS|SA|BA|NUF|KS|SE|AB|A\/S)\.?$/i;

function asUrl(text: string): string | undefined {
  try {
    const url = new URL(text);
    return url.hostname ? url.href : undefined;
  } catch {
    return undefined;
  }
}

// How much of a word that starts with http(s): is the link.
// «<https://dnb.no>» ends at the bracket. «https://dnb.no"@example.com»
// does not: a host is not over until a slash says so, and a browser goes
// where the «@» points.
function linkLength(word: string): number {
  const start = /^https?:[/\\]*/i.exec(word)?.[0].length ?? 0;
  const close = word.slice(start).search(CLOSES);
  if (close < 0) return word.length;
  const inHost = !/[/?#\\]/.test(word.slice(start, start + close));
  const restOfHost = word.slice(start + close).split(/[/?#\\]/, 1)[0] ?? '';
  return inHost && restOfHost.includes('@') ? word.length : start + close;
}

// «kari@firma.no» is an address to write to. «dnb.no@example.com/betal»
// is a link with a name posed in front, and address.ts says so. Only
// characters that cannot end the host part come along, and the link must
// still lead where the domain after the «@» does.
function withPosed(url: string, before: string, path: string, alone: boolean): string {
  const user = /([^\s/\\?#@:"'<>«»]+)@$/.exec(before)?.[1];
  if (!user || !/\.(?:no|com|net|org)$/i.test(user) || (alone && path.length < 2)) return url;
  const posed = asUrl(url.replace('//', `//${encodeURIComponent(user)}@`));
  return posed && new URL(posed).host === new URL(url).host ? posed : url;
}

// Every link in the text, in order. Nothing is skipped: what is left of a
// word after its link is read again, or a second link could hide there.
function linksIn(text: string): { urls: string[]; broken: boolean } {
  const urls: string[] = [];
  let broken = false;
  const alone = !/\s/.test(text);
  const isName = !alone && COMPANY_FORM.test(text) && text.split(/\s+/).length <= 4;

  const addBare = (piece: string): void => {
    if (isName) return;
    for (const word of piece.split(/\s+/)) {
      if (word.length > WORD_MAX) continue;
      for (const m of word.matchAll(BARE)) {
        const [, host = '', tld = '', path = ''] = m;
        if (!alone && !COMMON_TLD.test(tld) && !path.startsWith('/')) continue;
        const from = m.index + m[0].length;
        // «dnb.no。example.com», «dnb.no%2eexample.com»: the pattern stops,
        // a browser reads on. So does this, and gives up where it would.
        if (!path && READS_ON.test(word.slice(from))) {
          const rest = `https://${host}${word.slice(from)}`;
          const whole = asUrl(rest.slice(0, linkLength(rest)).replace(TRAILING, ''));
          if (whole) urls.push(whole);
          else broken = true;
          break;
        }
        const url = asUrl(`https://${host}${path.replace(TRAILING, '')}`);
        if (url) urls.push(withPosed(url, word.slice(0, m.index + 1), path, alone));
      }
    }
  };

  let at = 0;
  HTTP.lastIndex = 0;
  for (let m = HTTP.exec(text); m; m = HTTP.exec(text)) {
    addBare(text.slice(at, m.index));
    const end = text.slice(m.index).search(/\s/);
    const word = end < 0 ? text.slice(m.index) : text.slice(m.index, m.index + end);
    const used = linkLength(word);
    const url = asUrl(word.slice(0, used).replace(TRAILING, ''));
    if (url) urls.push(url);
    else if (used > m[0].length) broken = true;
    at = m.index + used;
    HTTP.lastIndex = at;
  }
  addBare(text.slice(at));
  return { urls, broken };
}

export function readLookup(raw: string): Lookup {
  const text = raw.trim();
  if (!text) return { kind: 'none' };

  const typed = text.length <= ORGNR_MAX ? parseOrgnrQuery(text) : undefined;
  if (typed?.kind === 'orgnr') return { kind: 'orgnr', orgnr: typed.orgnr };
  // Nine digits that are no org.nr: the search says so.
  if (typed) return { kind: 'name', query: text };

  // A link always wins over an org.nr beside it, however it is named:
  // whoever wrote the message chose both, and only one of them is where
  // you end up.
  const seen = new Map<string, string>();
  const { urls: found, broken } = linksIn(text);
  for (const url of found) {
    const site = readAddress(url)?.site ?? url;
    if (!seen.has(site)) seen.set(site, url);
  }
  const urls = [...seen.values()];
  if (urls.length > 1) return { kind: 'links', urls };
  if (urls[0]) return { kind: 'link', url: urls[0] };

  // Never the org.nr beside a link that could not be read.
  if (broken) return { kind: 'broken' };

  const orgnr = NAMED_ORGNR.test(text) || text.length > 40 ? extractOrgnrFromText(text) : undefined;
  if (orgnr) return { kind: 'orgnr', orgnr };
  return { kind: 'name', query: text };
}
