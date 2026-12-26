import type {
  BookChapter,
  BookEditionPreset,
  BookPart,
  BookPartId,
  BookPartOrder,
  BookSection,
  HourFilterKey,
  PsalterBookSettings,
} from './types';
import { BOOK_AREA_LANGUAGES, DEFAULT_PSALTER_SETTINGS } from './types';

const SEASONS_FIRST: BookPartId[] = [
  'praenotanda', 'ordinarium', 'proprium-de-tempore', 'psalterium', 'completorium',
  'complementaris', 'proprium-de-sanctis', 'communia-et-appendix', 'appendix-tonorum',
];

/**
 * Section ids (given in catalog order) in the order of the book's parts; a
 * part's own sections keep their order.
 */
export function orderBookSectionIds(
  ids: string[],
  partOf: (id: string) => BookPartId | undefined,
  order: BookPartOrder = 'liturgia-horarum',
  dateOf?: (id: string) => { month: number; day: number; feast?: string; hour?: number } | undefined,
): string[] {
  if (order !== 'seasons-first') return ids;
  const rank = (id: string) => {
    const at = SEASONS_FIRST.indexOf(partOf(id) as BookPartId);
    return at < 0 ? SEASONS_FIRST.length : at;
  };
  // One volume's Proper of Saints runs through the year, January to December.
  const day = (id: string) => {
    if (partOf(id) !== 'proprium-de-sanctis') return 0;
    const date = dateOf?.(id);
    return date ? date.month * 100 + date.day : 0;
  };
  // A feast's Hours stand together, in the order of the Hours, where the feast first comes.
  const feastAt = new Map<string, number>();
  const feast = (id: string, i: number) => {
    const key = partOf(id) === 'proprium-de-sanctis' ? dateOf?.(id)?.feast : undefined;
    if (key === undefined) return i;
    if (!feastAt.has(key)) feastAt.set(key, i);
    return feastAt.get(key)!;
  };
  const hour = (id: string) => (partOf(id) === 'proprium-de-sanctis' ? dateOf?.(id)?.hour ?? 0 : 0);
  // An Hour's seasonal form (Advent, Lent, Eastertide: the first two volumes) follows its per annum form.
  const form = (id: string) => (/^sanctis-tome-[12]-/.test(id) ? 1 : 0);
  const placed = ids.map((id, i) => ({ id, i, at: feast(id, i), hour: hour(id), form: form(id) }));
  // Within one volume a feast keeps the source's order: a section that ends before its first Hour is
  // titled «Lauds», so Saint Vincent Ferrer's title and life came after his whole office.
  const volume = (id: string) => /^sanctis-tome-\d-/.exec(id)?.[0];
  for (let k = placed.length - 2; k >= 0; k--) {
    const [here, next] = [placed[k], placed[k + 1]];
    if (volume(here.id) && volume(here.id) === volume(next.id) && here.at === next.at && here.hour > next.hour) here.hour = next.hour;
  }
  return placed
    .sort((a, b) => rank(a.id) - rank(b.id) || day(a.id) - day(b.id) || a.at - b.at || a.hour - b.hour || a.form - b.form || a.i - b.i).map(x => x.id);
}

/**
 * Returns the canonical non-overlapping section IDs for a chapter
 * (selecting `-all` composite sections instead of duplicating both `-all` and individual hour/day sub-slices).
 */
export function getCanonicalChapterSectionIds(chapter: BookChapter): string[] {
  if (chapter.id === 'ordinarium-main') return ['ordinarium-all'];
  if (chapter.id === 'completorium-hebdomada') return ['completorium-all'];
  if (chapter.id === 'complementaris-main') return ['complementaris-all'];
  if (chapter.id.startsWith('psalterium-w')) {
    return chapter.sections.filter((s) => s.id.endsWith('-all')).map((s) => s.id);
  }
  return chapter.sections.map((s) => s.id);
}

/**
 * Returns the canonical non-overlapping section IDs for a book part.
 */
