import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gabcText } from './gabc-text';
import divisions from '../../data/english-word-divisions.json' with { type: 'json' };
import english from '../../data/hymns-metrical.en.json' with { type: 'json' };
import { hymnPattern, sungSyllables, underlayHymn } from './hymn-underlay';

const notes = (g: string) => [...g.matchAll(/\(([^()]*)\)/g)].map((m) => m[1]).join(' ');
const TWO = 'name: x;\n%%\n(c4) A(ffe)ve(d\') ma(c)ris(dfd\') stel(e)la,(e.) (,) De(g)i(h) Ma(h)ter(h) al(g.)ma.(g.) (::) <c>2.</c> Su(ffe)mens(d\') il(c)lud(dfd\') A(e)ve(e.) (,) Ga(g)bri(h)é(h)lis(h) o(g.)re.(g.) (::) A(ed)men.(d.) (::)';

test('the English goes under the same notes, bars and Amen untouched', () => {
  assert.deepEqual(hymnPattern(TWO), [[6, 6], [6, 6]]);
  const en = underlayHymn(TWO, [['Hail, O Star of Ocean,', 'God’s own loving Mother.'], ['Taking up the Ave', 'spoken by the angel.']])!;
  assert.equal(notes(en), notes(TWO));
  assert.match(gabcText(en), /Hail, O Star of Ocean,/);
  assert.match(en, /<c>2\.<\/c> Tak\(ffe\)ing\(d'\) up/);
  assert.match(en, /A\(ed\)men/);
});

test('a line with a syllable too many or too few is refused, never squeezed', () => {
  assert.equal(underlayHymn(TWO, [['Hail, O Star of the Ocean,', 'God’s own loving Mother.'], ['Taking up the Ave', 'spoken by the angel.']]), undefined);
  assert.equal(underlayHymn(TWO, [['Hail, O Star of Ocean,', 'God’s own loving Mother.']]), undefined);
});

test('a first-stanza score is written out for every stanza', () => {
  const one = '%%\n(c4)Nunc,(h) San(h)cte,(h) (,) no(h)bis.(g.) (::) A(gh)men.(g.) (::)';
  const en = underlayHymn(one, [['Come now, Lord,', 'to us.'], ['Praise to him', 'always.']])!;
  assert.equal(notes(en), 'c4 h h h , h g. :: h h h , h g. :: gh g. ::');
  assert.match(en, /2\. Praise\(h\)/);
  assert.equal(notes(underlayHymn(one, [['Come now, Lord,', 'to us.'], ['Praise to him', 'always.']], false)!), notes(one));
});

test('an Amen after each of several last stanzas is no stanza, and their rubrics are in English', () => {
  const dead = '%%\n(c4)Spes,(h) Chri(h)ste.(g.) (::) <c>2.</c> <c><i>Pro uno defuncto:</i></c> S{e}d(e) et(f) qui(g) (::) A(gh)men.(g.) (::) <c>2.</c> <c><i>Pro pluribus:</i></c> S{e}d(e) et(f) hi(g) (::) A(gh)men.(g.) (::)';
  assert.deepEqual(hymnPattern(dead), [[3], [3], [3]]);
  const en = underlayHymn(dead, [['Christ our hope,'], ['let him live'], ['let them live']])!;
  assert.equal(notes(en), notes(dead));
  assert.match(en, /<i>For a man:<\/i><\/c> let\(e\)/);
  assert.match(en, /<i>For several:<\/i>/);
  assert.equal(en.match(/men\.\(/g)!.length, 2);
});

test('syllables as the choir sings them', () => {
  assert.deepEqual(sungSyllables('And the Blood of priceless value,').map((s) => s.trim()), ['And', 'the', 'Blood', 'of', 'price', 'less', 'va', 'lue,']);
});

test('a word is parted as a dictionary parts it, and every word the hymns sing is in the list', () => {
  const parted = (s: string) => sungSyllables(s).map((x) => x.trim()).join('-');
  assert.equal(parted('Church’s'), 'Church-’s');
  assert.equal(parted('kingdom'), 'king-dom');
  assert.equal(parted('Firstborn,'), 'First-born,');
  assert.equal(parted('neighbor'), 'neigh-bor');
  assert.equal(parted('all-holy'), 'all--ho-ly');
  const missing = new Set<string>();
  const words = JSON.stringify(english.hymns, (_, v) => (typeof v === 'string' ? ` ${v} ` : v)).match(/\p{L}+(?:['’]\p{L}+)?/gu)!;
  for (const word of new Set(words)) {
    if (!(word.toLowerCase().replace(/’/g, "'") in divisions) && sungSyllables(word).length > 1) missing.add(word);
  }
  assert.deepEqual([...missing], []);
});

test('a vowel the Latin elides asks no syllable of the English', () => {
  const elided = '%%\n(c4)Sanc(g)te() u(h)tri(i)ús(h)que(g.) (::)';
  assert.deepEqual([hymnPattern(elided), hymnPattern(elided, true)], [[[6]], [[5]]]);
  const en = underlayHymn(elided, [['Spirit of them both']])!;
  assert.equal(notes(en), 'c4 g h i h g. ::');
  assert.match(gabcText(en), /Spirit of them both/);
  assert.match(underlayHymn(elided, [['the Spirit of them both']])!, /Spir\(g\)it/);
  assert.equal(underlayHymn(elided, [['Spirit of both']]), undefined);
});

test('a bar written against a word is parted from it, or a hyphen is drawn after the word', () => {
  const close = '%%\n(c4)Lu(g)ca(h)(,) lau(i)des(g.) (::)';
  assert.match(underlayHymn(close, [['people', 'singing']])!, /ple\(h\) \(,\) sin/);
});
