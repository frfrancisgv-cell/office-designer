/**
 * Whole psalms in Br. Philip-Thomas's tones, and one ending for each mode: what
 * is asked of an antiphon's mode. Kept as englishPsalter has it (lib/psalter-book/enrich.ts;
 * `npm run sync:psalter -- --check`).
 */
import { englishPhoneticSyllabify } from '../english-phonetic';
import { normaliseMode } from '../mode-map';
import { chantMarkedLines, stripStressMarks } from '../psalm-index';
import { pointPhilipThomas } from './engine';
import type { PhilipThomasToneId } from './tones';

/** A line that is only a refrain («Alleluia!»), sung to no tone. */
export const REFRAIN_LINE = /^\s*(?:℟\.\s*)?Allel[úu]ia[!.]?\s*$/i;

/**
 * A Gregorian mode («1», «8G», «per.», «2*») as one of Br. Philip-Thomas's
 * tones. The Antiphonale's letter-modes, which have no eight-mode tone, take
 * the tone of the same final: E (mi) tone 4, ending on E; D (re) tone 2,
 * ending on D and reciting on F; C (do) tone 6, the do tone.
 */
export function philipThomasToneFromMode(mode: string | undefined): PhilipThomasToneId | undefined {
  const m = normaliseMode(mode ?? '');
  if (!m) return undefined;
  if (m === 'per.') return 'peregrinus';
  const digit = m.match(/^([1-8])/)?.[1];
  if (digit) return digit as PhilipThomasToneId;
  return ({ C: '6', D: '2', E: '4' } as Record<string, PhilipThomasToneId>)[m[0]];
}

const PHILIP_THOMAS_WORD = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;

function philipThomasLineHtml(line: string, tone: PhilipThomasToneId): string {
  if (!line.trim()) return line;
  const marker = line.match(/[＊*†]+\s*$/)?.[0] ?? '';
  const whole = line.replace(/[＊*†]+\s*$/, '');
  // The responses of Apc 19 are not sung to the tone: a line that is only
  // «Alleluia!» is printed plain, and one that closes a line («(℟. Alleluia!)»,
  // «℟. Alleluia (alleluia).») leaves the verse before it its own accents.
  if (REFRAIN_LINE.test(whole)) return whole.trimEnd();
  const response = whole.match(/\s+\(?℟\.\s*Allel.*$/)?.[0].trim() ?? '';
  const source = response ? `${whole.replace(/\s+\(?℟\.\s*Allel.*$/, '')}${marker ? ' ' : ''}` : whole;
  const cadence = marker.includes('†') ? 'flex' : marker.includes('*') ? 'mediation' : 'termination';
  const pointed = pointPhilipThomas(source, cadence, tone, { tones: '2025', convention: '2025' });
  let syllable = 0;
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const wrap = (text: string, mark: 'B' | 'I' | 'U' | '', slur?: boolean) => {
    const tag = slur ? 'u' : mark === 'B' ? 'b' : mark === 'I' ? 'i' : mark === 'U' ? 'u' : '';
    return tag ? `<${tag}>${escape(text)}</${tag}>` : escape(text);
  };
  const html = source.replace(PHILIP_THOMAS_WORD, (word) => {
    const syllables = englishPhoneticSyllabify(word);
    // The engine's syllabifier is the authority for count; keep the original
    // word spelling while assigning its marks to those syllable slices.
    const marked = syllables.map((part, i) => {
      const mark = pointed.syllables[syllable + i];
      return wrap(part, mark?.mark ?? '', mark?.slur);
    }).join('');
    syllable += syllables.length;
    return marked;
  });
  return `${html}${escape(marker)}${response ? ` ${escape(response)}` : ''}`;
}

/**
 * A psalm or canticle pointed to one of his tones. Which line is a mediation (*),
 * a termination or a flex (†) is marked strophe by strophe (`marked`, where the
 * psalm index has already done it); the engine reads the plain words, as his
 * books print them.
 */
export function pointEnglishPhilipThomas(text: string, tone: PhilipThomasToneId, marked?: string): string {
  const lines = marked ?? text.split(/\n\s*\n/).map((strophe) => chantMarkedLines(strophe)).join('\n\n');
  return stripStressMarks(lines).split('\n').map(line => philipThomasLineHtml(line, tone)).join('\n');
}

/** The ending a mode is sung to, where the book sings each mode to one only. */
export function endingForMode(rawMode: string, settings: { oneEndingPerMode: boolean; endingPerMode: Record<string, string> }): string {
  const normal = normaliseMode(rawMode);
  if (!settings.oneEndingPerMode || normal === 'per.') return normal;
  const mode = normal.match(/^[1-8]/)?.[0];
  return mode && settings.endingPerMode[mode] ? settings.endingPerMode[mode] : normal;
}
