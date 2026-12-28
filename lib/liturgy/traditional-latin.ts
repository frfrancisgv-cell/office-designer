/**
 * Which Latin the psalms and canticles are in: the Nova Vulgata that the
 * Liturgia Horarum prints, or the traditional Latin of the Vulgate, as the
 * Roman Breviary sings it («a progénie in progénies»).
 *
 * The traditional text is englishPsalter's `data/vulgate-psalter.json`, copied
 * here with the other shared files. Its verses are numbered as the office
 * numbers them, so a part of a psalm is the same part in either Latin. (The
 * older `jgabc-psalms/NNN.txt` have no numbers to take a part by.)
 */
import fs from 'fs';
import path from 'path';
import type { UserPreferences } from '../types';
import { getCorpusCanticleRef, getCorpusGospelCanticle, getCorpusLatinCanticle, withLatinStrophes } from './horarum-corpus';
import { LATIN_DOXOLOGY, getLatinCanticleText, getLatinGospelCanticleText, getLatinPsalmText, verseFilter } from './latin-texts';

export type LatinPsalter = UserPreferences['latinPsalter'];

export interface VulgatePsalter {
  /** By Hebrew number, each chanting verse: its number, that of its second half where it is another, its words. */
  psalms: Record<string, [number, number | null, string][]>;
  /** The parts the books sing («27|1-6|I»), strophe by strophe, each verse by its place in `psalms`. */
  divisions: Record<string, number[][]>;
  /** What is written out whole: the canticles, by their Latin reference. */
  texts: Record<string, string>;
}

let loaded: VulgatePsalter | undefined;

function psalter(): VulgatePsalter {
  if (loaded) return loaded;
  let text: string;
  try {
    text = fs.readFileSync(path.join(process.cwd(), 'data', 'vulgate-psalter.json'), 'utf8');
  } catch {
    throw new Error('The traditional Latin of the psalms has not been copied here yet. Choose the Nova Vulgata in Settings, or try again later.');
  }
  return (loaded = JSON.parse(text) as VulgatePsalter);
}

export const latinPsalterOf = (value: string | null | undefined): LatinPsalter => (value === 'vulgate' ? 'vulgate' : 'nova-vulgata');

/** A psalm by its Hebrew number, or the verses of it that the office sings, in the books' strophes. */
export function traditionalPsalm(from: VulgatePsalter, id: number | string, verses?: string): string | null {
  const [psalm, part] = String(id).split('.');
  const all = from.psalms[psalm];
  if (!all) return null;
  const wanted = verseFilter(part) ?? verseFilter(verses);
  const chosen = all.map((_, i) => i).filter(i => !wanted || wanted(all[i][0]));
  if (!chosen.length) return null;
  const divisions = Object.entries(from.divisions).filter(([key]) => key.split('|')[0] === psalm).map(([, strophes]) => strophes);
  const own = divisions.find(strophes => strophes.flat().join() === chosen.join());
  const openings = new Set((own ? [own] : divisions).flat().map(strophe => strophe[0]));
  return chosen.map((i, k) => (k && openings.has(i) ? '\n' : '') + all[i][2]).join('\n');
}

/** A canticle by its Latin reference, without verse numbers. */
export function traditionalCanticle(from: VulgatePsalter, reference: string): string | null {
  // As englishPsalter's own `canticleKey` has it: without «Cf.», or a space before a half-verse's letter.
  const key = reference.replace(/^Cf\. /, '').replace(/(\d) (?=[a-d]+\b)/g, '$1');
  return from.texts[key]?.replace(/^\d+ /gm, '') ?? null;
}

/** The traditional words in place of the others, with the Glory Be where those had it. */
const inPlaceOf = (other: string | null, traditional: string | null): string | null =>
  (traditional && (!other || other.includes('Glória Patri')) ? `${traditional}\n\n${LATIN_DOXOLOGY}` : traditional) ?? other;

export function latinPsalm(id: number | string, verses?: string, which: LatinPsalter = 'nova-vulgata'): string | null {
  const nova = getLatinPsalmText(id, verses);
  if (which === 'vulgate') {
    const traditional = traditionalPsalm(psalter(), id, verses);
    if (traditional) return inPlaceOf(nova, traditional);
  }
  return nova && withLatinStrophes(nova, id);
}

/**
 * An Office canticle by the Abbey's number; one with no traditional text keeps
 * the book's. The book's words are those of `liturgia-horarum/corpus`, in the
 * Latin englishPsalter last wrote it in: since 27 December 2026 that is the
 * Vulgate, until its `scripts/export-corpus.ts` asks for `nova-vulgata`.
 */
export function latinCanticle(kind: 'ot' | 'nt', num: number, which: LatinPsalter = 'nova-vulgata'): string | null {
  const key = `${kind.toUpperCase()} ${num}`;
  const nova = getCorpusLatinCanticle(key) || getLatinCanticleText(kind, num);
  if (which !== 'vulgate') return nova;
  const reference = getCorpusCanticleRef(key);
  return inPlaceOf(nova, reference ? traditionalCanticle(psalter(), reference) : null);
}

const GOSPEL_CANTICLES: Record<string, string> = { benedictus: 'Lc 1, 68', magnificat: 'Lc 1, 46', 'nunc dimittis': 'Lc 2, 29' };

export function latinGospelCanticle(name: string, which: LatinPsalter = 'nova-vulgata'): string | null {
  const nova = getCorpusGospelCanticle(name) || getLatinGospelCanticleText(name);
  if (which !== 'vulgate') return nova;
  const reference = GOSPEL_CANTICLES[name.trim().toLowerCase()];
  return inPlaceOf(nova, reference ? traditionalCanticle(psalter(), reference) : null);
}
