import type { PsalterBlock } from './types';

const LABEL = /^(?:Ad (?:I|II) Vesperas|Ad Laudes matutinas|Vel(?:, pro religioso)?|Pro (?:un[oa](?: martyre)?|pluribus|virgine(?: et martyre)?|religiosa|presbytero|papa vel episcopo)):\s/;

/**
 * An antiphon with its label run into it («Pro virgine: Veniénte Sponso…»), the label apart, for it is red as where it
 * has its own line. It is a direction: under English directions it is in English over the Latin too («Pro presbytero:»
 * stood under «At First Vespers:» in the Commons' antiphons, 25 December 2026).
 */
export function runInLabel(block: Pick<PsalterBlock, 'type' | 'textLa' | 'textEn'>, lang: 'la' | 'en', englishDirections: boolean): { label: string; text: string } | undefined {
  if (block.type !== 'prose' || !LABEL.test(block.textLa)) return undefined;
  const parted = (text: string) => text.match(/^([^:]{1,60}:)\s+([\s\S]*)$/);
  const own = parted(lang === 'en' ? block.textEn : block.textLa);
  if (!own) return undefined;
  return { label: (lang === 'la' && englishDirections && parted(block.textEn)?.[1]) || own[1], text: own[2] };
}
