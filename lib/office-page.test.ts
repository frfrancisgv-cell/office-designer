import test from 'node:test';
import assert from 'node:assert/strict';
import type { Block } from './types';
import { DEFAULT_OFFICE_SETTINGS } from './office-settings';
import { fillsTwoColumns, officePage } from './office-page';
import { hymnInColumns } from './psalter-book/psalm-rows';
import { headCase as onScreen } from './office-to-book';
import { headCase } from './latex/book-renderer';

const office: Block[] = [
  { id: 'a', type: 'heading', content: 'LAUDS — Morning Prayer' },
  { id: 'b', type: 'subheading', content: 'Wednesday, December 23, 2026' },
  { id: 'c', type: 'subheading', content: 'December 23' },
  { id: 'd', type: 'heading', content: 'READING' },
  { id: 'e', type: 'text', content: 'Is 7, 14\nBehold.' },
  { id: 'f', type: 'page-break', content: '' },
  { id: 'g', type: 'hymn', content: 'Words', musicDataUri: 'data:image/png;base64,AAAA' },
];

test('the page has every block once, the day over the Hour, and nothing for a line the PDF leaves out', () => {
  const { groups } = officePage(office, DEFAULT_OFFICE_SETTINGS);
  assert.deepEqual(groups.map(g => office[g.index].id).sort(), ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.ok(groups.findIndex(g => g.index === 1) < groups.findIndex(g => g.index === 0));
  const prints = (id: string) => groups.find(g => office[g.index].id === id)!.prints;
  assert.deepEqual(prints('c'), []);
  assert.deepEqual(prints('f'), []);
  assert.equal(prints('b')[0].type, 'day-heading');
  assert.match(prints('d')[0].textEn, /READING \(Is 7, 14\)/);
  assert.equal(prints('e')[0].textEn, 'Behold.');
  assert.equal(prints('g').length, 1);
});

test('a title is written the same on the screen and in the PDF', () => {
  for (const title of ['THURSDAY OF WEEK III', 'LAUDS — Morning Prayer', 'OFFICE OF READINGS', 'SAINT JOHN OF THE CROSS']) assert.equal(onScreen(title), headCase(title));
});

test('a psalm has two columns only where it fills them', () => {
  const lines = (n: number) => Array(n).fill('O Lord, hear my voice.').join('\n');
  assert.equal(fillsTwoColumns(`${lines(4)}\n\n${lines(4)}`), true);
  assert.equal(fillsTwoColumns(lines(4)), false);
  assert.equal(fillsTwoColumns(lines(10)), false);
  // Longer than ten lines, a strophe is parted between the columns, as in the PDF.
  assert.equal(fillsTwoColumns(lines(11)), true);
  assert.equal(fillsTwoColumns(''), false);
});

test('a hymn without its notes has two columns where it has four stanzas of short lines', () => {
  const stanzas = (n: number, line: string) => Array(n).fill(Array(4).fill(line).join('\n')).join('\n\n');
  assert.equal(hymnInColumns(stanzas(4, 'O Trinity of blessed light,')), true);
  assert.equal(hymnInColumns(stanzas(3, 'O Trinity of blessed light,')), false);
  assert.equal(hymnInColumns(stanzas(4, 'O Trinity of blessed light, O Unity of princely might,')), false);
});

test('a psalm’s first verse with its notes is not printed again in words', () => {
  const blocks = [
    { id: 'h', type: 'heading', content: 'GOSPEL CANTICLE' },
    { id: 'v', type: 'antiphon', content: 'Ma<b>gní</b>ficat *\nánima mea <b>Dó</b>minum,', gabcScore: '(c4) Ma(f)gní(g)fi(h)cat(h) *(:) á(h)ni(h)ma(h) me(g)a(h) Dó(j)mi(h)num,(h) (::)', psalmNumber: 'Magnificat', lang: 'la' },
    { id: 'p', type: 'psalm', content: 'et exsultávit spíritus meus *\nin Deo salvatóre meo,', psalmNumber: 'Magnificat', lang: 'la' },
  ] as Block[];
  const { groups } = officePage(blocks, DEFAULT_OFFICE_SETTINGS);
  const prints = groups.flatMap(group => group.prints);
  assert.equal(prints.filter(print => print.gabcScore).length, 1);
  assert.ok(!prints.some(print => /nima mea/.test(print.textLa + print.textEn)));
});
