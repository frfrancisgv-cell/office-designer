/**
 * An office of the editor as the psalter book's blocks and settings: what the
 * PDF (lib/latex/renderer.ts) and the page on the screen (components/BookView.tsx)
 * are both made from, so that the two show the same thing.
 */
import { textIsSung } from '@/lib/psalter-book/sung-text';
import type { Block, OfficeSettings } from '@/lib/types';
import type { AreaLanguageMode, BookSection, PsalterBlock, PsalterBlockType, PsalterBookSettings } from '@/lib/psalter-book/types';
import { DEFAULT_PSALTER_SETTINGS } from '@/lib/psalter-book/types';
import { marginsOf, paperOf } from '@/lib/office-settings';
import { antiphonText } from '@/lib/liturgy/gabc-text';
import { TRANSLATED_TYPES, isSuppressedAttribution, nameElements } from '@/lib/blocks';

// ---------------------------------------------------------------------------
// Uploaded score images
// ---------------------------------------------------------------------------

/**
 * Image types both a browser and lualatex's graphicx can handle.
 * SVG and WebP are deliberately absent: a browser shows them happily, so an
 * upload can look fine in the editor and be unusable in the PDF. Those are
 * reported rather than silently dropped.
 */
const LATEX_IMAGE_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'application/pdf': 'pdf',
};

/**
 * Register a block's uploaded score image as a file to be written alongside
 * the .tex, returning the filename to \\includegraphics.
 *
 * Returns null when the data URI is malformed or of a type lualatex cannot
 * read; the caller then leaves a visible note in the document instead of
 * omitting the score in silence, which is what happened before uploaded
 * images were handled here at all.
 */
function registerImage(
  dataUri: string,
  index: number,
  imageFiles: Record<string, string>,
): string | null {
  // [\s\S] rather than the /s flag: the tsconfig target is ES2017.
  const m = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUri.trim());
  if (!m) return null;
  const ext = LATEX_IMAGE_EXT[m[1].toLowerCase()];
  if (!ext) return null;

  const filename = `score-${index}.${ext}`;
  imageFiles[filename] = m[2];
  return filename;
}

// ---------------------------------------------------------------------------
// The office as the book's blocks
// ---------------------------------------------------------------------------

/** The book asks for a language by the area a text belongs to; here every block says its own. */
const MODES = { en: 'en', la: 'la', both: 'bilingual-side-by-side' } as const satisfies Record<string, AreaLanguageMode>;
type Language = keyof typeof MODES;
const area = (language: Language) => `office-${language}` as unknown as PsalterBlock['area'];

/** Where a page break or an uploaded score goes: the book's renderer sets this word, and it is then put in its place. */
export const RAW = 'OFFICERAW';

const HOUR = /^(?:lauds|vespers|(?:first|second|i|ii) vespers|compline|matins|office of readings|terce|sext|none|daytime prayer|midmorning prayer|midday prayer|midafternoon prayer|(?:morning|evening|night) prayer|ad (?:laudes|(?:i |ii )?vesperas|completorium|tertiam|sextam|nonam|officium lectionis))\b/i;

/** The book's name for each kind of text. */
const BOOK_KIND = {
  versicle: 'versicle', reading: 'reading', responsory: 'responsory', intercessions: 'preces', prayer: 'collect', text: 'versicle',
} as const satisfies Partial<Record<Block['type'], PsalterBlockType>>;

