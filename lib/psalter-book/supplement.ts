/**
 * Feasts added to the calendar after the Liturgia Horarum's second typical
 * edition (2000): their texts come from the decrees of the Congregation for
 * Divine Worship and the proper calendars, kept in data/supplement/saints.json,
 * and each is set in the Proper of Saints at its date.
 */
import fs from 'fs';
import path from 'path';
import type { BookChapter, BookSection, PsalterBlock } from './types';
import { MONTHS_EN, MONTHS_LA, sectionDate } from './section-date';

/** A proper hymn and Gospel-canticle antiphon for Lauds or Vespers. */
export interface SupplementHour {
  hymnLa?: string;
  hymnEn?: string;
  /** A rubric after the hymn (the alternative «Vel: Ave, maris stella.»). */
  hymnRubricLa?: string;
  hymnRubricEn?: string;
  antiphonLa?: string;
  antiphonEn?: string;
}

export interface SupplementSaint {
  slug: string;
  /** For a movable celebration, the date it is filed with among the dated offices. */
  month: number;
  day: number;
  /** A celebration without a fixed date, set by rule rather than by its month and day. */
  movable?: 'monday-after-pentecost' | 'fourth-thursday-of-november';
  /** The printed date of a movable celebration («Feria II post Pentecosten», «Monday after Pentecost»). */
  dateLa?: string;
  dateEn?: string;
  nameLa: string;
  nameEn: string;
  rankLa: string;
  rankEn: string;
  calendar?: string;
  commonLa?: string;
  commonEn?: string;
  noteLa?: string;
  noteEn?: string;
  collectLa: string;
  collectEn: string;
  officeOfReadings?: {
    /** «LECTIO» for a Lenten commemoration; «LECTIO ALTERA» when omitted. */
    readingHeadingLa?: string;
    readingHeadingEn?: string;
    /** A rubric printed before the reading (how a commemoration is added in Lent). */
    rubricLa?: string;
    rubricEn?: string;
    hymnLa?: string;
    hymnEn?: string;
    readingTitleLa?: string;
    readingTitleEn?: string;
    readingHeadLa?: string;
    readingHeadEn?: string;
    readingLa?: string;
    readingEn?: string;
    responsoryRefLa?: string;
    responsoryRefEn?: string;
    responsoryLa?: string;
    responsoryEn?: string;
  };
  lauds?: SupplementHour;
  vespers?: SupplementHour;
  /** Fields whose English is a provisional translation from the Latin (no official English exists). */
  provisionalEn?: string[];
  /** Fields whose Latin is supplied provisionally (the celebration's texts were composed in English or French). */
  provisionalLa?: string[];
  /** A feast that takes the place of one in the edition, by its Latin collect's opening. */
  replacesLatinCollectStartingWith?: string;
}

export const SUPPLEMENT_PREFIX = 'sanctis-supplement-';

let cached: SupplementSaint[] | undefined;
/** Every added feast, from each data file in data/supplement (saints.json, …). */
export function supplementSaints(): SupplementSaint[] {
  if (cached) return cached;
  const dir = path.join(process.cwd(), 'data', 'supplement');
  cached = (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'moves.json' && f !== 'ranks.json').sort() : [])
    .flatMap((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as SupplementSaint[])
    .filter((s) => s && s.slug);
  return cached;
}

const plain = (s?: string) => (s ?? '').trim();

export { sectionDate };

/** The date a celebration's heading prints: its day and month, or a movable feast's own rule. */
export function supplementDate(saint: SupplementSaint): { la: string; en: string } {
  return saint.dateLa && saint.dateEn ? { la: saint.dateLa, en: saint.dateEn }
    : { la: `Die ${saint.day} ${MONTHS_LA[saint.month - 1]}`, en: `${saint.day} ${MONTHS_EN[saint.month - 1]}` };
}

export function supplementSection(saint: SupplementSaint, chapter: BookChapter): BookSection {
  const date = supplementDate(saint);
  return {
    id: `${SUPPLEMENT_PREFIX}${saint.slug}`,
    partId: chapter.partId,
    chapterId: chapter.id,
    titleLa: `${date.la} — ${saint.nameLa}`,
    titleEn: `${saint.nameEn} — ${date.en}`,
    tome: chapter.sections[0]?.tome ?? 1,
    pdfStart: 0, pdfEnd: 0, pageStart: 0, pageEnd: 0,
    hourFilter: 'all',
    ...(saint.movable && chapter.partId === 'proprium-de-sanctis' ? { filedOn: { month: saint.month, day: saint.day } } : {}),
  };
}

