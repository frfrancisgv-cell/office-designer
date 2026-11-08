/**
 * The four-week psalter, checked against the Ordo Cantus Officii.
 *
 * `IDX_ANT.csv` indexes every OCO antiphon by occasion code ("2H6" = week 2,
 * Friday), office (L/V) and place (1/2/3 for the psalmody), and its
 * `TextSource` column names the passage the antiphon is drawn from. For a
 * psalm slot that citation is, in all but a handful of cases, the psalm the
 * antiphon belongs to — which makes it a usable reference for the
 * repartition.
 *
 * It cites the **Vulgate** numbering; the schema and the rest of the app use
 * the Hebrew numbering of the Liturgy of the Hours. That difference is the
 * point of this test: fifteen slots had been written with the Vulgate number,
 * so the office paired an antiphon with the wrong psalm — Week 3 Wednesday
 * Vespers asked for Psalm 125 and 126 where the antiphons belong to 126 and
 * 127, and so on through Weeks 2 to 4.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { COMPLEMENTARY_PSALMODY, DAYTIME_PSALTER, OFFICE_OF_READINGS_COMMON_PSALTER, OFFICE_OF_READINGS_ENGLISH_OVERRIDES, OFFICE_OF_READINGS_PROPER_PSALTER, OFFICE_OF_READINGS_PSALTER, OFFICE_OF_READINGS_SEASONAL_CYCLE, OFFICE_OF_READINGS_SEASONAL_PSALTER, PSALTER_SCHEMA, VESPERS_COMMON_PSALTER, VESPERS_PROPER_PSALTER, VESPERS_SEASONAL_PSALTER } from './data/psalter-schema';
import { getPsalmText } from '@/lib/psalm-tones/psalm-index';
import { getLatinPsalmText } from './latin-texts';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/**
 * Vulgate → Hebrew. The inverse of `hebrewToVulgate`, and ambiguous in the
 * same two places: Vulgate 9 and 113 each cover two Hebrew psalms, which the
 * index distinguishes with an A/B suffix ("Ps 9A,2").
 */
function vulgateToHebrew(vulgate: number, part?: string): number {
  if (vulgate === 9) return part === 'B' ? 10 : 9;
  if (vulgate <= 8) return vulgate;
  if (vulgate <= 112) return vulgate + 1;
  if (vulgate === 113) return part === 'B' ? 115 : 114;
  if (vulgate === 114 || vulgate === 115) return 116;
  if (vulgate <= 145) return vulgate + 1;
  if (vulgate === 146) return 147;
  return vulgate;
}

function citedPsalm(source: string): { vulgate: number; hebrew: number } | null {
  const m = source.match(/(?:^|\b)Ps\s+(\d+)\s*([AB])?/i);
  if (!m) return null;
  const vulgate = Number(m[1]);
  return { vulgate, hebrew: vulgateToHebrew(vulgate, m[2]) };
}

/** occasion/office/place → the sources of the antiphons OCO puts there. */
function loadOcoPsalmody(): Map<string, string[]> {
  const file = path.join(process.cwd(), 'IDX_ANT.csv');
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const col = Object.fromEntries(rows[0].map((h, i) => [h.trim(), i]));
  const hourOf: Record<string, string> = { L: 'lauds', V: 'vespers' };

  const index = new Map<string, string[]>();
  for (const row of rows.slice(1)) {
    const occasion = (row[col.Occasion] || '').trim().match(/^(\d)H(\d)$/);
    if (!occasion) continue;
    const hour = hourOf[(row[col.Office] || '').trim()];
    const place = (row[col.Place] || '').trim();
    if (!hour || !/^[123]$/.test(place)) continue;

    // "1H2" is week 1, day 2 counting from Sunday=1.
    const key = `${occasion[1]}|${Number(occasion[2]) - 1}|${hour}|${Number(place) - 1}`;
    const sources = index.get(key) ?? [];
    const source = (row[col.TextSource] || '').trim();
    if (source && !sources.includes(source)) sources.push(source);
    index.set(key, sources);
  }
  return index;
}

/**
 * Slots where the antiphon is genuinely not taken from its own psalm. Each is
 * a real pairing in the books, so they are listed rather than papered over.
 */
