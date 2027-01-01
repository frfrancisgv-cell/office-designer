import { VERBATIM } from './gabc-text';

/**
 * A score's words spelled as the book spells its Latin, with I for J
 * («Ie-su», «e-ius»): GregoBase writes J in some scores, the Liturgia
 * Horarum and most scores never. Notes and tags keep their letters (a «j»
 * among the notes is a pitch). A score headed in English is left alone.
 */
export function gabcWordsWithI(gabc: string): string {
  if (!/[jJ]/.test(gabc) || /^language:\s*en/im.test(gabc)) return gabc;
  const sep = gabc.indexOf('%%');
  const head = sep === -1 ? '' : gabc.slice(0, sep + 2);
  const body = sep === -1 ? gabc : gabc.slice(sep + 2);
  let notes = 0, tag = false, out = '';
  for (const c of body) {
    if (c === '(') notes++;
    else if (c === ')') notes = Math.max(0, notes - 1);
    else if (!notes && c === '<') tag = true;
    else if (!notes && tag && c === '>') tag = false;
    else if (!notes && !tag && (c === 'j' || c === 'J')) { out += c === 'j' ? 'i' : 'I'; continue; }
    out += c;
  }
  return head + out;
}

/**
 * A score's notes and words (what follows «%%») put right for engraving: what its editor typed amiss, and the TeX and
 * the codes of the books it comes from. The PDF (`buildGabcFile`) and the web page (`GabcScorePreview`) both draw the
 * score this returns, so that a score mended for one is mended for the other.
 */
