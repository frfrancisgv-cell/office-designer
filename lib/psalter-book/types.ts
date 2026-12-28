export type LiturgicalArea =
  | 'headings'
  | 'rubrics'
  | 'ordinarium'
  | 'invitatory'
  | 'hymns'
  | 'antiphons'
  | 'psalm-headings'
  | 'psalmody'
  | 'gospel-canticles'
  | 'readings'
  | 'responsories'
  | 'preces'
  | 'collects'
  /** The decrees, the General Instruction, the calendar and its tables: once the Ordinary's, and in both languages with it. */
  | 'front-matter';

export type AreaLanguageMode =
  | 'en'
  | 'la'
  | 'bilingual-side-by-side'
  | 'bilingual-stacked';

export type EnglishSourceTag =
  | 'override'
  | 'revised-2nd-ed'
  | 'psautier-en'
  | 'machine-en'
  | 'latin-fallback';

export type HourKey =
  | 'vespers1'
  | 'invitatory'
  | 'readings'
  | 'lauds'
  | 'daytime'
  | 'terce'
  | 'sext'
  | 'none'
  | 'vespers2'
  | 'vespers'
  | 'compline'
  | 'general';

export type HourFilterKey =
  | 'vespers1'
  | 'invitatory'
  | 'readings'
  | 'lauds'
  | 'daytime'
  | 'vespers2'
  | 'compline';

export type PsalterBlockType =
  | 'part-title'
  | 'chapter-title'
  | 'day-heading'
  | 'hour-heading'
  | 'section-heading'
  | 'rubric'
  | 'versicle'
  | 'hymn'
  | 'invitatory-antiphon'
  | 'psalm-antiphon'
  | 'psalm-heading'
  | 'psalm-part'
  | 'psalm-subtitle'
  | 'psalm-quote'
  | 'psalm'
  | 'canticle'
  | 'gospel-canticle-antiphon'
  | 'gospel-canticle'
  | 'te-deum'
  | 'reading'
  | 'responsory'
  | 'preces'
  | 'pater-noster'
  | 'collect'
  | 'prose';

export interface PsalterBlock {
  id: string;
  sectionId: string;
  type: PsalterBlockType;
  area: LiturgicalArea;
  hourKey: HourKey;
  labelLa?: string;
  labelEn?: string;
  textLa: string;
  textEn: string;
  enSource: EnglishSourceTag;
  pointedTextEn?: string;
  pointedTextLa?: string;
  /** Br. Philip-Thomas's English tone, when that pointing setting is active. */
  philipThomasTone?: import('@/lib/psalm-tones/philip-thomas/tones').PhilipThomasToneId;
  /**
   * The verse each line of the pointed text begins (null where a line goes on
   * with a verse, and for the Gloria Patri), English and Latin: a bilingual
   * psalm is set side by side verse for verse, whatever its strophes.
   */
  verseLinesEn?: (number | null)[];
  verseLinesLa?: (number | null)[];
  gabcScore?: string;
  /** The score carries the hymn's English, not its Latin (`englishHymns: 'sung'`). */
  englishScore?: boolean;
  gabcId?: string;
  gabcHeaderMode?: string;
  /** OCO section and slot used for this assignment; absent occasion means unresolved. */
  ocoAssignment?: { codes: string[]; hour: string; place?: string; occasion?: string; text?: string; sourceRule?: string };
  responsoryKind?: 'short' | 'long' | 'replacement';
  toneMode?: string;
  toneTermination?: string;
  psalmNum?: number;
  vulgateNum?: number;
  canticleRef?: string;
  versesRange?: string;
  partLabel?: string;
  omitGloriaPatri?: boolean;
  antiphonNum?: string;
  ocoYear?: 'a' | 'b' | 'c';
  /** The years that share this antiphon, where the third has its own («Years A and B»). */
  ocoYears?: ('a' | 'b' | 'c')[];
  ocoFeria?: number;
  ocoVigilCode?: string;
  /** The OCO occasion of a division of the Common of Holy Men and Women («Mis», «Educ»…). */
  ocoCommonCode?: string;
  /** An antiphon of the psalmody said in Advent, Christmas, Lent and Easter in place of the week's (the OCO's «exTpA»). */
  ocoOutsideOrdinaryTime?: boolean;
  /** Of the three antiphons printed together before one psalmody, the Hour this one is for. */
  littleHour?: 'terce' | 'sext' | 'none';
  sourceAntiphonTextLa?: string;
  /**
   * The key an edit to this block is saved under, when that is not the
   * block's own id: one of the Ordinary's chants is edited once, for every
   * place it is engraved.
   */
  overrideKey?: string;
  /**
   * A cue's pointer to a tone or chant that is not engraved here: the
   * Venite in the mode of the day's antiphon, the ferial opening versicle.
   * `key` names an item of the Appendix of Tones, whose page the book prints;
   * without one, the label alone is printed (the tone is in the Ordinary).
   */
  toneRef?: { key?: string; labelEn: string; labelLa: string };
  /** An Appendix of Tones item begins here: the key cues refer to it by. */
  toneAnchor?: string;
  /** A feast's date and rank, printed with its heading (date first, rank after the name). */
  headingDateLa?: string;
  headingDateEn?: string;
  headingRankLa?: string;
  headingRankEn?: string;
  repeatAntiphonTextLa?: string;
  /**
   * A canticle whose antiphon's score sings it whole (Apc 19 at Sunday
   * Vespers) is printed under the score in English alone; its Latin is kept
   * here for a book that cites that score from another page, or sets no chant.
   */
  foldedTextLa?: string;
  /** An antiphon whose score sings the whole canticle after it: that canticle, which carries the English. */
  singsCanticle?: Pick<PsalterBlock, 'area' | 'type' | 'hourKey' | 'canticleRef'>;
  repeatAntiphonTextEn?: string;
  citationLa?: string;
  citationEn?: string;
  sourcePdfPage?: number;
  sourcePrintedPage?: number;
  sourceTome?: number;
  listNumber?: number;
  /** Footnotes called in the text as `[[fn:N]]`, by number (the General Instruction's notes). */
  footnotes?: Record<string, string>;
  /** The notes with English names and abbreviations, for a book in English alone. */
  footnotesEn?: Record<string, string>;
  /** Tabular matter (the Prænotanda's calendar tables): printed as a table. */
  table?: BookTable;
}

