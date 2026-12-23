import assert from 'node:assert/strict';
import test from 'node:test';
import type { Block } from './types';
import { blockLanguages, chooseLanguages, wholePsalm } from './second-language';

const both: Block = {
  id: 'a', type: 'psalm', content: '<u>My</u> soul', originalContent: 'My soul', lypsautierantFamily: 'english', lypsautierantAccents: 'My sóul',
  second: { content: 'Ma<b>gní</b>ficat', lang: 'la', layout: 'side-by-side', first: false },
};
const change = (block: Block, choice: Parameters<typeof chooseLanguages>[1]): Block => ({ ...block, ...chooseLanguages(block, choice) });

test('either language of a block can be printed alone, and both again', () => {
  assert.equal(blockLanguages(both, 'en'), 'side-by-side');
  const latin = change(both, 'la');
  assert.equal(blockLanguages(latin, 'en'), 'la');
  assert.equal(latin.content, 'Ma<b>gní</b>ficat');
  assert.equal(latin.originalContent, 'Magníficat');
  assert.equal(latin.second, undefined);
  assert.equal(latin.lypsautierantFamily, undefined, 'the English pointing does not stay on the Latin');

  const again = change(latin, 'stacked');
  assert.deepEqual([again.second!.content, again.second!.lang, again.second!.layout, again.second!.first], ['<u>My</u> soul', 'en', 'stacked', true]);

  const english = change(latin, 'en');
  assert.equal(blockLanguages(english, 'en'), 'en');
  assert.deepEqual([english.content, english.originalContent, english.lypsautierantAccents, english.lypsautierantFamily], ['<u>My</u> soul', 'My soul', 'My sóul', 'english']);
  assert.equal(change(both, 'en').content, both.content);
  assert.equal(change(change(both, 'en'), 'la').content, 'Ma<b>gní</b>ficat');
});

test('a psalm and its first verse with notes are one psalm when its language changes', () => {
  const verse: Block = { id: 'v', type: 'first-verse', content: 'Ma<b>gní</b>ficat', gabcScore: '(c4)', psalmNumber: 'Magnificat' };
  const rest: Block = { id: 'r', type: 'psalm', content: 'et exsultávit', psalmNumber: 'Magnificat' };
  const { from, whole } = wholePsalm([verse, rest], 1);
  assert.deepEqual([from, whole.id, whole.originalContent], [0, 'r', 'Magníficat\net exsultávit']);
  const antiphon: Block = { id: 'a', type: 'antiphon', content: 'Ant. O', gabcScore: '(c4)' };
  assert.equal(wholePsalm([antiphon, rest], 1).from, 1);
});
