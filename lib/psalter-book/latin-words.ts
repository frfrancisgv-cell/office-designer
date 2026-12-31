import { getAllLiturgiaPages } from './catalog';

/**
 * Parts words the source's text extraction ran together
 * («fontemvitæchristianæefficiunt.EmensaenimsacræScripturæ»). The words are
 * found in a vocabulary of every word in the Liturgia Horarum: a run is split
 * only when it is not itself a word of the book and every part is one.
 */

const key = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const WORD = /[A-Za-zÀ-ÿæœÆŒǽ́]+/g;

let vocabulary: Map<string, number> | undefined;
function words(): Map<string, number> {
  if (vocabulary) return vocabulary;
  vocabulary = new Map();
  for (const page of getAllLiturgiaPages()) for (const line of page.lines) {
    // A line's first word may end a word hyphenated on the line before, and a
    // word before a line-end hyphen is half of one: neither is counted.
    const found = [...line.text.matchAll(WORD)].map((m) => m[0]);
    const counted = found.slice(1, /-\s*$/.test(line.text) ? -1 : undefined);
    for (const w of counted) {
      const k = key(w);
      vocabulary.set(k, (vocabulary.get(k) ?? 0) + 1);
    }
  }
  return vocabulary;
}

/**
 * The division of `run` into the fewest known words (then the commonest), or
 * null. At the start or end of a line, the first or last piece may be half of
 * a word hyphenated across lines («fon-|tem…», «…his-|torias»).
 */
function segment(run: string, fragmentFirst: boolean, fragmentLast: boolean): string[] | null {
  const vocab = words();
  const n = run.length;
  const best: ([number, number] | null)[] = Array(n + 1).fill(null);
  best[0] = [0, -1];
  for (let i = 1; i <= n; i++) {
    for (let j = Math.max(0, i - 24); j < i; j++) {
      if (!best[j]) continue;
      const raw = run.slice(j, i);
      const piece = key(raw);
      const freq = vocab.get(piece) ?? 0;
      const fragment = ((fragmentFirst && j === 0) || (fragmentLast && i === n)) && piece.length >= 2 && piece.length <= 6;
      // A rare word found only here («Emensa», «ædificemur») may stand
      // unknown, at a cost growing with its length — but not one that ends in
      // a common word, which is a word run on to it («Emensaenim»), nor one
      // with a capital inside («inRáphidim»).
      const unknown = !fragment && freq < 2 && piece.length >= 4 && piece.length <= 12
        && !endsInCommonWord(piece) && !/.[A-ZÆŒ]/.test(raw);
      // A short piece must be a common word, not a stray syllable («les», «ales», «tæ»).
      const tooRare = freq < (piece.length <= 2 ? 50 : piece.length <= 4 ? 10 : 2);
      if (!fragment && !unknown && (tooRare || (piece.length === 1 && !/^[aeo]$/.test(piece)))) continue;
      const score = best[j]![0] - 100
        // A line-edge fragment is taken as short as it can be («facere pos-»).
        + (unknown ? -20 * piece.length : fragment && freq < 2 ? -10 - 3 * piece.length : Math.log(freq))
        - (piece.length === 1 ? 60 : 0);
      if (!best[i] || score > best[i]![0]) best[i] = [score, j];
    }
  }
  if (!best[n]) return null;
  const parts: string[] = [];
  for (let i = n; i > 0; i = best[i]![1]) parts.unshift(run.slice(best[i]![1], i));
  return parts.length > 1 ? parts : null;
}

const FUNCTION_WORDS = /(?:in|et|ad|ut|ab|ex|de|ac|si|ne|an)$/;

function endsInCommonWord(piece: string): boolean {
  if (FUNCTION_WORDS.test(piece)) return true;
  const vocab = words();
  for (let k = 3; k <= piece.length - 3; k++) {
    if ((vocab.get(piece.slice(-k)) ?? 0) >= 50) return true;
  }
  return false;
}

/** A single word as long as a run-on: it was printed «in circum scriptí bilis». */
const LONG_WORDS = new Set(['incircumscriptibilis']);

/** Only an evident run-on is parted: an unknown word of 20 letters or more («Thessalonicénsibus» has 18), or one with a capital inside. */
function isRunOn(run: string): boolean {
  if ((words().get(key(run)) ?? 0) >= 3 || LONG_WORDS.has(key(run))) return false;
  return run.length >= 20 || /[a-zà-ÿæœǽ][A-ZÆŒ]/.test(run);
}

