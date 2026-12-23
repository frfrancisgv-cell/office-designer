import fs from 'node:fs';
import path from 'node:path';
/**
 * An office as LuaLaTeX, set by the psalter book's own renderer
 * (lib/latex/book-renderer.ts, kept as englishPsalter has it), so that a booklet
 * looks like the book and follows it. This file only says which of the book's
 * kinds of text each block of the editor is, and adds what the book has not:
 * uploaded scores, page breaks, and the faces of this app.
 */
import type { Block, OfficeSettings } from '@/lib/types';
import type { AreaLanguageMode, BookSection, PsalterBlock, PsalterBlockType, PsalterBookSettings } from '@/lib/psalter-book/types';
import { DEFAULT_PSALTER_SETTINGS } from '@/lib/psalter-book/types';
import { buildPsalterBookLatex, headCase } from '@/lib/latex/book-renderer';
import { fontOf, marginsOf, normalizeOfficeSettings, paperOf } from '@/lib/office-settings';
import { antiphonText } from '@/lib/liturgy/gabc-text';
import { isPsalmRubric, isSuppressedAttribution } from '@/lib/blocks';

export interface RenderedDocument {
  texContent: string;
  /** Map of filename (e.g. "chant-3.gabc") → gabc file contents */
  gabcFiles: Record<string, string>;
  /**
   * Map of filename → base64 payload for uploaded score images.
   * Kept separate from gabcFiles because these are binary and must not be
   * handed to gregorio for pre-compilation.
   */
  imageFiles: Record<string, string>;
}

/** The face's own setup: the Adobe ones are files beside psautier, the others the system's. */
function fontSetup(settings: OfficeSettings): string {
  const font = fontOf(settings);
  // Several faces have no «ǽ», ℣ or ℟: those letters are EB Garamond's.
  const borrowed = font === 'EB Garamond' ? '' : ', RawFeature={fallback=officeletters}';
  const setup = borrowed && '\\directlua{luaotfload.add_fallback("officeletters", {"EBGaramond:mode=node;"})}\n';
  const adobe = { 'Adobe Caslon Pro': ['ACaslonPro', 'Italic', 'Semibold', 'SemiboldItalic'], 'Adobe Jenson Pro': ['AJensonPro', 'It', 'Bold', 'BoldIt'] }[font as string];
  if (adobe) {
    const dir = path.join(process.cwd(), 'lypsautierant/psautier/fonts');
    const [family, italic, bold, boldItalic] = adobe;
    if (fs.existsSync(path.join(dir, `${family}-Regular.otf`))) {
      return `${setup}\\setmainfont{${family}}[Path=${dir}/, Extension=.otf, UprightFont=*-Regular, ItalicFont=*-${italic}, BoldFont=*-${bold}, BoldItalicFont=*-${boldItalic}, Ligatures=TeX${borrowed}]`;
    }
  }
  return `${setup}\\IfFontExistsTF{${font}}{%
  \\setmainfont{${font}}[Ligatures=TeX${borrowed}]%
}{%
  \\setmainfont{${font === 'Inter' ? 'Latin Modern Sans' : 'Latin Modern Roman'}}[Ligatures=TeX]%
}`;
}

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
const RAW = 'OFFICERAW';
const RAW_PARAGRAPH = new RegExp(`\\\\officevsm\\n[^\\n]*${RAW}(\\d+)X[^\\n]*`, 'g');

const HOUR = /^(?:lauds|vespers|(?:first|second|i|ii) vespers|compline|matins|office of readings|terce|sext|none|daytime prayer|midmorning prayer|midday prayer|midafternoon prayer|(?:morning|evening|night) prayer|ad (?:laudes|(?:i |ii )?vesperas|completorium|tertiam|sextam|nonam|officium lectionis))\b/i;

/** What the plain text under a heading is. */
function kindUnder(heading: string): PsalterBlockType {
  if (/responsor/i.test(heading)) return 'responsory';
  if (/intercession|preces/i.test(heading)) return 'preces';
  if (/reading|lecti/i.test(heading)) return 'reading';
  if (/our father|pater|prayer|collect|orati/i.test(heading)) return 'collect';
  return 'versicle';
}

