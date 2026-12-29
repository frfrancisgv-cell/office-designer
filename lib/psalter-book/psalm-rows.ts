/**
 * A pointed psalm's two translations side by side: how the PDF (book-renderer)
 * and the web page (app/page.tsx) cut it into rows, shared so the two agree.
 */

export const DOXOLOGY_START = /^(?:\d+\s+)?(?:glory (?:be )?to the father|gloria patri)/i;

export function plainPsalmLine(html: string): string {
  return html
    .replace(/<span class="lyps-mk"[^>]*>[^<]*<\/span>/g, '')
    .replace(/<[^>]+>/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * The English strophes divided as the Latin's, verse for verse: the translations
 * divide some psalms differently (Ps 135: «Os habent…» and «Símiles illis erunt»
 * in one Latin strophe, two English ones), and strophes side by side that hold
 * different verses leave gaps under the shorter. Only where both have as many
 * strophes and as many verses (one «*» each); otherwise the English stands as it is.
 */
export function strophesLikeLatin(en: string, la: string): string {
  const plain = (l: string) => l.replace(/<[^>]*>/g, '').trim();
  const strophes = (t: string) => t.trim().split(/\n\s*\n/).map((st) => st.split('\n'));
  const verses = (st: string[]) => st.filter((l) => /\*$/.test(plain(l))).length;
  const stEn = strophes(en);
  const stLa = strophes(la);
  const counts = stLa.map(verses);
  const lines = stEn.flat();
  const total = counts.reduce((a, b) => a + b, 0);
  // Strophes are set side by side only where both have as many (renderParallelPsalm).
  if (!total || stEn.length !== stLa.length || counts.some((c) => !c) || stEn.map(verses).join() === counts.join() ||
    lines.filter((l) => /\*$/.test(plain(l))).length !== total) return en;
  // A verse begins on its «*» line, or on the flex («†») line before it.
  const starts = lines.flatMap((l, i) => (/\*$/.test(plain(l)) ? [i > 0 && /†$/.test(plain(lines[i - 1])) ? i - 1 : i] : []));
  let first = 0;
  return counts.map((c, k) => {
    const at = k === counts.length - 1 ? lines.length : starts[first + c];
    const part = lines.slice(k === 0 ? 0 : starts[first], at);
    first += c;
    return part.join('\n');
  }).join('\n\n');
}

/**
 * Whether the English strophes hold the Latin's verses, strophe for strophe:
 * as many of them, each with as many «*» (a strophe with none, as the sung
 * canticle's «Allelúia», is taken as matching). Psalm 21 set «Exaltáre, Dómine»
 * beside «The kíng has pláced his trúst», and Daniel 3 drifted by two verses.
 */
export function strophesMatch(en: string, la: string, enNums?: (number | null)[], laNums?: (number | null)[]): boolean {
  // As many verses in each may still be other verses: Ps 71's «O God, do not stay afar
  // off» stood a strophe above «Deus, ne elongéris», Ps 23's «He guides me» beside «Nam et si».
  if (enNums && laNums) {
    const starts = (t: string, nums: (number | null)[]) => {
      let k = 0;
      return t.trim().split(/\n\s*\n/).map((st) => { const n = nums[k]; k += st.split('\n').filter((l) => l.trim()).length; return n ?? null; });
    };
    const e = starts(en, enNums), l = starts(la, laNums);
    if (e.some((n, k) => n !== null && (l[k] ?? null) !== null && n !== l[k])) return false;
  }
  const plain = (l: string) => l.replace(/<[^>]*>/g, '').trim();
  const counts = (t: string) => t.trim().split(/\n\s*\n/).map((st) => st.split('\n').filter((l) => /\*$/.test(plain(l))).length);
  const a = counts(en);
  const b = counts(la);
  return a.length === b.length && a.every((c, k) => !c || !b[k] || c === b[k]);
}

/** How each verse of the Gospel canticles opens, in English and in Latin (without accents). */
const GOSPEL_CANTICLE_VERSES: { first: number; en: string[]; la: string[] }[] = [
  {
    first: 68,
    en: ['Blessed be the Lord', 'he has raised up', 'as he spoke', 'To grant salvation', 'showing mercy', 'the oath he swore', 'To grant that, freed',
      'in holiness', 'And you, little child', 'to grant knowledge', 'Through the tender mercy', 'to shine on those'],
    la: ['Benedictus Dominus', 'et erexit', 'sicut locutus', 'salutem ex', 'ad faciendam', 'iusiurandum', 'ut sine timore',
      'in sanctitate', 'Et tu, puer', 'ad dandam', 'per viscera', 'illuminare his'],
  },
  {
    first: 46,
    en: ['My soul proclaims', 'and my spirit', 'for he has looked', 'For the Almighty', 'His mercy', 'He has made known', 'He has cast down', 'He has filled', 'He has helped', 'even as he promised'],
    la: ['Magnificat', 'et exsultavit', 'quia respexit', 'quia fecit', 'et misericordia', 'Fecit potentiam', 'deposuit', 'esurientes', 'Suscepit', 'sicut locutus'],
  },
  {
    first: 29,
    en: ['Now you dismiss', 'For my eyes', 'which you prepared', 'A light for'],
    la: ['Nunc dimittis', 'quia viderunt', 'quod parasti', 'lumen ad'],
  },
];

/**
 * The verse each line of a Gospel canticle begins, its text unnumbered in the English and
 * in the Tones: without them the columns ran free of each other to the Gloria Patri
 * («And you, little child» beside «in sanctitáte et iustítia», 23 December 2026).
 */
export function gospelCanticleVerseLines(content: string, lang: 'en' | 'la'): (number | null)[] | undefined {
  const lines = content.replace(/<br\s*\/?>/gi, '\n').split('\n').filter((l) => l.trim()).map((l) => plainPsalmLine(l).replace(/^\d+\s*/, '').toLowerCase());
  for (const canticle of GOSPEL_CANTICLE_VERSES) {
    let next = 0;
    const nums = lines.map((line) => (next < canticle[lang].length && line.startsWith(canticle[lang][next].toLowerCase()) ? canticle.first + next++ : null));
    if (next === canticle[lang].length) return nums;
  }
  return undefined;
}

interface VerseLine { text: string; num: number | null; strophe: number }

/** A pointed psalm's lines, each with the verse it begins and its strophe, and its Gloria Patri apart. */
function linesWithVerses(content: string, nums: (number | null)[]): { lines: VerseLine[]; doxology?: string } | null {
  const raw = content.replace(/<br\s*\/?>/gi, '\n').split('\n');
  const lines: VerseLine[] = [];
  let strophe = 0, k = 0, blank = false;
  for (let i = 0; i < raw.length; i++) {
    if (!raw[i].trim()) { blank = true; continue; }
    if (lines.length && DOXOLOGY_START.test(plainPsalmLine(raw[i]))) {
      return k + raw.slice(i).filter((l) => l.trim()).length === nums.length ? { lines, doxology: raw.slice(i).join('\n') } : null;
    }
    if (blank && lines.length) strophe += 1;
    blank = false;
    lines.push({ text: raw[i], num: nums[k++] ?? null, strophe });
  }
  return k === nums.length ? { lines } : null;
}

/**
 * Strophes that begin inside a verse whose lines the translations divide otherwise, so that counting its lines
 * pairs other words («When he was made to suffer» beside «commendábat autem», 24 December 2026): the English
 * line, and the Latin line that answers it.
 */
const ANSWERS: [en: RegExp, la: RegExp][] = [
  [/^He leads down to the depths/i, /^deduci[ts] (?:usque )?ad inferos/i], // Tb 13, 2
  [/^Was it not I, the Lord/i, /^Numquid non ego Dominus/i], // Is 45, 21
  [/^For Israel.s witness/i, /^testimonium Israel/], // Ps 122, 4
  [/^I hate the deeds of the crooked/i, /^faciente[ms] pr(?:ae|æ)varicationes/i], // Ps 101, 3
  [/^When he was made to suffer/i, /^cum pateretur/], // 1 Pt 2, 23
  [/^Or shed innocent blood/i, /^nec sanguinem innocentem/], // Jer 7, 6
  [/^You who are to remind the Lord/i, /^Qui (?:commonetis|reminiscimini) Domin/i], // Is 62, 6
  [/^To pour out on them my fury/i, /^(?:ut|et) effundam super e[ao]s/i], // Zep 3, 8
  [/^Those who see me in the street/i, /^qui videbant me,? foras/i], // Ps 31, 12
  [/^They forgot the great number/i, /^non fuerunt memores/], // Ps 106, 7
  [/^They should arise and declare/i, /^(?:et )?exsurgent,? et narrabunt/i], // Ps 78, 6
  [/^All were created through him/i, /^Omnia per ipsum/], // Col 1, 16
  [/^You stretch out the heavens/i, /^extendens cælum/i], // Ps 104, 2
  [/^Majestic and glorious his work/i, /^confessio et magnificentia/i], // Ps 111, 3
  [/^I give thanks to your name/i, /^super misericordia/i], // Ps 138, 2, the Vulgate's
  [/^Give us help against the foe/i, /^da nobis auxilium/i], // Ps 60, 13, unnumbered in the Nova Vulgata's file
  [/^With your right hand you save me/i, /^dominus (?:perficiet|retribuet) pro me/i], // Ps 138, 7-8
  [/^Let our joy,? then,? be in him/i, /^qui dominatur in virtute/i], // Ps 66, 6-7
  [/^No ruined wall/i, /^non est ruina/i], // Ps 144, 14
  [/^My foes encircle me/i, /^inimici mei animam/i], // Ps 17, 9
  [/^Foreign nations came to me/i, /^filii alieni mentiti/i], // Ps 18, 45
  [/^They have broken down all the carvings/i, /^quasi in silva/i], // Ps 74, 6
  [/^But with contrite soul/i, /^sed in animo contrito/i], // Dn 3, 39
  [/^So may our sacrifice/i, /^sic fiat sacrificium/i], // Dn 3, 40
  [/^he will rest on her and not fall/i, /^et firmabitur in ill[ao]/i], // Sir 15, 4
];

/** Whether a sung verse ends with this line: no mediant or flex at its end. */
const ends = (line: VerseLine) => !/[*†]\s*$/.test(line.text.replace(/<[^>]*>/g, ''));

const strophesText = (lines: VerseLine[]) => lines
  .map((l, i) => (i > 0 && l.strophe !== lines[i - 1].strophe ? `\n${l.text}` : l.text)).join('\n');

/** Verses of a row that stand level in both languages, and whether the strophe goes on in the next. */
export interface LevelVerses { en: string; la: string; enGoesOn: boolean; laGoesOn: boolean }

/**
 * A row that parts at a page's foot parts after the same verse in both columns: its pieces, cut where both languages
 * end a sung verse and begin the same numbered one (Psalm 124: the English sings «let Israel say» as a verse, which
 * is a flex in the Latin), and between those, verse by verse where both sing as many.
 */
function levelVerses(en: VerseLine[], la: VerseLine[]): LevelVerses[] {
  const sung = (lines: VerseLine[], from: number, to: number) => lines.slice(from, to).flatMap((l, k) => (ends(l) || from + k + 1 === to ? [from + k + 1] : []));
  const cuts: [number, number][] = [[0, 0]];
  en.forEach((line, i) => {
    if (i === 0 || line.num === null || line.num === en[i - 1].num || !ends(en[i - 1])) return;
    const j = la.findIndex((x) => x.num === line.num);
    const last = cuts[cuts.length - 1];
    if (j > last[1] && i > last[0] && ends(la[j - 1])) cuts.push([i, j]);
  });
  cuts.push([en.length, la.length]);
  const all = cuts.slice(1).flatMap(([i, j], k): [number, number][] => {
    const [a, b] = [sung(en, cuts[k][0], i), sung(la, cuts[k][1], j)];
    return a.length === b.length ? a.map((x, n) => [x, b[n]]) : [[i, j]];
  });
  const goesOn = (lines: VerseLine[], at: number) => at < lines.length && lines[at].strophe === lines[at - 1].strophe;
  return all.map(([i, j], k) => {
    const [i0, j0] = k ? all[k - 1] : [0, 0];
    return { en: strophesText(en.slice(i0, i)), la: strophesText(la.slice(j0, j)), enGoesOn: goesOn(en, i), laGoesOn: goesOn(la, j) };
  });
}

/** The same of one strophe beside another, where the rows are the strophes themselves. */
export function levelVersesByStrophe(en: string, la: string, enNums?: (number | null)[], laNums?: (number | null)[]): LevelVerses[][] {
  const read = (t: string, nums?: (number | null)[]) => linesWithVerses(t, nums ?? []) ?? linesWithVerses(t, t.replace(/<br\s*\/?>/gi, '\n').split('\n').filter((l) => l.trim()).map(() => null));
  const [e, l] = [read(en, enNums)!, read(la, laNums)!];
  const strophes = (lines: VerseLine[]) => [...Array((lines[lines.length - 1]?.strophe ?? -1) + 1).keys()].map((n) => lines.filter((x) => x.strophe === n));
  const [a, b] = [strophes(e.lines), strophes(l.lines)];
  return a.length === b.length ? a.map((lines, k) => levelVerses(lines, b[k])) : [];
}

/**
 * The psalm cut into rows set side by side, verse for verse: each Latin strophe
 * begins level with the English line that begins the same verse. The Revised
 * Grail divides its strophes otherwise than the Nova Vulgata (Psalm 141: five
 * English to three Latin), and the two columns run free within a row, so they
 * drift by a strophe at most, never by a page (2026-12-09). Null when the verses
 * cannot be matched.
 */
export function rowsByVerse(
  en: string, la: string, enNums: (number | null)[], laNums: (number | null)[],
): { rows: [string, string][]; level: LevelVerses[][]; doxologyEn?: string; doxologyLa?: string } | null {
  const e = linesWithVerses(en, enNums);
  const l = linesWithVerses(la, laNums);
  if (!e || !l) return null;
  // A row starts wherever either translation starts a strophe on a verse the
  // other begins a line with (Ps 45: the Latin's long strophe of vv. 3-6 is
  // cut where the English starts «Gird your sword» and «May your right hand»).
  // A strophe that starts inside a verse is matched line for line within it
  // (Ps 138, 2: the English starts one at «Í give thanks», the verse's second
  // line, which the Latin's «et confitébor» answers, not «adorábo»).
  const firstOfVerse = (side: typeof e, i: number) => {
    let k = i;
    for (let m = i - 1; m >= 0 && (side.lines[m].num === null || side.lines[m].num === side.lines[i].num); m--) {
      if (side.lines[m].num === side.lines[i].num) k = m;
    }
    return k;
  };
  const starts = (side: typeof e, other: typeof e, swap: boolean) => side.lines.flatMap((line, i) => {
    if (i === 0 || line.strophe === side.lines[i - 1].strophe || line.num === null) return [];
    const j0 = other.lines.findIndex((x) => x.num === line.num);
    if (j0 < 0) return [];
    let end = j0 + 1;
    while (end < other.lines.length && (other.lines[end].num === null || other.lines[end].num === line.num)) end += 1;
    let j = j0 + i - firstOfVerse(side, i);
    const soulLives = (k: number) => k >= 0 && k < other.lines.length && /^(?:anima autem mea|et anima mea) illi vivet/i.test(plainPsalmLine(other.lines[k].text));
    const answer = swap ? undefined : ANSWERS.find(([first]) => first.test(plainPsalmLine(line.text).replace(/^\d+\s*/, '')))?.[1];
    const at = answer ? other.lines.findIndex((x, k) => Math.abs(k - j) <= 4 && answer.test(plainPsalmLine(x.text).replace(/^\d+\s*/, ''))) : -1;
    if (at > 0) j = at;
    // A row never begins within a sung verse of the other language, parting its halves (Ps 98, 9: «et pópulos in æquitáte» alone
    // beside «He will judge the world»; 27 December 2026); the pairs above, chosen one by one, may.
    else if (ends(side.lines[i - 1])) {
      const within = j;
      while (j > 0 && j < end && !ends(other.lines[j - 1])) j -= 1;
      // Where that sung verse began in the verse before, the row begins with the next one if it is still of this verse
      // (Ps 2, 7: «Ego autem constitútus sum Rex … prǽdicans præcéptum eius» stood a strophe below «It is I who have
      // appointed my king»; 28 December 2026).
      if (!swap && j < within && other.lines[j].num !== line.num && !soulLives(j) && !soulLives(j - 1)) {
        const next = other.lines.findIndex((_, k) => k > within && k < end && ends(other.lines[k - 1]));
        if (next > 0) j = next;
      }
    }
    // A strophe past the other's verse starts no row: Ps 46's refrain, which only the English has after v. 4, ends
    // the row above (it stood beside «Flúminis rivi», the next verse, and set «The waters of a river» a strophe late).
    if (j >= end && !answer) return [];
    // Ps 22, 30c: the English says «Ánima autem mea illi vivet» in the line it numbers 31.
    if (soulLives(j - 1)) j -= 1;
    return j > 0 && j < other.lines.length ? [(swap ? [j, i] : [i, j]) as [number, number]] : [];
  });
  const candidates = [...starts(l, e, true), ...starts(e, l, false)].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cuts: [number, number][] = [[0, 0]];
  for (const c of candidates) {
    const last = cuts[cuts.length - 1];
    if (c[0] > last[0] && c[1] > last[1]) cuts.push(c);
  }
  if (cuts.length < 2) return null;
  cuts.push([e.lines.length, l.lines.length]);
  const rows: [string, string][] = [];
  const level: LevelVerses[][] = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    rows.push([strophesText(e.lines.slice(cuts[k][0], cuts[k + 1][0])), strophesText(l.lines.slice(cuts[k][1], cuts[k + 1][1]))]);
    level.push(levelVerses(e.lines.slice(cuts[k][0], cuts[k + 1][0]), l.lines.slice(cuts[k][1], cuts[k + 1][1])));
  }
  return { rows, level, doxologyEn: e.doxology, doxologyLa: l.doxology };
}

/**
 * Sets the Gloria Patri apart as a strophe of its own: the sources run it on
 * from the last verse in one language and not in the other.
 */
export function isolateDoxology(content: string): { html: string; hasDoxology: boolean } {
  const lines = content.replace(/<br\s*\/?>/gi, '\n').split('\n');
  const at = lines.findIndex((line, i) => i > 0 && DOXOLOGY_START.test(plainPsalmLine(line)));
  if (at < 0) return { html: lines.join('\n'), hasDoxology: false };
  if (lines[at - 1].trim()) lines.splice(at, 0, '');
  return { html: lines.join('\n'), hasDoxology: true };
}

/** A strophe of more lines than this may part between two columns, after a verse. */
export const LONG_STROPHE = 12;
/** So may a psalm's of more lines than this: kept whole, Isaiah 2's of eight left three lines beside thirteen. */
export const LONG_PSALM_STROPHE = 6;

/** Whether a hymn's text, in one language and without notes, goes in two columns. */
export const hymnInColumns = (text: string) => {
  const stanzas = text.replace(/<[^>]*>/g, '').trim().split(/\n\s*\n/).map((st) => st.split('\n').map((l) => l.trim()).filter(Boolean));
  return stanzas.length >= 4 && stanzas.every((st) => st.length <= LONG_STROPHE && st.every((l) => l.length <= 42));
};