/**
 * The days on which each volume can be in use, and so the saints it needs: Advent and Christmas
 * Time (to the Baptism of the Lord), Lent and Easter Time (Ash Wednesday at its earliest to
 * Pentecost at its latest), Weeks 1-17 of Ordinary Time (before Lent and after Pentecost), and
 * Weeks 18-34. The volumes read first come first: theirs is the copy a one-volume book prints.
 */
const VOLUME_DAYS: [chapterId: string, days: [from: number, to: number][]][] = [
  ['sanctis-tome-3', [[108, 309], [511, 805]]],
  ['sanctis-tome-4', [[731, 1202]]],
  ['sanctis-tome-1', [[1127, 1231], [101, 113]]],
  ['sanctis-tome-2', [[204, 613]]],
];
const volumesOf = ({ month, day }: { month: number; day: number }) => VOLUME_DAYS
  .filter(([, days]) => days.some(([from, to]) => month * 100 + day >= from && month * 100 + day <= to)).map(([id]) => id);

/** Sets a dated section after the chapter's last office dated on or before it. */
function insertByDate(chapter: BookChapter, section: BookSection): void {
  // The first volume runs from November to January.
  const place = (s: BookSection) => {
    const date = sectionDate(s);
    return date && date.month * 100 + date.day + (chapter.id === 'sanctis-tome-1' && date.month < 7 ? 1200 : 0);
  };
  const places = chapter.sections.map(place);
  const last = places.findLastIndex((at) => at !== undefined && at <= place(section)!);
  const first = places.findIndex((at) => at !== undefined);
  chapter.sections.splice(last >= 0 ? last + 1 : Math.max(first, 0), 0, section);
}

/**
 * Sets each added feast at its date in every volume whose season can meet it, as the volumes
 * themselves repeat their saints: Saint Katharine Drexel (3 March) falls in Lent one year and
 * before it another. The copies after the first have the volume in their id.
 */
export function insertSupplementSaints(chapters: BookChapter[], saints = supplementSaints()): void {
  for (const saint of saints) {
    if (saint.replacesLatinCollectStartingWith || saint.movable === 'monday-after-pentecost') continue;
    volumesOf(saint).flatMap((id) => chapters.find((c) => c.id === id) ?? []).forEach((chapter, copy) => {
      const section = supplementSection(saint, chapter);
      insertByDate(chapter, copy ? { ...section, id: `${section.id}${chapter.id.replace('sanctis', '')}` } : section);
    });
  }
}

/**
 * Sets the celebrations tied to Pentecost in the Proper of Time: Mary, Mother
 * of the Church, after Pentecost Sunday, or at the end of Easter Time when the
 * edition's Pentecost is not among the chapter's offices.
 */
export function insertMovableSupplements(chapters: BookChapter[], saints = supplementSaints()): void {
  const easter = chapters.find((c) => c.id === 'tempore-paschali');
  if (!easter) return;
  for (const saint of saints.filter((s) => s.movable === 'monday-after-pentecost')) {
    let at = easter.sections.length;
    easter.sections.forEach((section, index) => { if (/Pentecost/i.test(section.titleLa)) at = index + 1; });
    easter.sections.splice(at, 0, supplementSection(saint, easter));
  }
}

