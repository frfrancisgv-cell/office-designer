/**
 * gabc-loaders.ts
 *
 * Responsible for reading and caching all OCO data files:
 *   IDX_ANT.csv      — psalm antiphons
 *   IDX_INV.csv      — invitatory antiphons
 *   IDX_RB.csv       — short responsories
 *   OCO/INDEX_HYM2.json — hymn metadata
 *   gregobase-cache.json — Gregorian chant GABC notation cache
 *
 * All data is loaded lazily on first access and cached in module-level variables.
 * Re-exported getters are the only public API; callers never touch the raw loaders.
 */

import * as fs from 'fs';
import * as path from 'path';
import { fixGabcLatinAccents } from '@/lib/psalter-book/latin-accent-fixes';
import hymnCompletions from '@/data/hymn-completions.json' with { type: 'json' };

/** Verified full texts for OCO recordings that transcribe only stanza one. */
export function fullHymnText(gbId: number): string | undefined {
  return (hymnCompletions as Record<string, { text: string }>)[String(gbId)]?.text;
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface AntEntry {
  incipit: string;
  text?: string;
  /** Exact cross-reference printed by OCO's antiphon index. */
  ocoReference?: string;
  indexedPlace?: string;
  normTitle: string;
  titleWords: string[];
  gabc: string;
  gbId: number;
  mode: string;
  office: string;
  occasion: string;
  place: string;   // e.g. "1", "2", "M", "Ma", "Ba", "M-I ad lib"
}

export interface HymEntry {
  incipit: string;
  normIncipit: string;
  incipitWords: string[];
  gregobaseId: number;
  officePart: string;
  seasonCode: string;
  page?: string;
}

export interface InvEntry {
  /** The `Title` column: a short label, e.g. "Regem martyrum 1". */
  incipit: string;
  normTitle: string;
  titleWords: string[];
  /** The `Text` column: the antiphon as it is sung. */
  text: string;
  gabc: string;
  gbId: number;
  mode: string;
  occasion: string;
}

export interface RbEntry {
  incipit: string;
  /** The words the index writes for it («Elegit eam Deus * Et præelegit eam. ℣ …»). */
  text?: string;
  gabc: string;
  mode: string;
  seasonCode: string;
}

export interface GregoCacheEntry {
  incipit: string;
  officePart: string;
  gabc: string;
  version?: string;
}

export type GregoCache = Record<string, GregoCacheEntry>;

// ── Normalisation ─────────────────────────────────────────────────────────────

/** Strip diacritics, expand Latin ligatures (æ/œ), lower-case, collapse whitespace, keep only alphanum+space. */
export function normalize(s: string): string {
  return s
    // A loose acute from the source («Æg´ypti») belongs to its letter, not a word break.
    .replace(/´/g, '')
    .replace(/[æÆǽǼ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toWords(n: string): string[] {
  return n.split(' ').filter(Boolean);
}

// ── CSV parser ────────────────────────────────────────────────────────────────

export function parseCsvLine(line: string): string[] {
  const cols: string[] = [];
  let inQ = false;
  let cur = '';
  for (const ch of line) {
    if (ch === '"') { inQ = !inQ; }
    else if (ch === ',' && !inQ) { cols.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  cols.push(cur.trim());
  return cols;
}

// ── Module caches ─────────────────────────────────────────────────────────────

let antCache: AntEntry[] | null = null;
let hymCache: HymEntry[] | null = null;
let invCache: InvEntry[] | null = null;
let gregoCache: GregoCache | null = null;
let rbCache: RbEntry[] | null = null;

// ── Loaders ───────────────────────────────────────────────────────────────────

function loadAntCsv(): AntEntry[] {
  const p = path.join(process.cwd(), 'IDX_ANT.csv');
  let text: string;
  try { text = fs.readFileSync(p, 'utf-8'); } catch { return []; }
  const out: AntEntry[] = [];
  let skip = false;
  for (const line of text.split('\n')) {
    if (!skip) { skip = true; continue; }
    if (!line.trim()) continue;
    const c = parseCsvLine(line);
    if (c.length < 8) continue;
    // Title(0) Text(1) Src(2) Mode(3) Melody(4) Src1(5) Src2(6) gabc(7) GB_ID(8) Occasion(9) Office(10) Place(11)
    const incipit  = c[0] || '';
    const gabc     = fixGabcLatinAccents(c[7] || '');
    const gbId     = parseInt(c[8] || '0', 10) || 0;
    const mode     = (c[3] || '').split('/')[0]; // «E/4*e», a choice of two tones (In cýmbalis): the first is sung
    const occasion = c[9] || '';
    const office   = c[10] || '';
    const place    = c[11] || '';
    if (!incipit) continue;
    const norm = normalize(incipit);
    out.push({ incipit, text: c[1] || '', normTitle: norm, titleWords: toWords(norm), gabc, gbId, mode, office, occasion, place });
  }
  // A blank CSV row is often a printed OCO cross-reference, not a missing
  // chant. Follow the index's target; do not search for a similar incipit.
  const bySlot = new Map(out.map(row => [`${row.occasion},${row.office},${row.place.trim()}`, row]));
  const references = new Map<string, string>();
  const indexPath = path.join(process.cwd(), 'OCO', 'INDEX_ANT2.tex');
  const index = fs.readFileSync(indexPath, 'utf-8');
  for (const match of index.matchAll(/\\ant_entry\{[^}]*\}\{([^}]*)\}\{([^}]*)\}\{([^}]*)\}\{A\[([^\]]*)\]\}/g)) {
    references.set(`${match[1]},${match[2]},${match[3].trim()}`, match[4]);
  }
  const resolve = (row: AntEntry, visited = new Set<string>()): void => {
    const slot = `${row.occasion},${row.office},${row.place.trim()}`;
    if (row.gabc || row.gbId || visited.has(slot)) return;
    visited.add(slot);
    const reference = references.get(slot);
    if (!reference || reference === slot) return;
    const target = bySlot.get(reference);
    if (!target) return;
    resolve(target, visited);
    row.ocoReference = reference;
    row.text = target.text;
    row.gabc = target.gabc;
    row.gbId = target.gbId;
    row.mode = target.mode;
  };
  out.forEach(row => resolve(row));
  // Pro Religiosis lists its First-Vespers Gospel alternatives as 1,
  // 1 ad lib and 1 pro religiosa. They are the Magnificat alternatives
  // printed without a psalmody section, not first-psalm antiphons.
  for (const row of out) if (row.occasion === 'Rel' && row.office === '1V' && /^1\b/.test(row.place)) {
    row.indexedPlace = row.place;
    row.place = row.place.replace(/^1/, 'M');
  }
  console.log(`[OCO] Loaded ${out.length} antiphon entries from IDX_ANT.csv`);
  return out;
}

/**
 * Hymns the index files under another hymn's GregoBase score, by incipit and
 * season code. Saturday II's First Vespers, «Rerum, Deus, fons ómnium», was
 * sung and printed as None's «Rerum, Deus, tenax vigor» (10403); Saint Mary
 * Magdalene's Lauds, «Auróra surgit lúcida», as Saint Benedict's «Auróra
 * surgit áurea» (10456). The right scores are in the cache.
 */
const HYMN_SCORE_CORRECTIONS: Record<string, number> = {
  'Rerum Deus fons|2.4H1': 4637,
  'Aurora surgit|22/7': 8747,
};

function loadHymJson(): HymEntry[] {
  const p = path.join(process.cwd(), 'OCO', 'INDEX_HYM2.json');
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf-8')) as Array<{
      incipit: string; season_code: string; office_part: string; grebobase_id: string; page?: string;
    }>;
    return raw.map(e => {
      const norm = normalize(e.incipit || '');
      return {
        incipit: e.incipit,
        normIncipit: norm,
        incipitWords: toWords(norm),
        gregobaseId: HYMN_SCORE_CORRECTIONS[`${e.incipit}|${e.season_code}`] ?? (parseInt(e.grebobase_id || '0', 10) || 0),
        officePart: e.office_part || '',
        // OCO/oco_sct.tex at the Conversion of St Paul assigns Doctor
        // egregie to 25 January. Both serialized indexes mistype it 25/3.
        seasonCode: e.incipit === 'Doctor egregie' && e.page === '469' ? '25/1' : e.season_code || '',
        page: e.page,
      };
    }).filter(e => e.gregobaseId > 0);
  } catch { return []; }
}

