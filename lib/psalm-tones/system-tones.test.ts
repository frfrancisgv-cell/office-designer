import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copySystemTone, listSystemTones, narrowSystemTones } from './system-tones';
import { applyMarkExample, gabcFormula, learnDiscernedCadence, markGroups, pitchGlyphs, scoreSyllables, validateTone } from './creator';
import { syllabifyLine } from './lypsautierant-syllabify';
import { applyMode } from './lypsautierant-modes';
import { PSALM_TONES } from './tone-data';
import { pointDiscernedTone, verifyDiscernedLessons } from './discerned-engine';
import { applyPsalmTone, gabcWithoutIntonation, markEnglishAccents } from './psalmtone-wrapper';

const samples = {
  first: 'O Gód, you are my Gód; at dawn I séek you;',
  termination: 'for yóu my sóul is thírsting.',
  flex: 'My bódy pínes for yóu',
};

test('every tone the app ships with can be copied onto a model text', () => {
  const all = listSystemTones();
  // The psautier rules, Gregorian tones, and conditional phrase-stress tone.
  assert.ok(all.length > 100, `only ${all.length} tones listed`);
  assert.ok(all.some(t => t.backend === 'lyps') && all.some(t => t.backend === 'jgabc') && all.some(t => t.backend === 'discerned'));
  for (const tone of all) validateTone(copySystemTone(tone.id, samples, 'en').tone);
  assert.throws(() => copySystemTone('system:jgabc:no such tone:', samples, 'en'), /not in the library/);
});

test('conditional Tone 1 is selected and copied through the built-in catalogue', () => {
  const all = listSystemTones();
  const selected = narrowSystemTones(all, { backend: 'discerned', family: '', tone: '', variant: '' });
  assert.equal(selected.family, 'English — phrase stress');
  assert.equal(selected.picked?.id, 'system:discerned:english:1:d');
  const { tone } = copySystemTone(selected.picked!.id, samples, 'en');
  assert.equal(tone.backend, 'discerned');
  assert.equal(tone.discerned?.mediation.previous, 'ixi');
  assert.equal(tone.discerned?.ending.final, 'd');
});

test('all supplied conditional tones are available under one family', () => {
  const conditional = listSystemTones().filter(t => t.backend === 'discerned');
  assert.equal(conditional.length, 48);
  assert.deepEqual([...new Set(conditional.map(t => t.tone))], ['1', '2', '2 monasticus', '3', '3 antiquo', '4', '4 antiquo', '4 alt', '4 antiquo alt', '5', '6', '6 alt', '7', '8', 'Peregrinus', 'Peregrinus alt']);
  assert.ok(conditional.every(t => t.family === 'English — phrase stress'));
  assert.deepEqual(conditional.filter(t => t.tone === '1').map(t => t.variant), ['D', 'D-', 'D2', 'f', 'g', 'g2', 'g3', 'a', 'a2', 'a3']);
  assert.deepEqual(conditional.filter(t => t.tone === '3').map(t => t.variant), ['b', 'a', 'a2', 'g', 'g2']);
  assert.deepEqual(conditional.filter(t => t.tone === '4').map(t => t.variant), ['g', 'E']);
  assert.deepEqual(conditional.filter(t => t.tone === '7').map(t => t.variant), ['a', 'b', 'c', 'c2', 'd']);
  assert.deepEqual(conditional.filter(t => t.tone === '8').map(t => t.variant), ['G', 'G*', 'c']);
  for (const number of ['2', '2 monasticus', '5', '6', '6 alt', 'Peregrinus', 'Peregrinus alt']) {
    assert.deepEqual(conditional.filter(t => t.tone === number).map(t => t.variant), ['']);
  }
});

