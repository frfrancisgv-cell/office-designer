import assert from 'node:assert/strict';
import test from 'node:test';
import { numberScoreStanzas, partNumberedStanzas, partStanzas, scoreStanzas, stanzasByShortest, unnumberedStanzas } from './hymn-text';

test('a hymn written without its stanzas is parted as its score closes them', () => {
  const score = 'name:x;\n%%\n(c4) A(f)b(g) (::) c(f)d(g) (::) A(f)men.(g) (::)';
  assert.equal(scoreStanzas(score), 2);
  assert.equal(partStanzas('one\ntwo\nthree\nfour\nAmen.', 2), 'one\ntwo\n\nthree\nfour\nAmen.');
  assert.equal(partStanzas('one\ntwo\nthree', 2), 'one\ntwo\nthree');
  assert.equal(partStanzas('one\n\ntwo', 2), 'one\n\ntwo');
  assert.equal(partStanzas('a\nb\n\nc\nd\ne\nf\nAmen.', 3), 'a\nb\n\nc\nd\n\ne\nf\nAmen.');
  assert.equal(unnumberedStanzas('one\ntwo\n2. three\nfour\n3. five\nsix'), 'one\ntwo\n\nthree\nfour\n\nfive\nsix');
  // «Vir celse» has one stanza for a pope, a bishop or a priest: each is parted and says whom it is for.
  assert.equal(unnumberedStanzas('one\n2. two\n[alt:For a pope:] 3. three\n[alt:For a bishop:] 3. four\n4. five'),
    'one\n\ntwo\n\n[alt:For a pope:] three\n\n[alt:For a bishop:] four\n\nfive');
});

test('a hymn is cited without the words that belong to its second line', async () => {
  const { hymnCue } = await import('./hymn-text');
  assert.equal(hymnCue('God, creator of all things and ruler of the heavens, clothing'), 'God, creator of all things and ruler of the heavens');
  assert.equal(hymnCue('God, who are the light of heaven and sower of light, who, with'), 'God, who are the light of heaven and sower of light');
  assert.equal(hymnCue('The sun, behold, slowly setting, sadly leaves'), 'The sun, behold, slowly setting');
  assert.equal(hymnCue('Jesus, our redemption,'), 'Jesus, our redemption');
  assert.equal(hymnCue('Come, Creator Spirit,'), 'Come, Creator Spirit');
  assert.equal(hymnCue('Save us, Redeemer,'), 'Save us, Redeemer');
  assert.equal(hymnCue('Night, and darkness, and clouds, confused and troubled things of the world'), 'Night, and darkness, and clouds, confused and troubled things of the world');
});

test('numbers a score\'s stanzas in order, whatever form its numbers had', () => {
  assert.equal(numberScoreStanzas('%%\n(c4) A(f) (::) <c>2.</c> B(f) (::) <c>3.</c> C(f) (::) 3. D(f) (::) + 5. E(f) (::)'),
    '%%\n(c4) A(f) (::) <c>2.</c> B(f) (::) <c>3.</c> C(f) (::) <c>4.</c> D(f) (::) <c>5.</c> E(f) (::)');
  assert.equal(numberScoreStanzas('%%\n(c4) A(f) 2,(::) B(f) (::)'), '%%\n(c4) A(f) (::) <c>2.</c> B(f) (::)');
  const bare = '%%\n(c4) A(f) (::) B(f) (::) C(f) (::) A(f)men.(f) (::)';
  assert.equal(numberScoreStanzas(bare, 'a\n\nb\n\nc\nAmen.'), '%%\n(c4) A(f) (::)\n<c>2.</c> B(f) (::)\n<c>3.</c> C(f) (::) A(f)men.(f) (::)');
  assert.equal(numberScoreStanzas(bare, 'a, b, c'), bare);
  const forPope = '%%\n(c4) A(f) (::) [alt:Pro papa:] <c>2.</c> B(f) (::) [alt:Pro episcopo:] <c>2.</c> C(f) (::)';
  assert.equal(numberScoreStanzas(forPope), forPope);
});

test('begins a stanza at each number of a hymn\'s text', () => {
  assert.equal(partNumberedStanzas('one,\ntwo. 2,\nThree,\nfour. 3.Five.\nAmen.'), 'one,\ntwo.\n\n2. Three,\nfour.\n\n3. Five.\nAmen.');
  assert.equal(partNumberedStanzas('one\n\n[alt:Pro papa:] 2.Tu'), 'one\n\n[alt:Pro papa:] 2. Tu');
  assert.equal(partNumberedStanzas('a\nb\na\nb\n\n2. c'), 'a\nb\n\n2. c');
  assert.equal(partNumberedStanzas('one\n\n2. two\n\n+ 5. three'), 'one\n\n2. two\n\n3. three');
});

test('a hymn without a score is parted by its shortest stanza', () => {
  const four = 'a\nb\nc\nd';
  assert.equal(stanzasByShortest(`${four}\n\n${four}\n${four}`, `${four}\n\n${four}\n${four}`), 3);
  assert.equal(stanzasByShortest(`${four}\n\n${four}\n${four}`, `${four}\n\n${four}`), 2);
  assert.equal(stanzasByShortest('a\nb\n\nc\nd\ne\nf', 'a\nb\n\nc\nd\ne\nf'), 2);
});