/** Styles pasted or set by the editor as spans, in the tags the book's renderer reads. */
const plainTags = (html: string): string => html
  .replace(/^V\.\s/gm, '℣. ').replace(/^R\.\s/gm, '℟. ')
  .replace(/<span[^>]*style="[^"]*font-weight:\s*(?:bold|700)[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<b>$1</b>')
  .replace(/<span[^>]*style="[^"]*font-style:\s*italic[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<i>$1</i>')
  .replace(/<span[^>]*style="[^"]*text-decoration:\s*underline[^"]*"[^>]*>([\s\S]*?)<\/span>/gi, '<u>$1</u>');

const words = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/** The sign «+» in «Lord, + open my lips», and a versicle's «—», are left as typed; its Latin is known by its letters. */
const looksLatin = (html: string) => /[æœǽáéíóúý]/i.test(words(html));

const ANTIPHON_LABEL = /^\s*(?:<[^>]+>\s*)*Ant\.?\s*(\d+)?\.?(?:\s*<\/[^>]+>)*\s*/i;
/** An antiphon's words on one line, without the star of its intonation. */
const spokenAntiphon = (score: string) => antiphonText(score).replace(/\s*\*\s*/g, ' ').replace(/\s+/g, ' ');
/** «Ier 30, 21a. 22» over a reading. */
const REFERENCE = /^(?:[1-4]\s?|I{1,3}\s)?\p{Lu}[\p{L}.]{0,16}\s+\d+[\d\s,.:;abc–—-]*$/u;

interface Converted { blocks: PsalterBlock[]; title: string; raws: string[] }

function toBookBlocks(blocks: Block[], settings: OfficeSettings, imageFiles: Record<string, string>): Converted {
  const out: PsalterBlock[] = [];
  const raws: string[] = [];
  const add = (type: PsalterBlockType, language: Language, text: { en?: string; la?: string }, more: Partial<PsalterBlock> = {}) => {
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
    for (start = 1; blocks[start]?.type === 'subheading'; start++) under.push(words(blocks[start].content));
    const hour = words(blocks[0].content);
    const told = (line: string, by: string) => by.toLowerCase().includes(line.toLowerCase());
    const lines = under.filter((line, i) => line && !told(line, hour) && !under.some((other, k) => k !== i && other.length > line.length && told(line, other)));
    const isDate = (line: string) => /\b\d{4}$/.test(line);
    const day = lines.find(line => !isDate(line)) ?? lines[0];
    title = day ?? headCase(hour);
    if (day) add('day-heading', 'en', { en: day });
    for (const line of lines) if (line !== day) add('psalm-subtitle', 'en', { en: line });
    add(day ? 'hour-heading' : 'day-heading', 'en', { en: headCase(hour) });
  }

  let heading = '';
  let imageCount = 0;
  const sung = new Map<string, true>();
  let psalmSince = false;
  for (let i = start; i < blocks.length; i++) {
    // «Tune:», «Text:» under a hymn that has its score: see lib/blocks.ts.
    if (isSuppressedAttribution(blocks, i)) continue;
    const block = blocks[i];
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
      if (['antiphon', 'invitatory-antiphon', 'hymn'].includes(block.type) && block.printTranslation === false) continue;
    }
    const score = block.musicDataUri ? undefined : block.gabcScore;
    // Under or beside its score, an English text is the Latin's translation.
    const translation = block.printTranslation === false ? '' : content;
    const pair = second && !score
      ? { language: 'both' as const, text: { [block.lang === 'la' ? 'la' : 'en']: content, [second.lang]: plainTags(second.content) } }
      : { language: latin ? 'la' as const : 'en' as const, text: latin ? { la: content } : { en: content } };

    switch (block.type) {
      case 'heading': {
        heading = words(content);
        if (HOUR.test(heading) && !/^\w+ prayer$/i.test(heading)) { add('hour-heading', 'en', { en: headCase(heading) }); break; }
        // A reading's place goes with its heading, in parentheses.
        const next = blocks[i + 1];
        const [first, ...rest] = next?.type === 'text' ? next.content.split('\n') : [''];
        if (kindUnder(heading) === 'reading' && rest.length && REFERENCE.test(words(first))) {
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
      case 'rubric': {
        if (!isPsalmRubric(blocks, i)) { add('rubric', 'en', { en: content }); break; }
        const first = blocks[i - 1]?.type !== 'rubric';
        const text = words(content);
        const type = first && text.length < 60 ? 'psalm-heading' : /\([^)]*\d[^)]*\)\.?$/.test(text) || text.length > 60 ? 'psalm-quote' : 'psalm-subtitle';
        add(type, 'en', { en: content });
        break;
      }
      case 'text':
        add(kindUnder(heading), pair.language, pair.text);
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
        // Responsories and the chants of the Ordinary are engraved as antiphons are, and are none.
        if (/responsor/i.test(heading) || /^\s*(?:<[^>]+>\s*)*[℟℣]/.test(content)) {
          add('responsory', score ? 'en' : pair.language, score ? { en: translation } : pair.text, { gabcScore: score });
          break;
        }
        const labelled = ANTIPHON_LABEL.test(content);
        if (!labelled && score && block.type === 'antiphon' && blocks[i + 1]?.type === 'psalm' && /canticle/i.test(heading)) {
          // The canticle's first verse with its notes: the words go with the verses after it.
          add('versicle', 'en', {}, { gabcScore: score });
          const next = blocks[i + 1];
          blocks = [...blocks.slice(0, i + 1), { ...next, content: translation ? `${block.content}\n${next.content}` : next.content }, ...blocks.slice(i + 2)];
          break;
        }
        if (!labelled && block.type === 'antiphon' && heading && !/psalmod|canticle|invitator|canticum/i.test(heading)) {
          add(kindUnder(heading), score ? 'en' : pair.language, score ? { en: translation } : pair.text, { gabcScore: score });
          break;
        }
        const number = ANTIPHON_LABEL.exec(content)?.[1];
        const own = content.replace(ANTIPHON_LABEL, '');
        const label: Partial<PsalterBlock> = number ? { antiphonNum: number } : {};
        const type = block.type === 'invitatory-antiphon' ? 'invitatory-antiphon' : 'psalm-antiphon';
        if (score) {
          const key = `${score}\n${number ?? ''}`;
          // After its psalm the book has the antiphon's words alone.
          if (sung.has(key) && psalmSince && !settings.repeatWithNotes) { add(type, 'la', { la: spokenAntiphon(score) || own }); break; }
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
  return { blocks: out, title, raws };
}

// ---------------------------------------------------------------------------
// Settings, and the document
// ---------------------------------------------------------------------------

/** The page asked for, in the book's terms. What is not asked for is as the book has it. */
function bookSettings(settings: OfficeSettings, enFirst: boolean): PsalterBookSettings {
  const paper = paperOf(settings);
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

const FONT = /\\IfFontExistsTF\{[^}]*\}\{%\n[^\n]*\n\}\{%\n[^\n]*\n\}/;

export function buildLatexDocument(blocks: Block[], given: OfficeSettings): RenderedDocument {
  const settings = normalizeOfficeSettings(given);
  const imageFiles: Record<string, string> = {};
  const { blocks: bookBlocks, title, raws } = toBookBlocks(blocks, settings, imageFiles);
  const section: BookSection = {
    id: 'office', partId: 'psalterium', chapterId: 'office', titleLa: title, titleEn: title,
    tome: 0, pdfStart: 0, pdfEnd: 0, pageStart: 0, pageEnd: 0,
  };
  const paired = blocks.find(b => b.second);
  const enFirst = !paired || (paired.second!.lang === 'en') === (paired.second!.first === true);
  const { texContent, gabcFiles } = buildPsalterBookLatex(
    [{ section, blocks: bookBlocks.length ? bookBlocks : [] }], bookSettings(settings, enFirst));
  if (!FONT.test(texContent)) throw new Error('The book\'s preamble names its font in another way: see FONT in lib/latex/renderer.ts');
  return {
    texContent: texContent.replace(FONT, () => fontSetup(settings)).replace(RAW_PARAGRAPH, (_, n) => raws[Number(n)]),
    gabcFiles, imageFiles,
  };
}
