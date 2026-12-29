// The panel's tab content (Oversikt · Personer · Økonomi · Enheter) as
// plain data, built alongside the trust view (trust-view.ts) and painted
// by ./components/{oversikt,personer,okonomi,enheter}.ts. Same house
// rules: what couldn't be fetched says so, never «Ingen».

import type { CompanyData } from '../company-load.js';
import {
  formatAddress,
  formatAmountParts,
  formatCount,
  formatDateNo,
  formatPercent,
  postalLine,
} from '../format.js';
import { hjemmesideDomains } from '../hostname-score.js';
import type { KonsernChild, KonsernRef } from '../konsern.js';
import {
  egenkapitalandelTone,
  companyRegnskapByYear,
  keyFigures,
  regnskapGap,
  type KeyFigures,
} from '../regnskap.js';
import { isResigned, roleSubjectName } from '../roller.js';
import type { Signal, Tone } from '../trust/types.js';
import { deriveStatusFlags } from '../ui/flags.js';
import type { Adresse, Enhet, Rolle, RollerResponse, Underenhet } from '../../types/brreg.js';
import { COPY } from './copy.js';
import { trendOf, type TrendView } from './trend.js';

export type { TrendCell, TrendView } from './trend.js';

const NBSP = ' ';
const spaced = (digits: string): string =>
  /^\d{9}$/.test(digits)
    ? `${digits.slice(0, 3)}${NBSP}${digits.slice(3, 6)}${NBSP}${digits.slice(6)}`
    : digits;

export interface DefRow {
  label: string;
  // Plain text, one entry per line.
  lines?: string[];
  // A long free-text value (Aktivitet, Formål): the component clamps it
  // to a few lines with «Vis mer» when it runs past them.
  clamp?: boolean;
  // Lighter text after the value (the næring code, a date).
  sub?: string;
  link?: { text: string; href: string; external: boolean };
  // A registered entity the user can open in the panel.
  drill?: { text: string; orgnr: string };
}

export type PersonItem =
  | { kind: 'person'; name: string; role: string; gone: boolean }
  | { kind: 'entity'; name: string; orgnr: string; role: string };

export interface PersonGroup {
  title: string;
  count: number;
  items: PersonItem[];
}

export interface FigRow {
  label: string;
  amount: string;
  unit: string;
  total?: boolean;
  negative?: boolean;
  tone?: 'warn';
}

export type OkonomiFigures =
  // `grant`: the fetch failed because the data.brreg.no host permission
  // is withheld; the tab offers «Gi tilgang» instead of a retry.
  | { kind: 'failed'; text: string; grant?: true }
  | { kind: 'text'; lines: string[] }
  | {
      kind: 'figures';
      title: string;
      currency: string;
      status: { tone: Tone; text: string };
      groups: Array<{ title: string; rows: FigRow[] }>;
      // Egenkapitalandel as a bar: 0–100, and the legend under it.
      equity?: { share: number; left: string; right: string };
    };

export interface OkonomiView {
  figures: OkonomiFigures;
  // Independent of the figures: a latest filing without figures still
  // shows the years before it.
  trend?: TrendView;
  honest?: string;
  // undefined: the year list couldn't be fetched.
  pdf?: { years: Array<{ year: string; href: string }> };
  kunngjoringer: string;
}

export interface KonsernSection {
  size: number;
  // Top → the company shown (inclusive), each with what it is to it.
  path: Array<KonsernRef & { note: string; self: boolean }>;
  children: Array<KonsernChild & { note: string }>;
}

export interface UnitView {
  orgnr: string;
  spaced: string;
  name: string;
  meta: string;
  gone: boolean;
}

export interface EnheterView {
  konsern?: KonsernSection;
  // The company is in a group (erIKonsern) but the tree couldn't be
  // fetched: the section says so instead of vanishing.
  konsernFailed?: true;
  underenheter:
    | { kind: 'failed' }
    | { kind: 'list'; items: UnitView[]; shown: number; total: number; allHref: string };
}

export interface DossierView {
  registrering: DefRow[];
  // 'failed': the roller fetch failed; the section says so in a sentence.
  ledelse: DefRow[] | 'failed';
  kontakt: DefRow[];
  personer: PersonGroup[] | 'failed';
  personCount?: number;
  okonomi: OkonomiView;
  enheter: EnheterView;
  unitCount?: number;
}

export interface DossierInput {
  company: CompanyData;
  signals: Signal[];
  now: Date;
  pdfUrl: (orgnr: string, year: string) => string;
  kunngjoringer: string;
}