test('every Gregorian mode and ending is preserved in the conditional catalogue', () => {
  const sources: Record<string, string> = {
    '1': '1.', '2': '2.', '2 monasticus': '2. monasticus', '3': '3.', '3 antiquo': '3. antiquo',
    '4': '4.', '4 antiquo': '4. antiquo', '4 alt': '4. alt', '4 antiquo alt': '4. antiquo alt',
    '5': '5.', '6': '6.', '6 alt': '6. alt', '7': '7.', '8': '8.',
    Peregrinus: 'per.', 'Peregrinus alt': 'per.-alt',
  };
  const conditional = listSystemTones().filter(t => t.backend === 'discerned');
  for (const [tone, source] of Object.entries(sources)) {
    const spec = PSALM_TONES[source];
    const expected = spec.terminations ? Object.keys(spec.terminations) : [''];
    const entries = conditional.filter(t => t.tone === tone && t.variant !== 'Stress rule');
    assert.deepEqual(entries.map(t => t.variant), expected, tone);
    for (const entry of entries) {
      const rule = copySystemTone(entry.id, samples, 'en').tone.discerned!;
      assert.equal(rule.fallback.mediation, spec.mediant, `${tone} ${entry.variant} mediation`);
      assert.equal(rule.fallback.ending, spec.terminations?.[entry.variant] ?? spec.termination, `${tone} ${entry.variant} ending`);
    }
  }
});

test('Gregorian endings and supplied mediation rules share the stress engine', () => {
  const find = (tone: string, variant: string) => {
    const entry = listSystemTones().find(t => t.backend === 'discerned' && t.tone === tone && t.variant === variant)!;
    return copySystemTone(entry.id, samples, 'en').tone.discerned!.useRule;
  };
  assert.deepEqual(find('1', 'D'), { mediation: true, ending: false });
  assert.deepEqual(find('3', 'b'), { mediation: true, ending: false });
  assert.deepEqual(find('7', 'a'), { mediation: true, ending: false });
  assert.deepEqual(find('8', 'G'), { mediation: false, ending: false });
  assert.deepEqual(find('4 alt', 'A*'), { mediation: false, ending: false });
});

test('all 48 conditional entries retain their exact selected Gregorian ending', () => {
  const entries = listSystemTones().filter(t => t.backend === 'discerned');
  assert.equal(entries.length, 48);
  const endingText = 'for yóu I lóng.';
  for (const entry of entries) {
    const tone = copySystemTone(entry.id, samples, 'en').tone;
    const rule = tone.discerned!;
    const expected = applyPsalmTone({
      text: markEnglishAccents(endingText),
      gabc: gabcWithoutIntonation(rule.fallback.ending, tone.clef),
      clef: tone.clef, lang: 'en', useBoldItalic: false,
    });
    const actual = pointDiscernedTone(`The Lórd is my líght * ${endingText}`, rule, tone.clef);
    const actualEnding = actual.trace.find(line => line.cadence === 'ending')!;
    assert.deepEqual(actualEnding.syllables.map(s => s.notes), scoreSyllables(expected).map(s => s.notes),
      `${entry.tone} ${entry.variant} changed its Gregorian ending`);
    assert.match(actual.gabc, /yóu/, `${entry.tone} ${entry.variant} lost the printed accent`);
  }
});

