import { hymnSlug, resolveSourcePages } from '@/lib/psalter-book/latin-words';
import { stripVerseNumbers } from '@/lib/psalm-tones/verse-numbers';
import crypto from 'crypto';
import path from 'path';
import { textIsSung } from '@/lib/psalter-book/sung-text';
import { blockStyleKey } from '@/lib/psalter-book/block-style';
import { toneRefText } from '@/lib/psalter-book/appendix-tones';
import { precesRuns } from '@/lib/psalter-book/intercessions';
import { hymnCue, hymnIncipit, hymnTextAfterScore } from '@/lib/liturgy/hymn-text';
import { blockLanguageMode, textDisplayLanguage, translationBeside } from '@/lib/psalter-book/language-display';
import { buildContentsTree, flattenContents, type ContentsNode } from '@/lib/psalter-book/contents';
import { getBookCatalog } from '@/lib/psalter-book/catalog';
import { FOOTNOTE_CALL } from '@/lib/psalter-book/praenotanda-footnotes';
import { gabcWordsWithI } from '@/lib/psalter-book/latin-accent-fixes';
import { DOXOLOGY_START, isolateDoxology, plainPsalmLine, rowsByVerse, strophesLikeLatin, strophesMatch } from '@/lib/psalter-book/psalm-rows';
export { rowsByVerse, strophesLikeLatin, strophesMatch };
import { bookChapterKey, sectionDate } from '@/lib/psalter-book/section-date';

