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

/** The year, or years, of the Sunday cycle that an antiphon is for («Year A», «Years A and B»); it stands over the antiphon. */
export function antiphonYear(block: Pick<PsalterBlock, 'type' | 'ocoYear' | 'ocoYears'>): { la: string; en: string } | undefined {
  if (!block.ocoYear || !block.type.endsWith('antiphon')) return undefined;
  const years = (block.ocoYears ?? [block.ocoYear]).map((y) => y.toUpperCase());
  return { la: `Anno ${years.join(' et ')}`, en: `Year${years.length > 1 ? 's' : ''} ${years.join(' and ')}` };
}