/**
 * A letter the extraction left in front of a capital, where the source has a
 * drop cap or a mark: «℟. kParadísi», «3 iMiserére», «℣.nAudivístis», «Ant. 2rRedemptiónem».
 */
const MARK_AFTER_SIGN = /((?:℣\.|℟\.|Ant\.|\d)\s*)[eiklnrsyz]{1,3}(?=[A-ZÁÉÍÓÚÝÆŒǼ][a-zà-ÿæœǽ])/g;
// «℣. k Dóminus»: a lone k, n, r or y, none of them a Latin word.
const MARK_SPACED = /((?:℣\.|℟\.|Ant\.|\d)\s*)[knry]\s(?=[A-ZÁÉÍÓÚÝÆŒǼ][a-zà-ÿæœǽ])/g;
const MARK_AT_START = /^(\s*)(?:(?:i{1,3}\s+)?[ikyz](?=[A-ZÁÉÍÓÚÝÆŒǼ][a-zà-ÿæœǽ])|i{1,3}\s+(?:i{1,2}(?=[a-zà-ÿæœǽ])|(?=[A-ZÁÉÍÓÚÝÆŒǼa-zà-ÿæœǽ]))|i(?=et\s+annuntiábunt))/;
// «púteum. iErant», «panem ». iConsénsit»: a reading's drop cap after a sentence.
const MARK_AFTER_SENTENCE = /([.!?»]\s+)[ik](?=[A-ZÁÉÍÓÚÝÆŒǼ][a-zà-ÿæœǽ])/g;

/** Drops those letters: after a versicle, response, antiphon or verse number, or a single one opening a line. */
export function dropMarkPlaceholders(text: string): string {
  return text.replace(MARK_AFTER_SIGN, '$1 ').replace(MARK_SPACED, '$1 ').replace(MARK_AT_START, '$1')
    .replace(MARK_AFTER_SENTENCE, '$1').replace(/\s+/g, ' ').trim();
}

const SCRIPTURE_RUN = /\b(Gn|Ex|Lv|Nm|Dt|Ps|Is|Ier|Ez|Dn|Mt|Mc|Lc|Io|Act|Rom|Cor|Gal|Eph|Phil|Col|Thess|Tim|Tit|Hebr|Iac|Pt|Apc)\s?(\d{1,3}),\s?(\d)/g;

/** The source's spacing placeholders («75.iiiiiMos»). */
export const SPACING_PLACEHOLDER = /(?<=\d\.|\s|^)i{3,}(?=[A-ZÆŒ])/g;

/**
 * Run-ons the vocabulary cannot part: «sapientiales» and «obscuritátibus»
 * occur nowhere else in the book, so they are read as other words plus stray
 * syllables, and «baptizatisunt» is too short to be taken for a run-on.
 */
const KNOWN_RUN_ONS: Record<string, string> = {
  sapientialesauthisto: 'sapientiales aut histo',
  baptizatisunt: 'baptizati sunt',
  'perobscuritátibusinvolútamortálitasquodtantumtené': 'per obscuritátibus involúta mortálitas quod tantum tené',
  'siónisibicréditæfidélis': 'siónis ibi créditæ fidélis',
  'murmurávitcontraMóysendicens': 'murmurávit contra Móysen dicens',
  'quaséxpulitDeusafáciepatrumnostró': 'quas éxpulit Deus a fácie patrum nostró',
  'idémquerécreanslaborántes': 'idémque récreans laborántes',
  // Each half of a word broken over the line, which is not taken for a run-on.
  'siónemgéntium': 'siónem géntium',
  'eórumipseportábit': 'eórum ipse portábit',
  'Curfecístinosexíre': 'Cur fecísti nos exíre',
  'etcumfór-': 'et cum fór-',
  // Run-ons of common words the vocabulary leaves whole.
  ubinonerat: 'ubi non erat',
  'pauca etsuper': 'pauca et super',
  invobis: 'in vobis',
  'Hæcdicit': 'Hæc dicit',
  utillud: 'ut illud',
  apudeos: 'apud eos',
  'Omniain mensúra': 'Omnia in mensúra',
  docenos: 'doce nos',
  'pópulumtuum': 'pópulum tuum',
  sicutmodo: 'sicut modo',
  'etaudívitme': 'et audívit me',
  Modoergo: 'Modo ergo',
  'appáruitin': 'appáruit in',
  'quómodostabit': 'quómodo stabit',
  etsapientia: 'et sapientia',
  'poténtiamtuam': 'poténtiam tuam',
  'etveni,': 'et veni,',
  'flúminade': 'flúmina de',
  istorursum: 'isto rursum',
  'Nonintroíbuntin': 'Non introíbunt in',
  'Etnunc súbveni': 'Et nunc súbveni',
  'esúriuntet': 'esúriunt et',
  'quæin corde': 'quæ in corde',
  necmali: 'nec mali',
  'tuædoctrínæ': 'tuæ doctrínæ',
  // A mark's placeholder «i» left on a word.
  'cogitatiónein nostram': 'cogitatiónem nostram',
  'iiNon abscóndi': 'Non abscóndi',
  'non solasi:': 'non solas:',
  'vitami...': 'vitam...',
};