export function supplementBlocks(section: BookSection, saints = supplementSaints()): PsalterBlock[] {
  const saint = saints.find((s) => `${SUPPLEMENT_PREFIX}${s.slug}` === section.id.replace(/-tome-\d$/, ''));
  if (!saint) return [];
  let n = 0;
  const block = (type: PsalterBlock['type'], hourKey: PsalterBlock['hourKey'], textLa: string, textEn: string,
    extra: Partial<PsalterBlock> = {}): PsalterBlock => ({
    id: `${section.id}::b${++n}::${type}`, sectionId: section.id, type,
    area: blockArea(type),
    hourKey, textLa: plain(textLa) || plain(textEn), textEn: plain(textEn) || plain(textLa),
    enSource: 'revised-2nd-ed', ...extra,
  });
  const date = supplementDate(saint);
  const out: PsalterBlock[] = [
    block('day-heading', 'general', saint.nameLa.toUpperCase(), saint.nameEn.toUpperCase(), {
      headingDateLa: date.la, headingDateEn: date.en,
      headingRankLa: saint.rankLa, headingRankEn: saint.rankEn,
    }),
  ];
  if (saint.noteLa || saint.noteEn) out.push(block('rubric', 'general', saint.noteLa ?? '', saint.noteEn ?? ''));
  if (saint.commonLa || saint.commonEn) out.push(block('rubric', 'general', saint.commonLa ?? '', saint.commonEn ?? ''));
  const or = saint.officeOfReadings;
  if (or && (or.readingLa || or.readingEn)) {
    out.push(block('hour-heading', 'readings', 'Ad Officium lectionis', 'Office of Readings'));
    if (or.hymnLa || or.hymnEn) {
      out.push(block('section-heading', 'readings', 'HYMNUS', 'HYMN'));
      out.push(block('hymn', 'readings', or.hymnLa ?? '', or.hymnEn ?? ''));
    }
    out.push(...readingBlocks(saint, 'readings', block));
  }
  const hour = (hourKey: 'lauds' | 'vespers', h: SupplementHour | undefined, withCollect: boolean) => {
    if (!h) return;
    out.push(block('hour-heading', hourKey, hourKey === 'lauds' ? 'Ad Laudes matutinas' : 'Ad Vesperas',
      hourKey === 'lauds' ? 'Lauds' : 'Vespers'));
    if (h.hymnLa || h.hymnEn) {
      out.push(block('section-heading', hourKey, 'HYMNUS', 'HYMN'));
      out.push(block('hymn', hourKey, h.hymnLa ?? '', h.hymnEn ?? ''));
    }
    if (h.hymnRubricLa || h.hymnRubricEn) out.push(block('rubric', hourKey, h.hymnRubricLa ?? '', h.hymnRubricEn ?? ''));
    if (h.antiphonLa || h.antiphonEn) out.push(block('gospel-canticle-antiphon', hourKey, h.antiphonLa ?? '', h.antiphonEn ?? '',
      { labelLa: hourKey === 'lauds' ? 'Ad Benedictus, ant.' : 'Ad Magnificat, ant.', labelEn: hourKey === 'lauds' ? 'Canticle of Zechariah, ant.' : 'Canticle of Mary, ant.' }));
    if (withCollect) {
      out.push(block('section-heading', hourKey, 'Oratio', 'COLLECT'));
      out.push(block('collect', hourKey, saint.collectLa, saint.collectEn));
    } else out.push(block('rubric', hourKey, 'Oratio, ut ad Laudes matutinas.', 'Collect, as at Lauds.'));
  };
  if (saint.lauds || saint.vespers) {
    hour('lauds', saint.lauds ?? {}, true);
    hour('vespers', saint.vespers, false);
    return out;
  }
  out.push(block('section-heading', 'general', 'Oratio', 'COLLECT'));
  out.push(block('collect', 'general', saint.collectLa, saint.collectEn));
  return out;
}

function blockArea(type: PsalterBlock['type']): PsalterBlock['area'] {
  return type === 'day-heading' || type.endsWith('heading') ? 'headings'
    : type === 'rubric' ? 'rubrics' : type === 'collect' ? 'collects'
    : type === 'reading' ? 'readings' : type === 'responsory' ? 'responsories'
    : type === 'hymn' ? 'hymns' : type.endsWith('antiphon') ? 'antiphons' : 'ordinarium';
}

type BlockMaker = (type: PsalterBlock['type'], hourKey: PsalterBlock['hourKey'], textLa: string, textEn: string, extra?: Partial<PsalterBlock>) => PsalterBlock;

/** A proper reading of the Office of Readings, with its rubric and responsory. */
function readingBlocks(saint: SupplementSaint, hourKey: PsalterBlock['hourKey'], block: BlockMaker): PsalterBlock[] {
  const or = saint.officeOfReadings!;
  const out: PsalterBlock[] = [];
  if (or.rubricLa || or.rubricEn) out.push(block('rubric', hourKey, or.rubricLa ?? '', or.rubricEn ?? ''));
  out.push(block('section-heading', hourKey, or.readingHeadingLa ?? 'LECTIO ALTERA', or.readingHeadingEn ?? 'SECOND READING'));
  // Laid out as the book's own readings are: the author, then the source and
  // the title as rubrics, then the text.
  const source = (title?: string) => /^(.*\S)\s+(\([^()]*(?:\([^()]*\)[^()]*)*\))$/.exec(title ?? '');
  const [srcLa, srcEn] = [source(or.readingTitleLa), source(or.readingTitleEn)];
  if (or.readingTitleLa || or.readingTitleEn) out.push(block('reading', hourKey, srcLa?.[1] ?? or.readingTitleLa ?? '', srcEn?.[1] ?? or.readingTitleEn ?? ''));
  if (srcLa || srcEn) out.push(block('rubric', hourKey, srcLa?.[2] ?? '', srcEn?.[2] ?? ''));
  if (or.readingHeadLa || or.readingHeadEn) out.push(block('rubric', hourKey, or.readingHeadLa ?? '', or.readingHeadEn ?? ''));
  // The text, a paragraph to a block as in the book's own readings, under its heading (the one
  // 'reading'); a reading without a heading is the one block.
  const paras = (t?: string) => plain(t).split(/\n\s*\n/).map(plain).filter(Boolean);
  const [la, en] = [paras(or.readingLa), paras(or.readingEn)];
  if (!or.readingTitleLa && !or.readingTitleEn) out.push(block('reading', hourKey, plain(or.readingLa), plain(or.readingEn)));
  else if (la.length === en.length) la.forEach((p, k) => out.push(block('prose', hourKey, p, en[k], { area: 'readings' })));
  else out.push(block('prose', hourKey, plain(or.readingLa), plain(or.readingEn), { area: 'readings' }));
  if (or.responsoryLa || or.responsoryEn) {
    out.push(block('section-heading', hourKey, or.responsoryRefLa ? `RESPONSORIUM ${or.responsoryRefLa}` : 'RESPONSORIUM',
      or.responsoryRefEn ? `RESPONSORY (${or.responsoryRefEn})` : 'RESPONSORY'));
    out.push(block('responsory', hourKey, or.responsoryLa ?? '', or.responsoryEn ?? ''));
  }
  return out;
}

