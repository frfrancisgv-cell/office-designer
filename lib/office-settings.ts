/**
 * The page a booklet is set on: paper, margins, face, chant size. The choices
 * are englishPsalter's (lib/psalter-book/types.ts), as far as they mean
 * something for a booklet of one office; `lib/psalter-settings-map.json` says
 * where each of the psalter's settings went.
 *
 * Offices shared before a setting existed do not carry it, so everything that
 * reads one goes through here.
 */
import type { BookFont, OfficeMargins, OfficeSettings, PaperSize } from './types';

const MM = 25.4;

/**
 * The book's margins are the blank paper to the first thing printed, the running head included.
 * Paper and the margins it is set with unless others are asked for, in inches.
 */
export const PAPERS: Record<Exclude<PaperSize, 'Custom'>, {
  label: string; widthIn: number; heightIn: number; widthCss: string; heightCss: string; printSize: string; margins: OfficeMargins;
}> = {
  Letter: { label: 'US Letter', widthIn: 8.5, heightIn: 11, widthCss: '8.5in', heightCss: '11in', printSize: '8.5in 11in', margins: { top: 0.7, bottom: 0.7, inner: 1, outer: 0.9 } },
  HalfLetter: { label: 'Half Letter booklet', widthIn: 5.5, heightIn: 8.5, widthCss: '5.5in', heightCss: '8.5in', printSize: '5.5in 8.5in', margins: { top: 0.4, bottom: 0.4, inner: 0.75, outer: 0.55 } },
  Trade6x9: { label: 'Trade book, 6 × 9 in', widthIn: 6, heightIn: 9, widthCss: '6in', heightCss: '9in', printSize: '6in 9in', margins: { top: 0.4, bottom: 0.4, inner: 0.75, outer: 0.55 } },
  RoyalOctavo: { label: 'Royal Octavo, 6.14 × 9.21 in', widthIn: 6.14, heightIn: 9.21, widthCss: '6.14in', heightCss: '9.21in', printSize: '6.14in 9.21in', margins: { top: 0.4, bottom: 0.4, inner: 0.75, outer: 0.55 } },
  A4: { label: 'A4', widthIn: 210 / MM, heightIn: 297 / MM, widthCss: '210mm', heightCss: '297mm', printSize: 'A4', margins: { top: 0.7, bottom: 0.7, inner: 1, outer: 0.9 } },
  A5: { label: 'A5 booklet', widthIn: 148 / MM, heightIn: 210 / MM, widthCss: '148mm', heightCss: '210mm', printSize: 'A5', margins: { top: 0.4, bottom: 0.4, inner: 0.75, outer: 0.55 } },
};

export const DEFAULT_PAPER_SIZE: PaperSize = 'HalfLetter';

export const BOOK_FONTS: BookFont[] = [
  'EB Garamond', 'Adobe Caslon Pro', 'Adobe Jenson Pro', 'Charis SIL', 'Berenis ADF Pro', 'Latin Modern Roman', 'Inter',
];

/** The psalter book's own (its DEFAULT_PSALTER_SETTINGS). */
export const DEFAULT_OFFICE_SETTINGS: OfficeSettings = {
  paperSize: DEFAULT_PAPER_SIZE,
  baseFontSize: 10.5,
  fontFamily: 'EB Garamond',
  rubricColor: '#B91C1C',
  lineSpacing: 'normal',
  twoSide: true,
  firstPage: 'left',
  staffSize: 15,
  showModes: true,
  showPageNumbers: true,
  runningHeader: true,
  repeatWithNotes: false,
  verseIndentEm: 1.4,
};

export const OFFICE_SETTINGS_KEY = 'office-designer:page-settings:v2';

const between = (value: unknown, low: number, high: number, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};

export function paperSizeOf(settings: Partial<OfficeSettings> | undefined): PaperSize {
  const named = settings?.paperSize;
  return named && (named === 'Custom' || named in PAPERS) ? named : DEFAULT_PAPER_SIZE;
}

