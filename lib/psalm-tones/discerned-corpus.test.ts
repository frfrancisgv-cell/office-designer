import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { applyDiscernedLine, pointDiscernedTone } from './discerned-engine';
import { copySystemTone, listSystemTones } from './system-tones';
import { noteCount, validPitch, type DiscernedToneRule } from './creator';
import { accentuateEnglish } from './english-phonetic';

const ACUTE = /[áéíóúýÁÉÍÓÚÝ]/;
const CORPUS: Array<[string, RegExp]> = [
  ['vendor/psautier/revisedGrailPsalter', /^Psalm \d/],
  ['vendor/psautier/theAbbeyPsalmsAndCanticles', /^(NT|OT) \d/],
];

/** Every editor-pointed psalm and canticle half-line in both English psalters. */
let cachedHemistichs: string[] | null = null;
function hemistichs(): string[] {
  if (cachedHemistichs) return cachedHemistichs;
  const lines: string[] = [];
  for (const [relative, isPsalm] of CORPUS) {
    const dir = path.join(process.cwd(), relative);
    for (const name of readdirSync(dir)) {
      if (!isPsalm.test(name)) continue;
      for (let line of readFileSync(path.join(dir, name), 'utf8').split('\n')) {
        line = line.replace(/^\s*\d+\s*/, '').replace(/[<>{}\\()]/g, '').trim();
        if (line && ACUTE.test(line)) lines.push(line);
      }
    }
  }
  cachedHemistichs = lines;
  return lines;
}

const samples = { first: 'The Lórd is góod', termination: 'God is lóve', flex: 'Praise the Lórd' };
function rule(id: string): DiscernedToneRule {
  const [tonePart, variantPart] = id.split(':');
  const tone = tonePart === 'tone-1' ? '1' : tonePart === 'tone-3' ? '3' : tonePart === 'tone-7' ? '7'
    : tonePart === 'tone-8' ? '8' : tonePart;
  const variant = variantPart ?? (tone === '1' ? 'D' : tone === '3' ? 'g2' : tone === '8' ? 'G' : '');
  const entry = listSystemTones().find(t => t.backend === 'discerned' && t.tone === tone && t.variant === variant)!;
  const discerned = copySystemTone(entry.id, samples, 'en').tone.discerned!;
  if (['1', '3', '8'].includes(tone)) discerned.useRule = {
    mediation: ['1', '3'].includes(tone), ending: true,
  };
  return discerned;
}

test('conditional algorithms produce valid notes on the complete pointed English psalter corpus', () => {
  const lines = hemistichs();
  assert.ok(lines.length > 8000, `expected both complete psalters, got ${lines.length} half-lines`);
  const rules = [rule('tone-1'), rule('tone-3'), rule('tone-7:a'), rule('tone-8')];
  for (const line of lines) {
    for (const conditional of rules) {
      for (const cadence of ['mediation', 'ending'] as const) {
        const result = applyDiscernedLine(line, cadence, conditional);
        if (!result) continue;
        assert.ok(result.syllables.length > 0, `${conditional.kind} ${cadence}: ${line}`);
        for (const syllable of result.syllables) {
          assert.ok(validPitch(syllable.notes) && noteCount(syllable.notes) >= 1,
            `${conditional.kind} ${cadence} gave “${syllable.notes}” to ${syllable.text}: ${line}`);
        }
      }
    }
  }
});

test('dictionary-derived stresses keep every conditional rule defined on every psalm half-line', () => {
  const rules = [rule('tone-1'), rule('tone-3'), rule('tone-7:a'), rule('tone-8')];
  for (const pointed of hemistichs()) {
    const plain = pointed.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const line = accentuateEnglish(plain);
    for (const conditional of rules) {
      for (const cadence of ['mediation', 'ending'] as const) {
        const result = applyDiscernedLine(line, cadence, conditional);
        if (!result) continue;
        assert.ok(result.syllables.some(s => s.stress === 'major'), `${conditional.kind} found no phrase stress: ${plain}`);
        assert.ok(result.syllables.every(s => validPitch(s.notes) && noteCount(s.notes) >= 1),
          `${conditional.kind} ${cadence} produced invalid notes: ${plain}`);
      }
    }
  }
});

