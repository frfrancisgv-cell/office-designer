import { textIsSung } from '../psalter-book/sung-text';
import type { Block } from '../types';
import { SOLEMN_BY_DEFAULT } from './tone-data';

/**
 * Where the first verse of a psalm ends, which is not always the first line.
 *
 * `pointPsalm` reads a psalm line by line and takes each line's cadence from
 * the marker it ends on, so a verse whose halves are printed on separate
 * lines is pointed correctly without ever being joined up: the line ending
 * in `*` gets the mediant and the line under it gets the termination.
 * iBreviary prints every verse that way, and `inferMediants` marks unpointed
 * text the same way.
 *
 * Engraving the verse does need it joined. The score is built by splitting
 * one line on its `*`, and a line that ends on the marker has nothing left
 * for the termination half — so the whole score came out empty and a Latin
 * office imported from iBreviary printed its Magnificat as pointed text with
 * no notation at all.
 *
 * The range is returned rather than the text so that a caller holding both
 * the pointed HTML and the words it was pointed from can take the same lines
 * out of each.
 */
export function firstVerseRange(text: string, from = 0): { start: number; end: number } | null {
  const lines = text.split('\n');
  const start = lines.findIndex((line, index) => index >= from && line.trim().length > 0);
  if (start < 0) return null;

  // A line ending on a marker is half a verse; the rest of it is the line
  // below. A blank line is the end of the stanza and stops the search, so a
  // psalm whose last line is left hanging on a `*` cannot run away.
  let end = start + 1;
  while (end < lines.length && /[*†]$/.test(lines[end - 1].trim()) && lines[end].trim()) end++;
  return { start, end };
}

/** The first verse as one line, with its halves rejoined by a single space. */
export function firstVerseText(text: string): string {
  return firstVerseTexts(text, 1)[0] ?? '';
}

/** The first `count` verses, each as one line; the second may begin the next strophe. */
export function firstVerseTexts(text: string, count: number): string[] {
  const verses: string[] = [];
  let range = firstVerseRange(text);
  while (range && verses.length < count) {
    verses.push(text.split('\n').slice(range.start, range.end).map(line => line.trim()).join(' '));
    range = firstVerseRange(text, range.end);
  }
  return verses;
}

/** The lines at the head of a pointed psalm that its engraved verse sings. */
export function sungVerseRange(text: string, gabc: string): { start: number; end: number } | null {
  const verse = firstVerseRange(text);
  if (!verse) return null;
  const lines = text.split('\n');
  let end = verse.start;
  while (end < verse.end && textIsSung(lines[end], gabc)) end++;
  // Latin has its second verse with notes too.
  const second = end === verse.end ? firstVerseRange(text, end) : null;
  if (second && lines.slice(second.start, second.end).every(line => textIsSung(line, gabc))) end = second.end;
  return end > verse.start ? { start: verse.start, end } : verse;
}

/**
 * The same lines in the words the psalm was pointed from, which may have no
 * marks to say where the verse ends: pointing keeps the lines as they are.
 */
export function sungVerseInBase(base: string, pointed: string, gabc: string): { start: number; end: number } | null {
  return sungVerseRange(base.split('\n').length === pointed.split('\n').length ? pointed : base, gabc);
}

/**
 * What to ask of /api/psalm-tone for a psalm in Latin alone: its first two
 * verses with their notes (the owner, 23 December 2026). In English, and with
 * both languages, it is the first. A Gospel canticle has its intonation at each.
 */
export const latinVerses = (block: Pick<Block, 'lang' | 'second' | 'psalmNumber'>): { verses?: 2; intoneEach?: boolean } =>
  (block.lang === 'la' && !block.second ? { verses: 2, intoneEach: SOLEMN_BY_DEFAULT.includes(String(block.psalmNumber)) } : {});
