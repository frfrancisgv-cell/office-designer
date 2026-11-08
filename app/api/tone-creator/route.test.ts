import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server.js';
import { POST } from './route';
import { DEFAULT_DISCERNED_RULE, gabcFormula } from '@/lib/psalm-tones/creator';
import { copySystemTone, listSystemTones } from '@/lib/psalm-tones/system-tones';
import { getGabcTones } from '@/lib/psalm-tones/psalmtone-wrapper';
const call = (body: object) => POST(new NextRequest('http://localhost/api/tone-creator', { method: 'POST', body: JSON.stringify(body) }));
test('prepare and preview a whole Latin psalm with either backend', async () => {
  const text = 'Laudáte Dóminum omnes gentes * laudáte eum omnes pópuli.\nQuóniam confirmáta est * super nos misericórdia eius.';
  const prepared = await (await call({ action: 'prepare', text, lang: 'la' })).json();
  for (const example of Object.values(prepared.examples) as { syllables: { role: string; mark: string; pitch: string }[] }[]) {
    example.syllables.at(-2)!.role = 'accent';
    example.syllables.at(-2)!.mark = '+';
    example.syllables.at(-2)!.pitch = 'i';
    example.syllables.at(-1)!.role = 'fixed';
  }
  for (const backend of ['lyps', 'jgabc']) {
    const response = await call({ action: 'preview', text, lang: 'la', tone: { version: 1, id: 'test', name: 'Test', backend, clef: 'c4', examples: prepared.examples } });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.ok(backend === 'lyps' ? result.html.includes('lyps-') : result.gabc.includes('(i)'));
    assert.match(result.html || result.gabc, /nos/);
    if (backend === 'jgabc') {
      const letters = (s: string) => s.replace(/\([^)]*\)/g, '').replace(/[^\p{L}]/gu, '');
      assert.equal(letters(result.gabc), letters(text), 'engraving must retain the entire psalm');
    }
  }
});
test('invalid requests return actionable errors', async () => {
  assert.equal((await call({ action: 'preview', text: '' })).status, 400);
  assert.equal((await call({ action: 'preview', text: 'Psalm text', tone: {} })).status, 400);
});

test('previews an editable conditional tone through the creator', async () => {
  const text = 'O God, you are my God, for you I long * for you my soul is thirsting.';
  const prepared = await (await call({ action: 'prepare', text, lang: 'en', backend: 'discerned' })).json();
  const tone = {
    version: 1, id: 'conditional', name: 'Conditional Tone 1', backend: 'discerned', clef: 'c4',
    examples: prepared.examples,
    discerned: { ...DEFAULT_DISCERNED_RULE, ending: { preparations: ['h', 'g'], final: 'f' } },
  };
  const response = await call({ action: 'preview', text, lang: 'en', tone });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.match(result.gabc, /sóul\(h\) is\(g\) thír\(f\)sting\.\(f\.\)/);
  assert.ok(result.warnings.some((warning: string) => warning.includes('inferred minor stresses')));
  assert.ok(result.trace.length >= 2);
  assert.ok(result.trace.flatMap((line: { syllables: { stress: string }[] }) => line.syllables).some((s: { stress: string }) => s.stress === 'major'));
});

test('cannot save a learned tone which no longer reproduces an accepted pointing', async () => {
  const text = 'O Gód, you are my Gód * for yóu I lóng.';
  const prepared = await (await call({ action: 'prepare', text, lang: 'en', backend: 'discerned' })).json();
  const tone = {
    version: 1, id: 'conditional-mismatch', name: 'Mismatched lesson', backend: 'discerned', clef: 'c4',
    examples: prepared.examples,
    discerned: {
      ...structuredClone(DEFAULT_DISCERNED_RULE),
      lessons: [{ cadence: 'mediation', text: 'O Gód, you are my Gód', notes: ['c'] }],
    },
  };
  const response = await call({ action: 'save', tone });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /does not reproduce every accepted pointing/);
});

test('English and very short verses render without dropping text', async () => {
  for (const text of ['Praise the Lórd * all the éarth.\nSing to Gód * for éver.', 'Gód * Gód.']) {
    const prepared = await (await call({ action: 'prepare', text, lang: 'en' })).json();
    const response = await call({ action: 'preview', text, lang: 'en', tone: { version: 1, id: 'test', name: 'Test', backend: 'jgabc', clef: 'c4', examples: prepared.examples } });
    assert.equal(response.status, 200);
    const { gabc } = await response.json();
    const letters = (s: string) => s.replace(/\([^)]*\)/g, '').replace(/[^\p{L}]/gu, '');
    assert.equal(letters(gabc), letters(text));
  }
});

