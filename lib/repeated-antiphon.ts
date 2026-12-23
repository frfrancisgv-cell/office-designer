/** An antiphon and the same one after its psalm. */
import type { Block } from './types';
import { antiphonText } from './liturgy/gabc-text';

const isAntiphon = (block: Block) => block.type === 'antiphon' || block.type === 'invitatory-antiphon';
const words = (block: Block) => block.content.replace(/<[^>]*>/g, '').replace(/^\s*Ant\.?\s*\d*\.?/i, '').toLowerCase().replace(/[^\p{L}]+/gu, '');

/** Where the antiphon at `at` is said again: after the psalm that follows it, with the same words and the same chant. */
function repeatOf(blocks: Block[], at: number): number {
  const first = blocks[at];
  if (!isAntiphon(first) || !words(first)) return -1;
  let psalm = false;
  for (let k = at + 1; k < blocks.length && blocks[k].type !== 'heading'; k++) {
    if (blocks[k].type === 'psalm') psalm = true;
    else if (isAntiphon(blocks[k]) && words(blocks[k]) === words(first)) {
      return psalm && blocks[k].gabcScore === first.gabcScore ? k : -1;
    }
  }
  return -1;
}

/** A block changed. An antiphon given other chant, or none, has it after its psalm too; its repeat can still be changed alone. */
export function withRepeat(blocks: Block[], id: string, updates: Partial<Block>): Block[] {
  const at = blocks.findIndex(block => block.id === id);
  if (at < 0) return blocks;
  const repeat = 'gabcScore' in updates && !('type' in updates) ? repeatOf(blocks, at) : -1;
  const otherWords = antiphonText(blocks[at].gabcScore ?? '') !== antiphonText(updates.gabcScore ?? '');
  return blocks.map((block, k) => {
    if (k === at) return { ...block, ...updates };
    if (k !== repeat) return block;
    return { ...block, gabcScore: updates.gabcScore, ...(otherWords ? { repeatText: undefined } : {}) };
  });
}
