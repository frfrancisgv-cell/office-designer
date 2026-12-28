/**
 * The day's texts from the Liturgia Horarum as englishPsalter reads it.
 *
 * `liturgia-horarum/corpus/` is written by englishPsalter
 * (`scripts/export-corpus.ts`, re-run by its post-commit hook): one file of
 * typed blocks per section of the book — a psalter day's Hour, a day of a
 * season, a saint's Hour, a Common — each block with its Latin, its English,
 * and its chant where it has one. The book is ordered by page, not by date;
 * this module is the one place that turns a calendar day into the sections
 * that serve it and takes each part of an Hour from the first that has it:
 *
 *   the saint's own office  →  the day of the season  →  the four-week psalter
 *
 * A solemnity or feast never falls through to the season or the psalter: what
 * its own office lacks comes from a Common, which is not resolved here yet, so
 * the part stays an explicit gap rather than a plausible wrong text.
 *
 * The folder is not in the repository (it is the typical edition's text). When
 * it is absent every lookup answers `null` and the engine prints its gap
 * rubrics as before.
 */
import fs from 'fs';
import path from 'path';
import type { LiturgicalContext, OfficeHour } from './calendar-context';
import { resolveCanticleKey } from './canticle-refs';
import { LATIN_DOXOLOGY } from './latin-texts';
import { antiphonText, gabcText } from './gabc-text';
import type { Block } from '../types';

const DIR = path.join(process.cwd(), 'liturgia-horarum', 'corpus');

interface IndexEntry {
  id: string;
  partId: string;
  titleLa: string;
  titleEn: string;
  date?: { month: number; day: number };
  hours: string[];
}

export interface CorpusBlock {
  type: string;
  hourKey?: string;
  textLa?: string;
  textEn?: string;
  enSource?: string;
  psalmNum?: string | number;
  labelLa?: string;
  citationLa?: string;
  citationEn?: string;
  responsoryKind?: 'short' | 'long' | 'replacement';
  antiphonNum?: number;
  canticleRef?: string;
  omitGloriaPatri?: boolean;
  foldedTextLa?: string;
  gabcScore?: string;
}

export interface CorpusText {
  text: string;
  /** The section it was taken from, e.g. `tempore-adventus-18`. */
  source: string;
  /** English drafted by machine from the Latin, not an approved translation. */
  provisional: boolean;
  gabcScore?: string;
}

export interface CorpusHour {
  reading?: CorpusText & { citation?: string };
  /** The short responsory of Lauds and Vespers. */
  responsory?: CorpusText;
  /** The versicle after the reading at Terce, Sext and None. */
  versicle?: CorpusText;
  gospelAntiphon?: CorpusText;
  intercessions?: CorpusText;
  prayer?: CorpusText;
  sections: string[];
}

let indexCache: IndexEntry[] | null | undefined;
let indexWritten = 0;
const sectionCache = new Map<string, CorpusBlock[]>();

/** The index, read again whenever englishPsalter has written a new one. */
function index(): IndexEntry[] | null {
  let written = 0;
  try {
    written = fs.statSync(path.join(DIR, 'index.json')).mtimeMs;
  } catch {
    indexCache = null;
    return null;
  }
  if (indexCache !== undefined && written === indexWritten) return indexCache;
  resetHorarumCorpusCache();
  indexWritten = written;
  try {
    indexCache = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')) as IndexEntry[];
  } catch {
    indexCache = null;
  }
  return indexCache;
}

function blocksOf(id: string): CorpusBlock[] {
  let blocks = sectionCache.get(id);
  if (!blocks) {
    try {
      blocks = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), 'utf8')) as CorpusBlock[];
    } catch {
      blocks = [];
    }
    sectionCache.set(id, blocks);
  }
  return blocks;
}