test('jgabc intones the first verse only', async () => {
  const text = 'Laudáte Dóminum omnes gentes * laudáte eum omnes pópuli.\nQuóniam confirmáta est * super nos misericórdia eius.';
  const samples = {
    first: 'Laudáte Dóminum omnes gentes',
    termination: 'laudáte eum omnes pópuli.',
    flex: 'Laudáte Dóminum omnes gentes',
  };
  const tone = copySystemTone('system:jgabc:1.:g', samples, 'la').tone;
  const response = await call({ action: 'preview', text, lang: 'la', tone });
  assert.equal(response.status, 200);
  const { gabc } = await response.json();
  const verses = gabc.split('(::)');
  const firstMediant = verses[0].split('*(:)')[0];
  const secondMediant = verses[1].split('*(:)')[0];
  assert.match(firstMediant, /Lau\(f\)dá\(gh\)/, 'verse 1 keeps the two-note intonation');
  assert.doesNotMatch(secondMediant, /Quó\(f\)ni\(gh\)/, 'verse 2 must begin on the tenor');
  assert.match(secondMediant, /Quó\(h\)/, 'verse 2 begins directly on the reciting note');
});

test('jgabc puts the one intonation on a first-verse flex when present', async () => {
  const text = 'Laudáte Dóminum omnes gentes †\nlaudáte eum omnes pópuli *\nglória Patri et Fílio.\n\nQuóniam confirmáta est * super nos misericórdia eius.';
  const samples = {
    first: 'laudáte eum omnes pópuli',
    termination: 'glória Patri et Fílio.',
    flex: 'Laudáte Dóminum omnes gentes',
  };
  const tone = copySystemTone('system:jgabc:1.:g', samples, 'la').tone;
  const response = await call({ action: 'preview', text, lang: 'la', tone });
  assert.equal(response.status, 200);
  const { gabc } = await response.json();
  const [flex, afterFlex] = gabc.split('†(;)');
  const mediant = afterFlex.split('*(:)')[0];
  assert.match(flex, /Lau\(f\)dá\(gh\)/, 'the opening flex receives the intonation');
  assert.match(mediant, /lau\(h\)/, 'the following mediant begins on the tenor');
  assert.doesNotMatch(mediant, /lau\(f\)dá\(gh\)/, 'the intonation is not repeated inside verse 1');
});

test('every editable jgabc tone starts every later verse on its tenor', async () => {
  const first = 'Benedícam Dóminum in omni témpore; semper laus eius in ore meo';
  const termination = 'in Dómino gloriábitur ánima mea, áudiant mansuéti et læténtur.';
  const later = 'Magnificáte Dóminum mecum, et exaltémus nomen eius in idípsum';
  const laterTermination = 'exquisívi Dóminum et exaudívit me, et ex ómnibus tribulatiónibus meis erípuit me.';
  const text = `${first} * ${termination}\n${later} * ${laterTermination}`;
  const samples = { first, termination, flex: first };
  const letters = (s: string) => s.replace(/\([^)]*\)/g, '').replace(/[^\p{L}]/gu, '');
  const cleanNote = (s: string) => s.replace(/^'/, '').replace(/r/g, '').replace(/\.+$/, '');

  const catalogue = listSystemTones().filter(tone => tone.backend === 'jgabc');
  assert.ok(catalogue.length > 60, 'expected the complete editable jgabc catalogue');
  for (const entry of catalogue) {
    const tone = copySystemTone(entry.id, samples, 'la').tone;
    const formula = gabcFormula(tone.examples.first);
    const parsed = getGabcTones(formula, undefined, false, tone.clef);
    const response = await call({ action: 'preview', text, lang: 'la', tone });
    assert.equal(response.status, 200, entry.name);
    const { gabc } = await response.json();
    assert.equal(letters(gabc), letters(text), `${entry.name} dropped text`);

    const verses = gabc.split('(::)');
    const firstMediant = verses[0].split('*(:)')[0];
    const laterMediant = verses[1].split('*(:)')[0];
    const firstNotes = [...firstMediant.matchAll(/\(([^)]*)\)/g)].map(match => match[1]).slice(1); // omit clef
    const laterNotes = [...laterMediant.matchAll(/\(([^)]*)\)/g)].map(match => match[1]);
    assert.equal(laterNotes[0], parsed.toneTenor, `${entry.name} repeats an intonation after verse 1`);
    if (parsed.intonation) {
      assert.equal(firstNotes[0], cleanNote(parsed.tones![0].all), `${entry.name} lost its first-verse intonation`);
    }
  }
});