/**
 * A table of the frontmatter. `columns` are LaTeX column kinds, `X` the one
 * that takes the remaining width; `headLa`/`headEn` are header rows, where a
 * cell of `<` joins the cell before it and a newline breaks a heading.
 */
export interface BookTable {
  columns: ('l' | 'c' | 'r' | 'X')[];
  headLa?: string[][];
  headEn?: string[][];
  rowsLa: string[][];
  rowsEn: string[][];
  /** The General Roman Calendar: celebrations in capitals are feasts and solemnities. */
  calendar?: boolean;
  /** Notes closing the table (a month's movable celebrations), kept with its last rows. */
  notes?: string[];
  /** The notes in English, where they have been translated. */
  notesEn?: string[];
}

export type BookPartId =
  | 'praenotanda'
  | 'ordinarium'
  | 'psalterium'
  | 'completorium'
  | 'complementaris'
  | 'proprium-de-tempore'
  | 'proprium-de-sanctis'
  | 'communia-et-appendix'
  | 'appendix-tonorum';

export interface SeasonalPsalmInsertion {
  /** Target psalm/part after or before which to insert, or 'replace-readings-psalmody' */
  position: 'after-readings-antiphons' | 'append-readings-psalmody';
  seasonLabelLa: string;
  seasonLabelEn: string;
  tome: number;
  pdfStart: number;
  pdfEnd: number;
}

export interface BookSection {
  id: string;
  partId: BookPartId;
  chapterId: string;
  titleLa: string;
  titleEn: string;
  searchTerms?: string[];
  subtitleLa?: string;
  subtitleEn?: string;
  tome: number;
  pdfStart: number;
  pdfEnd: number;
  pageStart: number;
  pageEnd: number;
  startTop?: number;
  endTop?: number;
  week?: 1 | 2 | 3 | 4;
  dayOfWeek?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  hourFilter?: HourKey | 'all';
  seasonalInsertions?: SeasonalPsalmInsertion[];
  /** The date the edition gives a feast the calendar has since moved («…» is now its date in titleEn). */
  movedFrom?: { month: number; day: number };
  /** A movable feast's place among the dated offices (Thanksgiving Day is set with 22 November); its title carries no date. */
  filedOn?: { month: number; day: number };
  /** A saint's office another volume prints word for word (that section's id); a book needs only one. */
  repeats?: string;
  /** A feast's office printed in two forms, the Easter volume's with its alleluias and another's without: which one this is. */
  paschalForm?: 'within' | 'outside';
}