export function getCanonicalPartSectionIds(part: BookPart): string[] {
  return part.chapters.flatMap((ch) => getCanonicalChapterSectionIds(ch));
}

/**
 * Updates a set of selected section IDs while preventing simultaneous inclusion
 * of a composite `-all` section and its individual hour/day sub-slices.
 */
export function applySectionSelectionChange(
  currentIds: Iterable<string>,
  targetIds: string[],
  included: boolean
): Set<string> {
  const next = new Set(currentIds);
  if (!included) {
    for (const id of targetIds) {
      next.delete(id);
    }
    return next;
  }

  for (const id of targetIds) {
    next.add(id);
    if (id === 'ordinarium-all') {
      for (const s of next) {
        if (s.startsWith('ordinarium-') && s !== 'ordinarium-all') next.delete(s);
      }
    } else if (id.startsWith('ordinarium-')) {
      next.delete('ordinarium-all');
    } else if (id === 'completorium-all') {
      for (const s of next) {
        if (s.startsWith('completorium-') && s !== 'completorium-all') next.delete(s);
      }
    } else if (id.startsWith('completorium-')) {
      next.delete('completorium-all');
    } else if (id === 'complementaris-all') {
      for (const s of next) {
        if (s.startsWith('complementaris-') && s !== 'complementaris-all') next.delete(s);
      }
    } else if (id.startsWith('complementaris-')) {
      next.delete('complementaris-all');
    } else {
      const fullDayMatch = id.match(/^(psalterium-w[1-4]-d[0-6])-all$/);
      if (fullDayMatch) {
        const prefix = `${fullDayMatch[1]}-`;
        for (const s of next) {
          if (s.startsWith(prefix) && s !== id) next.delete(s);
        }
      } else {
        const hourSliceMatch = id.match(/^(psalterium-w[1-4]-d[0-6])-(?!all$).+$/);
        if (hourSliceMatch) {
          next.delete(`${hourSliceMatch[1]}-all`);
        }
      }
    }
  }
  return next;
}

/**
 * Estimates the printed page count for a section, accounting for seasonal historical psalms
 * and enabled Hour filters on multi-hour sections.
 */
export function estimateSectionPageCount(
  sec: BookSection,
  enabledHours?: Record<HourFilterKey, boolean>,
  includeSeasonalHistoricalPsalms = true
): number {
  const baseSpan = Math.max(1, (sec.pageEnd || 1) - (sec.pageStart || 1) + 1);
  const readingsEnabled = !enabledHours || enabledHours.readings !== false;
  const seasonalSpan =
    includeSeasonalHistoricalPsalms && readingsEnabled
      ? sec.seasonalInsertions?.reduce(
          (acc, ins) => acc + Math.max(0, ins.pdfEnd - ins.pdfStart + 1),
          0
        ) || 0
      : 0;

  if (!enabledHours) {
    return baseSpan + seasonalSpan;
  }

  const allHoursOn =
    enabledHours.vespers1 !== false &&
    enabledHours.invitatory !== false &&
    enabledHours.readings !== false &&
    enabledHours.lauds !== false &&
    enabledHours.daytime !== false &&
    enabledHours.vespers2 !== false &&
    enabledHours.compline !== false;

  if (allHoursOn) {
    return baseSpan + seasonalSpan;
  }

  const isMultiHourOfficeSection =
    (sec.partId === 'psalterium' && sec.id.endsWith('-all')) ||
    sec.id === 'ordinarium-all' ||
    sec.partId === 'proprium-de-tempore' ||
    sec.partId === 'proprium-de-sanctis' ||
    sec.partId === 'communia-et-appendix';

  if (!isMultiHourOfficeSection) {
    return baseSpan + seasonalSpan;
  }

  let weight = 0;
  if (enabledHours.invitatory !== false) weight += 0.04;
  if (enabledHours.readings !== false) weight += 0.36;
  if (enabledHours.lauds !== false) weight += 0.24;
  if (enabledHours.daytime !== false) weight += 0.18;
  if (enabledHours.vespers1 !== false || enabledHours.vespers2 !== false) weight += 0.18;

  if (weight <= 0) return 1;
  return Math.max(1, Math.round(baseSpan * weight)) + seasonalSpan;
}

