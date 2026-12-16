import { fullHymnScore, hymnAmenSource } from '@/lib/chant-tools/hymn-edition';
/**
 * gabc-lookup.ts
 *
 * For each antiphon/hymn block, returns a ranked list of GabcCandidates
 * drawn from IDX_ANT.csv + OCO/INDEX_HYM2.json + gregobase-cache.json.
 *
 * Blocks with 1 candidate get gabcScore set automatically.
 * Blocks with >1 candidate get gabcCandidates set; the user picks in the UI.
 * Blocks with 0 candidates get neither.
 *
 * OCO is the authoritative source. iBreviary Latin text is used only to
 * identify which OCO entry is most relevant via leading-token matching.
 *
 * Data loading, caching, and normalisation utilities live in gabc-loaders.ts.
 */

// Types are imported as types: this module is loaded outside Next by the
// tests, and a value import of an interface fails there at parse time.
import type { Block, GabcCandidate } from '@/lib/types';
import type { InvitatoryChant } from '@/lib/liturgy/invitatory';
import * as cheerio from 'cheerio';
import type { AntEntry, HymEntry, InvEntry, RbEntry } from './gabc-loaders';
import {
  getAnts, getHyms, getInvs, getRbs, getGrego,
  normalize,
  fullHymnText,
} from './gabc-loaders';
import { gabcText } from '@/lib/liturgy/gabc-text';

// Re-export InvEntry so external callers (gabc-search route) don't need to
// change their import paths.
export type { InvEntry };

/**
 * Does OCO hold anything of its own under a dated code — `15/8`, `9/9`?
 *
 * A celebration romcal dates is not therefore in these indexes: the sanctoral
 * they carry is the one the Ordo Cantus Officii prints, which is smaller than
 * the calendar. Asking all three tells a day with a proper of its own from one
 * that must fall back on its common, and both routes ask the same question so
 * that they answer it the same way.
 */
export function hasOcoProper(code: string): boolean {
  return getAnts().some(entry => entry.occasion === code)
    || getHyms().some(entry => entry.seasonCode.split(/\s+/).includes(code))
    || getRbs().some(entry => entry.seasonCode.split('|')[0].split(/\s+/).includes(code));
}

// ── Direct OCO occasion lookup ────────────────────────────────────────────────

/**
 * When we know the exact OCO occasion code (e.g. "1H4") and office (e.g. "V"),
 * return the antiphons directly from IDX_ANT.csv ordered by place (1, 2, 3, M/B).
 * This is authoritative — no fuzzy matching needed.
 */
function antsByOccasion(
  occasionCode: string,
  hour: string,
  isFirstVespers: boolean = false,
  /**
   * Which `Place` values to accept. The psalm antiphons and the Gospel
   * canticle's live in the same rows and are told apart only here, so a code
   * that holds one and not the other — Ss. Timothy and Titus have a Benedictus
   * antiphon of their own and take their psalm antiphons from the Pastors —
   * must not look answered to a search for the other.
   */
  places: 'psalms' | 'all' | 'vigils' = 'all',
): GabcCandidate[] {
  const isCompline = hour.toLowerCase().includes('compline');
  let mappedOccasion = occasionCode;
  
  if (isCompline && mappedOccasion.match(/^\dH\d$/)) {
    const feria = parseInt(mappedOccasion[2]);
    if (feria === 7) mappedOccasion = 'H0';
    else mappedOccasion = `H${feria}`;
  }

  const placeOrder = (p: string) => {
    const n = parseInt(p, 10);
    if (!isNaN(n)) return n;                         // numeric: 1,2,3
    if (/^[MB]$/.test(p)) return 99;                 // M or B: comes last
    return 50;                                        // other (e.g. Hm variants)
  };

  // The tiers are tried in order and the first that answers wins: at a midday
  // hour the day's own hora media antiphons come before the complementary
  // psalmody's, and offering both would make a choice out of an answer.
  const tiers = officeTiers(hour, isFirstVespers);
  const rows = (tiers.length ? tiers : [[]]).map(filters => getAnts()
    .filter(e =>
      (e.occasion === mappedOccasion || (isCompline && e.occasion === 'H0-7')) &&
      (filters.length === 0 || officeMatches(e.office, filters)) &&
      ((places === 'vigils' ? /^CV/ : places === 'psalms' ? /^[123]/ : /^([123MB]|Nunc)/).test(e.place.trim()) ||
        (e.place.trim() === '' && (['terce', 'sext', 'none'].includes(hour) || isCompline)))
    )).find(found => found.length) ?? [];

  return rows
    .sort((a, b) => placeOrder(a.place.trim()) - placeOrder(b.place.trim()))
    .flatMap(e => {
      const { gabc, other } = resolveScores(e.gbId, e.gabc, e.text);
      return [{ incipit: e.incipit, text: e.text, gabc: gabc ? withAnnotation(gabc, e.incipit, e.mode) : '', mode: e.mode, office: e.office,
                occasion: e.occasion, source: e.gbId > 0 ? 'gregobase' : 'OCO',
                gbId: e.gbId || undefined, place: e.place.trim(),
                ...(other ? { otherGabc: withAnnotation(other, e.incipit, e.mode) } : {}) } satisfies GabcCandidate];
    });
}

/**
 * The day's psalm antiphons, **each place filled from the innermost section
 * that has it**.
 *
 * `codes` is `antiphonOccasionCodes(context, hour)`. Filling place by place
 * rather than taking the first code that answers anything is not a hedge; it
 * is how the book is written, and Eastertide is the proof. On a weekday of the
 * second to seventh week `2-7P4` holds one antiphon — Lauds' second — and the
 * other two are the *Alleluia* filed under `2-7P2-7`. Whole-answer matching
 * gave those days a single antiphon and left two psalms bare; taking all three
 * from `2-7P2-7` would have thrown the day's own away. 61 hours of 2026 are in
 * that shape.
 *
 * Within one place the innermost section still wins outright — a memorial with
 * antiphons of its own is never offered its common's beside them — and the
 * rows that section holds for the place are all returned, because more than
 * one there is the book offering a choice.
 */
export function antsByCodes(codes: string[], hour: string, isFirstVespers: boolean = false): GabcCandidate[] {
  // An unnumbered antiphon at a little hour or Compline is sung over the
  // whole psalmody. It replaces the numbered ferial antiphons together.
  if (['compline', 'terce', 'sext', 'none'].includes(hour)) for (const code of codes) {
    const rows = antsByOccasion(code, hour, isFirstVespers, 'psalms');
    if (rows.length) {
      const universal = rows.filter(row => !row.place?.trim());
      if (universal.length) return universal;
      break;
    }
  }
  const found: GabcCandidate[] = [];
  for (const place of ['1', '2', '3']) {
    for (const code of codes) {
      const rows = antsByOccasion(code, hour, isFirstVespers, 'psalms')
        .filter(c => (c.place ?? '').trim().startsWith(place) ||
          (place === '1' && (c.place ?? '').trim() === ''));
      if (rows.length) { found.push(...rows); break; }
    }
  }
  return found;
}

/** The antiphon assigned over the extended vigil's canticles. */
export function vigilByCodes(codes: string[]): GabcCandidate[] {
  for (const code of codes) {
    const rows = antsByOccasion(code, 'readings', false, 'vigils');
    if (rows.length) return rows;
  }
  return [];
}

