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
