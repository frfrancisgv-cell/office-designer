import { resolveCanticleKey } from '../liturgy/canticle-refs';
import { textIsSung } from './sung-text';
import type { AreaLanguageMode, BookSection, EnglishSourceTag, PsalterBlock, PsalterBookSettings } from './types';

function comparable(text: string): string {
  return text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .normalize('NFD').replace(/\p{M}/gu, '').replace(/æ/gi, 'ae').replace(/œ/gi, 'oe')
    .replace(/\s+/g, ' ').trim().toLowerCase();
}

/** One policy for every preview/PDF block, including pointed psalms. */
export function textDisplayLanguage(
  text: { textLa: string; textEn: string; enSource?: EnglishSourceTag },
  requested: AreaLanguageMode,
): AreaLanguageMode {
  if (requested === 'la') return 'la';
  if (!text.textLa.trim()) return 'en';
  // A reading's source («(Ps 60, 2-3: CCL 39, 766)») is the same in both languages
  // and stands under the title in each column, not once across the page.
  if (/^\([^()]*\d[^()]*\)$/.test(comparable(text.textLa)) && comparable(text.textEn) === comparable(text.textLa)) return requested;
  if (!text.textEn.trim() || text.enSource === 'latin-fallback'
    || comparable(text.textEn) === comparable(text.textLa)) return 'la';
  return requested;
}

/** The saints' solemnities of the General Calendar: their sections are titled by feast and Hour, without the rank. */
const SAINTS_SOLEMNITIES = /^(?:Saint Joseph, Spouse of the Blessed Virgin Mary|The Annunciation of the Lord|The Nativity of Saint John the Baptist|Saints Peter and Paul, Apostles|The Assumption of the Blessed Virgin Mary|All Saints) — /;

/**
 * Days whose titles name no rank, though the General Calendar sets the Paschal Triduum above every solemnity and keeps
 * the days of the Easter Octave as solemnities of the Lord: Good Friday's psalms stood in Latin alone, as a weekday's.
 */
const KEPT_AS_SOLEMNITIES = /\bThe (?:Sacred Paschal Triduum|Octave of Easter) — /;

export function isSolemnity(section: Pick<BookSection, 'titleLa' | 'titleEn'>): boolean {
  return /(?:^|\b)Sollemnitas\b/i.test(section.titleLa) || /(?:^|\b)Solemnity\b/i.test(section.titleEn) || SAINTS_SOLEMNITIES.test(section.titleEn);
}

function isSunday(section: BookSection): boolean {
  // «Saturday after the Second Sunday after Pentecost» (the Immaculate Heart) is a Saturday.
  const title = `${section.titleLa} ${section.titleEn}`.replace(/\bafter the \w+ Sunday\b/gi, '');
  return section.dayOfWeek === 0 || /\bDominica\b|\bSunday\b/i.test(title);
}

/** Why a whole office is in both languages, where the selective settings make it so. */
export function wholeOfficeInBoth(section: BookSection, settings: PsalterBookSettings): 'sundays' | 'solemnities' | null {
  const places = settings.selectiveBilingual;
  if (!places?.enabled) return null;
  if (places.sundays && isSunday(section)) return 'sundays';
  return places.solemnities && (isSolemnity(section) || KEPT_AS_SOLEMNITIES.test(section.titleEn)) ? 'solemnities' : null;
}

function isSeasonalProper(section: BookSection): boolean {
  return section.partId === 'proprium-de-tempore'
    && /^tempore-(adventus|nativitatis|quadragesimae|paschali)$/.test(section.chapterId);
}

/** One of the Commons' antiphons for the Benedictus and the Magnificat, or Our Lady's on Saturday: printed in a list, as prose. */
export const isListedAntiphon = (block: Pick<PsalterBlock, 'area' | 'type'>): boolean => block.area === 'antiphons' && block.type === 'prose';