test('Tone 1 ending obeys its G-F-D rule on every psalm half-line', () => {
  const conditional = rule('tone-1');
  for (const line of hemistichs()) {
    const result = applyDiscernedLine(line, 'ending', conditional)!;
    const last = result.syllables.findLastIndex(s => s.stress === 'major');
    assert.ok(last >= 0, `no major stress: ${line}`);
    if (last >= 2) assert.equal(result.syllables[last - 2].notes, conditional.ending.preparations[0], `G: ${line}`);
    if (last >= 1) assert.equal(result.syllables[last - 1].notes, conditional.ending.preparations[1], `F: ${line}`);
    assert.ok(result.syllables.slice(last).every(s => s.notes === conditional.ending.final), `D: ${line}`);
  }
});

test('Tones 1 and 7 mediation obey every distance branch on the complete psalter corpus', () => {
  for (const conditional of [rule('tone-1'), rule('tone-7:a')]) {
    const branches = new Set<string>();
    for (const line of hemistichs()) {
      const result = applyDiscernedLine(line, 'mediation', conditional)!;
      const stressed = result.syllables.flatMap((s, i) => s.stress === 'major'
        || (conditional.minorAnchors?.mediation && s.stress === 'minor') ? [i] : []);
      if (!stressed.length) continue;
      const last = stressed.at(-1)!;
      assert.equal(result.syllables[last].notes, conditional.mediation.return, `${conditional.kind} last stress: ${line}`);
      if (conditional.kind === 'tone-7' && conditional.mediation.close) {
        assert.ok(result.syllables.slice(last + 1).every(s => s.notes === conditional.mediation.close), `tone-7 post-accent close: ${line}`);
      }
      if (stressed.length < 2) { branches.add('single'); continue; }
      const previous = stressed.at(-2)!;
      const between = last - previous - 1;
      if (between === 1) {
        branches.add('one');
        assert.equal(result.syllables[previous].notes, conditional.mediation.previous + conditional.mediation.return, `${conditional.kind} one/slur: ${line}`);
        assert.equal(result.syllables[previous + 1].notes, conditional.mediation.passing, `${conditional.kind} one/passing: ${line}`);
      } else {
        if (between === 0) branches.add('adjacent');
        assert.equal(result.syllables[previous].notes, conditional.mediation.previous, `${conditional.kind} previous stress: ${line}`);
      }
      if (between === 2) {
        branches.add('two');
        assert.equal(result.syllables[previous + 1].notes, conditional.mediation.return, `${conditional.kind} two/return: ${line}`);
        assert.equal(result.syllables[previous + 2].notes, conditional.mediation.passing, `${conditional.kind} two/passing: ${line}`);
      } else if (between >= 3 && last === result.syllables.length - 1) {
        branches.add('long-final');
        assert.equal(result.syllables[last - 2].notes, conditional.mediation.passing, `${conditional.kind} long final/passing: ${line}`);
        assert.equal(result.syllables[last - 1].notes, conditional.mediation.return, `${conditional.kind} long final/return: ${line}`);
      } else if (between >= 3) {
        branches.add('long-nonfinal');
        assert.equal(result.syllables[last - 1].notes, conditional.mediation.passing, `${conditional.kind} long nonfinal/passing: ${line}`);
      }
    }
    assert.deepEqual([...branches].sort(), ['adjacent', 'long-final', 'long-nonfinal', 'one', 'single', 'two'], `${conditional.kind} corpus branch coverage`);
  }
});

test('Tone 3 mediation and ending placement obey their stress rules on every psalm half-line', () => {
  const conditional = rule('tone-3');
  for (const line of hemistichs()) {
    const mediation = applyDiscernedLine(line, 'mediation', conditional)!;
    const medStresses = mediation.syllables.flatMap((s, i) => s.stress === 'major'
      || (conditional.minorAnchors?.mediation && s.stress === 'minor') ? [i] : []);
    const medLast = medStresses.at(-1)!;
    assert.equal(mediation.syllables[medLast].notes, conditional.mediation.return, `Tone 3 C: ${line}`);
    if (medLast >= 2) {
      assert.equal(mediation.syllables[medLast - 2].notes, conditional.mediation.previous, `Tone 3 B: ${line}`);
      assert.equal(mediation.syllables[medLast - 1].notes, conditional.mediation.passing, `Tone 3 A: ${line}`);
    }

    const ending = applyDiscernedLine(line, 'ending', conditional)!;
    const stressed = ending.syllables.flatMap((s, i) => s.stress === 'major'
      || (conditional.minorAnchors?.ending && s.stress === 'minor') ? [i] : []);
    const last = stressed.at(-1)!;
    const secondLast = stressed.at(-2);
    const fromEnd = secondLast === undefined ? 0 : ending.syllables.length - secondLast;
    let start = secondLast !== undefined && (fromEnd === 4 || fromEnd === 5
      || (fromEnd === 6 && ending.syllables[secondLast].stress === 'major')) ? secondLast : -1;
    if (start < 0) {
      const candidates = [ending.syllables.length - 5, ending.syllables.length - 4]
        .filter(i => i >= 0 && i < last)
        .sort((a, b) => (ending.syllables[b].stress === 'major' ? 1 : 0)
          - (ending.syllables[a].stress === 'major' ? 1 : 0) || a - b);
      start = candidates[0] ?? Math.max(0, last - 1);
    }
    assert.ok(ending.syllables[start].notes.startsWith(conditional.ending.preparations[0]), `Tone 3 modulation A: ${line}`);
    if (start + 1 < ending.syllables.length) {
      assert.ok(ending.syllables[start + 1].notes.startsWith(conditional.ending.preparations[1]), `Tone 3 return C: ${line}`);
    }
    if (last > start + 1) {
      assert.ok(ending.syllables[last - 1].notes.endsWith(conditional.mediation.previous), `Tone 3 approach B: ${line}`);
    }
  }
});

