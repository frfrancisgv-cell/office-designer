/**
 * The English Gospel canticles, read out of the Abbey Psalms and Canticles.
 *
 * They are the Abbey's NT 1, 2 and 3, read through the psalm index like every
 * other canticle. They used to be cut out of `canticlesOTNTlineNumbers.txt`,
 * the Abbey's whole canticle section in one file — the same words, but with
 * no accents on them, so the Magnificat, Benedictus and Nunc dimittis were the
 * only psalmody in the office whose stresses had to be guessed from the
 * dictionary rather than read from the editors' own marks. Before that,
 * `getGospelCanticleText` looked under a `lypsautierant/psautier/` path that
 * no longer exists, missed, and fell through to `jgabc-psalms/Magnificat.txt`
 * — so an English Vespers printed the Magnificat in Latin.
 */

import { getEntryByKey } from '../psalm-tones/psalm-index';

export type GospelCanticle = 'Benedictus' | 'Magnificat' | 'Nunc dimittis';

/**
 * Accented to match the Grail psalter's own doxology, so that a canticle and
 * the psalms around it point and typeset alike. Used where an Abbey file
 * carries no Glory Be of its own.
 */
export const ENGLISH_DOXOLOGY =
  'Glóry to the Fáther, and to the Són,\n' +
  'and to the Hóly Spírit:\n' +
  'as it wás in the begínning, is nów,\n' +
  'and will be for éver. Amén.';

const ABBEY_KEY: Record<GospelCanticle, string> = {
  'Magnificat': 'nt-1',
  'Benedictus': 'nt-2',
  'Nunc dimittis': 'nt-3',
};

let cache: Partial<Record<GospelCanticle, string | null>> = {};

export function getEnglishGospelCanticleText(name: GospelCanticle): string | null {
  if (name in cache) return cache[name] ?? null;

  const key = ABBEY_KEY[name];
  const entry = key ? getEntryByKey(key) : null;
  if (!entry || !entry.verses.length) return (cache[name] = null);

  // Strophes are kept apart by a blank line — they are the stanza breaks the
  // pointing engines read. The verse labels are already gone: the index
  // strips them, and one left in would be counted as a syllable.
  const strophes: string[][] = [];
  let current: number | null = null;
  for (const verse of entry.verses) {
    if (verse.strophe !== current) {
      strophes.push([]);
      current = verse.strophe;
    }
    strophes[strophes.length - 1].push(verse.text);
  }
  const body = strophes.map(lines => lines.join('\n')).join('\n\n');

  return (cache[name] = `${body}\n\n${entry.doxology || ENGLISH_DOXOLOGY}`);
}

/** Exposed so a test can force a re-read; not used in the request path. */
export function clearEnglishCanticleCache(): void {
  cache = {};
}
