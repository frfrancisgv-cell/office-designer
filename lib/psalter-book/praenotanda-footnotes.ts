import type { RawLiturgiaLine, RawLiturgiaPage } from './catalog';

/**
 * The General Instruction's footnotes. In the source a note's call is a
 * superscript number set as a line of its own beside the text line it
 * belongs to, and the notes are smaller lines below the page's text. Calls are
 * set back into their text line as `[[fn:N]]`, and the notes are gathered by
 * number, so the notes no longer run into the text.
 */

export const FOOTNOTE_CALL = /\[\[fn:(\d+)\]\]/g;

export function stripFootnoteCalls(text: string): string {
  return text.replace(FOOTNOTE_CALL, '');
}

/** The note numbers a text calls, in order. */
export function footnoteCalls(text: string): string[] {
  return [...text.matchAll(FOOTNOTE_CALL)].map((m) => m[1]);
}

/** The Latin's calls, to stand at the end of its English where the English alone is printed and has none of its own. */
export function latinCallsForEnglish(block: { textLa: string; textEn: string }): string {
  return block.textEn.includes('[[fn:') ? '' : footnoteCalls(block.textLa).map((n) => `[[fn:${n}]]`).join('');
}

const NUMERIC = /^[\d\s]+$/;
const sameLine = (a: RawLiturgiaLine, b: RawLiturgiaLine) => Math.abs(a.top - b.top) <= 6;

function bodySize(lines: RawLiturgiaLine[]): number {
  const tally = new Map<number, number>();
  for (const l of lines) if (!NUMERIC.test(l.text.trim())) tally.set(l.size, (tally.get(l.size) ?? 0) + l.text.length);
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** Ends of words in `text`, as string indices. */
function wordEnds(text: string): number[] {
  const out: number[] = [];
  for (let i = 1; i <= text.length; i++) {
    if (/\S/.test(text[i - 1]) && (i === text.length || /\s/.test(text[i]))) out.push(i);
  }
  return out;
}

/** Sets each call into the text line at the end of the word it follows. */
export function placeCalls(line: RawLiturgiaLine, calls: RawLiturgiaLine[]): string {
  const text = line.text.replace(/\t/g, ' ');
  const ends = wordEnds(text).filter((end) => !(end === text.length && text.endsWith('-')));
  if (!ends.length) return text;
  const width = Math.max(1, line.x1 - line.x0);
  const indexAt = (x: number) => ((x - line.x0) / width) * text.length;
  const nearest = (x: number, after: number) => {
    const candidates = ends.filter((e) => e > after);
    if (!candidates.length) return ends[ends.length - 1];
    const target = indexAt(x);
    return candidates.reduce((best, e) => (Math.abs(e - target) < Math.abs(best - target) ? e : best));
  };

  const inserts: { at: number; num: string }[] = [];
  for (const call of calls) {
    const nums = call.text.trim().split(/\s+/);
    // The first number starts at the call's left edge and the last ends at
    // its right; those between follow the next punctuation, or the next word.
    const digitWidth = call.size * 0.5;
    const first = nearest(call.x0, -1);
    const lastX = call.x1 - nums[nums.length - 1].length * digitWidth;
    const last = nums.length > 1 ? nearest(lastX, first) : first;
    inserts.push({ at: first, num: nums[0] });
    let prev = first;
    for (const num of nums.slice(1, -1)) {
      const between = ends.filter((e) => e > prev && e < last);
      const punctuated = between.find((e) => /[,.;:»)]/.test(text[e - 1]));
      prev = punctuated ?? between[0] ?? prev;
      inserts.push({ at: prev, num });
    }
    if (nums.length > 1) inserts.push({ at: Math.max(last, prev), num: nums[nums.length - 1] });
  }
  let out = text;
  for (const { at, num } of [...inserts].sort((a, b) => b.at - a.at)) {
    // Where the source read a call as a stop after a semicolon or colon
    // («coagmentat;.»), the stop goes.
    const end = /[;:,]\.$/.test(out.slice(0, at)) ? at - 1 : at;
    out = `${out.slice(0, end)}[[fn:${num}]]${out.slice(at)}`;
  }
  return out;
}

/**
 * Takes the footnotes out of the pages: calls go into their text lines, and
 * the notes are returned by number. A note running over a page break is
 * continued from the next page's first unnumbered note line.
 */