/**
 * The text with some of its known run-ons put back as the source printed
 * them, each way they may have stood when a translation was keyed by it.
 */
export function rejoinKnownRunOns(text: string): string[] {
  let forms = [text];
  for (const [run, parted] of Object.entries(KNOWN_RUN_ONS)) {
    if (text.includes(parted) && forms.length < 16) forms = forms.flatMap((f) => [f, f.replace(parted, run)]);
  }
  return forms.slice(1);
}

export function partRunTogetherWords(text: string): string {
  const cleaned = Object.entries(KNOWN_RUN_ONS)
    .reduce((t, [run, parted]) => t.replace(run, parted), text)
    .replace(SPACING_PLACEHOLDER, ' ')
    // A Scripture reference run together: «Apc6,10,nul-» → «Apc 6, 10, nul-».
    .replace(SCRIPTURE_RUN, '$1 $2, $3').replace(/(\d),(?=[a-z]{2})/g, '$1, ')
    .replace(/(\d\.)\s+/g, '$1 ')
    // A sentence or clause run on to the next: «efficiunt.Emensa», «populo,ad».
    .replace(/(?<=[a-zà-ÿæœǽ]{3})([.;:,])(?=[A-Za-zÁÉÍÓÚÆŒæœ][a-zà-ÿæœǽ])/g, '$1 ');
  return cleaned.replace(WORD, (run, offset: number) => {
    const first = !/\S/.test(cleaned.slice(0, offset));
    const last = cleaned.slice(offset + run.length).startsWith('-');
    // Half a hyphenated word is not a run-on.
    if ((first || last) && !isRunOn(run)) return run;
    if (isRunOn(run)) return segment(run, first, last)?.join(' ') ?? run;
    return run;
  })
    // A reference that stood inside a run of words («exempligratiaApc6,10»)
    // is found only once the words are parted.
    .replace(SCRIPTURE_RUN, '$1 $2, $3')
    // Verses or sections listed without their spaces («Mt 28, 1-10.16-20»,
    // «Maccabæórum 2,1.15-28», «Sermo 159, 1.3-6»): the book writes «1-10. 16-20».
    .replace(/(\d)([.,])(?=\d)/g, '$1$2 ')
    // A number cited with its point doubled («infra n..161», Instruction ¶67).
    .replace(/\b(nn?)\.\.\s?(?=\d)/g, '$1. ');
}