/** The effective language policy for a block, including selectively bilingual editions. */
export function blockLanguageMode(
  block: Pick<PsalterBlock, 'area' | 'type' | 'hourKey' | 'canticleRef'>,
  section: BookSection,
  settings: PsalterBookSettings,
): AreaLanguageMode {
  let base = settings.areaLanguages[block.area] || 'en';
  // The invitatory's antiphon in both languages stands as the other antiphons do, one over the other or side by side:
  // it alone was in columns in a book whose antiphons are stacked (27 December 2026).
  const antiphons = settings.areaLanguages.antiphons;
  if (block.type === 'invitatory-antiphon' && base.startsWith('bilingual') && antiphons?.startsWith('bilingual')) base = antiphons;
  const selective = settings.selectiveBilingual;
  if (!selective?.enabled) return base;
  if (!selective.headingsAndRubrics && (block.area === 'headings' || block.area === 'psalm-headings' || block.area === 'rubrics')) return base;
  if (!selective.intercessions && block.area === 'preces') return base;
  if (block.area === 'front-matter') return selective.frontMatter ? selective.mode : base;
  const wholeOffice = wholeOfficeInBoth(section, settings);
  const antiphon = selective.antiphons && (block.type.endsWith('antiphon') || isListedAntiphon(block));
  // Psalm 95 is the Ordinary's too, though its area is the invitatory's: it stood in one language
  // with its Gloria Patri in both (the owner, 21 December 2026). Not in the Appendix, which sings it once in each tone.
  const ordinary = selective.ordinary && (block.area === 'ordinarium' || (block.area === 'invitatory' && block.type === 'psalm' && section.partId !== 'appendix-tonorum'));
  const gospel = selective.ordinary && block.area === 'gospel-canticles';
  const compline = selective.compline && block.hourKey === 'compline';
  const ntVespers = selective.ntCanticlesAtVespers && block.type === 'canticle'
    && (resolveCanticleKey(block.canticleRef || '') || '').startsWith('NT ')
    && /^vespers/.test(block.hourKey);
  const hymn = block.type === 'hymn' && (selective.hymns === 'all'
    || (selective.hymns === 'sundays-and-seasons' && (isSunday(section) || isSeasonalProper(section))));
  if (wholeOffice || compline || ordinary || antiphon || gospel || ntVespers || hymn) return selective.mode;
  return base;
}

/**
 * Whether the canticle an antiphon's score sings whole (Apc 19) prints its English after it. The score then has no
 * translation of its own: the English stood twice, one under the other (Sunday's Second Vespers, 25 December 2026).
 */
export function canticleGivesEnglish(
  block: Pick<PsalterBlock, 'singsCanticle'>,
  section: BookSection,
  settings: PsalterBookSettings,
): boolean {
  return Boolean(block.singsCanticle) && blockLanguageMode(block.singsCanticle!, section, settings) !== 'la';
}

/**
 * Whether a score has its translation in a narrow column beside it, not beneath: wherever the English
 * is printed of a hymn, a final antiphon of Our Lady, the Te Deum, the Our Father, a responsory (the
 * owner, 27 December 2026) and the invitatory psalm (21 December 2026). An antiphon's one line stays
 * under its notes, which the whole width keeps on fewer staves. The share of the width the score takes, or 0.
 */
export function translationBeside(
  block: Pick<PsalterBlock, 'type' | 'textLa' | 'textEn' | 'gabcScore' | 'englishScore'>,
  mode: AreaLanguageMode,
  settings: Pick<PsalterBookSettings, 'reprintSungText'>,
): number {
  if (!block.gabcScore || settings.reprintSungText || !block.textEn || block.textEn === block.textLa) return 0;
  if (mode !== 'bilingual-side-by-side' && mode !== 'en') return 0;
  if (block.type === 'psalm') return 0.66;
  // Sung in English, a hymn needs no translation where the book prints no Latin.
  if (block.type === 'hymn') return mode === 'en' && block.englishScore ? 0 : 0.7;
  // Latin the notes do not carry is still printed under them, in both languages.
  return (block.type === 'te-deum' || block.type === 'pater-noster' || block.type === 'responsory')
    && (mode === 'en' || textIsSung(block.textLa, block.gabcScore)) ? 0.7 : 0;
}

/** Where the sections of a score begin, after its first: a responsory's ℣, a hymn's stanza numbers. */
const SECTION_SIGNS = { responsory: /<sp>V\/<\/sp>|\bV\/|℣/g, hymn: /<c>\d+\.<\/c>/g } as const;

/**
 * Chants whose notes number no parts, each of its parts by the Latin words that begin it and the line of English that says
 * them: the final antiphons of Our Lady and the Te Deum («Turn then, most gracious advocate» stood two staves over «Eia
 * ergo», 28 December 2026). The Latin is in plain letters, as `plainScore` reads the notes.
 */
const PARTS_BY_WORDS: [first: string, parts: [la: string, en: string][]][] = [
  ['alma redemptoris', [['succurre', 'assist your'], ['tu quae', 'To the wonderment'], ['virgo prius', 'yet remained'], ['gabri', 'You who received']]],
  ['ave regina', [['salve radix', 'hail, O Root'], ['gaude', 'Rejoice'], ['vale', 'hail, O Lady']]],
  ['salve regina', [['ad te clama', 'To you do we cry'], ['ad te suspira', 'to you do we send'], ['eia', 'Turn then'], ['et iesum', 'and after this'], ['o cle', 'O clement']]],
  ['sub tuum', [['nostras', 'despise not'], ['sed a', 'but deliver'], ['virgo', 'O glorious']]],
  // In place of Holy Saturday's responsory: the English stood whole on the page before «Propter quod» (Volume II, 28 December 2026).
  ['christus factus', [['propter', 'Therefore God']]],
  ['regina caeli', [['quia', 'for he whom'], ['resurrexit', 'has risen'], ['ora', 'pray for us']]],
  ['te deum', [['tibi omnes', 'To you all'], ['te gloriosus', 'The glorious'], ['te per orbem', 'Throughout'], ['tu rex', 'You, Christ'],
    ['tu ad liberandum', 'When you became'], ['tu devicto', 'You overcame'], ['tu ad dexteram', 'You are seated'], ['te ergo', 'Come then'],
    ['salvum fac', '℣. Save'], ['per singulos', '℣. Day by day'], ['dignare', '℣. Keep us'], ['fiat', '℣. Lord, show'], ['in te domine', '℣. In you']]],
];

