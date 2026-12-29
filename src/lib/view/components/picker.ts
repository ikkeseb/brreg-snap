// The picker: a head that says what the rows are, up to four candidate
// rows with a digit shortcut each, «Ingen av disse» (0), and an
// empty «Eller søk selv» field. Digit keys are scoped to the picker:
// one document listener per document, replaced by the next picker
// rendered there, that bails while this picker's list is not in the
// document — detached, not gone: the panel's search view keeps the
// picker aside as live DOM and puts it back on Escape, and the keys
// must work again then. Persisting the choice (setPickerChoice) is the
// controller's job, through the handlers.

import { formatCount } from '../../format.js';
import type { Candidate } from '../../hostname-search.js';
import { MAX_PICKER_CANDIDATES } from '../../hostname-search.js';
import type { ManualSearchController } from '../../ui/manual-search.js';
import { COPY } from '../copy.js';
import { appendName, button, el } from './dom.js';
import { focusElement } from './live.js';
import { buildSearchField, buildStatusMark, statusMarkFor, buildListSection, searchPainter } from './search.js';
import { attachManualSearch } from '../../ui/manual-search.js';

// The digit-key listener of the picker last rendered in each document.
const pickerKeys = new WeakMap<Document, (ev: KeyboardEvent) => void>();

export interface PickerData {
  // The site's display name («nrk.no»).
  site: string;
  candidates: readonly Candidate[];
}

export interface PickerHandlers {
  onPick: (orgnr: string) => void;
  onNone: () => void;
  // The «Eller søk selv» field.
  onSearchSelect: (orgnr: string) => void;
  announce: (text: string) => void;
}

export interface Picker {
  heading: HTMLHeadingElement;
  firstRow: HTMLButtonElement;
  input: HTMLInputElement;
  search: ManualSearchController;
  update(candidates: readonly Candidate[]): void;
}

function buildRow(
  cand: Candidate,
  key: string,
  site: string,
  onPick: () => void,
): HTMLLIElement {
  const li = el('li');
  const btn = button('pick');
  btn.setAttribute('aria-keyshortcuts', key);
  btn.appendChild(el('span', 'kbd', key));
  const text = el('span');
  const name = el('span', 'pick__name');
  appendName(name, cand.navn);
  text.appendChild(name);
  const naering = cand.naeringskode1?.beskrivelse;
  if (naering) text.appendChild(el('span', 'pick__sub', naering));
  btn.appendChild(text);
  // One arrangement for every row: the evidence chip on the name's
  // line, the status mark or the head count under it.
  const right = el('span', 'pick__right');
  // Only the site itself is strong evidence; a page or subdomain on it
  // (an artist page on nrk.no) reads as weak as a name match.
  const strong = cand.evidence === 'hjemmeside';
  const tag = el(
    'span',
    strong ? 'evidence evidence--strong' : 'evidence evidence--weak',
    strong
      ? COPY.evidenceStrong
      : cand.evidence === 'side'
        ? COPY.evidencePage
        : COPY.evidenceWeak,
  );
  tag.title = strong
    ? COPY.evidenceStrongTitle(site)
    : cand.evidence === 'side'
      ? COPY.evidencePageTitle(site)
      : COPY.evidenceWeakTitle(site);
  right.appendChild(tag);
  const status = statusMarkFor(cand);
  if (status) {
    right.appendChild(buildStatusMark(status));
  } else if (typeof cand.antallAnsatte === 'number' && cand.antallAnsatte > 0) {
    right.append(COPY.pickAnsatte(formatCount(cand.antallAnsatte)!.replace(/ /g, '\u00a0')));
  }
  btn.appendChild(right);
  btn.addEventListener('click', onPick);
  li.appendChild(btn);
  return li;
}

// What the picker has, said in its head: holders are the rows with the
// site itself as registered hjemmeside.
export function pickerHead(
  site: string,
  candidates: readonly Candidate[],
): { head: string; sub: string } {
  const holders = candidates.filter((c) => c.evidence === 'hjemmeside').length;
  if (holders === 0) return { head: COPY.pickHeadNone(site), sub: COPY.pickSubNone(site) };
  if (candidates.length === 1) return { head: COPY.pickHeadOne(site), sub: COPY.pickSubOne(site) };
  if (holders > 1) return { head: COPY.pickHead(site), sub: COPY.pickSubSeveral(site) };
  return { head: COPY.pickHead(site), sub: COPY.pickSubStrong };
}

