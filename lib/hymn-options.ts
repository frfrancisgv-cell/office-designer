/** The choices a hymn is printed by, made in the browser. */
import type { Block, HymnEnglishMode } from './types';
import { hymnTextAfterScore } from './liturgy/hymn-text';

/**
 * A hymn's score to the end of its first stanza: `firstHymnStanza` of
 * lib/chant-tools/hymn-edition.ts, which reads files and so cannot come to the
 * browser (hymn-options.test.ts holds the two together).
 */
export function firstStanzaScore(score: string): string {
  const at = score.indexOf('%%');
  const start = at < 0 ? 0 : at + 2;
  const end = score.indexOf('(::)', start);
  return end < 0 ? score : score.slice(0, end + 4).replace(/\s+\d+\.\s*\(::\)$/, ' (::)');
}

/** The stanzas a hymn's score leaves out, printed as text after it. */
export function stanzasAfterScore(block: Block): string {
  if (block.type !== 'hymn' || !block.gabcScore) return '';
  const whole = block.fullHymnText || block.gabcCandidates?.find(c => c.gabc === block.gabcScore)?.text;
  return whole ? hymnTextAfterScore(whole, block.gabcScore) : '';
}

/**
 * What changes on a hymn to put it in one of its Englishes. What it was in the
 * plain one is kept on the block, so it can always go back.
 */
export function setHymnEnglish(block: Block, mode: HymnEnglishMode): Partial<Block> {
  const plain = block.hymnPlain ?? {
    content: block.content, gabcScore: block.gabcScore,
    fullHymnText: block.fullHymnText, printTranslation: block.printTranslation,
  };
  if (mode === 'read' || !block.hymnEnglish) return { ...plain, hymnPlain: undefined, hymnEnglishMode: undefined };
  const { text, score } = block.hymnEnglish;
  const same = { hymnPlain: plain, hymnEnglishMode: mode };
  if (mode === 'rhymed' || !score) return { ...same, ...plain, content: text, hymnEnglishMode: 'rhymed' };
  const firstOnly = plain.gabcScore !== undefined && plain.gabcScore === firstStanzaScore(plain.gabcScore);
  // The words are under the notes: what stood below them would say them again.
  return { ...same, content: text, fullHymnText: text, gabcScore: firstOnly ? firstStanzaScore(score) : score, printTranslation: false };
}
