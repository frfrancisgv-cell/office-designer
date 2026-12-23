import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pointPhilipThomas } from './engine';

test('the short mediation formulas put the rising syllable immediately before the accent', () => {
  for (const tone of ['2', '5', '8'] as const) {
    const result = pointPhilipThomas('The Lórd is my refuge', 'mediation', tone);
    // 2025: tones 2, 5 and 8 underline the rising syllable and leave the accent plain.
    assert.ok(result.syllables.some(s => s.mark === 'U'));
    assert.ok(!result.syllables.some(s => s.mark === 'B'));
    const old = pointPhilipThomas('The Lórd is my refuge', 'mediation', tone, { tones: '2024', convention: '2024' });
    assert.deepEqual(old.syllables.slice(-3).map(s => s.mark), ['U', '', '']);
  }
});

test('tone one uses two mediation accents and two preparations at the ending', () => {
  const mediation = pointPhilipThomas('The Lórd is my shépherd and I shall not want', 'mediation', '1');
  assert.equal(mediation.syllables.findLast(s => s.role === 'accent')?.text, 'want');
  assert.ok(mediation.syllables.some(s => s.role === 'preparatory'));
  const termination = pointPhilipThomas('The Lórd is my shépherd and I shall not want', 'termination', '1');
  assert.deepEqual(termination.syllables.slice(-3).map(s => s.mark), ['I', 'I', 'B']);
});

test('the remaining tones expose their cadence families', () => {
  for (const tone of ['3', '4', '5', '6', '7', '8', 'peregrinus'] as const) {
    for (const cadence of ['mediation', 'termination', 'flex'] as const) {
      const result = pointPhilipThomas('Bless the Lórd with all your hárt', cadence, tone);
      assert.ok(result.syllables.some(s => s.mark === 'B' || (cadence === 'flex' && s.mark === 'I')
        || (cadence === 'mediation' && (tone === '5' || tone === '8') && s.mark === 'U')
        || (tone === '8' && cadence === 'termination' && s.mark === 'I')), `${tone} ${cadence}`);
      assert.ok(result.syllables.every(s => s.note), `${tone} ${cadence} notes`);
    }
  }
});

test('2025 typography keeps flexes italic and suppresses tone 5/8 mediation bold', () => {
  const flex = pointPhilipThomas('The Lord is my refuge', 'flex', '8');
  assert.deepEqual(flex.syllables.slice(-2).map(s => s.mark), ['I', 'I']);
  for (const tone of ['5', '8'] as const) {
    const mediation = pointPhilipThomas('Sing a new song to the Lord', 'mediation', tone);
    assert.ok(mediation.syllables.some(s => s.mark === 'U'));
    assert.equal(mediation.syllables.some(s => s.mark === 'B'), false);
  }
});

test('2025 tone 8 termination has two separated italics and no accent glyph', () => {
  const result = pointPhilipThomas('The work of human hands', 'termination', '8');
  assert.deepEqual(result.syllables.map(s => s.mark), ['', 'I', '', 'I', '', '']);
  assert.equal(result.syllables.some(s => s.mark === 'B'), false);
});

test('2025 object pronouns follow preposition and verb context', () => {
  const prepositional = pointPhilipThomas('My soul clings fast to you', 'mediation', '1').syllables;
  assert.equal(prepositional.at(-1)?.mark, 'B');
  assert.equal(prepositional.at(-3)?.mark, 'I');
  const verbal = pointPhilipThomas('your right hand upholds me', 'termination', '1').syllables;
  assert.equal(verbal.at(-1)?.mark, '');
  assert.equal(verbal.at(-2)?.mark, 'B');
  const like = pointPhilipThomas('to be like them', 'mediation', '8').syllables;
  assert.equal(like.at(-2)?.mark, 'U');
  assert.equal(like.at(-1)?.mark, '');
});

test('2025 tone 1 mediation counts subject I and keeps the redemption inner stress', () => {
  const dawn = pointPhilipThomas('O God, you are my God; at dawn I seek you', 'mediation', '1').syllables;
  assert.equal(dawn.find(s => s.text === 'I')?.mark, 'I');
  const redemption = pointPhilipThomas('In him we have redemption through his blood', 'mediation', '7').syllables;
  assert.equal(redemption.find(s => s.text === 'demp')?.mark, 'B');
  assert.equal(redemption.find(s => s.text === 'him')?.mark, '');
});

const marked = (line: string, cadence: 'mediation' | 'termination', tone: '1' | '5' | '7') =>
  pointPhilipThomas(line, cadence, tone).syllables.map((s) => (s.mark ? `${s.mark}:${s.text}` : '')).filter(Boolean).join(' ');

test('the Glory Be in tones 1 and 7 is accented as his 2025 pages print it', () => {
  for (const tone of ['1', '7'] as const) {
    assert.equal(marked('Glory be to the Father, and to the Son', 'mediation', tone), 'B:Fa I:to B:Son');
  }
  assert.equal(marked('and to the Holy Spirit', 'termination', '1'), 'I:Ho I:ly B:Spi');
  assert.equal(marked('and to the Holy Spirit', 'termination', '7'), 'I:to I:the B:Ho I:ly B:Spi');
  assert.equal(marked('world without end. Amen', 'termination', '1'), 'I:end I:A B:men');
  assert.equal(marked('world without end. Amen', 'termination', '7'), 'I:with I:out B:end I:A B:men');
});

test('an inner accent never falls on a syllable its word leaves weak', () => {
  assert.match(marked('all generations will call me blessed', 'termination', '5'), /^B:ra I:me B:/);
  assert.match(marked('the Prophet of the Most High', 'termination', '5'), /^B:Pro\w* I:Most B:High$/);
  // A small word keeps the accent, as he prints it (Psalm 149).
  assert.match(marked('and rejoice as they take their rest', 'termination', '5'), /^B:as I:their B:rest$/);
});