test('Tone 8 keeps its fourth/fifth-from-last modulation and returns to C off stress whenever possible', () => {
  const conditional = rule('tone-8');
  for (const line of hemistichs()) {
    const result = applyDiscernedLine(line, 'ending', conditional)!;
    const n = result.syllables.length;
    const candidates = [n - 5, n - 4].filter(i => i >= 0 && i < n - 1);
    if (!candidates.length) continue;
    const placed = candidates.filter(i => result.syllables[i].notes.startsWith(conditional.ending.preparations[0])
      && result.syllables[i + 1].notes.startsWith(conditional.ending.preparations[1]));
    assert.equal(placed.length, 1, `B-C modulation: ${line}`);
    if (candidates.some(i => result.syllables[i + 1].stress !== 'major')) {
      assert.notEqual(result.syllables[placed[0] + 1].stress, 'major', `C on printed stress: ${line}`);
    }
    const last = result.syllables.findLastIndex(s => s.stress === 'major'
      || (conditional.minorAnchors?.ending && s.stress === 'minor'));
    assert.ok(result.syllables[last].notes.endsWith(conditional.mediation.passing)
      || result.syllables[last].notes.endsWith(conditional.ending.final), `final stress is neither A nor G: ${line}`);
  }
});

test('every conditional tone and ending renders every psalter half-line without dropping its text', () => {
  const tones = listSystemTones().filter(t => t.backend === 'discerned')
    .map(entry => copySystemTone(entry.id, samples, 'en').tone);
  assert.equal(tones.length, 48, 'the complete conditional catalogue changed');
  const letters = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z]/g, '').toLowerCase();
  // Preserve combining marks here. This catches corruption such as yóu → ýou,
  // which the intentionally accent-insensitive comparison above cannot see.
  const accentedLetters = (text: string) => text.normalize('NFC')
    .replace(/[^\p{L}\p{M}]/gu, '').toLocaleLowerCase('en');
  let compressed = 0;
  let inferred = 0;
  for (const line of hemistichs()) {
    for (const tone of tones) {
      const result = pointDiscernedTone(`${line} * ${line}`, tone.discerned!, tone.clef);
      assert.match(result.gabc, /\(::\)/, `${tone.name}: ${line}`);
      const sungText = result.gabc.replace(/\([^)]*\)/g, '');
      assert.equal(letters(sungText), letters(line + line), `${tone.name} dropped text: ${line}`);
      assert.equal(accentedLetters(sungText), accentedLetters(line + line), `${tone.name} changed accented text: ${line}`);
      assert.equal(result.trace.length, 2, `${tone.name} did not trace both half-lines: ${line}`);
      for (const traced of result.trace) {
        assert.ok(traced.syllables.length > 0, `${tone.name} produced an empty preview: ${line}`);
        assert.ok(traced.syllables.every(s => validPitch(s.notes) && noteCount(s.notes) >= 1),
          `${tone.name} produced an invalid preview note: ${line}`);
        assert.ok(traced.warnings.every(w => !w.includes('divided this half-line')),
          `${tone.name} preview disagrees with its rendered score: ${line}`);
      }
      if (result.warnings.some(w => w.includes('compressed'))) compressed++;
      inferred += result.inferences.length;
    }
  }
  assert.ok(compressed > 0, 'the short-line compression path was not exercised');
  assert.ok(inferred > 0, 'the inferred-minor-stress path was not exercised');
});
