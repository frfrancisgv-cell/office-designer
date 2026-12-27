/** The books of Scripture as the references shorten them, in Latin and English. */
const CITED_BOOKS = 'Gn|Ex|Lv|Nm|Dt|Jos|Jgs|Iudc|Ru|Sm|Kgs|Reg|Chr|Par|Ezr|Neh|Tb|Jdt|Idt|Est|Mc|Mac|Mach|Jb|Iob|Ps|Prv|Eccl|Sg|Ct|Wis|Sap|Sir|Is|Jer|Ier|Lam|Bar|Ez|Dn|Hos|Os|Jl|Am|Jon|Ion|Mi|Hb|Hab|Zep|Soph|Hg|Zec|Zac|Mal|Mt|Mk|Lk|Lc|Jn|Io|Acts|Act|Rom|Cor|Gal|Eph|Phil|Philp|Col|Thes|Thess|Tm|Tim|Ti|Tit|Heb|Hebr|Jas|Iac|Pt|Petr|Rv|Apc';

/**
 * Spaces at which no line is broken, in the PDF and on the page: a break there left a number, a month or a
 * verse at the start of a line, away from the word it belongs to.
 */
export function tieSpaces(text: string): string {
  return text
    // Dots that stand for words left out («Pater noster ...») stay with the
    // word before them, never alone on a line.
    .replace(/(\S) (\.{3,}|…)/g, '$1\u00a0$2')
    // A reference's range («24, 1 — 25, 4») may break after its dash, never before.
    .replace(/(\d) — (?=\d)/g, '$1\u00a0— ')
    // Nor is a day parted from its month («He died on January / 1, 379»; «die 1 / ianuárii»).
    .replace(/(?<=(?<!\p{L})(?:January|February|March|April|May|June|July|August|September|October|November|December)) (?=\d{1,2}(?!\d))/gu, '\u00a0')
    .replace(/(?<=(?<!\d)\d{1,2}) (?=(?:ianu[aá]rii|febru[aá]rii|m[aá]rtii|apr[ií]lis|maii|i[uú]nii|i[uú]lii|aug[uú]sti|sept[eé]mbris|oct[oó]bris|nov[eé]mbris|dec[eé]mbris)(?!\p{L}))/giu, '\u00a0')
    // …as a day's title has them («17 / December»).
    .replace(/(?<=(?<!\d)\d{1,2}) (?=(?:January|February|March|April|May|June|July|August|September|October|November|December)(?!\p{L}))/gu, '\u00a0')
    // …and of two days joined, the second goes with its «and» («between December 9 and / 10, 1294»).
    .replace(/(?<=(?:January|February|March|April|May|June|July|August|September|October|November|December)[ \u00a0]\d{1,2} (?:and|or|to)) (?=\d{1,2}(?!\d))/gu, '\u00a0')
    .replace(/(?<=(?<!\d)\d{1,2} (?:and|or|to|et|vel|ad)) (?=\d{1,2}[ \u00a0](?:January|February|March|April|May|June|July|August|September|October|November|December|\p{Ll}+(?:arii|árii|bris|ílis|ilis|ii|ptis|ústi|usti)\b))/gu, '\u00a0')
    // The place of a name: «et Epíscopo nostro / N.,» (the petition for the Pope and the bishop).
    .replace(/(?<=[\p{L})]) (?=N\.(?![\p{L}\d]))/gu, '\u00a0')
    // Nor a number from the word that counts it («Sacrosanctum Concilium, no. / 116», «Opere, pp. / 200»), nor, out of brackets
    // too, a book from its chapter («in the shorter form: Mt / 1, 18-25»).
    .replace(/(?<=(?<!\p{L})(?:[Nn]os?|nn?|pp?|[Cc]ol|[Vv]ol|[Cc]h|[Cc]ap)\.) (?=\d)/gu, '\u00a0')
    .replace(new RegExp(`(?<=(?<!\\p{L})(?:${CITED_BOOKS})) (?=\\d{1,3},[ \u00a0]?\\d)`, 'gu'), '\u00a0')
    // …nor between chapter and verse («Wisdom 1, / 1-15»).
    // Nor is a book parted from its chapter: «under her wings (Mt / 23, 37)».
    .replace(/(?<=\((?:[Cc]f\. )?(?:[1-3] )?\p{Lu}\p{Ll}{0,5}) (?=\d)/gu, '\u00a0').replace(/(?<=\((?:[Cc]f\. )?[1-3]) (?=\p{Lu}\p{Ll}{1,5}\u00a0\d)/gu, '\u00a0')
    .replace(/(?<=[\p{L}—;][ \u00a0]\d{1,3}),? (?=\d)/gu, (m) => (m === ', ' ? ',\u00a0' : m));
}

/** A text for the web page, which has no TeX to keep its signs with their words: the rules above, and a guillemet, ℣, ℟ and *. */
export function tiedForWeb(text: string): string {
  return tieSpaces(text)
    .replace(/« +/g, '«\u00a0').replace(/ +»/g, '\u00a0»')
    .replace(/([℣℟]\.) (?=\S)/g, '$1\u00a0')
    // A responsory's star stands before the words sung again («* In manus tuas»), any other after its own.
    .replace(/(?<=\S) \* (?=\S)/g, ' *\u00a0').replace(/ (?=[*†](?:\n|$))/g, '\u00a0');
}