test('the note-first lesson can formulate mediations and endings for all 48 conditional tones', () => {
  const psalm = [
    'O Gód, you are my Gód; at dawn I séek you; * for yóu my sóul is thírsting.',
    'For yóu my flésh is píning, * like a drý, weary lánd without wáter.',
    'I have cóme before yóu in the sánctuary, * to behóld your stréngth and your glóry.',
    'Your loving mércy is bétter than lífe; * my líps will spéak your práise.',
    'I will bléss you áll my lífe; * in your náme I will líft up my hánds.',
    'My sóul shall be fílled as with a bánquet; * with joyful líps, my móuth shall práise you.',
    'When I remémber you upón my béd, * I muse on yóu through the wátches of the níght.',
    'For yóu have béen my stréngth; * in the shádow of your wíngs I rejóice.',
  ].join('\n');
  const shape = (line: ReturnType<typeof pointDiscernedTone>['trace'][number]) => {
    const accents = line.syllables.flatMap((s, i) => s.stress !== 'none' ? [i] : []);
    const last = accents.at(-1) ?? line.syllables.length - 1;
    const previous = accents.at(-2);
    return `${line.cadence}:${previous === undefined ? 'one' : Math.min(3, last - previous - 1)}:${Math.min(2, line.syllables.length - last - 1)}:${line.warnings.length ? 'short' : 'fits'}`;
  };

  for (const entry of listSystemTones().filter(t => t.backend === 'discerned')) {
    const tone = copySystemTone(entry.id, samples, 'en').tone;
    let learned = tone.discerned!;
    const confirmed = new Map<string, { text: string; notes: string[] }>();
    let complete = false;
    for (let step = 0; step < 40; step++) {
      const result = pointDiscernedTone(psalm, learned, tone.clef);
      const plan: (typeof result.trace)[number][] = [];
      const seen = new Set<string>();
      for (const cadence of ['mediation', 'ending'] as const) {
        for (const line of result.trace) {
          const key = shape(line);
          if (line.cadence === cadence && !seen.has(key)) { seen.add(key); plan.push(line); }
        }
      }
      const lesson = plan.find(line => {
        const saved = confirmed.get(shape(line));
        return !saved || saved.text !== line.text || saved.notes.length !== line.syllables.length
          || saved.notes.some((note, i) => note !== line.syllables[i]?.notes);
      });
      if (!lesson) { complete = true; break; }
      if (lesson.cadence === 'flex') break;
      confirmed.set(shape(lesson), { text: lesson.text, notes: lesson.syllables.map(s => s.notes) });
      learned = learnDiscernedCadence(learned, lesson.syllables, lesson.cadence, {
        text: lesson.text,
        intoned: result.trace.indexOf(lesson) === 0,
      });
    }
    const taught = validateTone({ ...tone, discerned: learned });
    const result = pointDiscernedTone(psalm, taught.discerned!, taught.clef);
    assert.match(result.gabc, /\(::\)/, `${entry.tone} ${entry.variant} no longer renders after teaching`);
    assert.ok(result.trace.every(line => line.syllables.every(s => s.notes)), `${entry.tone} ${entry.variant} lost preview notes`);
    assert.deepEqual(verifyDiscernedLessons(taught.discerned!, taught.clef), [], `${entry.tone} ${entry.variant} lost an accepted pointing`);
    assert.ok(complete, `${entry.tone} ${entry.variant} lesson did not converge`);
    assert.ok([...confirmed].some(([key]) => key.startsWith('mediation:')), `${entry.tone} ${entry.variant} taught no mediation`);
    assert.ok([...confirmed].some(([key]) => key.startsWith('ending:')), `${entry.tone} ${entry.variant} taught no ending`);
  }
});

test('every tone is reachable through the four selectors, and named once', () => {
  const all = listSystemTones();
  for (const tone of all) {
    const found = narrowSystemTones(all, tone);
    assert.equal(found.picked?.id, tone.id, `${tone.name} is not reachable`);
  }
  // A family, mode and ending together have to mean one tone, or the
  // selectors would silently pass over the others sharing that place.
  const places = all.map(t => [t.backend, t.family, t.tone, t.variant].join('\u0000'));
  assert.equal(new Set(places).size, all.length);
});

test('narrowing keeps what it can and never comes to rest on nothing', () => {
  const all = listSystemTones();
  // The English rules and the positional ones both have a mode 8 ending a′,
  // so moving between the two families stays where it was.
  const moved = narrowSystemTones(all, { backend: 'lyps', family: 'Positional — syllable count', tone: '8', variant: 'a′' });
  assert.equal(moved.picked?.id, 'system:lyps:modes:eight:a_prime');
  // Gregorian 2 has only the one ending, so the a′ asked for gives way to it.
  const gone = narrowSystemTones(all, { backend: 'lyps', family: 'Gregorian — stress aware', tone: '2', variant: 'a′' });
  assert.equal(gone.picked?.id, 'system:lyps:gregorian:two:d');
  // Nothing chosen at all still names a tone, which is what opens the panel.
  const opening = narrowSystemTones(all, { backend: 'lyps', family: '', tone: '', variant: '' });
  assert.ok(opening.picked);
  assert.equal(opening.family, opening.picked!.family);
  // An engine with nothing in it is the one case with no tone to come to.
  assert.equal(narrowSystemTones([], { backend: 'lyps', family: '', tone: '', variant: '' }).picked, null);
});

test('a copy is a new tone, never the one it was taken from', () => {
  const { tone } = copySystemTone('system:lyps:english:eight:a', samples, 'en');
  assert.match(tone.name, /\(copy\)$/);
  assert.doesNotMatch(tone.id, /^system:/);
  assert.notEqual(copySystemTone('system:lyps:english:eight:a', samples, 'en').tone.id, tone.id);
});

test('a copied pointing rule marks the syllables its own rule marks', () => {
  const { tone } = copySystemTone('system:lyps:english:eight:a', samples, 'en');
  const line = syllabifyLine(samples.termination);
  assert.equal(applyMarkExample(line, tone.examples.termination), applyMode('english', 'eight', 'a', line));
});

