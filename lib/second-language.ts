/**
 * An office in English and Latin together: the same office generated in the
 * other language, its texts laid beside this one's.
 */
import type { Block, IbreviarySection, SecondLanguagePreference, SecondText } from './types';
import { stripPointing } from './psalm-tones/strip';
import { sectionForHeading } from './user-preferences';

const TEXTS = ['text', 'versicle', 'reading', 'responsory', 'intercessions', 'prayer', 'psalm', 'psalm-prayer', 'antiphon', 'invitatory-antiphon', 'hymn'];

interface Part { section: IbreviarySection | null; texts: Map<string, Block[]> }

function partsOf(blocks: Block[]): Part[] {
  const parts: Part[] = [{ section: null, texts: new Map() }];
  for (const block of blocks) {
    if (block.type === 'heading') parts.push({ section: sectionForHeading(block.content), texts: new Map() });
    else if (TEXTS.includes(block.type)) {
      const { texts } = parts[parts.length - 1];
      texts.set(block.type, [...(texts.get(block.type) ?? []), block]);
    }
  }
  return parts;
}

/**
 * Two offices of one hour come out of the generator block for block alike,
 * save a rubric or two. A text is paired by its place among those of its kind
 * under its heading; where the two have not as many of a kind there, or two
 * psalms are of different numbers, that kind is left in one language and
 * counted, since the wrong text beside a psalm is worse than none.
 */
export function pairSecondLanguage(
  blocks: Block[], other: Block[], lang: 'en' | 'la', chosen: SecondLanguagePreference,
): { blocks: Block[]; unpaired: number } {
  if (chosen.layout === 'none') return { blocks, unpaired: 0 };
  const layout = chosen.layout;
  const mine = partsOf(blocks);
  const theirs = partsOf(other);
  const pairs = new Map<string, Block>();
  let unpaired = 0;
  const alike = mine.length === theirs.length;
  mine.forEach((part, i) => {
    if (!part.section || !chosen.sections[part.section]) return;
    for (const [type, texts] of part.texts) {
      const facing = alike && theirs[i].section === part.section ? theirs[i].texts.get(type) : undefined;
      const matches = facing?.length === texts.length
        && texts.every((b, k) => !b.psalmNumber || !facing[k].psalmNumber || b.psalmNumber === facing[k].psalmNumber);
      if (!matches) unpaired += texts.length;
      else texts.forEach((b, k) => pairs.set(b.id, facing![k]));
    }
  });
  const first = chosen.order.startsWith(lang);
  return {
    unpaired,
    blocks: blocks.map(block => {
      const facing = pairs.get(block.id);
      const content = facing?.originalContent || facing?.content;
      return content?.trim() && content !== block.content ? { ...block, second: { content, lang, layout, first } } : block;
    }),
  };
}

/**
 * Where a chant is printed with its notes, the other language goes under them:
 * the notes carry the Latin (or the sung English) already.
 */
export function secondUnderChant(blocks: Block[], lang: string): Block[] {
  return blocks.map(block => {
    if (!block.second || !block.gabcScore) return block;
    const { second, ...rest } = block;
    const latinUnder = lang === 'la' || block.hymnEnglishMode === 'sung';
    return latinUnder ? { ...rest, content: second.content, printTranslation: true } : { ...rest, printTranslation: true };
  });
}

/** A psalm whose first verse stands before it with its notes, as one block again: `from` is where it begins. */
export function wholePsalm(blocks: Block[], index: number): { from: number; whole: Block } {
  const block = blocks[index];
  const verse = blocks[index - 1];
  if (block.type !== 'psalm' || block.gabcScore || !block.psalmNumber || verse?.type !== 'first-verse' || !verse.gabcScore
    || verse.psalmNumber !== block.psalmNumber) return { from: index, whole: block };
  const plain = (b: Block) => b.originalContent ?? stripPointing(b.content);
  return { from: index - 1, whole: { ...block, content: `${verse.content}\n${block.content}`, originalContent: `${plain(verse)}\n${plain(block)}` } };
}

/** What a block prints: one language, or both. */
export type BlockLanguages = 'en' | 'la' | SecondText['layout'];

const OWN = ['originalContent', 'ibreviaryContent', 'lypsautierantAccents', 'lypsautierantAccentsDerived',
  'lypsautierantFamily', 'lypsautierantMode', 'lypsautierantVariation', 'createdTone'] as const satisfies readonly (keyof Block)[];

export const blockLanguages = (block: Block, officeLang: 'en' | 'la'): BlockLanguages => {
  const other = block.second ?? block.setAside;
  return block.second?.layout ?? block.lang ?? (other ? (other.lang === 'la' ? 'en' : 'la') : officeLang);
};

/**
 * The changes that make a block print one of its two languages, or both. The
 * one not printed is set aside, pointing and all, so that it can be had again.
 */
export function chooseLanguages(block: Block, choice: BlockLanguages): Partial<Block> {
  const pair = block.second ?? block.setAside;
  if (!pair) return {};
  if (choice === 'side-by-side' || choice === 'stacked') return { second: { ...pair, layout: choice }, setAside: undefined };
  if (choice !== pair.lang) return { second: undefined, setAside: pair };
  const own = Object.fromEntries(OWN.map(key => [key, block[key]])) as Partial<Block>;
  return {
    ...Object.fromEntries(OWN.map(key => [key, undefined])),
    originalContent: stripPointing(pair.content),
    ...pair.own,
    content: pair.content,
    lang: pair.lang,
    second: undefined,
    setAside: { content: block.content, lang: pair.lang === 'la' ? 'en' : 'la', layout: pair.layout, first: !pair.first, own },
  };
}