/**
 * The years of the lectionary cycle a `Place` names, or null when it names
 * none.
 *
 * A Gospel-canticle antiphon is one of three on every Sunday of Ordinary Time
 * and on most Sundays of Advent, Lent and Eastertide — one for each year of
 * the cycle — and the three are told apart by nothing but the letter after the
 * `M` or the `B`: `Ba`, `Bb`, `Bc`, and `Bab` where two years share one. The
 * letters may be followed by "ad lib" for an antiphon the book allows beside
 * the appointed one.
 *
 * Nothing else in the column is a year. `B1` and `Ma5b` are numbered, `BTP`
 * and `BTpA` are seasonal, and the bare `B` belongs to every year alike, so
 * the pattern is anchored at both ends rather than read as a prefix.
 */
const YEAR_PLACE = /^[MB]([abc]+)( ad lib)?$/;

function placeYears(place: string): string | null {
  return YEAR_PLACE.exec(place.trim())?.[1] ?? null;
}

/**
 * The Gospel-canticle antiphon — the Magnificat's, the Benedictus's, or the
 * Nunc dimittis's — for one occasion code.
 *
 * Filed in the same rows as the psalm antiphons and told apart only by the
 * `Place` column, so it is a separate query rather than a separate index.
 *
 * `year` is the year of the lectionary cycle, and where the section holds one
 * antiphon per year it decides between them: the other years' are not a choice
 * the book offers, they belong to other years. Without it the three came back
 * together and the first of them was sung, which on the third Sunday of Lent
 * meant *Auferte ista hinc* — Year B's — in all three years. A caller that
 * passes no year gets every row, as before.
 */
function magBenByOccasion(
  occasionCode: string,
  hour: string,
  isFirstVespers: boolean = false,
  year?: 'a' | 'b' | 'c' | null,
): GabcCandidate[] {
  const isCompline = hour.toLowerCase().includes('compline');
  const rows = getAnts()
    .filter(e => (e.occasion === occasionCode || (isCompline && e.occasion === 'H0-7')) &&
                 /^[MB]|Nunc/.test(e.place.trim()) &&
                 officeMatches(e.office, officeFilters(hour, isFirstVespers)));

  // The year's own first, its *ad libitum* next, and the antiphon no year owns
  // last: `magBenByCodes` hands the first of these to the block to be sung.
  const rank = (place: string) => {
    const match = YEAR_PLACE.exec(place.trim());
    if (!match) return 2;
    return match[2] ? 1 : 0;
  };

  // First Vespers sings its own antiphon, filed «1V», where the index has one
  // with a score: the Sundays of Ordinary Time file the year's antiphons under
  // plain «V», which are Second Vespers', and give First Vespers its own *ad
  // libitum*, the general one before those of weekday Year I and II (owner,
  // 12 December 2026: «Audite et intellegite» on the Second Sunday, where the
  // book sang Second Vespers' «Hoc est testimonium» at both).
  const ownFirst = isFirstVespers
    ? rows.filter(e => officeMatches(e.office, ['1V']) && (e.gabc.trim() || e.gbId > 0))
    : [];
  const cycleYear = (place: string) => (/-I+\b/.test(place) ? 1 : 0);
  const plural = (place: string) => (/pro plur/.test(place) ? 1 : 0);
  const adLib = (place: string) => (/ad lib/.test(place) ? 1 : 0);
  return (ownFirst.length ? ownFirst : rows)
    .filter(e => {
      const years = placeYears(e.place);
      return !year || !years || years.includes(year);
    })
    // A Common's antiphon «pro plur.» is for several saints: the one for a
    // single saint comes first (the Common of Holy Men sang «Sancti qui
    // sperant» at First Vespers where its own is «Similabo eum viro sapienti»);
    // and an antiphon *ad libitum* after the one it may replace (religious,
    // Second Vespers: «Vos qui reliquistis», then «Ubi fratres»).
    .sort((a, b) => rank(a.place) - rank(b.place) || cycleYear(a.place) - cycleYear(b.place)
      || plural(a.place) - plural(b.place) || adLib(a.place) - adLib(b.place))
    .flatMap(e => {
      const { gabc: g, other } = resolveScores(e.gbId, e.gabc, e.text);
      return [{ incipit: e.incipit, text: e.text, gabc: g ? withAnnotation(g, e.incipit, e.mode) : '', mode: e.mode,
                office: e.office, occasion: e.occasion,
                source: (e.gbId > 0 ? 'gregobase' : 'OCO') as 'gregobase' | 'OCO',
                gbId: e.gbId || undefined, place: e.place.trim(),
                ...(other ? { otherGabc: withAnnotation(other, e.incipit, e.mode) } : {}) } satisfies GabcCandidate];
    });
}

/** The Gospel-canticle antiphon, from the innermost section that has one. */
export function magBenByCodes(
  codes: string[],
  hour: string,
  isFirstVespers: boolean = false,
  year?: 'a' | 'b' | 'c' | null,
): GabcCandidate[] {
  for (const code of codes) {
    const found = magBenByOccasion(code, hour, isFirstVespers, year);
    if (found.length) return found;
  }
  return [];
}

// ── Proper Sunday Magnificat/Benedictus lookup ───────────────────────────────

/** How the picker names a Gospel-canticle antiphon's place in the book. */
function magBenLabel(office: string, place: string): string {
  const years = placeYears(place);
  if (years) {
    const named = years.toUpperCase().split('').join(' and ');
    const adLib = /ad lib/.test(place) ? ', ad libitum' : '';
    return `${office} (Proper for Year${years.length > 1 ? 's' : ''} ${named}${adLib})`;
  }
  if (place === 'M' || place === 'B') return `${office} (Generic/Common)`;
  if (place.includes('ad lib')) return `${office} (${place})`;
  return office;
}

/**
 * The Sunday of Ordinary Time's own Gospel-canticle antiphons, filed under the
 * week — `23D` for the twenty-third — rather than under the day of the psalter.
 *
 * The three years' antiphons used to be gathered together here and handed to
 * the block as a choice. They are not a choice: the year decides, and the year
 * is known. Worse, the Lauds list named the year's own place twice — once as
 * `B${yr}` and again in the `Bb`/`Ba`/`Bc` that followed it — so every Sunday
 * offered four Benedictus antiphons, the right one twice and two other years'.
 * `magBenByOccasion` now reads the year out of the `Place` column, so this only
 * asks it for the Sunday's own week and labels what comes back.
 */
function sundayMagBenCandidates(otWeekNum: number | null, liturgicalYear: 'a'|'b'|'c', hour: string, isFirstVespers: boolean): GabcCandidate[] {
  if (!otWeekNum || !liturgicalYear) return [];
  const yr = liturgicalYear.toLowerCase() as 'a' | 'b' | 'c';
  return magBenByOccasion(`${otWeekNum}D`, hour, isFirstVespers, yr)
    .map(candidate => ({ ...candidate, office: magBenLabel(candidate.office ?? '', candidate.place ?? '') }));
}

// ── Scoring ───────────────────────────────────────────────────────────────────



/** Share of two word lists that agrees, in order (0 to 1). */
function wordAgreement(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  let prev = new Array(b.length + 1).fill(0);
  for (const x of a) {
    const row = [0];
    for (let j = 0; j < b.length; j++) row.push(x === b[j] ? prev[j] + 1 : Math.max(prev[j + 1], row[j]));
    prev = row;
  }
  return (2 * prev[b.length]) / (a.length + b.length);
}

/** A score's sung words, without the differentia. */
const sungWords = (gabc: string) => normalize(gabcText(gabc)).replace(/\be u o u a e\b.*$/, '').split(' ').filter(Boolean);

/** How well a score sings a text: the share of their words that agrees, in order. */
export function scoreAgreement(gabc: string, text: string): number {
  return wordAgreement(sungWords(gabc), normalize(text).split(' ').filter(Boolean));
}