export function renderPicker(
  container: HTMLElement,
  data: PickerData,
  handlers: PickerHandlers,
): Picker {
  container.replaceChildren();
  let candidates: Candidate[] = [];

  const head = el('div', 'pick-head');
  const heading = el('h1');
  const sub = el('p');
  head.append(heading, sub);
  container.appendChild(head);

  const list = el('ol', 'picker');
  const noneLi = el('li');
  const none = button('pick pick--none');
  none.setAttribute('aria-keyshortcuts', '0');
  none.appendChild(el('span', 'kbd', '0'));
  none.appendChild(el('span', 'pick__label', COPY.none));
  none.appendChild(el('span'));
  none.addEventListener('click', () => handlers.onNone());
  noneLi.appendChild(none);
  container.appendChild(list);

  // Keep both search fields and the digit listener alive when a retry
  // changes just the choices. Focus follows the company, not the digit.
  function update(rows: readonly Candidate[]): void {
    const active = list.ownerDocument.activeElement;
    const index = [...list.children].findIndex((li) => li.contains(active));
    const focused = candidates[index]?.organisasjonsnummer;
    candidates = rows.slice(0, MAX_PICKER_CANDIDATES);
    const text = pickerHead(data.site, candidates);
    heading.textContent = text.head;
    sub.textContent = text.sub;
    const items = candidates.map((cand, i) =>
      buildRow(cand, String(i + 1), data.site, () => handlers.onPick(cand.organisasjonsnummer)),
    );
    list.replaceChildren(...items, noneLi);
    if (active === none) none.focus({ preventScroll: true });
    else if (focused) {
      const next = candidates.findIndex((c) => c.organisasjonsnummer === focused);
      // Enter must never select a different company under the same key.
      focusElement(items[next]?.querySelector('button') ?? heading);
    }
  }
  update(data.candidates);

  const searchWrap = el('div', 'pick-search');
  // Empty: the rows above already are the search for the site's name,
  // and a filled box with no hits under it reads as a search that
  // found nothing.
  const field = buildSearchField({ large: true, label: COPY.searchYourself });
  searchWrap.appendChild(field.root);
  container.appendChild(searchWrap);
  const results = buildListSection(COPY.results);
  results.section.hidden = true;
  results.list.className = 'results';
  container.appendChild(results.section);
  const search = attachManualSearch({
    inputEl: field.input,
    resultsEl: results.list,
    paint: searchPainter,
    announce: handlers.announce,
    onSelect: (hit) => handlers.onSearchSelect(hit.organisasjonsnummer),
    onQueryActive: () => {
      results.section.hidden = false;
    },
    onQueryCleared: () => {
      results.section.hidden = true;
    },
  });

  // Digit shortcuts: 1–4 pick a row, 0 is «Ingen av disse». Off while
  // typing in a field and with any modifier (OS shortcuts keep
  // working). Escape is left to the browser on purpose: «Ingen av
  // disse» is remembered for the site, and Escape is the reflex key
  // for leaving a popup, not a considered answer.
  const onKey = (ev: KeyboardEvent): void => {
    if (!list.isConnected) return;
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    const target = ev.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    if (ev.key === '0') {
      ev.preventDefault();
      handlers.onNone();
      return;
    }
    const idx = '1234'.indexOf(ev.key);
    if (idx === -1) return;
    const cand = candidates[idx];
    if (!cand) return;
    ev.preventDefault();
    handlers.onPick(cand.organisasjonsnummer);
  };
  const doc = container.ownerDocument;
  const previous = pickerKeys.get(doc);
  if (previous) doc.removeEventListener('keydown', previous);
  doc.addEventListener('keydown', onKey);
  pickerKeys.set(doc, onKey);

  return {
    heading, input: field.input, search, update,
    get firstRow() { return list.querySelector<HTMLButtonElement>('button.pick')!; },
  };
}