export function cleanScoreBody(raw: string, english = false): string {
  let body = raw;
  // What is Latin spelling only (i for j, the ligatures) is left alone in an English hymn.
  if (!english) body = gabcWordsWithI(body);
  body = body.replace(/\(\s*z\s*\)/g, ' ');
  // A word's space typed before its last note instead of after it («vá(f)mus (g)om(h)nes», Horis peráctis; «Quæ (h)ca»):
  // the two words printed as one, «solvámusomnes».
  body = body.replace(/([\p{L},.;:!?])[ \t]+(\([a-mA-M][^()]*\))(?=\p{L})/gu, '$1$2 ');
  // A verse's full stop left beside the next sign («e(g)ius(h::) .<sp>V/</sp>()»): back to its word.
  body = body.replace(/(\([^()]*\))\s+\.(?=<sp>[VR]\/)/g, '.$1 ');
  // So with any stop left standing after its word's last note («lí(g)li(g)um(h)  , *(;)», «ter(hg)ra(g)  ,(,) at(g)»).
  body = body.replace(/(\p{L})(\([^()]*\))[ \t]+([,;:.])(?=[ \t]*[*(])/gu, '$1$3$2 ');
  // What stands before a responsory's verse closes with a stop («Allelúia, allelúia ℣ Die ac nocte»).
  body = body.replace(/([a-zà-ÿæœǽ])(\([^()]*\)\s*(?:\([:;]+\)\s*)?(?:<nlba>)?<sp>V\/<\/sp>)/g, '$1.$2');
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
  body = body.replace(/San\(((?:ixi|i)g!hwiH!gs)\+\s*/g, 'San($1<)cto.(ghGFgf) (::) † ');
  // Notes whose bracket was never closed («mén(fVe)ti(de)um.(e. (::)»):
  // Gregorio read the bar as part of them.
  body = body.replace(/\(([^()\s]+)\s+(?=\()/g, '($1) ');
  // Text after the final bar («(::) u», «(::) .»), and a rubric written in the
  // words' place as a note-level «[alt:…]» («[alt:Pro papa:] 4.Tu(f)»):
  // Gregorio stops at both.
  body = body.replace(/(\([^()]*::[^()]*\))[^()]*$/, '$1');
  // …and its first four syllables keep to one line, so that the direction has room beside the margin («For a bishop:»
  // stood over «4. Virtú-» at a line's end and ran 14 points past it).
  body = body.replace(/\[alt:([^\]]*)\]\s*((?:[^()]*\([^()]*\)){1,4})/g, '<nlba><alt>$1</alt>$2</nlba>');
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
  // The daggers that send a long responsory back to its second part are red, as the star is.
  body = body.replace(/(^|[\s)])([†‡])(?=[\s(])/g, '$1<c>$2</c>');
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
  // The words an antiphon takes up again in Easter Time have a comma before their alleluia, as in the texts; three
  // scores left it out («T.P. † vo(h)cá(g)bi(g)tur(gvFD) al(f)le(fg)lú(g)ia.», Saint Joseph, 1 January 2027).
  body = body.replace(/(<i>T\. ?P\.<\/i>(?:<v>[^<]*<\/v>|<c>†<\/c>\(\))?\s*\(::\)[^:]*?\p{L})(\([^()]*\)\s+al\([^()]*\)le\()/gu, '$1,$2');
  // So with a full stop typed after them («fo(e)ras(e). <i>T.P.</i>», Omne quod dat: «foras .»).
  body = body.replace(/([^\s()<>.]+)(\([a-m][^()]*\))\.(?=\s)/g, '$1.$2');
  // A bar set against the last syllable of a word («mur.(e.)(:)») left the word open, and at a line's end
  // Gregorio printed a hyphen after its stop («redímimur.-»). Within a word it stays («(f)(,)le(g)»).
  body = body.replace(/(\([^()]*[^()\s][^()]*\))(\([,;:]+\d?'?\))(?=\s|$)/g, '$1 $2');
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
  // …or the one after it, where it opens the word («d<i>i</i>()á(dc)bo(ed)lus»: «di á-bo-lus», a hymn of Easter Time).
  body = body.replace(/(^|\s)(\p{L}*<i>\p{L}+<\/i>)\(\)(?=\p{L}+\([a-m])/gu, '$1$2');
  // A bar written among the notes of a word's first syllable, before them («Vír(,f)gi(hg)nis»), took the
  // hyphen from the word («Vír ginis», 8 December): it goes before the word. So does a breath («stel(`h>)la(g)», Epiphany).
  body = body.replace(/(^|\s)([^\s()]*\p{L}[^\s()]*)\(([`,;:]+)([a-m][^()]*)\)/gu, '$1($3) $2($4)');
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
  // A «z» after a syllable's notes ends the line there, within the word («tu(fez)i», Beáta, quæ credidísti) or the
  // Euouae («u(hz) a(i)», Véniet fórtior, whose last two vowels had a staff to themselves). A «Z» leaves the staff unfilled.
  body = body.replace(/(\p{L}\([a-m][^():;,]*)[zZ]\)/gu, '$1)');
  // Nor does a bar with a «z» end it: «Allelúia.(::z-) In Lent † sæculórum» spread the ferial tone over five staves.
  body = body.replace(/\(([,;:]{1,2})z[-+]?\)/g, '($1)');
  // Or with a «Z» while more is to be sung: «mí-se-ros.(::Z-) 3. Ille» made two paragraphs of Auróra lucis, and left «A-men.»
  // a staff to itself. The answer to a versicle still begins its own staff («apéries. ℟. Et os meum»).
  body = body.replace(/\(([,;:]{1,2})Z[-+]?\)(?=\s*\S)(?!\s*<sp>R\/)/g, '($1)');
  // A syllable cut from its notes by a line's end or a space lost its hyphen («adiutó ri-um», «Dó mino»).
  body = body.replace(/(\p{L})\s+\((?=[a-m])/gu, '$1(');
  // Nor is «Dómino» two words where the space follows the notes («Dó(h) mi(g)no», Benedicámus Dómino).
  if (!english) body = body.replace(/(?<!\p{L})(D[oó]\([^()]*\))\s+(?=mi\([^()]*\)n(?:e|us|um|o|i)(?!\p{L}))/gu, '$1');
  // The ℣ and ℟ under the notes have no full stop; a few scores gave them one.
  body = body.replace(/(<sp>[VR]\/<\/sp>)\./g, '$1');
  if (!english) {
    body = body.replace(/(?<!\p{L})sæ(?=\([^()]*\)cu\([^()]*\)l(?:a|i|o|um)(?!\p{L}))/gu, 'sǽ')
      .replace(/(?<![\p{L}])Do(?=\([^()]*\)mi\([^()]*\)n(?:e|us|um|o|i)(?!\p{L}))/gu, 'Dó');
  }
  // The differentia (E u o u a e) is one cue and is never parted at a line's end.
  body = body.replace(
    /(?<![\p{L}>])(E\([^)]*\)\s*u\([^)]*\)\s*o\([^)]*\)\s*(?:\([^)]*\)\s*)?u\([^)]*\)\s*a\([^)]*\)\s*e)([.,]?)(\([^)]*\))/giu,
    (_, vowels: string, stop: string, notes: string) => // one was typed «E U O U A E.», and one antiphon has two endings
      `<nlba><eu>${vowels.replace(/(\([^)]*\))|\p{L}/gu, (m, n: string | undefined, at: number) => n ?? (at ? m.toLowerCase() : 'E'))}${stop}</eu></nlba>${notes}`,
  );
  // Nor is the word that sends an invitatory back to its psalm, nor a hymn's Amen: «Vení-» ended a staff and «te,» had
  // the next to itself (Saturday of Week I in Fr. John-James's edition, 25 December 2026).
  body = body.replace(
    /(\(::\)\s*)((?:Ve\([^()]*\)\s*n[ií]\([^()]*\)\s*te|Iu\([^()]*\)\s*bi\([^()]*\)\s*l[ée]\([^()]*\)\s*mus|A\([^()]*\)\s*men)[,.]?)(\([^()]*\))(?=\s*(?:\([^()]*\)\s*)*$)/u,
    '$1<nlba>$2</nlba>$3', // closed before the last note: Gregorio refuses a score that ends in a tag
  );
  // «T.P.» and its double bar go with the word they direct: one antiphon in ten that has them ended a staff there, and
  // «Allelúia» began the next (Saint Joseph, Second Vespers, 25 December 2026).
  body = body.replace(/\bExtra <i>(T\. ?P\.<\/i>)/g, '<i>Extra $1');
  body = body.replace(/(<i>(?:Extra )?T\. ?[PQ]\.<\/i>(?:<v>[^<]*<\/v>)?\s*\([^()]*\)\s*(?:<c>†<\/c>\(\)\s*)?)([^\s()<>]+)(?=\([a-m])/gu, '<nlba>$1$2</nlba>');
  // Nor does the word before it leave its last syllable to begin the staff («tu- / is. T.P. † tuis», 27 December 2026).
  body = body.replace(/([^\s()<>]+\([^()]*\)[^\s()<>]+\([^()]*\)\s*(?:\(::\)\s*)?)<nlba>(?=<i>(?:Extra )?T\. ?[PQ]\.)/gu, '<nlba>$1');
  // The dagger to which «T.P. †» sends the singer goes with the word it marks: it ended a staff («pérmanes † / Virgo.»).
  body = body.split(/(<nlba>[^]*?<\/nlba>)/u).map((part, i, all) => i % 2 ? part : part
    .replace(/((?:<v>\\GreDagger<\/v>|<c>†<\/c>)\(\)\s*)([^\s()<>]+)(?=\([a-m])/gu, '<nlba>$1$2</nlba>')
    .replace(/((?:<v>\\GreDagger<\/v>|<c>†<\/c>)\(\)\s*)$/u, (dagger) => (all[i + 1] ? `\u0000${dagger}` : dagger)))
    .join('').replace(/\u0000([^\u0000]*?)<nlba>/gu, '<nlba>$1');
  // And the ℣ of a short responsory with its verse («á-spero. ℣» ended a staff, and «Glória Patri» began the next).
  body = body.replace(/(<sp>[VR]\/<\/sp>\s*\((?:::?)?\)\s*)([^\s()<>]+)(?=\([a-m])/gu, '<nlba>$1$2</nlba>');
  // «the Church-’s rock», two syllables sung, is not parted at a line's end.
  body = body.replace(/([^\s()<>]+\([^()]*\)['’]s[^\s()]*\([^()]*\))/gu, '<nlba>$1</nlba>');
  // «Deo grátias» without its stop, in the Daytime Prayer's score.
  body = body.replace(/(ti-?\([^)]*\)as)(\([^)]*\)\s*\(::\)\s*)$/, '$1.$2');
  return body;
}

/** What stands among a score's words but is not sung: «T.P.», «In Lent», «For a man:», «as far as», and the daggers. */
export const SCORE_DIRECTION = /(?:Extra )?T\. ?[PQ]\.|In Lent|In Quadr\.|(?:For|Pro) [^<>()]*:|as far as|usque ad|[†‡]/;

/** Those directions in red for GregorioTeX, as the star, the ℣ and the stanza numbers beside them are. */
export function directionsInRed(body: string): string {
  return body
    .replace(/<c>[^<]*<\/c>|\([^()]*\)|(In Lent|In Quadr\.)(?= )/g, (m, lent?: string) => (lent ? `<c><i>${lent}</i></c>` : m))
    .replace(new RegExp(`(?<!<c>)<i>(${SCORE_DIRECTION.source})</i>`, 'g'), '<c><i>$1</i></c>')
    .replace(/(?<!<c>)<v>((?:\\ )?\\GreDagger)<\/v>/g, '<c><v>$1</v></c>');
}

/**
 * The notes and words of a score as Exsurge reads them: put right as for the PDF (`cleanScoreBody`), then without what
 * is GregorioTeX's own.
 */
export function extractGabcBodyAndHeaders(raw: string): {
  body: string;
  annotation?: string;
} {
  if (!raw) return { body: '' };
  const sep = raw.indexOf('%%');
  const headerPart = sep === -1 ? '' : raw.slice(0, sep);
  const annotMatch = headerPart.match(/^annotation:\s*([^;]+);/im);

  // A transcriber's remark, from «%» to the end of its line, is not read.
  const written = raw.slice(sep === -1 ? 0 : sep + 2).replace(/(^|[ \t])%[^\n]*$/gm, '$1').trim();
  const cleanBody = cleanScoreBody(written, /^language:\s*en/im.test(headerPart))
    .replace(/(\([cfCF]b?[1-4]b?\))\s*\1/g, '$1')
    // The brackets round «eos (eas)» are drawn in TeX among the notes: with the words, where a chant's own cannot stand.
    .replace(/\/\(\)(?=[^\s()]*\(\[gv:)/g, '')
    .replace(/([^\s()]*)\(\[gv:\\raise[^\]]*\]/g, '[$1(')
    .replace(/([^\s()]*)\(([^()[\]]*)\[gv:\\kern[^\]]*\]\)/g, '$1]($2)')
    // Gregorio's adjustments of a sign's height or a space («[oh:h]», «/[-0.3]»).
    .replace(/\([^()]*\)/g, (notes) => notes.replace(/\[[^\]]*\]/g, ''))
    // The TeX written for a sign: a star, the daggers, a dash («T.P.\ \GreDagger»).
    // A word set under another («Hic», «Hæc») goes beside it in brackets: a parenthesis would be read as notes.
    .replace(/<v>(.*?)<\/v>/g, (_, tex: string) => `${tex.startsWith('\\ ') ? '\u00a0' : ''}${VERBATIM[tex] ?? ''}`.replace('(', '[').replace(')', '] '))
    // A star needs notes, if only none: alone before a syllable, «* fí(ji)», Exsurge takes it for its mark of bold type,
    // and the star was lost and the syllable black.
    .replace(/(\([^)]*\))|\*(?!\()/g, (_, notes?: string) => notes ?? '*()')
    .replace(/<sp>'(ae|oe|æ|œ)<\/sp>/g, (_, l: string) => (/[aæ]/.test(l) ? 'ǽ' : 'œ́'))
    .replace(/<sp>(ae|oe)<\/sp>/g, (_, l: string) => (l === 'ae' ? 'æ' : 'œ'))
    .replace(/<sp>V\/<\/sp>/g, '℣')
    .replace(/<sp>R\/<\/sp>/g, '℟')
    .replace(/<\/?(?:i|b|sc|v|sp|c|e|ul|alt|nlba|eu)>/gi, '');

  return {
    body: cleanBody,
    annotation: annotMatch ? annotMatch[1].trim() : undefined,
  };
}

/** What the web page cannot draw in a score: TeX or a tag left among its words, a sign among its notes that is none. */
export function notDrawnOnWeb(raw: string): string | undefined {
  for (const [, words, notes] of extractGabcBodyAndHeaders(raw).body.matchAll(/([^()]*)\(([^()]*)\)/g)) {
    const odd = /[\\<>|%$]|\p{Co}/u.exec(words) ?? /[\\[\]{}|%]|[^\s!-~]/u.exec(notes);
    if (odd) return `${words.trim()}(${notes})`;
  }
  return undefined;
}
