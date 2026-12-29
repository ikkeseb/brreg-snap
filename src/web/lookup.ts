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
// An org.nr by itself, however it is spaced and labelled, is short.
const ORGNR_MAX = 60;
// Unseen characters inside a name. The bare pattern below would start
// after them and lose the half in front.
// Only from the first of a run: a long one is walked once.
const UNSEEN = /(?<=[\p{L}\p{N}\p{M}._%-])(?<!\p{Default_Ignorable_Code_Point})\p{Default_Ignorable_Code_Point}+(?=[\p{L}\p{N}])/gu;
const CLOSES = /[<>"«»]/;
// Punctuation a sentence puts after a link, not part of it.
const TRAILING = /[.,;:!?)\]}'’”*_<>"«»]+$/;
// A bare address: labels, a TLD, maybe a port and a path. It starts where
// no host character stands before it; an «@» further on makes it a name
// in front of the real host (addBare). The label lengths are DNS's, and
// keep the pattern from walking a long word twice.
const LABEL = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}\\p{M}-]{0,61}[\\p{L}\\p{N}\\p{M}])?';
const BARE = new RegExp(
  `(?<![\\p{L}\\p{N}\\p{M}._%-])((?:${LABEL}\\.){1,40}(\\p{L}[\\p{L}\\p{N}\\p{M}-]{0,61}[\\p{L}\\p{M}]))(?::\\d+)?((?:[/?#\\\\][^\\s<>"«»]*)?)`,
  'gu',
);
// What ends a bare host in running text. Anything not named here is read
// on, as a browser would: a closed list of the characters that hide the
// rest of a host could never be complete.
const PAUSE = `[,;:!?()\\[\\]{}'"’”“„*<>«»|…/#\\\\]`;
const HOST_ENDS = new RegExp(`^(?:$|${PAUSE}|\\.+(?:$|${PAUSE})|\\p{Extended_Pictographic})`, 'u');
// … and no pause ends it when a domain hangs loose after it, one that
// starts with a full stop («dnb.no!.example.com») or an escape: no word
// of its own, so it is still the same host.
const DOT = '[.\\u3002\\uFF0E\\uFF61]';
const LOOSE = new RegExp(`%|(?<![\\p{L}\\p{N}\\p{M}])${DOT}+${LABEL}${DOT}`, 'gu');
const BARE_START = new RegExp(BARE.source, 'u');
// Emoji are allowed in a name but not in its ending: «dnb.no👍» is
// applause, «dnb.no👍.ws» is a domain.
const PLAIN_SITE = new RegExp(`^[\\p{L}\\p{N}\\p{M}\\p{Extended_Pictographic}.-]+\\.${LABEL}$`, 'u');
// More of a word than any link needs, so that reading it stays quick.
const LINK_MAX = 4000;
// Inside running text a missing space after a full stop looks like an
// address («Hei.Takk»), so there the TLD must be one links really use,
// or the address must go on with a path.
const COMMON_TLD =
  /^(?:no|as|com|net|org|se|dk|fi|eu|de|uk|us|nu|io|ai|co|me|tv|ly|tk|pw|app|dev|page|info|biz|shop|store|online|site|website|space|tech|cloud|digital|support|help|email|bank|world|today|life|pro|one|top|xyz|club|link|live|vip|cc|ru|cn|icu|click|cfd|sbs|buzz|fun)$/i;
const NAMED_ORGNR = /org(?:anisasjons)?\.?\s*(?:nr|nummer|no)/i;
// «Finn.no AS» is a company's name, not a visit to finn.no. The forms
// that are words too count in capitals only («er det finn.no da»).
const COMPANY_FORM = /\s(?:[Aa][Ss][Aa]?|[Aa]\/[Ss]|ENK|enk|ANS|ans|NUF|nuf|DA|SA|BA|KS|SE|AB)\.?$/;

function asUrl(text: string): string | undefined {
  try {
    const url = new URL(text);
    // Longer than DNS allows leads nowhere.
    return url.hostname && url.hostname.length <= 253 ? url.href : undefined;
  } catch {
    return undefined;
  }
}