export interface BookChapter {
  id: string;
  partId: BookPartId;
  titleLa: string;
  titleEn: string;
  subtitleLa?: string;
  subtitleEn?: string;
  sections: BookSection[];
}

export interface BookPart {
  id: BookPartId;
  titleLa: string;
  titleEn: string;
  description: string;
  defaultIncludedInPsalter: boolean;
  chapters: BookChapter[];
}

export type BookEditionPresetId =
  | 'psalter-full'
  | 'diurnale'
  | 'lauds-vespers-compline'
  | 'compline'
  | 'volume-1'
  | 'volume-2'
  | 'volume-3'
  | 'volume-4'
  | 'major-hours-complete'
  | 'readings-daytime'
  | 'philip-thomas-english'
  | 'lauds-vespers-compline-selective'
  | 'psalter-choir-psalmody'
  | 'english-choir-selective';

export type ContentScope = 'full' | 'psalmody';

export interface SelectiveBilingualSettings {
  enabled: boolean;
  mode: Extract<AreaLanguageMode, 'bilingual-side-by-side' | 'bilingual-stacked'>;
  sundays: boolean;
  solemnities: boolean;
  compline: boolean;
  ordinary: boolean;
  antiphons: boolean;
  ntCanticlesAtVespers: boolean;
  hymns: 'base' | 'sundays-and-seasons' | 'all';
  /** Whether an office in both languages has its headings, psalm titles and rubrics in both too, or as the rest of the book. */
  headingsAndRubrics: boolean;
  /** The same of its intercessions. */
  intercessions: boolean;
  /** Whether the front matter is in both languages; else as the rest of the book. */
  frontMatter: boolean;
}

/**
 * The order of a book's parts: the Liturgia Horarum's (the Psalter after the
 * Ordinary), or the Proper of Seasons first, after the Ordinary, as in the
 * Mundelein Psalter.
 */
export type BookPartOrder = 'liturgia-horarum' | 'seasons-first';

export interface BookEditionPreset {
  id: BookEditionPresetId;
  category: 'complete' | 'psalter' | 'volumes';
  titleEn: string;
  titleLa: string;
  description: string;
  bookTitle: string;
  bookSubtitle: string;
  sectionIds: string[];
  enabledHours: Record<HourFilterKey, boolean>;
  partOrder?: BookPartOrder;
  /** The edition is laid out compactly (see COMPACT_LAYOUT). */
  compactLayout?: boolean;
  settings?: Partial<PsalterBookSettings>;
}

export type PaperSizePreset =
  | 'HalfLetter'
  | 'A5'
  | 'Trade6x9'
  | 'RoyalOctavo'
  | 'Letter'
  | 'A4'
  | 'Custom';

export type BookFontFamily =
  | 'EB Garamond'
  | 'Adobe Caslon Pro'
  | 'Adobe Jenson Pro'
  | 'Charis SIL'
  | 'Berenis ADF Pro'
  | 'Inter'
  | 'Latin Modern Roman';

export type FontShapeOption = 'upright' | 'italic' | 'scshape' | 'uppercase';
export type FontWeightOption = 'regular' | 'bold';
export type TextColorOption = 'black' | 'rubric';
export type TextAlignOption = 'left' | 'center' | 'justify';

export interface ElementTypographyStyle {
  fontSizeScale: number; // Multiplier relative to baseFontSizePt (e.g. 1.0, 1.25, 0.9)
  shape: FontShapeOption;
  weight: FontWeightOption;
  color: TextColorOption;
  align: TextAlignOption;
}

export type StyleElementKey =
  | 'dayHeading'
  | 'hourHeading'
  | 'sectionHeading'
  | 'rubric'
  | 'psalmHeading'
  | 'psalmSubtitle'
  | 'psalmQuote'
  | 'antiphon'
  | 'psalmBody'
  | 'readingBody'
  | 'responsory'
  | 'preces'
  | 'collect';