function loadInvCsv(): InvEntry[] {
  const p = path.join(process.cwd(), 'IDX_INV.csv');
  let text: string;
  try { text = fs.readFileSync(p, 'utf-8'); } catch { return []; }
  const out: InvEntry[] = [];
  let skip = false;
  for (const line of text.split('\n')) {
    if (!skip) { skip = true; continue; }
    if (!line.trim()) continue;
    const c = parseCsvLine(line);
    if (c.length < 9) continue;
    // Title(0) Text(1) Src(2) Mode(3) Melody(4) Src1(5) gabc(6) GB_ID(7) Occasion(8)
    let incipit    = c[0] || '';
    const text     = c[1] || '';
    const gabc     = fixGabcLatinAccents(c[6] || '');
    const gbId     = parseInt(c[7] || '0', 10) || 0;
    const mode     = c[3] || '';
    const occasion = c[8] || '';
    if (!incipit) continue;
    // Eleven Easter-season rows are titled "- cum alleluia": upstream's ditto
    // mark for "the row above, with alleluia". Taking `Title` for the antiphon,
    // as this used to, printed the literal string "- cum alleluia" wherever one
    // of them was chosen.
    //
    // Their own `Text` is written out in full, so it is the antiphon; the label
    // is rebuilt from its opening words rather than from the row above, because
    // the rows are not in the book's order — "PlM TP" is last in the file and
    // its neighbour is the Visitation.
    if (incipit.startsWith('-') && text) {
      incipit = text.split(/\s+/).slice(0, 4).join(' ').replace(/[.,:;]$/, '');
    }
    const norm = normalize(incipit);
    out.push({ incipit, normTitle: norm, titleWords: toWords(norm), text, gabc, gbId, mode, occasion });
  }
  console.log(`[OCO] Loaded ${out.length} invitatory entries from IDX_INV.csv`);
  return out;
}