/**
 * Resolve best GABC for a matched CSV entry.
 * Prefers the gregobase edition the row names, unless its words match the
 * row's text worse than the index's own score does: some GB_IDs name another
 * chant («Consepulti enim» → «Te sancte rursus Ludovíce»), and some GregoBase
 * copies have lost syllables («quem lactárenes» for «quem lactáre méruit: omnes»).
 * A GregoBase copy that sings all the index score's words and more (a whole
 * canticle with its refrains, an antiphon the index cut short) stands.
 */
export function resolveGabc(gbId: number, csvGabc: string, text?: string): string | null {
  return resolveScores(gbId, csvGabc, text).gabc;
}

/** The chosen score and, where the row's two copies sing different words, the other. */
export function resolveScores(gbId: number, csvGabc: string, text?: string): { gabc: string | null; other?: string } {
  const g = gbId > 0 ? getGrego()[gbId]?.gabc : undefined;
  if (!g || !csvGabc) return { gabc: g || csvGabc || null };
  const own = sungWords(csvGabc), theirs = sungWords(g);
  if (own.join(' ') === theirs.join(' ')) return { gabc: g };
  const extends_ = wordAgreement(own, theirs) * (own.length + theirs.length) / 2 === own.length;
  if (text && !extends_ && scoreAgreement(csvGabc, text) > scoreAgreement(g, text)) return { gabc: csvGabc, other: g };
  return { gabc: g, other: csvGabc };
}

/**
 * Wrap raw GABC with proper file headers including the mode annotation.
 * Exsurge reads `annotation:` to show the mode above the score.
 * LuaLaTeX gregoriotex also uses it.
 */