export type PointingEngineOption =
  | 'lypsautierant'
  | 'gregorian'
  | 'none';

export type PointingStyleFamily =
  | 'english'
  | 'gregorian'
  | 'modes'
  | 'french';

/** As the engine knows them (`resolveToneFromMode`). */
export const TONE_OPTIONS = [
  'I D', 'I D2', 'I f', 'I g', 'I g2', 'I a', 'II D', 'III b', 'III a', 'III a2', 'III g', 'IV E', 'IV g', 'IV A', 'IV A*',
  'V a', 'VI F', 'VII a', 'VII b', 'VII c', 'VII c2', 'VII d', 'VIII G', 'VIII G*', 'VIII c', 'Peregrinus',
];

export type DefaultToneSource =
  | 'antiphon-oco'
  | 'fixed';

export interface PsalterBookSettings {
  // 1. Page & Geometry
  paperSize: PaperSizePreset;
  paperWidthIn: number;
  paperHeightIn: number;
  twoSide: boolean;
  marginsIn: {
    top: number;
    bottom: number;
    inner: number;
    outer: number;
  };
  showRunningHeaders: boolean;
  runningHeaderRule: boolean;
  runningHeaderColor: TextColorOption;
  showPageNumbers: boolean;
  includeTitlePage: boolean;
  includeTableOfContents: boolean;
  partOrder: BookPartOrder;
  bookTitle: string;
  bookSubtitle: string;

  // 2. Typography & Colors
  fontFamily: BookFontFamily;
  baseFontSizePt: number;
  lineSpread: number;
  rubricColorHex: string;
  gabcStaffSize: number;
  gabcAnnotateMode: boolean;
  verseIndentEm: number;
  elementStyles: Record<StyleElementKey, ElementTypographyStyle>;

  // 3. Tones, Chant & Pointing
  renderChantScores: 'all' | 'antiphons-only' | 'text-only';
  reprintSungText: boolean;
  hymnScoreEdition: 'full' | 'first-verse';
  /**
   * A hymn's English: 'read', a plain translation; 'sung', a metrical one with
   * a syllable for each note of its Gregorian melody. Sung English stands under
   * the notes where the hymn is in English, beside the Latin where it is in both.
   * 'sung-always': the English under the notes in every hymn, and where the hymn
   * is in both languages its Latin words beside the score.
   */
  englishHymns: 'read' | 'sung' | 'sung-always';
  /**
   * In a book of several divisions, each chant is engraved where it first
   * occurs; where it recurs, its text is printed with the page of its score.
   */
  engraveChantOnce: boolean;
  psalmPointingEngine: PointingEngineOption;
  canticlePointingEngine: PointingEngineOption;
  englishPointingStyle: 'tone' | 'philip-thomas';
  pointingStyleFamily: PointingStyleFamily;
  defaultToneSource: DefaultToneSource;
  fixedTone: string;
  solemnGospelCanticleTone: boolean;
  toneOverrides: Record<string, string>;

  // 4. Default Texts & Content Options
  useUnverifiedEnglishFallback: boolean;
  showProvenanceBadgesInPreview: boolean;
  includePsalmNumberingVulgate: boolean;
  includePsalmSubtitles: boolean;
  includePatristicQuotes: boolean;
  includeGloriaPatri: boolean;
  repeatAntiphonAfterPsalm: boolean;
  inlineOrdinaryTexts: boolean;
  includeSeasonalHistoricalPsalms: boolean;
  enabledHours: Record<HourFilterKey, boolean>;
  contentScope: ContentScope;
  includeResponsories: boolean;
  oneEndingPerMode: boolean;
  endingPerMode: Record<string, string>;

  // 5. Per-Area Language Selection
  bilingualColumnOrder: 'en-la' | 'la-en';
  /** The Latin of the psalms and canticles: the traditional Vulgate of the Roman Breviary, or the Nova Vulgata that Liturgia Horarum prints. */
  latinPsalter: 'vulgate' | 'nova-vulgata';
  areaLanguages: Record<LiturgicalArea, AreaLanguageMode>;
  selectiveBilingual: SelectiveBilingualSettings;
}

export interface TextOverrideEntry {
  blockId: string;
  textEn?: string;
  textLa?: string;
  labelEn?: string;
  labelLa?: string;
  gabcScore?: string;
  toneMode?: string;
  updatedAt: string;
}