export function extractFootnotes(pages: RawLiturgiaPage[]): { pages: RawLiturgiaPage[]; notes: Record<string, string> } {
  const notes: Record<string, string> = {};
  let lastNote: string | undefined;
  const outPages = pages.map((page) => {
    const size = bodySize(page.lines);
    if (!size) return page;
    const isBody = (l: RawLiturgiaLine) => l.size >= size - 1 && !NUMERIC.test(l.text.trim());
    const bodyBottom = Math.max(...page.lines.filter(isBody).map((l) => l.top));
    const numerals = page.lines.filter((l) => NUMERIC.test(l.text.trim()) && l.size < size * 0.7);
    const noteLines = page.lines.filter((l) => !NUMERIC.test(l.text.trim()) && l.size < size - 1 && l.top > bodyBottom);

    const callsFor = new Map<RawLiturgiaLine, RawLiturgiaLine[]>();
    const noteNumbers = new Map<RawLiturgiaLine, string>();
    for (const num of numerals) {
      const host = page.lines.find((l) => l !== num && !NUMERIC.test(l.text.trim()) && sameLine(l, num));
      if (!host) continue;
      if (isBody(host)) callsFor.set(host, [...(callsFor.get(host) ?? []), num]);
      else if (noteLines.includes(host)) noteNumbers.set(host, num.text.trim());
    }

    for (const line of noteLines.sort((a, b) => a.top - b.top)) {
      const text = line.text.replace(/\t/g, ' ').trim();
      const num = noteNumbers.get(line);
      if (num) {
        notes[num] = text;
        lastNote = num;
      } else if (lastNote) {
        const prev = notes[lastNote];
        notes[lastNote] = prev.endsWith('-') && /^[a-zæœ]/.test(text) ? prev.slice(0, -1) + text : `${prev} ${text}`;
      }
    }

    const lines = page.lines
      .filter((l) => !numerals.includes(l) && !noteLines.includes(l))
      .map((l) => (callsFor.has(l) ? { ...l, text: placeCalls(l, callsFor.get(l)!) } : l));
    return { ...page, lines };
  });
  return { pages: outPages, notes };
}

/** A note as this book prints it: no page of the source («infra, pp. 95-96»), «Lc 18, 1» spaced as the others. */
export function tidyFootnote(note: string): string {
  return note.replace(/(\binfra), pp\. 95-96/, '$1').replace(/^((?:Cf\. )?(?:[123] )?[A-Z][a-z]{1,4} \d+),(?=\d)/, '$1, ')
    .replace(/\bIdt 20\b/, 'Iud 20') // Jude 20, «in Spíritu Sancto orántes»: Judith has sixteen chapters.
    .replace(/(\d) - (?=\d+, )/g, '$1 — ') // «Heb 3, 7 - 4, 16»: from chapter to chapter a long dash, as in the readings.
    .replace(/(n\. 111)$/, '$1.').replace('. Pater ....', '. Pater…').replace('Pater ....', 'Pater…');
}

