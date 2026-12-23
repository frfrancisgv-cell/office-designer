/**
 * The metrical English of the hymns (data/hymns-metrical.en.json): under the
 * first ten hex digits of the SHA-1 of a hymn's score, its stanzas, each a list
 * of the melody's phrases. Written for this book from the Latin, December
 * 2026; every phrase has the syllables of its notes.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface MetricalHymns { hymns: string[][][]; scores: Record<string, number> }
let table: MetricalHymns | undefined;

export function hymnScoreKey(gabc: string): string {
  return crypto.createHash('sha1').update(gabc).digest('hex').slice(0, 10);
}

export function metricalHymn(gabc: string): string[][] | undefined {
  table ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/hymns-metrical.en.json'), 'utf8')) as MetricalHymns;
  return table.hymns[table.scores[hymnScoreKey(gabc)]];
}
