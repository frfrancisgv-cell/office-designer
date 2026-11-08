import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeDiscernedLine, applyDiscernedLine, applyDiscernedTone1, pointDiscernedTone, pointDiscernedTone1, verifyDiscernedLessons } from './discerned-engine';
import { copySystemTone, listSystemTones } from './system-tones';
import { DEFAULT_DISCERNED_RULE, learnDiscernedCadence, type DiscernedToneRule } from './creator';
import { accentuateEnglish } from './english-phonetic';

const samples = { first: 'O Gód, you are my Gód; at dawn I séek you;', termination: 'for yóu my sóul is thírsting.', flex: 'My bódy pínes for yóu' };
function builtIn(kind: string): { rule: DiscernedToneRule; clef: string } {
  const number = kind.replace('tone-', '');
  const variant = number === '1' ? 'D' : number === '3' ? 'g2' : number === '8' ? 'G' : '';
  const entry = listSystemTones().find(t => t.backend === 'discerned' && t.tone === number && t.variant === variant)!;
  const tone = copySystemTone(entry.id, samples, 'en').tone;
  if (['1', '3', '8'].includes(number)) tone.discerned!.useRule = {
    mediation: ['1', '3'].includes(number), ending: ['1', '3', '8'].includes(number),
  };
  return { rule: tone.discerned!, clef: tone.clef };
}

test('discerns pronouns as minor stresses in long gaps without changing major stresses', () => {
  const syllables = analyzeDiscernedLine('O Gód, you are my Gód, for you I lóng');
  assert.deepEqual(
    syllables.filter(s => s.stress !== 'none').map(s => [s.text.replace(/[^\p{L}\p{M}]/gu, ''), s.stress]),
    [['Gód', 'major'], ['you', 'minor'], ['Gód', 'major'], ['you', 'minor'], ['lóng', 'major']],
  );
});

test('notes taught on one mediant become a deterministic rule on another line', () => {
  const model = analyzeDiscernedLine('O Gód for you Lórd').map((s, i) => ({
    ...s,
    // E is deliberately not the built-in passing note: this proves that the
    // next line follows the user's sung example, not the catalogue default.
    notes: ['h', 'ixi', 'h', 'e', 'h'][i],
  }));
  const learned = learnDiscernedCadence(DEFAULT_DISCERNED_RULE, model, 'mediation', { text: 'O Gód for you Lórd', intoned: true });
  const proposed = applyDiscernedLine('The Gód for us Lórd now', 'mediation', learned)!;
  assert.deepEqual(proposed.syllables.map(s => s.notes), ['h', 'ixi', 'h', 'e', 'h', 'h']);
  assert.deepEqual(verifyDiscernedLessons(learned), []);
  assert.match(verifyDiscernedLessons({ ...learned, mediation: { ...learned.mediation, passing: 'g' } })[0], /expected e, now g/);
});

test('notes taught on one ending govern the next ending through textual accents', () => {
  const model = analyzeDiscernedLine('for yóu I lóng').map((s, i) => ({
    ...s,
    // Likewise, E-C is a user correction rather than Tone 1's F-D close.
    notes: ['h', 'g', 'e', 'c'][i],
  }));
  const learned = learnDiscernedCadence(DEFAULT_DISCERNED_RULE, model, 'ending', { text: 'for yóu I lóng' });
  const proposed = pointDiscernedTone('The Lórd is líght * for Gód we síng', learned);
  assert.equal(learned.useRule!.ending, false);
  assert.deepEqual(proposed.trace[1].syllables.map(s => s.notes), ['h', 'g', 'e', 'c']);
  assert.deepEqual(verifyDiscernedLessons(learned), []);
});

test('minor stress chooses the rhythmic middle when a pronoun crowds the next major stress', () => {
  const syllables = analyzeDiscernedLine('my Gód; at dawn I séek you');
  assert.equal(syllables.find(s => s.stress === 'minor')?.text, 'dawn');
});

test('the editable stress policy changes when and how a minor stress is chosen', () => {
  assert.equal(analyzeDiscernedLine('Gód for you in the Lórd', { minorAfter: 5, prefer: 'word', allowGlue: false })
    .some(s => s.stress === 'minor'), false);
  const glue = analyzeDiscernedLine('Gód of the and to Lórd', { minorAfter: 2, prefer: 'center', allowGlue: true });
  assert.ok(glue.some(s => s.stress === 'minor'));
});