/** Whether «, 575» at `offset` in a rubric is a page of the Liturgia Horarum, not a verse or a year. */
function isSourcePageRef(text: string, offset: number): boolean {
  const before = text.slice(Math.max(0, offset - 24), offset);
  if (/\b[1-3]?\s?[A-Z][a-z]{0,5}\.?\s\d{1,3}\s*$/.test(before)) return false;
  // A page of the book a reading's source cites, the whole text being that citation
  // («(Discorsi e Radiomessaggi, 11 mart. 1942: 3, 385-390)», «(Acta Sanctorum, Iunii, 5, 878)»).
  if (/^\s*\((?!p\.|ut\b|vel\b|vide\b|cf\.\s+p)[^()]*$/i.test(text.slice(0, offset))
    && !/\b(?:infra|supra|Communi|Common|Ordinari\w*|Appendi\w*|above|below)\b/i.test(text.slice(0, offset))) return false;
  // A patristic source's volume and column («PG 36, 514-523», «CCL 140, 129», «Opera omnia 5, 228»).
  if (/\b(PG|PL|PLS|PO|PS|CCL|CSEL|SCh|Funk|AAS|B\.A\.C\.|omnia|Scriptores)\s+\d{1,3}(?:\/\d)?\s*$/.test(before)) return false;
  // A year after a date («13 maii, 1917», «Mortuus est die 28 decembris, 1622»),
  // but a page after a day the rubric sends to («ut die 28 decembris, 379», «aut de die 22 augusti, 1158»).
  const MONTHS = 'ianuarii|februarii|martii|aprilis|maii|iunii|iulii|augusti|septembris|octobris|novembris|decembris';
  if (new RegExp(`(${MONTHS}|anno|annis)\\s*$`, 'i').test(before)
    && !new RegExp(`\\b(?:ut|sicut|e|ex|de|festo\\b[^;:]{0,40},)\\s+die\\s+\\d{1,2}\\s+(?:${MONTHS})\\s*$`, 'i').test(text.slice(Math.max(0, offset - 80), offset))) return false;
  // A list of years («persecutionibus annorum 1839, 1846 et 1866», «persecutions of 1839, 1846 and 1866»).
  if (/\b(?:anno|annis|annorum|annos|of|in|years?)\s+(?:1[0-9]\d\d,\s*)*1[0-9]\d\d\s*$/i.test(before)) return false;
  if (/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:\s+(?:and|or|to)\s+\d{1,2})?\s*$/.test(before)) return false; // «December 9 and 10, 1294»
  // A second year («ianuarii anni 389 vel 390», Gregory Nazianzen).
  if (/\b(?:anni|anno|annis|annorum|ianuarii|februarii|martii|aprilis|maii|iunii|iulii|augusti|septembris|octobris|novembris|decembris)\s+\d{3,4}\s*$/i.test(before)) return false;
  // A page of a book cited after its year or volume («Torino 1959, 4, 201», «AAS 92, 2000, 849», «(I, 226)»).
  if (/\b(?:1[5-9]|20)\d\d(?:,\s*\d{1,2})?\s*$/.test(before) || /\(\s*[IVX]+\s*$/.test(before)) return false;
  // A book's year, with its own pages after it («Madrid, 1935, pp. 18-19»).
  if (/^(?:,|\svel)\s*(?:1[5-9]|20)\d\d,\s*pp?\.\s*\d/.test(text.slice(offset))) return false;
  return true;
}

// A page or a run of pages («, 575», «, 329-331»), never a verse range («Ps 118, 105-112», kept by isSourcePageRef).
// Of two figures only where the words before it cite a page («supra, 35», «ut in Proprio, 73», «cf. tabella, 15»), and
// with no comma before it only in «ut indicatur 466-470, cum partibus propriis 494 ss.».
const SOURCE_PAGE_REF = /(,|\svel|(?<=\bindicatur|\bpropriis)(?=\s))\s*(\d{3,4}|(?<=\b(?:supra|Proprio|tabella),\s*)\d{2})(?:\s*[-–]\s*\d{3,4})?\b(?!\s*[-–]\s*\d)/g;

/**
 * Removes the Liturgia Horarum's page references from a rubric or cue
 * («psalmus 94 (95), 565», «ut in Appendice, 1727»): this book has its own
 * pages. A Scripture reference («Ps 118, 105») and a date («13 maii, 1917»,
 * and in the English «December 28, 1622») are kept.
 */
export function stripSourcePageRefs(text: string): string {
  return text.replace(SOURCE_PAGE_REF, (match, _lead: string, _n: string, offset: number) => isSourcePageRef(text, offset) ? '' : match);
}

/** A page of the Liturgia Horarum cited in a rubric, held until this book's page is known. */
// A hymn's page («HYMNUS Verbum salútis, 192») is marked «h»: it is cited as the
// page that prints the hymn, which may be after the one where its source page begins.
export const sourcePageMarker = (tome: number, page: number, hymn = false) => `⟦lh:${tome}:${page}${hymn ? 'h' : ''}⟧`;
/**
 * The part of a page a direction cites: «INTERCESSIONS from the Common of Holy Women (p. …)» is to name the page where the
 * intercessions are, not the one before it, where the Latin book's page begins. Marked i (intercessions), a (the psalms),
 * c (the collect) or b (the heading), each with an anchor of its own in the book.
 */
export const SOURCE_PARTS: [RegExp, string][] = [
  [/^(?:INTERCESSIONS|PRECES)\b/i, 'i'],
  [/^(?:Psalms|Psalmi|Psalmody|Psalmodia|Antiphons|Antiphonæ)(?!\p{L})/iu, 'a'],
  [/^(?:Collect|Oratio)\b/i, 'c'],
  // Compline ends, and its last antiphons stand, under the collect.
  [/^(?:Conclusion of the Hour|Conclusio Horæ|After Compline|Post Completorium)(?!\p{L})/iu, 'c'],
  [/^(?:Short reading|Lectio brevis)\b/i, 'l'],
];
/**
 * …and the directions that send to a day, a Common or an Hour as a whole: they name its heading (b), where the Latin page
 * may open with the end of what goes before («All as in the Ordinary», of Compline, sent to the end of Vespers, 29 December
 * 2026). Tried on the words before the page, after the parts above.
 */
const PSALMS_OF_A_WEEK = /(?<!\p{L})psalm(?:s|i|is)(?!\p{L})[^⟧;]*(?<!\p{L})(?:Week|hebd\.|hebdomadæ) [IV]+[^\p{L};]{0,3}(?:p\.\u00a0)?$/iu;
const SENDS_TO_A_HEADING = new RegExp([
  '(?:From the Common|De Commun)', '(?:[Ee]verything|[Oo]mnia|All as in)(?!\\p{L})', '(?:The rest|Cetera|Reliqua) (?:from|de)(?!\\p{L})',
  '(?:As on the feast|Ut in festo)', '(?:is celebrated as|ut) indica', '(?:from the memorial of|or from July|de memoria|de die \\d+ iulii)',
  '^\\s*(?:Canticles, as|Cantica, ut)', '(?:canticles are|adduntur cantica)',
].map((words) => `(?<!\\p{L})${words}`).join('|').replace('(?<!\\p{L})^', '^'), 'u');
export function citeParts(text: string): string {
  let clause = 0;
  let lastClause = 0;
  return text.replace(/((?<=[)⟧\p{Ll}])\.\s+(?=\p{Lu}\p{Ll}|(?![IVXL]+(?!\p{L}))\p{Lu}{3}))|⟦(lh:\d:\d+)h?⟧/gu, (match, stop: string | undefined, key: string, offset: number) => {
    if (stop) {
      clause = offset + match.length;
      // «p. ⟦…⟧», «pp. …» and «no. 5» end no sentence.
      if (/(?:^|[^\p{L}])(?:pp?|nos?|cf|n|ss)\.\s+$/iu.test(text.slice(0, clause))) clause = lastClause;
      lastClause = clause;
      return match;
    }
    const opening = text.slice(clause).replace(/<[^>]*>/g, '').trimStart();
    const before = text.slice(clause, offset);
    const part = SOURCE_PARTS.find(([words]) => words.test(opening))?.[1]
      ?? (PSALMS_OF_A_WEEK.test(before) ? 'a' : SENDS_TO_A_HEADING.test(before) && !match.endsWith('h⟧') ? 'b' : '');
    // (All of «HYMN Te Deum (p. …). Collect, as in the Proper (p. …)» was marked as a hymn's.)
    return part ? `⟦${key}${part}⟧` : match;
  });
}
/** A marker in a text (not global: for testing). */
export const SOURCE_PAGE_MARKER = /⟦lh:(\d):(\d+)(?:h(?::[a-z]+)?)?⟧/;
/**
 * A hymn's first two words, letters only: two hymns printed on one source page
 * («Ex more docti» and «Nunc tempus», Lent's Office of Readings) are cited apart.
 */