const ANTIPHON_FROM_ELSEWHERE = new Set([
  // These seven were the dangerous cases: treating TextSource as the psalm
  // assignment produced a coherent but wrong psalter. A complete 28-day
  // iBreviary cycle confirms the psalms at right are the actual assignments.
  '1|6|lauds|0',   // Ps 119 XIX with an antiphon sourced from Ps 63
  '2|1|lauds|0',   // Ps 42 with an antiphon sourced from Ps 63
  '2|6|lauds|0',   // Ps 92 with an antiphon sourced from Ps 104
  '3|4|lauds|2',   // Ps 99 with an antiphon sourced from Ps 145
  '3|6|lauds|0',   // Ps 119 XIX with an antiphon sourced from Ps 63
  '4|1|vespers|1', // Ps 136 II with an antiphon sourced from Ps 111
  '4|2|lauds|0',   // Ps 101 with an antiphon sourced from Ps 27
  '2|1|vespers|1', // Ps 45, the wedding psalm, with "Ecce sponsus venit" (Mt 25:6)
  '2|2|vespers|1', // Ps 49 (II) with Is 38:17
  '3|5|vespers|1', // Ps 135 (II) with Deut 32:36
]);

test('no psalter slot carries a Vulgate number where the office wants a Hebrew one', () => {
  const oco = loadOcoPsalmody();
  assert.ok(oco.size > 100, 'the OCO antiphon index did not load');

  const wrong: string[] = [];
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      for (const hour of ['lauds', 'vespers'] as const) {
        const units = PSALTER_SCHEMA[week]?.[day]?.[hour]?.units ?? [];
        for (let i = 0; i < units.length; i++) {
          const unit = units[i];
          if (unit.type !== 'psalm') continue;

          const key = `${week}|${day}|${hour}|${i}`;
          if (ANTIPHON_FROM_ELSEWHERE.has(key)) continue;
          const cited = (oco.get(key) ?? []).map(citedPsalm).filter(Boolean);
          if (!cited.length) continue; // Sundays: OCO indexes those elsewhere

          const id = parseInt(String(unit.id), 10);
          if (cited.some((c) => c!.hebrew === id)) continue;

          // The tell for the bug: the schema's number is the Vulgate one.
          const asVulgate = cited.find((c) => c!.vulgate === id);
          wrong.push(
            `Week ${week} ${DAYS[day]} ${hour} psalm ${i + 1}: schema says ${id}` +
            (asVulgate
              ? ` — that is the Vulgate number; OCO's antiphon belongs to Psalm ${asVulgate.hebrew}`
              : `; OCO's antiphon is from Psalm ${cited.map((c) => c!.hebrew).join(' or ')}`),
          );
        }
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('every prescribed verse range exists in the psalm it names', () => {
  // "1-13" against a psalm that ends at verse 11 silently yields a short
  // psalm, which is how the old Psalm 71 entries hid: they carried Psalm 48's
  // and Psalm 71's Vulgate verse divisions.
  const novaVulgata = fs.readFileSync(
    path.join(process.cwd(), 'jgabc-psalms', 'NovaVulgata.txt'), 'utf8',
  ).replace(/^﻿/, '');

  const lastVerse = new Map<number, number>();
  let current: number | null = null;
  for (const raw of novaVulgata.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = line.match(/^PSALMUS\s+(\d+)\b/);
    if (heading) { current = Number(heading[1]); continue; }
    const verse = line.match(/^(\d+)\s/);
    if (current && verse) lastVerse.set(current, Number(verse[1]));
  }
  assert.equal(lastVerse.size, 150, 'the Nova Vulgata psalter did not parse');

  const bad: string[] = [];
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      for (const hour of ['lauds', 'vespers'] as const) {
        for (const unit of PSALTER_SCHEMA[week]?.[day]?.[hour]?.units ?? []) {
          if (unit.type !== 'psalm' || !unit.verses) continue;
          const id = parseInt(String(unit.id), 10);
          const end = Number(unit.verses.split(/[-–]/)[1] ?? unit.verses);
          const last = lastVerse.get(id);
          if (last !== undefined && end > last) {
            bad.push(
              `Week ${week} ${DAYS[day]} ${hour}: Psalm ${id} verses "${unit.verses}" ` +
              `but the psalm ends at verse ${last}`,
            );
          }
        }
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('daytime prayer is three-part throughout the four-week psalter', () => {
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      assert.equal(DAYTIME_PSALTER[week]?.[day]?.length, 3, `week ${week}, day ${day}`);
    }
  }
  assert.deepEqual(
    Object.fromEntries(Object.entries(COMPLEMENTARY_PSALMODY).map(([hour, units]) => [hour, units.length])),
    { terce: 3, sext: 3, none: 3 },
  );
  assert.deepEqual(
    DAYTIME_PSALTER[4][1].map(unit => `${unit.id}@${unit.verses ?? ''}`),
    ['119.129-136@', '82@', '120@'],
    'Week IV Monday uses the whole of Psalm 82 followed by Psalm 120',
  );
});

test('the complete Office of Readings psalter preserves every division and omission', () => {
  const actual = (week: number, day: number) => OFFICE_OF_READINGS_PSALTER[week][day]
    .map(unit => `${unit.id}@${unit.verses}`);
  const expected: Record<number, string[][]> = {
    1: [
      ['1@1-6', '2@1-12', '3@2-9'],
      ['6@2-11', '9@2-11', '9@12-21'],
      ['10@1-11', '10@12-18', '12@2-8'],
      ['18@2-7', '18@8-20', '18@21-30'],
      ['18@31-35', '18@36-46', '18@47-51'],
      ['35@1-3,9-12', '35@13-16', '35@17-19,22-23,27-28'],
      ['131@1-3', '132@1-10', '132@11-18'],
    ],
    2: [
      ['104@1-12', '104@13-23', '104@24-35'],
      ['31@2-9', '31@10-17', '31@20-25'],
      ['37@1-11', '37@12-29', '37@30-40'],
      ['39@2-7', '39@8-14', '52@3-11'],
      ['44@2-9', '44@10-17', '44@18-26'],
      ['38@2-5', '38@6-13', '38@14-23'],
      ['136@1-9', '136@10-15', '136@16-26'],
    ],
    3: [
      ['145@1-9', '145@10-13', '145@14-21'],
      ['50@1-6', '50@7-15', '50@16-23'],
      ['68@2-11', '68@12-24', '68@25-36'],
      ['89@2-19', '89@20-30', '89@31-38'],
      ['89@39-46', '89@47-53', '90@1-17'],
      ['69@2-13', '69@14-22', '69@30-37'],
      ['107@1-16', '107@17-32', '107@33-43'],
    ],
    4: [
      ['24@1-10', '66@1-12', '66@13-20'],
      ['73@1-12', '73@13-20', '73@21-28'],
      ['102@2-12', '102@13-23', '102@24-29'],
      ['103@1-7', '103@8-16', '103@17-22'],
      ['44@2-9', '44@10-17', '44@18-26'],
      ['55@2-9', '55@10-15', '55@17-24'],
      ['50@1-6', '50@7-15', '50@16-23'],
    ],
  };
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      assert.equal(OFFICE_OF_READINGS_PSALTER[week][day].length, 3);
      assert.deepEqual(actual(week, day), expected[week][day]);
    }
  }
});

test('every Office of Readings unit has English and Latin text for its prescribed selection', () => {
  const missing: string[] = [];
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      for (const unit of OFFICE_OF_READINGS_PSALTER[week][day]) {
        if (!getPsalmText(unit.id, 'grail', unit.verses)) {
          missing.push(`English week ${week} day ${day}: ${unit.id}:${unit.verses}`);
        }
        if (!getLatinPsalmText(unit.id, unit.verses)) {
          missing.push(`Latin week ${week} day ${day}: ${unit.id}:${unit.verses}`);
        }
      }
    }
  }
  assert.deepEqual(missing, []);
});