test('the syllable-map override changes a word stress everywhere it occurs', () => {
  const policy = { minorAfter: 2, prefer: 'word' as const, allowGlue: false, overrides: { 'god:0': 'none' as const, 'you:0': 'major' as const } };
  const result = analyzeDiscernedLine('Gód, you are my Lórd; God with you', policy);
  assert.ok(result.filter(s => s.key === 'god:0').every(s => s.stress === 'none'));
  assert.ok(result.filter(s => s.key === 'you:0').every(s => s.stress === 'major'));
});

test('a contextual syllable-map correction changes only its matching half-line', () => {
  const source = analyzeDiscernedLine('Gód, you are my Lórd');
  const occurrence = source.find(s => s.key === 'god:0')!.occurrenceKey!;
  const policy = { minorAfter: 2, prefer: 'word' as const, allowGlue: false, occurrences: { [occurrence]: 'none' as const } };
  assert.equal(analyzeDiscernedLine('Gód, you are my Lórd', policy).find(s => s.key === 'god:0')?.stress, 'none');
  assert.equal(analyzeDiscernedLine('Gód before the Lórd', policy).find(s => s.key === 'god:0')?.stress, 'major');
});

test('Tone 1 mediation handles one and two intervening syllables', () => {
  assert.deepEqual(
    applyDiscernedTone1('the Lórd our Gód', 'mediation').syllables.map(s => s.notes),
    ['h', 'ixih', 'g', 'h'],
  );
  assert.deepEqual(
    applyDiscernedTone1('the Lórd is our Gód', 'mediation').syllables.map(s => s.notes),
    ['h', 'ixi', 'h', 'g', 'h'],
  );
});

test('Tone 1 reads its editable one- and two-gap realizations', () => {
  const one = { ...DEFAULT_DISCERNED_RULE, distance: { ...DEFAULT_DISCERNED_RULE.distance!, oneGap: 'step' as const } };
  assert.deepEqual(applyDiscernedTone1('the Lórd our Gód', 'mediation', one).syllables.map(s => s.notes), ['h', 'ixi', 'g', 'h']);
  const two = { ...DEFAULT_DISCERNED_RULE, distance: { ...DEFAULT_DISCERNED_RULE.distance!, twoGap: 'passing-return' as const } };
  assert.deepEqual(applyDiscernedTone1('the Lórd is our Gód', 'mediation', two).syllables.map(s => s.notes), ['h', 'ixi', 'g', 'h', 'h']);
});

test('Tone 1 ending puts G F before the last stress and D from it onward', () => {
  assert.deepEqual(
    applyDiscernedTone1('for you I lóng today', 'ending').syllables.map(s => s.notes),
    ['h', 'g', 'f', 'd', 'd', 'd'],
  );
});

test('every representative Tone 1 ending obeys G F before the last major stress and D thereafter', () => {
  const lines = [
    'for you my soul is thirsting.',
    'like a dry, weary land without water.',
    'to behold your strength and your glory.',
    'my lips will speak your praise.',
    'in your name I will lift up my hands.',
    'with joyful lips, my mouth shall praise you.',
    'I muse on you through the watches of the night.',
    'in the shadow of your wings I rejoice.',
    'your right hand upholds me.',
  ];
  for (const line of lines) {
    const result = applyDiscernedTone1(accentuateEnglish(line), 'ending').syllables;
    const last = result.findLastIndex(s => s.stress === 'major');
    assert.ok(last >= 2, line);
    assert.equal(result[last - 2].notes, 'g', line);
    assert.equal(result[last - 1].notes, 'f', line);
    assert.ok(result.slice(last).every(s => s.notes === 'd'), line);
  }
});

test('Tone 1 mediation follows both long-gap branches when no minor stress is suitable', () => {
  assert.deepEqual(
    applyDiscernedTone1('Lórd of the and Gód', 'mediation').syllables.map(s => s.notes),
    ['ixi', 'h', 'g', 'h', 'h'],
  );
  assert.deepEqual(
    applyDiscernedTone1('Lórd of the and Gód today', 'mediation').syllables.map(s => s.notes),
    ['ixi', 'h', 'h', 'g', 'h', 'h', 'h'],
  );
});

test('short and dictionary-unaccented lines retain a defined final phrase stress', () => {
  const short = applyDiscernedTone1('Gód', 'ending');
  assert.deepEqual(short.syllables.map(s => s.notes), ['d']);
  assert.match(short.warnings[0], /fewer than two syllables/);
  const unaccented = applyDiscernedTone1('the and of', 'mediation');
  assert.deepEqual(unaccented.syllables.map(s => s.notes), ['h', 'h', 'h']);
  assert.equal(unaccented.syllables.at(-1)?.stress, 'major');
  assert.match(unaccented.warnings[0], /needs two stresses/);
});

