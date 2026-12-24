import assert from 'node:assert/strict';
import test from 'node:test';
import { fixAntiphonScore, fixAntiphonText, fixVerseStops } from './antiphon-fixes';

test('an antiphon misprinted in its score is mended in the score and in the text', () => {
  const text = 'Sitívit in me ánima mea, Deus meus.';
  const score = 'Si(g)tí(j)vit(ig) in(i) me(j) á(h)ni(h)ma(g)';
  assert.equal(fixAntiphonText(text), 'Sitívit in te ánima mea, Deus meus.');
  assert.equal(fixAntiphonScore(score, text), 'Si(g)tí(j)vit(ig) in(i) te(j) á(h)ni(h)ma(g)');
  assert.equal(fixAntiphonScore(score, 'another antiphon'), score);
});

test('«Salvos nos fac, Dómine» has the commas of its vocative', () => {
  const text = 'Salvos nos fac Dómine cóngrega nos de natiónibus.';
  assert.equal(fixAntiphonText(text), 'Salvos nos fac, Dómine, cóngrega nos de natiónibus.');
  assert.equal(fixAntiphonScore('fac(ef) Dó(g)mi(fe)ne(d) (,) cón(fe)', text), 'fac,(ef) Dó(g)mi(fe)ne,(d) (,) cón(fe)');
});

test('a psalm verse printed once without its stop has it, plain or pointed', () => {
  assert.equal(fixVerseStops('et multæ misericórdiæ ómnibus invocántibus te\n\n6 Áuribus'), 'et multæ misericórdiæ ómnibus invocántibus te.\n\n6 Áuribus');
  assert.equal(fixVerseStops('ómnibus invo<i>cánti</i><b>bus</b> te'), 'ómnibus invo<i>cánti</i><b>bus</b> te.');
  assert.equal(fixVerseStops('sedes domus David.'), 'sedes domus David.');
});

test('a vocative has its comma in the antiphon and over its notes', () => {
  assert.equal(fixAntiphonText('Cor mundum crea in me Deus; spíritum'), 'Cor mundum crea in me, Deus; spíritum');
  assert.equal(fixAntiphonScore('in(gh>) me(f) De(f)us;(d)', 'Cor mundum crea in me Deus; spíritum'), 'in(gh>) me,(f) De(f)us;(d)');
  assert.equal(fixAntiphonScore('Tu(e) Dó(f)mi(h)ne(hg)', 'Tu Dómine universórum, qui'), 'Tu,(e) Dó(f)mi(h)ne(hg)');
});
