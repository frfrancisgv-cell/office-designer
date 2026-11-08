import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getLiturgicalContext } from './calendar-context';
import { getLatinOfficeReadings } from './latin-office-readings';
import { generateCanonicalOffice } from './office-engine';

test('an Ordinary Time feria resolves the versicle and both long readings', async () => {
  const context = await getLiturgicalContext(new Date('2026-07-21T00:00:00Z'), 'readings');
  const office = getLatinOfficeReadings(context);

  assert.match(office?.versicle ?? '', /^℣\./);
  assert.match(office?.versicle ?? '', /\n℞\./);
  assert.match(office?.readingOne ?? '', /Epístula secúnda ad Corínthios/);
  assert.match(office?.responsoryOne ?? '', /^℞\./);
  assert.match(office?.readingTwo ?? '', /sancti Ignátii/);
  assert.match(office?.responsoryTwo ?? '', /^℞\./);
  assert.ok((office?.sourcePages.length ?? 0) >= 3);
});

test('OCR-spaced response signs are canonicalized at the extraction boundary', async () => {
  for (const iso of ['2000-03-04', '2000-07-19']) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    const office = getLatinOfficeReadings(context);
    assert.match(office?.responsoryOne ?? '', /^℞\./, iso);
    assert.match(office?.responsoryTwo ?? '', /^℞\./, iso);
    assert.doesNotMatch(`${office?.responsoryOne}\n${office?.responsoryTwo}`, /℞\s+\./, iso);
  }
});

test('a memorial combines the temporal first reading with its hagiographical second', async () => {
  const context = await getLiturgicalContext(new Date('2026-01-21T00:00:00Z'), 'readings');
  assert.equal(context.rank, 'MEMORIAL');
  const office = getLatinOfficeReadings(context);

  assert.ok(office?.readingOne);
  assert.ok(office?.responsoryOne);
  assert.match(office?.readingTwo ?? '', /sancti Ambrósii|sanctæ Agnétis/i);
  assert.match(office?.responsoryTwo ?? '', /^℞\./);
});

test('a sanctoral lesson printed as LECTIO BREVIS still replaces memorial lesson II', async () => {
  const context = await getLiturgicalContext(new Date('2026-01-02T00:00:00Z'), 'readings');
  const office = getLatinOfficeReadings(context);
  assert.match(office?.readingTwo ?? '', /sancti Gregórii Nazianzéni/);
  assert.match(office?.responsoryTwo ?? '', /^℞\./);
});

test('the Latin engine replaces all four long-reading placeholders on a feria', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-07-21T00:00:00Z'), hour: 'readings', lang: 'la',
  });
  const content = blocks.map(block => block.content).join('\n');

  for (const heading of ['READING I', 'RESPONSORY I', 'READING II', 'RESPONSORY II']) {
    const index = blocks.findIndex(block => block.type === 'heading' && block.content === heading);
    assert.ok(index >= 0, `${heading} missing`);
    const variableText = heading.startsWith('READING') ? blocks[index + 2] : blocks[index + 1];
    assert.equal(variableText.type, 'text', `${heading} remained a placeholder`);
    assert.doesNotMatch(variableText.content, /nondum adest/);
  }
  assert.match(content, /Epístula secúnda ad Corínthios/);
  assert.match(content, /sancti Ignátii/);
});

