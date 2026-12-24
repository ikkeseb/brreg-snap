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
  // A name before «@», which browsers ignore.
  | { kind: 'user'; posed: string }
  // Letters from another alphabet in the domain itself.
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
const POSED = /^((?:[\p{L}\p{N}-]+\.)*?[\p{L}\p{N}-]+\.(?:no|com|net|org|se|dk|fi|eu))(?=[.-])/u;

function poseOf(url: URL, host: string, domain: string): Pose | undefined {
  const user = decodeURIComponent(url.username);
  if (/\p{L}\.\p{L}{2,}$/u.test(user)) return { kind: 'user', posed: user.replace(/^www\./, '') };

  const bare = host.replace(/^www\./, '');
  const posed = POSED.exec(displayDomain(bare))?.[1];
  // «firma.com.au»: the match is part of the real domain, not before it.
  if (posed && !displayDomain(domain).startsWith(posed)) return { kind: 'front', posed };

  if (/[^\p{Script=Latin}\p{N}.-]/u.test(displayDomain(domain))) return { kind: 'letters' };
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
  if (!domain) return { host, site: host, before: '' };
  const address: Address = {
    host,
    site: displayDomain(domain),
    before: displayDomain(host.slice(0, host.length - domain.length)),
  };
  let pose: Pose | undefined;
  try {
    pose = poseOf(url, host, domain);
  } catch {
    // A username that is no valid escape sequence.
  }
  if (pose) address.pose = pose;
  return address;
}
