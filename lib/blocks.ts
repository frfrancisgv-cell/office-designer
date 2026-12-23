/**
 * Small predicates over a block list, shared by the on-screen preview and the
 * LaTeX exporter so the two cannot disagree about what gets rendered.
 */

import type { Block, BlockType } from '@/lib/types';

/** Rubrics that credit a hymn's tune, text, or mode rather than saying anything. */
export const ATTRIBUTION_RE = /^(Tune|Text|Music|Mode|Melody|Copyright):/i;

export function isAttributionRubric(block: Block | undefined): boolean {
  return !!block && block.type === 'rubric' && ATTRIBUTION_RE.test(block.content);
}

/**
 * True when this block is an attribution rubric belonging to a hymn that
 * already carries a GABC score, whose annotation shows the same information.
 *
 * The walk back over preceding attribution rubrics matters: a hymn is usually
 * followed by two or three of them ("Tune: …", "Text: …"), and they should be
 * suppressed as a group. The preview used to look only one block back, so it
 * hid the first and kept the rest, while the exporter carried a sticky flag
 * that it never cleared and hid them all. Same input, different pages.
 */
export function isSuppressedAttribution(blocks: Block[], idx: number): boolean {
  if (!isAttributionRubric(blocks[idx])) return false;

  let k = idx - 1;
  while (k >= 0 && isAttributionRubric(blocks[k])) k--;

  return k >= 0 && blocks[k].type === 'hymn' && !!blocks[k].gabcScore;
}

/** What each kind of element is called, in the order they are offered. */
export const BLOCK_LABELS: Record<BlockType, string> = {
  heading: 'Heading', subheading: 'Subheading', rubric: 'Rubric', versicle: 'Versicle', hymn: 'Hymn',
  antiphon: 'Antiphon', 'invitatory-antiphon': 'Invitatory antiphon',
  'psalm-title': 'Psalm title', 'first-verse': 'Psalm, sung verse', psalm: 'Psalm', 'psalm-prayer': 'Psalm prayer',
  reading: 'Reading', responsory: 'Responsory', intercessions: 'Intercessions', prayer: 'Prayer',
  text: 'Other text', 'page-break': 'Page break',
};

/** The kinds that can have notes. */
export const SUNG_TYPES: readonly BlockType[] = [
  'versicle', 'hymn', 'antiphon', 'invitatory-antiphon', 'first-verse', 'psalm', 'psalm-prayer', 'reading', 'responsory', 'intercessions', 'prayer',
];

/** The kinds whose notes have words or a translation of their own under them. */
export const TRANSLATED_TYPES: readonly BlockType[] = SUNG_TYPES.filter(type => type !== 'psalm' && type !== 'psalm-prayer');

/** Psalm titles, subtitles, and citations: the run of rubrics immediately before a psalm. */
function isPsalmTitle(blocks: Block[], idx: number): boolean {
  if (blocks[idx]?.type !== 'rubric') return false;
  // iBreviary has it over the antiphon.
  if (/^\s*(?:<[^>]+>\s*)*(?:psalm(?:us)?|salmo|psaume)\s+\d[^\n]{0,80}$/i.test(blocks[idx].content)) return true;
  let k = idx + 1;
  while (k < blocks.length && blocks[k].type === 'rubric') k++;
  // A psalm may begin with its first verse in notes.
  return blocks[k]?.type === 'psalm' || blocks[k]?.type === 'psalm-prayer' || blocks[k]?.type === 'first-verse' || isFirstVerse(blocks, k);
}

const isFirstVerse = (blocks: Block[], k: number) =>
  blocks[k]?.type === 'antiphon' && !!blocks[k].psalmNumber && !!blocks[k].gabcScore && blocks[k + 1]?.type === 'psalm';

/** What the plain text under a heading is. */
function kindUnder(heading: string): BlockType {
  if (/responsor/i.test(heading)) return 'responsory';
  if (/intercession|preces/i.test(heading)) return 'intercessions';
  if (/reading|lecti/i.test(heading)) return 'reading';
  if (/our father|pater|prayer|collect|orati/i.test(heading)) return 'prayer';
  return /introdu|versic|verset|dismiss|bless|invitator|conclusi/i.test(heading) ? 'versicle' : 'text';
}

const NAMED: readonly BlockType[] = ['psalm-title', 'first-verse', 'versicle', 'reading', 'responsory', 'intercessions', 'prayer'];
const ANTIPHONS_UNDER = /psalmod|canticle|invitator|canticum|antiphon/i;

/**
 * An office with each element named for what it is. The sources know texts,
 * rubrics and whatever has notes («antiphon»); what each is, its place says.
 * An office already so named is left as it is, that a kind chosen by hand stands.
 */
export function nameElements(blocks: Block[]): Block[] {
  if (blocks.some(block => NAMED.includes(block.type))) return blocks;
  return nameSource(blocks);
}

/** The same for blocks fresh from their source, some of which may be named. */
export function nameSource(blocks: Block[]): Block[] {
  let heading = '';
  return blocks.map((block, k) => {
    if (block.type === 'heading') heading = block.content.replace(/<[^>]*>/g, '');
    const as = (type: BlockType) => (type === block.type ? block : { ...block, type });
    if (block.type === 'text') return as(kindUnder(heading));
    if (block.type === 'rubric' && isPsalmTitle(blocks, k)) return as('psalm-title');
    if (block.type !== 'antiphon') return block;
    if (isFirstVerse(blocks, k)) return as('first-verse');
    if (/responsor/i.test(heading) || /^\s*(?:<[^>]+>\s*)*[℟℣]/.test(block.content)) return as('responsory');
    if (heading && !ANTIPHONS_UNDER.test(heading) && !/^\s*(?:<[^>]+>\s*)*Ant\b/i.test(block.content)) return as(kindUnder(heading));
    return block;
  });
}

/** Whether a rubric titles the psalm that follows, in blocks not yet named. */
export const titlesPsalm = (blocks: Block[], k: number): boolean => blocks[k].type === 'psalm-title' || isPsalmTitle(blocks, k);
