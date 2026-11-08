/**
 * Compare structural signatures from the offline engine and live iBreviary.
 *
 * Run:
 *   node --import ./scripts/test-register.mjs scripts/audit-liturgy.mjs
 *   node --import ./scripts/test-register.mjs scripts/audit-liturgy.mjs 2026-03-08 2026-08-15
 *
 * With no dates, a deterministic sample is drawn from the requested year so
 * an audit can be repeated. Set AUDIT_YEAR and AUDIT_SEED to change it.
 */

import * as cheerio from 'cheerio';
import { generateCanonicalOffice } from '../lib/liturgy/office-engine.ts';
import { getLiturgicalContext } from '../lib/liturgy/calendar-context.ts';
import { getIBreviarySessions } from '../lib/ibreviary/session.ts';
import { parseBlocks, selectDaytimeOffice } from '../app/api/ibreviary/parse-blocks.ts';
import { propagateTones } from '../lib/psalm-tones/propagate.ts';

const ALL_HOURS = ['readings', 'lauds', 'terce', 'sext', 'none', 'vespers', 'compline'];
const requestedHours = (process.env.AUDIT_HOURS || '').split(',').map(value => value.trim()).filter(Boolean);
const SUMMARY_ONLY = process.env.AUDIT_SUMMARY === '1';
const HOURS = requestedHours.length
  ? requestedHours.filter(hour => ALL_HOURS.includes(hour))
  : ALL_HOURS;
const PAGE = {
  readings: 'ufficio_delle_letture', lauds: 'lodi', terce: 'ora_media',
  sext: 'ora_media', none: 'ora_media', vespers: 'vespri', compline: 'compieta',
};

function sampleDates(year, count = 8, seed = 1969) {
  let state = seed >>> 0;
  const next = () => (state = (1664525 * state + 1013904223) >>> 0) / 2 ** 32;
  const days = new Date(Date.UTC(year + 1, 0, 1)) - new Date(Date.UTC(year, 0, 1));
  const picked = new Set();
  while (picked.size < count) {
    const offset = Math.floor(next() * (days / 86_400_000));
    picked.add(new Date(Date.UTC(year, 0, 1 + offset)).toISOString().slice(0, 10));
  }
  return [...picked].sort();
}

