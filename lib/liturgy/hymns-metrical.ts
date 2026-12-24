/**
 * The metrical English of the hymns (data/hymns-metrical.en.json): under the
 * first ten hex digits of the SHA-1 of a hymn's score, its stanzas, each a list
 * of the melody's phrases. Written for this book from the Latin, December
 * 2026; every phrase has the syllables of its notes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** `words`: the same hymns by the letters and notes of their scores; `texts`: rhymed stanzas printed without a melody, by their Latin;
 * `verses`: the verse lines of a phrase that carries two or four of them, where the melody has no bar between. */
interface MetricalHymns { hymns: string[][][]; scores: Record<string, number>; words: Record<string, number>; texts: Record<string, string>; verses: Record<string, string[]> }
let table: MetricalHymns | undefined;
let texts: Map<string, string> | undefined;

const letters = (text: string) => text.normalize('NFD').toLowerCase().replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/j/g, 'i').replace(/[^a-z]/g, '');
const digest = (text: string) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 10);

export function hymnScoreKey(gabc: string): string {
  return digest(gabc);
}

/**
 * A score's key by its letters and notes only: an accent, a bar or a stop mended in a score had changed
 * `hymnScoreKey`, and seven hymns lost their English («O memoriále», Saint Stephen's).
 */
export function hymnWordsKey(gabc: string): string {
  const body = gabc.slice(gabc.indexOf('%%') + 2).replace(/<[^>]*>/g, '');
  const notes = [...body.matchAll(/\(([^()]*)\)/g)].map((m) => m[1].toLowerCase().replace(/[^a-m]/g, '')).join('');
  return digest(`${letters(body.replace(/\([^()]*\)/g, ''))}|${notes}`);
}

function hymns(): MetricalHymns {
  table ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/hymns-metrical.en.json'), 'utf8')) as MetricalHymns;
  return table;
}

export function metricalHymn(gabc: string): string[][] | undefined {
  const { hymns: all, scores, words } = hymns();
  return all[scores[hymnScoreKey(gabc)] ?? words[hymnWordsKey(gabc)]];
}

/** A stanza as it is read, a verse to a line: its phrases follow the melody's bars, which may run verses together. */
export function verseLines(stanza: string[]): string[] {
  return stanza.flatMap((phrase) => hymns().verses[phrase] ?? [phrase]);
}

/** The rhymed English of a stanza or hymn printed without a melody («Pro uno defuncto»: the last stanza by itself). */
export function rhymedText(la: string): string | undefined {
  texts ??= new Map(Object.entries(hymns().texts).map(([k, v]) => [letters(k), v]));
  return texts.get(letters(la));
}
