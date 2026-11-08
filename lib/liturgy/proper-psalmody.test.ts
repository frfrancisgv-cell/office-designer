import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getLiturgicalContext } from './calendar-context';
import { officeOfReadingsCommon, resolveProperPsalmody } from './proper-psalmody';

test('Romcal facts select the Office of Readings Common without saint-name matching', async () => {
  const cases = [
    ['2026-05-14', 'apostles'],
    ['2026-08-15', 'bvm'],
    ['2026-11-09', 'dedication'],
    ['2026-12-26', 'oneMartyr'],
  ] as const;
  for (const [iso, expected] of cases) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    assert.equal(officeOfReadingsCommon(context), expected, iso);
    const resolution = resolveProperPsalmody(context, 'readings');
    assert.equal(resolution?.source, iso === '2026-08-15' ? 'proper' : 'common');
    assert.equal(resolution?.key, expected);
    assert.equal(resolution?.units.length, 3);
  }
});

test('a celebration-specific proper is resolved before any Common', async () => {
  const cases = [
    ['2026-08-06', 'transfiguration_of_the_lord', ['84', '97', '99']],
    ['2026-09-14', 'exaltation_of_the_holy_cross', ['2', '8', '96']],
    ['2026-09-29', 'michael_gabriel_and_raphael_archangels', ['97', '103', '103']],
  ] as const;
  for (const [iso, key, psalms] of cases) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    assert.equal(context.rank, 'FEAST');
    const resolution = resolveProperPsalmody(context, 'readings');
    assert.equal(resolution?.source, 'proper');
    assert.equal(resolution?.key, key);
    assert.deepEqual(resolution?.units.map(unit => unit.id), psalms);
  }
});

test('Epiphany resolves its proper psalmody at Readings, daytime prayer, and both Vespers', async () => {
  const first = await getLiturgicalContext(new Date('2026-01-03T00:00:00Z'), 'vespers');
  const day = await getLiturgicalContext(new Date('2026-01-04T00:00:00Z'), 'readings');
  const second = await getLiturgicalContext(new Date('2026-01-04T00:00:00Z'), 'vespers');

  assert.deepEqual(resolveProperPsalmody(day, 'readings')?.units.map(unit => unit.id), ['72', '96', '97']);
  for (const hour of ['terce', 'sext', 'none'] as const) {
    assert.deepEqual(resolveProperPsalmody(day, hour)?.units.map(unit => unit.id), ['47', '86', '98']);
  }
  assert.deepEqual(resolveProperPsalmody(first, 'vespers')?.units.map(unit => unit.id), ['135', '135', '7']);
  assert.deepEqual(resolveProperPsalmody(second, 'vespers')?.units.map(unit => unit.id), ['110', '112', '11']);
});

test('the last three Christmas-octave ferias use fixed Lauds and daytime rows', async () => {
  const expectedDaytime = new Map([
    ['2026-12-29', ['19', '7', '7']],
    ['2026-12-30', ['119.1-8', '13', '14']],
    ['2026-12-31', ['119.9-16', '17', '17']],
  ]);
  for (const [iso, expected] of expectedDaytime) {
    const lauds = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'lauds');
    const terce = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'terce');
    assert.deepEqual(resolveProperPsalmody(lauds, 'lauds')?.units.map(unit => unit.id), ['63', '54', '149']);
    assert.deepEqual(resolveProperPsalmody(terce, 'terce')?.units.map(unit => unit.id), expected);
  }
});

test('an unsupported proper does not fall back to a ferial schema', async () => {
  const context = await getLiturgicalContext(new Date('2026-11-01T00:00:00Z'), 'readings');
  assert.equal(context.rank, 'SOLEMNITY');
  assert.equal(resolveProperPsalmody(context, 'readings'), null);
});

test('a memorial keeps the running psalter even when it has a Common', async () => {
  const context = await getLiturgicalContext(new Date('2026-09-09T00:00:00Z'), 'readings');
  assert.equal(context.rank, 'MEMORIAL');
  assert.equal(resolveProperPsalmody(context, 'readings'), null);
});

test('the one Vespers of a feast can resolve from its Common', async () => {
  const context = await getLiturgicalContext(new Date('2026-05-14T00:00:00Z'), 'vespers');
  const resolution = resolveProperPsalmody(context, 'vespers');
  assert.equal(resolution?.source, 'common');
  assert.equal(resolution?.key, 'apostles');
  assert.deepEqual(resolution?.units.map(unit => unit.id), ['116', '126', '4']);
});