test('every Office of Readings Common is three-part and locally renderable', () => {
  const expected = {
    dedication: ['24', '84', '87'],
    bvm: ['24', '46', '87'],
    apostles: ['19', '64', '97'],
    severalMartyrs: ['2', '33', '33'],
    oneMartyr: ['2', '11', '17'],
    pastors: ['21', '92', '92'],
    virgins: ['19', '45', '45'],
    holyMen: ['21', '92', '92'],
    holyWomen: ['19', '45', '45'],
  };
  for (const [common, units] of Object.entries(OFFICE_OF_READINGS_COMMON_PSALTER)) {
    assert.equal(units.length, 3, common);
    assert.deepEqual(units.map(unit => unit.id), expected[common as keyof typeof expected]);
    for (const unit of units) {
      assert.ok(getPsalmText(unit.id, 'grail', unit.verses), `${common}: English ${unit.id}`);
      assert.ok(getLatinPsalmText(unit.id, unit.verses), `${common}: Latin ${unit.id}`);
    }
  }
});

test('every Office of Readings proper is three-part and locally renderable', () => {
  const assignments = {
    ...OFFICE_OF_READINGS_PROPER_PSALTER,
    ...OFFICE_OF_READINGS_SEASONAL_PSALTER,
    ...Object.fromEntries(Object.entries(OFFICE_OF_READINGS_SEASONAL_CYCLE)
      .flatMap(([week, days]) => Object.entries(days ?? {})
        .map(([day, units]) => [`Season cycle ${week}/${day}`, units]))),
    ...Object.fromEntries(Object.entries(OFFICE_OF_READINGS_ENGLISH_OVERRIDES)
      .map(([key, units]) => [`English ${key}`, units])),
  };
  for (const [key, units] of Object.entries(assignments)) {
    assert.equal(units.length, 3, key);
    for (const unit of units) {
      assert.ok(getPsalmText(unit.id, 'grail', unit.verses)?.rawText, `${key}: English Psalm ${unit.id}`);
      assert.ok(getLatinPsalmText(unit.id, unit.verses), `${key}: Latin Psalm ${unit.id}`);
    }
  }
});