test('a copied rule is fitted with the short-line rule its figures need', () => {
  // The mediant of English 1 is two figures, and what each does on a line
  // with no room for it is invisible on the model line. Only the psalm shows
  // it, so the copy is tried against every half-line of the psalm.
  const psalm = [
    'O Gód, you are my Gód; at dawn I séek you;', 'for yóu my sóul is thírsting.',
    'Your loving mércy is bétter than lífe;', 'my líps will spéak your práise.',
    'I will bléss you áll my lífe;', 'in your náme I will líft up my hánds.',
    'My sóul shall be fílled as with a bánquet;', 'with joyful líps, my móuth shall práise you.',
    'Sing to the Lórd a new sóng', 'to behóld your stréngth and your glóry.',
  ];
  const point = (line: string) => applyMode('english', 'one', 'first', syllabifyLine(line));
  const follows = (tone: ReturnType<typeof copySystemTone>['tone']) =>
    psalm.filter(line => applyMarkExample(syllabifyLine(line), tone.examples.first) === point(line)).length;
  const { tone } = copySystemTone('system:lyps:english:one:a', samples, 'en', psalm);
  // On a line whose last accent is also its last syllable, "− +" sings only
  // its "+" there and passes the "−" back; "+ −" on the accent before takes
  // that mark along, or leaves it behind on its accent and steps back.
  assert.deepEqual(markGroups(tone.examples.first).map(g => `${g.ordinal}:${g.crowded}`), ['2:step', '1:pass']);
  // Unfitted — every figure left to step back — it points less of the psalm.
  const unfitted = { ...tone, examples: { ...tone.examples, first: { ...tone.examples.first, syllables: tone.examples.first.syllables.map(s => ({ ...s, crowded: undefined })) } } };
  assert.ok(follows(tone) > follows(unfitted), `${follows(tone)} is no better than ${follows(unfitted)}`);
  assert.equal(follows(tone), psalm.length, `only ${follows(tone)} of ${psalm.length} half-lines pointed as the tone does`);
});

test('a copied psalm tone deduces the formula it was sung with', () => {
  const { tone, warnings } = copySystemTone('system:jgabc:1.:g', samples, 'en');
  assert.equal(tone.clef, 'c4');
  assert.equal(gabcFormula(tone.examples.termination), "hr g f 'gh gr g.");
  // Tone 1's mediant flattens the i of its accent, and the flat is pitch: it
  // comes across whole, and there is nothing to warn about.
  assert.equal(gabcFormula(tone.examples.first), "f gh hr 'ixi hr 'g hr h.");
  assert.deepEqual(warnings, []);
});

test('every copied jgabc tone retains its authoritative mediant formula', () => {
  const catalogue = listSystemTones().filter(tone => tone.backend === 'jgabc');
  assert.ok(catalogue.length > 60);
  for (const entry of catalogue) {
    const name = entry.id.slice('system:jgabc:'.length).split(':')[0];
    const copied = copySystemTone(entry.id, samples, 'en').tone;
    assert.equal(gabcFormula(copied.examples.first), PSALM_TONES[name].mediant, entry.name);
  }
});

test('a tone with no flex of its own gets one, not a second mediant', () => {
  const { tone } = copySystemTone('system:jgabc:1.:g', {
    ...samples, flex: 'like a drý, weary lánd withóut wáter.',
  }, 'en');
  // Recite on the tenor, fall to the tone's flex note at the last accent, and
  // stay there: the mediant standing in its place was longer than a flex line.
  assert.equal(gabcFormula(tone.examples.flex), "hr 'g gr g.");
  assert.deepEqual(tone.examples.flex.syllables.slice(-2).map(s => `${s.text}(${s.pitch})`), ['wá(g)', 'ter.(g)']);
});

test('the shapes of a copied tone are the shapes it is written with', () => {
  // Tone 1 D closes on a climacus: a virga and the diamonds falling from it.
  const { tone, warnings } = copySystemTone('system:jgabc:1.:D', samples, 'en');
  assert.equal(tone.examples.termination.syllables.at(-1)!.pitch, 'gvFED');
  assert.deepEqual(pitchGlyphs('gvFED').map(g => g.shape), ['virga', 'inclinatum', 'inclinatum', 'inclinatum']);
  assert.deepEqual(warnings, []);
});
