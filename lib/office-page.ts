/** The office as the page on the screen shows it: the PDF's own blocks, with the editor's block each comes from. */
import type { Block, OfficeSettings } from '@/lib/types';
import type { PsalterBlock, PsalterBookSettings } from '@/lib/psalter-book/types';
import { RAW, bookSettings, toBookBlocks } from '@/lib/office-to-book';
import { isolateDoxology } from '@/lib/psalter-book/psalm-rows';

/**
 * Whether a psalm in one language has two columns on the screen. One strophe alone would fill the left
 * column only, unless it is longer than ten lines: then it parts between the two (.psalm-columns in globals.css).
 */
export function fillsTwoColumns(psalm: string): boolean {
  const strophes = isolateDoxology(psalm).html.split(/\n\s*\n/).filter(s => s.trim());
  return strophes.length > 1 || (strophes[0] ?? '').split('\n').filter(line => line.trim()).length > 10;
}

/**
 * A reading's title («From the writings of Saint John of Avila, priest»): short, with no stop at its end.
 * Justified on a phone it had gaps between its words. englishPsalter asks this of its Latin, which it always has;
 * a block here may have English alone.
 */
export function isReadingTitle({ type, textLa, textEn }: Pick<PsalterBlock, 'type' | 'textLa' | 'textEn'>): boolean {
  const text = (textLa.trim() ? textLa : textEn).replace(/<[^>]*>/g, '').trim();
  return type === 'reading' && text.length <= 250 && !/[.?!»][”’"'\s]*$/.test(text);
}

/** book-renderer's LONG_HYMN_SYLLABLES. */
const LONG_HYMN_SYLLABLES = 140;

/** Whether a translation that would stand beside its notes goes under them in two columns: a long hymn's, as in the PDF. */
export function translationUnder({ type, gabcScore }: Pick<PsalterBlock, 'type' | 'gabcScore'>): boolean {
  return type === 'hymn' && (gabcScore?.match(/[^\s()]\(/g) ?? []).length > LONG_HYMN_SYLLABLES;
}

export interface PageGroup {
  /** Index in the office of the editor's block shown here. */
  index: number;
  /** What the PDF prints for it: nothing for a line it leaves out. */
  prints: PsalterBlock[];
  /** An antiphon said again after its psalm. */
  repeat?: boolean;
}

/** In the order of the page: the day stands over the Hour, though the office has them the other way. */
export function officePage(blocks: Block[], settings: OfficeSettings): { groups: PageGroup[]; book: PsalterBookSettings } {
  const { blocks: printed, sources, repeats } = toBookBlocks(blocks, settings, {});
  const at = new Map(blocks.map((block, index) => [block.id, index]));
  const groups: PageGroup[] = [];
  const byIndex = new Map<number, PageGroup>();
  printed.forEach((block, k) => {
    const index = at.get(sources[k]);
    if (index === undefined) return;
    let group = byIndex.get(index);
    if (!group) { group = { index, prints: [], repeat: repeats.includes(sources[k]) }; byIndex.set(index, group); groups.push(group); }
    // A page break and an uploaded score have no text here: whoever shows the block shows them.
    if (!block.textEn.startsWith(RAW)) group.prints.push(block);
  });
  blocks.forEach((_, index) => {
    if (byIndex.has(index)) return;
    const after = groups.findIndex(group => group.index === index - 1);
    groups.splice(after + 1, 0, { index, prints: [] });
    byIndex.set(index, groups[after + 1]);
  });
  return { groups, book: bookSettings(settings, blocks) };
}