export const hymnSlug = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/j/g, 'i').replace(/^[^a-z]+/, '')
  .split(/[^a-z]+/).filter(Boolean).slice(0, 2).join('');

/**
 * The same references as markers for this book's pages: «ut in Appendice,
 * 1727» → «ut in Appendice, p. ⟦lh:3:1727⟧». Returns the pages it marked.
 */
export function markSourcePageRefs(text: string, tome: number): { text: string; pages: number[] } {
  const pages: number[] = [];
  const marked = text.replace(SOURCE_PAGE_REF, (match, lead: string, n: string, offset: number) => {
    if (!isSourcePageRef(text, offset)) return match;
    pages.push(Number(n));
    return `${lead.trim() === 'vel' ? ' vel' : lead} p.\u00a0${sourcePageMarker(tome, Number(n))}`;
  });
  return { text: marked, pages };
}

/**
 * The rubrics' citations of the Liturgia Horarum's pages, as this book's
 * pages: «p. ⟦lh:3:575⟧» is «p. 12». A page this book does not print is not
 * cited at all, and the words that cited it go with it.
 */
export function resolveSourcePages(text: string, sourcePages?: { pages: Record<string, number>; printed: Set<string>; keepRepeats?: boolean }): string {
  const DROP = '\u0000';
  const resolved = text.replace(/⟦(lh:\d:)(\d+)([hiaclb]?)(?::([a-z]+))?⟧/g, (_, tome: string, n: string, part: string, slug?: string) => {
    const key = `${tome}${n}`;
    // The Latin books are at times a page out themselves («HYMNUS Gáudium mundi, 1137», of a hymn on 1136): a hymn cited
    // by its words is looked for on the pages next to it too.
    const byWords = slug ? [0, -1, 1].map((d) => sourcePages?.pages[`${tome}${Number(n) + d}h:${slug}`]).find((p) => p !== undefined) : undefined;
    const page = byWords ?? (part ? sourcePages?.pages[`${key}${part}`] : undefined) ?? sourcePages?.pages[key];
    if (page !== undefined) return String(page);
    return sourcePages?.printed.has(key) ? '?' : DROP;
  });
  // A book without the Appendix is not to name it («Or another form of blessing, as at Mass (cf. Appendix).»),
  // nor one without the Table of Movable Celebrations that table: the words go with the page. The web page, which knows no pages at all, keeps them.
  const placed = !sourcePages ? resolved : resolved
    .replace(/\s*\(cf\. Appendix, p\.\u00a0\u0000\)/g, '')
    .replace(/\s*\(cf\. (?:Tabellam celebrationum mobilium|the Table of Movable Celebrations), p\.\u00a0\u0000\)/g, '')
    .replace(/, as (?:indicated )?in the Appendix \(p\.\u00a0\u0000\)/g, '')
    .replace(/, (?:ut|sicut) in Appendice, p\.\u00a0\u0000(?:, indicatur)?/g, '');
  return placed
    // An unprinted page in a list of pages goes alone («pp. ∅, 705, 729» → «pp. 705, 729»)…
    .replace(/\u0000,\s*(?=[\d?])/g, '')
    .replace(/(?<=[\d?]),\s*\u0000/g, '')
    // …and a citation of nothing but unprinted pages, with the words that made it.
    .replace(/(?:,\s*)?(?:\b(?:vel|et)\s+)?pp?\.\u00a0\u0000(?:,\s*\u0000)*/g, '')
    .replace(/,\s*\u0000/g, '')
    .replace(/\u0000/g, '')
    // «ut infra, p. 278 ss.» without its page is «ut infra.», not «ut infra ss.».
    .replace(/(?<=\p{L})\s+ss\.(?!\p{L})/gu, '.')
    // Two source pages printed on one page are cited once («pp. 1586, 1586»).
    // (Not where that would keep a chapter's pages from settling: see process.ts.)
    // Only in a page citation: «Est 14, 14» is a chapter and a verse.
    .replace(/\bpp\.\u00a0[\d?]+(?:,\s*[\d?]+)+/g, (m) => (sourcePages?.keepRepeats ? m
      : m.replace(/\b(\d+)((?:,\s*\1\b(?!\d))+)/g, '$1')))
    // One page left of several is «p.».
    .replace(/\bpp\.\u00a0([\d?]+)(?![\d?]|,\s*[\d?])/g, 'p.\u00a0$1')
    .replace(/\s*\(\s*\)/g, '')
    .replace(/,(\s*[.;:)])/g, '$1')
    // An abbreviation's point meets the sentence's («B. Maríæ V., 1088.» → «V.»).
    .replace(/(?<!\.)\.\.(?!\.)/g, '.');
}

