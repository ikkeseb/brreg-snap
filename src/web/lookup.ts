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
  | { kind: 'orgnr'; orgnr: string }
  | { kind: 'name'; query: string }
  | { kind: 'none' };

// Longer than any message worth reading; the patterns below walk it.
const PASTE_MAX = 4000;
// Up to the next space, quotes and brackets included: unwrapped() below
// decides whether one of those closes the link or hides its real host.
const HTTP_URL = /https?:\/\/\S+/gi;
const CLOSES = /[<>"«»]/;
// Punctuation a sentence puts after a link, not part of it.
const TRAILING = /[.,;:!?)\]}'’”*_<>"«»]+$/;
// A bare address: labels, a TLD, maybe a port and a path. «@» may come
// before it (an e-mail address names its sender's domain) but never
// after it: «dnb.no@example.com» leads to example.com.
const LABEL = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?';
const BARE = new RegExp(
  `(?:^|[\\s(\\[«"'<@:])((?:${LABEL}\\.)+(\\p{L}[\\p{L}\\p{N}-]*\\p{L}))(?![^\\s/?#]*@)(?::\\d+)?((?:[/?#][^\\s<>"«»]*)?)`,
  'gu',
);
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

// «<https://dnb.no>» ends at the bracket. «https://dnb.no"@example.com»
// does not: a host is not over until a slash says so, and a browser goes
// where the «@» points.
function unwrapped(token: string): string {
  const end = token.slice(8).search(CLOSES);
  if (end < 0) return token.replace(TRAILING, '');
  const head = token.slice(0, end + 8);
  const inHost = !/[/?#\\]/.test(head.replace(/^https?:\/\//i, ''));
  const restOfHost = token.slice(end + 8).split(/[/?#\\]/, 1)[0] ?? '';
  return (inHost && restOfHost.includes('@') ? token : head).replace(TRAILING, '');
}

function linksIn(text: string): string[] {
  const urls: string[] = [];
  const rest = text.replace(HTTP_URL, (token) => {
    const url = asUrl(unwrapped(token));
    if (url) urls.push(url);
    return ' ';
  });

  const alone = !/\s/.test(text);
  if (!alone && COMPANY_FORM.test(text) && text.split(/\s+/).length <= 4) return urls;
  for (const m of rest.matchAll(BARE)) {
    const [, host = '', tld = '', path = ''] = m;
    if (!alone && !COMMON_TLD.test(tld) && !path.startsWith('/')) continue;
    // «kari@firma.no» is an address to write to. «dnb.no@example.com» is
    // a link with a name posed in front, and address.ts says so.
    const user = /(\S+)@$/.exec(rest.slice(0, m.index + 1))?.[1];
    const posed = user && COMMON_TLD.test(user.split('.').at(-1) ?? '') && user.includes('.') ? `${user}@` : '';
    const url = asUrl(`https://${posed}${host}${path.replace(TRAILING, '')}`);
    if (url) urls.push(url);
  }
  return urls;
}

export function readLookup(raw: string): Lookup {
  const text = raw.trim().slice(0, PASTE_MAX);
  if (!text) return { kind: 'none' };

  const typed = parseOrgnrQuery(text);
  if (typed?.kind === 'orgnr') return { kind: 'orgnr', orgnr: typed.orgnr };
  // Nine digits that are no org.nr: the search says so.
  if (typed) return { kind: 'name', query: text };

  // A link always wins over an org.nr beside it, however it is named:
  // whoever wrote the message chose both, and only one of them is where
  // you end up.
  const seen = new Map<string, string>();
  for (const url of linksIn(text)) {
    const site = readAddress(url)?.site ?? url;
    if (!seen.has(site)) seen.set(site, url);
  }
  const urls = [...seen.values()];
  if (urls.length > 1) return { kind: 'links', urls };
  if (urls[0]) return { kind: 'link', url: urls[0] };

  const orgnr = NAMED_ORGNR.test(text) || text.length > 40 ? extractOrgnrFromText(text) : undefined;
  if (orgnr) return { kind: 'orgnr', orgnr };
  return { kind: 'name', query: text };
}
