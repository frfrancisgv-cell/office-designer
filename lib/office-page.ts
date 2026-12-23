/** The office as the page on the screen shows it: the PDF's own blocks, with the editor's block each comes from. */
import type { Block, OfficeSettings } from '@/lib/types';
import type { PsalterBlock, PsalterBookSettings } from '@/lib/psalter-book/types';
import { RAW, bookSettings, toBookBlocks } from '@/lib/office-to-book';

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
