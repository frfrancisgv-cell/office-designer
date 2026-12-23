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
import { buildPsalterBookLatex } from '@/lib/latex/book-renderer';
import { fontOf, normalizeOfficeSettings } from '@/lib/office-settings';
import { RAW, bookSettings, officeSection, toBookBlocks } from '@/lib/office-to-book';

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
    // TeX's font cache keeps the path it is given: through a worktree's link, a path that is gone when the worktree is.
    const linked = path.join(process.cwd(), 'lypsautierant/psautier/fonts');
    const dir = fs.existsSync(linked) ? fs.realpathSync(linked) : linked;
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

/** A strophe of ten lines or fewer is never parted; a longer one may part between two verses, four lines from its ends. */
const LONG_STROPHE = 10;
const VERSE_BREAK = '\\par\\penalty200{}';
const partLongStrophes = (tex: string) => tex.replace(/\\begin\{psalmcolumns\}[\s\S]*?\\end\{psalmcolumns\}/g, columns =>
  columns.replace(/(\\begin\{psalmverse\}\n)([\s\S]*?)(\n\\end\{psalmverse\})/g, (whole, begin, strophe: string, end) => {
    const lines = strophe.split('\n');
    if (lines.length <= LONG_STROPHE) return whole;
    return begin + lines.map((line, k) => (k >= 3 && k < lines.length - 4 && !/\\psalm(?:star|flex)\}?\\\\$/.test(line)
      ? line.replace(/\\\\$/, () => VERSE_BREAK) : line)).join('\n') + end;
  }));

/**
 * A psalm in two columns, from its heading to the end of its first strophe. A
 * strophe is never parted, so where the first did not fit, the columns had
 * begun and ran over the folio: the page is ended before the heading instead.
 */
const FIRST_STROPHE = /((?:\\officeheadingspace(?:(?!\\officeheadingspace|\\gregorioscore|\\begin\{psalm)[\s\S])*)?)(\\begin\{psalmcolumns\}\n)(\\begin\{psalmverse\}[\s\S]*?\\end\{psalmverse\})/g;
const firstPart = (strophe: string) => (strophe.includes(VERSE_BREAK) ? `${strophe.slice(0, strophe.indexOf(VERSE_BREAK))}\n\\end{psalmverse}` : strophe);
const roomForStrophe = (_: string, heading: string, columns: string, strophe: string) =>
  `\\officerowroom[45]{${heading ? '\\strut\\par\\strut\\par\\strut\\par' : ''}${firstPart(strophe)}}{}${heading}${columns}${strophe}`;

/**
 * The book keeps a heading with the whole antiphon under it, the psalm's title
 * and the start of the psalm. One office alone need not leave a third of a page
 * empty for that (the owner, 23 December 2026): a heading keeps two staves.
 */
const LONG_ROOM = /\\(needspace|Needspace)\{\\dimexpr([\d.]+)\\baselineskip\+([\d.]+)\\officechantstaff\\relax\}/g;
const lessRoom = (tex: string) => tex.replace(LONG_ROOM, (whole, command, lines, staves) =>
  (Number(staves) > 2 || Number(lines) > 3.5 ? `\\${command}{\\dimexpr${Math.min(3.5, Number(lines))}\\baselineskip+${Math.min(2, Number(staves))}\\officechantstaff\\relax}` : whole));

const RAW_PARAGRAPH = new RegExp(`\\\\officevsm\\n[^\\n]*${RAW}(\\d+)X[^\\n]*`, 'g');

const FONT = /\\IfFontExistsTF\{[^}]*\}\{%\n[^\n]*\n\}\{%\n[^\n]*\n\}/;

/** The book's page 1 is on the right, as a book's is; here odd pages are turned to the left, margins, heads and folios. */
function oddPagesLeft(tex: string): string {
  const turned = tex.replace(/inner=([\d.]+in), outer=([\d.]+in)/, 'inner=$2, outer=$1')
    .replace(/\\fancy(head|foot)\[((?:[LCR][EO],?)+)\]/g, (_, part, places: string) =>
      `\\fancy${part}[${places.replace(/[EO]/g, side => (side === 'E' ? 'O' : 'E'))}]`);
  if (!/inner=[\d.]+in, outer=[\d.]+in/.test(tex)) throw new Error('The book\'s preamble sets its margins in another way: see oddPagesLeft in lib/latex/renderer.ts');
  return turned;
}

export function buildLatexDocument(blocks: Block[], given: OfficeSettings): RenderedDocument {
  const settings = normalizeOfficeSettings(given);
  const imageFiles: Record<string, string> = {};
  const { blocks: bookBlocks, title, raws } = toBookBlocks(blocks, settings, imageFiles);
  const { texContent, gabcFiles } = buildPsalterBookLatex(
    [{ section: officeSection(title), blocks: bookBlocks }], bookSettings(settings, blocks));
  if (!FONT.test(texContent)) throw new Error('The book\'s preamble names its font in another way: see FONT in lib/latex/renderer.ts');
  const sided = settings.twoSide && settings.firstPage === 'left' ? oddPagesLeft(texContent) : texContent;
  return {
    texContent: partLongStrophes(sided).replace(FONT, () => fontSetup(settings)).replace(RAW_PARAGRAPH, (_, n) => raws[Number(n)]).replace(FIRST_STROPHE, roomForStrophe).replace(/(\\begin\{document\})([\s\S]*)/, (_, begin, body) => begin + lessRoom(body)),
    gabcFiles, imageFiles,
  };
}