test('Christmas-octave Vespers overrides a saint Common', async () => {
  // Use a year in which the evening is not displaced by First Vespers of the
  // Holy Family, a feast of the Lord falling on Sunday (GILH 231).
  const stephen = await getLiturgicalContext(new Date('2025-12-26T00:00:00Z'), 'vespers');
  const stephenResolution = resolveProperPsalmody(stephen, 'vespers');
  assert.equal(stephenResolution?.source, 'season');
  assert.deepEqual(stephenResolution?.units.map(unit => unit.id), ['110', '130', '6']);
});

test('Christmas-octave temporal propers override the running Office of Readings psalter', async () => {
  const cases = [
    ['2026-12-29', ['46', '72', '72']],
    ['2026-12-30', ['85', '89', '89']],
    ['2026-12-31', ['96', '97', '99']],
  ] as const;
  for (const [iso, psalms] of cases) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    const resolution = resolveProperPsalmody(context, 'readings');
    assert.equal(resolution?.source, 'season', iso);
    assert.deepEqual(resolution?.units.map(unit => unit.id), psalms, iso);
  }
});

test('historical psalms replace four Office of Readings rows in seasonal volumes', async () => {
  const cases = [
    ['2025-04-12', ['105@1-15', '105@16-22', '105@23-45']],
    ['2026-03-07', ['106@1-18', '106@19-33', '106@34-48']],
    ['2025-05-16', ['78@1-16', '78@17-31', '78@32-39']],
    ['2025-05-17', ['78@40-51', '78@52-64', '78@65-72']],
  ] as const;
  for (const [iso, expected] of cases) {
    const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
    const resolution = resolveProperPsalmody(context, 'readings');
    assert.equal(resolution?.source, 'season', iso);
    assert.deepEqual(
      resolution?.units.map(unit => `${unit.id}@${unit.verses}`),
      expected,
      iso,
    );
  }
});

test('ordinary-time Week II Saturday retains Psalm 136', async () => {
  const context = await getLiturgicalContext(new Date('2025-10-04T00:00:00Z'), 'readings');
  assert.equal(context.season, 'ordinary');
  assert.equal(context.psalterWeek, 2);
  assert.equal(context.celebrationDate.getUTCDay(), 6);
  assert.equal(resolveProperPsalmody(context, 'readings'), null);
});

test('the December 31 Office of Readings respects the English/Latin edition variant', async () => {
  const context = await getLiturgicalContext(new Date('2026-12-31T00:00:00Z'), 'readings');
  assert.deepEqual(
    resolveProperPsalmody(context, 'readings', 'en')?.units.map(unit => unit.id),
    ['96', '97', '99'],
  );
  assert.deepEqual(
    resolveProperPsalmody(context, 'readings', 'la')?.units.map(unit => unit.id),
    ['96', '97', '98'],
  );
});

test('Vespers propers distinguish first from second', async () => {
  const exaltationFirst = await getLiturgicalContext(new Date('2025-09-13T00:00:00Z'), 'vespers');
  assert.equal(exaltationFirst.vespersKind, 'first');
  assert.deepEqual(
    resolveProperPsalmody(exaltationFirst, 'vespers')?.units.map(unit => unit.id),
    ['147', '147', '5'],
  );
  const exaltationSecond = await getLiturgicalContext(new Date('2025-09-14T00:00:00Z'), 'vespers');
  assert.equal(exaltationSecond.vespersKind, 'second');
  assert.deepEqual(
    resolveProperPsalmody(exaltationSecond, 'vespers')?.units.map(unit => unit.id),
    ['110', '116', '9'],
  );
});

test('Ascension resolves its distinct First and Second Vespers propers', async () => {
  const first = await getLiturgicalContext(new Date('2026-05-16T00:00:00Z'), 'vespers');
  const second = await getLiturgicalContext(new Date('2026-05-17T00:00:00Z'), 'vespers');

  assert.equal(first.key, 'ascension_of_the_lord');
  assert.equal(first.vespersKind, 'first');
  assert.deepEqual(
    resolveProperPsalmody(first, 'vespers')?.units.map(unit => unit.id),
    ['113', '117', '10'],
  );
  assert.equal(second.key, 'ascension_of_the_lord');
  assert.equal(second.vespersKind, 'second');
  assert.deepEqual(
    resolveProperPsalmody(second, 'vespers')?.units.map(unit => unit.id),
    ['110', '47', '10'],
  );
});

test('the Guardian Angels memorial keeps its proper Lauds and Vespers psalmody', async () => {
  const date = new Date('2025-10-02T00:00:00Z');
  const lauds = await getLiturgicalContext(date, 'lauds');
  const vespers = await getLiturgicalContext(date, 'vespers');

  assert.equal(lauds.rank, 'MEMORIAL');
  assert.deepEqual(resolveProperPsalmody(lauds, 'lauds')?.units.map(unit => unit.id), ['63', '54', '149']);
  assert.deepEqual(resolveProperPsalmody(vespers, 'vespers')?.units.map(unit => unit.id), ['34', '34', '10']);
});