/**
 * A feast whose title and collect a later decree has changed (Martha → Martha,
 * Mary and Lazarus): the edition's office is kept, with the new heading and collect.
 */
export function applySupplementReplacements(section: BookSection, blocks: PsalterBlock[], saints = supplementSaints()): PsalterBlock[] {
  if (section.partId !== 'proprium-de-sanctis') return blocks;
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/[^a-z]+/g, ' ').trim();
  const date = sectionDate(section);
  return saints.filter((s) => s.replacesLatinCollectStartingWith).reduce((current, saint) => {
    const today = date?.month === saint.month && date.day === saint.day;
    let out = current.map((b, i) => {
      if (b.type === 'collect' && norm(b.textLa).startsWith(norm(saint.replacesLatinCollectStartingWith!))) {
        return { ...b, textLa: saint.collectLa, textEn: saint.collectEn, enSource: 'revised-2nd-ed' as const };
      }
      if (!today) return b;
      if (b.type === 'day-heading') {
        return { ...b, textLa: saint.nameLa.toUpperCase(), textEn: saint.nameEn.toUpperCase(),
          headingRankLa: saint.rankLa, headingRankEn: saint.rankEn };
      }
      // The note under the heading, as the decree has enlarged it.
      if (b.type === 'rubric' && i > 0 && current[i - 1].type === 'day-heading' && (saint.noteLa || saint.noteEn)) {
        return { ...b, textLa: saint.noteLa || b.textLa, textEn: saint.noteEn || b.textEn, enSource: 'revised-2nd-ed' as const };
      }
      return b;
    });
    if (today) out = replaceReading(section, out, saint);
    if (today) for (const hourKey of ['lauds', 'vespers'] as const) out = replaceCanticleAntiphon(section, out, saint, hourKey);
    return out;
  }, blocks);
}

let replacementCount = 0;
const replacementMaker = (section: BookSection): BlockMaker => (type, hourKey, textLa, textEn, extra = {}) => ({
  id: `${section.id}::supplement${++replacementCount}::${type}`, sectionId: section.id, type, area: blockArea(type),
  hourKey, textLa: plain(textLa) || plain(textEn), textEn: plain(textEn) || plain(textLa), enSource: 'revised-2nd-ed', ...extra,
});

/** The decree's new second reading in place of the edition's (and its responsory, when the decree gives a new one). */
function replaceReading(section: BookSection, blocks: PsalterBlock[], saint: SupplementSaint): PsalterBlock[] {
  const or = saint.officeOfReadings;
  if (!or?.readingLa) return blocks;
  const from = blocks.findIndex((b) => b.type === 'section-heading' && /^LECTIO ALTERA/i.test(b.textLa));
  if (from < 0) return blocks;
  let to = blocks.findIndex((b, i) => i > from && b.type === 'section-heading');
  if (to < 0) to = blocks.length;
  if (or.responsoryLa && /^RESPONSORIUM/i.test(blocks[to]?.textLa ?? '')) {
    to = blocks.findIndex((b, i) => i > to && b.type !== 'responsory' && b.type !== 'section-heading');
    if (to < 0) to = blocks.length;
  }
  const hourKey = blocks[from].hourKey;
  return [...blocks.slice(0, from), ...readingBlocks(saint, hourKey, replacementMaker(section)), ...blocks.slice(to)];
}