test('standalone verse numbers do not become phantom score syllables', () => {
  const syllables = analyzeDiscernedLine('[48] Blést be the Lórd, God of Ísrael,');
  assert.equal(syllables[0].text, 'Blést');
  assert.ok(syllables.every(s => /[\p{L}\p{M}]/u.test(s.text)));
});

test('the editable short-line policy can leave an unfit cadence on the tenor', () => {
  const rule = { ...DEFAULT_DISCERNED_RULE, shortLine: 'recite' as const };
  const result = applyDiscernedTone1('Gód', 'ending', rule);
  assert.deepEqual(result.syllables.map(s => s.notes), ['h']);
  assert.match(result.warnings[0], /remains on/);
});

test('an unspecified flex stays on A and is reported', () => {
  const flex = applyDiscernedTone1('O Gód, you are my Gód', 'flex');
  assert.ok(flex.syllables.every(s => s.notes === 'h'));
  assert.match(flex.warnings[0], /flex was not supplied/);
});

test('complete result is direct GABC rather than a fixed tone formula', () => {
  const result = pointDiscernedTone1('1 The Lórd is our Gód * for you I lóng.');
  assert.match(result.gabc, /^\(c4\) /);
  assert.match(result.gabc, /Lórd\(ixi\).*our\(g\).*Gód\(h\.\) \*\(:\)/);
  assert.match(result.gabc, /you\(g\) I\(f\) lóng\.\(d\.\)/);
  assert.equal(result.accentsDerived, false);
  assert.deepEqual(result.inferences, []);
});

test('complete result reports inferred minor stresses separately from warnings', () => {
  const result = pointDiscernedTone1('O God, you are my God, for you I long * for you my soul is thirsting.');
  assert.equal(result.accentsDerived, true);
  assert.ok(result.inferences.some(message => message.includes('“you”')));
  assert.deepEqual(result.warnings, []);
});

test('Tone 2 uses its inherited Gregorian melody', () => {
  const { rule, clef } = builtIn('tone-2');
  const result = pointDiscernedTone('O Gód, you are my Gód; at dawn I séek you; * for yóu my sóul is thírsting.', rule, clef);
  assert.match(result.gabc, /^\(f3\) O\(e\) Gód,\(f\)/);
  assert.match(result.gabc, /sóul\(h\) is\(g\) thír\(e\)sting\.\(f\.\)/);
  assert.ok(result.trace[0].syllables.some(s => s.notes !== rule.reciting), 'the concrete Gregorian notes are visible in the trace');
});

test('an inherited conditional tone intones the first verse only', () => {
  const { rule, clef } = builtIn('tone-2');
  const result = pointDiscernedTone(
    'O Gód, you are my Gód * for yóu my sóul is thírsting.\nThe Lórd is my líght * whom shall I féar?',
    rule,
    clef,
  );
  const verses = result.gabc.split('(::)');
  assert.match(verses[0].split('*(:)')[0], /O\(e\) Gód,\(f\)/, 'verse 1 keeps the intonation');
  assert.doesNotMatch(verses[1].split('*(:)')[0], /The\(e\) Lórd\(f\)/, 'verse 2 does not repeat it');
  assert.match(verses[1].split('*(:)')[0], /The\(h\)/, 'verse 2 begins on the tenor');
});

test('inherited previews honor contextual corrections without reporting them as inferred', () => {
  const { rule, clef } = builtIn('tone-2');
  const line = 'O Gód, you are my Lórd';
  const occurrenceKey = analyzeDiscernedLine(line).find(s => s.key === 'you:0')!.occurrenceKey!;
  const corrected = { ...rule, stress: { ...rule.stress!, occurrences: { [occurrenceKey]: 'minor' as const } } };
  const result = pointDiscernedTone(`${line} * for yóu I lóng.`, corrected, clef);
  assert.equal(result.trace[0].syllables.find(s => s.key === 'you:0')?.stress, 'minor');
  assert.ok(result.inferences.every(message => !message.startsWith(`${line}:`)));
});

test('a major-stress correction changes an inherited Gregorian cadence, not only its map', () => {
  const { rule, clef } = builtIn('tone-5');
  const line = 'for Gód, you are my Lórd today';
  const occurrenceKey = analyzeDiscernedLine(line).find(s => s.key === 'lord:0')!.occurrenceKey!;
  const corrected = { ...rule, stress: { ...rule.stress!, occurrences: { [occurrenceKey]: 'none' as const } } };
  const original = pointDiscernedTone(`The Lórd is líght * ${line}`, rule, clef).gabc;
  const changed = pointDiscernedTone(`The Lórd is líght * ${line}`, corrected, clef).gabc;
  assert.notEqual(changed, original);
  assert.equal(pointDiscernedTone(`The Lórd is líght * ${line}`, corrected, clef).trace[1].syllables.find(s => s.key === 'lord:0')?.stress, 'none');
});