/** The Instruction's notes in a book in English alone. In a bilingual book they are printed once, as the source has them. */
const ENGLISH_NOTES: [RegExp, string][] = [
  [/CONC\. VAT\. II/g, 'Second Vatican Council'],
  [/Const\. de sacra Liturgia/g, 'Constitution on the Sacred Liturgy'],
  [/Const\. dogm\. [Dd]e Ecclesia/g, 'Dogmatic Constitution on the Church'],
  [/Const\. dogm\. de divina revelatione/g, 'Dogmatic Constitution on Divine Revelation'],
  [/Decr\. de presbyterorum ministerio et vita/g, 'Decree on the Ministry and Life of Priests'],
  [/Decr\. de pastorali episcoporum munere in Ecclesia/g, 'Decree on the Pastoral Office of Bishops in the Church'],
  [/Decr\. de accommodata renovatione vitæ religiosæ/g, 'Decree on the Renewal of Religious Life'],
  [/Decr\. de Institutione sacerdotali/g, 'Decree on Priestly Formation'],
  [/Decr\. de apostolatu laicorum/g, 'Decree on the Apostolate of the Laity'],
  [/Decr\. de activitate missionali Ecclesiæ/g, 'Decree on the Missionary Activity of the Church'],
  [/Declar\. de educatione christiana/g, 'Declaration on Christian Education'],
  [/PIUS XII, Litt\. Encycl\./g, 'Pius XII, Encyclical Letter'],
  [/PAULUS VI, Motu proprio,/g, 'Paul VI, Motu Proprio'],
  [/S\. CONGR\. RITUUM, Instr(?:uctio|\.)/g, 'Sacred Congregation of Rites, Instruction'],
  [/S\. AUGUSTINUS, Enarrat(?:iones|\.) in ps(?:alm)?\. 85/g, 'Saint Augustine, Expositions of the Psalms, 85'],
  [/S\. BENEDICTUS, Regula monasteriorum/g, 'Saint Benedict, Rule'],
  [/^Regula monasteriorum/g, 'Rule of Saint Benedict'],
  [/S\. BASILIUS M\., Regulæ fusius tractatæ, Resp\./g, 'Saint Basil the Great, Longer Rules, Response'],
  [/S\. BASILIUS M\./g, 'Saint Basil the Great'],
  [/S\. CYPRIANUS, De oratione dominica/g, 'Saint Cyprian, On the Lord’s Prayer'],
  [/CASSIANUS, De institutione cœnob\., lib\. 3, c\. 3/g, 'Cassian, Institutes, book 3, chap. 3'],
  [/PONTIFICALE ROMANUM, De ordinatione presbyterorum/g, 'Roman Pontifical, Ordination of Priests'],
  [/S\. AMBROSIUS, De officiis ministrorum/g, 'Saint Ambrose, On the Duties of Ministers'],
  [/Sermo Guelferbytanus/g, 'Guelferbytanus Sermon'],
  [/S\. GREGORIUS MAGNUS, Homilia 38 in Evangelia/g, 'Saint Gregory the Great, Homily 38 on the Gospels'],
  [/S\. VINCENTIUS LIRINENSIS/g, 'Saint Vincent of Lérins'],
  [/S\. BERNARDUS, Sermo 3 in vigilia Nativitatis 1/g, 'Saint Bernard, Sermon 3 for the Vigil of Christmas, 1'],
  [/\(edit\. 1879\)/g, '(1879 edition)'],
  [/^Sic ex\. gr\. S\. IOANNES CHRYSOSTOMUS, In Epist\. ad Tim\. I, Homilia 6/g, 'So, for example, Saint John Chrysostom, On the First Letter to Timothy, Homily 6'],
  [/Normæ universales de anno liturgico et de calendario/g, 'Universal Norms on the Liturgical Year and the Calendar'],
  [/Tabula dierum liturgicorum/g, 'Table of Liturgical Days'],
  [/quando Iesus « exsultavit Spiritu Sancto et dixit: “Confiteor tibi, Pater…”»/g, 'when Jesus “rejoiced in the Holy Spirit and said: ‘I give you thanks, Father…’”'],
  [/C\.I\.C\., cann\./g, 'Code of Canon Law, cann.'], [/C\.I\.C\., can\./g, 'Code of Canon Law, can.'],
  [/\b(\d+) nov\. (\d{4})/g, 'November $1, $2'], [/\b(\d+) sept\. (\d{4})/g, 'September $1, $2'],
  [/\b(\d+) iunii (\d{4})/g, 'June $1, $2'], [/\b(\d+) martii (\d{4})/g, 'March $1, $2'],
  [/\binfra\b/g, 'below'], [/\bsupra\b/g, 'above'], [/ et (?=\d|Decr)/g, ' and '], [/\bc\. (?=19)/g, 'chap. '],
  // «n.» is «no.» in English, as in the text of the Instruction.
  [/(?<![\p{L}.])nn\.(?=\s?\d)/gu, 'nos.'], [/(?<![\p{L}.])n\.(?=\s?\d)/gu, 'no.'],
  [/(\d) ss\./g, '$1ff.'], [/\bss\./g, 'ff.'], [/(\d) s\./g, '$1f.'], [/\bCf\. (?=C|c|S)/g, 'Cf. '], [/; Cf\./g, '; cf.'],
];
/** The books the notes abbreviate otherwise than the readings do. */
const NOTE_BOOKS: [RegExp, string][] = [[/\bAp (?=\d)/g, 'Apc '], [/\b1 Th (?=\d)/g, '1 Thess ']];

export function englishFootnote(note: string, citation: (cit: string) => string): string {
  const books = NOTE_BOOKS.reduce((t, [from, to]) => t.replace(from, to), note);
  return ENGLISH_NOTES.reduce((t, [from, to]) => t.replace(from, to), citation(books).replace(/^cf\./, 'Cf.'));
}