export const ALL_HOURS_ENABLED: Record<HourFilterKey, boolean> = {
  vespers1: true,
  invitatory: true,
  readings: true,
  lauds: true,
  daytime: true,
  vespers2: true,
  compline: true,
};

export const DIURNALE_HOURS_ENABLED: Record<HourFilterKey, boolean> = {
  vespers1: true,
  invitatory: true,
  readings: false,
  lauds: true,
  daytime: true,
  vespers2: true,
  compline: true,
};

export const MAJOR_HOURS_ENABLED: Record<HourFilterKey, boolean> = {
  vespers1: true,
  invitatory: true,
  readings: false,
  lauds: true,
  daytime: false,
  vespers2: true,
  compline: true,
};

export const READINGS_DAYTIME_ENABLED: Record<HourFilterKey, boolean> = {
  vespers1: false,
  invitatory: false,
  readings: true,
  lauds: false,
  daytime: true,
  vespers2: false,
  compline: false,
};

/**
 * Builds the standard Roman Rite liturgical book edition presets from the catalog:
 * - Four-Week Psalter (Psalterium)
 * - Diurnale (Horæ Diurnæ / Day Hours — omits Office of Readings)
 * - Lauds, Vespers & Compline (Morning, Evening & Night Prayer)
 * - Night Prayer (Completorium)
 * - Liturgia Horarum Volumes I–IV (Advent & Christmas, Lent & Easter, Ordinary Time I–XVII, Ordinary Time XVIII–XXXIV)
 */