/** A new Benedictus or Magnificat antiphon, before the hour's prayer. */
function replaceCanticleAntiphon(section: BookSection, blocks: PsalterBlock[], saint: SupplementSaint, hourKey: 'lauds' | 'vespers'): PsalterBlock[] {
  const h = saint[hourKey];
  if (!h?.antiphonLa) return blocks;
  if (!blocks.some((b) => b.type === 'hour-heading' && b.hourKey === hourKey)) return blocks;
  const kept = blocks.filter((b) => !(b.type === 'gospel-canticle-antiphon' && b.hourKey === hourKey));
  const lastOfHour = kept.reduce((at, b, i) => (b.hourKey === hourKey ? i : at), -1);
  let at = kept.findIndex((b) => b.hourKey === hourKey && (b.type === 'collect' || (b.type === 'section-heading' && /^Oratio/i.test(b.textLa))
    || (b.type === 'rubric' && /^Oratio/i.test(b.textLa))));
  if (at < 0) at = lastOfHour + 1;
  const ant = replacementMaker(section)('gospel-canticle-antiphon', hourKey, h.antiphonLa, h.antiphonEn ?? '',
    { labelLa: hourKey === 'lauds' ? 'Ad Benedictus, ant.' : 'Ad Magnificat, ant.', labelEn: hourKey === 'lauds' ? 'Canticle of Zechariah, ant.' : 'Canticle of Mary, ant.' });
  return [...kept.slice(0, at), ant, ...kept.slice(at)];
}

interface CalendarMove { nameEn: string; from: { month: number; day: number }; to: { month: number; day: number }; authority?: string }

function calendarMoves(): CalendarMove[] {
  const file = path.join(process.cwd(), 'data', 'supplement', 'moves.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) as CalendarMove[] : [];
}

/**
 * Feasts the calendar has moved since the edition (St Jane Frances to 12
 * August; the dioceses of the USA's moves): each office is dated anew, and so
 * filed and printed at its present date, in the volume that has that day.
 */
export function applyCalendarMoves(chapters: BookChapter[], moves = calendarMoves()): void {
  for (const move of moves) for (const chapter of chapters) for (const section of chapter.sections) {
    const date = sectionDate(section);
    if (!date || date.month !== move.from.month || date.day !== move.from.day) continue;
    if (!section.titleEn.startsWith(move.nameEn)) continue;
    section.movedFrom = move.from;
    section.titleEn = section.titleEn.replace(
      `${move.from.day} ${MONTHS_EN[move.from.month - 1]}`, `${move.to.day} ${MONTHS_EN[move.to.month - 1]}`);
  }
  // Saint Jane Frances's office stood among December's saints under «12 August», and the August volume had none.
  for (const move of moves) {
    const [to] = volumesOf(move.to).flatMap((id) => chapters.find((c) => c.id === id) ?? []);
    if (!to) continue;
    for (const chapter of chapters) {
      if (chapter === to || volumesOf(move.to).includes(chapter.id)) continue;
      const moved = chapter.sections.filter((s) => s.movedFrom === move.from);
      chapter.sections = chapter.sections.filter((s) => !moved.includes(s));
      for (const section of moved) insertByDate(to, Object.assign(section, { chapterId: to.id }));
    }
  }
}

interface CalendarRank { nameEn: string; date: string; rankLa: string; rankEn: string; authority?: string }
let ranks: CalendarRank[] | undefined;

/**
 * A feast's rank where the edition's own is wrong or no longer in force
 * (data/supplement/ranks.json). An empty rank is an optional memorial, which
 * the edition leaves without a word.
 */
export function correctedRank(titleEn: string, dateEn: string | undefined): { la: string; en: string } | undefined {
  if (!ranks) {
    const file = path.join(process.cwd(), 'data', 'supplement', 'ranks.json');
    ranks = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf-8')) as CalendarRank[] : [];
  }
  const found = ranks.find((r) => r.date === dateEn && titleEn.toLowerCase().startsWith(r.nameEn.toLowerCase()));
  return found && { la: found.rankLa, en: found.rankEn };
}

/** A moved feast's date as its heading prints it. */
export function movedHeadingDate(section: BookSection): { la: string; en: string } | undefined {
  if (!section.movedFrom) return undefined;
  const date = sectionDate(section);
  return date ? { la: `Die ${date.day} ${MONTHS_LA[date.month - 1]}`, en: `${date.day} ${MONTHS_EN[date.month - 1]}` } : undefined;
}
