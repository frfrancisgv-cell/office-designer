import { gabcText } from './gabc-text';

function word(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').replace(/'/g, '').toLowerCase().replace(/j/g, 'i');
}

/** Keep every word not covered by the opening score, including the doxology. */
export function hymnTextAfterScore(text: string, gabc: string): string {
  const words = [...text.matchAll(/\p{L}[\p{L}\p{M}']*/gu)];
  const sung = [...gabcText(gabc).matchAll(/\p{L}[\p{L}\p{M}']*/gu)];
  if (!words.length || !sung.length || sung.length > words.length) return text;
  if (!sung.every((match, i) => word(match[0]) === word(words[i][0]))) return text;
  const last = words[sung.length - 1];
  return text.slice(last.index! + last[0].length).replace(/^[\s.,;:!*†—–-]+/, '').trim();
}

/** Detect an opening-stanza transcription, without requiring a closing Amen. */
export function isOpeningStanzaOnly(gabc: string): boolean {
  const text = gabcText(gabc);
  const bars = (gabc.match(/\(::\)/g) || []).length;
  return bars === 1 && !/\bAmen[.!]?\s*$/i.test(text);
}
