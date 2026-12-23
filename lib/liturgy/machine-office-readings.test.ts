import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getLiturgicalContext } from './calendar-context';
import {
  getMachineEnglishOfficeReadings,
  officeReadingSourceHash,
} from './machine-office-readings';
import { generateCanonicalOffice } from './office-engine';

const SAMPLE = new Date('2026-07-21T00:00:00Z');

test('source hashes normalize canonically equivalent Unicode', () => {
  assert.equal(
    officeReadingSourceHash('grátia'),
    officeReadingSourceHash('gra\u0301tia'),
  );
});

test('checked-in machine readings retain every ordinary long-reading component', async () => {
  const context = await getLiturgicalContext(SAMPLE, 'readings');
  const office = getMachineEnglishOfficeReadings(context);

  assert.match(office?.translationNotice ?? '', /machine-produced English translation/i);
  assert.match(office?.versicle ?? '', /^℣\./);
  assert.match(office?.versicle ?? '', /\n℞\./);
  assert.match(office?.readingOne ?? '', /second Letter to the Corinthians/i);
  assert.match(office?.responsoryOne ?? '', /^℞\./);
  assert.match(office?.readingTwo ?? '', /Ignatius of Antioch/i);
  assert.match(office?.responsoryTwo ?? '', /^℞\./);
});

test('the English office has its lessons, without a notice of who translated them', async () => {
  const content = (await generateCanonicalOffice({
    date: SAMPLE,
    hour: 'readings',
    lang: 'en',
  })).map(block => block.content).join('\n');

  assert.doesNotMatch(content, /not an approved liturgical translation/i);
  assert.match(content, /second Letter to the Corinthians/i);
  assert.match(content, /Ignatius of Antioch/i);
  assert.doesNotMatch(content, /long reading is not yet present/i);
});
