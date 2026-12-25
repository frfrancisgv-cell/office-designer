/** The directions printed among a hymn score's words, that say whom a stanza is for, in English. */
export const SCORE_LABELS: Record<string, string> = { 'Pro uno defuncto:': 'For a man:', 'Pro una defuncta:': 'For a woman:', 'Pro pluribus:': 'For several:',
  'Pro papa:': 'For a pope:', 'Pro epíscopo:': 'For a bishop:', 'Pro episcopo:': 'For a bishop:', 'Pro presbytero:': 'For a priest:', 'usque ad': 'as far as' };

/** A score with those directions in English, as the rest of the book's: its words stay in Latin. */
export const scoreLabelsInEnglish = (gabc: string): string => gabc
  .replace(/<i>([^<]*)<\/i>/g, (m, r: string) => (SCORE_LABELS[r.trim()] ? `<i>${SCORE_LABELS[r.trim()]}</i>` : m))
  .replace(/\[alt:([^\]]*)\]/g, (m, r: string) => (SCORE_LABELS[r.trim()] ? `[alt:${SCORE_LABELS[r.trim()]}]` : m));
