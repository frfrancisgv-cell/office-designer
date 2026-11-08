/**
 * Latin Office of Readings texts from the locally extracted Liturgia Horarum.
 *
 * The source is page-indexed rather than date-indexed. Temporal readings use
 * the liturgical week and weekday; the transition versicle belongs to the
 * four-week psalter. This module is the single boundary that translates those
 * two structures into the five variable parts consumed by the office engine.
 *
 * The 38 MB page corpus is deliberately not bundled or duplicated. It is read
 * once on the server and reduced to the pages needed for Office of Readings.
 * If the local extraction is absent, callers receive `null` and retain an
 * explicit corpus-gap rubric.
 */

import fs from 'fs';
import path from 'path';
import { getCommonOccasionCode, type LiturgicalContext } from './calendar-context';
import { officeOfReadingsCommon } from './proper-psalmody';

interface ExtractedLine {
  x0: number;
  size: number;
  text: string;
}

interface ExtractedPage {
  pdf: number;
  tome: number | null;
  page: number | null;
  crumb: string[];
  lines: ExtractedLine[];
}

export interface LatinOfficeReadings {
  versicle?: string;
  readingOne?: string;
  responsoryOne?: string;
  readingTwo?: string;
  responsoryTwo?: string;
  structure?: 'easterVigil';
  introductoryRubric?: string;
  lessons?: Array<{ reading: string; response?: string; prayer?: string }>;
  concludingPrayer?: string;
  sourcePages: number[];
}

const CORPUS = path.join(process.cwd(), 'liturgia-horarum', 'pages.jsonl');
const WEEKDAYS = ['Dom', 'Feria II', 'Feria III', 'Feria IV', 'Feria V', 'Feria VI', 'Sabbato'];
const LATIN_MONTHS = [
  'Ianuarii', 'Februarii', 'Martii', 'Aprilis', 'Maii', 'Iunii',
  'Iulii', 'Augusti', 'Septembris', 'Octobris', 'Novembris', 'Decembris',
];

let pagesCache: ExtractedPage[] | null | undefined;

function pages(): ExtractedPage[] | null {
  if (pagesCache !== undefined) return pagesCache;
  try {
    const text = fs.readFileSync(CORPUS, 'utf8');
    pagesCache = text.split('\n').filter(Boolean).map(line => JSON.parse(line) as ExtractedPage);
  } catch {
    pagesCache = null;
  }
  return pagesCache;
}

function roman(value: number): string {
  const numerals: Array<[number, string]> = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let remaining = value;
  let result = '';
  for (const [amount, numeral] of numerals) {
    while (remaining >= amount) {
      result += numeral;
      remaining -= amount;
    }
  }
  return result;
}

function sameWeekday(crumb: string, weekday: number): boolean {
  if (weekday === 0) return /^(?:Dom|Dominica)(?:\s|$)/i.test(crumb);
  return crumb === WEEKDAYS[weekday];
}