export function withAnnotation(gabc: string, incipit: string, mode: string): string {
  if (!gabc) return gabc;
  if (gabc.includes('%%')) return gabc; // already has headers
  const name = incipit.replace(/[;"]/g, '').trim().slice(0, 80) || 'Antiphon';
  const ann  = mode ? `annotation: ${mode};\n` : '';
  return `name: ${name};\n${ann}%%\n${gabc}`;
}


/**
 * The responsories one `IDX_RB.csv` occasion code holds for one hour.
 *
 * The index writes its office as "L", "V", "1V", "2V", "C" — and "LV", one
 * token standing for both Lauds and Vespers, which `officeMatches` splits into
 * nothing either of them recognises. It is expanded here rather than in
 * `officeMatches`, which the other two indexes share and which has no such
 * spelling in it.
 */
function responsoriesUnder(occasionCode: string, hour: string, isFirstVespers: boolean = false): RbEntry[] {
  const filters = officeFilters(hour, isFirstVespers);
  return getRbs().filter(e => {
    const separator = e.seasonCode.lastIndexOf('|');
    const occasion = e.seasonCode.slice(0, separator).trim();
    const office = e.seasonCode.slice(separator + 1).trim();
    // A code may name several occasions at once — "25/4 11/6 18/10", "PlM TP
    // UnM TP" — and one whole token must match, never a substring: "1/5" is
    // not in "11/5", and "P" is not in "Pent".
    const tokens: string[] = occasion.match(/\d{1,2}\/\d{1,2}|[^\s]+/g) ?? [];
    const matches = occasionCode.includes(' ')
      ? occasion === occasionCode || occasion.includes(occasionCode)
      : tokens.includes(occasionCode);
    return matches && officeMatches(office === 'LV' ? 'L V' : office, filters);
  });
}

/**
 * The day's short responsory, from the innermost section that has one.
 *
 * `codes` is `responsoryOccasionCodes(context, hour)`. `hasAlleluia` picks
 * between the two forms a code may hold — Eastertide adds an alleluia to the
 * response — and where it is not given the first row wins.
 *
 * Returns null for the midday hours and the Office of Readings, and that is
 * correct rather than missing: a midday hour has a versicle instead of a short
 * responsory, and the Office of Readings has the long ones, which OCO does not
 * index.
 */
export function responsoryByCodes(
  codes: string[],
  hour: string,
  isFirstVespers: boolean = false,
  hasAlleluia?: boolean,
): { gabc: string; incipit: string } | null {
  for (const code of codes) {
    const found = responsoriesUnder(code, hour, isFirstVespers);
    if (!found.length) continue;
    const hit = (hasAlleluia === undefined
      ? null
      : found.find(e => /\.\.\.\s*all\./i.test(e.incipit) === hasAlleluia)) ?? found[0];
    return { incipit: hit.incipit, gabc: withAnnotation(hit.gabc, hit.incipit, hit.mode) };
  }
  return null;
}

/** Find the short responsory for a given occasion code (e.g. "1H4") and hour. */
export function responsoryByOccasion(
  occasionCode: string,
  hour: string,
  hasAlleluia?: boolean,
): { gabc: string; incipit: string } | null {
  let seasonCode = '';
  const offPart = hour.toLowerCase().includes('laud') ? 'L' : 'V';

  // Commons and proper celebrations use their OCO code directly (for
  // example Doct, Past, or 29/9).  These used to be skipped entirely because
  // the code below only translated temporal occasion codes.  Prefer the
  // office-specific row before applying the temporal translations.
  const directHits = getRbs().filter(e => {
    const separator = e.seasonCode.lastIndexOf('|');
    const occasion = e.seasonCode.slice(0, separator).trim();
    const office = e.seasonCode.slice(separator + 1).trim();
    const occasionTokens: string[] = occasion.match(/\d{1,2}\/\d{1,2}|[^\s]+/g) ?? [];
    const occasionMatches = occasionCode.includes(' ')
      ? occasion.includes(occasionCode)
      : occasionTokens.includes(occasionCode);
    return occasionMatches &&
      officeMatches(office, officeFilters(hour));
  });
  const directHit = (hasAlleluia === undefined
    ? null
    : directHits.find(entry => /\.\.\.\s*all\./i.test(entry.incipit) === hasAlleluia)) ||
    directHits[0];
  if (directHit) {
    return {
      incipit: directHit.incipit,
      gabc: withAnnotation(directHit.gabc, directHit.incipit, directHit.mode),
    };
  }

  // 1. Ordinary Time: e.g. "1H4"
  const mH = occasionCode.match(/^(\d)H(\d)$/);
  if (mH) {
    const week  = parseInt(mH[1]);
    const feria = parseInt(mH[2]);
    const pair  = week % 2 === 1 ? '1.3' : '2.4';
    seasonCode = `${pair}H${feria}|${offPart}`;
  }

  // 2. Advent: e.g. "1A2" or "A-17/12"
  else if (occasionCode.startsWith('A-') || occasionCode.includes('12')) {
    // Dec 17-24 Advent
    const day = parseInt(occasionCode.replace('A-', '').split('/')[0]);
    if (day === 24) {
      seasonCode = `Adv 24/12|${offPart}`;
    } else {
      seasonCode = `Adv H2-7|${offPart}`;
    }
  } else if (occasionCode.match(/^(\d)A(\d)$/)) {
    const m = occasionCode.match(/^(\d)A(\d)$/)!;
    const week = parseInt(m[1]);
    if (week === 1) {
      seasonCode = `Adv H1|${offPart}`;
    } else {
      if (offPart === 'L') {
        seasonCode = `Adv H2-7|${offPart}`;
      } else {
        seasonCode = `Adv H2-6|${offPart}`;
      }
    }
  }

  // 3. Lent: e.g. "1Q2"
  else if (occasionCode.match(/^(\d)Q(\d)$/)) {
    const m = occasionCode.match(/^(\d)Q(\d)$/)!;
    const week = parseInt(m[1]);
    if (week === 6) {
      seasonCode = `6Q|${offPart}`;
    } else {
      if (offPart === 'L') {
        seasonCode = `Q H2-7|${offPart}`;
      } else {
        seasonCode = `Q H2-6|${offPart}`;
      }
    }
  }

  // 4. Easter: e.g. "1P2"
  else if (occasionCode.match(/^(\d)P(\d)$/)) {
    if (offPart === 'L') {
      seasonCode = `P H2-7|${offPart}`;
    } else {
      seasonCode = `P H2-6|${offPart}`;
    }
  }

  if (!seasonCode) return null;

  const hit = getRbs().find(e => e.seasonCode === seasonCode);
  if (!hit) {
    const genericHit = getRbs().find(e => e.seasonCode.split('|')[0] === seasonCode.split('|')[0]);
    if (genericHit) {
      return { incipit: genericHit.incipit, gabc: withAnnotation(genericHit.gabc, genericHit.incipit, genericHit.mode) };
    }
    return null;
  }
  return { incipit: hit.incipit, gabc: withAnnotation(hit.gabc, hit.incipit, hit.mode) };
}

/**
 * Match a short responsory from its Latin iBreviary text.
 *
 * OCO incipits are Latin, so the parallel Latin import provides a reliable
 * fallback for a single responsory, or whenever its alternatives align with
 * those in the requested language.
 */
export function responsoryByText(latinText: string, hour: string): { gabc: string; incipit: string } | null {
  const text = normalize(latinText);
  if (!text) return null;
  const hasAlleluia = /\balleluia\b/.test(text);
  const words = (t: string) => normalize(t.replace(/[℟℣]\.?/g, ' ')).split(/\s+/).filter(Boolean);
  const printed = words(latinText);
  const said = new Set(printed.filter(w => w.length > 2));
  // How many of the printed words the index's own text has.
  const overlap = (entry: RbEntry) => words(entry.text || '').filter(w => said.has(w)).length;
  const isEaster = (entry: RbEntry) => /\.\.\.\s*all\./i.test(entry.incipit);

  const matches = getRbs()
    .filter(entry => {
      const separator = entry.seasonCode.lastIndexOf('|');
      const office = entry.seasonCode.slice(separator + 1).trim();
      if (!officeMatches(office, [...officeFilters(hour), ...officeFilters(hour, true)])) return false;
      // The Eastertide form never answers for a responsory printed without
      // its alleluia.
      if (isEaster(entry) && !hasAlleluia) return false;

      // Display suffixes such as "... all." and "soll." distinguish OCO
      // variants but are not part of the sung incipit printed by iBreviary.
      const baseIncipit = normalize(entry.incipit.split('...')[0].replace(/\s+V\/.*$/, '').replace(/\b(soll|simpl)\.?$/i, ''));
      if (baseIncipit.length >= 5 && text.includes(baseIncipit)) return true;
      // Or its own words open the same way: the book's «Elégit eam Dóminus»
      // is the index's «Elegit eam Deus».
      const own = words(entry.text || '');
      return own.length >= 2 && own[0] === printed[0] && own[1] === printed[1];
    })
    .sort((a, b) => {
      const aAlleluia = isEaster(a);
      const bAlleluia = isEaster(b);
      if (aAlleluia !== bAlleluia) {
        return Number(bAlleluia === hasAlleluia) - Number(aAlleluia === hasAlleluia);
      }
      return overlap(b) - overlap(a) || normalize(b.incipit).length - normalize(a.incipit).length;
    });

  const hit = matches[0];
  return hit
    ? { incipit: hit.incipit, gabc: withAnnotation(hit.gabc, hit.incipit, hit.mode) }
    : null;
}

// ── Office filter ─────────────────────────────────────────────────────────────

/**
 * The `Office` column values an hour may take, in every OCO index.
 *
 * **"N" is Nona, not Nocturns.** The rows under it are *Rerum Deus tenax* and
 * *Ternis horarum*, which are None's hymns; the Office of Readings is "Ol",
 * officium lectionis. Reading "N" as Matins gave the Office of Readings None's
 * hymn and left None itself asking for Terce's and Sext's, so between them the
 * two hours could not find a single one of the 36 hymns OCO holds for them.
 *
 * The three little hours are also separate sections and were being conflated:
 * each has its own hymn on every day of the year, and asking for all three at
 * once offered *Nunc Sancte* at None.
 *
 * "readings" — the hour name `app/api/liturgy/route.ts` actually passes — was
 * in no case at all, so it fell to the empty default, which `officeMatches`
 * reads as *every* office matching.
 */
function officeTiers(hour: string, isFirstVespers: boolean = false): string[][] {
  switch (hour.toLowerCase()) {
    case 'vespers':  return [isFirstVespers ? ['1V', 'V', 'v'] : ['2V', 'V', 'v']];
    case 'lauds':    return [['L', 'l']];
    case 'readings': case 'matins': case 'office-of-readings': case 'office_of_readings': return [['Ol']];
    // "Hm" is the hora media — the day's own three antiphons, which
    // `IDX_ANT.csv` files per day of the psalter week. "T", "S" and "N" are the
    // complementary psalmody's, one fixed set per hour, said when a second or
    // third midday hour is added. The day's own come first.
    case 'terce':    return [['Hm'], ['T']];
    case 'sext':     return [['Hm'], ['S']];
    case 'none':     return [['Hm'], ['N']];
    case 'compline': return [['C', 'c']];
    default: return [];
  }
}

function officeFilters(hour: string, isFirstVespers: boolean = false): string[] {
  return officeTiers(hour, isFirstVespers).flat();
}

function officeMatches(officeStr: string, filters: string[]): boolean {
  if (filters.length === 0) return true;
  const tokens = officeStr.replace(/\bL-V\b/g, 'L V').replace(/\b1-2V\b/g, '1V 2V')
    .split(/[,/\s]+/).map(t => t.trim()).filter(Boolean);
  return filters.some(f => tokens.includes(f));
}

/**
 * Match an OCO hymn season to the requested occasion.
 *
 * Most rows contain one season code. Some proper hymns are deliberately shared
 * by several feasts (for example, "25/4 11/6 18/10"). Date lookups must match
 * one complete date token instead of requiring the whole metadata field to be
 * identical.
 */
export function hymnSeasonMatches(entrySeasonCode: string, requestedSeasonCode: string): boolean {
  const entry = entrySeasonCode.trim().toLowerCase();
  const requested = requestedSeasonCode.trim().toLowerCase();
  if (entry === requested) return true;
  const shared: Record<string, string[]> = {
    'ep n post ep': ['ep', 'n post ep'],
    'ep 1v n post ep': ['ep 1v', 'n post ep'],
    '6q 14/9': ['6q', '14/9'],
    'def hm': ['def', 'def hm'],
    // Veni, creator Spiritus: Vespers of Pentecost and of the days after the Ascension.
    'pent p post asc': ['pent', 'p post asc'],
  };
  if (shared[entry]?.includes(requested)) return true;

  if (/^\d{1,2}\/\d{1,2}$/.test(requested)) {
    // "17/12" in an Advent range is a boundary, not a dated feast.
    if (!/^\d{1,2}\/\d{1,2}(?:\s|$)/.test(entry)) return false;
    const dateCodes: string[] = entry.match(/\b\d{1,2}\/\d{1,2}\b/g) ?? [];
    return dateCodes.includes(requested);
  }

  return false;
}





const TOP_N = 5;     // max candidates to offer
const MIN_SCORE = 0.4; // minimum leading-token match ratio




/** Does an `IDX_INV.csv` occasion cell name this code? "29/9 2/10" names two. */
function invOccasionMatches(cell: string, code: string): boolean {
  return cell === code || cell.split(/\s+(?=\d)/).includes(code);
}

/**
 * Every invitatory antiphon offered for a day, in the order the codes were
 * asked for.
 *
 * All matches are returned, not the first: `Ded`, `BMV`, `Q` and `Ap` each
 * have two rows in the index, and those are genuine *ad libitum* options that
 * the editor should be able to choose between — the same way the antiphon path
 * already offers `gabcCandidates`.
 */
export function invByOccasion(occasionCodes: string | string[]): GabcCandidate[] {
  const codes = Array.isArray(occasionCodes) ? occasionCodes : [occasionCodes];
  const out: GabcCandidate[] = [];
  const seen = new Set<string>();

  for (const code of codes) {
    if (!code) continue;
    for (const match of getInvs()) {
      if (!invOccasionMatches(match.occasion, code)) continue;
      if (seen.has(match.text)) continue;
      seen.add(match.text);

      const rawGabc = resolveGabc(match.gbId, match.gabc, match.text) || '';
      out.push({
        // The antiphon is the `Text` column; `Title` is a label, and eleven
        // Easter rows label themselves "- cum alleluia".
        incipit: match.text || match.incipit,
        text: match.text,
        gabc: rawGabc ? withAnnotation(rawGabc, match.incipit, match.mode) : '',
        mode: match.mode,
        office: 'INV', occasion: match.occasion,
        source: match.gbId > 0 ? 'gregobase' : 'OCO',
        gbId: match.gbId || undefined,
      });
    }
  }
  return out;
}

/**
 * The mode a `IDX_INV.csv` row records → the Gregobase label of the invitatory
 * psalm sung to it.
 *
 * The eleven distinct modes the index uses are `2 3 4 4* 4** 5 6 6* 7 D E`,
 * and Gregobase has a complete Solesmes *Venite exsultemus* for every one of
 * them, labelled by Roman numeral with the asterisks kept and the two
 * letter-modes passed through. These are not tone formulas: each is the whole
 * of Psalm 94 written out with its melody, so the Latin invitatory is engraved
 * as chant with no pointing step.
 */
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export function invitatoryToneLabel(mode: string | undefined): string | null {
  const m = (mode ?? '').trim().match(/^([1-8]|[A-G])(\*{0,2})$/);
  if (!m) return null;
  const stem = /^[1-8]$/.test(m[1]) ? ROMAN[Number(m[1])] : m[1];
  return `Venite exsultemus ${stem}${m[2]}`;
}

/**
 * The Gregobase invitatory psalm for a mode, as GABC.
 *
 * The label must match exactly. Gregobase also carries a second, parallel
 * naming scheme for the same tones — "Venite exsultemus (mode 7a simplex)",
 * "(mode 4g festivus)", "(mode 3f solemnis)" — and a "Venite exsultemus IV*
 * (ad lib)". Those are real alternatives worth offering in the editor one day,
 * but mixing the two schemes silently is how you end up singing a festive tone
 * on a ferial Tuesday. Where Gregobase has more than one exact match, a full
 * six-division score (five strophes and the doxology) always outranks an
 * excerpt, then the newest Solesmes edition wins. In particular, the mode-IV
 * 2019 entry is the complete invitatory used at Lauds; choosing the lowest
 * database id selected the older 1983 entry instead.
 */
export function invitatoryToneByMode(mode: string | undefined): { gabc: string; gbId: number } | null {
  const label = invitatoryToneLabel(mode);
  if (!label) return null;

  const wanted = label.toLowerCase();
  const grego = getGrego();
  const ids = Object.keys(grego)
    .filter(id => grego[id].officePart === 'ps'
      && (grego[id].incipit || '').trim().toLowerCase() === wanted)
    .sort((a, b) => {
      const complete = (id: string) => {
        const gabc = grego[id].gabc || '';
        return (gabc.match(/::[^)]*\)/g) || []).length >= 6
          && /Gl[oó]\(/i.test(gabc) ? 1 : 0;
      };
      const edition = (id: string) => {
        const years = [...(grego[id].version || '').matchAll(/\b(\d{4})\b/g)];
        return years.length ? Number(years[years.length - 1][1]) : 0;
      };
      return complete(b) - complete(a)
        || edition(b) - edition(a)
        || Number(a) - Number(b);
    });

  if (!ids.length) return null;
  return { gabc: grego[ids[0]].gabc, gbId: Number(ids[0]) };
}

/**
 * The day's whole invitatory chant — the antiphon `IDX_INV.csv` gives for it
 * and the *Venite exsultemus* its mode is sung to.
 *
 * This is the seam between the chant indexes, which live here, and the office
 * engine, which assembles the blocks and does not read them.
 *
 * Only the winning code's own rows are a choice. `invitatoryOccasionCodes`
 * returns a *precedence* list — on 8 September that is `8/9` then `1-4H3`,
 * the Nativity of Our Lady and the Tuesday ferial — and asking for all of
 * them at once and then calling two answers ambiguous would leave the feast's
 * antiphon unprinted in favour of a menu. Two rows under one code, which is
 * what `Ded`, `BMV`, `Q` and `Ap` have, is the real *ad libitum* choice.
 */
export function resolveInvitatory(occasionCodes: string[]): InvitatoryChant | null {
  let candidates: GabcCandidate[] = [];
  for (const code of occasionCodes) {
    candidates = invByOccasion([code]);
    if (candidates.length) break;
  }
  const chosen = candidates[0];
  if (!chosen) return null;

  return {
    antiphon: chosen.incipit,
    antiphonGabc: chosen.gabc || undefined,
    antiphonCandidates: candidates.length > 1 ? candidates : undefined,
    mode: chosen.mode,
    toneGabc: invitatoryToneByMode(chosen.mode)?.gabc,
  };
}



/**
 * The hymns filed under one `INDEX_HYM2.json` season code for one hour.
 *
 * Nothing here decides *which* section a day belongs to; that is
 * `hymnOccasionCodes` in `lib/liturgy/calendar-context.ts`, which knows the
 * calendar. This only reads the index.
 */
function hymnsUnder(seasonCode: string, hour: string, isFirstVespers: boolean = false): GabcCandidate[] {
  const validFilters = officeFilters(hour, isFirstVespers);
  return getHyms()
    .filter(e =>
      hymnSeasonMatches(e.seasonCode, seasonCode) &&
      officeMatches(e.officePart, validFilters)
    )
    .flatMap(hymnCandidate);
}

/** Every melody the OCO index gives a hymn, found by its own opening words, whatever its occasion. */
export function hymnsByWords(textLa: string): GabcCandidate[] {
  // Letters only, «j» as «i»: the scores write «Jesus», «jam», «I- ste».
  const letters = (t: string) => normalize(t).replace(/j/g, 'i').replace(/[^a-z]/g, '');
  const words = normalize(textLa.replace(/\([^)]*\)/g, '')).split(' ');
  if (words.length < 3) return [];
  const opening = letters(words.slice(0, 3).join(' '));
  const grego = getGrego();
  const indexed = getHyms()
    .filter(e => grego[e.gregobaseId]?.gabc && letters(gabcText(grego[e.gregobaseId].gabc)).startsWith(opening))
    .flatMap(hymnCandidate);
  if (indexed.length) return indexed;
  // Not in the OCO index: a Solesmes hymn score from GregoBase with the same words («O memoriále», «Beáte martyr»).
  solesmesHymns ??= Object.entries(grego)
    .filter(([, g]) => g.officePart === 'hy' && /^Solesmes/.test(g.version ?? '') && g.gabc)
    .map(([id, g]) => ({ id: Number(id), incipit: g.incipit ?? '', key: letters(gabcText(g.gabc)) }));
  return solesmesHymns.filter(h => h.key.startsWith(opening)).slice(0, 1).flatMap(h => hymnCandidate({
    incipit: h.incipit, normIncipit: normalize(h.incipit), incipitWords: [], gregobaseId: h.id, officePart: 'Hymnus', seasonCode: '',
  }));
}
let solesmesHymns: { id: number; incipit: string; key: string }[] | undefined;

