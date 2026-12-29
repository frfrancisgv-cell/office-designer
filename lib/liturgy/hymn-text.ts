import { gabcText } from './gabc-text';

function word(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/æ/gi, 'ae').replace(/œ/gi, 'oe').replace(/['’]/g, '').toLowerCase().replace(/j/g, 'i');
}

/** A hymn's first words, by which the book and its choirs name it: «Ad cenam Agni próvidi». */
export function hymnIncipit(textLa: string): string {
  const line = textLa.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  // As far as the comma, but never a bare «Rerum» or «Christe»: «Rerum, Deus, fons ómnium».
  const parts = line.replace(/^\d+\.\s*/, '').split(/(?=[,:;.!?])/);
  let incipit = parts.shift() ?? '';
  while (parts.length && incipit.trim().split(/\s+/).length < 3) incipit += parts.shift();
  return incipit.replace(/[\s,:;.!?]+$/, '').trim();
}

/**
 * A hymn's first line as it is cited, without the words that belong to the next line:
 * «God, creator of all things and ruler of the heavens, clothing» ends at «heavens».
 */
export function hymnCue(line: string): string {
  const parts = line.replace(/[\s,;:.]+$/, '').split(/(?=[,;:])/);
  const words = (t: string) => t.match(/[\p{L}\p{M}’']+/gu)?.length ?? 0;
  // Two words at most go in all («…, who, with»): «The sun, behold, slowly setting, sadly leaves» is not «The sun»,
  // and «Save us, Redeemer» is not «Save us».
  for (let left = 2; parts.length > 1 && words(parts[parts.length - 1]) <= left && words(parts.slice(0, -1).join('')) >= 3;) left -= words(parts.pop()!);
  return parts.join('');
}

/** The same word, or its variant spelling by a letter: the score's «Génitrix», the book's «Génetrix». */
function sameWord(a: string, b: string): boolean {
  const [x, y] = [word(a), word(b)];
  if (x === y) return true;
  if (Math.min(x.length, y.length) < 6 || Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (x[i] === y[i]) i += 1;
  let j = 0;
  while (j < Math.min(x.length, y.length) - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j += 1;
  return Math.max(x.length, y.length) - i - j === 1;
}

/** Keep every word not covered by the opening score, including the doxology. */
export function hymnTextAfterScore(text: string, gabc: string): string {
  const words = [...text.matchAll(/\p{L}[\p{L}\p{M}'’]*/gu)];
  const wordsOf = (score: string) => [...gabcText(score).matchAll(/\p{L}[\p{L}\p{M}'’]*/gu)];
  let sung = wordsOf(gabc);
  // A rubric over a stanza («For a man:», the Office for the Dead) is not in every text of the hymn.
  // Nor is the Amen after each of the stanzas so marked.
  if (sung.length > words.length) sung = wordsOf(gabc.replace(/<c><i>[^<]*<\/i><\/c>/g, '')).filter((m) => word(m[0]) !== 'amen');
  // An Amen sung after the last stanza but not written in the text.
  if (sung.length > 1 && word(sung.at(-1)![0]) === 'amen' && words.length && word(words.at(-1)![0]) !== 'amen') sung.pop();
  if (!words.length || !sung.length || sung.length > words.length) return text;
  // Two texts of one hymn differ by whole words; a letter in a word or two is spelling.
  const differing = sung.filter((match, i) => word(match[0]) !== word(words[i][0])).length;
  if (differing > 2 || !sung.every((match, i) => sameWord(match[0], words[i][0]))) return text;
  const last = words[sung.length - 1];
  return text.slice(last.index! + last[0].length).replace(/^[\s.,;:!*†—–-]+/, '').trim();
}

/** Detect an opening-stanza transcription, without requiring a closing Amen. */
export function isOpeningStanzaOnly(gabc: string): boolean {
  const text = gabcText(gabc);
  const bars = (gabc.match(/\(::\)/g) || []).length;
  return bars === 1 && !/\bAmen[.!]?\s*$/i.test(text);
}

/**
 * A hymn's text written without its stanzas («Splendor of the Father's glory…», sixteen lines running)
 * has them parted: as many as its score's double bars close, or as the other language has, where its
 * lines divide evenly among them. An Amen stays with the last.
 */
export function partStanzas(text: string, stanzas: number): string {
  const given = text.trim().split(/\n\s*\n/);
  if (given.length > 1) {
    // Two of them run together («Agnes beátæ»: stanzas of 4, 8, 4, 4 and 4 lines, and six in the score).
    if (given.length >= stanzas || /\[alt:/.test(text)) return text;
    const sizes = given.map((g) => g.split('\n').filter((l) => l.trim() && !/^\s*Amen[.!]?\s*$/i.test(l)).length);
    const each = sizes.reduce((sum, n) => sum + n, 0) / stanzas;
    if (each < 2 || sizes.some((n) => n % each)) return text;
    return given.map((g, k) => (sizes[k] > each ? partStanzas(g, sizes[k] / each) : g)).join('\n\n');
  }
  if (stanzas < 2) return text;
  const lines = text.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  const amen = /^Amen[.!]?$/i.test(lines.at(-1) ?? '') ? lines.pop() : undefined;
  // A score may close a stanza or two more than the text has (the last lines of «Dies iræ»).
  const count = [stanzas, stanzas - 1, stanzas - 2].find((n) => n > 1 && lines.length % n === 0 && lines.length / n >= 2);
  if (!count) return text;
  const each = lines.length / count;
  const parted = Array.from({ length: count }, (_, i) => lines.slice(i * each, (i + 1) * each).join('\n'));
  return parted.join('\n\n') + (amen ? `\n${amen}` : '');
}

/**
 * How many stanzas a hymn without a score has, where some were run together («Regális huius cúlminis»:
 * four lines, then eight): its shortest is the measure, where every other is so many times as long in
 * both languages. One of fewer than four lines measures nothing (a sequence's stanzas vary).
 */
export function stanzasByShortest(textLa: string, textEn: string): number {
  const sizes = (t: string) => t.trim().split(/\n\s*\n/)
    .map((g) => g.split('\n').filter((l) => l.trim() && !/^\s*Amen[.!]?\s*$/i.test(l)).length);
  const la = sizes(textLa);
  const each = Math.min(...la);
  if (la.length < 2 || each < 4 || la.some((n) => n % each) || la.join() !== sizes(textEn).join()) return la.length;
  return la.reduce((sum, n) => sum + n, 0) / each;
}

/** The stanzas a score gives, by its double bars; an Amen of its own is not one. */
export function scoreStanzas(gabc: string): number {
  return gabc.replace(/^[\s\S]*?%%/, '').split(/\(::\)/).filter((part) => {
    const words = gabcText(part).replace(/[^\p{L}]/gu, '');
    return words && !/^amen$/i.test(words);
  }).length;
}

/** A translation that numbers its stanzas («2. My prayers are not worthy…») has them parted instead, as every other does. */
export const unnumberedStanzas = (text: string): string => (/\n2\. /.test(text)
  // A stanza for one or another keeps whom it is for: «[alt:For a pope:] You ruled Peter's fold».
  ? text.trim().replace(/\n+(\[alt:[^\]]*\] *)?\d{1,2}\. */g, (_, whom?: string) => `\n\n${whom ? `${whom.trim()} ` : ''}`) : text);

/** Stanzas for one or another («6. Pro uno defuncto: …», «[alt:Pro papa:] 4. …») share a number. */
const ALTERNATIVE_STANZAS = /\[alt:|<alt>|Pro\s+(?:uno|una|pluribus|papa)\b/;

/**
 * A score's stanza numbers in one form and in their order: a few were written «2-», «4,», «+ 5.»
 * (printed as words, in black), or twice alike («5. Speculátor… 5. Deo Patri»).
 */
export function numberScoreStanzas(gabc: string, textLa = ''): string {
  gabc = gabc.replace(/\u2028/g, ' '); // a line separator, printed as an empty box
  const at = gabc.indexOf('%%');
  const head = at < 0 ? '' : gabc.slice(0, at + 2);
  // One stands before the bar that ends the stanza («…cón(g)se(f)qui.(e.) 4,(::) Qui»).
  const body = gabc.slice(head.length).replace(/(?<=\)\s*)(\d{1,2})[.,-]?\s*\(::\)\s*/g, '(::) $1. ');
  const marker = /(\([^()]*\))|(?:<c>\s*(\d{1,2})[.,-]?\s*<\/c>|(?<![\p{L}\d.<>\\{])(?:\+\s*)?(\d{1,2})[.,-]?(?=\s*[\p{L}{]))[ \t]*/gu;
  const numbers = [...body.matchAll(marker)].map((m) => m[2] ?? m[3]).filter(Boolean).map(Number);
  if (!numbers.length) {
    // Some twenty scores have no numbers. They are numbered as the rest where the text has the same stanzas
    // (the Salve Regina's double bars close its phrases, not stanzas).
    const stanzas = scoreStanzas(gabc);
    if (stanzas < 3 || partStanzas(partNumberedStanzas(textLa), stanzas).split(/\n\s*\n/).length !== stanzas) return gabc;
    let next = 2;
    return head + body.replace(/\(::\)\s*(?=\S)/g, (bar) => (next > stanzas ? bar : `${bar.trim()}\n<c>${next++}.</c> `));
  }
  const first = numbers[0] === 1 ? 1 : 2;
  const inOrder = !ALTERNATIVE_STANZAS.test(body) && numbers.length + first - 1 === scoreStanzas(gabc);
  let n = first;
  return head + body.replace(marker, (whole, notes: string | undefined, a?: string, b?: string) =>
    notes ?? (a || b ? `<c>${inOrder ? n++ : a ?? b}.</c> ` : whole));
}

/**
 * A hymn's text whose stanza numbers were left where its score or its source had them: at the end of
 * the stanza before («…cónsequi. 4,»), in the middle of a line («…gérimus. 2.Sit»), after a cross
 * («+ 5. O salutáris»). Each begins its own stanza.
 */
export function partNumberedStanzas(text: string): string {
  text = text.replace(/((?:^|\n|\])[ \t]*\d{1,2}\.)(?=\p{L})/gu, '$1 '); // «2.Isaías»
  if (/\[alt:/.test(text)) return text;
  let t = text.trim().replace(/(^|\n)[ \t]*\+[ \t]*(?=\d{1,2}\.)/g, '$1')
    .replace(/[ \t]+\d{1,2}[.,-]?[ \t]*(?=\n\s*\d{1,2}\.|$)/g, '')
    .replace(/[ \t]+(\d{1,2})[.,-]?[ \t]*\n\s*(?=[\p{L}«“‘])/gu, '\n\n$1. ')
    .replace(/(?<=[.,:;!?])[ \t]+(\d{1,2})\.[ \t]*(?=\p{Lu})/gu, '\n\n$1. ');
  if (/[^\n]\n[ \t]*\d{1,2}\. /.test(t)) t = t.replace(/\n\s*\n/g, '\n').replace(/\n[ \t]*(?=\d{1,2}\. )/g, '\n\n');
  // Saint Matthew's hymn has its first stanza twice (`withoutRepeatedStanza`).
  const stanzas = t.split(/\n\s*\n/);
  const first = stanzas[0].split('\n').map((l) => l.trim());
  const half = first.length / 2;
  if (half >= 2 && first.slice(0, half).join('\n') === first.slice(half).join('\n')) stanzas[0] = first.slice(0, half).join('\n');
  if (stanzas.length > 2 && stanzas[0].trim() === stanzas[1].trim()) stanzas.shift();
  t = stanzas.join('\n\n');
  const numbered = stanzas.filter((x) => /^\s*\d{1,2}\. /.test(x)).length;
  if (ALTERNATIVE_STANZAS.test(t) || numbered < stanzas.length - 1 || /^\s*\d/.test(stanzas[0])) return t;
  return stanzas.map((x, i) => (i ? x.replace(/^\s*\d{1,2}\. +/, `${i + 1}. `) : x)).join('\n\n');
}

/** A score that gives its first stanza twice over (Saint Matthew's «Præclára qua tu glória») gives it once. */
export function withoutRepeatedStanza(gabc: string): string {
  const parts = gabc.split('(::)');
  const words = (part: string) => gabcText(part.replace(/^[\s\S]*?%%/, '')).replace(/[^\p{L}]/gu, '').toLowerCase();
  if (parts.length < 4 || words(parts[0]).length < 20 || words(parts[0]) !== words(parts[1])) return gabc;
  return [parts[0], ...parts.slice(2)].join('(::)');
}

/** The sung syllables of a line of Latin verse: a final vowel (or «-um») before a vowel is elided. */
export function verseSyllables(line: string): number {
  const plain = line.replace(/\[alt:[^\]]*\]/g, '').normalize('NFD').replace(/(?!\u0308)\p{M}/gu, '').normalize('NFC').toLowerCase().replace(/æ|œ/g, 'e')
    .replace(/qu(?=[aeiouy])/g, 'q').replace(/ngu(?=[aeiou])/g, 'ng')
    .replace(/(?<=\P{L}|^)i(?=[aeou])/gu, 'j').replace(/(?<=[aeou])i(?=[aeou])/g, 'j').replace(/au/g, 'a');
  const words = plain.match(/\p{L}+/gu) ?? [];
  return words.reduce((n, word, i) => n + (word.match(/[aeiouyäëïöü]/g)?.length ?? 0)
    - (/[aeiouy]m?$/.test(word) && /^h?[aeiouy]/.test(words[i + 1] ?? '') ? 1 : 0), 0);
}

/** A verse of eight that the source breaks over two lines («coniúngat / cæli cívibus», the Common of Holy Women) is one again. */
function joinBrokenVerses(lines: string[]): string[] {
  const count = (l: string) => verseSyllables(l.replace(/\s*Amen\.?\s*$/, ''));
  const verses = lines.filter((l) => count(l) > 0);
  if (verses.filter((l) => count(l) === 8).length < verses.length / 2) return lines;
  // «coniúngat» is counted at four: its «iu» is a consonant's.
  return lines.reduce<string[]>((out, line) => {
    const above = out.at(-1);
    if (above && count(above) > 0 && count(above) < 6 && count(line) > 0 && [8, 9].includes(count(above) + count(line))) out[out.length - 1] = `${above.trimEnd()} ${line.trimStart()}`;
    else out.push(line);
    return out;
  }, []);
}

/**
 * A small word that belongs to the next, which ends no verse: where the last vowel is elided into it over the verse's
 * end the two count at fifteen, and it was left behind («Mole graváti críminum ad / te, regína», nine verses of five
 * hymns, 28 December 2026).
 */
const LEADS_ON = /(?<!\p{L})(?:ad|ab|et|in|ut|ac|ex|hac|quæ)$/iu;

/**
 * Two verses on one line («A Patre Unigénite Ad nos venis per Vírginem»), as the scores' phrases ran them
 * together: each on its own, as in most of the book's hymns and in the Liturgia Horarum. Only the
 * measures of short verses (8 and 8, 8 and 7, 6 and 6, the Sapphic's 11 and 5), and only where every line of the hymn keeps the measure.
 */
export function partVerses(text: string): string {
  const lines = joinBrokenVerses(text.split('\n'));
  const verse = lines.filter((l) => l.trim() && !/^\s*Amen\.?\s*$/.test(l)).map((l) => verseSyllables(l.replace(/\s*Amen\.?\s*$/, '')));
  if (verse.length < 2) return text;
  text = lines.join('\n');
  // The count misses a verse by one or two (a hiatus, a diaeresis, «iu» for «ju»); most must have the measure exactly.
  let slack = 2;
  const near = (n: number, ...want: number[]) => want.some((w) => n - w <= 1 && w - n <= (w === 16 || w === 15 ? slack : 1));
  const measure = (...want: number[]) => verse.every((n) => near(n, ...want)) && verse.filter((n) => want.includes(n)).length >= verse.length / 2;
  const [short, whole] = verse.length % 3 === 0 && verse.every((n, i) => near(n, i % 3 === 2 ? 12 : 6)) ? [6, 12]
    : verse.length % 3 === 0 && verse.every((n, i) => near(n, i % 3 === 2 ? 16 : 11)) ? [11, 16]
    : ((slack = 4), measure(8, 16)) ? [8, 16]
    : measure(7, 8, 15) ? [8, 15] : [0, 0];
  if (!short || !verse.some((n) => near(n, whole))) return text;
  const rest = (half: string) => half.replace(/\s*Amen\.?\s*$/, '');
  return lines.map((line) => {
    if (!near(verseSyllables(line.replace(/\s*Amen\.?\s*$/, '')), whole)) return line;
    // A cæsura the count misses by one (a hiatus, a diaeresis: «Iesu, auctor») is still found, at a capital or a comma first.
    // (Never between a guillemet and its words: «Hosánna David fílio / » claris».)
    const cuts = [...line.matchAll(/(?<!«) (?!»)/g)].map((m) => ({ at: m.index, off: Math.abs(verseSyllables(line.slice(0, m.index)) - short) + Math.abs(verseSyllables(rest(line.slice(m.index))) - (whole - short))
      + (/^ \p{Lu}/u.test(line.slice(m.index)) ? -0.5 : 0) + (/[,;:.!?]$/.test(line.slice(0, m.index)) ? -0.25 : 0) + (LEADS_ON.test(line.slice(0, m.index)) ? 3 : 0) }))
      .filter((c) => c.off <= 4).sort((a, b) => a.off - b.off);
    return cuts.length ? `${line.slice(0, cuts[0].at)}\n${line.slice(cuts[0].at + 1)}` : line;
  }).join('\n');
}