export function resetHorarumCorpusCache(): void {
  indexCache = undefined;
  indexWritten = 0;
  sectionCache.clear();
  canticleCache = null;
  stropheCache = null;
  gospelCanticleCache = null;
  englishCache = null;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function roman(value: number): string {
  const numerals: Array<[number, string]> = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let rest = value;
  let out = '';
  for (const [n, r] of numerals) while (rest >= n) { out += r; rest -= n; }
  return out;
}

/** Days of the Proper of Time that the book heads by name, by romcal id. */
const NAMED_DAYS: Record<string, string> = {
  nativity_of_the_lord: 'The Nativity of the Lord',
  holy_family_of_jesus_mary_and_joseph: 'The Holy Family',
  mary_mother_of_god: 'Mary, the Holy Mother of God',
  epiphany_of_the_lord: 'The Epiphany of the Lord',
  baptism_of_the_lord: 'The Baptism of the Lord',
  ash_wednesday: 'Lent — Ash Wednesday',
  palm_sunday_of_the_passion_of_the_lord: 'Holy Week — Palm Sunday',
  palm_sunday: 'Holy Week — Palm Sunday',
  holy_thursday: 'Paschal Triduum — Holy Thursday',
  good_friday: 'Paschal Triduum — Good Friday',
  holy_saturday: 'Paschal Triduum — Holy Saturday',
  easter_sunday: 'Easter Time — Easter Sunday',
  divine_mercy_sunday: 'The Octave of Easter — Sunday II',
  ascension_of_the_lord: 'The Ascension of the Lord',
  pentecost_sunday: 'Pentecost Sunday',
  mary_mother_of_the_church: 'Mother of the Church',
  most_holy_trinity: 'The Most Holy Trinity',
  most_holy_body_and_blood_of_christ: 'The Most Holy Body and Blood of Christ',
  most_sacred_heart_of_jesus: 'The Most Sacred Heart of Jesus',
  our_lord_jesus_christ_king_of_the_universe: 'King of the Universe',
};

/** The sections of the Proper of Time that hold this day, the most particular first. */
function temporalSections(entries: IndexEntry[], context: LiturgicalContext): string[] {
  const time = entries.filter(e => e.partId === 'proprium-de-tempore' && !/— Hymn\b|— Antiphons$/.test(e.titleEn));
  const having = (test: (title: string) => boolean) => time.filter(e => test(e.titleEn)).map(e => e.id);
  const named = !context.isSanctoral ? NAMED_DAYS[context.key] : undefined;
  if (named) return having(title => title.includes(named));

  const day = context.celebrationDate.getUTCDay();
  const date = context.celebrationDate.getUTCDate();
  const month = context.celebrationDate.getUTCMonth();
  const week = context.seasonWeek ?? 0;
  const weekDay = (season: string) => having(title => title === `${season} — Week ${roman(week)} — ${DAYS[day]}`);
  const dated = (season: string) => having(title => title.startsWith(`${season} — ${date} ${MONTHS[month]} — `));

  switch (context.season) {
    case 'advent':
      // From 17 December the weekdays are said of the date; a Sunday keeps its own office.
      return [...(month === 11 && date >= 17 && day !== 0 ? dated('Advent') : []), ...weekDay('Advent')];
    case 'christmas': {
      const afterEpiphany = having(title => title.startsWith(`Christmas Time — ${DAYS[day]} after the Epiphany`));
      return /epiphany/i.test(context.name) && afterEpiphany.length ? afterEpiphany : dated('Christmas Time');
    }
    case 'lent':
      if (/^holy_(monday|tuesday|wednesday)|holy_week/.test(context.key) || (!context.isSanctoral && week === 6)) {
        return having(title => title === `Lent — Holy Week — ${day === 0 ? 'Palm Sunday' : DAYS[day]}`);
      }
      if (week === 0) return having(title => title === `Lent — After Ash Wednesday — ${DAYS[day]}`);
      return weekDay('Lent');
    case 'easter':
      if (week === 1) return having(title => title === `Easter Time — The Octave of Easter — ${DAYS[day]}`);
      return weekDay('Easter Time');
    default:
      return weekDay('Ordinary Time');
  }
}

const words = (text: string) => new Set(
  text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z]+/).filter(w => w.length > 3),
);

