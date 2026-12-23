/** The chant preferences, applied to an office as it is loaded. */
import type { Block, ChantPreference } from './types';
import { antiphonText } from './liturgy/gabc-text';
import { firstStanzaScore, setHymnEnglish } from './hymn-options';
import { lypsForJgabcTone, resolveToneFromMode } from './psalm-tones/mode-map';
import { sectionForHeading } from './user-preferences';

const DOXOLOGY = /(?:^|\n)\s*(?:<[^>]+>\s*)*(?:Gl[oó]ria Patri|Gl[oó]ry (?:be )?to the F[aá]ther|Gl[oó]ry b[eé] to the F[aá]ther)[^]*$/i;

/** A psalm without the Glory Be that ends it. */
export function withoutGloria(text: string): string {
  const kept = text.replace(DOXOLOGY, '').trimEnd();
  return kept || text;
}

/** The tone a psalm is sung to where not simply its antiphon's. */
function tonePreferred(block: Block, chant: ChantPreference): Partial<Block> {
  if (chant.toneSource === 'fixed') {
    const lyps = lypsForJgabcTone(chant.fixedTone, chant.fixedVariant);
    return {
      psalmTone: chant.fixedTone, psalmVariant: chant.fixedVariant, toneSource: 'default',
      lypsautierantMode: lyps?.mode, lypsautierantVariation: lyps?.variation,
    };
  }
  const mode = chant.oneEndingPerMode ? block.psalmTone?.match(/^[1-8]/)?.[0] : undefined;
  const ending = mode ? resolveToneFromMode(chant.endingPerMode[mode]) : undefined;
  if (!ending?.ok) return {};
  return {
    psalmTone: ending.tone.jgabcTone, psalmVariant: ending.tone.jgabcVariant,
    lypsautierantMode: ending.tone.lypsMode, lypsautierantVariation: ending.tone.lypsVariation,
  };
}

/** A sung block as words alone. */
function spoken(block: Block, antiphon: boolean): Block {
  const words = antiphonText(block.gabcScore ?? '');
  // A chant found for the office may name itself by its opening words only.
  const opening = block.content.replace(/[\s*.…]+$/, '');
  const content = opening && opening.length < words.length && words.startsWith(opening) ? words : block.content || words;
  // Chants of the ordinary and the responsories are filed as antiphons to be engraved; said, they are none.
  // And the invitatory's psalm is Latin in an English office too: it is not pointed, but stays as it is sung.
  return { ...block, ...(block.type === 'hymn' || antiphon ? {} : { type: 'text' as const }), content, gabcScore: undefined, gabcCandidates: undefined };
}

export function applyChantOptions(blocks: Block[], chant: ChantPreference, lang: string): Block[] {
  let section: ReturnType<typeof sectionForHeading> = null;
  return blocks.map(original => {
    let block = original;
    if (block.type === 'heading') { section = sectionForHeading(block.content); return block; }
    if (block.type === 'psalm' && !block.gabcScore) {
      block = { ...block, ...tonePreferred(block, chant) };
      if (!chant.gloriaPatri) {
        block = {
          ...block, content: withoutGloria(block.content),
          ...(block.originalContent ? { originalContent: withoutGloria(block.originalContent) } : {}),
          ...(block.second ? { second: { ...block.second, content: withoutGloria(block.second.content) } } : {}),
        };
      }
      return block;
    }
    if (block.type === 'hymn' && chant.hymnStanzas === 'first-verse') {
      block = {
        ...block,
        ...(block.gabcScore ? { gabcScore: firstStanzaScore(block.gabcScore) } : {}),
        gabcCandidates: block.gabcCandidates?.map(c => ({ ...c, gabc: firstStanzaScore(c.gabc) })),
      };
    }
    if (block.type === 'hymn' && lang === 'en' && chant.hymnEnglish !== 'read' && block.hymnEnglish) {
      block = { ...block, ...setHymnEnglish(block, chant.hymnEnglish) };
    }
    const sung = Boolean(block.gabcScore || block.gabcCandidates?.length);
    const antiphon = (block.type === 'antiphon' || block.type === 'invitatory-antiphon')
      && (section === 'invitatory' || section === 'psalmody' || section === 'gospel-canticle');
    const keeps = chant.scores === 'all' || (chant.scores === 'antiphons-only' && antiphon);
    if (sung && !keeps) return spoken(block, antiphon);
    return block;
  });
}