/** Styles pasted or set by the editor as spans, in the tags the book's renderer reads. */
const plainTags = (html: string): string => html
  .replace(/^V\.\s/gm, '℣. ').replace(/^R\.\s/gm, '℟. ')
  .replace(/<span[^>]*style="[^"]*font-weight:\s*(?:bold|700)[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<b>$1</b>')
  .replace(/<span[^>]*style="[^"]*font-style:\s*italic[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<i>$1</i>')
  .replace(/<span[^>]*style="[^"]*text-decoration:\s*underline[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<u>$1</u>');

const words = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** The sign «+» in «Lord, + open my lips», and a versicle's «—», are left as typed; its Latin is known by its letters. */
const looksLatin = (html: string) => /[æœǽáéíóúý]/i.test(words(html));

export const ANTIPHON_LABEL = /^\s*(?:<[^>]+>\s*)*Ant\.?\s*(\d+)?\.?(?:\s*<\/[^>]+>)*\s*/i;
/** An antiphon's words on one line, without the star of its intonation. */
const spokenAntiphon = (score: string) => antiphonText(score).replace(/\s*\*\s*/g, ' ').replace(/\s+/g, ' ');
/** «Ier 30, 21a. 22» over a reading. */
const REFERENCE = /^(?:[1-4]\s?|I{1,3}\s)?\p{Lu}[\p{L}.]{0,16}\s+\d+[\d\s,.:;abc–—-]*$/u;

export interface Converted {
  blocks: PsalterBlock[]; title: string; raws: string[];
  /** For each of `blocks`, the block of the editor it comes from. */
  sources: string[];
  /** The antiphons said again after their psalm, with their notes or without. */
  repeats: string[];
}

export function toBookBlocks(office: Block[], settings: OfficeSettings, imageFiles: Record<string, string>): Converted {
  // An office shared before its elements were named is named here.
  let blocks = nameElements(office);
  const out: PsalterBlock[] = [];
  const raws: string[] = [];
  const sources: string[] = [];
  const repeats: string[] = [];
  let source = '';
  const add = (type: PsalterBlockType, language: Language, text: { en?: string; la?: string }, more: Partial<PsalterBlock> = {}) => {
    sources.push(source);
    out.push({
      id: `b${out.length}`, sectionId: 'office', type, area: area(language), hourKey: 'general',
      textEn: text.en ?? '', textLa: text.la ?? '', enSource: 'override', ...more,
    });
  };
  const raw = (latex: string) => { add('prose', 'en', { en: `${RAW}${raws.length}X` }); raws.push(latex); };

  // The office's own title: the day over the Hour, as the book has them.
  let start = 0;
  let title = '';
  if (blocks[0]?.type === 'heading') {
    const under: string[] = [];
    const from = new Map<string, string>();
    for (start = 1; blocks[start]?.type === 'subheading'; start++) {
      under.push(words(blocks[start].content));
      from.set(under[under.length - 1], blocks[start].id);
    }
    const hour = words(blocks[0].content);
    const told = (line: string, by: string) => by.toLowerCase().includes(line.toLowerCase());
    const lines = under.filter((line, i) => line && !told(line, hour) && !under.some((other, k) => k !== i && other.length > line.length && told(line, other)));
    const isDate = (line: string) => /\b\d{4}$/.test(line);
    const day = lines.find(line => !isDate(line)) ?? lines[0];
    title = day ?? headCase(hour);
    source = from.get(day) ?? blocks[0].id;
    if (day) add('day-heading', 'en', { en: day });
    for (const line of lines) if (line !== day) { source = from.get(line)!; add('psalm-subtitle', 'en', { en: line }); }
    source = blocks[0].id;
    add(day ? 'hour-heading' : 'day-heading', 'en', { en: headCase(hour) });
  }

  let imageCount = 0;
  const sung = new Map<string, true>();
  let psalmSince = false;
  for (let i = start; i < blocks.length; i++) {
    // «Tune:», «Text:» under a hymn that has its score: see lib/blocks.ts.
    if (isSuppressedAttribution(blocks, i)) continue;
    const block = blocks[i];
    source = block.id;
    const second = block.second;
    // One under the other: each a block of its own, in the order asked for.
    if (second?.layout === 'stacked' && !block.gabcScore && !block.musicDataUri) {
      const { second: _, ...own } = block;
      const facing: Block = { ...own, content: second.content, lang: second.lang };
      blocks = [...blocks.slice(0, i), ...(second.first ? [facing, own] : [own, facing]), ...blocks.slice(i + 1)];
      i--;
      continue;
    }
    let content = plainTags(block.content);
    const latin = block.lang ? block.lang === 'la' : second ? second.lang === 'en' : looksLatin(content);

    if (block.musicDataUri) {
      const filename = registerImage(block.musicDataUri, imageCount++, imageFiles);
      raw(filename
        ? `\\officevmd\n\\noindent\\includegraphics[width=\\linewidth]{${filename}}\\par`
        : '\\officevmd\n{\\color{rubricred}\\itshape\\noindent [uploaded score image omitted: only PNG, JPEG and PDF can be typeset]}\\par');
      if (TRANSLATED_TYPES.includes(block.type) && block.printTranslation === false) continue;
    }
    const score = block.musicDataUri ? undefined : block.gabcScore;
    // Under or beside its score, an English text is the Latin's translation.
    const translation = block.printTranslation === false ? '' : content;
    const pair = second && !score
      ? { language: 'both' as const, text: { [block.lang === 'la' ? 'la' : 'en']: content, [second.lang]: plainTags(second.content) } }
      : { language: latin ? 'la' as const : 'en' as const, text: latin ? { la: content } : { en: content } };

    switch (block.type) {
      case 'heading': {
        let heading = words(content);
        // An antiphon is said again within its own part of the office.
        sung.clear();
        psalmSince = false;
        if (HOUR.test(heading) && !/^\w+ prayer$/i.test(heading)) { add('hour-heading', 'en', { en: headCase(heading) }); break; }
        // A reading's place goes with its heading, in parentheses.
        const next = blocks[i + 1];
        const [first, ...rest] = next?.type === 'reading' ? next.content.split('\n') : [''];
        if (rest.length && REFERENCE.test(words(first))) {
          heading += ` (${words(first)})`;
          const facing = next.second && { ...next.second, content: next.second.content.replace(/^([^\n]*)\n/, (line, ref) => (REFERENCE.test(words(ref)) ? '' : line)) };
          blocks = [...blocks.slice(0, i + 1), { ...next, content: rest.join('\n'), second: facing }, ...blocks.slice(i + 2)];
        }
        add('section-heading', 'en', { en: heading });
        break;
      }
      case 'subheading':
        add('psalm-subtitle', 'en', { en: content });
        break;
      case 'rubric':
        add('rubric', 'en', { en: content });
        break;
      case 'psalm-title': {
        const first = blocks[i - 1]?.type !== 'psalm-title';
        const text = words(content);
        const type = first && text.length < 60 ? 'psalm-heading' : /\([^)]*\d[^)]*\)\.?$/.test(text) || text.length > 60 ? 'psalm-quote' : 'psalm-subtitle';
        add(type, 'en', { en: content });
        break;
      }
      case 'text':
      case 'versicle':
      case 'reading':
      case 'responsory':
      case 'intercessions':
      case 'prayer':
        add(BOOK_KIND[block.type], score ? 'en' : pair.language, score ? { en: translation } : pair.text, { gabcScore: score });
        break;
      case 'first-verse':
        // Its notes carry its words, which are not printed again (the owner, 23 December 2026).
        // Words the notes do not have go under them.
        if (score) add('versicle', 'en', translation && !textIsSung(translation, score) ? { en: translation } : {}, { gabcScore: score });
        else add('psalm', pair.language, pair.text, { pointedTextEn: pair.text.en, pointedTextLa: pair.text.la });
        break;
      case 'psalm-prayer':
        add('prose', pair.language, { ...(pair.text.en ? { en: `<i>${pair.text.en}</i>` } : {}), ...(pair.text.la ? { la: `<i>${pair.text.la}</i>` } : {}) });
        break;
      case 'psalm':
        psalmSince = true;
        if (score) add('psalm', 'la', { la: content }, { gabcScore: score });
        // In Latin a verse's half may run on after its star or flex: in the book each has its line.
        else {
          if (pair.text.la) pair.text = { ...pair.text, la: pair.text.la.replace(/([*†])[ \t]+(?=\S)/g, '$1\n') };
          add('psalm', pair.language, pair.text, { pointedTextEn: pair.text.en, pointedTextLa: pair.text.la });
        }
        break;
      case 'hymn':
        if (!score) { add('hymn', pair.language, pair.text); break; }
        // As the book has it: the notes, and a translation in a narrow column beside them.
        {
          const whole = block.fullHymnText || block.gabcCandidates?.find(c => c.gabc === score)?.text || '';
          const beside = translation && translation !== whole ? translation : '';
          add('hymn', beside ? 'both' : 'la', { la: whole || antiphonText(score), en: beside }, { gabcScore: score });
        }
        break;
      case 'invitatory-antiphon':
      case 'antiphon': {
        const number = ANTIPHON_LABEL.exec(content)?.[1];
        const own = content.replace(ANTIPHON_LABEL, '');
        const label: Partial<PsalterBlock> = number ? { antiphonNum: number } : {};
        const type = block.type === 'invitatory-antiphon' ? 'invitatory-antiphon' : 'psalm-antiphon';
        if (score) {
          const key = `${score}\n${number ?? ''}`;
          // After its psalm the book has the antiphon's words alone.
          const again = sung.has(key) && psalmSince;
          if (again) repeats.push(source);
          if (again && !(block.repeatNotes ?? settings.repeatWithNotes)) {
            const said = block.repeatText ?? (spokenAntiphon(score) || own);
            const spoken = block.repeatText === undefined || looksLatin(said) ? 'la' : 'en';
            add(type, spoken, { [spoken]: said });
            break;
          }
          sung.set(key, true);
          psalmSince = false;
          add(type, 'en', { en: translation && own }, { gabcScore: score, ...label });
          break;
        }
        if (block.musicDataUri) { add('prose', pair.language, pair.text); break; }
        const strip = (t?: string) => t?.replace(ANTIPHON_LABEL, '');
        add(type, pair.language, { en: strip(pair.text.en), la: strip(pair.text.la) }, label);
        break;
      }
      case 'page-break':
        raw('\\newpage');
        break;
      default:
        add('prose', pair.language, pair.text);
    }
  }
  return { blocks: out, title, raws, sources, repeats };
}

// ---------------------------------------------------------------------------
// Settings, and the document
// ---------------------------------------------------------------------------

/** The page asked for, in the book's terms. What is not asked for is as the book has it. */
export function bookSettings(settings: OfficeSettings, blocks: Block[]): PsalterBookSettings {
  const paper = paperOf(settings);
  const paired = blocks.find(b => b.second);
  const enFirst = !paired || (paired.second!.lang === 'en') === (paired.second!.first === true);
  const languages = Object.fromEntries(Object.entries(MODES).map(([language, mode]) => [area(language as Language), mode]));
  return {
    ...DEFAULT_PSALTER_SETTINGS,
    paperSize: 'Custom', paperWidthIn: paper.widthIn, paperHeightIn: paper.heightIn,
    twoSide: settings.twoSide === true, marginsIn: marginsOf(settings),
    showRunningHeaders: settings.runningHeader !== false, showPageNumbers: settings.showPageNumbers !== false,
    includeTitlePage: false, includeTableOfContents: false,
    fontFamily: DEFAULT_PSALTER_SETTINGS.fontFamily, // fontSetup puts its own in its place
    baseFontSizePt: settings.baseFontSize, lineSpread: { tight: 1, normal: 1.12, relaxed: 1.35 }[settings.lineSpacing],
    rubricColorHex: settings.rubricColor, gabcStaffSize: settings.staffSize ?? DEFAULT_PSALTER_SETTINGS.gabcStaffSize,
    gabcAnnotateMode: settings.showModes !== false, verseIndentEm: settings.verseIndentEm ?? DEFAULT_PSALTER_SETTINGS.verseIndentEm,
    renderChantScores: 'all', engraveChantOnce: false, bilingualColumnOrder: enFirst ? 'en-la' : 'la-en',
    areaLanguages: { ...DEFAULT_PSALTER_SETTINGS.areaLanguages, headings: 'en', rubrics: 'en', ...languages },
  };
}

/** The one section the book's code takes the office for. */
export const officeSection = (title: string): BookSection => ({
  id: 'office', partId: 'psalterium', chapterId: 'office', titleLa: title, titleEn: title,
  tome: 0, pdfStart: 0, pdfEnd: 0, pageStart: 0, pageEnd: 0,
});

// `headCase` as in lib/latex/book-renderer.ts, which reads files and cannot come to the browser;
// scripts/sync-from-psalter.sh compares the two.
const ROMAN = /^(?=[IVXLC])(?:C[D]|D?C{0,3})(?:X[CL]|L?X{0,3})(?:I[XV]|V?I{0,3})$/;
const MINOR_WORDS = new Set(['de', 'da', 'la', 'a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'within', 'after', 'before', 'until',
  // «S. Fabiani, papæ et martyris», «Feria II hebdomadæ I».
  'et', 'ac', 'ad', 'ex', 'cum', 'pro', 'per', 'iuxta', 'seu', 'vel', 'hebdomadæ']);
/**
 * A running head in capitals is set in title case, so that the small capitals
 * show it as they show the others: «THURSDAY OF WEEK III» is «Thursday of Week III».
 * A part already in mixed case is left as it is.
 */
export function headCase(head: string): string {
  return head.split(/(\s+—\s+)/).map((part) => {
    if (/\s+—\s+/.test(part) || /\p{Ll}/u.test(part.replace(/\\[a-zA-Z]+/g, ''))) return part;
    let first = true;
    return part.replace(/(?<![\\\p{L}])[\p{L}'’]+/gu, (word) => {
      // A number («VI.») does not count: the title after it is capitalized.
      if (ROMAN.test(word)) return word;
      const wasFirst = first;
      first = false;
      const lower = word.toLowerCase();
      if (!wasFirst && MINOR_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    }).replace(/\bDe’ (?=Pazzi)/, 'de’ ').replace('Tae-Gŏn', 'Tae-gŏn').replace('Ha-Sang', 'Ha-sang')
      // No Latin «pro» ends a phrase: this is Blessed Miguel Agustín Pro.
      .replace(/ pro(?=,|$)/, ' Pro');
  }).join('');
}