const MONTH_HEADINGS = ['IANUARIUS', 'FEBRUARIUS', 'MARTIUS', 'APRILIS', 'MAIUS', 'IUNIUS', 'IULIUS', 'AUGUSTUS', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
import { hourAnchor } from './bookmarks';
import { HEAD_POINTS } from '@/lib/psalter-book/types';
import type {
  AreaLanguageMode,
  BookSection,
  BookTable,
  ElementTypographyStyle,
  PsalterBlock,
  PsalterBookSettings,
  StyleElementKey,
} from '@/lib/psalter-book/types';

export interface RenderedPsalterBook {
  texContent: string;
  gabcFiles: Record<string, string>;
}

const LTX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

export function escLtx(text: string): string {
  return text
    .replace(/[\\&%$#_{}~^]/g, (c) => LTX_ESCAPES[c])
    .replace(/℣/g, '\\versicle{}')
    .replace(/℟/g, '\\response{}')
    // A response in brackets («(℟. Allelúia.)», Apc 19) is not parted from its
    // bracket, nor run into its word.
    .replace(/\(\\response\{\}\.[ \t ]*/g, '\\mbox{(\\response{}.}~')
    .replace(/✠/g, '\\liturgicalcross{}')
    // Dots that stand for words left out («Pater noster ...») stay with the
    // word before them, never alone on a line.
    .replace(/(\S) (\.{3,}|…)/g, '$1\u00a0$2')
    // A hyphen standing alone after a sentence is the dash that gives the other
    // speaker his line («in illum. - Vade»): «–», as the scores print it.
    // A straight «"» opening a quotation («I sáid, "I will híde»; Psalm 3's
    // «"There is no salvátion») printed as a closing «”»: it opens one, «“».
    // (The word may open with the pointing's own marks: «called "<i>For</i>saken».)
    .replace(/(^|[\s(\[—–‘\u0000\u0001])"(?=(?:\u0000[A-Z]+\u0000)*[\p{L}\d‘'])/gmu, '$1“')
    // A reference's range («24, 1 — 25, 4») may break after its dash, never before.
    .replace(/(\d) — (?=\d)/g, '$1\u00a0— ')
    // …nor between chapter and verse («Wisdom 1, / 1-15»).
    // Nor is a book parted from its chapter: «under her wings (Mt / 23, 37)».
    .replace(/(?<=\((?:[Cc]f\. )?(?:[1-3] )?\p{Lu}\p{Ll}{0,5}) (?=\d)/gu, '\u00a0').replace(/(?<=\((?:[Cc]f\. )?[1-3]) (?=\p{Lu}\p{Ll}{1,5}\u00a0\d)/gu, '\u00a0')
    .replace(/(?<=[\p{L}—;] \d{1,3}),? (?=\d)/gu, (m) => (m === ', ' ? ',\u00a0' : m))
    .replace(/(^|[.,;:?!»”]) - (?=\S)/gm, (_, p: string) => (p ? `${p} – ` : '– '));
}

function guardLeadingBracket(line: string): string {
  return line.startsWith('[') ? `{}${line}` : line;
}

const LYPS_MARK_LATEX: Record<string, string> = {
  pl: '\\lypstbf{+}',
  pp: '\\lypstbf{++}',
  plmi: '\\lypstbf{+--}',
  mipl: '\\lypstbf{--+}',
  mi: '\\lypsminus',
  mimi: '\\lypsminus\\lypsminus',
  dmi: '\\lypstbf{=}',
};

const LYPS_MARK_DROP: Record<string, string> = {
  dmi: '0.5ex',
};

const LYPS_DESCENDERS = /[gjpqyýÿJQ,;()]/;

function lypsDescenders(syllable: string): string {
  if (/[\u0000&<]/.test(syllable)) return '';
  let out = '';
  let i = 0;
  while (i < syllable.length) {
    if (!LYPS_DESCENDERS.test(syllable[i])) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < syllable.length && LYPS_DESCENDERS.test(syllable[i])) i += 1;
    out +=
      `\u0000LYPSDSC\u0000${syllable.slice(0, start)}` +
      `\u0000LYPSDMID\u0000${syllable.slice(start, i)}\u0000LYPSDEND\u0000`;
  }
  return out;
}

function lypsToSentinels(html: string): string {
  if (!html.includes('lyps-')) return html;

  interface Frame {
    cls: string;
    open: string;
    tag: string;
    pt?: string;
    buf: string;
    marks: string[];
  }

  const stack: Frame[] = [];
  let out = '';
  const emit = (s: string) => {
    if (stack.length) stack[stack.length - 1].buf += s;
    else out += s;
  };

  const tagRe = /<(\/?)(span|sup)\b([^>]*)>/gi;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = tagRe.exec(html)) !== null) {
    emit(html.slice(last, m.index));
    last = tagRe.lastIndex;

    if (m[1] !== '/') {
      stack.push({
        cls: /class="([^"]*)"/.exec(m[3])?.[1] ?? '',
        pt: /data-pt="([^"]*)"/.exec(m[3])?.[1],
        open: m[0],
        tag: m[2].toLowerCase(),
        buf: '',
        marks: [],
      });
      continue;
    }

    const frame = stack.pop();
    if (!frame) continue;
    const parent = stack[stack.length - 1];

    switch (frame.cls) {
      case 'lyps-mk':
        if (parent && frame.pt && LYPS_MARK_LATEX[frame.pt]) parent.marks.push(frame.pt);
        break;
      case 'lyps-pt': {
        if (!frame.marks.length) {
          emit(frame.buf);
          break;
        }
        emit(
          `\u0000LYPSMARK\u0000${lypsDescenders(frame.buf)}` +
            `\u0000LYPSSYL\u0000${frame.buf}` +
            `\u0000LYPSMID\u0000${frame.marks.join(',')}\u0000LYPSEND\u0000`
        );
        break;
      }
      case 'lyps-verse':
        emit(`\u0000LYPSVERSE\u0000${frame.buf}\u0000LYPSEND\u0000`);
        break;
      case 'lyps-rule':
        emit('\u0000LYPSRULE\u0000');
        break;
      case 'lyps-sy':
      case 'lyps-star':
      case 'lyps-divider':
      case 'lyps-flex':
        emit(frame.buf);
        break;
      default:
        emit(`${frame.open}${frame.buf}</${frame.tag}>`);
    }
  }

  emit(html.slice(last));
  while (stack.length) {
    const frame = stack.pop()!;
    const text = frame.cls.startsWith('lyps-') ? frame.buf : `${frame.open}${frame.buf}`;
    if (stack.length) stack[stack.length - 1].buf += text;
    else out += text;
  }
  return out;
}

function lypsSentinelsToLatex(latex: string): string {
  return latex
    .replace(/\u0000LYPSMARK\u0000/g, '\\lypsmark{')
    .replace(/\u0000LYPSDSC\u0000/g, '\\lypsdsc{')
    .replace(/\u0000LYPSDMID\u0000/g, '}{')
    .replace(/\u0000LYPSDEND\u0000/g, '}')
    .replace(/\u0000LYPSSYL\u0000/g, '}{')
    .replace(/\u0000LYPSMID\u0000([a-z,]+)\u0000LYPSEND\u0000/g, (_m, names: string) => {
      const rows = names
        .split(',')
        .filter((n) => LYPS_MARK_LATEX[n])
        .map((n) =>
          LYPS_MARK_DROP[n]
            ? `\\lypsrow[${LYPS_MARK_DROP[n]}]{${LYPS_MARK_LATEX[n]}}`
            : `\\lypsrow{${LYPS_MARK_LATEX[n]}}`
        )
        .join('');
      return `}{${rows}}`;
    })
    .replace(/\u0000LYPSVERSE\u0000/g, '\\lypsverse{')
    .replace(/\u0000LYPSEND\u0000/g, '}')
    .replace(/\u0000LYPSRULE\u0000/g, '\\lypsrule{}');
}

export function htmlToLatex(html: string): string {
  const cleaned = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div)>/gi, '\n\n')
    .replace(/<strong(?:\s+[^>]*)?>([\s\S]*?)<\/strong>/gi, '\x00BOLDOPEN\x00$1\x00BOLDCLOSE\x00')
    .replace(/<b(?:\s+[^>]*)?>([\s\S]*?)<\/b>/gi, '\x00BOLDOPEN\x00$1\x00BOLDCLOSE\x00')
    .replace(/<i class="rubric">([^<]*)<\/i>/gi, '\x00RUBOPEN\x00$1\x00RUBCLOSE\x00')
    .replace(/<em(?:\s+[^>]*)?>([\s\S]*?)<\/em>/gi, '\x00ITOPEN\x00$1\x00ITCLOSE\x00')
    .replace(/<i(?:\s+[^>]*)?>([\s\S]*?)<\/i>/gi, '\x00ITOPEN\x00$1\x00ITCLOSE\x00')
    .replace(/<u(?:\s+[^>]*)?>([\s\S]*?)<\/u>/gi, '\x00ULOPEN\x00$1\x00ULCLOSE\x00')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"');

  return cleaned
    .split(/\n{2,}/)
    .map((para) =>
      para
        .split('\n')
        .map((line) => guardLeadingBracket(escLtx(line.trim())))
        .filter((line) => line.length > 0)
        // A response («— et opus mánuum nostrárum dírige») is a paragraph of its own
        // that runs on under its own words; the line after it begins a new one.
        .reduce((tex, line, i, lines) => {
          if (line.startsWith('— ')) return `${tex}\\dashline{${line}}${i === lines.length - 1 ? '\x00DASHEND' : ''}`;
          if (i === 0) return line;
          return `${tex}${lines[i - 1].startsWith('— ') ? '\n\\vspace{-\\parskip}\\noindent ' : '\\\\\n'}${line}`;
        }, '')
    )
    .filter((para) => para.length > 0)
    .reduce((tex, para, i) => (i === 0 ? para
      : `${tex}${tex.endsWith('\x00DASHEND') ? '\n\\vspace{\\dimexpr4pt-\\parskip\\relax}\\noindent ' : '\\\\[4pt]\n'}${para}`), '')
    .replace(/\x00DASHEND/g, '')
    .replace(/\x00BOLDOPEN\x00/g, '\\textbf{')
    .replace(/\x00BOLDCLOSE\x00/g, '}')
    .replace(/\x00RUBOPEN\x00/g, '{\\color{rubricred}\\textit{').replace(/\x00RUBCLOSE\x00/g, '}}')
    .replace(/\x00ITOPEN\x00/g, '\\textit{')
    // Two italic syllables of one word are one italic («af ter», «of ferings»).
    .replace(/\x00ITCLOSE\x00\\textit\{/g, '')
    // No correction after an italic f: it parted the word («swif tly», «of  your», «af flicted»).
    .replace(/(?<=f)\x00ITCLOSE\x00(?=[a-z]|\\textbf\{[a-z])/g, '\\nocorr}\\kern.03em{}').replace(/(?<=f)\x00ITCLOSE\x00 \\textbf\{/g, '\\nocorr} \\textbf{\\nocorr ').replace(/(?<=f)\x00ITCLOSE\x00(?= )/g, '\\nocorr}')
    .replace(/\x00ITCLOSE\x00/g, '}')
    .replace(/\x00ULOPEN\x00/g, '\\officeul{')
    .replace(/\x00ULCLOSE\x00/g, '}')
    // A guillemet keeps to its word: «» left alone at a line's start or end.
    .replace(/«[ \t]+/g, '«~')
    .replace(/[ \t]+»/g, '~»');
}

function psalmLineToLatex(line: string): string {
  // Optional leading verse number coloring if present
  let processed = line;
  let versePrefix = '';
  const vMatch = processed.match(/^(\d{1,3}[a-z]?)\s+(\S[\s\S]*)$/);
  if (vMatch) {
    const vNum = vMatch[1];
    processed = vMatch[2];
    versePrefix = `{\\color{rubricred}\\tiny\\raisebox{0.6ex}{${vNum}}}\\enspace `;
  }

  // A guillemet keeps to its word («eos? ».» is never parted at a line's end).
  processed = processed.replace(/(?:&nbsp;|\u00a0|[ \t])+»/g, '\u0001»').replace(/«(?:&nbsp;|\u00a0|[ \t])+/g, '«\u0001');
  // A verse's last word of one or two letters is not left alone on a line
  // («your servant am / I, *»).
  processed = processed.replace(/[ \t]+(\S+)((?:[ \t]*[*†])?[ \t]*)$/, (m, tail: string, mark: string) => {
    const letters = tail.replace(/\u0000LYPSMID\u0000[a-z,]+/g, '').replace(/\u0000LYPSMARK\u0000[^\u0000]*/g, '').replace(/\u0000[A-Z]+\u0000/g, '').replace(/<[^>]*>/g, '').replace(/[^\p{L}]/gu, '');
    return letters.length > 0 && letters.length <= 2 ? `\u0001${tail}${mark}` : m;
  });
  return (
    versePrefix +
    guardLeadingBracket(
      lypsSentinelsToLatex(escLtx(processed)).replace(/\u0001/g, '~')
        // The mediant star and flex stay with the word before them.
        .replace(/\s+(?=[*†])/g, '~')
        // A flex is set off by a space like the star, though the texts run it on.
        .replace(/(?<!~)†/g, '~†')
        .replace(/\*/g, '{\\psalmstar}')
        .replace(/†/g, '{\\psalmflex}')
        .replace(/\x00BOLDOPEN\x00/g, '\\textbf{')
        .replace(/\x00BOLDCLOSE\x00/g, '}')
        .replace(/\x00ITOPEN\x00/g, '\\textit{')
        // Two italic syllables of one word are one italic («af ter», «of ferings»).
        .replace(/\x00ITCLOSE\x00\\textit\{/g, '')
        // No correction after an italic f: it parted the word («swif tly», «of  your», «af flicted»).
        .replace(/(?<=f)\x00ITCLOSE\x00(?=[a-z]|\\textbf\{[a-z])/g, '\\nocorr}\\kern.03em{}').replace(/(?<=f)\x00ITCLOSE\x00 \\textbf\{/g, '\\nocorr} \\textbf{\\nocorr ').replace(/(?<=f)\x00ITCLOSE\x00(?= )/g, '\\nocorr}')
    .replace(/\x00ITCLOSE\x00/g, '}')
        .replace(/\x00ULOPEN\x00/g, '\\officeul{')
        .replace(/\x00ULCLOSE\x00/g, '}')
    )
  );
}


/** A psalm's strophes, with its closing Gloria Patri (when it has one) apart. */
export function psalmToLatexParts(
  content: string,
): { strophes: string[]; doxology?: string } {
  const { html, hasDoxology } = isolateDoxology(content);
  const strophes = psalmToLatexStrophes(html);
  if (!hasDoxology || strophes.length < 2) return { strophes };
  return { strophes: strophes.slice(0, -1), doxology: strophes[strophes.length - 1] };
}

export function psalmToLatexStrophes(content: string): string[] {
  const withPointing = lypsToSentinels(content)
    .replace(/<strong(?:\s+[^>]*)?>([\s\S]*?)<\/strong>/gi, '\x00BOLDOPEN\x00$1\x00BOLDCLOSE\x00')
    .replace(/<b(?:\s+[^>]*)?>([\s\S]*?)<\/b>/gi, '\x00BOLDOPEN\x00$1\x00BOLDCLOSE\x00')
    .replace(/<em(?:\s+[^>]*)?>([\s\S]*?)<\/em>/gi, '\x00ITOPEN\x00$1\x00ITCLOSE\x00')
    .replace(/<i(?:\s+[^>]*)?>([\s\S]*?)<\/i>/gi, '\x00ITOPEN\x00$1\x00ITCLOSE\x00')
    .replace(/<u(?:\s+[^>]*)?>([\s\S]*?)<\/u>/gi, '\x00ULOPEN\x00$1\x00ULCLOSE\x00');

  const text = withPointing
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ');

  return text
    .split(/\n{2,}/)
    .map((strophe) =>
      strophe
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => psalmLineToLatex(l))
        .join('\\\\\n')
    )
    .filter(Boolean);
}

/** An Hour that ends a section's title, and the lesser Hours, which are within Daytime Prayer. */
const HOUR_AT_END = / — (Compline|Ad Completorium|Invitatory|Ad Invitatorium|Lauds|Ad Laudes(?: matutinas)?|Office of Readings|Ad Officium lectionis)$/i;
const DAYTIME_HOUR = /^Ad (?:Tertiam|Sextam|Nonam|Horam mediam)/i;

export function buildGabcFile(name: string, rawGabc: string, annotateMode = true, label?: string): string {
  const sepIndex = rawGabc.indexOf('%%');
  let annotation = '';
  let body = rawGabc.trim();
  if (sepIndex !== -1) {
    const headers = rawGabc.slice(0, sepIndex);
    const annMatch = headers.match(/annotation:\s*([^;\n]+);/);
    // A versicle's sign over its initial («V/.» stood there as typed).
    if (annMatch) annotation = annMatch[1].trim().replace(/^V\/\.?$/, '℣.').replace(/^R\/\.?$/, '℟.');
    body = rawGabc.slice(sepIndex + 2).trim();
  }
  // What is Latin spelling only (i for j, the ligatures) is left alone in an English hymn.
  const english = /^language:\s*en/im.test(rawGabc);
  if (!english) body = gabcWordsWithI(body);
  body = body.replace(/\(\s*z\s*\)/g, ' ');
  // A verse's full stop left beside the next sign («e(g)ius(h::) .<sp>V/</sp>()»): back to its word.
  body = body.replace(/(\([^()]*\))\s+\.(?=<sp>[VR]\/)/g, '.$1 ');
  // A score with the St. Gall neumes beside its notes («Cum(g|vi)», Advent IV's
  // «Cum esset desponsáta»): Gregorio stops at the «|» unless told of the neume
  // lines, and the score was left out. The square notes alone are sung.
  body = body.replace(/\(([^()|]*)\|[^()]*\)/g, '($1)');
  // «Isti sunt viri sancti et» (mode 8, final G) is indexed without its clef,
  // and Gregorio's default c3 set it a line off.
  if (/^Is\(f\)ti\(fg\) sunt\(ggof~\)/.test(body)) body = `(c4)${body}`;
  // GregoBase's mode-6 responsory doxology lost the end of «Sancto»
  // («San(ixig!hwiH!gs+ Ma(cd)gní…»: its notes, «cto.» and the bar) in most
  // of its copies; «Quis mihi det te fratrem» keeps it whole.
  body = body.replace(/San\(((?:ixi|i)g!hwiH!gs)\+\s*/g, 'San($1<)cto.(ghGFgf) (::) + ');
  // Notes whose bracket was never closed («mén(fVe)ti(de)um.(e. (::)»):
  // Gregorio read the bar as part of them.
  body = body.replace(/\(([^()\s]+)\s+(?=\()/g, '($1) ');
  // Text after the final bar («(::) u», «(::) .»), and a rubric written in the
  // words' place as a note-level «[alt:…]» («[alt:Pro papa:] 4.Tu(f)»):
  // Gregorio stops at both.
  body = body.replace(/(\([^()]*::[^()]*\))[^()]*$/, '$1');
  body = body.replace(/\[alt:([^\]]*)\]\s*/g, '<alt>$1</alt>');
  // A few sources lost the bracket that closes the notes before the star
  // («au(g)tem(h\\greheightstar(,) non»): the syllable printed without its notes.
  body = body.replace(/\(([^()\s]*)\\greheightstar/g, '($1) \\greheightstar');
  body = body.replace(/(?<!<v>)\\greheightstar(?!<\/v>)/g, '<v>\\greheightstar</v>');
  // A star typed as itself («mi(h)ni*(hg) mi(i)», «(::)* Ex(dg)») printed small and black
  // against its word: it is the same red star, standing by itself.
  body = body.replace(/([^\s()<>*])\*(\([^()]*\))/g, '$1$2 *()')
    .replace(/(\([^()]*\))|\s*\*(\([^()]*\))?/g, (m, notes: string | undefined, own: string | undefined) =>
      notes ?? ` <v>\\greheightstar</v>${own ?? '()'}`);
  // The dash between the two halves of a divided antiphon is TeX, as the star is
  // («quærebámus te. --\\kern4pt Quid est»): bare, Gregorio printed it as words.
  body = body.replace(/(?<!<v>)--\\kern4pt(?!<\/v>)/g, '<v>--\\kern4pt</v>');
  // Codes of the index's own font: œ («ob\\char508diens», printed «obǼdiens» in ours) and a pilcrow no book prints.
  body = body.replace(/<v>\\char508<\/v>/g, 'œ́').replace(/<v>\\char182<\/v>/g, '');
  // Only in the words: in the notes «fV/» is a reversed virga and its separator
  // («Om(fe/fV/[-0.3]ed~)», Magnum hereditatis), which as a versicle sign floated above the staff.
  body = body.replace(/(\([^()]*\))|(?<!<sp>)([VR])\/(?!<\/sp>)/g, (m, notes: string | undefined, l: string) =>
    notes ?? `<sp>${l}/</sp>`);
  // An accented ligature written as Gregorio's special-character code with its tags
  // lost («s'aecula», «pr'aedicans», «c'aelitum») printed the code: it is the letter.
  // (Only in the words: «(g'ae)» would be notes, an episema among them.)
  // Also with the ligature itself after the code («pr'æ-di-cans», Christe, qui splendor).
  if (!english) body = body.replace(/(\([^()]*\))|(?<!<sp>)'(ae|oe|AE|OE|æ|œ|Æ|Œ)(?!<\/sp>)/g, (m, notes: string | undefined, l: string) =>
    notes ?? ({ ae: 'ǽ', AE: 'Ǽ', oe: 'œ́', OE: 'Œ́', æ: 'ǽ', Æ: 'Ǽ', œ: 'œ́', Œ: 'Œ́' } as Record<string, string>)[l]);
  // Sandhofe's scores mark «t.p.» in raw TeX («{\\scriptsize\\itshape t.p.\\ } Al(g)le…»),
  // which Gregorio printed as it stands: in its own italics, as OCO writes «<i>T.P.</i>».
  body = body.replace(/\{\\scriptsize\s*\\itshape\s*([^{}\\]*?)\s*(?:\\[ /])?\s*\}/g, (_, words: string) => `<i>${words.trim()}</i>`);
  // The verse's sign has no stop after it in most scores.
  body = body.replace(/<sp>V\/<\/sp>\./g, '<sp>V/</sp>');
  // …and one written without them («T.P.()», «T. P.(::)»).
  body = body.replace(/(\([^()]*\)|<i>[^<]*<\/i>)|T\. ?P\./g, (_, kept: string | undefined) => kept ?? '<i>T.P.</i>');
  // Solesmes sets «:» «;» «?» «!» apart in the French way («cæ(f)lis :(h)»); the book
  // prints them against their word, as its texts do.
  body = body.replace(/(\([^()]*\))|([^\s()]) ([:;?!])(?=\()/g, (m, notes: string | undefined, w: string, p: string) => notes ?? `${w}${p}`);
  // A stop written as a syllable of its own over a bar or nothing («lí(g)li(h)um(g) ,(,)»,
  // «nibus(f) ;(;)»): it goes against the word before it, the bar stays.
  body = body.replace(/([^\s()]+)(\([^()]*\))[ \t]+([,;:.?!])(\((?:[,;:]|::?)?\))/g, '$1$3$2 $4');
  // …or set after its notes, before a word or the star («li(h)um(h)  , *(;)», «quo(g), Chri(f)ste»).
  body = body.replace(/([^\s()<>]+)(\([^()]*\))[ \t]*([,;:])(?=[ \t]+(?:\*|<v>|\p{L}))/gu, '$1$3$2');
  // «ae» and «oe» inside one sung syllable are the diphthong, as the book prints it
  // («saé(efg)cu(fe)la», «Ae(h)tér(h')na», Cor arca: «sǽcula», «Ætérna»); across two
  // syllables («Mi(f)cha(g)el») they are not. Gregorio's own codes («<sp>ae</sp>») stay.
  // English keeps its letters: «foes», «does», «Israel».
  if (!english) body = body.replace(/(\([^()]*\)|<sp>[^<]*<\/sp>)|(aé|áe|ae|Ae|Áe|AE|oé|óe|oe|Oe|OE)/g, (m, kept: string | undefined, d: string) =>
    kept ?? ({ aé: 'ǽ', áe: 'ǽ', Áe: 'Ǽ', óe: 'œ́', ae: 'æ', Ae: 'Æ', AE: 'Æ', oé: 'œ́', oe: 'œ', Oe: 'Œ', OE: 'Œ' } as Record<string, string>)[d]);
  // A syllable given no notes inside a word («ac(e)cín(c)cti()», «mun(g)di()»,
  // an elided «pe(h)tr<i>a</i>()») printed apart from it, with no hyphen
  // («accín cti», «Ante mun di»): it joins the syllable before.
  body = body.replace(/([^\s()]+)\(([^()]*)\)([^\s()]+)\(\)/g, '$1$3($2)');
  // A bar written among the notes of a word's first syllable, before them («Vír(,f)gi(hg)nis»), took the
  // hyphen from the word («Vír ginis», 8 December): it goes before the word.
  body = body.replace(/(^|\s)([^\s()]*\p{L}[^\s()]*)\(([,;:]+)([a-m][^()]*)\)/gu, '$1($3) $2($4)');
  // Strip any leading V/ or stanza number before the first syllable so GregorioTeX uses the first letter as drop-cap
  body = body.replace(
    /^(\s*\([cfCF][1-4]b?\)\s*)(?:<sp>[VR]\/<\/sp>\.?\s*|℣\.?\s*|\d+\.?\s*)/,
    '$1'
  );
  // Normalize double-capital-letter first syllables (e.g. "(c4)BE(ixhi)ne" -> "(c4)Be(ixhi)ne", "(c4)NUnc,(f)" -> "(c4)Nunc,(f)")
  body = body.replace(
    /^(\s*\([cfCF][1-4]b?\)\s*)([A-ZÆŒÁÉÍÓÚÝ])([A-ZÆŒÁÉÍÓÚÝ]+)/u,
    (_, clef: string, c1: string, c2: string) => `${clef}${c1}${c2.toLowerCase()}`
  );
  // Its diphthong was in capitals until now («CAÉ(h)li(g)tum», Saint Joseph).
  if (!english) body = body.replace(/^(\s*\([cfCF][1-4]b?\)\s*\p{Lu})(?:aé|áe)/u, '$1ǽ');
  // …and a first word in capitals over several syllables: «QUI(f)CUM(e)QUE(g)» -> «Qui(f)cum(e)que(g)».
  body = body.replace(
    /^(\s*\([cfCF][1-4]b?\)\s*\p{Lu}[^\s(]*\([^)]*\))((?:[^\s()]+\([^)]*\))+)/u,
    (whole, first: string, rest: string) => {
      const syllables = rest.match(/[^\s()]+(?=\()/g) || [];
      return syllables.length && syllables.every((s) => /\p{Lu}/u.test(s) && s === s.toUpperCase())
        ? first + rest.replace(/[^\s()]+(?=\()/g, (s) => s.toLowerCase())
        : whole;
    },
  );
  // An antiphon ends in a full stop before its double bar: a few scores have a comma
  // or nothing there («virtútes tuas, Dómine(…) (::) E u o u a e»).
  body = body.replace(
    /(\p{L})[,;]?(\([^()]*\))\s*\(::\)(?=\s*(?:E\([^)]*\)\s*u\(|Ve\([^)]*\)\s*n[ií]\([^)]*\)\s*te))/u,
    '$1.$2 (::)',
  );
  // A quotation's mark set as a syllable of its own («é(h)ri(h)tis:(h_')  «(,)No(g)lí(h)te») was
  // left at the end of a line: it goes against its word, the bar before it.
  body = body.replace(/«\(([,;:]?)\)\s*(?=\p{L})/gu, (_, bar: string) => (bar ? `(${bar}) «` : '«'));
  // The differentia (E u o u a e) is one cue and is never parted at a line's end.
  body = body.replace(
    /(?<![\p{L}>])(E\([^)]*\)\s*u\([^)]*\)\s*o\([^)]*\)\s*(?:\([^)]*\)\s*)?u\([^)]*\)\s*a\([^)]*\)\s*e)([.,]?)(\([^)]*\))/u,
    '<nlba>$1$2</nlba>$3',
  );
  // «the Church-’s rock», two syllables sung, is not parted at a line's end.
  body = body.replace(/([^\s()<>]+\([^()]*\)['’]s[^\s()]*\([^()]*\))/gu, '<nlba>$1</nlba>');
  // «Deo grátias» without its stop, in the Daytime Prayer's score.
  body = body.replace(/(ti-?\([^)]*\)as)(\([^)]*\)\s*\(::\)\s*)$/, '$1.$2');
  // A label («Ant. 2») stands over the mode, above the initial, as the chant books set it.
  const labelLine = label ? `annotation: ${label.replace(/[\r\n;]+/g, ' ').trim()};\n` : '';
  const annLine = labelLine + (annotateMode && annotation ? `annotation: ${annotation.replace(/[\r\n;]+/g, ' ').trim()};\n` : '');
  const cleanName = name.replace(/[\r\n;]+/g, ' ').trim() || 'chant';
  return `name: ${cleanName};\ngabc-copyright: ;\n${annLine}score-copyright: ;\n%%\n${body}\n`;
}

const EXTARTICLE_SIZES = [8, 9, 10, 11, 12, 14, 17, 20];

function nearestBaseFontSize(requested: number): number {
  if (!Number.isFinite(requested)) return 11;
  return EXTARTICLE_SIZES.reduce((best, size) =>
    Math.abs(size - requested) < Math.abs(best - requested) ? size : best
  );
}

function buildFontSetupLatex(settings: PsalterBookSettings): string {
  const fontsDir = path.join(process.cwd(), 'fonts').replace(/\\/g, '/') + '/';
  if (settings.fontFamily === 'Adobe Caslon Pro') {
    return `\\setmainfont{ACaslonPro}[
  Path=${fontsDir},
  Extension=.otf,
  UprightFont=*-Regular,
  ItalicFont=*-Italic,
  BoldFont=*-Semibold,
  BoldItalicFont=*-SemiboldItalic,
  Ligatures=TeX
]`;
  }
  if (settings.fontFamily === 'Adobe Jenson Pro') {
    return `\\setmainfont{AJensonPro}[
  Path=${fontsDir},
  Extension=.otf,
  UprightFont=*-Regular,
  ItalicFont=*-It,
  BoldFont=*-Bold,
  BoldItalicFont=*-BoldIt,
  Ligatures=TeX
]`;
  }
  const fontName = settings.fontFamily || 'EB Garamond';
  return `\\IfFontExistsTF{${fontName}}{%
  \\setmainfont{${fontName}}[Ligatures=TeX]%
}{%
  \\setmainfont{Latin Modern Roman}[Ligatures=TeX]%
}`;
}

/**
 * The height of one line of chant, staff and words, at the book's staff size:
 * Gregorio sets them 44-50pt apart at size 15 (2026-12-09): a first line with its
 * annotation and initial, or one over high notes, takes the most.
 */
export function chantStaffPt(settings: Pick<PsalterBookSettings, 'gabcStaffSize'>): number {
  return Number((50 * settings.gabcStaffSize / 15).toFixed(1));
}

export function formatWithElementStyle(
  innerLatex: string,
  style: ElementTypographyStyle,
  baseFontSizePt: number
): string {
  const targetPt = Number((baseFontSizePt * style.fontSizeScale).toFixed(2));
  const leadingPt = Number((targetPt * 1.22).toFixed(2));
  const sizeCmd = `\\fontsize{${targetPt}pt}{${leadingPt}pt}\\selectfont`;
  const colorCmd = style.color === 'rubric' ? '\\color{rubricred}' : '';
  const weightCmd = style.weight === 'bold' ? '\\bfseries' : '';
  const shapeCmd =
    style.shape === 'italic'
      ? '\\itshape'
      : style.shape === 'scshape'
      ? '\\scshape'
      : '';

  // A Scripture reference after the title keeps its case: «SHORT READING (1 Jn 1, 5b. 7)».
  // It may hold a psalm's second number: «RESPONSORY (Mt 11, 25-26; Ps 72 (73), 26b)».
  // A centred heading that wraps never leaves its last word alone («… SUNDAY IN / ORDINARY TIME»).
  // A short word stays with the next one («SUNDAY / IN ORDINARY TIME», «KING / OF THE UNIVERSE»).
  if (style.align === 'center') {
    innerLatex = innerLatex.split('\\\\ ').map((line) => line
      .replace(/(\S)\s+(\p{L}[\p{L}'’.,-]*)$/u, '$1~$2')
      .replace(/(?<=^|[\s~])(\p{L}{1,3}) (?=\p{L})/gu, '$1~')).join('\\\\ ');
  }
  const withRef = /^([\s\S]*?)(\s*\((?:[^()]|\([^()]*\))*\))$/.exec(innerLatex);
  // The Latin heading has it without parentheses: «LECTIO BREVIS Heb 13, 7-9a».
  const latinRef = /^(\p{Lu}[\p{Lu}\s]*\p{Lu})(\s+(?:[1-4I]{1,3}\s+)?\p{Lu}\p{Ll}[^\\]*\d[^\\]*)$/u.exec(innerLatex);
  const content =
    style.shape !== 'uppercase' ? innerLatex
      : withRef && withRef[1].trim() && /\d/.test(withRef[2]) ? `\\MakeUppercase{${withRef[1]}}${withRef[2]}`
      : latinRef ? `\\MakeUppercase{${latinRef[1]}}${latinRef[2]}`
      : `\\MakeUppercase{${innerLatex}}`;

  // The paragraph ends inside its size: ended outside, its lines were spaced as the body's are, a saint's
  // note too far apart and a title of two lines too close.
  const styled = `{${sizeCmd}${colorCmd}${weightCmd}${shapeCmd} ${content}\\par}`;
  if (style.align === 'center') {
    return `{\\centering\\noindent ${styled}}`;
  }
  if (style.align === 'left') {
    return `{\\raggedright\\noindent ${styled}}`;
  }
  return `\\noindent ${styled}`;
}

function buildBookPreamble(settings: PsalterBookSettings, includeGregorio = true): string {
  const docFontSize = `${nearestBaseFontSize(settings.baseFontSizePt)}pt`;
  const twoSideOpt = settings.twoSide ? 'twoside' : 'oneside';
  const rubricHex = settings.rubricColorHex.replace(/^#/, '') || 'B91C1C';

  const geoOpts = [
    `paperwidth=${settings.paperWidthIn}in`,
    `paperheight=${settings.paperHeightIn}in`,
    `top=${settings.marginsIn.top}in`,
    `bottom=${settings.marginsIn.bottom}in`,
    settings.twoSide
      ? `inner=${settings.marginsIn.inner}in, outer=${settings.marginsIn.outer}in`
      : `left=${settings.marginsIn.inner}in, right=${settings.marginsIn.outer}in`,
    `headheight=${HEAD_POINTS.height}pt`,
    `headsep=${HEAD_POINTS.below}pt`,
    `footskip=${HEAD_POINTS.foot}pt`,
    // The margins are measured to the running head and the folio, where there are any.
    ...(settings.showRunningHeaders ? ['includehead'] : []),
    ...(settings.showPageNumbers ? ['includefoot'] : []),
  ].join(', ');

  const headerColorCmd =
    settings.runningHeaderColor === 'rubric' ? '\\color{rubricred}' : '';
  const headRulePt = settings.showRunningHeaders && settings.runningHeaderRule ? '0.4pt' : '0pt';

  return `\\documentclass[${docFontSize}, ${twoSideOpt}, final]{extarticle}

\\usepackage{fontspec}
\\usepackage{graphicx}
\\usepackage{tabularx}
\\usepackage{paracol}
\\usepackage{multicol}
\\usepackage{array}
% The General Instruction's notes are set in the Latin column that calls them,
% which shortens that column only; a row begun low on the page then set its
% English on this page and its Latin on the next. Under the English column an
% empty note of the same height as each Latin note keeps the columns level
% (owner, 15 December 2026), and a column of empty notes draws no rule.
\\makeatletter
\\newdimen\\officeblanknoteht
\\newcommand{\\officeblanknote}[2]{\\begingroup
  \\setbox\\z@\\vbox{\\reset@font\\footnotesize\\hsize\\columnwidth\\@parboxrestore
    \\def\\@thefnmark{#1}\\color@begingroup\\@makefntext{\\rule\\z@\\footnotesep\\ignorespaces#2\\@finalstrut\\strutbox}\\color@endgroup}%
  \\global\\officeblanknoteht\\dimexpr\\ht\\z@+\\dp\\z@\\relax
  \\long\\def\\@makefntext##1{\\vbox to\\officeblanknoteht{}}%
  \\footnotetext[#1]{}\\endgroup}
\\let\\officefootnoterule\\footnoterule
\\def\\footnoterule{\\ifdim\\wd\\footins=\\z@ \\else\\officefootnoterule\\fi}
% A row of the Instruction parts at a page's foot only if both its paragraphs
% can: one of three lines or fewer cannot (no club or widow lines), and the
% other then broke alone, its rest beside the whole of its partner on the next
% page (¶83). Both are set in trial boxes first, without their notes; if
% either is that short and neither long, the row is kept whole.
\\newif\\ifofficekeeprow
% A heading in the columns goes over the page in both when either has no room under it
% for the text it heads: the notes stand under one column only, and shorten that one.
\\newif\\ifofficerowbreak
\\newdimen\\officerightgoal \\officerightgoal=\\maxdimen
\\newcommand{\\officeheadingrow}{\\par\\begingroup
  \\dimen@\\ifdim\\pagegoal<\\officerightgoal \\pagegoal\\else\\officerightgoal\\fi
  \\advance\\dimen@-\\pagetotal
  \\ifdim\\dimen@<7\\baselineskip \\global\\officerowbreaktrue\\else\\global\\officerowbreakfalse\\fi
  \\endgroup\\ifofficerowbreak\\newpage\\fi}
\\def\\officetrialnote{\\@ifnextchar[{\\officetrialnote@}{\\officetrialnote@[]}}
\\long\\def\\officetrialnote@[#1]#2{}
\\def\\@gobbleopt[#1]{}
\\newcommand{\\officetrialheight}[1]{\\setbox\\z@\\vbox{\\hsize\\linewidth\\@parboxrestore
  \\let\\footnote\\officetrialnote\\let\\footnotetext\\officetrialnote\\def\\footnotemark{\\@ifnextchar[\\@gobbleopt\\relax}
  \\let\\officeblanknote\\@gobbletwo\\let\\label\\@gobble #1\\par\\xdef\\officetrialbs{\\the\\baselineskip}}%
  \\dimen@\\dimexpr\\ht\\z@+\\dp\\z@\\relax}
\\newcommand{\\officerowcheck}[2]{\\begingroup
  \\officetrialheight{#1}\\dimen2\\dimen@ \\officetrialheight{#2}%
  \\dimen4\\ifdim\\dimen2<\\dimen@ \\dimen2\\else\\dimen@\\fi
  \\dimen6\\ifdim\\dimen2>\\dimen@ \\dimen2\\else\\dimen@\\fi
  \\ifdim\\dimen4<3.5\\dimexpr\\officetrialbs\\relax \\ifdim\\dimen6<8.5\\dimexpr\\officetrialbs\\relax
    \\global\\officekeeprowtrue\\else\\global\\officekeeprowfalse\\fi\\else\\global\\officekeeprowfalse\\fi
  \\endgroup}
% Intercessions side by side: a petition goes over the page whole, in both columns. Where the shorter
% paragraph fitted at the page's foot and the longer could not part (no club or widow lines), the English
% stood overleaf from its Latin (Office for the Dead, Vespers).
% (A psalm's strophe keeps together up to 13 lines, a petition up to 10; a longer row needs its first three.)
\\newcommand{\\officerowroom}[3][10]{\\begingroup \\linewidth\\dimexpr(\\textwidth-\\columnsep)/2\\relax
  \\officetrialheight{#2}\\dimen2\\dimen@ \\officetrialheight{#3}%
  \\ifdim\\dimen@<\\dimen2 \\dimen@\\dimen2\\fi
  \\ifdim\\dimen@>#1\\baselineskip \\dimen@3\\baselineskip\\fi
  \\advance\\dimen@\\baselineskip % the lead between the rows
  \\xdef\\officerowneed{\\the\\dimen@}\\endgroup \\needspace{\\officerowneed}}
\\makeatother
\\usepackage{longtable}
\\usepackage{xltabular}
\\usepackage{booktabs}
\\usepackage{needspace}
% Room is measured, not bargained for: \\needspace's own break (a stretch the
% size of the room asked for) costs less than any later break on a page with no
% stretch of its own, so it ended a page with room to spare: an antiphon alone
% on its page, the psalm after it on the next (the stacked and Latin books).
\\let\\needspace\\Needspace
% A heading is never left alone at the foot of a page.
\\newcommand{\\officeheadingspace}{\\needspace{6\\baselineskip}}
% One line of chant, staff and words (Gregorio sets them 44-50pt apart at
% staff size 15). Room kept for chant is counted in these, not guessed in inches.
\\newdimen\\officechantstaff
\\officechantstaff=${chantStaffPt(settings)}pt
\\usepackage[${geoOpts}]{geometry}
\\usepackage{xcolor}
\\definecolor{rubricred}{HTML}{${rubricHex}}

${buildFontSetupLatex(settings)}

\\renewcommand{\\baselinestretch}{${settings.lineSpread}}
\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{0pt}
\\setlength{\\topsep}{0pt}
\\setlength{\\partopsep}{0pt}
% A page ends where its text ends: a two-sided book is otherwise set
% \\flushbottom, which spreads a short page's lines of chant apart.
\\raggedbottom

% ── Running Headers & Page Numbers ───────────────────────────────────────────
\\usepackage{fancyhdr}
% The left-hand head names the day in effect at the top of the page: a day's
% mark is set before the break above its heading, so a day that begins lower
% on the page (or at its top) does not head the text of the day before.
% (A \\latelua whatsit, run as its page is shipped out: when a page's head is
% built, it holds the last day marked on the pages before. paracol keeps no
% mark classes of its own.)
\\newcount\\psdayn
\\makeatletter
% A chapter is typeset on its own: no day is marked before its first page, which
% the first day marked in it heads at once (the last marked on that page headed
% it: «3 July» over «1 July · Saint Junípero Serra»).
\\newcommand\\psdaymark[1]{\\global\\advance\\psdayn\\@ne\\expandafter\\gdef\\csname psday@\\the\\psdayn\\endcsname{#1}%
  \\directlua{if psday_cur == nil then psday_cur = \\the\\psdayn\\space end}%
  \\edef\\psday@x{\\noexpand\\latelua{psday_cur=\\the\\psdayn}}\\psday@x}
\\newcommand\\psdayhead{\\ifcsname psday@\\directlua{tex.sprint(tostring(psday_cur or 0))}\\endcsname
  \\csname psday@\\directlua{tex.sprint(tostring(psday_cur or 0))}\\endcsname\\else\\leftmark\\fi}
\\makeatother
% A running head is one line: one too long for it ends in an ellipsis.
\\usepackage[fit]{truncate}
\\pagestyle{fancy}
\\fancyhf{}
${
  settings.showRunningHeaders
    ? settings.twoSide
      ? `\\fancyhead[LE]{${headerColorCmd}\\small\\scshape\\truncate{\\headwidth}{\\psdayhead}}
\\fancyhead[RO]{${headerColorCmd}\\small\\scshape\\truncate{\\headwidth}{\\rightmark}}`
      : `\\fancyhead[L]{${headerColorCmd}\\small\\scshape\\truncate{0.48\\headwidth}{\\psdayhead}}
\\fancyhead[R]{${headerColorCmd}\\small\\scshape\\truncate{0.48\\headwidth}{\\rightmark}}`
    : ''
}
${
  settings.showPageNumbers
    ? settings.twoSide
      ? '\\fancyfoot[LE,RO]{\\small\\thepage}'
      : '\\fancyfoot[C]{\\small\\thepage}'
    : ''
}
% A response («— …») that runs over a line goes on under its own words.
\\newcommand{\\dashline}[1]{\\par\\nobreak\\begingroup\\parskip=0pt\\sbox0{— }\\hangindent=\\wd0\\hangafter=1\\noindent #1\\par\\endgroup}
\\renewcommand{\\headrulewidth}{${headRulePt}}
${
  settings.runningHeaderColor === 'rubric' && settings.showRunningHeaders && settings.runningHeaderRule
    ? '\\renewcommand{\\headrule}{\\nointerlineskip\\vskip3pt\\hbox to\\headwidth{\\color{rubricred}\\leaders\\hrule height \\headrulewidth\\hfill}}'
    : ''
}
${
  includeGregorio
    ? `
% ── Gregorian Chant (GregorioTeX) ────────────────────────────────────────────
\\usepackage{gregoriotex}
% A score begins only where its first two lines fit: its initial spans the
% first, and a lone line at a page's foot reads as a fragment.
\\newcommand{\\officescoreroom}{\\needspace{2\\officechantstaff}}
\\newcommand{\\officescore}[1]{\\officescoreroom\\gregorioscore{#1}}
\\newcommand{\\officescoreanchored}[2]{\\officescoreroom\\chantanchor{#2}\\gregorioscore{#1}}
% A score under a label that keeps with it: no break of its own between them.
\\newcommand{\\officescorekept}[1]{\\gregorioscore{#1}}
\\newcommand{\\officescoreanchoredkept}[2]{\\chantanchor{#2}\\gregorioscore{#1}}
\\gresetcompilegabc{never}
\\grechangestaffsize{${settings.gabcStaffSize}}
% Each line of chant only as tall as its notes and words: Gregorio's default is
% a fixed 55pt pitch, which left wide gaps between plain lines (2026-12-09).
% The words sit 2.6ex under the staff, and each note below the staff's
% bottom line pushes them down by a step: Gregorio's 3.48ex for every line
% left a gap under staves with no low notes (2026-12-09).
\\grechangedim{baselineskip}{0pt}{fixed}
\\grechangedim{lineskip}{3pt plus 1pt}{fixed}
\\grechangedim{lineskiplimit}{3pt}{fixed}
\\grechangedim{spacelinestext}{2.6ex}{fixed}
\\grechangecount{noteadditionalspacelinestextthreshold}{3}
% A score is not broken after its first line (a heading and one staff were left
% at a page's foot, «SHORT RESPONSORY», 2026-12-09), unless there is no other
% break: a ban set a chain of Compline hymns over the folio. Before its last line
% it is never broken (a lone «E u o u a e» began 21 pages, 2026-12-11).
\\grechangecount{clubpenalty}{5000}
\\grechangecount{widowpenalty}{10000}
\\grechangestyle{initial}{\\fontsize{28}{28}\\selectfont\\color{rubricred}}
\\grechangestyle{annotation}{\\small\\color{rubricred}}
% «Ant. 1» over the mode: at Gregorio's own height the mode was printed across
% the initial, on every numbered antiphon (21 December 2026).
\\newcommand{\\officeonelabel}{\\grechangedim{annotationraise}{-5pt}{fixed}}
\\newcommand{\\officetwolabels}{\\grechangedim{annotationraise}{4.5pt}{fixed}}
\\grechangedim{annotationseparation}{2.5pt}{fixed}
\\officeonelabel
\\def\\Vbar{{\\color{rubricred}\\gothVbar}}
\\def\\Rbar{{\\color{rubricred}\\gothRbar}}
\\let\\officegreheightstar\\greheightstar
\\def\\greheightstar{{\\color{rubricred}\\officegreheightstar}}
`
    : ''
}

% ── Chant Engraved Once ──────────────────────────────────────────────────────
% Each engraved chant's folio is written out, so the places it recurs can cite it.
\\newwrite\\chantpagesout
\\immediate\\openout\\chantpagesout=\\jobname.chants
\\newcommand{\\chantanchor}[1]{\\write\\chantpagesout{#1=\\thepage}}

% ── Liturgical Symbols ───────────────────────────────────────────────────────
\\usepackage{xspace}
\\newcommand{\\versicle}{{\\color{rubricred}\\char"2123}\\xspace}
\\newcommand{\\response}{{\\color{rubricred}\\char"211F}\\xspace}
\\newcommand{\\liturgicalcross}{{\\color{rubricred}\\ifcsname grecross\\endcsname\\grecross\\else\\dag\\fi}\\xspace}
% Boxed so that a line never breaks before the star or flex.
\\newcommand{\\psalmstar}{\\nobreak\\hbox{\\kern2pt{\\color{rubricred}\\normalfont\\small$*$}\\kern2pt}}
% The rising syllable's underline, always as close to the line: \\underline sets
% it below a descender, and under «my» or «your» it fell to the next line, over
% the word there (21 December 2026).
\\newsavebox{\\officeulbox}
\\newcommand{\\officeul}[1]{\\leavevmode\\begingroup\\sbox{\\officeulbox}{#1}\\dp\\officeulbox=0.4pt\\relax\\underline{\\usebox{\\officeulbox}}\\endgroup}
\\newcommand{\\psalmflex}{\\nobreak\\hbox{\\color{rubricred}\\dag}}

% ── Lypsautierant Under-Syllable Pointing ────────────────────────────────────
\\newbox\\lypsbox
\\newbox\\lypstmpbox
\\newdimen\\lypscx
\\newdimen\\lypsmkhalf
\\newdimen\\lypsdsca
\\newdimen\\lypsdscb
\\newcommand{\\lypsmarkfont}{\\fontsize{5}{5}\\selectfont}
\\newcommand{\\lypstbf}[1]{{\\fontencoding{T1}\\selectfont\\textbf{#1}}}
\\newcommand{\\lypsminus}{{\\fontencoding{OMS}\\selectfont\\char0}}
\\newcommand{\\lypsrow}[2][0pt]{%
  \\vskip#1\\relax
  \\hbox to \\wd\\lypsbox{\\kern\\lypscx\\hbox to 0pt{\\hss\\lypsmarkfont #2\\hss}\\hss}}
\\newif\\iflypsgoright
\\newcommand{\\lypsdsc}[2]{%
  \\setbox\\lypstmpbox=\\hbox{#1}\\lypsdsca=\\wd\\lypstmpbox
  \\setbox\\lypstmpbox=\\hbox{#2}\\lypsdscb=\\dimexpr\\lypsdsca+\\wd\\lypstmpbox\\relax
  \\ifdim\\dimexpr\\lypscx-\\lypsmkhalf\\relax<\\lypsdscb
    \\ifdim\\dimexpr\\lypscx+\\lypsmkhalf\\relax>\\lypsdsca
      \\lypsdsca=\\dimexpr\\lypsdsca-\\lypsmkhalf\\relax
      \\lypsdscb=\\dimexpr\\lypsdscb+\\lypsmkhalf\\relax
      \\ifdim\\dimexpr\\lypscx-\\lypsdsca\\relax>\\dimexpr\\lypsdscb-\\lypscx\\relax
        \\lypsgorighttrue
      \\else
        \\lypsgorightfalse
      \\fi
      \\ifdim\\lypsdsca<0pt \\lypsgorighttrue \\fi
      \\ifdim\\lypsdscb>\\wd\\lypsbox \\lypsgorightfalse \\fi
      \\iflypsgoright \\lypscx=\\lypsdscb \\else \\lypscx=\\lypsdsca \\fi
    \\fi
  \\fi
}
\\newcommand{\\lypsmark}[3]{%
  \\leavevmode
  \\begingroup
  \\setbox\\lypsbox=\\hbox{#2}%
  \\dp\\lypsbox=0pt
  \\setbox\\lypstmpbox=\\hbox{\\lypsmarkfont\\lypstbf{+}}%
  \\lypsmkhalf=0.5\\wd\\lypstmpbox
  \\lypscx=0.5\\wd\\lypsbox
  #1%
  \\ifdim\\lypscx<0pt \\lypscx=0pt \\fi
  \\ifdim\\lypscx>\\wd\\lypsbox \\lypscx=\\wd\\lypsbox \\fi
  \\vtop{\\baselineskip=0pt \\lineskip=0.25ex \\lineskiplimit=\\maxdimen
    \\copy\\lypsbox
    #3%
  }%
  \\endgroup
}
\\newcommand{\\lypsverse}[1]{{\\color{rubricred}\\raisebox{1ex}{\\tiny #1}}\\,}
\\newcommand{\\lypsrule}{\\rule{2ex}{.5pt}}

% ── Vertical Rhythm & Environments ───────────────────────────────────────────
\\newcommand{\\officevsm}{\\vspace{3pt}}
\\newcommand{\\officevmd}{\\vspace{6pt}}
\\newcommand{\\officevlg}{\\vspace{10pt}}

\\newenvironment{psalmverse}{%
  \\par\\officevsm
  \\begin{list}{}{%
    \\setlength{\\leftmargin}{${settings.verseIndentEm}em}%
    \\setlength{\\rightmargin}{0pt}%
    \\setlength{\\topsep}{0pt}%
    \\setlength{\\partopsep}{0pt}%
    \\setlength{\\itemsep}{0pt}%
    \\setlength{\\parsep}{0pt}%
    \\setlength{\\itemindent}{-0.8em}%
    \\setlength{\\listparindent}{-0.8em}%
  }%
  \\item\\relax
}{%
  \\end{list}%
  \\officevsm
}

% Set last in a strophe, keeps what follows it (the antiphon's repeating) in its column.
\\makeatletter\\newcommand{\\psalmversekept}{\\@endparpenalty=10000 \\def\\officevsm{\\par\\nobreak\\vspace{3pt}}}\\makeatother

% A psalm in one language, in two columns read down the left and then the right (the owner, 22 December
% 2026): a strophe is never parted, nor does a column run over the folio. Set ragged, each verse line is a
% paragraph of its own, hung as beside a translation: the ban on parting stands in the line's end.
\\newenvironment{psalmcolumns}{%
  \\par\\setlength{\\columnsep}{12pt}\\setlength{\\multicolsep}{0pt}\\setlength{\\premulticols}{3\\baselineskip}\\setlength{\\postmulticols}{0pt}\\setlength{\\maxbalancingoverflow}{0pt}%
  \\raggedcolumns\\begin{multicols}{2}\\raggedright\\interlinepenalty=10000\\relax\\def\\\\{\\par\\nobreak}%
}{%
  \\end{multicols}\\par\\penalty0
}

% Latin divides as Latin: with the English patterns it was «pop-ulórum», «immac-uláti», «repél-lite».
\\newlanguage\\pslatinpatterns
\\begingroup\\language=\\pslatinpatterns\\input{hyph-la-x-liturgic.tex}\\endgroup
\\newcommand{\\pslatin}{\\language=\\pslatinpatterns\\lefthyphenmin=2\\righthyphenmin=3\\relax}
\\hyphenpenalty=8000
\\exhyphenpenalty=8000
% A line with no good break stretches its spaces rather than run into the
% margin (74 pages of the main book had a word or a cue past it).
\\emergencystretch=1.5em
% No paragraph leaves a single line at the foot or the head of a page or
% column: a prayer's «God, for ever and ever.» or a rubric's «(p. 126).» was
% printed alone on the page after it.
\\clubpenalty=10000
\\makeatletter\\@clubpenalty=10000\\makeatother
\\widowpenalty=10000

\\begin{document}%
`;
}


/**
 * Between two rows of a pair of columns: a strophe goes over the page whole, in both. With room asked
 * for its first three lines only, the longer language ended overleaf beside nothing («both those on the
 * earth», Colossians 1 on 2 February; before that, «De torrénte in via bibet» alone under Psalm 110).
 */
const psalmRows = (rows: [string, string][]): string => rows
  .map(([l, r], i) => `${i ? `\n\\switchcolumn*[{\\officerowroom[13]{${l}}{${r}}}]\n` : ''}${l}\n\\switchcolumn\n${r}`).join('');

/**
 * A psalm in two columns that may run across pages. The translations divide
 * their strophes differently, so strophes are aligned only when they hold the
 * same verses (strophesMatch); the Gloria Patri is always aligned.
 */
function renderParallelPsalm(
  left: { strophes: string[]; doxology?: string },
  right: { strophes: string[]; doxology?: string },
  aligned: boolean,
): string {
  const verse = (st?: string) => (st ? `\\begin{psalmverse}\n${st}\n\\end{psalmverse}` : '');
  const column = (parts: string[]) => `\\raggedright\n${parts.join('\n')}`;
  const rows: [string, string][] = aligned && left.strophes.length === right.strophes.length
    ? left.strophes.map((st, k) => [verse(st), verse(right.strophes[k])])
    : [[left.strophes.map(verse).join('\n'), right.strophes.map(verse).join('\n')]];
  const body = psalmRows(rows.map(([l, r]) => [column([l]), column([r])]));
  const doxology = [column([verse(left.doxology)]), column([verse(right.doxology)])];
  const dox = left.doxology || right.doxology ? doxology.join('\n\\switchcolumn\n') : undefined;
  // A place to break after the columns: without it, the line that follows a
  // psalm ending at the foot of a page is set over the folio.
  return `\\begingroup\\setlength{\\columnsep}{10pt}${paracolWithDoxology(body, dox, doxologyRoom(doxology))}\\endgroup\\par\\penalty0`;
}

/** Measured: its pointing opens the lines, and six plain ones left «world without end. Amen.» overleaf, alone. */
const doxologyRoom = ([l, r]: string[]) => `\\officerowroom[13]{${l}}{${r}}`;

/**
 * The psalm's rows in two columns, and its Gloria Patri in columns of its own
 * after a check for room: inside one paracol the page broke within it («and to
 * the Holy Spirit:» / «as it was in the beginning»), 13 times in the main volume.
 */
function paracolWithDoxology(body: string, dox?: string, room = '\\needspace{6\\baselineskip}'): string {
  const rows = `\\begin{paracol}{2}\n${body}\n\\end{paracol}`;
  return dox ? `${rows}\n${room}\n\\begin{paracol}{2}\n${dox}\n\\end{paracol}` : rows;
}

/** A psalm in rows of strophes side by side (rowsByVerse), and its Gloria Patri. */
function renderVerseRows(rows: (readonly [string[], string[]])[], leftDoxology?: string, rightDoxology?: string): string {
  const verse = (st?: string) => (st ? `\\begin{psalmverse}\n${st}\n\\end{psalmverse}` : '');
  const column = (parts: string[]) => `\\raggedright\n${parts.map(verse).join('\n')}`;
  const all: [string, string][] = rows.map(([l, r]) => [column(l), column(r)]);
  const body = psalmRows(all);
  const doxology = [leftDoxology, rightDoxology].map((d) => column(d ? [d] : []));
  const dox = leftDoxology || rightDoxology ? doxology.join('\n\\switchcolumn\n') : undefined;
  return `\\begingroup\\setlength{\\columnsep}{10pt}${paracolWithDoxology(body, dox, doxologyRoom(doxology))}\\endgroup\\par\\penalty0`;
}

/**
 * A psalm said with its antiphon after every strophe (Psalm 95 at the Invitatory) is a block to each strophe:
 * each had two columns to itself, filled the left alone, and the last ran over the folio. The strophes and the
 * directions between them share one pair of columns.
 */
export function joinPsalmColumns(tex: string): string {
  return tex.replace(/\\end\{psalmverse\}\s*\\end\{psalmcolumns\}((?:(?!\\(?:begin|end)\{psalmcolumns\})[^]){0,900}?)\\begin\{psalmcolumns\}/g, (all, between: string) => {
    if (!/The antiphon is repeated|Repetitur antiphona/.test(between) || /\\begin\{(?:paracol|multicols)\}|\\officescore/.test(between)) return all;
    // A direction stays under the strophe it follows.
    return `\\psalmversekept\\end{psalmverse}\n\\nopagebreak${between.replace(/\\needspace\{[^}]*\}|\\nopagebreak(?:\[\d\])?|\\par\\penalty0/g, '')}`;
  });
}

/** A psalm or canticle, the Gospel canticles too: verses in strophes. */
const isSungVerse = (b: PsalterBlock) => b.type === 'psalm' || b.type === 'canticle' || b.type === 'gospel-canticle';

/** Latin, divided at the line's end by the Latin patterns. */
const inLatin = (tex: string) => `{\\pslatin ${tex}}`;

function renderBilingualText(
  latexLa: string,
  latexEn: string,
  mode: AreaLanguageMode,
  style: ElementTypographyStyle,
  baseFontSizePt: number,
  columnOrder: PsalterBookSettings['bilingualColumnOrder'] = 'en-la'
): string {
  if ((!latexLa.trim() && !latexEn.trim()) || (mode === 'la' && !latexLa.trim()) || (mode === 'en' && !latexEn.trim())) return '';
  // The same words in both languages print once, except a source reference
  // («(Ps 60, 2-3: CCL 39, 766)»), which each column has under its title.
  const sharedReference = mode === 'bilingual-side-by-side'
    && /^\([^()]*\d[^()]*\)$/.test(latexLa.replace(/\\[a-zA-Z]+\s*\{|[{}]/g, '').trim());
  if (mode === 'en' || (latexLa.trim() === latexEn.trim() && !sharedReference)) {
    return formatWithElementStyle(latexEn, style, baseFontSizePt);
  }
  if (mode === 'la') {
    return inLatin(formatWithElementStyle(latexLa, style, baseFontSizePt));
  }
  if (!latexLa.trim()) return latexEn.trim() ? formatWithElementStyle(latexEn, style, baseFontSizePt) : '';
  if (!latexEn.trim()) return inLatin(formatWithElementStyle(latexLa, style, baseFontSizePt));
  if (mode === 'bilingual-stacked') {
    return (
      inLatin(formatWithElementStyle(latexLa, style, baseFontSizePt)) +
      '\n\\officevsm\n' +
      formatWithElementStyle(latexEn, style, baseFontSizePt)
    );
  }
  // bilingual-side-by-side
  const [left, right] = columnOrder === 'la-en' ? [latexLa, latexEn] : [latexEn, latexLa];
  const column = (tex: string, own: ElementTypographyStyle) => {
    const set = formatWithElementStyle(tex, own, baseFontSizePt);
    return tex === latexLa ? inLatin(set) : set;
  };
  // Prose can be several pages long. Unlike stanza-sized minipages, these
  // columns must be able to continue onto the next page without clipping.
  return `\\begingroup\\setlength{\\columnsep}{12pt}\\begin{paracol}{2}\n${column(left, { ...style, align: 'left' })}\n\\switchcolumn\n${column(right, { ...style, align: 'left' })}\n\\end{paracol}\\endgroup`;
}


/** Paragraphs side by side in rows, each row's two paragraphs beginning level, 4pt apart. */
export function renderBilingualRows(
  latin: string[],
  english: string[],
  style: ElementTypographyStyle,
  baseFontSizePt: number,
  columnOrder: PsalterBookSettings['bilingualColumnOrder'] = 'en-la',
): string {
  const cell = (html: string, first: boolean) => `${first ? '' : '\\vspace{4pt}'}${formatWithElementStyle(htmlToLatex(html), { ...style, align: style.align === 'center' ? 'center' : 'left' }, baseFontSizePt)}`;
  const body = latin.map((la, i) => {
    const [left, right] = columnOrder === 'la-en' ? [la, english[i]] : [english[i], la];
    const room = i === 0 ? '' : `\n\\switchcolumn*[\\officerowroom{${cell(left, false)}}{${cell(right, false)}}]\n`;
    return `${room}${cell(left, i === 0)}\n\\switchcolumn\n${cell(right, i === 0)}`;
  }).join('');
  return `\\begingroup\\setlength{\\columnsep}{12pt}\\begin{paracol}{2}\n${body}\n\\end{paracol}\\endgroup`;
}

/** The Prænotanda's tables; their headings are in English only in an English book. */
export function renderTableLatex(
  table: BookTable,
  mode: AreaLanguageMode,
  segments: { table: BookTable; heading?: string }[] = [{ table }],
): string {
  const english = mode === 'en';
  const head = (english && table.headEn ? table.headEn : table.headLa) ?? [];
  const last = table.columns.length - 1;
  const spec = table.columns
    .map((kind, i) => {
      if (kind === 'X') return '>{\\raggedright\\arraybackslash}X';
      if (table.calendar && i === last) return '>{\\itshape}l';
      return kind;
    })
    .join('');
  const headLine = (cells: string[]) => {
    const out: string[] = [];
    cells.forEach((cell, i) => {
      if (cell === '<') return;
      let span = 1;
      while (cells[i + span] === '<') span += 1;
      const text = cell.includes('\n')
        ? `\\begin{tabular}[b]{@{}c@{}}${cell.split('\n').map(escLtx).join('\\\\')}\\end{tabular}`
        : escLtx(cell);
      const edge = `${i === 0 ? '@{}' : ''}c${i + span - 1 === last ? '@{}' : ''}`;
      out.push(`\\multicolumn{${span}}{${edge}}{${text}}`);
    });
    return `${out.join(' & ')} \\\\`;
  };
  const headTex = head.length
    ? `\\toprule\n${head.map(headLine).join('\n')}\n\\midrule\n\\endhead\n`
    : '';
  // A row ends «\\*» where the page may not break after it: before a
  // further celebration of the same day, around a month heading, and in
  // the month's closing rows and notes. A completed month may end a page.
  const bodyTex = segments.map(({ table: part, heading }) => {
    const rows = english ? part.rowsEn : part.rowsLa;
    const notes = (english ? part.notesEn : undefined) ?? part.notes ?? [];
    // In both languages the Calendar names each celebration in Latin with its English under it.
    const both = !english && mode !== 'la' && part.calendar;
    const under = (la: string, en: string | undefined) =>
      both && en && en !== la ? `${escLtx(la)}\\newline{\\itshape ${escLtx(en)}}` : escLtx(la);
    const keepLast = part.calendar ? 3 : notes.length ? 2 : 0;
    const body = rows.map((cells, i) => {
      const bound = (part.calendar && rows[i + 1]?.[0] === '') ||
        (heading !== undefined && i < 2) ||
        (i >= rows.length - keepLast && (i < rows.length - 1 || notes.length > 0));
      const tex = `${cells.map((c, j) => j === 3 ? under(c, part.rowsEn[i]?.[3]) : escLtx(c)).join(' & ')} \\\\`;
      return bound ? tex.replace(/\\\\$/, '\\\\*') : tex;
    }).join('\n');
    const notesTex = notes.map((note, i) =>
      `\\multicolumn{${table.columns.length}}{@{}p{\\linewidth}@{}}{\\rule{0pt}{2.2ex}\\raggedright\\itshape\\color{rubricred}${both && part.notesEn?.[i] && part.notesEn[i] !== note ? `${escLtx(note)}\\newline ${escLtx(part.notesEn[i])}` : escLtx(note)}} ${i < notes.length - 1 ? '\\\\*' : '\\\\'}`,
    ).join('\n');
    const title = heading === undefined ? '' :
      `\\noalign{\\vskip 8pt}\n\\multicolumn{${table.columns.length}}{@{}p{\\linewidth}@{}}{${heading}} \\\\*\n`;
    return `${title}${body}${notesTex ? `\n${notesTex}` : ''}`;
  }).join('\n');
  const env = table.columns.includes('X') ? 'xltabular' : 'longtable';
  const open = env === 'xltabular' ? `\\begin{xltabular}{\\linewidth}{@{}${spec}@{}}` : `\\begin{longtable}[c]{@{}${spec}@{}}`;
  return `\\begingroup\\footnotesize\\setlength{\\tabcolsep}{3pt}\\setlength{\\LTpre}{2pt}\\setlength{\\LTpost}{4pt}
${open}
${headTex}${bodyTex}${head.length ? '\n\\bottomrule' : ''}
\\end{${env}}\\endgroup`;
}

/**
 * Sets a block's footnotes at their calls. The notes are called in the Latin;
 * an English-only book calls them at the end of the paragraph instead, and
 * in a bilingual book they are printed once, with the Latin. Side by side,
 * only the marks go in the columns and the notes follow the columns, so that
 * they fall to the foot of the page rather than closing the columns.
 */
const RUN_IN_LABEL = /^(?:Ad (?:I|II) Vesperas|Ad Laudes matutinas|Vel(?:, pro religioso)?|Pro (?:un[oa](?: martyre)?|pluribus|virgine(?: et martyre)?|religiosa|presbytero|papa vel episcopo)):\s/;

function footnotedTexts(block: PsalterBlock, mode: AreaLanguageMode, inColumns = false): { la: string; en: string; after: string } {
  // A responsory's star goes with the words to be repeated, never alone at the end of a line.
  const starred = (t: string) => (block.type === 'responsory' ? t.replace(/ \* (?=\S)/g, ' *\u00a0') : t);
  // «Pro virgine: Veniénte Sponso…»: the label run into an antiphon is red, as where it has its own line.
  const labelled = block.type === 'prose' && RUN_IN_LABEL.test(block.textLa);
  const label = (latex: string) => labelled ? latex.replace(/^([^:]{1,60}:)\s+/, '{\\color{rubricred}\\textit{$1}} ') : latex;
  const la = label(htmlToLatex(starred(block.textLa)));
  const en = label(htmlToLatex(starred(block.textEn)));
  const notes = block.footnotes;
  if (!notes) return { la, en, after: '' };
  const sideBySide = !inColumns && mode === 'bilingual-side-by-side' && block.textLa !== block.textEn;
  const called: string[] = [];
  const note = (n: string) => {
    if (!notes[n]) return '';
    if (!sideBySide) return `\\footnote[${n}]{\\raggedright ${escLtx(notes[n])}}`;
    called.push(n);
    return `\\footnotemark[${n}]`;
  };
  // Notes called together are parted: «76, 77, 78», not «767778».
  const apart = (latex: string) => latex.replace(/(\[\[fn:\d+\]\])(?=\[\[fn:)/g, '$1\\textsuperscript{,\\,}');
  const set = (latex: string) => apart(latex).replace(FOOTNOTE_CALL, (_m, n: string) => note(n));
  const texts = mode === 'en' && !block.textEn.includes('[[fn:')
    ? { la: set(la), en: `${set(en)}${set([...block.textLa.matchAll(FOOTNOTE_CALL)].map((m) => m[0]).join(''))}` }
    : { la: set(la), en: set(en) };
  const after = called.map((n) => `\\footnotetext[${n}]{\\raggedright ${escLtx(notes[n])}}`).join('');
  if (inColumns && mode === 'bilingual-side-by-side' && !block.textEn.includes('[[fn:')) texts.en = withBlankNotes(texts.la, texts.en, notes);
  return { ...texts, after };
}

/**
 * The English column's empty notes, one for each note the Latin beside it
 * calls, each at the place in the English as far through it as its call is
 * through the Latin, so that it falls on the same page as the note it matches.
 * Only between words at the outer level, never inside a command's argument.
 */
function withBlankNotes(la: string, en: string, notes: Record<string, string>): string {
  const calls = [...la.matchAll(/\\footnote\[([^\]]+)\]/g)].map((m) => ({ n: m[1], at: m.index! / Math.max(1, la.length) }));
  if (!calls.length) return en;
  const gaps: number[] = [];
  let depth = 0;
  for (let i = 0; i < en.length; i++) {
    const c = en[i];
    if (c === '\\') { i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === ' ' && depth === 0) gaps.push(i);
  }
  const place = (at: number) => {
    const target = at * en.length;
    return gaps.length ? gaps.reduce((best, g) => (Math.abs(g - target) < Math.abs(best - target) ? g : best), gaps[0]) : en.length;
  };
  const inserts = calls.map((c) => ({ pos: place(c.at), tex: `\\officeblanknote{${c.n}}{\\raggedright ${escLtx(notes[c.n] || '')}}` }));
  let out = en;
  for (const ins of [...inserts].sort((a, b) => b.pos - a.pos)) out = `${out.slice(0, ins.pos)}${ins.tex}${out.slice(ins.pos)}`;
  return out;
}

/**
 * A block set inside a section-long pair of columns, or null when it must be
 * set on its own. Each block begins at a synchronised point in the left
 * column; one printed the same in both languages spans the columns. Inside one
 * continuous pair of columns the footnotes fall to the foot of the page.
 */
function continuousColumnsLatex(block: PsalterBlock, section: BookSection, settings: PsalterBookSettings): string | null {
  const mode = textDisplayLanguage(block, blockLanguageMode(block, section, settings));
  if (mode !== 'bilingual-side-by-side' || block.table || block.listNumber !== undefined || block.gabcScore ||
    block.type === 'day-heading' || block.type === 'hour-heading') return null;
  const style = settings.elementStyles[blockStyleKey(block)];
  const { la, en } = footnotedTexts(block, mode, true);
  if (!la.trim() && !en.trim()) return '';
  if (la.trim() === en.trim() || !la.trim() || !en.trim()) {
    return `\\switchcolumn[0]*[{\\officevsm\n${formatWithElementStyle(en.trim() ? en : la, style, settings.baseFontSizePt)}}]`;
  }
  const [left, right] = settings.bilingualColumnOrder === 'la-en' ? [la, en] : [en, la];
  const styled = (text: string) => formatWithElementStyle(text, { ...style, align: 'left' }, settings.baseFontSizePt);
  // Kept whole when either paragraph is too short to break (\\officerowcheck).
  const column = (text: string) => `\\officevsm\n{\\ifofficekeeprow\\interlinepenalty10000 \\fi\n${styled(text)}\\par}`;
  const heads = /heading|subtitle/.test(block.type);
  return `\\switchcolumn[0]*\n\\officerowcheck{${styled(left)}}{${styled(right)}}\n${heads ? '\\officeheadingrow\n' : ''}${column(left)}\n\\switchcolumn[1]\n${heads ? '\\ifofficerowbreak\\newpage\\fi\n' : ''}${column(right)}\\global\\officerightgoal=\\pagegoal`;
}

/** A running head short enough for one line: a long «A — B — C» title keeps its ends. */
export function runningHeadText(title: string): string {
  const parts = title.split(/\s+—\s+/);
  // «Common of One Holy Man or Woman — or of Several — or Holy Women»: the first names it.
  if (title.length > HEAD_FITS && parts.length > 2 && parts.slice(1).every((part) => /^(?:or|aut|vel)\s/i.test(part))) return headCase(fitHead(parts[0]));
  return headCase(fitHead(title.length > 40 && parts.length > 2 ? `${parts[0]} — ${parts[parts.length - 1]}` : title));
}

/** A hymn with more syllables than this under its notes does not end on the page it begins. */
const LONG_HYMN_SYLLABLES = 140;

/** About as many characters as a running head holds in small capitals. */
const HEAD_FITS = 66;
const headLength = (head: string) => head.replace(/\\[a-zA-Z]+\s*|[{}\\]/g, '').length;
/**
 * A running head too long for its line is shortened as a book would, not cut
 * off with «…»: a feast by the name it is known by («2 November — All Souls’
 * Day»), a saint without his titles («1 October — Saint Thérèse of the Child
 * Jesus»), and a part of the General Instruction by its own title.
 */
export function fitHead(head: string): string {
  // One title on two lines of the source, not a day and its Hour.
  head = head.replace(/(Our Lord Jesus Christ) — (?=King of the Universe)/i, '$1, ').replace(/(Domini nostri Iesu Christi) — (?=universorum Regis)/i, '$1, ');
  if (headLength(head) <= HEAD_FITS) return head;
  const parts = head.split(/\s+—\s+/);
  const last = parts[parts.length - 1];
  const known = last.match(/\(([^()]+)\)\s*$/)?.[1];
  // Several saints keep their names and lose what each was: «Saints Cornelius and Cyprian», never «Saints Cornelius».
  const names = /^Saints /i.test(last)
    ? last.replace(/,? (?:Popes?|Bishops?|Priests?|Monks?|Abbots?|Deacons?|Martyrs?|Virgins?|Religious)(?=,|$)/gi, '').replace(/,(?= and )/gi, '').replace(/,+$/, '') : '';
  const pair = names.match(/^(.*?)(?:,| and) .* and (Companions)$/i);
  const shorter = [
    names && names !== last ? [...parts.slice(0, -1), names].join(' — ') : '',
    pair ? [...parts.slice(0, -1), `${pair[1]} ${pair[2] === pair[2].toUpperCase() ? 'AND' : 'and'} ${pair[2]}`].join(' — ') : '',
    known ? [...parts.slice(0, -1), known].join(' — ') : '',
    // (A part of the Instruction is not cut at a comma while it fits whole: «V. On the Third».)
    /^[IVX]+\. /.test(last) && headLength(last) <= HEAD_FITS ? last : '',
    parts.length > 1 && last.includes(', ') ? [...parts.slice(0, -1), last.split(', ')[0]].join(' — ') : '',
    parts.length > 1 ? last : '',
    parts.length > 1 && last.includes(', ') ? last.split(', ')[0] : '',
    // A long title of its own ends before its last «or» or «and» that leaves it short
    // enough: «VII. On the Manner of Joining the Hours of the Office to the Mass».
    ...[...last.matchAll(/\s(?:or|and)\s/gi)].reverse().map((m) => last.slice(0, m.index)),
  ].filter(Boolean);
  return shorter.find((h) => headLength(h) <= HEAD_FITS) ?? shorter[shorter.length - 1] ?? head;
}

const ROMAN = /^(?=[IVXLC])(?:C[D]|D?C{0,3})(?:X[CL]|L?X{0,3})(?:I[XV]|V?I{0,3})$/;
const MINOR_WORDS = new Set(['de', 'da', 'la', 'a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'within', 'after', 'before', 'until']);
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
    }).replace(/\bDe’ (?=Pazzi)/, 'de’ ').replace('Tae-Gŏn', 'Tae-gŏn').replace('Ha-Sang', 'Ha-sang');
  }).join('');
}

/** A chant's identity: its notation, whatever its headers. */
export function chantKey(gabc: string): string {
  const at = gabc.indexOf('%%');
  const body = (at >= 0 ? gabc.slice(at + 2) : gabc).replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha1').update(body).digest('hex').slice(0, 16);
}

/** Whether a block's score is engraved under these settings. */
export function rendersChant(block: PsalterBlock, settings: PsalterBookSettings): boolean {
  if (!block.gabcScore) return false;
  if (settings.renderChantScores === 'all') return true;
  return settings.renderChantScores === 'antiphons-only' && (
    block.type === 'invitatory-antiphon' || block.type === 'psalm-antiphon' || block.type === 'gospel-canticle-antiphon');
}

/** Engraving each chant once: what this division engraves, and where the rest are. */
export interface ChantOnce {
  /** Chants whose first place in the book is in this division. */
  engrave: Set<string>;
  /** The folio of each chant's score, once it is known. */
  pages: Record<string, number>;
}

const CHANT_REF_LA = '\u0000CHANTREFLA\u0000';
const CHANT_REF_EN = '\u0000CHANTREFEN\u0000';

function firstLine(html: string): string {
  return html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div)>/gi, '\n').replace(/<[^>]+>/g, '')
    .split('\n').map((line) => line.trim()).find(Boolean) ?? '';
}

/**
 * A chant engraved elsewhere in the book: its text, with the page of its
 * score in red. A hymn or the Te Deum is cited by its first line.
 */
function renderChantCue(
  block: PsalterBlock,
  section: BookSection,
  settings: PsalterBookSettings,
  gabcCounter: { count: number },
  gabcFiles: Record<string, string>,
  page: number | undefined,
): string {
  const folio = page ? String(page) : '?';
  // The cue may go to a line of its own («cantus, p. 836» ran 45pt into the
  // margin after an antiphon that filled its line): \hfil\penalty\hfilneg.
  const ref = (word: string) => `\\nobreak\\hfil\\penalty50\\hfilneg\\quad\\mbox{\\color{rubricred}\\footnotesize\\textit{${word}, p.~${folio}}}`;
  const incipit = block.type === 'hymn' || block.type === 'te-deum';
  // A chant that sets a whole canticle with its responses («Salus et glória…
  // R/. Allelúia») is cued by its opening, to the first response or star.
  // The Latin's length decides for both columns, and a short responsory is whole in both
  // («Give ear, Lord, and have mercy …» stood beside its Latin in full).
  const long = block.responsoryKind !== 'short' && block.textLa.length > 200;
  const opening = (text: string) => {
    const at = text.search(/\s(?:[RV]\/\.?|℟\.|℣\.|\*)\s/);
    return at > 0 && long ? `${text.slice(0, at).replace(/[.,;:]$/, '')}\u00a0…` : text;
  };
  const cue: PsalterBlock = {
    ...block,
    gabcScore: undefined,
    textLa: `${incipit ? firstLine(block.textLa).replace(/[\s,;:.]+$/, '') : opening(block.textLa)}${CHANT_REF_LA}`,
    textEn: `${incipit ? hymnCue(firstLine(block.textEn)) : opening(block.textEn)}${CHANT_REF_EN}`,
  };
  const label = (word: string) => block.type === 'hymn' ? `{\\color{rubricred}\\textit{${word}.}}\\enspace ` : '';
  const latex = incipit
    ? `\\officevsm\n${renderBilingualText(
      `${label('Hymnus')}${htmlToLatex(cue.textLa)}`,
      `${label('Hymn')}${htmlToLatex(cue.textEn)}`,
      textDisplayLanguage(block, blockLanguageMode(block, section, settings)),
      settings.elementStyles.antiphon, settings.baseFontSizePt, settings.bilingualColumnOrder,
    )}`
    : renderSingleBlockLatex(cue, section, settings, gabcCounter, gabcFiles);
  return latex.split(CHANT_REF_LA).join(ref('cantus')).split(CHANT_REF_EN).join(ref('chant'));
}

/**
 * A short red label in both languages («Year C · Anno C», «At the Benedictus ·
 * Ad Benedictus») as one line, each half over its column: columns for one
 * line cannot keep it with what follows, and leave it over the folio.
 */
function bilingualLabelLatex(la: string, en: string, settings: PsalterBookSettings): string {
  const mode = settings.areaLanguages.rubrics || 'en';
  const style = settings.elementStyles.rubric;
  if (mode !== 'bilingual-side-by-side' || la === en) {
    return renderBilingualText(`\\textit{${la}}`, `\\textit{${en}}`, mode, style, settings.baseFontSizePt, settings.bilingualColumnOrder);
  }
  const [left, right] = settings.bilingualColumnOrder === 'la-en' ? [la, en] : [en, la];
  const size = settings.baseFontSizePt * (style.fontSizeScale ?? 1);
  return `\\needspace{3\\baselineskip}{\\noindent\\fontsize{${size.toFixed(1)}pt}{${(size * 1.22).toFixed(2)}pt}\\selectfont\\color{rubricred}\\itshape `
    + `\\makebox[\\dimexpr0.5\\linewidth+6pt\\relax][l]{${left}}${right}\\par}\\nopagebreak[4]`;
}

/** The canticle a Gospel-canticle antiphon belongs to, by its Hour. */
function gospelCanticleOf(block: PsalterBlock): { la: string; en: string } | undefined {
  if (block.type !== 'gospel-canticle-antiphon') return undefined;
  if (block.hourKey === 'lauds') return { la: 'Ad Benedictus', en: 'At the Benedictus' };
  if (block.hourKey === 'compline') return { la: 'Ad Nunc dimittis', en: 'At the Nunc dimittis' };
  if (/^vespers/.test(block.hourKey ?? '')) return { la: 'Ad Magnificat', en: 'At the Magnificat' };
  return undefined;
}

/**
 * The red label an engraved antiphon stands under, as the text's «Ant. 2» or
 * «Ad Magnificat» would: a score shows only its mode.
 */
function chantLabelLatex(block: PsalterBlock, settings: PsalterBookSettings): string {
  const canticle = gospelCanticleOf(block);
  const little = { terce: ['Ad Tertiam', 'At Terce'], sext: ['Ad Sextam', 'At Sext'], none: ['Ad Nonam', 'At None'] };
  const [la, en] = canticle ? [canticle.la, canticle.en]
    : block.littleHour ? little[block.littleHour]
    : block.type === 'psalm-antiphon' && block.antiphonNum ? [`Ant. ${block.antiphonNum}`, `Ant. ${block.antiphonNum}`]
    : [];
  if (!la || !en) return '';
  // It keeps room for the score's first staff too, or it is left alone at the foot of
  // the page while its score goes over (70 pages ended «At the Magnificat»).
  return `\\needspace{\\dimexpr2.5\\baselineskip+2\\officechantstaff\\relax}${bilingualLabelLatex(escLtx(la), escLtx(en), settings)}`;
}

/**
 * Whether the last antiphon was engraved with its score. A canticle the score
 * sings whole (Apc 19) prints its Latin only when the score is not there: cited
 * from another page («cantus, p. 62») or not set at all.
 */
let antiphonScoreEngraved = false;

function renderSingleBlockLatex(
  block: PsalterBlock,
  section: BookSection,
  settings: PsalterBookSettings,
  gabcCounter: { count: number },
  gabcFiles: Record<string, string>,
  chant?: ChantOnce & { done: Set<string> },
): string {
  if (block.foldedTextLa && !block.textLa && !antiphonScoreEngraved) block = { ...block, textLa: block.foldedTextLa };
  const langMode = textDisplayLanguage(block, blockLanguageMode(block, section, settings));
  const styleKey = blockStyleKey(block);
  const elStyle = settings.elementStyles[styleKey];
  const out: string[] = [];

  if (block.table) return `\\officevsm\n${renderTableLatex(block.table, langMode)}`;

  // An antiphon for one year of the Sunday cycle is headed by its year.
  if (block.ocoYear && block.type.endsWith('antiphon')) {
    const years = (block.ocoYears ?? [block.ocoYear]).map((y) => y.toUpperCase());
    // Over a score, it keeps room for the canticle's label and the first staff as well.
    const scoreRoom = block.gabcScore && rendersChant(block, settings) ? '\\needspace{\\dimexpr4\\baselineskip+2\\officechantstaff\\relax}' : '';
    out.push(`${scoreRoom}\\officevsm`, bilingualLabelLatex(`Anno ${years.join(' et ')}`, `Year${years.length > 1 ? 's' : ''} ${years.join(' and ')}`, settings), '\\nopagebreak[4]');
  }

  if (block.listNumber !== undefined) {
    const { la, en, after } = footnotedTexts(block, langMode);
    const content = renderBilingualText(la, en, langMode, elStyle, settings.baseFontSizePt, settings.bilingualColumnOrder);
    return `\\begin{list}{}{\\setlength{\\leftmargin}{22pt}\\setlength{\\labelwidth}{16pt}\\setlength{\\labelsep}{6pt}}\\item[\\textbf{${block.listNumber}.}] ${content}\\end{list}${after}`;
  }

  // Running header & TOC hooks for day and hour headings
  if (block.type === 'day-heading') {
    // A feast is looked for by its date: the date comes first, above the name.
    const inHeadingLanguage = (la?: string, en?: string) => {
      if (!la && !en) return '';
      if (langMode === 'la' || !en) return la ?? '';
      if (langMode === 'en' || !la || la === en) return en;
      return `${en} · ${la}`;
    };
    const date = inHeadingLanguage(block.headingDateLa, block.headingDateEn);
    const rank = inHeadingLanguage(block.headingRankLa, block.headingRankEn);
    const name = langMode === 'la' ? escLtx(block.textLa) : escLtx(block.textEn);
    const titleForMark = date ? `${escLtx(date)} — ${name}` : name;
    const headMark = runningHeadText(titleForMark);
    out.push('\\officeheadingspace\\officevlg');
    out.push(`\\markboth{${headMark}}{${headMark}}`);
    if (settings.includeTableOfContents) {
      out.push(`\\addcontentsline{toc}{section}{${titleForMark}}`);
    }
    if (date || rank) {
      // One line: the date, the name, and the rank after it in small italics.
      const rankLatex = rank
        ? `\\quad\\mbox{\\normalfont\\small\\itshape\\color{rubricred}${escLtx(rank)}}`
        : '';
      // In the bilingual settings the name is in both languages on the line, as the date and the rank are
      // (the running head and the table of contents keep the one name).
      // A day keeps its month («28» stood on a line over «September · SAINT WENCESLAUS»).
      // «SAINT», «OF THE» go with the word after them: «28 September · SAINT» ended a line.
      const printedName = escLtx(inHeadingLanguage(block.textLa, block.textEn))
        .replace(/(?<![\p{L}~])((?:(?:OF|AND|ET|DE|THE|SAINTS?|SS?\.|BLESSED|HOLY|VIRGIN) )+)(?=\p{L})/giu, (m) => m.replace(/ /g, '~'));
      out.push(formatWithElementStyle(`${date ? `${date.length > 30 ? escLtx(date) : escLtx(date).replace(/(\d) (?=\p{L})/gu, '$1~')}${date.length > 30 ? '\\\\ ' : '\\enspace·\\enspace '}` : ''}${printedName}${rankLatex}`,
        elStyle, settings.baseFontSizePt));
      out.push('\\nopagebreak[4]');
      return out.join('\n');
    }
    // A long title in several lines of the source keeps them: «… IN ORDINARY TIME \\ OUR LORD JESUS CHRIST \\ …».
    const lines = (t: string) => (t.length > 33 ? escLtx(t).replace(/\s+—\s+/g, '\\\\ ') : escLtx(t));
    out.push(
      renderBilingualText(
        lines(block.textLa),
        lines(block.textEn),
        langMode,
        elStyle,
        settings.baseFontSizePt,
          settings.bilingualColumnOrder
      )
    );
    out.push('\\nopagebreak[4]');
    return out.join('\n');
  }

  if (block.type === 'hour-heading') {
    const hourForMark =
      langMode === 'la' ? escLtx(block.textLa) : escLtx(block.textEn);
    out.push('\\officeheadingspace\\officevmd');
    out.push(`\\markright{${hourForMark}}`);
    if (settings.includeTableOfContents) {
      out.push(`\\addcontentsline{toc}{subsection}{${hourForMark}}`);
    }
    out.push(
      renderBilingualText(
        escLtx(block.textLa),
        escLtx(block.textEn),
        langMode,
        elStyle,
        settings.baseFontSizePt,
          settings.bilingualColumnOrder
      )
    );
    out.push('\\nopagebreak[4]');
    return out.join('\n');
  }

  // Antiphons & Hymns with optional GABC score
  const isAntiphon =
    block.type === 'invitatory-antiphon' ||
    block.type === 'psalm-antiphon' ||
    block.type === 'gospel-canticle-antiphon';

  const shouldRenderChant =
    Boolean(block.gabcScore) &&
    (settings.renderChantScores === 'all' ||
      (settings.renderChantScores === 'antiphons-only' && isAntiphon));

  if (isAntiphon) antiphonScoreEngraved = false;
  if (shouldRenderChant && block.gabcScore) {
    let anchor: string | undefined;
    if (chant) {
      const key = chantKey(block.gabcScore);
      if (!chant.engrave.has(key) || chant.done.has(key)) {
        return renderChantCue(block, section, settings, gabcCounter, gabcFiles, chant.pages[key]);
      }
      chant.done.add(key);
      anchor = key;
    }
    if (isAntiphon) antiphonScoreEngraved = true;
    // A numbered antiphon's «Ant. 2» goes over the initial; a canticle's
    // («At the Benedictus») is too long for it and stands above the score.
    const overInitial = block.type === 'psalm-antiphon' && block.antiphonNum ? `Ant. ${block.antiphonNum}` : undefined;
    const label = overInitial ? '' : chantLabelLatex(block, settings);
    // The label asks for the score's room with its own, and the score then asks for none: the page broke between them.
    const keptUnderLabel = Boolean(label) && isAntiphon;
    if (keptUnderLabel && !block.ocoYear) out.push('\\needspace{\\dimexpr2.8\\baselineskip+2\\officechantstaff\\relax}');
    if (label) out.push('\\officevsm', label, '\\nopagebreak[4]');
    const gabcName = `chant-${gabcCounter.count++}`;
    gabcFiles[`${gabcName}.gabc`] = buildGabcFile(
      block.textLa.slice(0, 40) || gabcName, block.gabcScore, settings.gabcAnnotateMode, overInitial,
    );
    const plainScore = anchor
      ? `\\officescoreanchored${keptUnderLabel ? 'kept' : ''}{${gabcName}.gtex}{${anchor}}`
      : `\\officescore${keptUnderLabel ? 'kept' : ''}{${gabcName}.gtex}`;
    // Two labels over the initial («Ant. 1», then the mode) stand higher than one.
    const twoLabels = (gabcFiles[`${gabcName}.gabc`].match(/^annotation:/gm) ?? []).length > 1;
    const score = twoLabels ? `\\officetwolabels ${plainScore}\\officeonelabel` : plainScore;
    // English under the notes: the hymn is still named, and cited elsewhere, by its Latin.
    const incipit = block.englishScore ? `\\needspace{\\dimexpr1.5\\baselineskip+2\\officechantstaff\\relax}{\\noindent\\color{rubricred}\\footnotesize\\textit{${escLtx(hymnIncipit(block.textLa))}}\\par}\\nopagebreak[4]` : '';
    // A chanted hymn side by side: the Latin as sung on the left, its English in a
    // narrow column beside it, both free to run over the page. (Sung in English,
    // `englishHymns: 'sung-always'`, the other way about.)
    // The invitatory psalm is set so too, strophe by strophe, its longer lines hung.
    const share = translationBeside(block, langMode, settings);
    if (share) {
      const [sungText, beside] = block.englishScore ? [block.textEn, block.textLa] : [block.textLa, block.textEn];
      // (`htmlToLatex` ends the lines itself: a second `\\` after its own took the star meant for the Amen's line.)
      const stanzaLines = (text: string) => htmlToLatex(text).replace(/(\\\\(?:\[[^\]]*\])?)[ \t]*\n/g, '$1 ').replace(/\n\s*\n/g, '\\par\\smallskip ').replace(/\n/g, '\\\\ ').replace(/\\\\ (?=Amen\.?\s*$)/, '\\\\* ');
      const english = block.type === 'psalm'
        ? htmlToLatex(beside).split('\n').filter((l) => l.trim()).map((l) => `\\hangindent=1em\\hangafter=1 ${l.trim()}`).join('\\par ')
        // The Amen is not carried over the page alone.
        : stanzaLines(beside);
      // Stanzas the score does not carry are printed under it.
      const rest = block.type === 'psalm' ? '' : hymnTextAfterScore(sungText, block.gabcScore);
      const sung = incipit ? `${incipit}\n\\officevsm\n${score}` : score;
      const left = rest ? `${sung}\n\\officevsm\n${htmlToLatex(rest)}` : sung;
      // The room is kept before the columns part: kept by the score within its own, the notes went
      // to the next page and left the translation's first lines behind.
      const psalmLines = block.type === 'psalm' ? beside.split('\n').reduce((n, l) => n + Math.ceil(l.trim().length / 32), 0) : 0;
      out.push(`\\needspace{\\dimexpr${incipit ? '2' : '0.5'}\\baselineskip+2\\officechantstaff\\relax}`);
      if (psalmLines) out.push(`\\needspace{${(psalmLines * 0.85).toFixed(1)}\\baselineskip}`);
      // A hymn that is sure to run over the page outlasts the text beside it, and left a third of the
      // next page empty (Corpus Christi, the Paschal hymns): its score has the whole width, the text under it in two columns.
      const sungSyllables = (block.gabcScore.match(/[^\s()]\(/g) ?? []).length;
      if (block.type === 'hymn' && sungSyllables > LONG_HYMN_SYLLABLES) {
        const stanzas = beside.trim().split(/\n\s*\n|\n(?=\d+\.\s)/);
        const half = Math.ceil(stanzas.length / 2);
        const column = (part: string[]) => `{\\footnotesize\\raggedright\\setlength{\\parindent}{0pt} ${stanzaLines(part.join('\n\n'))}\\par}`;
        out.push('\\officevsm', left, '\\officevsm',
          `\\begin{paracol}{2}\n${column(stanzas.slice(0, half))}\n\\switchcolumn\n${column(stanzas.slice(half))}\n\\end{paracol}\\par`);
        return out.join('\n');
      }
      out.push('\\officevsm',
        `\\begingroup\\setlength{\\columnsep}{10pt}\\columnratio{${share}}\\begin{paracol}{2}\n${left}\n\\switchcolumn\n{\\footnotesize\\raggedright\\setlength{\\parindent}{0pt} ${english}\\par}\n\\end{paracol}\\endgroup\\columnratio{0.5}\\par`);
      return out.join('\n');
    }
    if (incipit) out.push(incipit);
    out.push('\\officevsm', score);
    if (block.type === 'hymn' && langMode === 'en' && !block.englishScore && block.textEn !== block.textLa) {
      const remainingLatin = hymnTextAfterScore(block.textLa, block.gabcScore);
      if (remainingLatin) out.push('\\officevsm', htmlToLatex(remainingLatin));
    }
    const prose = (text: string) => !settings.reprintSungText && textIsSung(text, block.gabcScore!)
      ? '' : htmlToLatex(block.type === 'hymn' && !settings.reprintSungText ? hymnTextAfterScore(text, block.gabcScore!) : text);
    // An antiphon's translation under its score is marked as the antiphon it is, as where it has no score.
    const marked = (text: string) => text && isAntiphon ? `{\\color{rubricred}\\textit{Ant.}}\\enspace ${text}` : text;
    const translation = renderBilingualText(
      marked(prose(block.textLa)), marked(prose(block.textEn)), langMode, elStyle,
      settings.baseFontSizePt, settings.bilingualColumnOrder,
    );
    if (translation) out.push('\\officevsm', translation);
    return out.join('\n');
  }

  if (isAntiphon) {
    out.push('\\officevmd');
    const canticle = gospelCanticleOf(block);
    const prefixLa = block.antiphonNum
      ? `{\\color{rubricred}\\mbox{\\textit{Ant. ${escLtx(block.antiphonNum)}}}}\\enspace `
      : `{\\color{rubricred}\\textit{${canticle ? `${canticle.la}, ant.` : 'Ant.'}}}\\enspace `;
    const prefixEn = block.antiphonNum
      ? `{\\color{rubricred}\\mbox{\\textit{Ant. ${escLtx(block.antiphonNum)}}}}\\enspace `
      : `{\\color{rubricred}\\textit{${canticle ? `${canticle.en}, ant.` : 'Ant.'}}}\\enspace `;

      out.push(
        renderBilingualText(
          `${prefixLa}${htmlToLatex(block.textLa)}`,
          `${prefixEn}${htmlToLatex(block.textEn)}`,
          langMode,
          elStyle,
          settings.baseFontSizePt,
          settings.bilingualColumnOrder
        )
      );
    return out.join('\n');
  }

  // Psalms, Canticles, Gospel Canticles, Hymns, Te Deum
  if (
    block.type === 'psalm' ||
    block.type === 'canticle' ||
    block.type === 'gospel-canticle' ||
    block.type === 'hymn' ||
    block.type === 'te-deum'
  ) {
    out.push('\\officevsm');

    if (block.partLabel) {
      out.push('\\officeheadingspace');
      out.push(
        formatWithElementStyle(
          escLtx(block.partLabel),
          settings.elementStyles.psalmHeading,
          settings.baseFontSizePt
        )
      );
      out.push('\\nopagebreak[4]');
    }

    // A psalm the pointing did not read keeps the numbers its source writes
    // («20 Posuísti ténebras»), which the office does not print.
    const unnumbered = (t: string) => block.type === 'hymn' || block.type === 'te-deum' ? t : stripVerseNumbers(t);
    const sourceEn = block.pointedTextEn || unnumbered(block.textEn);
    const sourceLa = block.pointedTextLa || unnumbered(block.textLa);

    // In one column, as beside it, the Gloria Patri is not broken over the page:
    // its four lines go to the next page together.
    const oneColumn = (source: string) => {
      const { strophes, doxology } = psalmToLatexParts(source);
      for (const st of strophes) out.push(`\\begin{psalmverse}\n${st}\n\\end{psalmverse}`);
      if (doxology) out.push(`\\needspace{4\\baselineskip}\n\\begin{psalmverse}\n${doxology}\n\\end{psalmverse}`);
    };

    // A psalm in one language has the page's two columns to itself.
    const twoColumns = (source: string) => {
      if (block.type === 'hymn' || block.type === 'te-deum') return oneColumn(source);
      const { strophes, doxology } = psalmToLatexParts(source);
      const verses = strophes.map((st) => `\\begin{psalmverse}\n${st}\n\\end{psalmverse}`);
      if (doxology) verses.push(`\\begin{psalmverse}\n${doxology}\n\\end{psalmverse}`);
      out.push(`\\begin{psalmcolumns}\n${verses.join('\n')}\n\\end{psalmcolumns}`);
    };

    if (langMode === 'en') {
      twoColumns(sourceEn);
    } else if (langMode === 'la') {
      twoColumns(sourceLa);
    } else if (langMode === 'bilingual-stacked') {
      oneColumn(sourceLa);
      out.push('\\officevsm');
      oneColumn(sourceEn);
    } else {
      const partsLa = psalmToLatexParts(sourceLa);
      const dividedEn = strophesLikeLatin(sourceEn, sourceLa);
      const partsEn = psalmToLatexParts(dividedEn);
      const [left, right] = settings.bilingualColumnOrder === 'la-en' ? [partsLa, partsEn] : [partsEn, partsLa];
      const aligned = strophesMatch(dividedEn, sourceLa);
      const byVerse = !aligned && block.pointedTextEn && block.pointedTextLa && block.verseLinesEn && block.verseLinesLa
        ? rowsByVerse(block.pointedTextEn, block.pointedTextLa, block.verseLinesEn, block.verseLinesLa) : null;
      if (byVerse) {
        const strophesOf = (t: string) => psalmToLatexStrophes(t);
        const doxology = (t?: string) => (t ? psalmToLatexStrophes(t)[0] : undefined);
        const sides = byVerse.rows.map(([en, la]) => [strophesOf(en), strophesOf(la)] as const);
        const enDox = doxology(byVerse.doxologyEn), laDox = doxology(byVerse.doxologyLa);
        const laFirst = settings.bilingualColumnOrder === 'la-en';
        out.push(renderVerseRows(sides.map(([en, la]) => (laFirst ? [la, en] : [en, la])), laFirst ? laDox : enDox, laFirst ? enDox : laDox));
      } else {
        out.push(renderParallelPsalm(left, right, aligned));
      }
    }

    // Optional repeated antiphon after psalm/canticle
    if (
      settings.repeatAntiphonAfterPsalm &&
      (block.repeatAntiphonTextLa || block.repeatAntiphonTextEn)
    ) {
      const repLa = `{\\color{rubricred}\\textit{Ant.}}\\enspace ${htmlToLatex(
        block.repeatAntiphonTextLa || block.repeatAntiphonTextEn || ''
      )}`;
      const repEn = `{\\color{rubricred}\\textit{Ant.}}\\enspace ${htmlToLatex(
        block.repeatAntiphonTextEn || block.repeatAntiphonTextLa || ''
      )}`;
      const repMode = textDisplayLanguage({ textLa: block.repeatAntiphonTextLa || '', textEn: block.repeatAntiphonTextEn || '' }, blockLanguageMode({ ...block, area: 'antiphons' }, section, settings));
      // In two columns it goes over the page whole: the English of one began at a page's foot, and ended
      // overleaf beside all of its Latin (Christ the King, Second Vespers).
      if (repMode === 'bilingual-side-by-side') {
        const set = (tex: string) => formatWithElementStyle(tex, { ...settings.elementStyles.antiphon, align: 'left' }, settings.baseFontSizePt);
        out.push(`\\officerowroom{${set(repEn)}}{${set(repLa)}}`);
      }
      out.push('\\officevsm');
      out.push(
        renderBilingualText(
          repLa,
          repEn,
          repMode,
          settings.elementStyles.antiphon,
          settings.baseFontSizePt,
          settings.bilingualColumnOrder
        )
      );
    }

    return out.join('\n');
  }

  // All other blocks (section-heading, rubric, psalm-heading, psalm-subtitle, psalm-quote, reading, responsory, preces, collect)
  const isHeadingOrPreamble =
    block.type === 'section-heading' ||
    block.type === 'psalm-heading' ||
    block.type === 'psalm-subtitle' ||
    block.type === 'psalm-quote';
  out.push(block.type === 'section-heading' || block.type === 'psalm-heading' ? '\\officeheadingspace\\officevsm' : '\\officevsm');
  // «Vel:» between two responses is a direction and not prayed.
  if (block.type === 'preces') {
    // The people's response is in italics.
    const response = (text: string) => text && precesRuns(text).map((r) => (r.response ? `<i>${r.text}</i>` : r.text)).join('');
    const alternative = (text: string) => response(text)?.replace(/(?<![\p{L}(\[>])(?:Vel|Or):/gu, '<i class="rubric">$&</i>');
    block = { ...block, textLa: alternative(block.textLa), textEn: alternative(block.textEn) };
  }
  // Intercessions side by side, each level with its translation: in two free
  // columns the English ran a line or two ahead, and at a page's foot began its
  // next intercession beside the end of the Latin one (Tuesday IV, Lauds).
  if (block.type === 'preces' && langMode === 'bilingual-side-by-side' && !block.footnotes) {
    const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    const la = paragraphs(block.textLa), en = paragraphs(block.textEn);
    if (la.length > 1 && la.length === en.length && block.textLa !== block.textEn) {
      out.push(renderBilingualRows(la, en, elStyle, settings.baseFontSizePt, settings.bilingualColumnOrder));
      return out.join('\n');
    }
  }
  const texts = footnotedTexts(block, langMode);
  out.push(
    renderBilingualText(
      texts.la,
      texts.en,
      langMode,
      elStyle,
      settings.baseFontSizePt,
          settings.bilingualColumnOrder
    )
  );
  if (texts.after) out.push(texts.after);
  if (isHeadingOrPreamble) out.push('\\nopagebreak[4]');
  return out.join('\n');
}

const PART_DIVISION_TITLES: Record<string, { la: string; en: string }> = {
  praenotanda: {
    la: 'PRÆNOTANDA GENERALIA',
    en: 'DECREES, GENERAL INSTRUCTION & CALENDAR',
  },
  ordinarium: {
    la: 'ORDINARIUM LITURGIÆ HORARUM',
    en: 'ORDINARY OF THE LITURGY OF THE HOURS',
  },
  psalterium: {
    la: 'PSALTERIUM PER QUATTUOR HEBDOMADAS DISTRIBUTUM',
    en: 'THE PSALTER DISTRIBUTED OVER FOUR WEEKS',
  },
  completorium: {
    la: 'AD COMPLETORIUM',
    en: 'COMPLINE',
  },
  complementaris: {
    la: 'PSALMODIA COMPLEMENTARIS',
    en: 'COMPLEMENTARY PSALMODY FOR DAYTIME PRAYER',
  },
  'proprium-de-tempore': {
    la: 'PROPRIUM DE TEMPORE',
    en: 'PROPER OF TIME',
  },
  'proprium-de-sanctis': {
    la: 'PROPRIUM DE SANCTIS',
    en: 'PROPER OF SAINTS',
  },
  'communia-et-appendix': {
    la: 'COMMUNIA ET OFFICIUM DEFUNCTORUM',
    en: 'COMMONS & OFFICE FOR THE DEAD',
  },
  defunctorum: {
    la: 'OFFICIUM DEFUNCTORUM',
    en: 'OFFICE FOR THE DEAD',
  },
  appendices: {
    la: 'APPENDICES',
    en: 'APPENDICES & INDICES',
  },
  'appendix-tonorum': {
    la: 'APPENDIX TONORUM ET CANTUUM',
    en: 'APPENDIX OF TONES AND CHANTS',
  },
};

export interface BuildBookLatexOptions {
  /** The PDF page this part begins on, when it is typeset apart from the rest. */
  startPageNumber?: number;
  forcePartDivision?: boolean;
  /** Folios of the Appendix of Tones' items, once it has been typeset. */
  tonePages?: Record<string, string>;
  /** Engrave each chant once; absent, every chant is engraved where it occurs. */
  chantOnce?: ChantOnce;
  /**
   * This book's page for each page of the Liturgia Horarum it prints
   * («lh:3:575»), for the rubrics that cite them, and the pages the book
   * prints at all: a page it prints but has not yet placed is cited as «?».
   */
  sourcePages?: { pages: Record<string, number>; printed: Set<string>; keepRepeats?: boolean };
  /**
   * The part of the book before this one, when it is typeset apart: a part's
   * title is printed where the part begins.
   */
  previousPartId?: string | null;
  /**
   * How much tighter than the settings to set this part, 0 to 3: its lines
   * 1.5% closer and its gaps between blocks a tenth smaller at each step.
   * A chapter is set tighter when its last page would carry a few lines alone.
   */
  squeeze?: number;
}

/** The commands that set a part tighter by `level` steps (see `squeeze`). */
export function squeezeLatex(settings: PsalterBookSettings, level: number): string {
  if (!level) return '';
  const stretch = Number((settings.lineSpread * (1 - 0.015 * level)).toFixed(4));
  const gap = (pt: number) => Number((pt * (1 - 0.1 * level)).toFixed(2));
  return `\\renewcommand{\\baselinestretch}{${stretch}}\\selectfont`
    + `\\renewcommand{\\officevsm}{\\vspace{${gap(3)}pt}}`
    + `\\renewcommand{\\officevmd}{\\vspace{${gap(6)}pt}}`
    + `\\renewcommand{\\officevlg}{\\vspace{${gap(10)}pt}}`;
}

/** The lines a versicle or a short responsory takes in the longer of two columns; none for other or longer texts. */
function shortColumnLines(block: PsalterBlock): number | undefined {
  if (block.type !== 'versicle' && block.type !== 'responsory') return undefined;
  const count = (t: string) => t.replace(/<[^>]*>/g, '').split('\n').reduce((n, line) => n + Math.ceil(line.trim().length / 36), 0);
  const lines = Math.max(count(block.textLa), count(block.textEn));
  return lines > 1 && lines <= 6 ? lines : undefined;
}

/** A cue's reference to the tone it calls for, in red beneath it. */
function renderToneRefLatex(block: PsalterBlock, section: BookSection, settings: PsalterBookSettings, tonePages?: Record<string, string>): string {
  if (!block.toneRef) return '';
  // It is a rubric, whatever the languages of the text it stands under.
  const langMode = blockLanguageMode({ ...block, area: 'rubrics' }, section, settings);
  // It never stands alone at the head of the next page (35 places did).
  return `\n\\par\\nopagebreak[4]\\officevsm\n${renderBilingualText(
    `\\textit{${escLtx(toneRefText(block.toneRef, 'la', tonePages))}}`,
    `\\textit{${escLtx(toneRefText(block.toneRef, 'en', tonePages))}}`,
    langMode, settings.elementStyles.rubric, settings.baseFontSizePt, settings.bilingualColumnOrder,
  )}`;
}

function buildTitlePageLatex(settings: PsalterBookSettings): string {
  return `\\begin{titlepage}
\\centering
\\vspace*{0.6in}
{\\fontsize{10.5pt}{14pt}\\selectfont\\scshape \\mbox{O\\,F\\,F\\,I\\,C\\,I\\,U\\,M}\\hspace{0.75em}\\mbox{D\\,I\\,V\\,I\\,N\\,U\\,M}\\par}
\\vspace{0.08in}
{\\fontsize{8.5pt}{11pt}\\selectfont\\scshape Ex Decreto Sacrosancti \\OE{}cumenici Concilii Vaticani II Instauratum\\\\Auctoritate Pauli PP. VI Promulgatum\\par}
\\vspace{0.35in}
{\\color{rubricred}\\rule{2.8in}{0.6pt}\\par}
\\vspace{0.3in}
{\\color{rubricred}\\fontsize{18.5pt}{24pt}\\selectfont\\scshape\\bfseries \\mbox{L\\,I\\,T\\,U\\,R\\,G\\,I\\,A}\\hspace{0.75em}\\mbox{H\\,O\\,R\\,A\\,R\\,U\\,M}\\par}
\\vspace{0.1in}
{\\fontsize{10pt}{13pt}\\selectfont\\scshape Iuxta Ritum Romanum\\par}
\\vspace{0.3in}
{\\fontsize{15pt}{20pt}\\selectfont\\scshape\\bfseries ${escLtx(settings.bookTitle)}\\par}
\\vspace{0.15in}
{\\fontsize{10.5pt}{14pt}\\selectfont\\itshape ${escLtx(settings.bookSubtitle)}\\par}
\\vfill
{\\color{rubricred}\\rule{1.8in}{0.5pt}\\par}
\\vspace{0.15in}
{\\fontsize{8.5pt}{11pt}\\selectfont\\scshape Editio Typica Altera \\textbullet{} The Abbey Psalms \\& Canticles\\par}
\\vspace{0.06in}
{\\fontsize{8pt}{10pt}\\selectfont\\scshape Cum Cantu Gregoriano\\par}
\\end{titlepage}
\\clearpage
\\setcounter{page}{2}`;
}

function buildSummariumLatex(
  sectionsWithBlocks: { section: BookSection; blocks: PsalterBlock[] }[],
  sectionPages?: Record<string, number>,
  saintsByMonth = false,
): string {
  const lines: string[] = [
    '\\psdaymark{CONTENTS}\\markboth{CONTENTS}{CONTENTS}',
    '\\begin{center}',
    '{\\color{rubricred}\\fontsize{14pt}{18pt}\\selectfont\\bfseries Contents\\par}',
    '\\vspace{6pt}',
    '{\\color{rubricred}\\rule{2.2in}{0.5pt}\\par}',
    '\\end{center}',
    '\\vspace{8pt}',
  ];

  const tree = buildContentsTree(sectionsWithBlocks.map(item => item.section), getBookCatalog(), saintsByMonth);
  // Parts and their chapters (a season, a week of the psalter), each at the
  // page where it begins: the days and feasts are found by the running heads.
  const firstSection = (node: ContentsNode): string | undefined =>
    node.sectionId ?? node.children.map(firstSection).find(Boolean);
  for (const { node, depth } of flattenContents(tree)) {
    if (depth > 1) continue;
    const id = firstSection(node);
    const page = id ? sectionPages?.[id] : undefined;
    const dots = page ? ` \\dotfill ${page}` : '';
    if (depth === 0) {
      lines.push(`\\vspace{7pt}\\noindent{\\color{rubricred}\\small\\bfseries ${escLtx(node.label)}}${node.children.length ? '' : `{\\small${dots}}`}\\par\\vspace{1.5pt}`);
    } else {
      lines.push(`\\noindent\\hangindent=9pt\\hangafter=0{\\small ${escLtx(node.label)}${dots}}\\par\\vspace{1.5pt}`);
    }
  }
  lines.push('\\clearpage');
  return lines.join('\n');
}

export function buildPsalterFrontmatterLatex(
  sectionsWithBlocks: { section: BookSection; blocks: PsalterBlock[] }[],
  settings: PsalterBookSettings,
  sectionPages?: Record<string, number>,
): RenderedPsalterBook {
  const preamble = buildBookPreamble(settings, false);
  const bodyParts: string[] = [];
  if (settings.includeTitlePage) {
    bodyParts.push(buildTitlePageLatex(settings));
  }
  if (settings.includeTableOfContents && sectionsWithBlocks.length > 1) {
    bodyParts.push(buildSummariumLatex(sectionsWithBlocks, sectionPages, settings.partOrder === 'seasons-first'));
  }
  const texContent = `${preamble}\n${bodyParts.join('\n\n')}\n\\end{document}\n`;
  return { texContent, gabcFiles: {} };
}

/**
 * The source sets a month's heading at the foot of the previous month's last office; an
 * added feast filed after that office (27 February, Gregory of Narek) would print under
 * it, and at a page's foot it stood alone. The heading goes to the first office of its own month,
 * once («APRIL» was printed twice), and none follows the year's last office (31 December).
 */
export function moveMonthHeadings<T extends { section: BookSection; blocks: PsalterBlock[] }>(items: T[]): T[] {
  const out = items.map(item => ({ ...item, blocks: [...item.blocks] }));
  out.forEach((item, i) => {
    const last = item.blocks[item.blocks.length - 1];
    const month = last?.type === 'day-heading' ? MONTH_HEADINGS.indexOf(last.textLa.trim().toUpperCase()) + 1 : 0;
    if (!month) return;
    const j = out.findIndex((other, k) => k > i && sectionDate(other.section)?.month === month);
    item.blocks.pop();
    const first = out[j]?.blocks[0];
    if (j > i && !(first?.type === 'day-heading' && first.textLa.trim().toUpperCase() === last.textLa.trim().toUpperCase())) {
      out[j].blocks.unshift(last);
    }
  });
  return out;
}

/**
 * A saint's seasonal form (a Lenten commemoration, an Eastertide or Advent
 * office from the first two volumes) follows the feast's own offices: its
 * head does not repeat their title and note, only what is its own
 * («For the commemoration»).
 */
export function dropRepeatedFeastHeads<T extends { section: BookSection; blocks: PsalterBlock[] }>(items: T[]): T[] {
  const feastOf = (s: BookSection) => s.partId === 'proprium-de-sanctis' ? s.titleEn.split(' — ').slice(0, 2).join(' — ') : '';
  const printed = new Map<string, string[]>();
  // The collect of a feast that has no Hour of its own; its Lenten commemoration, a few lines below, has it again.
  const bareCollects = new Map<string, Set<string>>();
  // What each feast's Office of Readings has printed, by pairs of Latin words.
  const readingPairs = new Map<string, Set<string>>();
  const READING_TEXTS = new Set(['reading', 'prose', 'responsory', 'collect']);
  const wordPairs = (list: PsalterBlock[]) => {
    const words = list.map((b) => b.textLa).join(' ').replace(/<[^>]*>/g, '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+/gu) ?? [];
    return words.slice(1).map((w, k) => `${words[k]} ${w}`);
  };
  // «Pontifices romanos» and «Pontifices Romanos»: one note, printed twice for a capital.
  const norm = (t: string) => t.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  /** A note that repeats the life and adds its own rubric («…ibique mortuus est. / Ut in festo S. Marci…») keeps only the rubric. */
  const ownParagraphs = (b: PsalterBlock, repeated: (t: string) => boolean): PsalterBlock => {
    const la = b.textLa.split(/\n\s*\n/), en = b.textEn.split(/\n\s*\n/);
    if (b.type !== 'rubric' || la.length < 2 || la.length !== en.length) return b;
    const own = la.map((t, k) => k).filter((k) => norm(la[k]).length < 60 || !repeated(norm(la[k])));
    return own.length === la.length || !own.length ? b
      : { ...b, textLa: own.map((k) => la[k]).join('\n\n'), textEn: own.map((k) => en[k]).join('\n\n') };
  };
  return items.map(item => {
    const feast = feastOf(item.section);
    if (!feast) return item;
    const seen = printed.get(feast) ?? [];
    // A note may be printed in one block with its rank («Memoria» and the life).
    // By its letters: Saint Perpetua's life stood again for a comma more, and her collect for a comma less.
    const lettersOf = (t: string) => t.replace(/[^\p{L}\p{N}]+/gu, '');
    const repeated = (t: string) => seen.some(earlier => earlier.includes(t) || (t.length > 60 && lettersOf(earlier).includes(lettersOf(t))));
    const head = item.blocks.findIndex(b => b.type === 'hour-heading');
    const inHead = (b: PsalterBlock, i: number) => (head >= 0 ? i < head : b.type === 'day-heading');
    const bare = bareCollects.get(feast);
    const again = (b?: PsalterBlock) => b?.type === 'collect' && Boolean(bare?.has(lettersOf(norm(b.textLa))));
    const blocks = item.blocks.filter((b, i) => (!inHead(b, i) || !norm(b.textLa) || !repeated(norm(b.textLa)))
      && !again(b) && !(b.type === 'section-heading' && again(item.blocks[i + 1])));
    // The commemoration's Office of Readings where it is the feast's own, printed just above: Saint
    // Paul Miki's reading, responsory and collect stood twice, two pages each, and two of the three
    // such saints in two translations. It says where they are; a volume's few variants do not count.
    const isReadings = (b: PsalterBlock) => b.hourKey === 'readings' && READING_TEXTS.has(b.type);
    const pairs = wordPairs(item.blocks.filter(isReadings));
    const feastPairs = readingPairs.get(feast);
    if (feastPairs && pairs.length > 60 && pairs.filter((p) => feastPairs.has(p)).length >= pairs.length * 0.94) {
      const hour = blocks.findIndex((b) => b.type === 'hour-heading' && b.hourKey === 'readings');
      if (hour >= 0) {
        let end = hour + 1;
        while (end < blocks.length && blocks[end].hourKey === 'readings' && blocks[end].type !== 'hour-heading') end++;
        blocks.splice(hour + 1, end - hour - 1, { ...blocks[hour], id: `${blocks[hour].id}-as-above`, type: 'rubric', area: 'rubrics',
          textLa: 'Lectio, responsorium et oratio ut supra.', textEn: 'Reading, responsory and collect as above.' });
      }
    } else if (pairs.length) readingPairs.set(feast, new Set([...(feastPairs ?? []), ...pairs]));
    if (head < 0) bareCollects.set(feast, new Set(item.blocks.filter((b) => b.type === 'collect').map((b) => lettersOf(norm(b.textLa)))));
    const trimmed = blocks.map((b) => (item.blocks.indexOf(b) < (head >= 0 ? head : item.blocks.length) ? ownParagraphs(b, repeated) : b));
    for (const b of item.blocks) if (norm(b.textLa)) seen.push(norm(b.textLa));
    printed.set(feast, seen);
    return trimmed.length === item.blocks.length && trimmed.every((b, i) => b === item.blocks[i]) ? item : { ...item, blocks: trimmed };
  });
}

export function buildPsalterBookLatex(
  sectionsWithBlocks: { section: BookSection; blocks: PsalterBlock[] }[],
  settings: PsalterBookSettings,
  options?: BuildBookLatexOptions
): RenderedPsalterBook {
  const gabcFiles: Record<string, string> = {};
  const gabcCounter = { count: 0 };

  const bodyParts: string[] = [];

  if (options?.startPageNumber && options.startPageNumber > 0) {
    bodyParts.push(`\\setcounter{page}{${options.startPageNumber}}`);
  }
  if (options?.squeeze) bodyParts.push(squeezeLatex(settings, options.squeeze));

  if (settings.includeTitlePage && sectionsWithBlocks.length > 0) {
    bodyParts.push(buildTitlePageLatex(settings));
  }

  if (settings.includeTableOfContents && sectionsWithBlocks.length > 1) {
    bodyParts.push(buildSummariumLatex(sectionsWithBlocks, undefined, settings.partOrder === 'seasons-first'));
  }

  const continuing = options?.previousPartId !== undefined;
  let lastPartId: string | null = continuing ? options!.previousPartId! : null;
  const chant = options?.chantOnce ? { ...options.chantOnce, done: new Set<string>() } : undefined;
  let lastSource = '';
  const headingLang = settings.areaLanguages.headings || 'en';

  sectionsWithBlocks = moveMonthHeadings(sectionsWithBlocks);

  let lastPrinted: BookSection | undefined;
  sectionsWithBlocks.forEach(({ section, blocks }, secIdx) => {
    // A section with nothing to print (an Hour the edition leaves out) keeps
    // only its anchor: its mark, spaces and \\needspace put a page break after
    // the day before's marks and above the next day's, which the page then
    // went on to head with the day before («20 August» over «21 August · Saint
    // Pius X»), and they added space between the feasts.
    if (blocks.length === 0) {
      bodyParts.push(`\\chantanchor{s:${section.id}}`);
      return;
    }
    // A new part or chapter begins a page; its days and feasts run on.
    const previous = lastPrinted;
    lastPrinted = section;
    const byMonth = settings.partOrder === 'seasons-first';
    // Sections without a day heading (the Prænotanda) still carry running heads.
    // A saint's is «date — name»: the Hour is the right-hand head's.
    const [saintName, saintDate] = section.titleEn.split(' — ');
    const sectionMark = headCase(escLtx(fitHead(headingLang !== 'la' && section.partId === 'proprium-de-sanctis' && saintDate
      ? `${saintDate} — ${saintName}`
      : (headingLang === 'la' ? section.titleLa : section.titleEn)
        // «(Full Day)» tells the sections apart in the app; the book needs only the day.
        .replace(/\s*\((?:Full Day|Omnia Officia)\)$/, '')
        // «… — First Vespers» names the section's first Hour, which the book of Readings leaves out.
        .replace(blocks.some((b) => b.hourKey?.startsWith('vespers') && !/^(?:day-heading|rubric)$/.test(b.type)) ? /$^/
          : / — (?:(?:First |Second )?Vespers|Ad (?:II? )?Vesperas)$/, '')
        // «Easter Time — Hymns — Compline» with the Invitatory and Lauds in it too: the left-hand head stands over them all.
        .replace(HOUR_AT_END, (end, hour: string) => (blocks.some((b) => b.type === 'hour-heading' && !DAYTIME_HOUR.test(b.textLa)
          && ![b.textLa, b.textEn].some((t) => t?.toLowerCase() === hour.toLowerCase())) ? '' : end))
        // A section printed for its title alone, its Hour being one the book leaves out, heads the page with the day.
        .replace(blocks.every((b) => b.type === 'day-heading' || b.type === 'rubric') ? / — (?:Office of Readings|Ad Officium lectionis|Invitatory|Ad Invitatorium|Invitatorium)$/ : /$^/, ''))));
    let chapterHead = '';
    // Its mark for the left-hand head goes before the break above it: before
    // the place to break that closes the section before, too, or a page
    // beginning with this day was headed with that one («20 August» over
    // «21 August · Saint Pius X»).
    const lastPart = bodyParts.length - 1;
    if (lastPart >= 0 && /\\par\\penalty0$/.test(bodyParts[lastPart])) {
      bodyParts[lastPart] = bodyParts[lastPart].replace(/\\penalty0$/, () => `\\psdaymark{${sectionMark}}\\penalty0`);
    } else bodyParts.push(`\\psdaymark{${sectionMark}}`);
    if (previous && (previous.partId !== section.partId || bookChapterKey(previous, byMonth) !== bookChapterKey(section, byMonth))) {
      bodyParts.push('\\clearpage');
    } else if (previous) {
      // A day begins apart from the one before; an Hour of the same day follows as Hours do within a section.
      bodyParts.push(blocks[0]?.type === 'day-heading' ? '\\par\\officevlg\\officevlg' : '\\par');
    }
    // The section's folio, for the contents.
    // A table soon after the heading keeps its first rows with it: were the page to
    // break inside the table's first rows, longtable would set its running head
    // above the heading carried over (the Tabella temporaria, English and stacked books).
    // A note over a chapter's title (the General Instruction's «English translation of…») goes over the
    // page with the title, which in two columns takes ten lines of its larger type.
    const noteOverTitle = blocks[0] && blocks[0].type !== 'day-heading' && blocks[1]?.type === 'day-heading';
    const room = blocks.slice(0, 4).some((b) => b.table) ? 24 : noteOverTitle && section.partId === 'praenotanda' ? 22 : 6;
    bodyParts.push(`\\needspace{${room}\\baselineskip}\\chantanchor{s:${section.id}}`);
    bodyParts.push(`\\markboth{${sectionMark}}{${sectionMark}}`);

    const shouldRenderPartBanner = continuing
      ? section.partId !== lastPartId
      : (sectionsWithBlocks.length > 1 && section.partId !== lastPartId) ||
        (!previous && options?.forcePartDivision);

    // The part's banner names it: a day heading that opens the section with the same
    // name («ORDINARIUM LITURGIÆ HORARUM — TEMPORE PER ANNUM — PERSOLVENDÆ», the
    // source volume's title) would say it again.
    let bannerNames: { la: string; en: string } | undefined;
    if (shouldRenderPartBanner) {
      lastPartId = section.partId;
      const partMeta = PART_DIVISION_TITLES[section.partId];
      bannerNames = partMeta;
      if (partMeta) {
        const partTitle =
          headingLang === 'la'
            ? partMeta.la
            : headingLang === 'en'
            ? partMeta.en
            : `${partMeta.la} — ${partMeta.en}`;
        if (settings.includeTableOfContents) {
          bodyParts.push(`\\addcontentsline{toc}{part}{${escLtx(partTitle)}}`);
        }
        bodyParts.push(`\\noindent{\\color{rubricred}\\rule{\\linewidth}{0.8pt}}\\par
\\vspace{4pt}
\\begin{center}
{\\color{rubricred}\\fontsize{13pt}{16pt}\\selectfont\\scshape\\bfseries ${escLtx(partMeta.la)}\\par}
\\vspace{2pt}
{\\fontsize{10pt}{13pt}\\selectfont\\scshape ${escLtx(partMeta.en)}\\par}
\\end{center}
\\noindent{\\color{rubricred}\\rule{\\linewidth}{0.4pt}}\\par
\\officevlg`);
      }
    }

    // A footnoted Instruction is set in one pair of columns, so that its notes
    // reach the foot of the page instead of closing each paragraph's columns.
    const continuous = section.partId === 'praenotanda' && blocks.some((b) => b.footnotes);
    let inColumns = false;
    const closeColumns = () => {
      if (inColumns) bodyParts.push('\\end{paracol}\\endgroup');
      inColumns = false;
    };
    // A heading over a score or over a chain of headings/subtitles/quotes/short rubrics
    // reserves cumulative room for the entire header chain plus the opening content below it.
    // A block engraving its score is marked before it is rendered (which
    // marks the chant done), so the room kept above it still counts the score.
    const engraving = new WeakSet<PsalterBlock>();
    const engravesNext = (next?: PsalterBlock) => {
      if (!next || !rendersChant(next, settings)) return false;
      if (engraving.has(next)) return true;
      if (!chant) return true;
      const key = chantKey(next.gabcScore!);
      return chant.engrave.has(key) && !chant.done.has(key);
    };
    // The next section that prints anything.
    const nextItem = sectionsWithBlocks.slice(secIdx + 1).find((item) => item.blocks.length > 0);
    const nextSec = nextItem?.section;
    const sameChapterNext =
      nextSec &&
      nextSec.partId === section.partId &&
      bookChapterKey(nextSec, byMonth) === bookChapterKey(section, byMonth);
    const lookaheadPool = sameChapterNext
      ? [...blocks, ...nextItem!.blocks.slice(0, 6)]
      : blocks;
    const isStrictHeader = (b?: PsalterBlock) =>
      Boolean(
        b &&
          (b.type === 'day-heading' ||
            b.type === 'hour-heading' ||
            b.type === 'section-heading' ||
            b.type === 'psalm-heading' ||
            b.type === 'psalm-subtitle' ||
            b.type === 'psalm-quote')
      );
    // A reading's title («From the Dialogue of Saint Catherine…») under «SECOND READING», and the source and
    // theme in red under it, go over the page with the reading: 20 stood at a page's foot over nothing.
    const isReadingTitle = (idx: number) => {
      const b = lookaheadPool[idx];
      const above = lookaheadPool[idx - 1];
      return Boolean(b && (b.type === 'reading' || b.type === 'prose') && b.area === 'readings' && b.textLa.length <= 250
        && (above?.type === 'section-heading' || (above?.type === 'rubric' && /:\s*$/.test(above.textLa))) && lookaheadPool[idx + 1]?.type === 'rubric');
    };
    const inReadingTitle = (idx: number): boolean => {
      if (isReadingTitle(idx)) return true;
      let k = idx;
      while (lookaheadPool[k]?.type === 'rubric' && lookaheadPool[k].textLa.length <= 200 && idx - k < 3) k -= 1;
      return k < idx && isReadingTitle(k);
    };
    const isHeaderChainMember = (idx: number, precededByHeader: boolean): boolean => {
      const b = lookaheadPool[idx];
      if (!b) return false;
      if (isStrictHeader(b)) return true;
      if (inReadingTitle(idx)) return true;
      // «For the commemoration» names the Lauds and Vespers under it.
      if (b.type === 'rubric' && /^Pro commemoratione\.?$/.test(b.textLa.trim())) return true;
      const next = lookaheadPool[idx + 1];
      // An antiphon goes over the page with the psalm it opens, and with a note between them
      // («When the following psalm has been used at the Invitatory…»).
      // So does one before a psalm's part, headed by its numeral alone («III», Ps 136).
      if (b.type === 'psalm-antiphon' && (next?.type === 'psalm-heading' || next?.type === 'psalm-subtitle' ||
        next?.type === 'psalm-quote' || (next?.type === 'psalm' && Boolean(next.partLabel)) ||
        (next?.type === 'rubric' && next.textLa.length <= 200 && lookaheadPool[idx + 2]?.type === 'psalm-heading'))) return true;
      // A Passion's or Gospel's own titles in the vigils («Ave, Rex Iudæorum!») stood at the foot of the page before their text.
      if (b.type === 'rubric' && next?.type === 'prose' && b.textLa.length <= 80 && b.hourKey === 'general' && b.sectionId.startsWith('appendix-vigiliae')) return true;
      // A canticle's title in red under the Ordinary's directions («Lætitia animæ in Domino» over the Magnificat).
      if (b.type === 'rubric' && b.textLa.length <= 80 && !/[.:)]\s*$/.test(b.textLa) && next && isSungVerse(next)) return true;
      if (b.type === 'rubric' && b.textLa.length <= 200) {
        if (precededByHeader || engravesNext(next)) return true;
        // A rubric that names what follows («Vel:», «Pro presbytero:», «The
        // people respond:») goes over the page with it: «Or: / Vel:» was left
        // at the foot of a page of the Common of the Blessed Virgin Mary.
        if (b.textLa.length <= 80 && /:\s*$|^Vel:/.test(b.textLa) && next && (!isStrictHeader(next) || next.type === 'psalm-heading' || next.type === 'section-heading')) return true;
      }
      if (
        precededByHeader &&
        b.type === 'versicle' &&
        !rendersChant(b, settings) &&
        b.textLa.length <= 220 &&
        (isStrictHeader(next) || engravesNext(next))
      ) {
        return true;
      }
      return false;
    };
    // About sixty letters of an antiphon's words go on one staff.
    const antiphonStaves = (b: PsalterBlock) => Math.max(1, Math.ceil(
      (b.gabcScore!.split('%%').pop() || '').replace(/\([^)]*\)|<[^>]*>|\s+/g, '').length / 60));
    // Room is counted in lines of text and lines of chant (\\officechantstaff);
    // a line of chant is about 3.2 lines of text, for the caps below.
    type Room = { bl: number; st: number };
    const approx = (r: Room) => r.bl + 3.2 * r.st;
    const headerBlockRoom = (b: PsalterBlock): Room => {
      // A title in several parts takes a line or more for each («Thirty-Fourth Sunday… — Our Lord
      // Jesus Christ — King of the Universe»: it stood alone at the foot of a page).
      if (b.type === 'day-heading') {
        const lines = (t: string) => t.split(/ — |\n/).reduce((n, part) => n + Math.ceil(part.length / 32), 0);
        const most = Math.max(lines(b.textLa), lines(b.textEn));
        return { bl: Math.max(b.textLa.length > 45 ? 4.5 : 3.5, most > 2 ? 1.6 * most + 1 : 0), st: 0 };
      }
      if (b.type === 'hour-heading') return { bl: 2.5, st: 0 };
      if (b.type === 'section-heading') return { bl: 2.0, st: 0 };
      // A psalm's title, subtitle and quotation each take a line of their own
      // in smaller type (14pt apiece on the page; a long one wraps). Counted at
      // two lines each, the psalmody's opening asked for 16 lines and a staff,
      // a third of a page, where it takes 11: ten pages of the main volume
      // ended a third empty before «PSALMODY» (p. 1081, page review round 5).
      if (b.type === 'psalm-heading') return { bl: 1.5, st: 0 };
      if (b.type === 'psalm-subtitle') return { bl: 1.2 * Math.max(1, Math.ceil(Math.max(b.textLa.length, b.textEn.length) / 75)), st: 0 };
      if (b.type === 'psalm-quote') return { bl: 1.2 * Math.max(1, Math.ceil(Math.max(b.textLa.length, b.textEn.length) / 90)), st: 0 };
      // A psalm's antiphon has its label beside the staff, not over it, unless
      // it names its Hour («At Terce · Ad Tertiam»).
      // Its translation under the staff takes its own lines: uncounted, «Psalm 14 / The folly of the wicked»
      // stood at a page's foot and the psalm overleaf (choir edition, Tuesday I).
      if (b.type === 'psalm-antiphon' && engravesNext(b)) {
        const translated = blockLanguageMode(b, section, settings) !== 'la' && b.textEn.trim();
        return { bl: (b.littleHour ? 1.5 : 0.5) + (translated ? 0.3 + Math.ceil(b.textEn.length / 80) : 0), st: antiphonStaves(b) };
      }
      if (b.type === 'psalm-antiphon') return { bl: 2.0, st: 0 };
      // A rubric of two or three lines in a column («Omnia ut in Ordinario, p. 124,
      // præter sequentia.» over «PSALMODIA») takes them, in its smaller type.
      if (b.type === 'rubric') return { bl: 0.3 + 0.85 * Math.max(1, Math.ceil(b.textLa.length / 60)), st: 0 };
      if (b.type === 'reading' || b.type === 'prose') return { bl: 0.3 + Math.ceil(Math.max(b.textLa.length, b.textEn.length) / 36), st: 0 };
      return { bl: 2.0, st: 0 };
    };
    const roomTex = (r: Room) => (r.st
      ? `\\dimexpr${Number(r.bl.toFixed(1))}\\baselineskip+${r.st}\\officechantstaff\\relax`
      : `${Number(r.bl.toFixed(1))}\\baselineskip`);
    // A heading's rank: a chain begun at a heading ends before a higher one,
    // which begins a division of its own (the blessing that ends Compline,
    // under «COLLECT», was kept with «Final Antiphons of the Blessed Virgin Mary»
    // and its first score, leaving a third of the page before them empty).
    const headerRank = (b?: PsalterBlock) =>
      b?.type === 'day-heading' ? 4 : b?.type === 'hour-heading' ? 3 : b?.type === 'section-heading' ? 2 : isStrictHeader(b) ? 1 : 0;
    const chainEnd = (startIdx: number, precededByHeader: boolean): number => {
      let cursor = startIdx;
      const startRank = headerRank(lookaheadPool[startIdx]);
      while (
        cursor < lookaheadPool.length &&
        // Eight at most (at six, «HYMN» stood alone, the seventh under «Sunday within the Octave of the Nativity»), but never cut among a psalm's titles («Canticle I» stood at a page's foot under Corpus Christi's).
        (cursor - startIdx < 8 || /^psalm-(?:heading|subtitle|quote)$/.test(lookaheadPool[cursor].type)) &&
        !(cursor > startIdx && startRank > 0 && headerRank(lookaheadPool[cursor]) > startRank) &&
        isHeaderChainMember(cursor, cursor > startIdx || precededByHeader)
      ) cursor += 1;
      return cursor;
    };
    // A chain over a hymn's score keeps its room by measure (\Needspace): the score's
    // own \needspace is dropped under it, so the page cannot break between them.
    const overHymnScore = (startIdx: number, precededByHeader: boolean) => {
      const after = lookaheadPool[chainEnd(startIdx, precededByHeader)];
      return after?.type === 'hymn' && engravesNext(after);
    };
    /** The lines a psalm in one language, and so in two columns, needs to begin: the longer of its first two
     *  strophes, one for each column (a strophe is not parted); 0 for a psalm beside its translation. */
    const strophesAlone = (b: PsalterBlock) => {
      const mode = blockLanguageMode(b, section, settings);
      if (mode !== 'la' && mode !== 'en') return 0;
      const text = mode === 'la' ? b.pointedTextLa || b.textLa : b.pointedTextEn || b.textEn;
      const height = (strophe: string) => strophe.replace(/<[^>]*>/g, '').split('\n').filter((l) => l.trim())
        .reduce((n, l) => n + Math.ceil(l.trim().length / 37), 0);
      return 0.8 + Math.max(...text.trim().split(/\n\s*\n/).slice(0, 2).map(height));
    };
    // A psalm's first strophe beside its translation asks for two lines only and may part: asked for whole, it cost
    // sixteen pages and twelve feet a third empty to save four lone lines (23 December 2026).
    const computeChainNeed = (startIdx: number, precededByHeader: boolean): Room => {
      const cursor = chainEnd(startIdx, precededByHeader);
      const room: Room = { bl: 0, st: 0 };
      for (let k = startIdx; k < cursor; k += 1) {
        const r = headerBlockRoom(lookaheadPool[k]);
        room.bl += r.bl; room.st += r.st;
      }
      const afterChain = lookaheadPool[cursor];
      if (engravesNext(afterChain)) {
        // The chain keeps the score's first two lines with it, and an antiphon's
        // labels over them: its canticle's (1.5 lines) and its year's (1.5 more).
        // «Lauds» was left at a page's foot over «Year A» and «At the Benedictus».
        const scored = afterChain!.type.endsWith('antiphon');
        room.st += 2;
        // An English hymn has its Latin name on a line over the notes («HYMN» stood alone at a page's foot).
        if (afterChain!.englishScore) room.bl += 2;
        // The label asks for 2.5 lines and two staves of its own: counted at less, it went over the page with its
        // score and left «Vespers» behind (Saint Monica, 23 December 2026).
        const labelled = scored && (afterChain!.labelLa || afterChain!.labelEn || chantLabelLatex(afterChain!, settings));
        room.bl += (labelled ? 2.5 : 0) + (scored && afterChain!.ocoYear ? 1.5 : 0);
      } else {
        // The first three lines of what follows; of a psalm, its first two (no
        // lone line). Kept to three under «PSALMODY», its antiphon's score and the
        // psalm's titles, the chain asked about 205 pt and left ten pages of the
        // main volume a quarter to a third empty (p. 979, page review round 20).
        const psalm = afterChain && isSungVerse(afterChain);
        // In two columns of its own, its first strophe whole.
        room.bl += (psalm ? (strophesAlone(afterChain!) || 2.5) : Math.max(4.0, (afterChain && shortColumnLines(afterChain)) || 0)) + (afterChain?.partLabel ? 4.5 : 0);
        // The verse that opens an Hour, in two columns, with its tone's line under it: after columns the page
        // cannot break, so they went overleaf together and «Daytime Prayer» stood alone at a page's foot.
        if (afterChain?.type === 'versicle' && renderToneRefLatex(afterChain, section, settings, options?.tonePages)) room.bl += 2;
      }
      const most = afterChain && isSungVerse(afterChain) && strophesAlone(afterChain) ? 32 : cursor - startIdx > 6 ? 30 : 22;
      if (approx(room) > most) room.bl = Math.max(0, most - 3.2 * room.st);
      if (approx(room) < 6) room.bl += 6 - approx(room);
      return room;
    };
    if (blocks.length > 0 && isHeaderChainMember(0, false)) {
      const idx = bodyParts.length - 2;
      if (idx >= 0 && bodyParts[idx].startsWith('\\needspace{6\\baselineskip}\\chantanchor{')) {
        const secNeed = computeChainNeed(0, false);
        bodyParts[idx] = bodyParts[idx].replace('\\needspace{6\\baselineskip}', `\\needspace{${roomTex(secNeed)}}`);
      }
    }

    let calendarEnd = -1;
    let chainMember = -1;
    let chainLeft: { bl: number; st: number } | undefined;
    const firstBlock = blocks.findIndex((b) => b.textLa.trim() || b.textEn.trim());
    blocks.forEach((block, i) => {
      if (i < calendarEnd) return;
      if (i === firstBlock && bannerNames && block.type === 'day-heading' &&
        (block.textLa.toUpperCase().startsWith(bannerNames.la) || block.textEn.toUpperCase() === bannerNames.en)) return;
      // Consecutive months share one long table. Starting a new long table
      // for every month leaves the remainder of the preceding page unused.
      if (block.type === 'section-heading' && blocks[i + 1]?.table?.calendar) {
        closeColumns();
        const segments: { table: BookTable; heading: string }[] = [];
        let cursor = i;
        while (blocks[cursor]?.type === 'section-heading' && blocks[cursor + 1]?.table?.calendar) {
          const heading = blocks[cursor];
          const mode = textDisplayLanguage(heading, blockLanguageMode(heading, section, settings));
          const source = heading.sourceTome && heading.sourcePrintedPage
            ? `lh:${heading.sourceTome}:${heading.sourcePrintedPage}` : '';
          const title = renderBilingualText(
            htmlToLatex(heading.textLa), htmlToLatex(heading.textEn), mode,
            settings.elementStyles[blockStyleKey(heading)], settings.baseFontSizePt,
            settings.bilingualColumnOrder,
          );
          segments.push({
            table: blocks[cursor + 1].table!,
            heading: `${source ? `\\chantanchor{${source}}` : ''}${title}`,
          });
          if (source) lastSource = source;
          cursor += 2;
        }
        calendarEnd = cursor;
        const first = blocks[i + 1];
        const mode = textDisplayLanguage(first, blockLanguageMode(first, section, settings));
        bodyParts.push(renderTableLatex(first.table!, mode, segments));
        return;
      }
      // A chapter of the General Instruction is headed with its first part
      // («Chapter III — … — I. On the Psalms…»); each later part («VI. On the
      // reading of Sacred Scripture») names the pages it runs over.
      if (block.type === 'day-heading') chapterHead = (headingLang === 'la' ? block.textLa : block.textEn).split(/\s+—\s+/)[0];
      const partHead = section.partId === 'praenotanda' && (block.type === 'prose' || block.type === 'section-heading') && chapterHead
        ? (headingLang === 'la' ? block.textLa : block.textEn).trim() : '';
      const partMark = /^[IVX]+\.\s+[^a-z]{6,}$/.test(partHead)
        ? escLtx(headCase(fitHead(`${chapterHead} — ${partHead}`))) : '';
      const withPartMark = (tex: string) => (partMark ? `\\psdaymark{${partMark}}\\markboth{${partMark}}{${partMark}}${tex}` : tex);
      const columned = continuous ? continuousColumnsLatex(block, section, settings) : null;
      if (columned !== null) {
        if (!inColumns) bodyParts.push('\\begingroup\\setlength{\\columnsep}{12pt}\\begin{paracol}{2}');
        inColumns = true;
        if (columned) bodyParts.push(withPartMark(columned));
        return;
      }
      closeColumns();
      if (engravesNext(block)) engraving.add(block);
      let latex = renderSingleBlockLatex(block, section, settings, gabcCounter, gabcFiles, chant)
        + renderToneRefLatex(block, section, settings, options?.tonePages);
      // «T.P.» and «Easter Time:», «T.Q.» and «Lent:» are directions, and not said.
      if (/antiphon$|^(?:versicle|responsory|psalm|canticle)$/.test(block.type)) {
        // The bracket before one goes with it to the next line («…Maríæ (» ended a line, «T.P. allelúia)» under it).
        latex = latex.replace(/(\()?(T\.[PQ]\.(?=[\s~])|Easter Time:|(?<=[.!?] )Lent:)/g, (_m, bracket: string | undefined, label: string) => {
          const red = `{\\color{rubricred}\\textit{${label}}}`;
          return bracket ? `\\mbox{(${red}}` : red;
        });
      }
      // An antiphon only cued, in two columns, goes over with its tone's line: after columns the page cannot
      // break, and the line stood on the folio (Saints Philip and James, Vespers, 22 December 2026).
      if (block.toneRef && !engraving.has(block) && latex.includes('\\begin{paracol}')) {
        const cueLines = Math.ceil(Math.max(block.textLa.length, block.textEn.length) / 34) + 1;
        latex = `\\needspace{${cueLines + 1.5}\\baselineskip}\n${latex}`;
      }
      // A versicle or short responsory in two columns goes over whole: the Latin response stood at a page's
      // foot and the English one overleaf (Terce of Tuesday I, 22 December 2026). Under a heading, its chain keeps the room.
      else if (chainMember !== i - 1 && !engraving.has(block) && /^\s*(?:\\office\w+\s*)*\\begingroup/.test(latex) && latex.includes('\\begin{paracol}')) {
        const lines = shortColumnLines(block);
        if (lines) latex = `\\needspace{${lines + 0.5}\\baselineskip}\n${latex}`;
      }
      // A psalm in columns of its own, under no heading that kept its room: its first strophe is not parted, and
      // ran off the foot of the page (the Magnificat in the Ordinary, 23 December 2026).
      if ((i === 0 || chainMember !== i - 1) && isSungVerse(block) && latex.includes('\\begin{psalmcolumns}')) {
        latex = `\\needspace{${Number((strophesAlone(block) + 0.5).toFixed(1))}\\baselineskip}\n${latex}`;
      }
      // Where a page of the Liturgia Horarum begins, for the rubrics that cite it.
      const source = block.sourceTome && block.sourcePrintedPage ? `lh:${block.sourceTome}:${block.sourcePrintedPage}` : '';
      if (source && source !== lastSource && latex.trim()) {
        latex = latex.replace(/^((?:\s*\\(?:needspace\{[^}]*\}|officeheadingspace|officevsm|officevmd|officevlg|par)\b)*)/,
          (lead) => `${lead}\\chantanchor{${source}}`);
      }
      if (source && latex.trim()) lastSource = source;
      // A hymn's own anchor, for the rubrics that cite it by its page.
      if (source && (block.type === 'hymn' || block.type === 'te-deum') && latex.trim()) {
        // Also under its first words, for a source page that prints two hymns.
        const slug = hymnSlug(block.textLa);
        const hymnAnchors = `\\chantanchor{${source}h}${slug ? `\\chantanchor{${source}h:${slug}}` : ''}`;
        // A score keeps its room with \needspace, which may carry it to the next page:
        // the anchor goes after that, with the score.
        if (latex.includes('\\officescoreanchored{')) {
          latex = latex.replace('\\officescoreanchored{', () => `\\officescoreroom${hymnAnchors}\\officescoreanchored{`);
        } else latex = latex.replace(/^((?:\s*\\(?:needspace\{[^}]*\}|chantanchor\{[^}]*\}|(?:officeheadingspace|officevsm|officevmd|officevlg|par)\b))*)/,
          (lead) => `${lead}${hymnAnchors}`);
      }
      // Where an Hour begins, for the PDF's bookmarks: after its heading, which a page break may carry on.
      if (block.type === 'hour-heading') {
        const anchor = `\\chantanchor{${hourAnchor(section.id, blocks.slice(0, i).filter((b) => b.type === 'hour-heading').length)}}`;
        latex = latex.replace(/\n\\nopagebreak\[4\]$/, (end) => `${anchor}${end}`);
      }
      // A day of the Proper of Time is headed «Saturday»; its running head
      // says which: «Advent — Week I — Saturday».
      if (block.type === 'day-heading' && section.partId === 'proprium-de-tempore') {
        latex = latex.replace(/^\\markboth\{.*\}$/m, () => `\\markboth{${sectionMark}}{${sectionMark}}`);
      }
      // The day's mark for the left-hand head, before the break above its heading.
      const dayMark = block.type === 'day-heading' ? latex.match(/^\\markboth\{(.*)\}\{.*\}$/m)?.[1] : undefined;
      const markFirst = (tex: string) => (dayMark ? `\\psdaymark{${dayMark}}${tex}` : tex);
      // A score's own \\needspace is a place to break: under a label kept with it
      // («In Officio feriali:» over «Nunc tempus»), the page broke there instead.
      if (block.type === 'hymn' && /\\nopagebreak\[4\]$/.test(bodyParts[bodyParts.length - 1] ?? '')) {
        latex = latex.replace(/\\officescoreroom/g, '').replace(/\\officescore(anchored)?\{/g, '\\officescore$1kept{');
      }
      const precededByHeader = i > 0 && isStrictHeader(blocks[i - 1]);
      if (isHeaderChainMember(i, precededByHeader)) {
        // A chain's later members ask only for what is left of the room its first
        // kept: asking each for the whole (capped) room again, from lower on the
        // page, broke it after «Common of Martyrs / First Vespers».
        let capped = computeChainNeed(i, precededByHeader);
        if (chainMember === i - 1 && chainLeft !== undefined && approx(chainLeft) < approx(capped)) capped = { ...chainLeft };
        // Raised to four lines, a psalm's quotation went overleaf from its title for want of a third of a line
        // («Psalm 14 / The folly of the wicked» at the foot of Tuesday I, choir edition).
        const least = chainMember === i - 1 && block.type === 'psalm-quote' ? 3 : 4;
        if (approx(capped) < least) capped = { ...capped, bl: capped.bl + least - approx(capped) };
        if (least === 3) capped = { ...capped, bl: Math.max(capped.bl - 0.5, 0) };
        const own = headerBlockRoom(block);
        chainLeft = { bl: capped.bl - own.bl, st: capped.st - own.st };
        if (chainLeft.st < 0) chainLeft = { bl: chainLeft.bl + 3.2 * chainLeft.st, st: 0 };
        if (chainLeft.bl < 0) chainLeft = { bl: 0, st: Math.max(0, chainLeft.st + Math.floor(chainLeft.bl / 3.2)) };
        const needCmd = `\\${overHymnScore(i, precededByHeader) ? 'Needspace' : 'needspace'}{${roomTex(capped)}}`;
        chainMember = i;
        const withNeed = latex.includes('\\officeheadingspace')
          ? latex.replace('\\officeheadingspace', needCmd)
          : `${needCmd}\n${latex}`;
        bodyParts.push(markFirst(withNeed.endsWith('\\nopagebreak[4]') ? withNeed : `${withNeed}\n\\nopagebreak[4]`));
      } else {
        // A place to break after a block's columns: without it, the line that
        // follows columns ending at the foot of a page is set over the folio.
        bodyParts.push(markFirst(/\\end\{paracol\}\\endgroup$/.test(latex.trimEnd()) ? `${latex}\\par\\penalty0` : latex));
      }
    });
    closeColumns();
  });

  const preamble = buildBookPreamble(settings, Object.keys(gabcFiles).length > 0);
  const body = resolveSourcePages(joinPsalmColumns(bodyParts.join('\n\n')), options?.sourcePages);
  const texContent = `${preamble}\n${body}\n\\end{document}\n`;
  return { texContent, gabcFiles };
}
