// What the user pasted, typed or shared, read as one lookup. People
// paste what they have: a link, the whole text message it came in, an
// e-mail address, a footer with an org.nr in it, or a name.

import { isValidOrgnr } from '../lib/mod11.js';
import { extractOrgnrFromText } from '../lib/orgnr.js';
import { parseOrgnrQuery } from '../lib/ui/manual-search.js';

export type Lookup =
  | { kind: 'link'; url: string }
  | { kind: 'orgnr'; orgnr: string }
  | { kind: 'name'; query: string }
  | { kind: 'none' };

const HTTP_URL = /https?:\/\/[^\s<>"«»]+/i;
// Punctuation a sentence puts after a link, not part of it.
const TRAILING = /[.,;:!?)\]}'’”*_]+$/;
// A bare address: labels, a TLD, maybe a port and a path. «@» may come
// before it (an e-mail address names its sender's domain).
const LABEL = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?';
const BARE = new RegExp(
  `(?:^|[\\s(\\[«"'<@:])((?:${LABEL}\\.)+(\\p{L}[\\p{L}\\p{N}-]*\\p{L}))(?::\\d+)?((?:[/?#][^\\s<>"«»]*)?)`,
  'gu',
);
// Inside running text a missing space after a full stop looks like an
// address («Hei.Takk»), so there the TLD must be one links really use,
// or the address must go on with a path.
const COMMON_TLD =
  /^(?:no|com|net|org|se|dk|fi|eu|de|uk|io|co|me|app|info|biz|shop|store|online|site|top|xyz|club|link|live|vip|cc|ru|cn|icu|click|cfd|sbs)$/i;
// «Finn.no AS» is a company's name, not a visit to finn.no.
const COMPANY_FORM = /\s(?:AS|ASA|ENK|DA|ANS|SA|BA|NUF|KS|SE|AB|A\/S)\.?$/i;
const NAMED_ORGNR = /org(?:anisasjons)?\.?\s*(?:nr|nummer|no)/i;

function asUrl(text: string): string | undefined {
  try {
    const url = new URL(text);
    return url.hostname ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function bareAddress(text: string): string | undefined {
  const alone = !/\s/.test(text);
  if (!alone && COMPANY_FORM.test(text) && text.split(/\s+/).length <= 4) return undefined;
  for (const m of text.matchAll(BARE)) {
    const [, host = '', tld = '', path = ''] = m;
    if (!alone && !COMMON_TLD.test(tld) && !path.startsWith('/')) continue;
    const url = asUrl(`https://${host}${path.replace(TRAILING, '')}`);
    if (url) return url;
  }
  return undefined;
}

export function readLookup(raw: string): Lookup {
  const text = raw.trim();
  if (!text) return { kind: 'none' };

  const typed = parseOrgnrQuery(text);
  if (typed?.kind === 'orgnr') return { kind: 'orgnr', orgnr: typed.orgnr };
  // Nine digits that are no org.nr: the search says so.
  if (typed) return { kind: 'name', query: text };

  // A pasted footer says «Org.nr»: that is the company's own word. Any
  // other nine digits beside a link are a parcel or a case number.
  if (NAMED_ORGNR.test(text)) {
    const orgnr = extractOrgnrFromText(text);
    if (orgnr) return { kind: 'orgnr', orgnr };
  }

  const http = HTTP_URL.exec(text)?.[0].replace(TRAILING, '');
  const url = (http && asUrl(http)) || bareAddress(text);
  if (url) return { kind: 'link', url };

  const orgnr = extractOrgnrFromText(text);
  if (orgnr && isValidOrgnr(orgnr) && text.length > 40) return { kind: 'orgnr', orgnr };
  return { kind: 'name', query: text };
}