// Most of them a browser drops from a host, some it keeps: it is asked.
function dropUnseen(run: string): string {
  return asUrl(`https://a${run}b.no`) === 'https://ab.no/' ? '' : run;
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
function withPosed(url: string, before: string, path: string): string {
  const user = /([^\s/\\?#@:"'<>«»]+)@$/.exec(before.slice(-200))?.[1];
  if (!user || !/\.(?:no|com|net|org)$/i.test(user) || !path) return url;
  const posed = asUrl(url.replace('//', `//${encodeURIComponent(user)}@`));
  return posed && new URL(posed).host === new URL(url).host ? posed : url;
}

// Every link in the text, in order. Nothing is skipped: what is left of a
// word after its link is read again, or a second link could hide there.
function linksIn(text: string): { urls: string[]; broken: boolean; padded: boolean } {
  const urls: string[] = [];
  let broken = false;
  let padded = false;
  const alone = !/\s/.test(text);
  const named = text.replace(COMPANY_FORM, '');
  const isName = named !== text && !/[/?#\\]/.test(named) && text.split(/\s+/).length <= 4;

  // The net under all of it: the word as a browser reads it. When that
  // leads to another site than the reading above, both are put to the
  // user, whatever character it was that parted them.
  const addWhole = (word: string): void => {
    const from = word.search(BARE_START);
    if (from < 0) return;
    const rest = `https://${word.slice(from, from + LINK_MAX)}`;
    const url = asUrl(rest.slice(0, linkLength(rest)).replace(TRAILING, ''));
    const site = url && readAddress(url)?.site;
    if (url && site && PLAIN_SITE.test(site)) urls.push(url);
  };

  const addBare = (piece: string): void => {
    if (isName) return;
    for (const word of piece.split(/\s+/)) {
      // No address is that long between two slashes: something in it is
      // there to be cut off, so the whole text goes unanswered.
      if (word.split(/[/?#\\]/).some((part) => part.length > LINK_MAX)) {
        padded = true;
        continue;
      }
      const before = urls.length;
      BARE.lastIndex = 0;
      // Where the host part running past the match ends, and the last «@»
      // in it. Kept between matches: a word is walked once, however long.
      const hosts = new Set<string>();
      let stop = -1;
      let lastAt = -1;
      let loose = -1;
      let skipped = false;
      for (let m = BARE.exec(word); m; m = BARE.exec(word)) {
        const [, host = '', tld = '', path = ''] = m;
        const end = BARE.lastIndex;
        const hostEnd = m.index + host.length;
        if (stop < hostEnd) {
          const slash = word.slice(hostEnd).search(/[/?#\\]/);
          stop = slash < 0 ? word.length : hostEnd + slash;
          lastAt = word.lastIndexOf('@', stop);
        }
        if (lastAt >= hostEnd) {
          skipped = true;
          BARE.lastIndex = lastAt;
          continue;
        }
        // «dnb.no。example.com», «dnb.no%2eexample.com»: the pattern stops,
        // the host does not.
        if (loose < hostEnd) {
          LOOSE.lastIndex = hostEnd;
          loose = LOOSE.exec(word)?.index ?? Infinity;
        }
        if (!path && (loose < stop || !HOST_ENDS.test(word.slice(end)))) {
          const rest = `https://${word.slice(m.index, m.index + LINK_MAX)}`;
          const used = linkLength(rest);
          const whole = asUrl(rest.slice(0, used).replace(TRAILING, ''));
          if (whole) {
            urls.push(whole);
            BARE.lastIndex = Math.max(end, m.index + used - 'https://'.length);
            continue;
          }
          broken = true;
          // The word is no link as a whole, but its start may be one, and
          // so may what comes after it.
          const start = HOST_ENDS.test(word.slice(end)) ? asUrl(`https://${host}`) : undefined;
          if (start && !hosts.has(host)) {
            urls.push(start);
            hosts.add(host);
          }
          continue;
        }
        if (!alone && !COMMON_TLD.test(tld) && !/^[/\\]/.test(path) && !/^www\./i.test(host)) continue;
        // The same address again says nothing new, unless it is posed as.
        const posedAs = word[m.index - 1] === '@';
        if (hosts.has(host) && !posedAs) continue;
        hosts.add(host);
        const url = asUrl(`https://${host}${path.replace(TRAILING, '')}`);
        if (url) urls.push(withPosed(url, word.slice(0, m.index), path));
      }
      if (urls.length > before || skipped) addWhole(word);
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
  return { urls, broken, padded };
}

// How many lines a host is followed over.
const LINES_MAX = 20;
const STARTS_WORD = /^[\p{L}\p{N}]/u;

// A host that is not over when a tab or a line break comes. In running
// text the break ends it; a browser drops the break and reads on. This is
// the browser's link, when the lines after bring a dot or an «@» of their
// own («Hilsen» does not) and it leads to another site. Without https://
// only a line that starts no word can be more of the host.
function acrossBreak(text: string, site: string): string | undefined {
  const lines = text.split(/[\t\r\n]+/).map((line) => line.split(/\s+/));
  for (let i = 0; i + 1 < lines.length; i += 1) {
    const word = lines[i]!.at(-1)!;
    const scheme = /^https?:[/\\]*/i.exec(word.slice(Math.max(0, word.toLowerCase().lastIndexOf('http'))));
    const host = scheme ? word.slice(word.toLowerCase().lastIndexOf('http') + scheme[0].length) : word;
    if (!/[\p{L}\p{N}]/u.test(host) || /[/?#\\]/.test(host)) continue;
    if (!scheme && STARTS_WORD.test(lines[i + 1]![0]!)) continue;
    let rest = '';
    let leads = false;
    for (let j = i + 1; j < Math.min(lines.length, i + 1 + LINES_MAX); j += 1) {
      const next = lines[j]![0]!;
      if (leads && STARTS_WORD.test(next)) break;
      rest = (rest + next).slice(0, LINK_MAX);
      leads = asUrl(`https://x${rest.replace(TRAILING, '')}`)?.split('/')[2]?.includes('.') ?? false;
      if (lines[j]!.length > 1) break;
    }
    const url = leads ? asUrl(`https://${host}${rest.replace(TRAILING, '')}`) : undefined;
    if (url && (readAddress(url)?.site ?? new URL(url).host) !== site) return url;
  }
  return undefined;
}

export function readLookup(raw: string): Lookup {
  // U+FEFF is white space to \s, but nothing at all to a browser.
  const text = raw.replaceAll('\uFEFF', '').replace(UNSEEN, dropUnseen).trim();
  if (!text) return { kind: 'none' };

  const typed = text.length <= ORGNR_MAX ? parseOrgnrQuery(text) : undefined;
  if (typed?.kind === 'orgnr') return { kind: 'orgnr', orgnr: typed.orgnr };
  // Nine digits that are no org.nr: the search says so.
  if (typed) return { kind: 'name', query: text };

  // A link always wins over an org.nr beside it, however it is named:
  // whoever wrote the message chose both, and only one of them is where
  // you end up.
  const seen = new Map<string, string>();
  const hosts = new Set<string>();
  const { urls: found, broken, padded } = linksIn(text);
  if (padded) return { kind: 'broken' };
  for (const url of found) {
    const { host } = new URL(url);
    if (hosts.has(host)) continue;
    hosts.add(host);
    const site = readAddress(url)?.site ?? host;
    if (!seen.has(site)) seen.set(site, url);
  }
  const urls = [...seen.values()];
  if (urls.length > 1) return { kind: 'links', urls };
  if (urls[0]) {
    const other = acrossBreak(text, [...seen.keys()][0]!);
    return other ? { kind: 'links', urls: [urls[0], other] } : { kind: 'link', url: urls[0] };
  }

  // Never the org.nr beside a link that could not be read.
  if (broken) return { kind: 'broken' };

  const orgnr = NAMED_ORGNR.test(text) || text.length > 40 ? extractOrgnrFromText(text) : undefined;
  if (orgnr) return { kind: 'orgnr', orgnr };
  return { kind: 'name', query: text };
}
