/**
 * Rebuilds BY_SYLLABLE in lib/psalm-tones/english-stress.ts: the syllable each
 * word's acute falls on in the two psalters (vendor/psautier), by majority, as
 * englishPhoneticSyllabify divides it. Run it after changing that function.
 *
 *   node --import ./scripts/test-register.mjs scripts/build-english-stress.mjs
 *
 * `--check` only reports the difference. The words seldom accented and the
 * unstressed prefixes in that file do not depend on the division and are kept.
 */
import fs from 'node:fs';
import path from 'node:path';

const FILE = 'lib/psalm-tones/english-stress.ts';
const { englishPhoneticSyllabify, stressKey } = await import(process.env.SYLLABIFIER ?? '../lib/psalm-tones/english-phonetic.ts');
const { ENGLISH_STRESS } = await import('../lib/psalm-tones/english-stress.ts');
const CORPUS = [['vendor/psautier/revisedGrailPsalter', /^Psalm \d/], ['vendor/psautier/theAbbeyPsalmsAndCanticles', /^(NT|OT) \d/]];
const votes = new Map();
for (const [dir, isText] of CORPUS) for (const name of fs.readdirSync(dir)) {
  if (!isText.test(name)) continue;
  for (const word of fs.readFileSync(path.join(dir, name), 'utf8').match(/[A-Za-z'’áéíóúýÁÉÍÓÚÝ]+/g) ?? []) {
    const at = word.search(/[áéíóúýÁÉÍÓÚÝ]/);
    const key = stressKey(word);
    if (at < 0 || !/^[a-z][a-z']*$/.test(key)) continue;
    const parts = englishPhoneticSyllabify(key);
    if (parts.length < 2) continue;
    let end = 0;
    const index = parts.findIndex((part) => at < (end += part.length));
    const tally = votes.get(key) ?? new Map();
    votes.set(key, tally.set(index, (tally.get(index) ?? 0) + 1));
  }
}
const next = new Map();
for (const [key, tally] of votes) {
  next.set(key, [...tally].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]);
}
const changed = [...new Set([...next.keys(), ...ENGLISH_STRESS.keys()])].filter((k) => next.get(k) !== ENGLISH_STRESS.get(k)).sort();
console.log(`${next.size} forms, ${changed.length} differ:`, changed.map((k) => `${k} ${ENGLISH_STRESS.get(k) ?? '-'}>${next.get(k) ?? '-'}`).join(', '));
if (!process.argv.includes('--check')) {
  const groups = new Map();
  for (const [key, index] of [...next].sort()) groups.set(index, [...(groups.get(index) ?? []), key]);
  const body = [...groups].sort((a, b) => a[0] - b[0]).map(([index, words]) => {
    const lines = [''];
    for (const w of words) lines.at(-1).length + w.length > 72 ? lines.push(`${w} `) : (lines[lines.length - 1] += `${w} `);
    lines[lines.length - 1] = lines.at(-1).trimEnd();
    return `  // ${words.length} forms\n  ${index}:\n      ${lines.map((l) => JSON.stringify(l)).join('\n    + ')},`;
  }).join('\n');
  const source = fs.readFileSync(FILE, 'utf8');
  const out = source.replace(/(const BY_SYLLABLE: Record<number, string> = \{\n)[\s\S]*?(\n\};)/, (_, a, b) => a + body + b)
    .replace(/\d+ multi-syllable forms with a known/, `${next.size} multi-syllable forms with a known`);
  fs.writeFileSync(FILE, out);
}