/** The saint's own sections for the date; where the day has several saints, the one being kept. */
function sanctoralSections(entries: IndexEntry[], context: LiturgicalContext): string[] {
  const month = context.celebrationDate.getUTCMonth() + 1;
  const day = context.celebrationDate.getUTCDate();
  const dated = entries.filter(e =>
    e.date?.month === month && e.date.day === day
    && (e.partId === 'proprium-de-sanctis' || e.titleEn.startsWith('Solemnity — ')));
  const name = (e: IndexEntry) => e.titleEn.replace(/^Solemnity — /, '').split(' — ')[0];
  const names = [...new Set(dated.map(name))];
  if (names.length <= 1) return dated.map(e => e.id);
  const wanted = words(context.name);
  const score = (n: string) => [...words(n)].filter(w => wanted.has(w)).length;
  const best = names.map(n => ({ n, s: score(n) })).sort((a, b) => b.s - a.s)[0];
  // No name in common with the celebration: it is not in the book under this date.
  return best.s === 0 ? [] : dated.filter(e => name(e) === best.n).map(e => e.id);
}

function psalterSections(context: LiturgicalContext, hour: OfficeHour): string[] {
  const day = context.celebrationDate.getUTCDay();
  const base = `psalterium-w${context.psalterWeek}-d${day}`;
  switch (hour) {
    case 'readings': return [`${base}-readings`];
    case 'lauds': return [`${base}-lauds`];
    case 'terce': case 'sext': case 'none': return [`${base}-daytime`];
    case 'vespers': return day === 0
      ? [context.isFirstVespers ? `${base}-vespers1` : `${base}-vespers2`]
      : [`${base}-vespers`];
    default: return [];
  }
}

function hourKeys(hour: OfficeHour, context: LiturgicalContext): string[] {
  switch (hour) {
    case 'vespers': return context.isFirstVespers ? ['vespers1'] : ['vespers2', 'vespers'];
    case 'terce': case 'sext': case 'none': return [hour, 'daytime'];
    case 'compline': return [];
    default: return [hour];
  }
}

/**
 * The sections that serve the day at this Hour, in the order they are asked.
 * Exported for the tests and for whoever wants to see where a text came from.
 */
export function corpusLayers(context: LiturgicalContext, hour: OfficeHour): string[][] {
  const entries = index();
  if (!entries) return [];
  const own = context.isSanctoral ? sanctoralSections(entries, context) : [];
  // All Souls has its own Office of Readings; its other Hours are the Office for the Dead.
  if (context.key === 'commemoration_of_all_the_faithful_departed') return [own, ['defunctorum-all']];
  const festal = context.rank === 'SOLEMNITY' || context.rank === 'FEAST';
  if (context.isSanctoral && festal) return [own];
  const time = temporalSections(entries, context);
  // A named day of the Proper of Time (Christmas, the Ascension, Trinity Sunday)
  // is a whole office of its own, like a saint's.
  if (festal && !context.isSanctoral && NAMED_DAYS[context.key]) return [time];
  return [own, time, psalterSections(context, hour)].filter(layer => layer.length);
}

function pick(
  layers: string[][],
  keys: string[],
  lang: 'en' | 'la',
  match: (block: CorpusBlock, before: CorpusBlock[]) => boolean,
  choose?: (found: CorpusBlock[]) => CorpusBlock | undefined,
): (CorpusText & { block: CorpusBlock; before: CorpusBlock[] }) | undefined {
  for (const layer of layers) {
    for (const key of keys) {
      for (const id of layer) {
        const inHour = blocksOf(id).filter(b => b.hourKey === key);
        const found = inHour.filter((b, i) => match(b, inHour.slice(0, i)));
        const block = found.length > 1 && choose ? choose(found) ?? found[0] : found[0];
        if (!block?.textLa) continue;
        const english = block.textEn && block.enSource !== 'latin-fallback' && block.textEn !== block.textLa
          ? block.textEn : undefined;
        const text = lang === 'la' ? block.textLa : english;
        // A part found in Latin only is still this day's part: an English office
        // names the gap rather than borrowing another day's English.
        if (!text) return undefined;
        return {
          text, source: id, block,
          before: inHour.slice(0, inHour.indexOf(block)),
          provisional: lang === 'en' && block.enSource === 'machine-en',
          ...(block.gabcScore ? { gabcScore: block.gabcScore } : {}),
        };
      }
    }
  }
  return undefined;
}