/** What may have its parts named so. */
const SUNG_WHOLE = new Set<PsalterBlock['type']>(['hymn', 'te-deum', 'responsory']);

/** Stands before the word that begins a part named by its words: unseen, and read by the printed book and the web page alike. */
export const PART_MARK = '\u2060';

/** The letters sung, plain and run together, and where in the score each stands. */
function plainScore(score: string): { letters: string; at: number[] } {
  const from = score.indexOf('%%') + 1 && score.indexOf('%%') + 2;
  let letters = '';
  const at: number[] = [];
  for (const m of score.slice(from).matchAll(/\([^)]*\)|<(\w+)>[^<]*<\/\1>|<[^>]*>|(\p{L})\p{M}*/gu)) {
    if (!m[2]) continue;
    const plain = m[2].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace('æ', 'ae').replace('œ', 'oe').replace('j', 'i');
    for (const letter of plain) { letters += letter; at.push(from + m.index!); }
  }
  return { letters, at };
}

/** Where each part named by its words begins in the score, with its English line; null where one is not found. */
function partsByWords(score: string): { at: number; en: string }[] | null {
  const { letters, at } = plainScore(score);
  const parts = PARTS_BY_WORDS.find(([first]) => letters.startsWith(first.replace(/ /g, '')))?.[1];
  if (!parts) return null;
  let from = 1;
  const found = parts.map(([la, en]) => {
    let i = letters.indexOf(la.replace(/ /g, ''), from);
    while (i >= 0 && !/\s/.test(score[at[i] - 1] ?? ' ')) i = letters.indexOf(la.replace(/ /g, ''), i + 1);
    if (i >= 0) from = i + 1;
    return { at: i < 0 ? -1 : at[i], en };
  });
  return found.every((part) => part.at >= 0) ? found : null;
}

/** The score with a mark at each part named by its words, where the text beside it has them all. */
export function markedScore(block: Pick<PsalterBlock, 'type' | 'gabcScore'>, text: string): string {
  const score = block.gabcScore!;
  const parts = SUNG_WHOLE.has(block.type) && sectionsBeside(block, text) ? partsByWords(score) : null;
  return (parts ?? []).reduceRight((marked, { at }) => marked.slice(0, at) + PART_MARK + marked.slice(at), score);
}

/**
 * The text beside a chant in the sections the notes have, each to begin level with the staff that begins it (the owner,
 * 27 December 2026): a hymn's stanzas; a responsory's response, its verse and the Glory be, which the Latin sings as a
 * verse of its own. Null where the score marks none, or not those the text has. The long responsories' scores write «V/.»
 * bare, and some sing a «Glória Patri» the book does not print, which has nothing beside it (28 December 2026).
 */
export function sectionsBeside(block: Pick<PsalterBlock, 'type' | 'gabcScore'>, text: string): string[] | null {
  if (block.gabcScore && SUNG_WHOLE.has(block.type)) {
    const words = partsByWords(block.gabcScore);
    if (words) {
      const lines = text.trim().split('\n'), begins = words.map(({ en }) => lines.findIndex((line) => line.trim().startsWith(en)));
      return begins.every((line, i) => line > (begins[i - 1] ?? 0))
        ? [0, ...begins].map((line, i) => lines.slice(line, begins[i]).join('\n').trim()) : null;
    }
  }
  if (!block.gabcScore || (block.type !== 'responsory' && block.type !== 'hymn')) return null;
  const score = block.gabcScore, signs = [...score.matchAll(SECTION_SIGNS[block.type])];
  if (!signs.length) return null;
  const parts = (block.type === 'hymn' ? text.trim().split(/\n\s*\n/) : text.trim().split(/\n+|(?<=[.!?] )(?=Glory be to the Father|Glória Patri)/))
    .map((part) => part.trim().replace(/^(?=Glory be to the Father|Glória Patri)/, block.type === 'responsory' ? '℣. ' : '')).filter(Boolean)
    // The response said again at the end («℟. Aspíciens … usque ad») has no sign in the notes: it stays with the last verse.
    .reduce<string[]>((all, part) => all.length && block.type === 'responsory' && /^℟/.test(part) ? [...all.slice(0, -1), `${all[all.length - 1]}\n${part}`] : [...all, part], []);
  if (parts.length === signs.length + 1) return parts;
  const next = parts.length > 1 && block.type === 'responsory' ? signs[parts.length - 1] : undefined;
  const sung = next && score.slice(next.index! + next[0].length).replace(/\([^)]*\)|<[^>]*>|[{}\s.*†]/g, '');
  return sung && /^Gl[oó]riaPatri/i.test(sung) ? parts : null;
}