function signature(blocks) {
  const canonicalPsalmNumber = (value) => {
    const raw = String(value ?? '?');
    // English iBreviary retains the old split names Psalm 9A/9B, while the
    // offline corpus consistently uses Hebrew numbering 9/10.
    if (/^9A$/i.test(raw)) return '9';
    if (/^9B$/i.test(raw)) return '10';
    if (/^19[AB]$/i.test(raw)) return '19';
    // The offline schema keeps the Psalm 119 strophe in the id so it can load
    // only the appointed verses. iBreviary stores the strophe on the title
    // line but propagates the canonical psalm number onto the text block.
    if (/^119(?:\..*)?$/i.test(raw)) return '119';
    return raw;
  };
  const psalmodyStart = blocks.findIndex(block =>
    block.type === 'heading' && /^(?:PSALMODY|PSALMODIA|SALMODIA)$/i.test(block.content.trim()),
  );
  const psalmodyEnd = psalmodyStart < 0 ? -1 : blocks.findIndex((block, index) =>
    index > psalmodyStart && block.type === 'heading',
  );
  const psalmodyBlocks = psalmodyStart < 0
    ? []
    : blocks.slice(psalmodyStart + 1, psalmodyEnd < 0 ? undefined : psalmodyEnd);
  const allPsalms = blocks.filter(block => block.type === 'psalm');
  const psalmodyPsalms = psalmodyStart < 0
    // A few iBreviary pages concatenate the PSALMODY label onto hymn tune
    // metadata. The first three psalm blocks are still the office psalmody;
    // the Gospel canticle follows them.
    ? allPsalms.slice(0, 3)
    : psalmodyBlocks.filter(block => block.type === 'psalm');
  const complinePsalmodyOptions = ['Sunday I', 'Sunday II'].flatMap(label => {
    const labelAt = blocks.findIndex(block => block.type === 'heading' && block.content.trim() === label);
    if (labelAt < 0) return [];
    const optionStart = blocks.findIndex((block, index) => index > labelAt
      && block.type === 'heading' && block.content.trim() === 'PSALMODY');
    if (optionStart < 0) return [];
    const optionEnd = blocks.findIndex((block, index) => index > optionStart && block.type === 'heading');
    const psalms = blocks.slice(optionStart + 1, optionEnd < 0 ? undefined : optionEnd)
      .filter(block => block.type === 'psalm')
      .map(block => canonicalPsalmNumber(block.psalmNumber));
    return psalms.length ? [{ label, psalms }] : [];
  });
  return {
    counts: Object.fromEntries([...new Set(blocks.map(block => block.type))].sort()
      .map(type => [type, blocks.filter(block => block.type === type).length])),
    headings: blocks.filter(block => block.type === 'heading').map(block => block.content),
    psalms: allPsalms
      .map(block => canonicalPsalmNumber(block.psalmNumber)),
    psalmody: psalmodyPsalms
      .map(block => canonicalPsalmNumber(block.psalmNumber)),
    complinePsalmodyOptions,
    placeholders: blocks.filter(block => /^\s*\[/.test(block.content))
      .map(block => block.content.split('\n')[0]),
    hasOfficeBody: blocks.some(block => block.type === 'heading' || block.type === 'psalm'),
    conditionalHigherRankOffice: blocks.some(block =>
      /where this Memorial is observed as a Solemnity or Feast/i.test(block.content),
    ),
  };
}

async function livePages(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  const sessions = await getIBreviarySessions('en', String(day), String(month), String(year));
  const codes = [...new Set(HOURS.map(hour => PAGE[hour]))];
  return Object.fromEntries(await Promise.all(codes.map(async code => {
    const response = await fetch(`https://www.ibreviary.com/m2/breviario.php?s=${code}`, {
      headers: sessions.fetchHeaders,
    });
    if (!response.ok) throw new Error(`${iso} ${code}: HTTP ${response.status}`);
    return [code, await response.text()];
  })));
}

async function auditDate(iso) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  const pages = await livePages(iso);
  const rows = [];
  for (const hour of HOURS) {
    const $ = cheerio.load(pages[PAGE[hour]]);
    if (hour === 'terce' || hour === 'sext' || hour === 'none') selectDaytimeOffice($, hour);
    const live = propagateTones(parseBlocks($, '', '', hour));
    const [offline, context] = await Promise.all([
      generateCanonicalOffice({ date, hour, lang: 'en' }),
      getLiturgicalContext(date, hour),
    ]);
    rows.push({
      date: iso,
      hour,
      context: { key: context.key, rank: context.rank, vespersKind: context.vespersKind },
      iBreviary: signature(live),
      offline: signature(offline),
    });
  }
  return rows;
}

const args = process.argv.slice(2).filter(arg => /^\d{4}-\d{2}-\d{2}$/.test(arg));
const year = Number(process.env.AUDIT_YEAR || new Date().getUTCFullYear());
const seed = Number(process.env.AUDIT_SEED || 1969);
const dates = args.length ? args : sampleDates(year, 8, seed);

console.log(JSON.stringify({ dates, seed: args.length ? null : seed }));
const audited = [];
for (const date of dates) {
  for (const row of await auditDate(date)) {
    audited.push(row);
    if (!SUMMARY_ONLY) console.log(JSON.stringify(row));
  }
}

