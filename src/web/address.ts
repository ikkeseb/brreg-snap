// Where a link really goes. A browser shows the whole address; what
// decides who you visit is only its registrable domain, and the usual
// trick is to put a name you know in front of it:
//   https://brreg.no.example.com/   → example.com
//   https://brreg.no@example.com/   → example.com
// Everything here is read from the address alone. No list of good or bad
// sites, and no verdict on the site: it says where the link goes.

import { registrableDomain } from '../lib/hostname-score.js';
import { displayDomain } from '../lib/trust/kobling.js';

export type Pose =
  // A whole domain in front of the real one.
  | { kind: 'front'; posed: string }
  // Anything before «@», which decides nothing. No ordinary link has it.
  | { kind: 'user'; posed: string }
  // Characters that pass for others: one no ordinary address has,
  // anywhere in the host, or an accent on a posed ending («dnb.nó.»).
  | { kind: 'letters' };

export interface Address {
  host: string;
  // The registrable domain, as people type it, and what stands before
  // it («brreg.no.», «www.», or nothing).
  site: string;
  before: string;
  pose?: Pose;
}

// The endings a posed name uses. A closed list, so an ordinary
// subdomain («api.v2.firma.no») is never read as a name.
const POSED = /^((?:[\p{L}\p{N}-]+\.)*?[\p{L}\p{N}-]+\.(?:no|com|net|org|se|dk|fi|eu))(?![\p{L}\p{N}])/u;

const POSED_MAX = 60;

function beforeAt(url: URL): string {
  const raw = url.username || url.password;
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {
    // No valid escape sequence: shown as it stands.
  }
  return text.length > POSED_MAX ? `${text.slice(0, POSED_MAX)}…` : text;
}

// What an ordinary address is written with, accents aside: a–z, the
// Nordic, Sámi and German letters, and «_» in a subdomain. Open-ended the other
// way: a list of look-alikes could never be complete.
const ORDINARY = /^[a-z0-9._æøðþđŧŋß-]*$/;
const LOOKS: Record<string, string> = { ø: 'o', ð: 'd', đ: 'd', ŧ: 't', ŋ: 'n' };

const noAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');
// The letters as an eye in a hurry takes them.
const plain = (text: string): string => noAccents(text).replace(/[øðđŧŋ]/g, (c) => LOOKS[c] ?? c);

function posedIn(shown: string, site: string): string | undefined {
  const posed = POSED.exec(shown)?.[1];
  if (!posed) return undefined;
  // «posten.no-spor.com» reaches into the real domain (no-spor.com) and
  // still poses. «shop.firma.com.au» holds the whole name of its real
  // domain (firma.com.au), and is only a subdomain.
  return shown.slice(shown.length - site.length, posed.length).includes('.') ? undefined : posed;
}

function poseOf(url: URL, host: string, domain: string | undefined): Pose | undefined {
  const user = beforeAt(url);
  if (user) return { kind: 'user', posed: user };

  if (!domain) return undefined;
  const shown = displayDomain(host.replace(/^www\./, ''));
  const site = displayDomain(domain);
  const posed = posedIn(shown, site);
  if (posed) return { kind: 'front', posed };

  if (!ORDINARY.test(noAccents(shown)) || posedIn(plain(shown), plain(site))) return { kind: 'letters' };
  return undefined;
}

export function readAddress(link: string): Address | undefined {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return undefined;
  }
  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host) return undefined;
  const domain = registrableDomain(host);
  const address: Address = {
    host,
    site: domain ? displayDomain(domain) : host,
    before: domain ? displayDomain(host.slice(0, host.length - domain.length)) : '',
  };
  const pose = poseOf(url, host, domain);
  if (pose) address.pose = pose;
  return address;
}