function hymnCandidate(e: HymEntry): GabcCandidate[] {
  const g = getGrego()[e.gregobaseId];
  if (!g?.gabc) return [];
  // Use 'Hymn.' as the annotation label for hymns since gregobase cache
  // does not store mode; the annotation still appears in the rendered SVG.
  return [{
    incipit: e.incipit,
    text: fullHymnText(e.gregobaseId) || gabcText(g.gabc),
    gabc: withAnnotation(fullHymnScore(g.gabc, e.gregobaseId, getGrego()[hymnAmenSource(e.gregobaseId) || 0]?.gabc), e.incipit, 'Hymn.'),
    office: e.page ? `${e.officePart} (Liber Hymnarius p. ${e.page})` : e.officePart,
    occasion: e.seasonCode,
    source: 'gregobase',
    gbId: e.gregobaseId
  } satisfies GabcCandidate];
}

/**
 * The day's hymn, taken from the innermost section of the book that has one.
 *
 * `codes` is `hymnOccasionCodes(context, hour)` — this feast, else its common,
 * else the season, else the day of the psalter's hymn cycle — and the **first
 * code that answers wins outright**. Falling on through a section that already
 * has a hymn would put the ferial hymn beside the feast's and turn an answer
 * into a choice, which is the defect `sundayGospelAntiphonWeek` was written to
 * undo on the antiphon side.
 */
