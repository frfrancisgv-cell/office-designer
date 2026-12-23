import assert from 'node:assert/strict';
import test from 'node:test';
import { fixAntiphonScore, fixAntiphonText } from './antiphon-fixes';

test('an antiphon misprinted in its score is mended in the score and in the text', () => {
  const text = 'Sitívit in me ánima mea, Deus meus.';
  const score = 'Si(g)tí(j)vit(ig) in(i) me(j) á(h)ni(h)ma(g)';
  assert.equal(fixAntiphonText(text), 'Sitívit in te ánima mea, Deus meus.');
  assert.equal(fixAntiphonScore(score, text), 'Si(g)tí(j)vit(ig) in(i) te(j) á(h)ni(h)ma(g)');
  assert.equal(fixAntiphonScore(score, 'another antiphon'), score);
});
