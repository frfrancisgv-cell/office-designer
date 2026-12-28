/**
 * A block's text as the PDF prints it, for the page on the screen: only the tags
 * that mean something in print, TeX's quotation marks, and the red signs.
 */
import { headingReference } from '@/lib/psalter-book/heading-reference';
import { areBriefPetitions, precesRuns } from '@/lib/psalter-book/intercessions';
import { runInLabel } from '@/lib/psalter-book/run-in-label';
import { tiedForWeb } from '@/lib/psalter-book/tied-spaces';

const KEPT =/^(?:b|strong|i|em|u|sup|sub|span)$/i;

/** The tags of pointing and emphasis, bare but for a class; whatever else is written there is dropped. */
export function safeHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n').replace(/<div[^>]*>/gi, '\n').replace(/<\/div>/gi, '')
    .replace(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>|<|>/gi, (tag, close: string | undefined, name: string | undefined, rest: string | undefined) => {
      if (!name) return tag === '<' ? '&lt;' : '&gt;';
      if (!KEPT.test(name)) return '';
      const named = !close && /\sclass="([\w -]*)"/i.exec(rest ?? '');
      return `<${close}${name.toLowerCase()}${named ? ` class="${named[1]}"` : ''}>`;
    });
}

/** Quotation marks as TeX prints them: a straight «"» that opens a quotation is «“», the rest «”»; «'» is «’». */
function quoted(part: string, before: string): string {
  part = part.replace(/``/g, '“').replace(/''/g, '”').replace(/`/g, '‘');
  return part.replace(/["']/g, (q, at: number) => {
    const last = (before + part.slice(0, at)).slice(-1);
    return q === "'" ? '’' : !last || /[\s(\[—–‘]/.test(last) ? '“' : '”';
  });
}

/**
 * Prose: ℣, ℟, the star and the flex in red, and no line broken where the PDF breaks none («Mt / 23, 37»).
 * Whom a stanza is for («[alt:For a pope:] You ruled…») is in red italics.
 */
export function proseHtml(text: string): string {
  let plain = '';
  return safeHtml(text.replace(/\[alt:([^\]]*)\]/g, '<i class="red-sign">$1</i>')).split(/(<[^>]*>)/).map((part) => {
    if (part.startsWith('<')) return part;
    part = quoted(part, plain);
    plain += part;
    return tiedForWeb(part.replace(/^([VR])\. /gm, (_, l: string) => (l === 'V' ? '℣. ' : '℟. ')))
      .replace(/[℣℟]\.?|[*†]/g, '<span class="red-sign">$&</span>');
  }).join('');
}

/** Prose whose lines are each a box of its own, to be hung where one is too long for a narrow column; a tag open over a line's end is opened again on the next. */
export function hungHtml(text: string): string {
  let open: string[] = [];
  return proseHtml(text).split('\n').map((line) => {
    const before = open.join('');
    for (const [tag, close] of line.matchAll(/<(\/?)[^>]*>/g)) open = close ? open.slice(0, -1) : [...open, tag];
    const after = open.map(tag => `</${/\w+/.exec(tag)![0]}>`).reverse().join('');
    return `<div class="hung-line">${before}${line.trim() ? line : '\u00a0'}${after}</div>`;
  }).join('');
}

/** A heading: set in capitals, its Scripture reference keeps its own letters, as in the PDF («SHORT READING (1 Sm 15, 22)»). */
export function headingHtml(text: string): string {
  const [title, reference] = headingReference(text) ?? [text, ''];
  return proseHtml(title) + (reference && `<span class="normal-case">${proseHtml(reference)}</span>`);
}

/**
 * Intercessions, the people's response in italics and «Vel:» in red, marked as lib/latex/book-renderer.ts
 * marks them; `proseHtml` then sets them. «Vel:» goes to the next line with the response it offers. So does
 * «(vel:» before a petition offered for another.
 */
export const precesText = (text: string): string => precesRuns(text)
  .map(run => (run.response ? `<i>${run.text}</i>` : run.text)).join('')
  .replace(/((?<![\p{L}(\[>])(?:Vel|Or):|(?<=\()(?:vel|or):)( ?)/gu, (_, or: string, space: string) => `<i class="red-sign">${or}</i>${space && '\u00a0'}`);

/**
 * Intercessions as `precesText` marks them, each its own. The shorter ones, a few words each («Guard the
 * Church.»), are `petitions`, for two columns under their introduction and response; of others all is `lead`.
 */
export function precesParts(text: string): { lead: string[]; petitions: string[] } {
  const all = precesText(text).split(/\n\s*\n/).map(part => part.trim()).filter(Boolean);
  const lead = areBriefPetitions(text) ? 2 : all.length;
  return { lead: all.slice(0, lead), petitions: all.slice(lead) };
}

/** An antiphon with its label run into it(«Pro virgine: Veniénte Sponso…»), the label in red italics; `proseHtml` then sets it. */
export const labelledText = (...of: Parameters<typeof runInLabel>): string | undefined => {
  const run = runInLabel(...of);
  return run && `<i class="red-sign">${run.label}</i> ${run.text}`;
};

/**
 * A pointed line with each word held together: a mark is a box of its own, and
 * the browser broke lines at it, inside words, which the PDF never does. The star
 * and the flex stay with the word before them, and so does a dash. (englishPsalter's `unbrokenWords`.)
 */
export function verseHtml(line: string): string {
  const html = safeHtml(line)
    .replace(/ *<(span class="lyps-star"|sup class="lyps-flex")>/g, '\u00a0<$1>')
    // Any other star or cross is red too, wherever it stands in the line, as in the PDF.
    .replace(/(<(span|sup) class="lyps-(?:star|flex)">[*†]<\/\2>)|( *)([*†])(?=(\s*$)?)/g,
      (_, done: string | undefined, _tag, space: string, sign: string, end: string | undefined) =>
        done ?? `${space || end !== undefined ? '\u00a0' : ''}<span class="red-sign">${sign}</span>`)
    .replace(/(?<=\S) +(?=—(?: |$))/g, '\u00a0');
  const words: string[] = [];
  let word = '', depth = 0, plain = '';
  for (let part of html.split(/(<[^>]*>)/)) {
    if (part.startsWith('<')) {
      depth += part.startsWith('</') ? -1 : 1;
      word += part;
      continue;
    }
    part = quoted(part, plain);
    plain += part;
    for (const piece of depth > 0 ? [part] : part.split(/( +)/)) {
      if (depth === 0 && /^ +$/.test(piece)) { if (word) words.push(word); words.push(piece); word = ''; }
      else word += piece;
    }
  }
  if (word) words.push(word);
  return words.map((w) => (/^ +$/.test(w) ? w : `<span class="whole-word">${w}</span>`)).join('');
}
