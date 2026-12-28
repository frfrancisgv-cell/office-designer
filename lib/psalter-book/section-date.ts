import type { BookSection } from './types';

export const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTHS_LA = ['ianuarii', 'februarii', 'martii', 'aprilis', 'maii', 'iunii', 'iulii', 'augusti', 'septembris', 'octobris', 'novembris', 'decembris'];

/** A section's date, read from its English title («… — 14 July — …»). */
export function sectionDate(section: Pick<BookSection, 'titleEn'> & Partial<Pick<BookSection, 'filedOn'>>): { month: number; day: number } | undefined {
  if (section.filedOn) return section.filedOn;
  const m = /(?:^|— )(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December)\b/.exec(section.titleEn);
  return m ? { month: MONTHS_EN.indexOf(m[2]) + 1, day: Number(m[1]) } : undefined;
}

const HOUR_PLACE: Record<string, number> = { 'First Vespers': 1, 'Ad Invitatorium': 2, 'Office of Readings': 3, Lauds: 4, 'Daytime Prayer': 5, Vespers: 6, 'Second Vespers': 6 };

/**
 * Where a section stands in the year: its date, then its Hour, since one feast's
 * Hours can come from two volumes (Saint Casimir's title and Office of Readings
 * from the third, his Lauds from the second). Two feasts of one day keep their order.
 */
export function sectionPlace(section: Pick<BookSection, 'titleEn'> & Partial<Pick<BookSection, 'filedOn'>>): { month: number; day: number; feast: string; hour: number } | undefined {
  const date = sectionDate(section);
  if (!date) return undefined;
  const [feast, , hour] = section.titleEn.split(' — ');
  return { ...date, feast, hour: HOUR_PLACE[hour ?? ''] ?? 0 };
}

/**
 * The chapter a section is set in: the Proper of Saints of a one-volume book
 * runs by month, whatever volume of the Liturgia Horarum a feast comes from.
 * The psalter's title and note open its first week, as in the source: they do not take a page to themselves.
 */
export function bookChapterKey(section: Pick<BookSection, 'partId' | 'chapterId' | 'titleEn'>, byMonth: boolean): string {
  if (section.chapterId === 'psalterium-intro') return 'psalterium-w1';
  if (!byMonth || section.partId !== 'proprium-de-sanctis') return section.chapterId;
  const date = sectionDate(section);
  return date ? `sanctis-month-${date.month}` : section.chapterId;
}