export type TextOverridesMap = Record<string, TextOverrideEntry>;

export const PAPER_SIZE_DIMENSIONS_IN: Record<
  Exclude<PaperSizePreset, 'Custom'>,
  { width: number; height: number; label: string }
> = {
  HalfLetter: { width: 5.5, height: 8.5, label: 'Half Letter / Statement (5.5" × 8.5")' },
  A5: { width: 5.83, height: 8.27, label: 'ISO A5 (148mm × 210mm)' },
  Trade6x9: { width: 6.0, height: 9.0, label: 'US Trade Book (6.0" × 9.0")' },
  RoyalOctavo: { width: 6.14, height: 9.21, label: 'Royal Octavo Breviary (6.14" × 9.21")' },
  Letter: { width: 8.5, height: 11.0, label: 'US Letter (8.5" × 11.0")' },
  A4: { width: 8.27, height: 11.69, label: 'ISO A4 (210mm × 297mm)' },
};

export const LITURGICAL_AREA_META: {
  key: LiturgicalArea;
  label: string;
  description: string;
}[] = [
  {
    key: 'front-matter',
    label: 'General Instruction, Calendar & Tables',
    description: 'The front matter: decrees, the General Instruction, the Table of Liturgical Days, movable feasts and the calendar',
  },
  {
    key: 'headings',
    label: 'Day, Hour & Section Headings',
    description: 'Titles for Weeks, Days, Hours (Lauds, Vespers), and liturgical sections (PSALMODY, SHORT READING)',
  },
  {
    key: 'rubrics',
    label: 'Liturgical Rubrics',
    description: 'Red instructional texts and liturgical norms throughout the Office',
  },
  {
    key: 'ordinarium',
    label: 'Ordinary & Versicles',
    description: 'Opening versicle (O God, come to my assistance), Glory be, Lord’s Prayer, and Dismissal',
  },
  {
    key: 'invitatory',
    label: 'Invitatory Antiphon & Psalm',
    description: 'Invitatory antiphons and Psalm 95 (or 100, 67, 24)',
  },
  {
    key: 'hymns',
    label: 'Office Hymns',
    description: 'Hymns at the beginning of each Hour (2nd Ed. English / Liturgia Horarum Latin)',
  },
  {
    key: 'antiphons',
    label: 'Psalm & Canticle Antiphons',
    description: 'Antiphons framing each Psalm, Old/New Testament Canticle, and Gospel Canticle',
  },
  {
    key: 'psalm-headings',
    label: 'Psalm Titles, Subtitles & Epigraphs',
    description: 'Psalm numbers, red descriptive subtitles, and Patristic / New Testament quotes',
  },
  {
    key: 'psalmody',
    label: 'Psalms & OT/NT Canticles',
    description: 'Main body of all 150 Psalms and Old/New Testament Canticles (Abbey / Revised Grail / Nova Vulgata)',
  },
  {
    key: 'gospel-canticles',
    label: 'Gospel Canticles & Te Deum',
    description: 'Benedictus (Lauds), Magnificat (Vespers), Nunc dimittis (Compline), and Te Deum',
  },
  {
    key: 'readings',
    label: 'Scripture & Patristic Readings',
    description: 'Short Readings (Lectio brevis) and Office of Readings Biblical/Patristic lessons',
  },
  {
    key: 'responsories',
    label: 'Responsories',
    description: 'Short Responsories (Responsorium breve) and Office of Readings Responsories',
  },
  {
    key: 'preces',
    label: 'Intercessions (Preces)',
    description: 'Litany-style intercessions and responses at Lauds and Vespers',
  },
  {
    key: 'collects',
    label: 'Collect (Oratio)',
    description: 'Concluding Collect prayer and presidential conclusion at the end of each Hour',
  },
];