const plain = ({ text, source, provisional, gabcScore }: CorpusText): CorpusText =>
  ({ text, source, provisional, ...(gabcScore ? { gabcScore } : {}) });

/** The variable parts of Lauds, Vespers, the daytime Hours and the Office of Readings' prayer. */
export function getCorpusHour(context: LiturgicalContext, hour: OfficeHour, lang: 'en' | 'la'): CorpusHour | null {
  if (hour === 'compline') return null;
  const layers = corpusLayers(context, hour);
  if (!layers.length) return null;
  const keys = hourKeys(hour, context);
  const out: CorpusHour = { sections: layers.flat() };

  if (hour !== 'readings') {
    const reading = pick(layers, keys, lang, b => b.type === 'reading');
    if (reading) {
      const heading = [...reading.before].reverse().find(b => b.type === 'section-heading');
      const citation = lang === 'la' ? heading?.citationLa : heading?.citationEn ?? heading?.citationLa;
      out.reading = { ...plain(reading), ...(citation ? { citation } : {}) };
    }
    if (hour === 'lauds' || hour === 'vespers') {
      const responsory = pick(layers, keys, lang, b => b.type === 'responsory' && b.responsoryKind !== 'long');
      if (responsory) out.responsory = plain(responsory);
      const year = `Anno ${context.liturgicalYear.toUpperCase()}`;
      const antiphon = pick(layers, keys, lang, b => b.type === 'gospel-canticle-antiphon',
        found => found.find(b => b.labelLa?.includes(year)));
      if (antiphon) out.gospelAntiphon = plain(antiphon);
      const intercessions = pick(layers, keys, lang, b => b.type === 'preces');
      if (intercessions) out.intercessions = plain(intercessions);
    } else {
      // The opening «Deus, in adiutórium» is a versicle too; the Hour's own follows its reading.
      const versicle = pick(layers, keys, lang, (b, before) => b.type === 'versicle' && before.some(p => p.type === 'reading'));
      if (versicle) out.versicle = plain(versicle);
    }
  }

  // «Oratio, ut ad Laudes matutinas»: an office that prints its collect once prints
  // it at Lauds, and that collect outranks the psalter's own for the Hour.
  const isCollect = (b: CorpusBlock) => b.type === 'collect';
  let prayer: ReturnType<typeof pick>;
  for (const layer of layers) {
    const ofPsalter = layer.every(id => id.startsWith('psalterium-'));
    prayer = pick([layer], keys, lang, isCollect) ?? (ofPsalter ? undefined : pick([layer], ['lauds'], lang, isCollect));
    if (prayer) break;
  }
  if (prayer) out.prayer = plain(prayer);
  return out;
}

let canticleCache: Map<string, { text: string; reference: string }> | null = null;

/**
 * The Latin of a canticle of the psalter by its Abbey key (`OT 33`): the Nova
 * Vulgata text the book prints, with its «*» and «†», verse numbers removed.
 */
export const getCorpusLatinCanticle = (key: string): string | null => corpusCanticle(key)?.text ?? null;

/** The book's own reference for that canticle: «Dt 32, 1-12». */
export const getCorpusCanticleRef = (key: string): string | null => corpusCanticle(key)?.reference ?? null;

