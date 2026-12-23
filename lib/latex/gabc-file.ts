/**
 * A score as Gregorio is given it: its headers, and what the sources write in
 * ways Gregorio stops at or prints wrong, mended. Kept as
 * englishPsalter has it (lib/latex/book-renderer.ts; `npm run sync:psalter -- --check`).
 */
import { gabcWordsWithI } from '@/lib/psalter-book/latin-accent-fixes';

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
  // «Deo grátias» without its stop, in the Daytime Prayer's score.
  body = body.replace(/(ti-?\([^)]*\)as)(\([^)]*\)\s*\(::\)\s*)$/, '$1.$2');
  // A label («Ant. 2») stands over the mode, above the initial, as the chant books set it.
  const labelLine = label ? `annotation: ${label.replace(/[\r\n;]+/g, ' ').trim()};\n` : '';
  const annLine = labelLine + (annotateMode && annotation ? `annotation: ${annotation.replace(/[\r\n;]+/g, ' ').trim()};\n` : '');
  const cleanName = name.replace(/[\r\n;]+/g, ' ').trim() || 'chant';
  return `name: ${cleanName};\ngabc-copyright: ;\n${annLine}score-copyright: ;\n%%\n${body}\n`;
}
