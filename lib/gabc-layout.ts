import { extractGabcBodyAndHeaders, SCORE_DIRECTION } from './liturgy/score-cleanup';

interface PositionedText {
  bounds: {
    y: number;
  };
}

interface GabcScoreLayout {
  annotation?: PositionedText | null;
}

interface GabcContextLayout {
  staffInterval: number;
}

/**
 * A score's notes and words for the screen, from the PDF's own clean-up (englishPsalter's
 * lib/liturgy/score-cleanup.ts), without its headers. What is red in the words, a stanza's number or
 * whom it is for, goes between carets, Exsurge's mark for red: the clean-up drops the tags that say so.
 * `asSpelled` leaves the letters alone: a psalm tone being tried has no header to say it is English.
 */
export function scoreForScreen(gabc: string, asSpelled = false): string {
  const marked = gabc
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/<c>([^*]*?)<\/c>/g, '^$1^')
    .replace(/\[alt:([^\]]*)\]\s*|<alt>(.*?)<\/alt>\s*/g, (_, note?: string, tagged?: string) => `^${note ?? tagged}^ `);
  const at = marked.indexOf('%%');
  const score = asSpelled ? `language: en;\n%%\n${at === -1 ? marked : marked.slice(at + 2)}` : marked;
  // Nothing red before the first syllable: its first letter is the initial.
  return extractGabcBodyAndHeaders(score).body.replace(/^(\s*\([cfCF]b?[1-4]b?\)\s*)(?:\^[^^()]*\^\s*)+/, '$1');
}

/** Words under the notes, parted at what is not sung («T.P.», «In Lent», a dagger): every second part is such a direction. */
export const partedAtDirections = (words: string): string[] => words.split(new RegExp(`(${SCORE_DIRECTION.source})`));

/**
 * How far down a score each of its sections begins (a ℣, a hymn's stanza, a part `markedScore` has marked), the first at 0:
 * for the text beside it.
 * `words` are those under the notes, with the staff each is on and how far along it, from 0 to 1.
 * One begun near a staff's end is sung on the next, as in the printed book.
 */
export function sectionTops(words: { text: string; staff: number; along: number }[], staffHeights: number[]): number[] {
  return [0, ...words.flatMap(({ text, staff, along }, i) => {
    if (!i || !/^\s*(?:℣|V\/|\d+\.|\u2060)/.test(text)) return [];
    const from = Math.min(staff + (along > 0.62 ? 1 : 0), staffHeights.length - 1);
    return [staffHeights.slice(0, from).reduce((sum, height) => sum + height, 0)];
  })];
}

/**
 * A star needs notes, if only none: alone before a syllable, «* fí(ji)», Exsurge takes it
 * for its mark of bold type, and the star was lost. (englishPsalter's GabcScorePreview.)
 */
export const starsWithNotes = (body: string): string =>
  body.replace(/(\([^)]*\))|\*(?!\()/g, (_, notes?: string) => notes ?? '*()');

/**
 * Lift Exsurge's mode annotation enough to clear the initial majuscule.
 * This must run after layoutChantLines, which restores Exsurge's default of
 * three staff intervals above the staff.
 */
export function positionGabcAnnotation(
  score: GabcScoreLayout,
  ctxt: GabcContextLayout,
): void {
  const annotation = score.annotation;
  if (!annotation) return;

  // Two intervals above Exsurge's default clears tall initials without the
  // excessive gap caused by comparing its incompatible text-bound systems.
  annotation.bounds.y = Math.min(
    annotation.bounds.y,
    -5 * ctxt.staffInterval,
  );
}
