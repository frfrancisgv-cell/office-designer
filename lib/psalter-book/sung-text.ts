import { gabcText } from '../liturgy/gabc-text';

/**
 * Response signs and the responsory's own cue marks. They are rubrics, not
 * lyrics, and a book writes them several ways: `℣.`/`℟.`, `V/`/`R/` as
 * transcribed from GABC, and `℟. br.` for a short responsory.
 */
const SIGNS = /℟\.?\s*br\.|[℣℟]\.?|\b[VR]\/\.?/g;

/** The words of a text, independent of notation, accents and punctuation. */
function wordList(text: string): string[] {
  return text
    .replace(/<sp>[\s\S]*?<\/sp>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(SIGNS, ' ')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/æ/gi, 'ae').replace(/œ/gi, 'oe')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
}

/**
 * Whether a printed text says nothing the score beneath which it would be
 * printed does not already sing.
 *
 * The prose may abbreviate what the score writes out, and refer back to it:
 * a responsory cues its repeats as "In manus." or "Glória Patri." So the prose
 * is taken phrase by phrase — at each full stop, star or line — and every
 * phrase must be sung somewhere in the score as an unbroken run of words.
 */
export function textIsSung(text: string, gabc: string): boolean {
  // The score is read as one run of letters, since GABC may break a word
  // across syllables with a hyphen ("re-(h)rum").
  const lyrics = wordList(gabcText(gabc)).join('');
  const phrases = text
    .replace(/<sp>[\s\S]*?<\/sp>/gi, ' ')
    .replace(SIGNS, '\n')
    .split(/[.*\n]+/)
    .map(phrase => wordList(phrase).join(''))
    .filter(Boolean);
  return Boolean(lyrics && phrases.length && phrases.every(phrase => lyrics.includes(phrase)));
}
