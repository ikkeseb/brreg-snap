// The name search behind the search fields: the largest companies whose
// name begins with what was typed, then the rest.
//
// brreg's own order is no help there. Every company with the word in its
// name scores the same and the ties are alphabetical, so «tine» gave ten
// sole traders and never TINE SA (docs/notes/brreg-api.md
// § name-search-order).

import { searchEnheterWithParams } from './brreg.js';
import type { SearchHit } from '../types/brreg.js';

export const RESULT_SIZE = 10;
// The phrase search also returns names that only resemble it (TINDE for
// «tine»), and those can be large. Twenty leaves room for both.
const BY_SIZE = 20;

// Words only, so «H&M», «H & M» and «H-M» are the same name.
function words(text: string): string {
  return (text.normalize('NFC').toLocaleLowerCase('nb').match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
}

// 0: the name begins with the query. 1: it has it further in. 2: it has
// all the words, in another order. 3: a near miss. Whole words, so TINDE
// is a near miss for «tin».
function placeOf(name: string, query: string): 0 | 1 | 2 | 3 {
  const padded = ` ${words(name)} `;
  if (padded.startsWith(` ${query} `)) return 0;
  if (padded.includes(` ${query} `)) return 1;
  return query.split(' ').every((word) => padded.includes(` ${word} `)) ? 2 : 3;
}

// The word a company form adds to a name. FOKUS AS is named «fokus».
const FORM = / (?:as|asa|sa|da|ans|ba|nuf)$/;

function isNamed(hit: SearchHit, query: string): boolean {
  const name = words(hit.navn);
  return name === query || name.replace(FORM, '') === query;
}

// Place first, then employees; equals keep the order they came in. Few
// small companies have a number registered, and none counts as zero.
export function rankByName(hits: readonly SearchHit[], query: string): SearchHit[] {
  const q = words(query);
  const byOrgnr = new Map<string, SearchHit>();
  for (const hit of hits) {
    if (!byOrgnr.has(hit.organisasjonsnummer)) byOrgnr.set(hit.organisasjonsnummer, hit);
  }
  return [...byOrgnr.values()]
    .map((hit) => ({ hit, place: placeOf(hit.navn, q), size: hit.antallAnsatte ?? 0 }))
    .sort((a, b) => a.place - b.place || b.size - a.size)
    .map(({ hit }) => hit);
}

// The ten to show. A company named exactly what was typed is never
// pushed out by larger ones that only begin with it: a sole trader called
// SOLBERG has no more to type. Those get the last rows, three at most.
const EXACT_ROWS = 3;
function firstTen(hits: readonly SearchHit[], query: string): SearchHit[] {
  const q = words(query);
  const ranked = rankByName(hits, query);
  const shown = ranked.slice(0, RESULT_SIZE);
  const room = EXACT_ROWS - shown.filter((hit) => isNamed(hit, q)).length;
  const missing = ranked.slice(RESULT_SIZE).filter((hit) => isNamed(hit, q)).slice(0, Math.max(0, room));
  return [...shown.slice(0, RESULT_SIZE - missing.length), ...missing];
}

// One request when the largest fill the list and one of them has the very
// name (jysk), else two: brreg's own order has the small companies, the
// typos and the words in any order. `stillWanted` is asked in between, so
// a query already typed past costs no second request. Throws when brreg
// can't be asked, like every search (docs/notes/brreg-api.md
// § error-contract), but a failed second request never hides the names
// the first one found.
export async function searchByName(
  query: string,
  stillWanted: () => boolean = () => true,
): Promise<SearchHit[]> {
  const largest = await searchEnheterWithParams(
    new URLSearchParams({
      navn: query,
      navnMetodeForSoek: 'FORTLOEPENDE',
      sort: 'antallAnsatte,DESC',
      size: String(BY_SIZE),
    }),
  );
  const q = words(query);
  const shown = firstTen(largest, query);
  const full = shown.length === RESULT_SIZE && shown.every((hit) => placeOf(hit.navn, q) === 0);
  if ((full && shown.some((hit) => isNamed(hit, q))) || !stillWanted()) return shown;
  // The near misses are brreg's closest, never the largest look-alikes:
  // those would push out the one the typo meant.
  const named = largest.filter((hit) => placeOf(hit.navn, q) < 2);
  let closest: SearchHit[];
  try {
    closest = await searchEnheterWithParams(
      new URLSearchParams({ navn: query, size: String(RESULT_SIZE) }),
    );
  } catch (err) {
    if (named.length === 0) throw err;
    closest = [];
  }
  return firstTen([...closest, ...named], query);
}
