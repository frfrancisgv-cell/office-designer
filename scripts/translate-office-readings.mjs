#!/usr/bin/env node

/**
 * Draft machine-produced English translations into the checked-in corpus.
 * Rendering reads only that corpus; it never contacts an AI service.
 *
 * Translation is performed in resumable batches through the authenticated
 * Antigravity CLI. Each entry is keyed by the SHA-256 hash of its NFC Latin
 * source, so a changed source cannot silently retain a stale translation.
 *
 * With no date arguments, the script traverses a complete 28-year Gregorian
 * calendar cycle. This exposes sanctoral texts suppressed by Sundays in any
 * single year, leap-day material, and every movable temporal assignment.
 *
 * Usage:
 *   node --import ./scripts/test-register.mjs scripts/translate-office-readings.mjs
 *   node --import ./scripts/test-register.mjs scripts/translate-office-readings.mjs 2026-01-04
 */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getLiturgicalContext } from '../lib/liturgy/calendar-context.ts';
import { getLatinOfficeReadings } from '../lib/liturgy/latin-office-readings.ts';
import {
  officeReadingContextKey,
  officeReadingReference,
  officeReadingSourceHash,
} from '../lib/liturgy/machine-office-readings.ts';

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();
const CORPUS_PATH = path.join(ROOT, 'lib/liturgy/data/machine-office-readings.en.json');
const ANTIGRAVITY = process.env.ANTIGRAVITY_CLI || '/home/ftherese/.gemini/bin/agy';
const MODEL = process.env.TRANSLATE_MODEL || 'gemini-3.1-pro-low';
const EFFORT = process.env.TRANSLATE_EFFORT || (MODEL.endsWith('-low') ? 'low' : 'high');
const BATCH_CHARS = Math.max(8_000, Number(process.env.TRANSLATE_BATCH_CHARS) || 40_000);
const CONCURRENCY = Math.max(1, Number(process.env.TRANSLATE_CONCURRENCY) || 2);

const OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    translations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['id', 'text'],
        additionalProperties: false,
      },
    },
  },
  required: ['translations'],
  additionalProperties: false,
});

