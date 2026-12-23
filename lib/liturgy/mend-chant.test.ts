import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hymnsByWords } from '@/app/api/ibreviary/gabc-lookup';
import { englishFromChant } from './horarum-corpus';
import { mendChant } from './mend-chant';
import type { Block } from '@/lib/types';

const hymn = (words: string): Block => {
  const [found] = hymnsByWords(words);
  assert.ok(found, words);
  return { id: 'h', type: 'hymn', content: "Night's shadows and the clouds of dark", gabcScore: found.gabc, fullHymnText: found.text };
};

test('a hymn brings its rhymed English, and a score of it', () => {
  const [mended] = mendChant([hymn('Magnis prophetæ vocibus')]);
  assert.ok(mended.hymnEnglish?.text.includes('\n\n'), 'stanzas are parted');
  assert.match(mended.hymnEnglish?.score ?? '', /language:\s*en/i);
  assert.doesNotMatch(mended.gabcScore!, /language:\s*en/i);
});

test('the English printed is that of the hymn whose score is printed', () => {
  const { blocks } = englishFromChant(mendChant([hymn('Magnis prophetæ vocibus')]));
  assert.doesNotMatch(blocks[0].content, /Night's shadows/);
});

test('blocks without chant are left alone', () => {
  const block: Block = { id: 't', type: 'text', content: 'Our Father' };
  assert.equal(mendChant([block])[0], block);
});