function text(label: string, value: string | undefined, sub?: string): DefRow | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  const row: DefRow = { label, lines: [v] };
  if (sub) row.sub = sub;
  return row;
}

function longText(label: string, value: string | undefined): DefRow | undefined {
  const row = text(label, value);
  if (row) row.clamp = true;
  return row;
}

// Whether two free-text fields say the same thing: case, punctuation
// and whitespace aside. Many companies register the same sentence as
// both aktivitet and vedtektsfestet formål, sometimes with a trailing
// period on one of them.
export function sameText(a: string | undefined, b: string | undefined): boolean {
  const norm = (t: string | undefined): string =>
    (t ?? '')
      .toLowerCase()
      .replace(/[\p{P}\p{S}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const na = norm(a);
  return na !== '' && na === norm(b);
}

function present<T>(rows: Array<T | undefined>): T[] {
  return rows.filter((r): r is T => r !== undefined);
}

function registrering(enhet: Enhet): DefRow[] {
  const naering = enhet.naeringskode1;
  const rows: Array<DefRow | undefined> = [
    text(COPY.organisasjonsform, enhet.organisasjonsform?.beskrivelse),
    text(COPY.stiftet, formatDateNo(enhet.stiftelsesdato)),
    text(COPY.registrert, formatDateNo(enhet.registreringsdatoEnhetsregisteret)),
  ];
  for (const flag of deriveStatusFlags(enhet)) {
    const date = formatDateNo(flag.since);
    if (!date) continue;
    rows.push(text(COPY.statusDateLabel[flag.label] ?? flag.label, flag.reason ? `${date} (${flag.reason})` : date));
  }
  rows.push(
    naering?.beskrivelse
      ? text(COPY.naering, naering.beskrivelse, naering.kode)
      : text(COPY.naering, naering?.kode),
  );
  // Formål only when it adds something to Aktivitet.
  const aktivitet = enhet.aktivitet?.join(' ');
  const formaal = enhet.vedtektsfestetFormaal?.join(' ');
  rows.push(longText(COPY.aktivitet, aktivitet));
  if (!sameText(aktivitet, formaal)) rows.push(longText(COPY.formaal, formaal));
  const previous = [...(enhet.historiskeNavn ?? [])]
    .filter((h) => h.navn?.trim())
    .sort((a, b) => (b.tilDato ?? '').localeCompare(a.tilDato ?? ''))[0];
  if (previous?.navn) {
    const until = formatDateNo(previous.tilDato?.slice(0, 10));
    rows.push(text(COPY.tidligereNavn, previous.navn, until ? COPY.until(until) : undefined));
  }
  if (enhet.overordnetEnhet) {
    rows.push({
      label: COPY.overordnetEnhet,
      drill: { text: COPY.orgnrRef(spaced(enhet.overordnetEnhet)), orgnr: enhet.overordnetEnhet },
    });
  }
  return present(rows);
}

// The first current holder of a role, as the Rolle itself (so an
// entity keeps its orgnr for the drill-in).
function currentRole(roller: RollerResponse, kode: string): Rolle | undefined {
  for (const group of roller.rollegrupper ?? []) {
    for (const role of group.roller ?? []) {
      if (role.type.kode === kode && !isResigned(role) && roleSubjectName(role)) return role;
    }
  }
  return undefined;
}

function roleRow(label: string, role: Rolle | undefined): DefRow | undefined {
  if (!role) return undefined;
  const name = roleSubjectName(role)!;
  const orgnr = role.enhet?.organisasjonsnummer;
  if (orgnr && !role.enhet?.erSlettet) return { label, drill: { text: name, orgnr } };
  return { label, lines: [name] };
}

function ledelse(roller: RollerResponse | undefined): DefRow[] | 'failed' {
  if (!roller) return 'failed';
  return present([
    roleRow(COPY.innehaver, currentRole(roller, 'INNH')),
    roleRow(COPY.dagligLeder, currentRole(roller, 'DAGL')),
    roleRow(COPY.styreleder, currentRole(roller, 'LEDE')),
    roleRow(COPY.revisor, currentRole(roller, 'REVI')),
    roleRow(COPY.regnskapsforer, currentRole(roller, 'REGN')),
    roleRow(COPY.bostyrer, currentRole(roller, 'BOBE')),
  ]);
}

export function addressLines(addr: Adresse | undefined): string[] {
  if (!addr) return [];
  const lines = (addr.adresse ?? []).map((l) => l.trim()).filter(Boolean);
  const postal = postalLine(addr);
  if (postal) lines.push(postal);
  if (addr.landkode && addr.landkode !== 'NO' && addr.land) lines.push(addr.land);
  return lines;
}

// The field is free text (hostname-score.ts § hjemmesideEntries): link
// its first entry that names a site; undefined when none does.
function hjemmesideHref(raw: string): string | undefined {
  const entry = raw.split(/[\s,;]+/).find((e) => hjemmesideDomains(e).length > 0);
  if (!entry) return undefined;
  return /^https?:\/\//i.test(entry) ? entry : `https://${entry}`;
}

function kontakt(enhet: Enhet): DefRow[] {
  const business = addressLines(enhet.forretningsadresse);
  const postal = addressLines(enhet.postadresse);
  const rows: Array<DefRow | undefined> = [
    business.length > 0 ? { label: COPY.forretningsadresse, lines: business } : undefined,
    postal.length > 0 && postal.join('|') !== business.join('|')
      ? { label: COPY.postadresse, lines: postal }
      : undefined,
    text(COPY.telefon, enhet.telefon),
    text(COPY.mobil, enhet.mobil),
  ];
  if (enhet.epostadresse) {
    rows.push({
      label: COPY.epost,
      link: { text: enhet.epostadresse, href: `mailto:${enhet.epostadresse}`, external: false },
    });
  }
  if (enhet.hjemmeside) {
    const shown = enhet.hjemmeside.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    const href = hjemmesideHref(enhet.hjemmeside);
    rows.push(
      href
        ? { label: COPY.hjemmeside, link: { text: shown, href, external: true } }
        : text(COPY.hjemmeside, shown),
    );
  }
  return present(rows);
}

function birthYear(role: Rolle): string | undefined {
  const year = role.person?.fodselsdato?.slice(0, 4);
  return year && /^\d{4}$/.test(year) ? COPY.born(year) : undefined;
}

function personer(roller: RollerResponse | undefined): PersonGroup[] | 'failed' {
  if (!roller) return 'failed';
  const groups: PersonGroup[] = [];
  for (const group of roller.rollegrupper ?? []) {
    const title = group.type.beskrivelse ?? group.type.kode;
    const items: PersonItem[] = [];
    for (const role of group.roller ?? []) {
      const name = roleSubjectName(role);
      if (!name) continue;
      const gone = isResigned(role);
      const roleText = role.type.beskrivelse ?? role.type.kode;
      const orgnr = role.enhet?.organisasjonsnummer;
      if (orgnr && !role.enhet?.erSlettet && !gone) {
        items.push({ kind: 'entity', name, orgnr, role: COPY.entityOpen(spaced(orgnr)) });
        continue;
      }
      let label = gone ? COPY.avregistrert : roleText === title ? (birthYear(role) ?? '') : roleText;
      if (role.person?.erDoed || role.bostyrer?.erDoed) label = label ? `${label} · ${COPY.dead}` : COPY.dead;
      if (role.enhet?.erSlettet) label = label ? `${label} · ${COPY.deleted}` : COPY.deleted;
      if (role.bostyrer) {
        const addr = formatAddress(role.bostyrer.postadresse);
        if (addr) label = label ? `${label} · ${addr}` : addr;
      }
      items.push({ kind: 'person', name, role: label, gone });
    }
    if (items.length > 0) {
      groups.push({
        title,
        count: items.filter((i) => i.kind === 'entity' || !i.gone).length,
        items,
      });
    }
  }
  return groups;
}

function figRow(
  label: string,
  value: number | undefined,
  opts: { total?: boolean } = {},
): FigRow | undefined {
  const parts = formatAmountParts(value);
  if (!parts) return undefined;
  const row: FigRow = { label, amount: parts.amount, unit: parts.unit };
  if (opts.total) row.total = true;
  if (typeof value === 'number' && value < 0) row.negative = true;
  return row;
}

function amountText(value: number | undefined): string | undefined {
  const p = formatAmountParts(value);
  return p ? `${p.amount}${p.unit ? ` ${p.unit}` : ''}` : undefined;
}

// The Enhet names a filed year newer than the latest figures the open
// API gave (it can lag a year behind): that year, else undefined.
function newerFiledYear(latest: KeyFigures, regnskapSignal: Signal | undefined): string | undefined {
  const year = regnskapSignal?.value;
  return year && /^\d{4}$/.test(year) && /^\d{4}$/.test(latest.year) && year > latest.year
    ? year
    : undefined;
}

function figuresOf(latest: KeyFigures, regnskapSignal: Signal | undefined): OkonomiFigures {
  const resultat = present([
    figRow(COPY.driftsinntekter, latest.driftsinntekter),
    figRow(COPY.driftsresultat, latest.driftsresultat),
    figRow(COPY.resultatFoerSkatt, latest.resultatFoerSkatt),
    figRow(COPY.aarsresultat, latest.aarsresultat, { total: true }),
  ]);
  const share = formatPercent(latest.egenkapitalandel);
  const balanse = present([
    figRow(COPY.sumEiendeler, latest.sumEiendeler),
    figRow(COPY.egenkapital, latest.egenkapital),
    share
      ? {
          label: COPY.egenkapitalandel,
          amount: share,
          unit: '',
          total: true,
          ...(typeof latest.egenkapitalandel === 'number' && latest.egenkapitalandel < 0
            ? { negative: true }
            : {}),
          ...(egenkapitalandelTone(latest.egenkapitalandel) ? { tone: 'warn' as const } : {}),
        }
      : undefined,
  ]);
  const groups = [
    { title: COPY.resultatGroup, rows: resultat },
    { title: COPY.balanseGroup, rows: balanse },
  ].filter((g) => g.rows.length > 0);
  if (groups.length === 0) return { kind: 'text', lines: [COPY.regnskapNoFigures] };
  const filedOk = regnskapSignal?.tone === 'ok' || regnskapSignal?.tone === 'neutral';
  const newer = newerFiledYear(latest, regnskapSignal);
  const out: OkonomiFigures = {
    kind: 'figures',
    title: COPY.aarsregnskap(latest.year),
    currency: COPY.amountsIn((latest.valuta ?? 'NOK').toUpperCase()),
    status:
      regnskapSignal && regnskapSignal.value === latest.year && regnskapSignal.detail === 'levert'
        ? { tone: regnskapSignal.tone, text: COPY.filedOk }
        : {
            tone: filedOk ? 'neutral' : (regnskapSignal?.tone ?? 'neutral'),
            // «Siste innsendte» would contradict the ledger's newer year.
            text: newer ? COPY.filedNewer(newer) : COPY.filedLatest,
          },
    groups,
  };
  const eq = amountText(latest.egenkapital);
  const debt = amountText(latest.gjeld);
  if (typeof latest.egenkapitalandel === 'number' && eq && debt) {
    out.equity = {
      share: Math.max(0, Math.min(100, Math.round(latest.egenkapitalandel))),
      left: COPY.egenkapitalLegend(eq),
      right: COPY.gjeldLegend(debt),
    };
  }
  return out;
}

function okonomi(input: DossierInput): OkonomiView {
  const { company, signals, pdfUrl, kunngjoringer } = input;
  const { enhet, regnskap } = company;
  const regnskapSignal = signals.find((s) => s.key === 'regnskap');
  let figures: OkonomiFigures;
  let honest: string | undefined;
  let trend: TrendView | undefined;
  const years = company.aarsregnskapYears;
  const pdfNote = years && years.length > 0 ? COPY.honestPdf : '';
  if (company.figuresNotAsked) {
    figures = {
      kind: 'text',
      lines: years?.length ? [COPY.regnskapNotAsked, COPY.regnskapNotAskedPdf] : [COPY.regnskapNotAsked],
    };
  } else if (!regnskap) {
    figures = company.noHostAccess
      ? { kind: 'failed', text: COPY.regnskapNoAccess, grant: true }
      : { kind: 'failed', text: COPY.regnskapFailed };
  } else if (regnskap.unavailable) {
    const gap = regnskapGap(enhet.naeringskode1?.kode, regnskap.unsupportedPlan);
    const lines: string[] = [gap === 'special-accounts' ? COPY.specialAccounts : COPY.apiError];
    if (enhet.sisteInnsendteAarsregnskap) lines.push(COPY.lastFiled(enhet.sisteInnsendteAarsregnskap));
    figures = { kind: 'text', lines };
  } else {
    const held = companyRegnskapByYear(regnskap.items).map(keyFigures);
    const key = held[held.length - 1];
    if (!key) {
      figures = { kind: 'text', lines: [COPY.regnskapNone] };
    } else {
      figures = figuresOf(key, regnskapSignal);
      const headValuta = figures.kind === 'figures' ? (key.valuta ?? 'NOK') : undefined;
      trend = trendOf(held, headValuta);
      // Say which years the view holds (one, or the span the trend
      // reads; and which, when a newer one is filed), and point at the
      // copies where the others live. No figures and no trend: nothing
      // to qualify.
      // A newer filed year missing from the API is said in the status
      // line; here it only turns «Eldre år» into «Andre år».
      if (figures.kind === 'figures') {
        const newer = newerFiledYear(key, regnskapSignal);
        const otherPdf = years && years.length > 0 ? COPY.honestOtherPdf : '';
        honest = trend
          ? `${COPY.honestYears(trend.years[0]!, key.year)}${newer ? otherPdf : pdfNote}`
          : newer
            ? `${COPY.honestShowingYear(key.year)}${otherPdf}`
            : `${COPY.honestSingleYear}${pdfNote}`;
      } else if (trend) {
        honest = `${COPY.honestYears(trend.years[0]!, trend.years.at(-1)!)}${pdfNote}`;
      }
    }
  }
  const view: OkonomiView = { figures, kunngjoringer };
  if (trend) view.trend = trend;
  if (honest) view.honest = honest;
  if (years) {
    view.pdf = { years: years.map((year) => ({ year, href: pdfUrl(enhet.organisasjonsnummer, year) })) };
  }
  return view;
}

function unitMeta(u: Underenhet): { meta: string; gone: boolean } {
  const gone = u.slettedato ?? u.nedleggelsesdato;
  if (gone) {
    const date = formatDateNo(gone) ?? gone;
    return { meta: u.slettedato ? COPY.slettet(date) : COPY.nedlagt(date), gone: true };
  }
  // «postnr sted» is one unit: never «5347» at a line end and
  // «Ågotnes» on the next.
  const a = u.beliggenhetsadresse;
  const postal = a ? postalLine(a) : '';
  const addr = addressLines(a)
    .map((line) => (line === postal ? line.replace(/ /g, NBSP) : line))
    .join(', ');
  const count = typeof u.antallAnsatte === 'number' && u.antallAnsatte > 0
    ? COPY.ansatte(formatCount(u.antallAnsatte)!.replace(/ /g, NBSP))
    : undefined;
  return { meta: [addr, count].filter(Boolean).join(' · '), gone: false };
}

function enheter(company: CompanyData): EnheterView {
  const { enhet, underenheter, konsern } = company;
  const orgnr = enhet.organisasjonsnummer;
  const view: EnheterView = {
    underenheter: underenheter
      ? {
          kind: 'list',
          items: underenheter.items.map((u) => ({
            orgnr: u.organisasjonsnummer,
            spaced: spaced(u.organisasjonsnummer),
            name: u.navn,
            ...unitMeta(u),
          })),
          shown: underenheter.items.length,
          total: underenheter.total,
          allHref: `https://virksomhet.brreg.no/nb/oppslag/enheter/${orgnr}`,
        }
      : { kind: 'failed' },
  };
  if (konsern === undefined && enhet.erIKonsern === true) view.konsernFailed = true;
  if (konsern) {
    const parentOrgnr = konsern.parent?.orgnr;
    view.konsern = {
      size: konsern.groupSize + 1,
      path: konsern.path.map((ref, i) => {
        const self = ref.orgnr === orgnr;
        const notes: string[] = [];
        if (self) notes.push(COPY.thisCompany);
        else if (i === 0) notes.push(COPY.topCompany);
        if (ref.orgnr === parentOrgnr && konsern.parent?.grunnlag) {
          notes.push(COPY.ownerStake(konsern.parent.grunnlag));
        }
        if (!self) notes.unshift(COPY.orgnrRef(spaced(ref.orgnr)));
        return { ...ref, self, note: notes.join(' · ') };
      }),
      children: konsern.children.map((c) => ({
        ...c,
        note: [c.grunnlag, c.childCount > 0 ? COPY.childCount(c.childCount) : undefined]
          .filter(Boolean)
          .join(' · '),
      })),
    };
  }
  return view;
}

export function buildDossier(input: DossierInput): DossierView {
  const { company } = input;
  const personerView = personer(company.roller);
  const view: DossierView = {
    registrering: registrering(company.enhet),
    ledelse: ledelse(company.roller),
    kontakt: kontakt(company.enhet),
    personer: personerView,
    okonomi: okonomi(input),
    enheter: enheter(company),
  };
  if (personerView !== 'failed') {
    view.personCount = personerView.reduce((n, g) => n + g.count, 0);
  }
  if (company.underenheter) view.unitCount = company.underenheter.total;
  return view;
}