function requestedDates() {
  if (process.argv.length > 2) return process.argv.slice(2);
  const firstYear = Number(process.env.TRANSLATE_START_YEAR) || 2000;
  const lastYear = Number(process.env.TRANSLATE_END_YEAR) || firstYear + 27;
  const dates = [];
  for (let date = new Date(Date.UTC(firstYear, 0, 1)); date.getUTCFullYear() <= lastYear; date.setUTCDate(date.getUTCDate() + 1)) {
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}

function fields(office) {
  const values = [
    office.versicle,
    office.readingOne,
    office.responsoryOne,
    office.readingTwo,
    office.responsoryTwo,
    office.introductoryRubric,
    office.concludingPrayer,
  ];
  for (const lesson of office.lessons || []) {
    values.push(lesson.reading, lesson.response, lesson.prayer);
  }
  return values.filter(Boolean);
}

function makeBatches(entries) {
  const batches = [];
  let batch = [];
  let chars = 0;
  for (const entry of entries) {
    if (batch.length && chars + entry.source.length > BATCH_CHARS) {
      batches.push(batch);
      batch = [];
      chars = 0;
    }
    batch.push(entry);
    chars += entry.source.length;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

function promptFor(batch) {
  return [
    'Translate every supplied text from ecclesiastical Latin into faithful, natural English.',
    'These are texts from the Roman Liturgy of the Hours: Scripture, patristic readings, rubrics, prayers, versicles, and responsories.',
    'Produce a fresh translation; do not imitate or quote a modern copyrighted liturgical edition.',
    'Preserve meaning, paragraph breaks, Bible and work citations, proper names, verse numbering, and every ℣. and ℞. marker.',
    'Do not add headings, commentary, doctrinal explanations, or translator notes.',
    'Return exactly one translation for every id, with ids unchanged, using the required JSON schema.',
    '',
    JSON.stringify(batch.map(({ id, source }) => ({ id, source }))),
  ].join('\n');
}

function validate(source, translated) {
  if (!translated?.trim()) throw new Error('empty translation');
  const ratio = translated.length / source.length;
  if (ratio < 0.28 || ratio > 2.5) throw new Error(`suspicious length ratio ${ratio.toFixed(2)}`);
  for (const sign of ['℣', '℞']) {
    const pattern = new RegExp(`${sign}\\s*\\.`, 'gu');
    const wanted = source.match(pattern)?.length ?? 0;
    const got = translated.match(pattern)?.length ?? 0;
    if (wanted !== got) throw new Error(`${sign}. count changed from ${wanted} to ${got}`);
  }
}

async function translateBatch(batch) {
  let stdout;
  let stderr;
  try {
    ({ stdout, stderr } = await execFileAsync(ANTIGRAVITY, [
      '--model', MODEL,
      '--effort', EFFORT,
      '--mode', 'plan',
      '--disable-slash-commands',
      '--output-format', 'json',
      '--json-schema', OUTPUT_SCHEMA,
      '--print-timeout', '15m',
      `--print=${promptFor(batch)}`,
    ], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      timeout: 16 * 60 * 1000,
    }));
  } catch (error) {
    throw new Error(error.stderr?.trim() || error.stdout?.trim() || error.message);
  }
  const envelope = JSON.parse(stdout);
  if (envelope.status !== 'SUCCESS' || !envelope.structured_output) {
    throw new Error(envelope.response || stderr || `Antigravity status ${envelope.status}`);
  }
  return envelope.structured_output.translations;
}

function save(corpus) {
  corpus.translations = Object.fromEntries(
    Object.entries(corpus.translations).sort(([a], [b]) => a.localeCompare(b)),
  );
  fs.writeFileSync(CORPUS_PATH, `${JSON.stringify(corpus, null, 2)}\n`);
}

const corpus = JSON.parse(fs.readFileSync(CORPUS_PATH, 'utf8'));
corpus.meta.generator = 'Gemini 3.1 Pro via Antigravity (High and Low variants)';
corpus.meta.promptVersion = 2;
corpus.offices = {};
const manifestSeen = new Map();
const pending = new Map();
const reachableHashes = new Set();
const dates = requestedDates();
for (const iso of dates) {
  const context = await getLiturgicalContext(new Date(`${iso}T00:00:00Z`), 'readings');
  const office = getLatinOfficeReadings(context);
  if (office) {
    const key = officeReadingContextKey(context);
    const reference = officeReadingReference(office);
    const existing = manifestSeen.get(key);
    if (existing && JSON.stringify(existing) !== JSON.stringify(reference)) {
      throw new Error(`Office-reading manifest collision for ${key} on ${iso}`);
    }
    manifestSeen.set(key, reference);
    corpus.offices[key] = reference;
  }
  for (const source of office ? fields(office) : []) {
    const id = officeReadingSourceHash(source);
    reachableHashes.add(id);
    if (!corpus.translations[id]) pending.set(id, source);
  }
}

const staleHashes = Object.keys(corpus.translations)
  .filter(id => !reachableHashes.has(id));
for (const id of staleHashes) delete corpus.translations[id];

const batches = makeBatches([...pending].map(([id, source]) => ({ id, source })));
console.log(`${dates.length} dates exposed ${pending.size} untranslated unique texts in ${batches.length} batches; ${staleHashes.length} stale hashes pruned.`);
let cursor = 0;
let completed = 0;
const failedAttempts = new Map();
async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= batches.length) return;
    const batch = batches[index];
    let translated;
    try {
      translated = await translateBatch(batch);
    } catch (error) {
      const summary = String(error.message).replace(/\s+/g, ' ').slice(0, 500);
      console.error(`Batch ${index + 1}: ${summary}`);
      if (batch.length > 1) {
        const middle = Math.ceil(batch.length / 2);
        batches.push(batch.slice(0, middle), batch.slice(middle));
        console.error(`Batch ${index + 1} split into ${middle} and ${batch.length - middle} entries.`);
        continue;
      }
      const attempts = (failedAttempts.get(batch[0].id) || 0) + 1;
      failedAttempts.set(batch[0].id, attempts);
      if (attempts >= 3) throw new Error(`${batch[0].id}: ${summary}`);
      batches.push(batch);
      continue;
    }

    const byId = new Map(translated.map(entry => [entry.id, entry.text]));
    const retry = [];
    let saved = 0;
    for (const entry of batch) {
      try {
        validate(entry.source, byId.get(entry.id));
        corpus.translations[entry.id] = { text: byId.get(entry.id).trim() };
        saved++;
      } catch (error) {
        const attempts = (failedAttempts.get(entry.id) || 0) + 1;
        failedAttempts.set(entry.id, attempts);
        if (attempts >= 3) throw new Error(`${entry.id}: ${error.message}`);
        retry.push(entry);
        console.error(`${entry.id.slice(0, 12)} retry ${attempts}: ${error.message}`);
      }
    }
    if (retry.length) batches.push(...makeBatches(retry));
    completed += saved;
    if (saved) save(corpus);
    console.log(`[${index + 1}/${batches.length}] ${completed}/${pending.size} translations saved`);
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batches.length) }, () => worker()));
save(corpus);
console.log(`${pending.size} translations added; ${Object.keys(corpus.translations).length} total using ${MODEL}.`);