export function buildBookEditionPresets(catalog: BookPart[]): BookEditionPreset[] {
  const psalterPart = catalog.find((p) => p.id === 'psalterium');
  const psalterFullDayIds = psalterPart
    ? psalterPart.chapters.flatMap((ch) =>
        ch.sections.filter((s) => s.id.endsWith('-all')).map((s) => s.id)
      )
    : [];

  const corePsalterIds = [
    'praenotanda-frontispiece',
    'ordinarium-all',
    'psalterium-intro-norma',
    ...psalterFullDayIds,
    'completorium-all',
    'complementaris-all',
    'appendix-tonorum-all',
  ];

  const majorHoursPsalterIds = [
    'praenotanda-frontispiece',
    'ordinarium-all',
    'psalterium-intro-norma',
    ...psalterFullDayIds,
    'completorium-all',
    'appendix-tonorum-all',
  ];

  const praenotandaPart = catalog.find((p) => p.id === 'praenotanda');
  const allPraenotandaIds = praenotandaPart
    ? getCanonicalPartSectionIds(praenotandaPart)
    : ['praenotanda-frontispiece'];
  const calendarPraenotandaIds = [
    'praenotanda-frontispiece',
    'praenotanda-liturgical-days',
    'praenotanda-historical-tables',
    'praenotanda-sunday-letter',
    'praenotanda-calendarium',
  ];

  const temporePart = catalog.find((p) => p.id === 'proprium-de-tempore');
  const getSeasonChapterIds = (chapterIds: string[]) =>
    temporePart
      ? temporePart.chapters
          .filter((ch) => chapterIds.includes(ch.id))
          .flatMap((ch) => ch.sections.map((s) => s.id))
      : [];

  const sanctisPart = catalog.find((p) => p.id === 'proprium-de-sanctis');
  const getSanctisTomeIds = (tome: 1 | 2 | 3 | 4) =>
    sanctisPart
      ? sanctisPart.chapters
          .filter((ch) => ch.id === `sanctis-tome-${tome}`)
          .flatMap((ch) => ch.sections.map((s) => s.id))
      : [];

  const communiaPart = catalog.find((p) => p.id === 'communia-et-appendix');
  // Each volume ends with the vigils of its own seasons and saints; a book of the whole year has the
  // third volume's, and from the others only what is their own (the Commons and formulas are the same in all four).
  const communiaIds = communiaPart ? getCanonicalPartSectionIds(communiaPart) : [];
  const allCommuniaIds = communiaIds.filter((id) => !/^appendix-vigiliae-\d$/.test(id));
  const communiaIdsOfTome = (tome: 1 | 2 | 3 | 4) =>
    communiaIds.filter((id) => !id.startsWith('appendix-vigiliae') || id === (tome === 3 ? 'appendix-vigiliae' : `appendix-vigiliae-${tome}`));
  const allTemporeIds = temporePart ? getCanonicalPartSectionIds(temporePart) : [];
  // The Liturgia Horarum's four volumes repeat each other's saints where their
  // seasons meet: a book takes each office once, and the seasonal forms too.
  const allSanctisIds = (() => {
    if (!sanctisPart) return [];
    const repeats = new Set(sanctisPart.chapters.flatMap((ch) => ch.sections.filter((s) => s.repeats).map((s) => s.id)));
    return getCanonicalPartSectionIds(sanctisPart).filter((id) => !repeats.has(id));
  })();

  return [
    {
      id: 'psalter-full',
      category: 'psalter',
      titleEn: 'Four-Week Psalter',
      titleLa: 'Psalterium',
      description: 'Ordinary, Four-Week Psalter (All Hours), Compline & Complementary Psalmody',
      bookTitle: 'The Divine Office: Four-Week Psalter',
      bookSubtitle: 'According to the Roman Rite (New Revised Edition & Liturgia Horarum)',
      sectionIds: corePsalterIds,
      enabledHours: { ...ALL_HOURS_ENABLED },
    },
    {
      id: 'diurnale',
      category: 'psalter',
      titleEn: 'Diurnale (Day Hours)',
      titleLa: 'Horæ Diurnæ',
      description: 'Invitatory, Lauds, Daytime Prayer, Vespers & Compline (omits Office of Readings)',
      bookTitle: 'Diurnale Romanum: The Day Hours',
      bookSubtitle: 'Four-Week Psalter for Lauds, Daytime Prayer, Vespers & Compline',
      sectionIds: corePsalterIds,
      enabledHours: { ...DIURNALE_HOURS_ENABLED },
    },
    {
      id: 'lauds-vespers-compline',
      category: 'psalter',
      titleEn: 'Lauds, Vespers & Compline',
      titleLa: 'Laudes, Vesperæ & Completorium',
      description: 'Lauds, Vespers & Compline across the Four-Week Psalter',
      bookTitle: 'Lauds, Vespers & Compline',
      bookSubtitle: 'Lauds, Vespers & Compline from the Four-Week Psalter',
      sectionIds: majorHoursPsalterIds,
      enabledHours: { ...MAJOR_HOURS_ENABLED },
    },
    {
      id: 'major-hours-complete',
      category: 'complete',
      titleEn: 'Lauds, Vespers & Compline — Complete',
      titleLa: 'Laudes, Vesperæ & Completorium per totum annum',
      description: 'The whole year in one book, in the Mundelein order: Ordinary, Proper of Seasons, Psalter, Compline, Saints, Commons & Office for the Dead',
      bookTitle: 'The Divine Office: Lauds, Vespers & Compline',
      bookSubtitle: 'Lauds, Vespers & Compline for the Whole Year (Liturgia Horarum)',
      sectionIds: [
        ...allPraenotandaIds,
        'ordinarium-all',
        ...allTemporeIds,
        'psalterium-intro-norma',
        ...psalterFullDayIds,
        'completorium-all',
        ...allSanctisIds,
        ...allCommuniaIds,
        'appendix-tonorum-all',
      ],
      enabledHours: { ...MAJOR_HOURS_ENABLED },
      partOrder: 'seasons-first',
      compactLayout: true,
    },
    {
      id: 'readings-daytime',
      category: 'complete',
      titleEn: 'Office of Readings & Daytime Prayer',
      titleLa: 'Officium lectionis & Hora media',
      description: 'Companion volume: the Office of Readings and Daytime Prayer for the whole year, with Complementary Psalmody',
      bookTitle: 'The Divine Office: Office of Readings & Daytime Prayer',
      bookSubtitle: 'Companion to Lauds, Vespers & Compline (Liturgia Horarum)',
      sectionIds: [
        'praenotanda-frontispiece',
        'ordinarium-all',
        ...allTemporeIds,
        'psalterium-intro-norma',
        ...psalterFullDayIds,
        'complementaris-all',
        ...allSanctisIds,
        ...allCommuniaIds,
        'appendix-tonorum-all',
      ],
      enabledHours: { ...READINGS_DAYTIME_ENABLED },
      partOrder: 'seasons-first',
      compactLayout: true,
    },
    {
      id: 'lauds-vespers-compline-selective',
      category: 'complete',
      titleEn: 'Lauds, Vespers & Compline — Selectively bilingual',
      titleLa: 'Laudes, Vesperæ & Completorium — bilingue selectivum',
      description: 'Major Hours with Latin as the base language and selected places bilingual',
      bookTitle: 'Lauds, Vespers & Compline',
      bookSubtitle: 'Selectively bilingual edition',
      sectionIds: [...allPraenotandaIds, 'ordinarium-all', ...allTemporeIds, 'psalterium-intro-norma', ...psalterFullDayIds, 'completorium-all', ...allSanctisIds, ...allCommuniaIds, 'appendix-tonorum-all'],
      enabledHours: { ...MAJOR_HOURS_ENABLED },
      partOrder: 'seasons-first',
      compactLayout: true,
      settings: {
        areaLanguages: {
          ...BOOK_AREA_LANGUAGES,
          headings: 'en', rubrics: 'en', ordinarium: 'la', invitatory: 'la', hymns: 'la',
          antiphons: 'la', 'psalm-headings': 'en', psalmody: 'la', 'gospel-canticles': 'la',
          readings: 'en', responsories: 'la', preces: 'en', collects: 'en', 'front-matter': 'en',
        },
        selectiveBilingual: { enabled: true, mode: 'bilingual-side-by-side', sundays: true, solemnities: true, compline: true, ordinary: true, antiphons: true, ntCanticlesAtVespers: true, hymns: 'sundays-and-seasons', headingsAndRubrics: false, intercessions: false, frontMatter: false },
      },
    },
    {
      // What Fr. John-James asked for, 21 December 2026: an English choir book,
      // both languages only where a community sings Latin too, English hymns to
      // the Gregorian melodies, one ending for each mode.
      id: 'english-choir-selective',
      category: 'complete',
      titleEn: 'English Choir Book — Latin in chosen places',
      titleLa: 'Liber Chori Anglicus — locis electis bilinguis',
      description: 'The Day Hours in English; both languages on Sundays, at Compline, in the Ordinary, the antiphons and the New Testament canticles. Hymns sung in English to their Gregorian melodies. For Fr. John-James',
      bookTitle: 'The Day Hours for Choir',
      bookSubtitle: 'English, with Latin in Chosen Places',
      sectionIds: [...allPraenotandaIds, 'ordinarium-all', ...allTemporeIds, 'psalterium-intro-norma', ...psalterFullDayIds, 'completorium-all', 'complementaris-all', ...allSanctisIds, ...allCommuniaIds, 'appendix-tonorum-all'],
      enabledHours: { ...DIURNALE_HOURS_ENABLED },
      partOrder: 'seasons-first',
      compactLayout: true,
      settings: {
        areaLanguages: Object.fromEntries(Object.keys(BOOK_AREA_LANGUAGES).map((key) => [key, 'en'])) as typeof BOOK_AREA_LANGUAGES,
        selectiveBilingual: { enabled: true, mode: 'bilingual-side-by-side', sundays: true, solemnities: true, compline: true, ordinary: true, antiphons: true, ntCanticlesAtVespers: true, hymns: 'sundays-and-seasons', headingsAndRubrics: false, intercessions: false, frontMatter: false },
        englishPointingStyle: 'philip-thomas',
        englishHymns: 'sung-always',
        oneEndingPerMode: true,
      },
    },
    {
      id: 'psalter-choir-psalmody',
      category: 'psalter',
      titleEn: 'Psalter for choir — psalms and canticles',
      titleLa: 'Psalterium chori — psalmi et cantica',
      description: 'Four-week psalter and Proper of Seasons antiphons, limited to psalmody',
      bookTitle: 'Psalter for Choir',
      bookSubtitle: 'Psalms and Canticles',
      sectionIds: ['praenotanda-frontispiece', 'ordinarium-all', 'psalterium-intro-norma', ...psalterFullDayIds, ...allTemporeIds, 'completorium-all', 'complementaris-all', 'appendix-tonorum-all'],
      enabledHours: { ...ALL_HOURS_ENABLED },
      settings: { contentScope: 'psalmody', includeResponsories: false },
    },
    {
      id: 'compline',
      category: 'psalter',
      titleEn: 'Compline',
      titleLa: 'Ad Completorium',
      description: 'Ordinary of Compline, Seven-Day Compline Cycle & Marian Antiphons',
      bookTitle: 'Compline',
      bookSubtitle: 'According to the Roman Rite (Liturgy of the Hours)',
      sectionIds: ['praenotanda-frontispiece', 'ordinarium-completorium', 'completorium-all', 'appendix-tonorum-all'],
      enabledHours: { vespers1: false, invitatory: false, readings: false, lauds: false, daytime: false, vespers2: false, compline: true },
    },
    {
      id: 'philip-thomas-english',
      category: 'psalter',
      titleEn: 'English Psalter — Br. Philip-Thomas’s pointing',
      titleLa: 'Psalterium Anglicum — punctatio fr. Philippi Thomæ',
      description: 'The Four-Week Psalter in English, its psalms pointed to Br. Philip-Thomas\'s tones (2025)',
      bookTitle: 'English Psalter — Br. Philip-Thomas’s pointing',
      bookSubtitle: 'Four-Week Psalter',
      sectionIds: corePsalterIds,
      enabledHours: { ...ALL_HOURS_ENABLED },
      // Only his way of pointing the tones comes from Br. Philip-Thomas's
      // psalter; the book is ours, like the other English editions.
      settings: {
        englishPointingStyle: 'philip-thomas',
        // Its hymns are sung in English, rhymed, under their notes, as in Fr. John-James's edition.
        englishHymns: 'sung',
        areaLanguages: Object.fromEntries(Object.keys(BOOK_AREA_LANGUAGES).map((key) => [key, 'en'])) as typeof BOOK_AREA_LANGUAGES,
      },
    },
    {
      id: 'volume-1',
      category: 'volumes',
      titleEn: 'Vol. I — Advent & Christmas',
      titleLa: 'Tomus I: Adventus & Nativitatis',
      description: 'General Instruction, Calendar, Ordinary, Psalter, Advent & Christmas, Saints (Nov.–Jan.) & Commons',
      bookTitle: 'The Liturgy of the Hours — Volume I',
      bookSubtitle: 'Season of Advent and Christmas Time',
      sectionIds: [
        ...allPraenotandaIds,
        'ordinarium-all',
        'psalterium-intro-norma',
        ...psalterFullDayIds,
        'completorium-all',
        'complementaris-all',
        ...getSeasonChapterIds(['tempore-adventus', 'tempore-nativitatis']),
        ...getSanctisTomeIds(1),
        ...communiaIdsOfTome(1),
        'appendix-tonorum-all',
      ],
      enabledHours: { ...ALL_HOURS_ENABLED },
    },
    {
      id: 'volume-2',
      category: 'volumes',
      titleEn: 'Vol. II — Lent & Easter',
      titleLa: 'Tomus II: Quadragesimæ & Paschale',
      description: 'Calendar, Ordinary, Psalter, Lent, Paschal Triduum & Easter, Saints (Feb.–June) & Commons',
      bookTitle: 'The Liturgy of the Hours — Volume II',
      bookSubtitle: 'Season of Lent, Sacred Paschal Triduum, and Easter Time',
      sectionIds: [
        ...calendarPraenotandaIds,
        'ordinarium-all',
        'psalterium-intro-norma',
        ...psalterFullDayIds,
        'completorium-all',
        'complementaris-all',
        ...getSeasonChapterIds(['tempore-quadragesimae', 'tempore-paschali']),
        ...getSanctisTomeIds(2),
        ...communiaIdsOfTome(2),
        'appendix-tonorum-all',
      ],
      enabledHours: { ...ALL_HOURS_ENABLED },
    },
    {
      id: 'volume-3',
      category: 'volumes',
      titleEn: 'Vol. III — Ordinary Time I–XVII',
      titleLa: 'Tomus III: Per Annum I–XVII',
      description: 'Calendar, Ordinary, Psalter, Ordinary Time Weeks I–XVII, Saints (Jan.–Aug.) & Commons',
      bookTitle: 'The Liturgy of the Hours — Volume III',
      bookSubtitle: 'Ordinary Time (Weeks I–XVII)',
      sectionIds: [
        ...calendarPraenotandaIds,
        'ordinarium-all',
        'psalterium-intro-norma',
        ...psalterFullDayIds,
        'completorium-all',
        'complementaris-all',
        ...getSeasonChapterIds(['tempore-per-annum-1']),
        ...getSanctisTomeIds(3),
        ...communiaIdsOfTome(3),
        'appendix-tonorum-all',
      ],
      enabledHours: { ...ALL_HOURS_ENABLED },
    },
    {
      id: 'volume-4',
      category: 'volumes',
      titleEn: 'Vol. IV — Ordinary Time XVIII–XXXIV',
      titleLa: 'Tomus IV: Per Annum XVIII–XXXIV',
      description: 'Calendar, Ordinary, Psalter, Ordinary Time Weeks XVIII–XXXIV, Saints (Aug.–Dec.) & Commons',
      bookTitle: 'The Liturgy of the Hours — Volume IV',
      bookSubtitle: 'Ordinary Time (Weeks XVIII–XXXIV)',
      sectionIds: [
        ...calendarPraenotandaIds,
        'ordinarium-all',
        'psalterium-intro-norma',
        ...psalterFullDayIds,
        'completorium-all',
        'complementaris-all',
        ...getSeasonChapterIds(['tempore-per-annum-2']),
        ...getSanctisTomeIds(4),
        ...communiaIdsOfTome(4),
        'appendix-tonorum-all',
      ],
      enabledHours: { ...ALL_HOURS_ENABLED },
    },
  ];
}

/**
 * The settings with an edition's own taken back out, for the next edition chosen:
 * what it had set returns to the book's default, unless the reader changed it since.
 * (Br. Philip-Thomas's tones, set by Fr. John-James's edition, stayed on in every
 * edition chosen after it and replaced the + / - / = marks: the owner, 21 December 2026.)
 */
export function withoutEditionSettings(settings: PsalterBookSettings, edition: BookEditionPreset | undefined): PsalterBookSettings {
  const defaults: PsalterBookSettings = { ...DEFAULT_PSALTER_SETTINGS, areaLanguages: BOOK_AREA_LANGUAGES };
  const reset = Object.entries(edition?.settings ?? {})
    .filter(([key, value]) => JSON.stringify(settings[key as keyof PsalterBookSettings]) === JSON.stringify(value))
    .map(([key]) => [key, defaults[key as keyof PsalterBookSettings]]);
  return { ...settings, ...Object.fromEntries(reset) };
}