test('an inferred secondary stress is only a candidate until the learned rule promotes it', () => {
  const { rule, clef } = builtIn('tone-5');
  const text = 'The Lórd is líght * Gód for you in the Lórd today.';
  const withMinor = pointDiscernedTone(text, rule, clef);
  const withoutMinor = pointDiscernedTone(text, { ...rule, stress: { ...rule.stress!, minorAfter: 12 } }, clef);
  const promoted = pointDiscernedTone(text, { ...rule, minorAnchors: { mediation: false, ending: true } }, clef);
  assert.ok(withMinor.trace[1].syllables.some(s => s.stress === 'minor' && s.inferred));
  assert.equal(withMinor.gabc, withoutMinor.gabc);
  assert.notEqual(promoted.gabc, withoutMinor.gabc);
});

test('fully inherited conditional tones 4, 5, 6, and Peregrinus all produce a complete score', () => {
  for (const [number, variant] of [['4', 'g'], ['4', 'E'], ['5', ''], ['6', ''], ['Peregrinus', '']] as const) {
    const entry = listSystemTones().find(t => t.backend === 'discerned' && t.tone === number && t.variant === variant)!;
    const tone = copySystemTone(entry.id, samples, 'en').tone;
    const result = pointDiscernedTone('O Gód, you are my Gód; * for yóu my sóul is thírsting.', tone.discerned!, tone.clef);
    assert.match(result.gabc, new RegExp(`^\\(${tone.clef}\\)`), number);
    assert.match(result.gabc, /thír/, number);
    assert.match(result.gabc, /\(::\)/, number);
  }
});

test('Tone 3 places its supplied mediation and chooses its ending start', () => {
  const { rule, clef } = builtIn('tone-3');
  const result = pointDiscernedTone('O Gód, you are my Gód; at dawn I séek you; * for yóu my sóul is thírsting.', rule, clef);
  assert.match(result.gabc, /dawn\(i\) I\(h\) séek\(j\)/);
  assert.match(result.gabc, /sóul\(h\) is\(ji\) thír\(h\)sting\.\(g\.\)/);
});

test('Tone 7 uses Tone 1 spacing at the mediation and keeps the selected Gregorian ending', () => {
  const entry = listSystemTones().find(t => t.backend === 'discerned' && t.tone === '7' && t.variant === 'c2')!;
  const tone = copySystemTone(entry.id, samples, 'en').tone;
  const rule = { ...tone.discerned!, minorAnchors: { mediation: true, ending: false } };
  const result = pointDiscernedTone('O Gód, you are my Gód; at dawn I séek you; * for yóu my sóul is thírsting.', rule, tone.clef);
  assert.match(result.gabc, /dawn\(ki\) I\(j\) séek\(i\)/);
  assert.match(result.gabc, /thír\(h\)sting\.\(ih\.\)/);
});

test('Tone 8 starts fourth or fifth from the end, returns to C off stress, and permits A then G', () => {
  const { rule, clef } = builtIn('tone-8');
  const result = pointDiscernedTone('O Gód, you are my Gód; at dawn I séek you; * for yóu my sóul is thírsting.', rule, clef);
  assert.match(result.gabc, /sóul\(i\) is\(j\) thír\(h\)sting\.\(g\.\)/);
});

test('Tone 8 reports the short lines on which its fourth/fifth and unstressed-C constraints cannot all fit', () => {
  const { rule } = builtIn('tone-8');
  assert.match(applyDiscernedLine('Lórd', 'ending', rule)!.warnings.join(' '), /too short/);
  assert.match(applyDiscernedLine('the Lórd is góod', 'ending', rule)!.warnings.join(' '), /return to C off a stress/);
});

test('Tone 8 reads its editable from-the-end placement policy', () => {
  const { rule } = builtIn('tone-8');
  const custom = { ...rule, placement: { preferredFromEnd: [3, 4] as [number, number], strongFromEnd: 5, avoidReturnStress: false } };
  const result = applyDiscernedLine('the Lórd is my líght for éver', 'ending', custom)!;
  const n = result.syllables.length;
  assert.ok([n - 4, n - 3].some(i => result.syllables[i]?.notes.startsWith(custom.ending.preparations[0])));
});