export const STYLE_ELEMENT_META: {
  key: StyleElementKey;
  label: string;
}[] = [
  { key: 'dayHeading', label: 'Week / Day Title' },
  { key: 'hourHeading', label: 'Hour Title (Ad Laudes, Ad Vesperas)' },
  { key: 'sectionHeading', label: 'Section Header (HYMNUS, PSALMODIA)' },
  { key: 'rubric', label: 'Liturgical Rubrics' },
  { key: 'psalmHeading', label: 'Psalm / Canticle Number' },
  { key: 'psalmSubtitle', label: 'Psalm Descriptive Subtitle' },
  { key: 'psalmQuote', label: 'Psalm Patristic / NT Epigraph' },
  { key: 'antiphon', label: 'Antiphon Text' },
  { key: 'psalmBody', label: 'Psalm & Canticle Verses' },
  { key: 'readingBody', label: 'Scripture / Patristic Reading' },
  { key: 'responsory', label: 'Responsory Verses' },
  { key: 'preces', label: 'Intercessions (Preces)' },
  { key: 'collect', label: 'Concluding Collect (Oratio)' },
];

export const DEFAULT_PSALTER_SETTINGS: PsalterBookSettings = {
  bilingualColumnOrder: 'en-la',
  latinPsalter: 'vulgate',
  contentScope: 'full',
  includeResponsories: true,
  oneEndingPerMode: false,
  endingPerMode: { '1': '1D', '2': '2D', '3': '3a', '4': '4E', '5': '5a', '6': '6F', '7': '7d', '8': '8G' },
  selectiveBilingual: {
    enabled: false, mode: 'bilingual-side-by-side', sundays: false, solemnities: false,
    compline: false, ordinary: false, antiphons: false, ntCanticlesAtVespers: false,
    hymns: 'base', headingsAndRubrics: false, intercessions: true, frontMatter: false,
  },
  paperSize: 'HalfLetter',
  paperWidthIn: 5.5,
  paperHeightIn: 8.5,
  twoSide: true,
  marginsIn: {
    top: 0.4,
    bottom: 0.4,
    inner: 0.75,
    outer: 0.55,
  },
  showRunningHeaders: true,
  runningHeaderRule: true,
  runningHeaderColor: 'rubric',
  showPageNumbers: true,
  includeTitlePage: true,
  includeTableOfContents: true,
  partOrder: 'liturgia-horarum',
  bookTitle: 'The Divine Office: Four-Week Psalter',
  bookSubtitle: 'According to the Roman Rite (New Revised Edition & Liturgia Horarum)',

  fontFamily: 'EB Garamond',
  baseFontSizePt: 10.5,
  lineSpread: 1.12,
  rubricColorHex: '#B91C1C',
  gabcStaffSize: 15,
  gabcAnnotateMode: true,
  verseIndentEm: 1.4,
  elementStyles: {
    dayHeading: {
      fontSizeScale: 1.45,
      shape: 'scshape',
      weight: 'bold',
      color: 'rubric',
      align: 'center',
    },
    hourHeading: {
      fontSizeScale: 1.25,
      shape: 'scshape',
      weight: 'bold',
      color: 'black',
      align: 'center',
    },
    sectionHeading: {
      fontSizeScale: 0.95,
      shape: 'uppercase',
      weight: 'bold',
      color: 'rubric',
      align: 'center',
    },
    rubric: {
      fontSizeScale: 0.88,
      shape: 'italic',
      weight: 'regular',
      color: 'rubric',
      align: 'left',
    },
    psalmHeading: {
      fontSizeScale: 1.05,
      shape: 'scshape',
      weight: 'bold',
      color: 'rubric',
      align: 'center',
    },
    psalmSubtitle: {
      fontSizeScale: 0.95,
      shape: 'italic',
      weight: 'regular',
      color: 'rubric',
      align: 'center',
    },
    psalmQuote: {
      fontSizeScale: 0.88,
      shape: 'italic',
      weight: 'regular',
      color: 'black',
      align: 'center',
    },
    antiphon: {
      fontSizeScale: 1.0,
      shape: 'upright',
      weight: 'regular',
      color: 'black',
      align: 'justify',
    },
    psalmBody: {
      fontSizeScale: 1.0,
      shape: 'upright',
      weight: 'regular',
      color: 'black',
      align: 'left',
    },
    readingBody: {
      fontSizeScale: 1.0,
      shape: 'upright',
      weight: 'regular',
      color: 'black',
      align: 'justify',
    },
    responsory: {
      fontSizeScale: 0.98,
      shape: 'upright',
      weight: 'regular',
      color: 'black',
      align: 'left',
    },
    preces: {
      fontSizeScale: 0.98,
      shape: 'upright',
      weight: 'regular',
      color: 'black',
      align: 'left',
    },
    collect: {
      fontSizeScale: 1.0,
      shape: 'upright',
      weight: 'regular',
      color: 'black',
      align: 'justify',
    },
  },

  renderChantScores: 'all',
  reprintSungText: false,
  hymnScoreEdition: 'full',
  englishHymns: 'read',
  engraveChantOnce: true,
  psalmPointingEngine: 'lypsautierant',
  canticlePointingEngine: 'lypsautierant',
  englishPointingStyle: 'tone',
  pointingStyleFamily: 'english',
  defaultToneSource: 'antiphon-oco',
  fixedTone: 'VIII G',
  solemnGospelCanticleTone: false,
  toneOverrides: {},

  useUnverifiedEnglishFallback: false,
  showProvenanceBadgesInPreview: false,
  includePsalmNumberingVulgate: true,
  includePsalmSubtitles: true,
  includePatristicQuotes: true,
  includeGloriaPatri: true,
  repeatAntiphonAfterPsalm: true,
  inlineOrdinaryTexts: false,
  includeSeasonalHistoricalPsalms: true,
  enabledHours: {
    vespers1: true,
    invitatory: true,
    readings: true,
    lauds: true,
    daytime: true,
    vespers2: true,
    compline: true,
  },

  areaLanguages: {
    headings: 'en',
    rubrics: 'en',
    ordinarium: 'en',
    invitatory: 'en',
    hymns: 'en',
    antiphons: 'en',
    'psalm-headings': 'en',
    psalmody: 'en',
    'gospel-canticles': 'en',
    readings: 'en',
    responsories: 'en',
    preces: 'en',
    collects: 'en',
    'front-matter': 'en',
  },
};