function normalizeSign(text: string): string {
  return text
    .replace(/^(?:∫+V|V∫)\.*\s*/u, '℣. ')
    .replace(/^R∫\s*\.*\s*/u, '℞. ')
    .replace(/^℣\.s(?=\p{Lu})/u, '℣. ')
    // OCR occasionally separates an already-recognized response sign from
    // its stop, and twice inserts a stray lowercase i before the first word.
    // Canonicalize the sign here so every downstream hash and validator sees
    // the same liturgical marker rather than encoding page-extraction noise.
    .replace(/^℞\s*\.\s*i(?=\p{Lu})/u, '℞. ')
    .replace(/^([℣℞])\s*\.\s*/u, '$1. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isVerseNumber(line: ExtractedLine): boolean {
  return line.size < 22 && /^\d+[a-z]?$/.test(line.text.trim());
}

/** Join printed lines, undoing only line-end hyphenation. */
function render(lines: ExtractedLine[], responsory = false): string {
  const out: string[] = [];
  for (const line of lines) {
    if (isVerseNumber(line)) continue;
    const text = normalizeSign(line.text);
    if (!text) continue;

    const startsResponse = /^[℣℞]/u.test(text);
    if (out.length && out[out.length - 1].endsWith('-')) {
      out[out.length - 1] = out[out.length - 1].slice(0, -1) + text;
    } else if (responsory && startsResponse) {
      out.push(`${out.length ? '\n' : ''}${text}`);
    } else {
      out.push(`${out.length ? ' ' : ''}${text}`);
    }
  }
  return out.join('').replace(/\n{3,}/g, '\n\n').trim();
}

function marker(lines: ExtractedLine[], pattern: RegExp, after = 0): number {
  return lines.findIndex((line, index) => index >= after && pattern.test(line.text.trim()));
}

function pagesWith(corpus: ExtractedPage[], required: Array<string | RegExp>): ExtractedPage[] {
  return corpus.filter(page => required.every(wanted => page.crumb.some(crumb =>
    typeof wanted === 'string' ? crumb === wanted : wanted.test(crumb),
  )));
}

function sanctoralDatePages(corpus: ExtractedPage[], context: LiturgicalContext): ExtractedPage[] {
  const date = context.celebrationDate;
  const month = LATIN_MONTHS[date.getUTCMonth()];
  // A handful of sidebars use the locative-looking `novembri` while the rest
  // use `novembris`. Treat that as corpus typography, not as a celebration
  // exception.
  const monthPattern = month === 'Novembris' ? 'Novembr(?:i|is)' : month;
  return pagesWith(corpus, [
    /^(?:Propr\.? de Sanctis|Proprium de Sanctis)$/i,
    new RegExp(`^Die ${date.getUTCDate()} ${monthPattern}$`, 'i'),
  ]);
}

function temporalDayPages(corpus: ExtractedPage[], context: LiturgicalContext): ExtractedPage[] {
  const weekday = context.celebrationDate.getUTCDay();
  const weekdayPattern = weekday === 0 ? /^(?:Dom|Dominica)(?:\s|$)/i : WEEKDAYS[weekday];
  const week = context.seasonWeek ? `Hebd ${roman(context.seasonWeek)}` : '';
  const month = context.celebrationDate.getUTCMonth() + 1;
  const day = context.celebrationDate.getUTCDate();

  switch (context.season) {
    case 'ordinary':
      if (context.key === 'most_holy_trinity') {
        return pagesWith(corpus, [/^Sollemnitates$/i, /Sanctissimae Trinitatis/i]);
      }
      if (context.key === 'most_holy_body_and_blood_of_christ') {
        return pagesWith(corpus, [/^Sollemnitates$/i, /SS\.mi Corporis/i]);
      }
      if (context.key === 'most_sacred_heart_of_jesus') {
        return pagesWith(corpus, [/^Sollemnitates$/i, /Sacratissimi Cordis Iesu/i]);
      }
      if (context.key === 'our_lord_jesus_christ_king_of_the_universe') {
        return pagesWith(corpus, [/^Sollemnitates$/i, /D\. N\. Iesu Christi/i, /universorum regis/i]);
      }
      if (!week || context.rank === 'FEAST' || context.rank === 'SOLEMNITY') return [];
      return pagesWith(corpus, ['Tempus per annum', week, weekdayPattern]);
    case 'advent':
      if (month === 12 && day >= 17) {
        return pagesWith(corpus, ['Tempus Adventus', new RegExp(`^${day} Decembris$`, 'i')]);
      }
      return week ? pagesWith(corpus, ['Tempus Adventus', week, weekdayPattern]) : [];
    case 'lent':
      if (context.key === 'friday_of_the_passion_of_the_lord') {
        return pagesWith(corpus, ['Temp. Quadragesimæ', /Sacruum Triduum/i, /Feria VI in passione/i]);
      }
      if (context.key === 'holy_saturday') {
        return pagesWith(corpus, ['Temp. Quadragesimæ', /Sacruum Triduum/i, 'Sabbato Sancto']);
      }
      if (context.key === 'ash_wednesday') {
        return pagesWith(corpus, ['Temp. Quadragesimæ', 'Cinerum', 'Feria IV']);
      }
      if (context.seasonWeek === 0) {
        return pagesWith(corpus, ['Temp. Quadragesimæ', 'Post cineres', weekdayPattern]);
      }
      if (context.seasonWeek === 6) {
        return pagesWith(corpus, ['Temp. Quadragesimæ', 'Hebd Sancta', weekdayPattern]);
      }
      return week ? pagesWith(corpus, ['Temp. Quadragesimæ', week, weekdayPattern]) : [];
    case 'easter':
      if (context.key === 'easter_sunday') {
        return pagesWith(corpus, ['Tempus paschale', 'Dominica Paschae']);
      }
      if (context.key === 'ascension_of_the_lord') {
        return pagesWith(corpus, [/^Sollemnitates$/i, /Ascensione Domini/i]);
      }
      if (context.key === 'pentecost_sunday') {
        return pagesWith(corpus, [/^Sollemnitates$/i, /Dominica Pentecostes/i]);
      }
      if (context.seasonWeek === 1 || (context.seasonWeek === 2 && weekday === 0)) {
        return pagesWith(corpus, ['Tempus paschale', 'Octavam Paschae', weekdayPattern]);
      }
      return week ? pagesWith(corpus, ['Tempus paschale', week, weekdayPattern]) : [];
    case 'christmas':
      if (context.key === 'epiphany_of_the_lord') {
        return pagesWith(corpus, [/^Sollemnitas$/i, 'Epiphania Domini']);
      }
      if (context.key === 'mary_mother_of_god') {
        return pagesWith(corpus, [/^Sollemnitas$/i, /S\. Dei Genetricis/i]);
      }
      if (context.key === 'nativity_of_the_lord') {
        return pagesWith(corpus, [/^Sollemnitas$/i, /In Nativitate D\.ni/i]);
      }
      if (context.key === 'baptism_of_the_lord') {
        return pagesWith(corpus, ['Tempus Nativitatis', /In Baptismate D\.ni/i]);
      }
      if (context.key === 'holy_family_of_jesus_mary_and_joseph') {
        return pagesWith(corpus, ['Tempus Nativitatis', 'Sanctæ Familiæ']);
      }
      if (/_after_epiphany$/.test(context.key)) {
        const afterEpiphanyDay = weekday === 0
          ? /^Dominica.*post Epiph/i
          : new RegExp(`^${WEEKDAYS[weekday]} post Epiph`, 'i');
        return pagesWith(corpus, ['Tempus Nativitatis', afterEpiphanyDay]);
      }
      if ((month === 12 && day >= 29) || (month === 1 && day >= 2 && day <= 7)) {
        const latinMonth = month === 12 ? 'Decembris' : 'Ianuarii';
        return pagesWith(corpus, ['Tempus Nativitatis', new RegExp(`^${day} ${latinMonth}$`, 'i')])
          .filter(page => !page.crumb.some(crumb => /post Epiph/i.test(crumb)));
      }
      return [];
  }
}

function parseStandardOffice(
  corpus: ExtractedPage[],
  dayPages: ExtractedPage[],
  omitSecond: boolean,
): LatinOfficeReadings | null {
  if (!dayPages.length) return null;

  // A day's final responsory often continues onto the first page whose
  // sidebar has already advanced to tomorrow. Start on the page that prints
  // this day's Office heading, then carry a bounded run of following pages.
  const startPage = dayPages.find(page => page.lines.some(line => /^Ad Officium lect/i.test(line.text)))
    ?? dayPages.find(page => page.lines.some(line => /^LECTIO PRIOR$/i.test(line.text.trim())));
  if (!startPage) return null;
  const selected = corpus.filter(page => page.pdf >= startPage.pdf && page.pdf <= startPage.pdf + 12);

  const allLines = selected.flatMap(page => page.lines);
  const officeStart = marker(allLines, /^Ad Officium lect/i);
  const printedFirstHeading = marker(allLines, /^LECTIO (?:PRIOR|PRIMA)$/, Math.max(0, officeStart + 1));
  // Several Ordinary Sundays omit the literal LECTIO PRIOR label and print
  // the biblical citation immediately after "Ad Officium lectionis".
  const firstReading = printedFirstHeading >= 0 ? printedFirstHeading : officeStart;
  const firstResponsory = marker(allLines, /^RESPONSORIUM\b/, firstReading + 1);
  let secondReading = marker(allLines, /^LECTIO (?:ALTERA|SECUNDA)$/, firstResponsory + 1);
  // A Proper can print a rubric in place of lesson I ("take one from the
  // Office of the Dead") and then print lesson II. It is not a complete
  // office and must be composed with the referenced source instead.
  const delegatedSecond = marker(allLines, /^LECTIO (?:ALTERA|SECUNDA)$/, firstReading + 1);
  if (delegatedSecond >= 0 && delegatedSecond < firstResponsory) return null;
  // Holy Family prints LECTIO PRIOR over both lessons in this edition. Once
  // the first responsory has closed, a second PRIOR can only be lesson II.
  if (secondReading < 0) {
    secondReading = marker(allLines, /^LECTIO (?:PRIOR|PRIMA)$/, firstResponsory + 1);
  }
  const secondResponsory = marker(allLines, /^RESPONSORIUM\b/, secondReading + 1);
  if ([firstReading, firstResponsory, secondReading, secondResponsory].some(index => index < 0)) {
    return null;
  }
  const end = allLines.findIndex((line, index) => index > secondResponsory
    && /^(?:HYMNUS\s+Te Deum|Oratio|Ad Laudes)/i.test(line.text.trim()));

  const result: LatinOfficeReadings = {
    readingOne: render(allLines.slice(firstReading + 1, firstResponsory)),
    responsoryOne: render(allLines.slice(firstResponsory + 1, secondReading), true),
    sourcePages: selected.map(page => page.pdf),
  };

  const versicleLines = allLines.slice(officeStart + 1, firstReading).filter(line => {
    const text = normalizeSign(line.text);
    return /^[℣℞]/u.test(text) && !/Deus, in adiutórium|Dómine, lábia/i.test(text);
  });
  if (versicleLines.length >= 2) result.versicle = render(versicleLines.slice(-2), true);

  // A memorial keeps the temporal biblical reading, but its second reading is
  // hagiographical when one is supplied by the sanctoral. Omit the temporal
  // Father here so the caller can apply that overlay without ever presenting
  // the ferial lesson as the appointed memorial text.
  if (!omitSecond) {
    result.readingTwo = render(allLines.slice(secondReading + 1, secondResponsory));
    result.responsoryTwo = render(allLines.slice(secondResponsory + 1, end < 0 ? undefined : end), true);
  }
  return result;
}

/**
 * Some Commons intentionally contain only lesson I; the Proper supplies
 * lesson II. Parse that printed composition without requiring the Common to
 * pretend it owns a second lesson.
 */
function parseCommonFirstLesson(
  corpus: ExtractedPage[],
  dayPages: ExtractedPage[],
): LatinOfficeReadings | null {
  if (!dayPages.length) return null;
  const startPage = dayPages.find(page => page.lines.some(line => /^Ad Officium lect/i.test(line.text)));
  if (!startPage) return null;
  const selected = corpus.filter(page => page.pdf >= startPage.pdf && page.pdf <= startPage.pdf + 12);
  const lines = selected.flatMap(page => page.lines);
  const officeStart = marker(lines, /^Ad Officium lect/i);
  const firstReading = marker(lines, /^LECTIO (?:PRIOR|PRIMA)$/, officeStart + 1);
  const firstResponsory = marker(lines, /^RESPONSORIUM\b/, firstReading + 1);
  if (firstReading < 0 || firstResponsory < 0) return null;
  const end = lines.findIndex((line, index) => index > firstResponsory
    && /^(?:LECTIO|HYMNUS\s+Te Deum|Oratio|Ad Laudes)/i.test(line.text.trim()));
  const signs = lines.slice(officeStart + 1, firstReading).filter(line => {
    const text = normalizeSign(line.text);
    return /^[℣℞]/u.test(text) && !/Deus, in adiutórium|Dómine, lábia/i.test(text);
  });
  return {
    ...(signs.length >= 2 ? { versicle: render(signs.slice(-2), true) } : {}),
    readingOne: render(lines.slice(firstReading + 1, firstResponsory)),
    responsoryOne: render(lines.slice(firstResponsory + 1, end < 0 ? undefined : end), true),
    sourcePages: selected.map(page => page.pdf),
  };
}

function parseOfficeDeadFirstLesson(
  corpus: ExtractedPage[],
  dayPages: ExtractedPage[],
): LatinOfficeReadings | null {
  if (!dayPages.length) return null;
  const startPage = dayPages.find(page => page.lines.some(line => /^Ad Officium lect/i.test(line.text)));
  if (!startPage) return null;
  const selected = corpus.filter(page => page.pdf >= startPage.pdf && page.pdf <= startPage.pdf + 12);
  const lines = selected.flatMap(page => page.lines);
  const officeStart = marker(lines, /^Ad Officium lect/i);
  const firstReading = marker(lines, /^LECTIO (?:PRIOR|PRIMA)$/, officeStart + 1);
  const firstResponsory = marker(lines, /^RESPONSORIUM\b/, firstReading + 1);
  const alternate = marker(lines, /^Vel alia:/i, firstResponsory + 1);
  if (firstReading < 0 || firstResponsory < 0 || alternate < 0) return null;
  const signs = lines.slice(officeStart + 1, firstReading).filter(line =>
    /^[℣℞]/u.test(normalizeSign(line.text)),
  );
  return {
    ...(signs.length >= 2 ? { versicle: render(signs.slice(-2), true) } : {}),
    readingOne: render(lines.slice(firstReading + 1, firstResponsory)),
    responsoryOne: render(lines.slice(firstResponsory + 1, alternate), true),
    sourcePages: selected.map(page => page.pdf),
  };
}

function temporalReadings(context: LiturgicalContext): LatinOfficeReadings | null {
  const corpus = pages();
  if (!corpus) return null;
  if (context.key === 'easter_sunday') {
    const dayPages = temporalDayPages(corpus, context);
    const startPage = dayPages.find(page => page.lines.some(line => /^Ad Officium lect/i.test(line.text)));
    if (!startPage) return null;
    const selected = corpus.filter(page => page.pdf >= startPage.pdf && page.pdf <= startPage.pdf + 7);
    const lines = selected.flatMap(page => page.lines);
    const officeStart = marker(lines, /^Ad Officium lect/i);
    const lessonStarts = [
      marker(lines, /^LECTIO PRIMA$/, officeStart + 1),
      marker(lines, /^LECTIO SECUNDA$/, officeStart + 1),
      marker(lines, /^LECTIO TERTIA$/, officeStart + 1),
      marker(lines, /^LECTIO QUARTA$/, officeStart + 1),
    ];
    const teDeum = marker(lines, /^HYMNUS\s+Te Deum/i, lessonStarts[3] + 1);
    if (lessonStarts.some(index => index < 0) || teDeum < 0) return null;
    const lessons = lessonStarts.map((start, index) => {
      const end = index < 3 ? lessonStarts[index + 1] : teDeum;
      const response = marker(lines, /^Ant\./i, start + 1);
      const prayer = marker(lines, /^Oratio$/i, start + 1);
      const responseInLesson = response >= 0 && response < end ? response : -1;
      const prayerInLesson = prayer >= 0 && prayer < end ? prayer : -1;
      const readingEnd = responseInLesson >= 0
        ? responseInLesson
        : prayerInLesson >= 0 ? prayerInLesson : end;
      return {
        reading: render(lines.slice(start + 1, readingEnd)),
        ...(responseInLesson >= 0 ? {
          response: render(lines.slice(responseInLesson, prayerInLesson >= 0 ? prayerInLesson : end)),
        } : {}),
        ...(prayerInLesson >= 0 ? { prayer: render(lines.slice(prayerInLesson + 1, end)) } : {}),
      };
    });
    const finalPrayer = marker(lines, /^Oratio$/i, teDeum + 1);
    const invitatory = marker(lines, /^Ad Invitatorium$/i, finalPrayer + 1);
    return {
      structure: 'easterVigil',
      introductoryRubric: render(lines.slice(officeStart + 1, lessonStarts[0])),
      lessons,
      ...(finalPrayer >= 0 ? {
        concludingPrayer: render(lines.slice(finalPrayer + 1, invitatory >= 0 ? invitatory : undefined)),
      } : {}),
      sourcePages: selected.map(page => page.pdf),
    };
  }
  return parseStandardOffice(
    corpus,
    temporalDayPages(corpus, context),
    context.rank === 'MEMORIAL',
  );
}

function psalterVersicle(context: LiturgicalContext): string | undefined {
  const corpus = pages();
  if (!corpus) return undefined;
  const week = `Hebd ${roman(context.psalterWeek)}`;
  const weekday = context.celebrationDate.getUTCDay();

  // Tomes III and IV print the actual transition versicle where the first two
  // tomes merely say "Versus ... ut in Proprio". Prefer III, then IV.
  for (const tome of [3, 4]) {
    const officePages = corpus.filter(page => page.tome === tome
        && page.crumb.includes('Psalterium')
        && page.crumb.includes(week)
        && page.crumb.some(crumb => sameWeekday(crumb, weekday))
        && page.crumb.some(crumb => /Off.*Lectionis/i.test(crumb)));
    if (!officePages.length) continue;
    // The final antiphon and versicle can cross onto the first page whose
    // sidebar already says Lauds. Include that one boundary page, but stop at
    // the printed Lauds heading so its opening is never mistaken for ours.
    const firstPdf = Math.min(...officePages.map(page => page.pdf));
    const lastPdf = Math.max(...officePages.map(page => page.pdf));
    const lines = corpus
      .filter(page => page.tome === tome && page.pdf >= firstPdf && page.pdf <= lastPdf + 1)
      .flatMap(page => page.lines);
    const lauds = lines.findIndex(line => /^Ad Laudes matutinas$/i.test(line.text.trim()));
    const officeLines = lauds < 0 ? lines : lines.slice(0, lauds);
    const signs = officeLines.filter(line => {
      const text = normalizeSign(line.text);
      return /^[℣℞]/u.test(text) && !/Deus, in adiutórium|Dómine, lábia/i.test(text);
    });
    if (signs.length >= 2) return render(signs.slice(-2), true);
  }
  return undefined;
}

/**
 * A memorial retains the temporal first lesson and replaces lesson II with
 * the saint's hagiographical proper. Select only the primary `Die N mensis`
 * entry; an `Eodem Die` alternative is a different saint and must never be
 * concatenated onto the selected celebration.
 */
function sanctoralSecondReading(context: LiturgicalContext): LatinOfficeReadings | null {
  if (!context.isSanctoral) return null;
  const corpus = pages();
  if (!corpus) return null;
  const dayPages = sanctoralDatePages(corpus, context);
  const startPage = dayPages.find(page => page.lines.some(line =>
    /^LECTIO (?:ALTERA|SECUNDA)$/i.test(line.text.trim()),
  )) ?? dayPages.find(page => {
    if (!page.crumb.some(crumb => /Off.*Lectionis/i.test(crumb))) return false;
    const heading = marker(page.lines, /^Ad Officium lect/i);
    const brief = marker(page.lines, /^LECTIO BREVIS$/i);
    return heading >= 0 && brief > heading;
  });
  if (!startPage) return null;

  const selected = corpus.filter(page => page.pdf >= startPage.pdf && page.pdf <= startPage.pdf + 8);
  const lines = selected.flatMap(page => page.lines);
  // One printed sanctoral entry (Basil and Gregory) labels its patristic
  // Office lesson `LECTIO BREVIS`; the Office breadcrumb and its position
  // make clear that it is the memorial's replacement lesson II.
  const reading = marker(lines, /^LECTIO (?:ALTERA|SECUNDA|BREVIS)$/i);
  const responsory = marker(lines, /^RESPONSORIUM\b/i, reading + 1);
  if (reading < 0 || responsory < 0) return null;
  const end = lines.findIndex((line, index) => index > responsory
    && /^(?:Oratio|HYMNUS\s+Te Deum|Ad Laudes|Ad Vesperas|LECTIO)/i.test(line.text.trim()));
  return {
    readingTwo: render(lines.slice(reading + 1, responsory)),
    responsoryTwo: render(lines.slice(responsory + 1, end < 0 ? undefined : end), true),
    sourcePages: selected.map(page => page.pdf),
  };
}

function sanctoralFullReadings(context: LiturgicalContext): LatinOfficeReadings | null {
  if (!context.isSanctoral || (context.rank !== 'FEAST' && context.rank !== 'SOLEMNITY')) return null;
  const corpus = pages();
  if (!corpus) return null;
  return parseStandardOffice(corpus, sanctoralDatePages(corpus, context), false);
}

type ReadingCommon =
  | 'dedication' | 'dead' | 'bvm' | 'apostles' | 'severalMartyrs' | 'oneMartyr'
  | 'pastors' | 'doctors' | 'virgins' | 'holyMen' | 'holyWomen';

/** Proper rubrics that name a Common even when calendar metadata does not. */
const READING_COMMON_BY_PROPER_KEY: Partial<Record<string, ReadingCommon>> = {
  commemoration_of_all_the_faithful_departed: 'dead',
  mary_magdalene: 'holyWomen',
  nativity_of_the_blessed_virgin_mary: 'bvm',
  our_lady_of_guadalupe: 'bvm',
  visitation_of_mary: 'bvm',
};

function readingCommon(context: LiturgicalContext): ReadingCommon | null {
  const properCommon = READING_COMMON_BY_PROPER_KEY[context.key];
  if (properCommon) return properCommon;
  if (context.key === 'dedication_of_the_lateran_basilica') return 'dedication';
  const code = getCommonOccasionCode(context);
  switch (code) {
    case 'Ap': return 'apostles';
    case 'BMV': return 'bvm';
    case 'PlM': return 'severalMartyrs';
    case 'UnM': return 'oneMartyr';
    case 'Doct': return 'doctors';
    case 'Past': return 'pastors';
    case 'Virg': return 'virgins';
    case 'Mul': return 'holyWomen';
  }
  const psalmodyCommon = officeOfReadingsCommon(context);
  return psalmodyCommon === 'holyMen' || psalmodyCommon === 'holyWomen'
    ? psalmodyCommon
    : null;
}

function commonFullReadings(context: LiturgicalContext): LatinOfficeReadings | null {
  if (context.rank !== 'FEAST' && context.rank !== 'SOLEMNITY') return null;
  const corpus = pages();
  if (!corpus) return null;
  const common = readingCommon(context);
  if (!common) return null;
  const crumbs: Record<ReadingCommon, Array<string | RegExp>> = {
    dedication: ['Commune', 'Dedicationis', 'ecclesiae'],
    dead: ['Officium', 'defunctorum'],
    bvm: ['Commune', 'B. Mariae Virginis'],
    apostles: ['Commune', 'Apostulorum'],
    severalMartyrs: ['Commune', 'Plurimorum', 'Martyrum'],
    oneMartyr: ['Commune', 'unius martyris'],
    pastors: ['Commune', 'Pastorum'],
    doctors: ['Commune', 'Doctorum'],
    virgins: ['Commune', 'Virginum'],
    holyMen: ['Commune', 'sanctorum', 'virorum'],
    holyWomen: ['Commune', 'sanctarum', 'mulierum'],
  };
  const commonPages = pagesWith(corpus, crumbs[common]);
  if (common === 'dead') return parseOfficeDeadFirstLesson(corpus, commonPages);
  return parseStandardOffice(corpus, commonPages, false)
    ?? parseCommonFirstLesson(corpus, commonPages);
}

/** Resolve the source-backed Latin parts currently covered by the corpus. */
export function getLatinOfficeReadings(context: LiturgicalContext): LatinOfficeReadings | null {
  const temporal = temporalReadings(context);
  const sanctoralFull = sanctoralFullReadings(context);
  const sanctoral = sanctoralSecondReading(context);
  const commonFull = commonFullReadings(context);
  // Feasts and solemnities may print both lessons in the Proper, or direct the
  // first lesson to a Common and print only their hagiographical second lesson.
  // Memorials, by contrast, retain the temporal first lesson.
  const base = sanctoralFull ?? commonFull ?? temporal;
  const versicle = base?.versicle ?? commonFull?.versicle
    ?? (context.season === 'ordinary' && context.rank !== 'FEAST' && context.rank !== 'SOLEMNITY'
      ? psalterVersicle(context)
      : undefined);
  if (!base && !sanctoral && !versicle) return null;
  return {
    ...(base ?? { sourcePages: [] }),
    ...(sanctoral?.readingTwo ? { readingTwo: sanctoral.readingTwo } : {}),
    ...(sanctoral?.responsoryTwo ? { responsoryTwo: sanctoral.responsoryTwo } : {}),
    sourcePages: [
      ...(base?.sourcePages ?? []),
      ...(sanctoral?.sourcePages ?? []),
    ],
    ...(versicle ? { versicle } : {}),
  };
}

/** Test hook: allow fixtures to replace a previously absent/present corpus. */
export function resetLatinOfficeReadingsCache(): void {
  pagesCache = undefined;
}