test('all 28 Ordinary Time psalter days have a Latin transition versicle', async () => {
  const covered = new Set<string>();
  for (let offset = 0; offset < 300 && covered.size < 28; offset++) {
    const date = new Date('2026-01-12T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + offset);
    const context = await getLiturgicalContext(date, 'readings');
    if (context.season !== 'ordinary' || context.rank === 'FEAST' || context.rank === 'SOLEMNITY') continue;
    const key = `${context.psalterWeek}-${date.getUTCDay()}`;
    if (covered.has(key)) continue;
    const office = getLatinOfficeReadings(context);
    assert.match(office?.versicle ?? '', /^℣\./, date.toISOString().slice(0, 10));
    assert.match(office?.versicle ?? '', /\n℞\./, date.toISOString().slice(0, 10));
    covered.add(key);
  }
  assert.equal(covered.size, 28);
});

test('seasonal temporal offices resolve their own complete Latin reading cycle', async () => {
  for (const iso of [
    '2026-12-18', '2026-03-08', '2026-04-03', '2026-04-04',
    '2026-04-06', '2026-05-31', '2026-06-07', '2026-06-12',
    '2026-11-22', '2026-12-27', '2026-12-29',
  ]) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    const office = getLatinOfficeReadings(context);
    assert.match(office?.versicle ?? '', /^℣\./, `${iso}: versicle`);
    assert.ok((office?.readingOne?.length ?? 0) > 200, `${iso}: first reading`);
    assert.match(office?.responsoryOne ?? '', /^℞\./, `${iso}: first responsory`);
    assert.ok((office?.readingTwo?.length ?? 0) > 200, `${iso}: second reading`);
    assert.match(office?.responsoryTwo ?? '', /^℞\./, `${iso}: second responsory`);
  }
});

test('fixed feasts and solemnities use their sanctoral long readings', async () => {
  for (const iso of ['2026-05-14', '2026-08-15', '2026-09-14', '2026-09-29', '2026-11-09']) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    const office = getLatinOfficeReadings(context);
    assert.ok((office?.readingOne?.length ?? 0) > 200, `${iso}: first reading`);
    assert.match(office?.responsoryOne ?? '', /^℞\./, `${iso}: first responsory`);
    assert.ok((office?.readingTwo?.length ?? 0) > 200, `${iso}: second reading`);
    assert.match(office?.responsoryTwo ?? '', /^℞\./, `${iso}: second responsory`);
  }
});

test('the Visitation composes its proper lessons with the BVM Common versicle', async () => {
  const context = await getLiturgicalContext(new Date('2025-05-31T00:00:00Z'), 'readings');
  const office = getLatinOfficeReadings(context);
  assert.equal(context.key, 'visitation_of_mary');
  assert.match(office?.versicle ?? '', /^℣\./);
  assert.ok((office?.readingOne?.length ?? 0) > 200);
  assert.ok((office?.readingTwo?.length ?? 0) > 200);
});

test('All Souls composes lesson I from the Office of the Dead with its proper lesson II', async () => {
  const context = await getLiturgicalContext(new Date('2026-11-02T00:00:00Z'), 'readings');
  const office = getLatinOfficeReadings(context);
  assert.match(office?.versicle ?? '', /Misericórdiæ tuæ multæ/);
  assert.match(office?.readingOne ?? '', /Epístula prima beáti Pauli apóstoli ad Corínthios/);
  assert.doesNotMatch(office?.readingOne ?? '', /Dicitur una ex iis/);
  assert.match(office?.responsoryOne ?? '', /^℞\./);
  assert.match(office?.readingTwo ?? '', /sancti Ambrósii/);
  assert.match(office?.responsoryTwo ?? '', /^℞\./);
});

test('Easter Sunday retains its four-lesson vigil instead of a synthetic reading pair', async () => {
  const date = new Date('2026-04-05T00:00:00Z');
  const context = await getLiturgicalContext(date, 'readings');
  const office = getLatinOfficeReadings(context);
  assert.equal(office?.structure, 'easterVigil');
  assert.equal(office?.lessons?.length, 4);
  assert.match(office?.lessons?.[0].reading ?? '', /libro Éxodi/);
  assert.match(office?.lessons?.[0].response ?? '', /Canticum/);
  assert.match(office?.lessons?.[0].prayer ?? '', /Deus/);
  assert.match(office?.lessons?.[3].reading ?? '', /Evangélii/);

  const blocks = await generateCanonicalOffice({ date, hour: 'readings', lang: 'la' });
  const headings = blocks.filter(block => block.type === 'heading').map(block => block.content);
  assert.deepEqual(headings, [
    'OFFICE OF READINGS',
    'READING I', 'RESPONSE', 'PRAYER',
    'READING II', 'RESPONSE', 'PRAYER',
    'READING III', 'RESPONSE',
    'READING IV', 'TE DEUM', 'CONCLUDING PRAYER',
  ]);
  assert.ok(!headings.includes('INTRODUCTION'));
  assert.ok(!headings.includes('PSALMODY'));
});