if (SUMMARY_ONLY) {
  const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
  // A weekday solemnity normally uses three distinct complementary series at
  // Terce, Sext, and None. If iBreviary instead repeats one ferial psalmody at
  // all three while the calendar engine observes the solemnity, the two
  // sources are on different calendar branches for the whole date. Detect
  // that evidence across the date, rather than hard-coding a feast or year.
  const calendarDivergenceDates = new Set();
  for (const date of new Set(audited.map(row => row.date))) {
    const rows = audited.filter(row => row.date === date);
    const daytime = rows.filter(row => ['terce', 'sext', 'none'].includes(row.hour));
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0
      || daytime.length !== 3
      || daytime.some(row => row.context.rank !== 'SOLEMNITY')) continue;
    const liveSeries = new Set(daytime.map(row => JSON.stringify(row.iBreviary.psalmody)));
    const offlineSeries = new Set(daytime.map(row => JSON.stringify(row.offline.psalmody)));
    if (liveSeries.size === 1 && offlineSeries.size === 3) calendarDivergenceDates.add(date);
  }
  const classification = row => {
    if (same(row.iBreviary.psalmody, row.offline.psalmody)) return 'exact';
    if (calendarDivergenceDates.has(row.date)) return 'calendarVariant';
    // iBreviary can publish both Sunday Compline schemas on an ordinary
    // weekday. GILH 88 permits either as a substitution for the appointed
    // weekday psalmody. Match the correct branch after First/Second Vespers;
    // otherwise record a permitted alternative, not a structural mismatch.
    if (row.hour === 'compline'
      && row.iBreviary.complinePsalmodyOptions.some(option => same(option.psalms, row.offline.psalmody))) {
      return 'exact';
    }
    if (row.hour === 'compline' && row.iBreviary.complinePsalmodyOptions.length > 1) {
      return 'permittedAlternative';
    }
    // The Latin Liturgia Horarum labels Sunday II Compline explicitly for
    // Sundays and solemnities. iBreviary nevertheless sometimes serves the
    // civil weekday branch after a weekday solemnity; preserve the normative
    // First/Second-Vespers resolution and report the reference divergence.
    if (row.hour === 'compline' && row.context.vespersKind !== 'ordinary') {
      return 'referenceVariant';
    }
    // Some sanctoral pages explicitly say that the displayed office is only
    // for places where a General Calendar memorial has local feast/solemnity
    // rank. That is a calendar-option comparison, not evidence that the
    // normative memorial psalter generated offline is wrong.
    if (row.iBreviary.conditionalHigherRankOffice) return 'calendarVariant';
    // Future iBreviary dates occasionally return only the service label and
    // no office body. Keep that visibly unverified rather than calling an
    // offline psalmody mismatch or silently counting it as a pass.
    if (!row.iBreviary.hasOfficeBody) return 'referenceUnavailable';
    return 'mismatch';
  };
  const byHour = Object.fromEntries(HOURS.map(hour => {
    const rows = audited.filter(row => row.hour === hour);
    const statuses = rows.map(classification);
    return [hour, {
      total: rows.length,
      exactPsalmodyMatches: statuses.filter(status => status === 'exact').length,
      calendarVariants: statuses.filter(status => status === 'calendarVariant').length,
      permittedAlternatives: statuses.filter(status => status === 'permittedAlternative').length,
      referenceVariants: statuses.filter(status => status === 'referenceVariant').length,
      referenceUnavailable: statuses.filter(status => status === 'referenceUnavailable').length,
      mismatches: statuses.filter(status => status === 'mismatch').length,
      offlinePlaceholderRows: rows.filter(row => row.offline.placeholders.length > 0).length,
    }];
  }));
  const mismatches = audited
    .filter(row => classification(row) === 'mismatch')
    .map(row => ({
      date: row.date,
      hour: row.hour,
      context: row.context,
      iBreviary: row.iBreviary.psalmody,
      offline: row.offline.psalmody,
      offlinePlaceholders: row.offline.placeholders,
    }));
  const nonComparable = audited
    .filter(row => ['calendarVariant', 'permittedAlternative', 'referenceVariant', 'referenceUnavailable'].includes(classification(row)))
    .map(row => ({
      date: row.date,
      hour: row.hour,
      status: classification(row),
      context: row.context,
      iBreviary: row.iBreviary.psalmody,
      offline: row.offline.psalmody,
    }));
  console.log(JSON.stringify({ byHour, mismatches, nonComparable }, null, 2));
}
