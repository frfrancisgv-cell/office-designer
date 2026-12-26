import type { PsalterBlock } from './types';

/** The Hour of each of Daytime Prayer's three antiphons, where they stand together. */
const LITTLE_HOUR_LABELS = {
  terce: { la: 'Ad Tertiam', en: 'At Terce' },
  sext: { la: 'Ad Sextam', en: 'At Sext' },
  none: { la: 'Ad Nonam', en: 'At None' },
};

/**
 * What an antiphon without a number belongs to: the Gospel canticle of its Hour («At the Magnificat»), or one of
 * Daytime Prayer's Hours. Its score shows only the mode; the PDF and the web page print this over it.
 */
export function antiphonPlace(block: Pick<PsalterBlock, 'type' | 'hourKey' | 'littleHour'>): { la: string; en: string } | undefined {
  if (block.type === 'gospel-canticle-antiphon') {
    if (block.hourKey === 'lauds') return { la: 'Ad Benedictus', en: 'At the Benedictus' };
    if (block.hourKey === 'compline') return { la: 'Ad Nunc dimittis', en: 'At the Nunc dimittis' };
    if (/^vespers/.test(block.hourKey ?? '')) return { la: 'Ad Magnificat', en: 'At the Magnificat' };
  }
  return block.littleHour ? LITTLE_HOUR_LABELS[block.littleHour] : undefined;
}
