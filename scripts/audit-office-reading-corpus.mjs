/**
 * Audit source and machine-translation coverage over a complete Gregorian
 * weekday/leap-year cycle. This is intentionally independent of the live
 * iBreviary matrix, which audits rendered structure and psalmody samples.
 */

import fs from 'node:fs';
import { getLiturgicalContext } from '../lib/liturgy/calendar-context.ts';
import { getLatinOfficeReadings } from '../lib/liturgy/latin-office-readings.ts';
import { officeReadingSourceHash } from '../lib/liturgy/machine-office-readings.ts';

const corpus = JSON.parse(fs.readFileSync(
  'lib/liturgy/data/machine-office-readings.en.json',
  'utf8',
));
const firstYear = Number(process.env.AUDIT_START_YEAR) || 2000;
const lastYear = Number(process.env.AUDIT_END_YEAR) || firstYear + 27;
const sourceHashes = new Set();
const sourceGapDates = new Map();
const sourceGapGroups = new Map();
const translationGapDates = new Map();
let dates = 0;
let expectedComponents = 0;

function expectedFields(office) {
  if (office?.structure === 'easterVigil') {
    return [
      ['introductoryRubric', office.introductoryRubric],
      ...Array.from({ length: 4 }, (_, index) => [`lesson${index + 1}`, office.lessons?.[index]?.reading]),
      ...Array.from({ length: 3 }, (_, index) => [`response${index + 1}`, office.lessons?.[index]?.response]),
      ...Array.from({ length: 2 }, (_, index) => [`prayer${index + 1}`, office.lessons?.[index]?.prayer]),
      ['concludingPrayer', office.concludingPrayer],
    ];
  }
  return [
    ['versicle', office?.versicle],
    ['readingOne', office?.readingOne],
    ['responsoryOne', office?.responsoryOne],
    ['readingTwo', office?.readingTwo],
    ['responsoryTwo', office?.responsoryTwo],
  ];
}

function addGap(map, iso, field) {
  const fields = map.get(iso) || [];
  fields.push(field);
  map.set(iso, fields);
}

for (let date = new Date(Date.UTC(firstYear, 0, 1)); date.getUTCFullYear() <= lastYear; date.setUTCDate(date.getUTCDate() + 1)) {
  dates++;
  const iso = date.toISOString().slice(0, 10);
  const context = await getLiturgicalContext(new Date(date), 'readings');
  const office = getLatinOfficeReadings(context);
  const missingSourceFields = [];
  for (const [field, source] of expectedFields(office)) {
    expectedComponents++;
    if (!source) {
      addGap(sourceGapDates, iso, field);
      missingSourceFields.push(field);
      continue;
    }
    const hash = officeReadingSourceHash(source);
    sourceHashes.add(hash);
    if (!corpus.translations[hash]?.text) addGap(translationGapDates, iso, field);
  }
  if (missingSourceFields.length) {
    const groupKey = `${context.key}|${missingSourceFields.join(',')}`;
    const group = sourceGapGroups.get(groupKey) || {
      key: context.key,
      celebration: context.name,
      rank: context.rank,
      missing: missingSourceFields,
      dates: [],
    };
    group.dates.push(iso);
    sourceGapGroups.set(groupKey, group);
  }
}

console.log(JSON.stringify({
  calendarCycle: { firstYear, lastYear, dates },
  expectedComponents,
  uniqueSourceTexts: sourceHashes.size,
  translatedUniqueSourceTexts: [...sourceHashes]
    .filter(hash => corpus.translations[hash]?.text).length,
  sourceGapDateCount: sourceGapDates.size,
  translationGapDateCount: translationGapDates.size,
  sourceGapGroups: [...sourceGapGroups.values()].map(group => ({
    ...group,
    dateCount: group.dates.length,
    sampleDates: group.dates.slice(0, 5),
    dates: undefined,
  })),
  ...(process.env.AUDIT_VERBOSE === '1' ? {
    sourceGaps: Object.fromEntries(sourceGapDates),
    translationGaps: Object.fromEntries(translationGapDates),
  } : {}),
}, null, 2));

if (translationGapDates.size) process.exitCode = 1;