export function hymnByCodes(codes: string[], hour: string, isFirstVespers: boolean = false): GabcCandidate[] {
  for (const code of codes) {
    const found = hymnsUnder(code, hour, isFirstVespers);
    if (found.length) return found;
  }
  return [];
}

/**
 * Direct hymn lookup from INDEX_HYM2.json using a single OCO occasion code.
 *
 * This is what callers without a romcal context — the iBreviary route, which
 * builds its own from the scraped page — still get. It reaches the ferial
 * cycle and the dated feasts and nothing else: no common, no rank, and none of
 * the little hours, whose rows are keyed by rank rather than by weekday. The
 * offline route passes `hymnOccasionCodes` instead.
 */
export function hymnByOccasion(occasionCode: string, hour: string, isFirstVespers: boolean = false): GabcCandidate[] {
  let seasonCode = '';

  // 1. Ordinary Time: e.g. "1H4" -> "1.3H4"
  const mH = occasionCode.match(/^(\d)H(\d)$/);
  if (mH) {
    const week  = parseInt(mH[1]);
    const feria = parseInt(mH[2]);
    const pair  = week % 2 === 1 ? '1.3' : '2.4';
    seasonCode = `${pair}H${feria}`;
  }

  // 2. Advent: e.g. "1A2" or "A-17/12"
  // `includes('12')` used to stand for "17–24 December", and caught every
  // dated feast whose code contains those two digits — Christmas itself
  // ("25/12"), and 12 January, and 12 July — sending each of them to Advent.
  else if (occasionCode.startsWith('A-') || /^(1[789]|2[01234])\/12$/.test(occasionCode)) {
    seasonCode = 'Adv post 17/12';
  } else if (occasionCode.match(/^\dA\d$/)) {
    seasonCode = 'Adv ante 17/12';
  }

  // 3. Lent: e.g. "1Q2"
  else if (occasionCode.match(/^(\d)Q(\d)$/)) {
    const m = occasionCode.match(/^(\d)Q(\d)$/)!;
    const week = parseInt(m[1]);
    const feria = parseInt(m[2]);
    const offPart = hour.toLowerCase();

    if (feria === 1) {
      if (offPart.includes('laud')) {
        seasonCode = '1-5Q1';
      } else {
        seasonCode = 'Q1';
      }
    } else {
      if (offPart.includes('laud') || offPart.includes('read') || offPart.includes('matin')) {
        seasonCode = '0-5Q2-7';
      } else if (offPart.includes('vesp')) {
        seasonCode = '0-5Q2-6';
      } else if (offPart.includes('compl')) {
        seasonCode = week % 2 === 1 ? '1.3.5Q' : '2.4Q';
      } else {
        seasonCode = 'Q';
      }
    }
  }

  // 4. Easter: e.g. "1P2"
  else if (occasionCode.match(/^(\d)P(\d)$/)) {
    const m = occasionCode.match(/^(\d)P(\d)$/)!;
    const week = parseInt(m[1]);
    const feria = parseInt(m[2]);
    const offPart = hour.toLowerCase();

    if (feria === 1) {
      if (offPart.includes('laud') || offPart.includes('read') || offPart.includes('matin')) {
        seasonCode = 'P2-7 ante Asc';
      } else if (offPart.includes('vesp')) {
        seasonCode = 'P2-6 ante Asc';
      } else if (offPart.includes('compl')) {
        seasonCode = 'PC';
      } else {
        seasonCode = 'P';
      }
    } else {
      if (offPart.includes('compl')) {
        seasonCode = 'PC';
      } else if (offPart.includes('terce') || offPart.includes('sext') || offPart.includes('none')) {
        seasonCode = 'P';
      } else {
        seasonCode = 'P ante Asc';
      }
    }
  }

  // 5. Feast date code: e.g. "22/7" (day/month) — look up directly in INDEX_HYM2.json
  else if (/^\d+\/\d+$/.test(occasionCode)) {
    seasonCode = occasionCode; // Use as-is; INDEX_HYM2.json stores these directly
  }

  if (!seasonCode) return [];
  return hymnsUnder(seasonCode, hour, isFirstVespers);
}



// ── Public API ────────────────────────────────────────────────────────────────