function corpusCanticle(key: string): { text: string; reference: string } | null {
  const entries = index();
  if (!entries) return null;
  if (!canticleCache) {
    canticleCache = new Map();
    for (const entry of entries) {
      if (!entry.id.startsWith('psalterium-') || entry.id.endsWith('-all')) continue;
      for (const block of blocksOf(entry.id)) {
        // The Sunday canticle of Apc 19 is printed with its alleluias folded in.
        const latin = block.textLa || block.foldedTextLa;
        if (block.type !== 'canticle' || !block.canticleRef || !latin) continue;
        const abbey = resolveCanticleKey(block.canticleRef);
        if (abbey && !canticleCache.has(abbey)) {
          const text = latin.replace(/^[ \t]*\d+[a-z]?[ \t]+/gm, '').trim();
          canticleCache.set(abbey, {
            text: block.omitGloriaPatri || /Glória Patri/.test(text) ? text : `${text}\n\n${LATIN_DOXOLOGY}`,
            reference: block.canticleRef,
          });
        }
      }
    }
  }
  return canticleCache.get(key) ?? null;
}

let gospelCanticleCache: Map<string, string> | null = null;

/** The Latin of the Benedictus, Magnificat or Nunc dimittis as the Liturgia Horarum prints it, in its strophes. */
export function getCorpusGospelCanticle(name: string): string | null {
  const entries = index();
  if (!entries) return null;
  if (!gospelCanticleCache) {
    gospelCanticleCache = new Map();
    for (const entry of entries) {
      if (!/^(?:psalterium|ordinarium)-/.test(entry.id) || (entry.id.endsWith('-all') && !entry.id.startsWith('ordinarium'))) continue;
      for (const block of blocksOf(entry.id)) {
        if (block.type !== 'gospel-canticle' || !block.textLa) continue;
        const text = block.textLa.replace(/^[ \t]*\d+[a-z]?[ \t]+/gm, '').trim();
        const canticle = /^(benedictus dominus|magnificat|nunc dimittis)/.exec(latinKey(text))?.[1].replace(' dominus', '');
        if (canticle && !gospelCanticleCache.has(canticle)) {
          gospelCanticleCache.set(canticle, /Glória Patri/.test(text) ? text : `${text}\n\n${LATIN_DOXOLOGY}`);
        }
      }
    }
  }
  return gospelCanticleCache.get(name.trim().toLowerCase()) ?? null;
}

let stropheCache: Map<string, Set<string>> | null = null;
const lineOpening = (text: string) => latinKey(text.replace(/^\s*\d+[a-z]?\s+/gm, '')).split(' ').slice(0, 5).join(' ');

/** A psalm's Latin with the strophes of the Liturgia Horarum, whose lines begin alike; its words are not touched. */
export function withLatinStrophes(text: string, psalm: string | number): string {
  const entries = index();
  if (!entries) return text;
  if (!stropheCache) {
    stropheCache = new Map();
    for (const entry of entries) {
      if (!/^(?:psalterium|ordinarium)-/.test(entry.id) || (entry.id.endsWith('-all') && !entry.id.startsWith('ordinarium'))) continue;
      for (const block of blocksOf(entry.id)) {
        if (block.type !== 'psalm' || !block.psalmNum || !block.textLa) continue;
        const openings = stropheCache.get(String(block.psalmNum)) ?? new Set<string>();
        for (const strophe of block.textLa.split(/\n\s*\n/)) openings.add(lineOpening(strophe.trim()));
        stropheCache.set(String(block.psalmNum), openings);
      }
    }
  }
  const openings = stropheCache.get(String(psalm).match(/^\d+/)?.[0] ?? '');
  if (!openings) return text;
  return text.split('\n').map((line, i, lines) =>
    (i && line.trim() && lines[i - 1].trim() && openings.has(lineOpening(line)) ? `\n${line}` : line)).join('\n');
}

// ── English for what is sung in Latin ────────────────────────────────────────

/** Letters only, without accents or ligatures, and without the alleluias a season adds. */
function latinKey(text: string): string {
  return text.toLowerCase()
    .replace(/æ|ǽ/g, 'ae').replace(/œ/g, 'oe')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/j/g, 'i')
    .replace(/[^a-z]+/g, ' ').trim()
    .replace(/(?: alleluia)+$/, '');
}