test('a transferred Immaculate Conception retains the solemnity propers by celebration key', async () => {
  const date = new Date('2024-12-09T00:00:00Z');
  const readings = await getLiturgicalContext(date, 'readings');
  const lauds = await getLiturgicalContext(date, 'lauds');
  const vespers = await getLiturgicalContext(date, 'vespers');

  assert.equal(readings.key, 'immaculate_conception_of_the_blessed_virgin_mary');
  assert.equal(readings.rank, 'SOLEMNITY');
  assert.deepEqual(resolveProperPsalmody(readings, 'readings')?.units.map(unit => unit.id), ['24', '46', '87']);
  assert.deepEqual(resolveProperPsalmody(lauds, 'lauds')?.units.map(unit => unit.id), ['63', '54', '149']);
  assert.equal(vespers.vespersKind, 'second');
  assert.deepEqual(resolveProperPsalmody(vespers, 'vespers')?.units.map(unit => unit.id), ['122', '127', '4']);
});

test('Corpus Christi has one coherent proper across Readings, Lauds, and both Vespers', async () => {
  const first = await getLiturgicalContext(new Date('2025-06-21T00:00:00Z'), 'vespers');
  const date = new Date('2025-06-22T00:00:00Z');
  const readings = await getLiturgicalContext(date, 'readings');
  const lauds = await getLiturgicalContext(date, 'lauds');
  const second = await getLiturgicalContext(date, 'vespers');

  assert.equal(first.key, 'most_holy_body_and_blood_of_christ');
  assert.deepEqual(resolveProperPsalmody(first, 'vespers')?.units.map(unit => unit.id), ['111', '147', '10']);
  assert.deepEqual(resolveProperPsalmody(readings, 'readings')?.units.map(unit => unit.id), ['23', '42', '81']);
  assert.deepEqual(resolveProperPsalmody(lauds, 'lauds')?.units.map(unit => unit.id), ['63', '54', '149']);
  assert.deepEqual(resolveProperPsalmody(second, 'vespers')?.units.map(unit => unit.id), ['110', '116', '12']);
});

test('the Second Sunday of Easter repeats the Easter Sunday psalmody at every hour', async () => {
  const first = await getLiturgicalContext(new Date('2023-04-15T00:00:00Z'), 'vespers');
  const date = new Date('2023-04-16T00:00:00Z');
  const readings = await getLiturgicalContext(date, 'readings');
  const lauds = await getLiturgicalContext(date, 'lauds');
  const second = await getLiturgicalContext(date, 'vespers');

  assert.equal(readings.key, 'divine_mercy_sunday');
  assert.equal(readings.psalterWeek, 2);
  assert.deepEqual(resolveProperPsalmody(first, 'vespers')?.units.map(unit => unit.id), ['110', '114', '12']);
  assert.deepEqual(resolveProperPsalmody(readings, 'readings')?.units.map(unit => unit.id), ['1', '2', '3']);
  assert.deepEqual(resolveProperPsalmody(lauds, 'lauds')?.units.map(unit => unit.id), ['63', '54', '149']);
  for (const hour of ['terce', 'sext', 'none'] as const) {
    const context = await getLiturgicalContext(date, hour);
    assert.deepEqual(resolveProperPsalmody(context, hour)?.units.map(unit => unit.id), ['118', '118', '118']);
  }
  assert.deepEqual(resolveProperPsalmody(second, 'vespers')?.units.map(unit => unit.id), ['110', '114', '12']);
});

test('Mary, Mother of God resolves one proper Office of Readings and both Vespers', async () => {
  const first = await getLiturgicalContext(new Date('2026-12-31T00:00:00Z'), 'vespers');
  const readings = await getLiturgicalContext(new Date('2027-01-01T00:00:00Z'), 'readings');
  const second = await getLiturgicalContext(new Date('2027-01-01T00:00:00Z'), 'vespers');
  assert.equal(first.key, 'mary_mother_of_god');
  assert.equal(first.vespersKind, 'first');
  assert.deepEqual(resolveProperPsalmody(first, 'vespers')?.units.map(unit => unit.id), ['113', '147', '4']);
  assert.deepEqual(resolveProperPsalmody(readings, 'readings')?.units.map(unit => unit.id), ['24', '87', '99']);
  assert.equal(second.vespersKind, 'second');
  assert.deepEqual(resolveProperPsalmody(second, 'vespers')?.units.map(unit => unit.id), ['122', '127', '4']);
});