export async function populateGabc(
  blocks: Block[],
  hour: string,
  occasionCode?: string | null,
  otWeekNum?: number | null,
  liturgicalYear?: 'a' | 'b' | 'c',
  ferialCode?: string | null,
  occasionOverride?: string | null,
  isSaturday: boolean = false,
  isFirstVespers: boolean = false,
  /**
   * The `IDX_INV.csv` codes to try for the invitatory, most specific first —
   * `invitatoryOccasionCodes(context)`. That index uses a code shape of its
   * own, so `occasionCode` reaches it on almost no day of the year; callers
   * that do not pass this get the old behaviour, which is that one code.
   */
  invitatoryCodes?: string[] | null,
  /**
   * The `INDEX_HYM2.json` codes to try for the hymn, most specific first —
   * `hymnOccasionCodes(context, hour)`. Callers that do not pass it get the
   * old behaviour, which is the single `occasionCode` and so no common, no
   * rank, and no little hour at all.
   */
  hymnCodes?: string[] | null,
  /**
   * The `IDX_ANT.csv` codes to try for the antiphons, most specific first —
   * `antiphonOccasionCodes(context, hour)`. Callers that do not pass it get
   * the single `occasionCode`, and so no common and no season.
   */
  antiphonCodes?: string[] | null
): Promise<Block[]> {

  let finalOccasion = occasionOverride || occasionCode;
  // A caller that supplies the chain has already folded any override into its
  // head — both routes do — so the chain is used as given. Only a caller with
  // no chain falls back on the override alone, and then on the one code.
  const antCodes = antiphonCodes?.length ? antiphonCodes
    : occasionOverride ? [occasionOverride]
    : finalOccasion ? [finalOccasion] : [];
  let ocoAntiphons = antCodes.length ? antsByCodes(antCodes, hour, isFirstVespers) : null;

  if (ocoAntiphons && ocoAntiphons.length > 0) {
    console.log(`[OCO] ${ocoAntiphons.length} antiphons for ${ocoAntiphons[0].occasion} (of ${antCodes.join(' → ')})`);
  } else if (antCodes.length) {
    console.log(`[OCO] ANT ✗ nothing under ${antCodes.join(' → ')}`);
  }

  // Update occasionCode to be the final resolved one so downstream functions (like hymnByOccasion) use it too
  occasionCode = finalOccasion;

  // ── The Sunday's Gospel-canticle antiphons ────────────────────────────────
  //
  // They belong to the Sunday, and to no other day. `otWeekNum` is the week of
  // Ordinary Time the day falls in, which every weekday of that week shares,
  // so reading it as leave to sing the Sunday's Magnificat antiphon handed the
  // whole week — and every feast inside it — last Sunday's antiphon in place of
  // its own. On 8 September the Nativity of the Blessed Virgin Mary sang the
  // twenty-third Sunday's *Si duo ex vobis* instead of *Gloriosae Virginis
  // Mariae*, and did so with the Sunday's label on it.
  //
  // The day is kept as its Sunday only when nothing displaced the psalter —
  // `finalOccasion` is still the ferial code — and that ferial code is the
  // Sunday's own, which "H1" is: the psalter counts feria 1 from Sunday.
  // Saturday Vespers reaches here already carrying the coming Sunday's week
  // and code, so first Vespers is included; an occasion named in the editor
  // has replaced `finalOccasion` and so answers for itself either way.
  const keepsTheSunday = !!ferialCode && finalOccasion === ferialCode && /H1$/.test(ferialCode);
  const sunCandidates = (keepsTheSunday && otWeekNum && liturgicalYear)
    ? sundayMagBenCandidates(otWeekNum, liturgicalYear, hour, isFirstVespers)
    : [];
  if (sunCandidates.length) {
    console.log(`[OCO] Sunday ${otWeekNum}D Year ${liturgicalYear?.toUpperCase()} → ${sunCandidates.length} Mag/Ben candidates`);
  } else if (otWeekNum && liturgicalYear) {
    console.log(`[OCO] Sunday ${otWeekNum}D antiphons not offered: ${finalOccasion ?? 'the day'} is not kept as that Sunday`);
  }

  // Identify the Gospel Canticle antiphon: the first antiphon block that comes
  // AFTER the "GOSPEL CANTICLE" / "MAGNIFICAT" / "BENEDICTUS" heading.
  let magBenBlockId: string | null = null;
  let foundCanticleHeading = false;
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'subheading') {
      const up = b.content.toUpperCase();
      if (up.includes('GOSPEL CANTICLE') || up.includes('CANTICLE OF MARY') ||
          up.includes('CANTICLE OF ZECHARIAH') || up.includes('MAGNIFICAT') ||
          up.includes('BENEDICTUS')) {
        foundCanticleHeading = true;
      }
    }
    if (foundCanticleHeading && b.type === 'antiphon' && !b.gabcScore) {
      magBenBlockId = b.id;
      break;
    }
  }
  // Fallback: last antiphon block
  if (!magBenBlockId) {
    const lastAnt = [...blocks].reverse().find(b => b.type === 'antiphon' && !b.gabcScore);
    if (lastAnt) magBenBlockId = lastAnt.id;
  }
  console.log(`[OCO] Mag/Ben block id: ${magBenBlockId ?? 'none'}`);

  // Split OCO antiphons into psalm-position entries (1,2,3) and the Mag/Ben (M or B).
  // ocoAntiphons already contains only the place-indexed antiphons via antsByOccasion();
  // the Mag/Ben fallback is handled separately via ocoMagBen.
  // Re-fetch OCO entries specifically for Mag/Ben/Nunc if available
  const ocoMagBen = antCodes.length ? magBenByCodes(antCodes, hour, isFirstVespers, liturgicalYear) : null;

  let antIdx = 0, hymIdx = 0;
  let ocoIdx = 0;
  const seenAntiphons: Record<string, { gabcScore?: string, gabcCandidates?: GabcCandidate[] }> = {};
  const seenInvitatories: Record<string, { gabcScore?: string, gabcCandidates?: GabcCandidate[] }> = {};

  return blocks.map(block => {
    if (block.type !== 'antiphon' && block.type !== 'hymn' && block.type !== 'invitatory-antiphon') return block;

    if (block.type === 'invitatory-antiphon') {
       const normText = block.content.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50);
       if (block.gabcScore) {
          seenInvitatories[normText] = { gabcScore: block.gabcScore, gabcCandidates: block.gabcCandidates };
          return block;
       }
       if (seenInvitatories[normText]) return { ...block, ...seenInvitatories[normText] };

       const codes = invitatoryCodes?.length ? invitatoryCodes
         : (occasionCode ? [occasionCode] : []);
       const cands = codes.length ? invByOccasion(codes) : [];
       if (cands.length > 0) {
          console.log(`[OCO] INV ${cands.length} candidate(s) for ${codes.join(' → ')}`);
       } else if (codes.length) {
          console.log(`[OCO] INV no antiphon for ${codes.join(' → ')}`);
       }



       const result = { ...block, gabcCandidates: cands.length > 0 ? cands : undefined };
       if (cands.length === 1) {
          result.gabcScore = cands[0].gabc;
          result.gabcCandidates = undefined;
       }
       seenInvitatories[normText] = { gabcScore: result.gabcScore, gabcCandidates: result.gabcCandidates };
       return result;
    }

    if (block.type === 'antiphon') {
      const isLastAnt = block.id === magBenBlockId;
      const normText = block.content.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50);
      const assignmentKey = block.place ? `place:${block.place}` : normText;

      if (block.gabcScore) {
        seenAntiphons[assignmentKey] = { gabcScore: block.gabcScore, gabcCandidates: block.gabcCandidates };
        return block;
      }

      // If we've already mapped this antiphon text earlier, reuse the same mapping!
      if (seenAntiphons[assignmentKey]) {
        console.log(`[OCO] ANT repeated, reusing mapping for "${normText}"`);
        return { ...block, ...seenAntiphons[assignmentKey] };
      }

      const cacheAndReturn = (newBlock: any) => {
        seenAntiphons[assignmentKey] = { gabcScore: newBlock.gabcScore, gabcCandidates: newBlock.gabcCandidates };
        return newBlock;
      };

      // ── Magnificat / Benedictus block ────────────────────────────────────
      //
      // The day's own antiphon comes first, and on any day but the Sunday it
      // is the only one offered. `magBenByCodes` reaches the Sunday's own
      // `23D` as well when the day *is* that Sunday, where it would offer one
      // of the three year-propers a second time with the year stripped off
      // its label; those rows are dropped in favour of the labelled ones.
      if (isLastAnt) {
        const own = (ocoMagBen ?? []).filter(c => !sunCandidates.some(s => s.occasion === c.occasion));
        // The Sunday's own comes first where the day is that Sunday, then the
        // day's own section. Both are sung, not merely offered: the Sunday's
        // used to be left as a candidate and nothing else, so the Gospel
        // canticle of every Sunday of Ordinary Time came through bare and
        // waited on the picker. What follows the one sung is carried so the
        // picker can still show the psalter's, and whatever the book allows
        // *ad libitum* beside it.
        const all = [...sunCandidates, ...own];
        if (all.length > 0) {
          // 189 of the Gospel-canticle rows name an antiphon the Ordo Cantus
          // Officii appoints but carry no notation for it, almost all of them
          // on the dated memorials this chain now reaches. The first row that
          // *has* music is the one sung — an *ad libitum* the book allows is a
          // better answer than silence — and where none has any the block is
          // left bare for the text match below rather than stamped with an
          // empty score. What it is never given is another day's antiphon.
          const sung = all.find(c => c.gabc);
          const where = sunCandidates.length ? 'Sunday' : 'of the day';
          if (sung) {
            console.log(`[OCO] Mag/Ben ${all.length} ${where}, singing "${sung.incipit.slice(0,40)}"`);
            return cacheAndReturn({
              ...block,
              gabcScore: sung.gabc,
              ...(all.length > 1 ? { gabcCandidates: all } : {}),
            });
          }
          console.log(`[OCO] Mag/Ben "${all[0].incipit.slice(0,40)}" ${where} is in OCO without notation`);
        }
        // Fall through to text-match if neither
      }

      // ── Psalm antiphons: OCO assignment using place metadata with sequential fallback ──────────
      if (ocoAntiphons && !isLastAnt) {
        if (block.place) {
          let candidates = ocoAntiphons.filter(e => e.place?.trim() === block.place ||
            (['compline', 'terce', 'sext', 'none'].includes(hour) && !e.place?.trim()));
          
          // Per-place fallback to psalter (ferialCode) if proper occasion lacks the antiphon
          if (candidates.length === 0 && ferialCode && ferialCode !== occasionCode) {
            const ferialAntiphons = antsByOccasion(ferialCode, hour, isFirstVespers);
            candidates = ferialAntiphons.filter(e => e.place?.trim() === block.place);
            if (candidates.length > 0) {
              console.log(`[OCO] ANT place ${block.place} not found in ${occasionCode}, falling back to ${ferialCode}`);
            }
          }

          // A row may name the antiphon the place is to have and carry no
          // notation for it — the common of Virgins does that with its third
          // at Vespers, *Mens mea*. Stamping the empty string as a score gave
          // the block a defined field that every reader then had to treat as
          // absent; leaving it bare lets the text match below try, and the
          // block keeps the words iBreviary printed either way. What the place
          // is never given is the antiphon of some other section that happens
          // to have music.
          const sung = candidates.filter(c => c.gabc);
          if (candidates.length && !sung.length) {
            console.log(`[OCO] ANT place ${block.place} "${candidates[0].incipit.slice(0,40)}" is in OCO without notation`);
          } else if (sung.length === 1) {
            antIdx++;
            console.log(`[OCO] ANT direct "${sung[0].incipit.slice(0,50)}" (place: ${block.place})`);
            return cacheAndReturn({ ...block, gabcScore: sung[0].gabc, gabcCandidates: undefined });
          } else if (sung.length > 1) {
            antIdx++;
            console.log(`[OCO] ANT ${sung.length} direct candidates for place ${block.place}`);
            return cacheAndReturn({ ...block, gabcCandidates: sung });
          }
          // place provided but no OCO match found — fall through to text-match
        } else {
          const candidate = ocoAntiphons[ocoIdx++];
          if (candidate) {
            antIdx++;
            console.log(`[OCO] ANT direct "${candidate.incipit.slice(0,50)}" (place: fallback)`);
            return cacheAndReturn({ ...block, gabcScore: candidate.gabc, gabcCandidates: undefined });
          }
        }
      }

      // ── No OCO match found ──────────────────────────────────────────────────
      // The dataset (IDX_ANT.csv) does not contain a specific antiphon for this place,
      // or we lack the occasion code. We strictly rely on the determinism of the OCO;
      // if it's not mapped, we return the text without hallucinating a fuzzy match.
      console.log(`[OCO] ANT ✗ missing from dataset for place ${block.place ?? 'unknown'}`);
      antIdx++;
      return cacheAndReturn(block);
    }

    if (block.type === 'hymn') {
      // ── Path 1: direct OCO lookup by occasion code (authoritative) ───────────
      // The OCO directly prescribes the hymn — do not fall back to fuzzy matching.
      if (hymnCodes?.length || occasionCode) {
        const ocoHymns = hymnCodes?.length
          ? hymnByCodes(hymnCodes, hour, isFirstVespers)
          : hymnByOccasion(occasionCode!, hour, isFirstVespers);
        if (ocoHymns.length === 1) {
          console.log(`[OCO] HYM direct "${ocoHymns[0].incipit.slice(0,40)}"`);
          return { ...block, gabcScore: ocoHymns[0].gabc, fullHymnText: ocoHymns[0].text, gabcCandidates: undefined };
        }
        if (ocoHymns.length > 1) {
          console.log(`[OCO] HYM ${ocoHymns.length} direct candidates`);
          return { ...block, gabcCandidates: ocoHymns };
        }
        // OCO prescribed a specific hymn but GABC not in cache — return text-only, no guessing
        console.log(`[OCO] HYM ✗ nothing under ${(hymnCodes ?? [occasionCode]).join(' → ')} — text only`);
        return block;
      }

      // ── Path 2: No occasion code ─────────────────────────────────────────────
      // We strictly rely on the determinism of the OCO.
      // If we don't have an occasion code, we return the text without a fuzzy match.
      console.log(`[OCO] HYM ✗ no occasion code to lookup hymn`);
      return block;
    }

    return block;
  });
}