test('every Common and proper Vespers schema is three-part and locally renderable', () => {
  const assignments = [
    ...Object.entries(VESPERS_COMMON_PSALTER).map(([key, assignment]) => [`Common ${key}`, assignment] as const),
    ...Object.entries(VESPERS_PROPER_PSALTER).flatMap(([key, offices]) =>
      Object.entries(offices).map(([kind, assignment]) => [`${key} ${kind}`, assignment] as const)),
    ...Object.entries(VESPERS_SEASONAL_PSALTER).map(([key, assignment]) => [`Season ${key}`, assignment] as const),
  ];
  for (const [key, assignment] of assignments) {
    assert.equal(assignment.units.length, 3, key);
    for (const unit of assignment.units) {
      if (unit.type === 'psalm') {
        assert.ok(getPsalmText(unit.id, 'grail', unit.verses)?.rawText, `${key}: English Psalm ${unit.id}`);
        assert.ok(getLatinPsalmText(unit.id, unit.verses), `${key}: Latin Psalm ${unit.id}`);
      }
    }
  }
});

test('the complete Lauds cycle uses the Abbey canticle ids and canonical psalms', () => {
  const actual = (week: number, day: number) => PSALTER_SCHEMA[week][day].lauds.units
    .map(unit => `${unit.type === 'ot-canticle' ? 'OT ' : ''}${unit.id}`);
  const expected: Record<number, string[][]> = {
    1: [
      ['63', 'OT 54', '149'], ['5', 'OT 9', '29'], ['24', 'OT 10', '33'],
      ['36', 'OT 14', '47'], ['57', 'OT 49', '48'], ['51', 'OT 39', '100'],
      ['119.145-152', 'OT 1', '117'],
    ],
    2: [
      ['118', 'OT 53', '150'], ['42', 'OT 25', '19'], ['43', 'OT 35', '65'],
      ['77', 'OT 8', '97'], ['80', 'OT 30', '81'], ['51', 'OT 57', '147'],
      ['92', 'OT 4', '8'],
    ],
    3: [
      ['93', 'OT 54', '148'], ['84', 'OT 28', '96'], ['85', 'OT 31', '67'],
      ['86', 'OT 33', '98'], ['87', 'OT 37', '99'], ['51', 'OT 47', '100'],
      ['119.145-152', 'OT 19', '117'],
    ],
    4: [
      ['118', 'OT 53', '150'], ['90', 'OT 38', '135'], ['101', 'OT 52', '144'],
      ['108', 'OT 42', '146'], ['143', 'OT 45', '147'], ['51', 'OT 12', '147'],
      ['92', 'OT 51', '8'],
    ],
  };
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) assert.deepEqual(actual(week, day), expected[week][day]);
  }
});

test('week four Monday Vespers divides Psalm 136 instead of substituting Psalm 111', () => {
  const units = PSALTER_SCHEMA[4][1].vespers.units;
  assert.deepEqual(units.map(unit => unit.id), ['136', '136', '4']);
  assert.deepEqual(units.slice(0, 2).map(unit => unit.verses), ['1-9', '10-26']);
});