export function paperOf(settings: Partial<OfficeSettings> | undefined) {
  const size = paperSizeOf(settings);
  if (size !== 'Custom') return PAPERS[size];
  const widthIn = between(settings?.paperWidthIn, 3, 17, 5.5);
  const heightIn = between(settings?.paperHeightIn, 4, 22, 8.5);
  return {
    label: 'Custom', widthIn, heightIn, widthCss: `${widthIn}in`, heightCss: `${heightIn}in`,
    printSize: `${widthIn}in ${heightIn}in`, margins: PAPERS.HalfLetter.margins,
  };
}

/** The margins asked for, never so wide that no text is left between them. */
export function marginsOf(settings: Partial<OfficeSettings> | undefined): OfficeMargins {
  const paper = paperOf(settings);
  const own = settings?.marginsIn;
  const side = (value: unknown, whole: number, fallback: number) => between(value, 0, whole * 0.35, fallback);
  return {
    top: side(own?.top, paper.heightIn, paper.margins.top),
    bottom: side(own?.bottom, paper.heightIn, paper.margins.bottom),
    inner: side(own?.inner, paper.widthIn, paper.margins.inner),
    outer: side(own?.outer, paper.widthIn, paper.margins.outer),
  };
}

/** The page for printing from the browser, whose first page is a right-hand one: see `firstPage`. */
export function printPageRule(settings: OfficeSettings, size: string): string {
  const { top, bottom, inner, outer } = marginsOf(settings);
  const page = (at: string, left: number, right: number) => `@page${at} { size: ${size}; margin: ${top}in ${right}in ${bottom}in ${left}in; }`;
  if (settings.twoSide === false) return page('', inner, outer);
  const [odd, even] = settings.firstPage === 'right' ? [inner, outer] : [outer, inner];
  return `${page(' :right', odd, even)} ${page(' :left', even, odd)}`;
}

/** The face asked for; «serif» and «sans» are what offices shared before this said. */
export function fontOf(settings: Partial<OfficeSettings> | undefined): BookFont {
  const font = settings?.fontFamily;
  if (font === 'sans') return 'Inter';
  return BOOK_FONTS.includes(font as BookFont) ? font as BookFont : 'EB Garamond';
}

/**
 * The same face on the screen. Only EB Garamond and Inter are sent with the
 * page; the others show where the device has them, and always in the PDF.
 */
export function fontCss(settings: Partial<OfficeSettings> | undefined): string {
  const font = fontOf(settings);
  if (font === 'Inter') return 'var(--font-sans)';
  return font === 'EB Garamond' ? 'var(--font-serif)' : `"${font}", var(--font-serif)`;
}

/** Settings from the browser's storage or an older share, each known and in range. */
export function normalizeOfficeSettings(value: unknown): OfficeSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<OfficeSettings>;
  const base = DEFAULT_OFFICE_SETTINGS;
  const flag = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  return {
    paperSize: paperSizeOf(raw),
    ...(raw.paperWidthIn === undefined ? {} : { paperWidthIn: between(raw.paperWidthIn, 3, 17, 5.5) }),
    ...(raw.paperHeightIn === undefined ? {} : { paperHeightIn: between(raw.paperHeightIn, 4, 22, 8.5) }),
    ...(raw.marginsIn && typeof raw.marginsIn === 'object' ? { marginsIn: marginsOf(raw) } : {}),
    baseFontSize: between(raw.baseFontSize, 6, 30, base.baseFontSize),
    fontFamily: fontOf(raw),
    rubricColor: /^#[0-9a-f]{6}$/i.test(raw.rubricColor ?? '') ? raw.rubricColor! : base.rubricColor,
    lineSpacing: ['tight', 'normal', 'relaxed'].includes(raw.lineSpacing ?? '') ? raw.lineSpacing! : base.lineSpacing,
    twoSide: flag(raw.twoSide, base.twoSide!),
    firstPage: raw.firstPage === 'right' ? 'right' : 'left',
    staffSize: between(raw.staffSize, 10, 30, base.staffSize!),
    showModes: flag(raw.showModes, base.showModes!),
    showPageNumbers: flag(raw.showPageNumbers, base.showPageNumbers!),
    runningHeader: flag(raw.runningHeader, base.runningHeader!),
    repeatWithNotes: flag(raw.repeatWithNotes, false),
    verseIndentEm: between(raw.verseIndentEm, 0, 5, base.verseIndentEm!),
  };
}