function loadRbCsv(): RbEntry[] {
  const p = path.join(process.cwd(), 'IDX_RB.csv');
  try {
    const lines = fs.readFileSync(p, 'utf-8').split('\n');
    let skip = false;
    let previous = '';
    const out: RbEntry[] = [];
    for (const line of lines) {
      if (!skip) { skip = true; continue; }
      if (!line.trim()) continue;
      const c = parseCsvLine(line);
      if (c.length < 8) continue;
      // Title(0) Text(1) Src(2) Mode(3) Melody(4) Src1(5) Src2(6) gabc(7) GB_ID(8) Occasion(9) Office(10)
      // A blank title repeats the row above: the same responsory, filed under
      // another occasion («Elegit eam Deus» for one martyr, holy women, 21/1).
      // Its Eastertide form keeps the «... all.» that marks one.
      const inherited = previous.split('...')[0].trim();
      const incipit    = c[0] || (c[7] && inherited
        ? inherited + (/\*\s*Alleluia/i.test(c[1] || '') ? '... all.' : '') : '');
      if (c[0]) previous = c[0];
      const gabc       = fixGabcLatinAccents(c[7] || '');
      const mode       = c[3] || '';
      const seasonCode = `${c[9] || ''}|${c[10] || ''}`;
      if (incipit && gabc) out.push({ incipit, text: c[1] || '', gabc, mode, seasonCode });
    }
    console.log(`[OCO] Loaded ${out.length} responsory entries from IDX_RB.csv`);
    return out;
  } catch { return []; }
}