/**
 * The languages of the book as it is printed (the owner, 5 November 2026):
 * hymns and antiphons in Latin, under their scores; the rest Latin and English
 * side by side. The web page opens with them, so it shows what the PDF prints.
 * Headings and rubrics are in English alone: no edition prints them twice unless
 * asked (the owner, 21 December 2026).
 */
export const BOOK_AREA_LANGUAGES: PsalterBookSettings['areaLanguages'] = {
  headings: 'en', rubrics: 'en', ordinarium: 'bilingual-side-by-side',
  invitatory: 'bilingual-side-by-side', hymns: 'la', antiphons: 'la', 'psalm-headings': 'en',
  psalmody: 'bilingual-side-by-side', 'gospel-canticles': 'bilingual-side-by-side',
  readings: 'bilingual-side-by-side', responsories: 'bilingual-side-by-side',
  preces: 'bilingual-side-by-side', collects: 'bilingual-side-by-side', 'front-matter': 'bilingual-side-by-side',
};

/** The running head's line with its rule, the space beneath it, and the folio's line, in points. */
export const HEAD_POINTS = { height: 14, below: 8, foot: 18 };

/**
 * The height of the text. A margin is the blank paper from the page's edge to the first thing
 * printed, the running head and the folio included: they once stood in the margin, a tenth of
 * an inch from the trim (the owner, 21 December 2026: «the margins don't seem to correspond to
 * anything real»).
 */
export function textHeightIn(s: Pick<PsalterBookSettings, 'paperHeightIn' | 'marginsIn' | 'showRunningHeaders' | 'showPageNumbers'>): number {
  const head = s.showRunningHeaders ? HEAD_POINTS.height + HEAD_POINTS.below : 0;
  return s.paperHeightIn - s.marginsIn.top - s.marginsIn.bottom - (head + (s.showPageNumbers ? HEAD_POINTS.foot : 0)) / 72.27;
}

/**
 * The compact page: smaller type, leading and staff, and narrower margins.
 * On Royal Octavo it sets a weekday of the psalter in about five pages fewer.
 */
export const COMPACT_LAYOUT: Pick<PsalterBookSettings,
  'baseFontSizePt' | 'lineSpread' | 'gabcStaffSize' | 'marginsIn' | 'verseIndentEm'> = {
  baseFontSizePt: 10,
  lineSpread: 1.0,
  gabcStaffSize: 13,
  marginsIn: { top: 0.25, bottom: 0.25, inner: 0.6, outer: 0.45 },
  verseIndentEm: 1.0,
};