let longResponsories: Map<string, { id: string; gabc: string; resp: string[]; verse: string[] }[]> | undefined;
const responsoryWords = (text: string) => normalize(text.replace(/[℟℣*]/g, ' ').replace(/V\//g, ' '))
  .replace(/j/g, 'i').split(/\s+/).filter(Boolean);
/** The responsory and its first verse, in words, from a printed text or a score's. */
function responsoryParts(text: string): { resp: string[]; verse: string[] } {
  const [resp, verse = ''] = text.split(/℣|V\/\.?/);
  return { resp: responsoryWords(resp), verse: responsoryWords(verse) };
}
const startsWith = (a: string[], b: string[]) => b.length > 0 && b.every((w, i) => a[i] === w);

/**
 * A long responsory of the Office of Readings in GregoBase, found by its words:
 * the score's responsory and first verse must open as the printed ones do, word
 * for word, or the one the other (most of these were newly set in 1971 and were
 * never sung: these are the old ones the book kept).
 */
export function longResponsoryByText(latinText: string): GabcCandidate | null {
  if (!longResponsories) {
    longResponsories = new Map();
    for (const [id, entry] of Object.entries(getGrego())) {
      if (entry.officePart !== 're' || !entry.gabc) continue;
      const parts = responsoryParts(gabcText(entry.gabc));
      if (parts.resp.length < 5) continue;
      const key = parts.resp.slice(0, 5).join(' ');
      (longResponsories.get(key) ?? longResponsories.set(key, []).get(key)!).push({ id, gabc: entry.gabc, ...parts });
    }
  }
  const printed = responsoryParts(latinText);
  if (printed.resp.length < 5 || !printed.verse.length) return null;
  const hit = (longResponsories.get(printed.resp.slice(0, 5).join(' ')) ?? []).find(c =>
    (startsWith(c.resp, printed.resp) || startsWith(printed.resp, c.resp)) &&
    (startsWith(c.verse, printed.verse) || startsWith(printed.verse, c.verse)));
  if (!hit) return null;
  const incipit = printed.resp.slice(0, 4).join(' ');
  return { incipit, gabc: withAnnotation(hit.gabc, incipit, ''), source: 'gregobase', gbId: Number(hit.id) };
}