const firstLine = (text: string) => latinKey(text.split('\n').find(line => /\p{L}{3}/u.test(line)) ?? '');

interface English { text: string; provisional: boolean }
let englishCache: { antiphon: Map<string, English>; hymn: Map<string, English> } | null = null;

function english(): NonNullable<typeof englishCache> {
  const entries = index() ?? []; // first: a new export empties the caches
  if (englishCache) return englishCache;
  englishCache = { antiphon: new Map(), hymn: new Map() };
  for (const entry of entries) {
    if (entry.id.endsWith('-all')) continue;
    for (const block of blocksOf(entry.id)) {
      if (!block.textLa || !block.textEn || block.enSource === 'latin-fallback' || block.textEn === block.textLa) continue;
      const found = { text: block.textEn, provisional: block.enSource === 'machine-en' };
      if (/antiphon$/.test(block.type)) {
        const key = latinKey(block.textLa);
        if (key && !englishCache.antiphon.has(key)) englishCache.antiphon.set(key, found);
      } else if (block.type === 'hymn') {
        const key = firstLine(block.textLa);
        if (key && !englishCache.hymn.has(key)) englishCache.hymn.set(key, found);
      }
    }
  }
  return englishCache;
}

/** The book's English for an antiphon, found by its Latin words. */
export function englishAntiphon(latin: string): English | null {
  return english().antiphon.get(latinKey(latin)) ?? null;
}

/** The book's English for a hymn, found by its first Latin line. */
export function englishHymn(latin: string): English | null {
  return english().hymn.get(firstLine(latin)) ?? null;
}

const ANTIPHON_LABEL = /^(Ant\.(?:\s*\d+)?\s*[.:]?)\s*/;
/** What the engine writes where it has no English: «Ant. 1: Psalm 89 I», «III p. @ordinaryTime:thirdHymn». */
const PLACEHOLDER = { antiphon: /^Ant\.\s*\d*\s*:/, hymn: /@\w+:/ };

/**
 * An English office's antiphons and hymn, where the engine could only name
 * them: the chant chosen for the block sings the day's Latin, and the book has
 * that Latin's English. Without English for it the Latin itself is printed —
 * the right antiphon in the wrong language, not a placeholder.
 */
export function englishFromChant(blocks: Block[]): { blocks: Block[]; provisional: boolean } {
  let provisional = false;
  const out = blocks.map(block => {
    const kind = block.type === 'antiphon' || block.type === 'invitatory-antiphon' ? 'antiphon' : block.type === 'hymn' ? 'hymn' : null;
    if (!kind || !block.gabcScore || block.gabcCandidates?.length) return block;
    // A hymn's English is always the printed chant's: the office book's own for the hour may be of
    // another hymn («Night's shadows…» stood under Magnis prophétæ vócibus).
    if (kind === 'antiphon' && !PLACEHOLDER.antiphon.test(block.content)) return block;
    const sung = kind === 'hymn' ? block.fullHymnText || gabcText(block.gabcScore) : antiphonText(block.gabcScore);
    if (!sung) return block;
    if (kind === 'hymn') {
      const found = englishHymn(sung);
      if (!found && !PLACEHOLDER.hymn.test(block.content) && !block.hymnEnglish) return block;
      provisional ||= Boolean(found?.provisional);
      return { ...block, content: found?.text ?? block.hymnEnglish?.text ?? block.fullHymnText ?? sung };
    }
    const found = englishAntiphon(sung);
    provisional ||= Boolean(found?.provisional);
    const label = block.content.match(ANTIPHON_LABEL)?.[1].replace(':', '.').trim();
    const words = (found?.text ?? sung).replace(/\n/g, ' ');
    return { ...block, content: label ? `${label} ${words}` : words };
  });
  return { blocks: out, provisional };
}
