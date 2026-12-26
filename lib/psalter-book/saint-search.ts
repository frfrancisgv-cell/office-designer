import { UnitedStates_En, UnitedStates_La } from '@romcal/calendar.united-states';
import type { RawLiturgiaPage } from './catalog';

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const MONTHS = ['ianuarii', 'februarii', 'martii', 'aprilis', 'maii', 'iunii', 'iulii', 'augusti', 'septembris', 'octobris', 'novembris', 'decembris'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const en = UnitedStates_En as unknown as { i18n: { names: Record<string, string> }; inputs: Record<string, Array<{ dateDef?: { month?: number; date?: number } }>> };
const la = UnitedStates_La as unknown as { i18n: { names: Record<string, string> } };

/** romcal's English names, where they are wrong or not the Roman Missal's. */
export const ENGLISH_NAME_FIXES: Record<string, string> = {
  'Saint Teresa Benedicta of the Cross Stein, Virgin and Martyr': 'Saint Teresa Benedicta of the Cross (Edith Stein), Virgin and Martyr',
  'Saint Alphonsus Mary Liguori, Bishop and Doctor of the Church': 'Saint Alphonsus Liguori, Bishop and Doctor of the Church',
  'Saint Joseph of Calasanz, Priest': 'Saint Joseph Calasanz, Priest',
  'The Commemoration of All the Faithful Departed (All Soul\u2019s Day)': 'The Commemoration of All the Faithful Departed (All Souls\u2019 Day)',
};

export function saintGroupKey(page: RawLiturgiaPage): string {
  const first = page.crumb[1] || '';
  return `${page.tome}|${first}${/^eodem/i.test(first) && !/\d/.test(first) ? ` ${page.crumb[2] || ''}` : ''}`;
}

/** Name each source celebration, including its continuation pages and offices. */
export function buildSaintSearchIndex(pages: RawLiturgiaPage[]) {
  const groups = new Map<string, { date: string; headings: string[] }>();
  for (const page of pages) {
    if (page.crumb[0] !== 'Propr. de Sanctis') continue;
    const key = saintGroupKey(page);
    const group = groups.get(key) ?? { date: page.crumb.slice(1, 3).join(' '), headings: [] };
    for (const line of page.lines) {
      if (line.size >= 30 && line.text === line.text.toUpperCase() && /[A-ZÆŒ]/.test(line.text)) group.headings.push(line.text);
    }
    groups.set(key, group);
  }
  const index = new Map<string, { name: string; aliases: string[] }>();
  const namedOnDay = new Map<string, Set<string>>();
  for (const [groupKey, group] of groups) {
    const date = normalize(group.date).match(/\b(\d{1,2})\s+([a-z]+)/);
    if (!date) continue;
    const day = Number(date[1]);
    // The source misspells some months («novembri»).
    const month = MONTHS.findIndex(name => name === date[2] || (date[2].length >= 5 && name.startsWith(date[2]))) + 1;
    if (!month) continue;
    const headings = ` ${normalize(group.headings.join(' '))} `;
    const dated = Object.keys(en.inputs).filter(key => en.inputs[key].some(input => input.dateDef?.month === month && input.dateDef.date === day));
    const matches = Object.keys(la.i18n.names).flatMap(key => {
      const english = ENGLISH_NAME_FIXES[en.i18n.names[key]] ?? en.i18n.names[key];
      const prefix = normalize(la.i18n.names[key].split(',')[0].replace(/^(?:s|ss|b|bb)\.\s*/i, ''));
      const words = prefix.split(' ').filter(word => !['a', 'de', 'et', 'in', 's', 'ss', 'b', 'beatae', 'sancti'].includes(word));
      const found = words.filter(word => headings.includes(` ${word} `)).length;
      // Names are matched with their spaces squeezed out too: the calendar
      // writes «Kim Tae-gŏn», the source «KIM TAEGON»; «Dũng Lạc», «DUNG-LAC».
      const exact = headings.includes(` ${prefix} `) || headings.replace(/ /g, '').includes(prefix.replace(/ /g, ''));
      const compatible = words.length >= 2 && found >= 2 && found / words.length >= 0.66
        && headings.includes(` ${words[0]} `);
      // A celebration of this very day is preferred to a namesake of another,
      // and a near match of another day is no match when the day has its own;
      // of exact matches, the heading met first is the section's own.
      const onTheDay = dated.includes(key);
      if (!english || prefix.length < 4 || !(exact || (compatible && (onTheDay || !dated.length)))) return [];
      const position = exact ? headings.indexOf(` ${prefix} `) : headings.length;
      return [{ english, prefix, score: (onTheDay ? 100000 : 0) + (exact ? 50000 - position : found * 5) }];
    }).sort((a, b) => b.score - a.score);
    // Two offices of one day share a page: the second does not take the
    // first's name again.
    const dayKey = `${month}/${day}`;
    const used = namedOnDay.get(dayKey) ?? new Set<string>();
    namedOnDay.set(dayKey, used);
    const fresh = matches.find(match => !used.has(match.english)) ?? matches[0];
    // No name matched: of the day's celebrations, those whose Latin name shares a
    // word's stem with the heading («S. IOSEPH DE CALASANZ», the calendar's «Iosephi
    // de Calasanz»; «ROBERTI BELLARMINO», «Bellarmini»), else all of them. Saint
    // Robert Bellarmine's office was headed «Saint Hildegard of Bingen / Saint Robert…».
    const stems = (text: string) => normalize(text).split(' ').filter(word => word.length >= 5).map(word => word.slice(0, 5));
    const headingStems = new Set(stems(headings));
    const likely = dated.filter(key => stems((la.i18n.names[key] ?? '').split(',')[0]).some(stem => headingStems.has(stem)));
    const names = fresh ? [fresh.english] : (likely.length ? likely : dated).map(key => ENGLISH_NAME_FIXES[en.i18n.names[key]] ?? en.i18n.names[key]).filter(Boolean);
    if (fresh) used.add(fresh.english);
    if (!names.length) continue;
    const dateEn = `${day} ${EN_MONTHS[month - 1]}`;
    index.set(groupKey, {
      name: `${names.join(' / ')} — ${dateEn}`,
      aliases: [...names, ...group.headings, dateEn, `${month}/${day}`, `${EN_MONTHS[month - 1].slice(0, 3)} ${day}`],
    });
  }
  return index;
}