/** Misprints in GregoBase scores: [id, wrong, right]. The score's notes stand. */
export const GREGO_TEXT_FIXES: [string, string, string][] = [
  ['17960', '(c4)NN(g)vus', '(c4)No(g)vus'], // Novus athléta (St Dominic), Solesmes 1983
  ['17865', 'Chri,(h)ste,(i)', 'Chri(h)ste,(i)'], // Auctor salútis únice (Holy Saturday)
  ['8747', '6.(::)\n\n6. Da,(g)', '(::)\n\n6. Da,(g)'], // Auróra surgit lúcida (St Mary Magdalene): its last stanza numbered twice
  // Words GregoBase misspells under the notes, which the book prints and sings
  // as they are (the Liturgia Horarum prints them right): one letter each,
  // the notes unchanged. Elided vowels («mir' sibi», «Patr' et») are meant.
  ['17778', 'Sp(h)ri(g)tu(f)i', 'Spi(h)rí(g)tu(f)i'], // O memoriále mortis Dómini
  ['16123', 'mu(jk)ne(i)rá(ji)rum(h)', 'mu(jk)ne(i)rá(ji)runt(h)'], // Præclára custos vírginum
  ['16157', 'cár(ji)mi(hi)ni(i)', 'cár(ji)mi(hi)nis(i)'], // In plausu grati cárminis
  ['17750', 'flú(f)mie(ed)ne!(d)', 'flú(f)mi(ed)ne!(d)'], // En acétum, fel, arúndo
  ['17750', 'li(g)grum,(ge)', 'lig(g)num,(ge)'],
  ['12902', 'á(gh)bo(g)re,(g_f)', 'ár(gh)bo(g)re,(g_f)'], // Te sæculórum Príncipem
  ['15699', 'ab(d)cés(fg)sus', 'ab(d)scés(fg)sus'], // Lúminis fons, lux et orígo lucis
  ['16710', 'q()ǽ(g)su(f)mus.', 'quǽ(g)su(f)mus.'], // Ætérne lucis Cónditor
  ['10407', '\r\nque(e) tan(f)', '\r\nquæ(e) tan(f)'], // O Roma felix
  ['16213', 'Sac(ji)cto(h)', 'Sanc(ji)to(h)'], // Iesu, salvátor sǽculi
  ['4026', 'e(hg)ví(h!iwji)ce(hg)ras,', 'e(hg)ví(h!iwji)sce(hg)ras,'], // Martíne, par Apóstolis
  ['8827', 'ref(d)fens(c)', 'red(d)dens(c)'], // O castitátis sígnifer
  ['8829', 'Spe(g)vís(g)tis(f)', 'Spre(g)vís(g)tis(f)'], // Beáta cæli gáudia
  ['16057', 'rem(h)mí(g.)te(f.;)', 're(h)mít(g.)te(f.;)'], // Nóbilem Christi fámulam
  ['16770', 'po(h)o(hg)', 'pi(h)o(hg)'], // Certum tenéntes órdinem
  ['17737', 'fál(f)er(ed)et,(d)', 'fál(f)le(ed)ret,(d)'], // Pange, lingua, gloriósi prœ́lium
  ['17766', 'ób(f)ci(h)am;(g)', 'ób(f)vi(h)am;(g)'], // Celsæ salútis gáudia
  ['17688', 'ba(g)rán(e)thro im(f)', 'ba(g)rá(e)thro im(f)'], // Iam cæca vis mortálium
  ['17688', 'gén(h)gti(g)um;(f)', 'gén(h)ti(g)um;(f)'],
  ['17817', 'hó(f!gwhg)re(fe)a.(e.)', 'hór(f!gwhg)re(fe)a.(e.)'], // O vir beáte, Apóstolis
  ['9831', 'Na(ji)tu(h)', 'Na(ji)to(h)'], // Quæ caritátis fúlgidum (Mary, Mother of the Church)
  // Two words run together, and a letter lost.
  ['15763', '\r\ní(fh)gno(f)rum(fe)', '\r\npí(fh)gno(f)rum(fe)'], // Christe, splendor Patris
  ['16711', 'nec(ef)ma(e)li', 'nec(ef) ma(e)li'], // Dulce fit nobis
  ['17788', 'ne(h)la(g)ce(hi)rá(h)ri(g)', 'ne(h) la(g)ce(hi)rá(h)ri(g)'], // Salva, Redémptor
  ['16642', 'de(gh)Vír(h)gi(gh)ne,(h)', 'de(gh) Vír(h)gi(gh)ne,(h)'], // Festum celébre mártyris
  ['16676', 'que(gf)San(e.)cto(eh)', 'que(gf) San(e.)cto(eh)'], // Vírginis virgo
  ['15841', 'pra(g)te(f)rí(gh)bit', 'præ(g)te(f)rí(gh)bit'], // Amen dico vobis, quia non præteríbit
  // Spes, Christe, nostræ véniæ (Office for the Dead): each last stanza's rubric ran into its first word («defunctoSed»).
  ['15716', '6. Pro uno defunctoSed(e)', '<c>6.</c> <c><i>Pro uno defuncto:</i></c> S{e}d(e)'],
  ['15716', '6. Pro una defunctaSed(e)', '<c>6.</c> <c><i>Pro una defuncta:</i></c> S{e}d(e)'],
  ['15716', '6. Pro pluribusSed(e)', '<c>6.</c> <c><i>Pro pluribus:</i></c> S{e}d(e)'],
  ['15716', 'pa(hg) ti(g)', 'pa(hg)ti(g)'],
  ['9831', 'cor(ji)pi(h)', 'cor(ji) pi(h)'], // Quæ caritátis fúlgidum
  ['15660', 'ptæ1983(f.)', 'ptæ(f.)'], // Ut queant laxis
  ['15663', '\r\nu\r\n4.(::)', '\r\n4.(::)'], // O nimis felix, meritíque celsi
  ['4613', 'MO-(h)le', 'MO(h)le'], // Mole graváti críminum
  ['9111', 'I-(ff)ste', 'I(ff)ste'], // Iste Conféssor
  ['16186', 'ni(dc) um(cd)', 'ni(dc)um(cd)'], // Christe, cælórum habitátor
  ['15716', 'fra(g)res(fe)', 'fra(g)tres(fe)'],
  // Notes mistyped, at which Gregorio stops or which it leaves out (found by engraving every score, 25 December 2026):
  // a letter doubled, one beside it on the keyboard, or an accent. The same formulas in the other scores say what was meant.
  ['11426', 'ex(oh)', 'ex(ho)'], ['11556', 'ex(oh)', 'ex(ho)'], // Cantáte Dómino … novum
  ['14494', 'ri(xd)it', 'ri(cd)it'], // Ductus est Iesus
  ['10725', 'a(xixi)', 'a(ixi)'], // Illúmina, Dómine
  ['14437', '(g>Y)', '(g>)'], // Redemptiónem misit Dóminus
  ['14536', 'o(ui)', 'o(i)'], ['14610', 'o(ui)', 'o(i)'], // the Euouae of Dixi vobis iam and Nisi granum fruménti
  // Its last direction in English among the Latin, and after the double bar, where its ℣ hung past the staff (Christmas).
  ['3139', 'e...(f.) (::) as far as() V/.()', 'e...(f.) <i>usque ad</i>() V/.() (::)'],
  // The Euouae left without its notes, in seven of the edition of Verona: as the other antiphons of the mode and clef sing it.
  ['14662', 'E() u() o() u() a() e.()', 'E(h) u(h) o(g) u(f) a(gh) e.(g)'],
  ['14790', 'E() u() o() u() a() e.()', 'E(h) u(h) o(g) u(h) a(f) e.(e)'],
  ['14900', 'E() u() o() u() a() e.()', 'E(j) u(j) o(i) u(j) a(h) e.(g)'], ['14908', 'E() u() o() u() a() e.()', 'E(j) u(j) o(i) u(j) a(h) e.(g)'], ['14997', 'E() u() o() u() a() e.()', 'E(j) u(j) o(i) u(j) a(h) e.(g)'],
  ['14765', 'E() u() o() u() a() e.()', 'E(i) u(i) o(j) u(i) a(h) e.(gf)'], ['14941', 'E() u() o() u() a() e.()', 'E(i) u(i) o(j) u(i) a(h) e.(gf)'],
  ['16055', 'rit(gt)', 'rit(g)'], // Vidi portam
  ['16049', '(gt>)', '(g>)'], ['17983', '(gt>)', '(g>)'], // Zachǽe, festínans descénde
  ['9415', '(yhi)', '(hi)'], // Roráte cæli
  ['17858', 'GF3E', 'GFE'], // Recéssit pastor noster
  ['18025', 'lám(f-)', 'lám(f_)'], ['18025', 'pi(f-)', 'pi(f_)'], ['18025', 'vúl(f-)', 'vúl(f_)'],
  ['18025', 'lux(f-)', 'lux(f_)'], ['18025', 'ór(f-)', 'ór(f_)'], // Virgo prudéntum
  // Its third stanza counted «languóres» for four syllables, and left the last of the line without a note.
  ['15716', 'lan(f)gu(g)ó(h)res,(ih) pas(g)tor(fgwh) mí(hg)se(g)rens,(;)', 'lan(f)guó(g)res,(h) pas(ih)tor(g) mí(fgwh)se(hg)rens,(g) (;)'],
  // …and that last stanza, for several, sings them in the plural, as the Liturgia Horarum prints it.
  ['15716', 'dór(fgwh)mi(hg)unt,(g) (;) iam(g) te(i) be(ij)án(ji)te(hg) ví(fgwh)gi(hg)let(g) (,) ti(e)bí(f)que(gh) lau(g)des(fe) ré(fg)fe(gf)rat.', 'dór(fgwh)mi(hg)unt,(g) (;) iam(g) te(i) be(ij)án(ji)te(hg) ví(fgwh)gi(hg)lent(g) (,) ti(e)bí(f)que(gh) lau(g)des(fe) ré(fg)fe(gf)rant.'],
];

