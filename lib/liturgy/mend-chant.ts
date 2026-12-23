import { hymnByCodes } from '@/app/api/ibreviary/gabc-lookup';
import { getHyms } from '@/app/api/ibreviary/gabc-loaders';
import { antiphonText, gabcText } from './gabc-text';
import { fixAntiphonScore } from './antiphon-fixes';
import { fixHymnBars, fixHymnScore, fixHymnText } from './hymn-fixes';
import { numberScoreStanzas, partNumberedStanzas, partStanzas, partVerses, scoreStanzas, withoutRepeatedStanza } from './hymn-text';
import { underlayHymn } from './hymn-underlay';
import { metricalHymn } from './hymns-metrical';
import { accentSungWords, gabcWordsWithI, latinWithI, unmarkSungTwoSyllables } from '@/lib/psalter-book/latin-accent-fixes';
import type { Block, GabcCandidate, HymnEnglish } from '@/lib/types';

/**
 * The chant as the psalter book prints it: the sources' misprints mended, the
 * Latin written with i, every hymn's stanzas numbered and parted, and its
 * rhymed English found. englishPsalter does this while it lays a section out
 * (lib/psalter-book/enrich.ts); an office here is put together block by block,
 * so the same corrections, from the same shared modules, run on its blocks.
 *
 * Server only: the hymns' English and the accents are read from files.
 */

/** Corrections made in any score. */
function mendScore(gabc: string, words = ''): string {
  return unmarkSungTwoSyllables(accentSungWords(gabcWordsWithI(gabc), words))
    // «Ego sum panis vite», «respóndet:« Haud».
    .replace(/(pa\([^()]*\)nis\([^()]*\)\s*vi\([^()]*\)t)e(?=[;,.]?\()/g, '$1æ')
    .replace(/:«((?:\([^()]*\))?)\s*(?=\p{L})/gu, ':$1 «')
    .replace(/<i>TP:<\/i>/g, '<i>T.P.</i>');
}

function mendAntiphon(gabc: string): string {
  const mended = mendScore(gabc);
  return fixAntiphonScore(mended, antiphonText(mended).replace(/\s*[*†]\s*/g, ' '));
}

const opening = (text: string) => text.toLowerCase().replace(/[æǽ]/g, 'ae').replace(/œ/g, 'oe').replace(/j/g, 'i')
  .normalize('NFD').replace(/[^a-z]/g, '').slice(0, 40);

let byWords: Map<string, string[][]> | undefined;

/**
 * The rhymed English of a hymn the psalter book has only under another melody
 * («Te lucis» has one for each season): the same words, found by their opening.
 */
function metricalByWords(latin: string): string[][] | undefined {
  if (!byWords) {
    byWords = new Map();
    const hours = ['lauds', 'vespers', 'compline', 'terce', 'sext', 'none', 'readings'];
    for (const code of new Set(getHyms().map(h => h.seasonCode))) for (const hour of hours) for (const c of hymnByCodes([code], hour)) {
      const stanzas = metricalHymn(gabcWordsWithI(c.gabc));
      const key = opening(c.text || gabcText(c.gabc));
      if (stanzas && !byWords.has(key)) byWords.set(key, stanzas);
    }
  }
  return byWords.get(opening(latin));
}

/** A hymn's text, stanza by stanza and verse by verse. */
function mendHymnText(text: string, gabc: string): string {
  const parted = partNumberedStanzas(fixHymnText(latinWithI(text)));
  const stanzas = Math.max(parted.trim().split(/\n\s*\n/).length, scoreStanzas(gabc));
  return partVerses(partStanzas(parted, stanzas));
}

function mendHymn(gabc: string, text?: string): { gabc: string; text?: string; hymnEnglish?: HymnEnglish } {
  // The English is kept under the score as its source has it, so it is looked for first.
  const source = gabcWordsWithI(gabc);
  const stanzas = metricalHymn(source) ?? metricalByWords(text || gabcText(source));
  const words = text ? latinWithI(text) : '';
  const numbered = withoutRepeatedStanza(numberScoreStanzas(source, words));
  const score = fixHymnScore(mendScore(numbered, words), words);
  const under = stanzas && underlayHymn(fixHymnBars(numberScoreStanzas(source, words), words), stanzas, true);
  return {
    gabc: score,
    text: text ? mendHymnText(text, score) : text,
    ...(stanzas ? { hymnEnglish: { text: stanzas.map(s => s.join('\n')).join('\n\n'), ...(under ? { score: under } : {}) } } : {}),
  };
}

function mendCandidate(type: Block['type'], candidate: GabcCandidate): GabcCandidate {
  if (type !== 'hymn') return { ...candidate, gabc: type === 'psalm' ? mendScore(candidate.gabc) : mendAntiphon(candidate.gabc) };
  return { ...candidate, ...mendHymn(candidate.gabc, candidate.text) };
}

export function mendChant(blocks: Block[]): Block[] {
  return blocks.map(block => {
    if (!block.gabcScore && !block.gabcCandidates?.length) return block;
    if (!['antiphon', 'invitatory-antiphon', 'hymn', 'psalm'].includes(block.type)) return block;
    const mended = { ...block };
    if (block.gabcCandidates) mended.gabcCandidates = block.gabcCandidates.map(c => mendCandidate(block.type, c));
    if (!block.gabcScore) return mended;
    if (block.type === 'hymn') {
      const hymn = mendHymn(block.gabcScore, block.fullHymnText);
      return { ...mended, gabcScore: hymn.gabc, fullHymnText: hymn.text, hymnEnglish: hymn.hymnEnglish };
    }
    mended.gabcScore = block.type === 'psalm' ? mendScore(block.gabcScore) : mendAntiphon(block.gabcScore);
    return mended;
  });
}
