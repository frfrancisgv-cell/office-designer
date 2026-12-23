import type { PsalterBlock } from './types';

/** The text a cue's reference prints. */
export function toneRefText(ref: NonNullable<PsalterBlock['toneRef']>, lang: 'en' | 'la', pages?: Record<string, string>): string {
  const label = lang === 'la' ? ref.labelLa : ref.labelEn;
  if (!ref.key) return label;
  const page = pages?.[ref.key];
  if (page) return `${label}, p. ${page}`;
  return lang === 'la' ? `${label}: vide Appendicem tonorum` : `${label}: see the Appendix of Tones`;
}