function loadGregoCache(): GregoCache {
  const p = path.join(process.cwd(), 'gregobase-cache.json');
  let cache: GregoCache;
  try { cache = JSON.parse(fs.readFileSync(p, 'utf-8')); }
  catch { console.warn('[OCO] gregobase-cache.json not found'); return {}; }
  for (const [id, wrong, right] of GREGO_TEXT_FIXES) {
    const entry = cache[id];
    if (entry?.gabc) entry.gabc = entry.gabc.replace(wrong, right);
  }
  // An episema typed «\\'» (Mole graváti críminum) and a note typed «í» (Sacris solémniis), which Gregorio does not know.
  for (const entry of Object.values(cache)) {
    if (entry?.gabc) entry.gabc = entry.gabc.replace(/\\'/g, "'").replace(/\(í\)/g, '(i)');
  }
  // A word broken before its last syllable, an empty note after the break («gemén sque», «Pa tre et»).
  for (const entry of Object.values(cache)) {
    if (entry?.gabc) entry.gabc = entry.gabc.replace(/(\p{L}\([^()]*\)) (?=(?:[st]\(\)qu|tre\(\) ))/gu, '$1');
  }
  // Words the chant prints with two accents («ví(j)dé(k)ret»).
  for (const entry of Object.values(cache)) {
    if (entry?.gabc) entry.gabc = fixGabcLatinAccents(entry.gabc);
  }
  return cache;
}

// ── Public getters (lazy-load + cache) ────────────────────────────────────────

export function getAnts(): AntEntry[]   { return antCache   ??= loadAntCsv(); }
export function getHyms(): HymEntry[]   { return hymCache   ??= loadHymJson(); }
export function getInvs(): InvEntry[]   { return invCache   ??= loadInvCsv(); }
export function getRbs(): RbEntry[]     { return rbCache    ??= loadRbCsv(); }
export function getGrego(): GregoCache  { return gregoCache ??= loadGregoCache(); }
