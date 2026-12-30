import { splitLatinWord } from '../psalm-tones/latin-syllabify';
import { closeUpStops } from './antiphon-fixes';

/**
 * Misprints of the hymn scores, whose words the hymn's text is taken from: a
 * vowel elided in singing and so left out («quem mir sibi», «in flet orántes»),
 * or a wrong letter («Mercéde quo nunc»). The Liturgia Horarum's own text, line
 * for line beside them, gives the right word. Where a score follows another
 * recension («Cónditor alme», Urban VIII's texts), its words are left.
 * An elided vowel is in italics in the score and has no note of its own.
 */
const FIXES: [text: string, right: string, score?: RegExp, scoreRight?: string][] = [
  ['egrégie Paule', 'egrégie, Paule', /gi\(e\)e\(e'_\)/, "gi(e)e,(e'_)"],
  ['Inclyto Paráclito', 'ínclito Paráclito', /[Ii]n(\([^()]*\))cly(\([^()]*\))to\(/, 'ín$1cli$2to('],
  ['quem mir sibi', 'quem mire sibi', /mir\(d\) si\(/, 'mir<i>e</i>(d) si('],
  ['cum Patr et', 'cum Patre et', /Patr\(ed\) et\(/, 'Patr<i>e</i>(ed) et('],
  ['germen benedíct ab', 'germen benedícta ab', /díct\(fe\) ab\(/, 'díct<i>a</i>(fe) ab('],
  ['in flet orántes', 'in fletu orántes', /flet\(f\) o\(/, 'flet<i>u</i>(f) o('],
  ['hærébant ist assíduis', 'hærébant istæ assíduis', /ist\(h\) as\(/, 'ist<i>æ</i>(h) as('],
  ['largíre dona Spíritus', 'largíre dona, o Spíritus', /na\(ed\) Spí\(ef\)/, 'n<i>a</i>, o(ed) Spí(ef)'],
  ['qui parvis síderis', 'qui parvi síderis', /par\(f\)vis\(ef\) sí/, 'par(f)vi(ef) sí'],
  ['natúra lucis pérpetis', 'natúra lucis pérpeti', /pér\(g\)pe\(f\)tis\./, 'pér(g)pe(f)ti.'],
  ['clarum dies labóribus', 'clarum diem labóribus', /di\(f\)es\(e\) la\(/, 'di(f)em(e) la('],
  ['tu casta dírige', 'tu castam dírige', /cas\(h\)ta\(f\) dí/, 'cas(h)tam(f) dí'],
  ['nec ulla pérferant', 'nec ullas pérferant', /ul\(e\)la\(d\) pér/, 'ul(e)las(d) pér'],
  ['Mercéde quo nunc', 'Mercéde quos nunc', /quo\(h\) nunc\(f\) ád/, 'quos(h) nunc(f) ád'],
  ['ábditos nobis vetústos', 'ábditos novis vetústos', /no\(e\)bis\(eh\) ve\(g\)tú/, 'no(e)vis(eh) ve(g)tú'],
  ['Mundo corde et córpore', 'Mundos corde et córpore', /Mun\(fi\)do\(h\) cor/, 'Mun(fi)dos(h) cor'],
  ['cucúrrit fórtier', 'cucúrrit fórtiter', /fór\(d'\)ti\(d\)er,/, "fór(d')ti(d)ter,"],
  ['suis minístrum múneris', 'sui minístrum múneris', /su\(g\)is\(h\) mi\(g\)ní/, 'su(g)i(h) mi(g)ní'],
  ['puris fovéas áctibus', 'puris fovébas áctibus', /fo\(e\)vé\(gfh\)as\(gf\)/, 'fo(e)vé(gfh)bas(gf)'],
  ['dignis corónas gáudiis', 'dignis corónat gáudiis', /ró\(gfh\)nas\(gf\) gáu/, 'ró(gfh)nat(gf) gáu'],
  ['Arcentes lupos e', 'Arcent lupos e', /Ar\(f\)cen\(ffe\)tes\(d\) lu\(e\)pos e\(g\)/, 'Ar(f)cent(ffe) lu(d)pos(e) e(g)'],
  ['et nos tu in cæléstibus', 'et nos ut in cæléstibus', /nos\(i'\) tu\(j\) in\(k\)/, "nos(i') ut(j) in(k)"],
  ['de vértice.\nCarméli', 'de vértice\nCarméli', /ce\.\(g\.\) \(;\) Car/, 'ce(g.) (;) Car'],
  ['tenébras détegit', 'tenébras détegis', /(dé\([^()]*\)te\([^()]*\))git(?=[,.]?\()/, '$1gis'],
  ['ramum viréntis grátia', 'ramum viréntis grátiæ', /(vi\(i\)rén\(ji\)tis\(h\) grá\(ih\)ti\(gh\))a\./, '$1æ.'],
  ['Glória, tibi Dómine,', 'Glória tibi, Dómine,', /a,\(eg\) ti\(g\)bi\(ed\) Dó/, 'a(eg) ti(g)bi,(ed) Dó'],
  ['Glória tibi Dómine,', 'Glória tibi, Dómine,', /(ti\([^()]*\)bi)(\([^()]*\) Dó)/, '$1,$2'],
  ['ceu turbo nascéntes', 'ceu turbo nascéntes', /lit\.(\s*\([^()]*\)\s*\(,\)\s*ceu)/, 'lit$1'],
  ['tuis obédiens', 'tuis obœ́diens', /(o\([^()]*\)b)é(?=\([^()]*\)di\([^()]*\)ens)/, '$1œ́'],
  // «sæ-» left as two letters on two notes, a note too many for the verse («Iam lucis»).
  ['sempitérna sǽcula', 'sempitérna sǽcula', /sa\(g\)e\(f\)cu\(e\.\)la\.\(e\)/, 'sǽ(g)cu(f)la.(e.)'],
  // One verse on two lines, in each stanza.
  ['non laude tua,\nsed sanctórum', 'non laude tua, sed sanctórum'],
  ['précibus almis\nvestris nos', 'précibus almis vestris nos'],
  ['sit Trinitáti\nsalus indivídua', 'sit Trinitáti salus indivídua'],
  ['labe nostræ o ríginis', 'labe nostræ oríginis', /træ\(\) o\(hj\) rí/, 'træ() o(hj)rí'],
  // Whole stanzas on one line, where the hymn's others and the Liturgia Horarum break them.
  ['mores ínstrue, Et mente polum nos transférre sátage: Donec perféctum largiátur plénius, Evacuáto', 'mores ínstrue,\nEt mente polum nos transférre sátage:\nDonec perféctum largiátur plénius,\nEvacuáto'],
  ['sempitérna glória, Honor, potéstas, atque iubilátio, In unitáte, cui manet impérium, Ex tunc, et modo, per ætérna sǽcula. Amen.', 'sempitérna glória,\nHonor, potéstas, atque iubilátio,\nIn unitáte, cui manet impérium,\nEx tunc, et modo, per ætérna sǽcula.\nAmen.'],
  ['honor, decus, glória, qui nos prece Domínici ducat ad cæli gáudia. Amen.', 'honor, decus, glória,\nqui nos prece Domínici ducat ad cæli gáudia.\nAmen.'],
  ['ad te, regína cǽlitum, confugiéntes', 'ad te, regína cǽlitum,\nconfugiéntes'],
  ['aurem nobis accómmoda, per quam', 'aurem nobis accómmoda,\nper quam'],
  ['vitam depósce fámulis, et pæniténdi', 'vitam depósce fámulis,\net pæniténdi'],
  ['sanctórum orant ágmina; tuis', 'sanctórum orant ágmina;\ntuis'],
  ['vota comple fidélium, ac vitam', 'vota comple fidélium,\nac vitam'],
  ['et Spíritu Paráclito, qui te præ cunctis', 'et Spíritu Paráclito,\nqui te præ cunctis'],
  ['sed et æmulátor, cáritas Christi, fac, ut usque nostrum pectus adúrat.', 'sed et æmulátor,\ncáritas Christi, fac, ut usque nostrum pectus adúrat.'],
  // The last verse of a stanza without its stop.
  ['nostrísque inténde précibus\n', 'nostrísque inténde précibus.\n', /(pré\(fe\)ci\(de\)bus)\(e\.\)/, '$1.(e.)'],
  ['Amóris hymnum prómimus\n', 'Amóris hymnum prómimus.\n', /(pró\(g\)mi\(fe\)mus)\(e\.\)/, '$1.(e.)'],
  ['Incorporátum gígnere\n', 'Incorporátum gígnere.\n', /(gí\(gfg\)gne\(fe\)re)\(e\.\)/, '$1.(e.)'],
  ['tuórum, sancte Ioánnes\n', 'tuórum, sancte Ioánnes.\n', /(cte\(fe\) Io\(de\)án\(e\.\)nes)\(e\.\)/, '$1.(e.)'],
  ['dux bone transfer\n', 'dux bone transfer.\n', /(bo\(fe\)ne\(de\) trans\(e\.\)fer)\(e\.\)/, '$1.(e.)'],
  ['merémur daque medelam\n', 'merémur daque medélam.\n', /(me\(cd\)d[eé]\(d\.\)lam)\(d\.\)/, '$1.(d.)'],
  ['almo Spíritu in sempitérna sǽcula\nAmen', 'almo Spíritu in sempitérna sǽcula.\nAmen'],
  ['sequi vi-ta,', 'sequi vita,', /vi-\(i'_\)ta/, "vi(i'_)ta"],
  ['ante térmi-num', 'ante términum'],
  ['sancta meménto Ecclésiæ', 'sanctæ meménto Ecclésiæ'],
  ['In veste " Princeps príncipum Regúmque Rex Altíssimus. "', 'In veste « Princeps príncipum Regúmque Rex Altíssimus ».', /"\s+(Prin\(g\)[\s\S]*?si\(cd\)mus)\. "\(d\.\)/, '« $1 ».(d.)'],
  // A direction to the singers, not part of the hymn.
  ['Sequens conclusio numquam mutátur. ', '', /Sequens conclusio numquam mutátur\. /, ''],
  ['advénerit\nchristus in fine', 'advénerit\nChristus in fine', /chris(\(f\)tus\(ed\) in)/, 'Chris$1'],
  ['ante térmi-num', 'ante términum', /mi-\(e\)num/, 'mi(e)num'],
  ['de fínibus ~;', 'de fínibus;', /bus\(d\.\) ~;\(;\)/, 'bus;(d.) (;)'],
  // A capital or a stop inside a sentence, where the melody's book began its lines with capitals: as the Liturgia Horarum has it.
  ['méntium, Te córdium', 'méntium, te córdium', /Te\(fd\) cór/, 'te(fd) cór'],
  ['Tibi, Virgo, tríbuit', 'tibi, Virgo, tríbuit', /Ti(\([^()]*\)bi,\([^()]*\) Vir)/, 'ti$1'],
  ['tríbuit corónam.\nAtque Regínam', 'tríbuit corónam,\natque Regínam', /(co\([^()]*\)ró\([^()]*\)nam)\.(\([^()]*\)\s*\(:\)\s*)At(?=\([^()]*\)que)/, '$1,$2at'],
  ['spirítuum,\nPrætérita', 'spirítuum,\nprætérita', /Præ(?=\([^()]*\)tér\([^()]*\)i\([^()]*\)ta)/, 'præ'],
  ['vestris oratiónibus\nNos ferte', 'vestris oratiónibus\nnos ferte', /Nos(?=\([^()]*\) fer)/, 'nos'],
  ['pie rex, Per ævum', 'pie rex, per ævum', /Per(?=\([^()]*\) æ)/, 'per'],
  ['résonet Per omnem', 'résonet per omnem', /Per(?=\([^()]*\) om)/, 'per'],
  ['Proli, Et tibi compar', 'Proli, et tibi compar', /Et(?=\([^()]*\) ti\([^()]*\)bi\([^()]*\) com)/, 'et'],
  // A word parted in two, or a common noun taken for Our Lady's name («mária», seas).
  ['ex coléndus', 'excoléndus', /ex(\([^()]*\)) co(?=\([^()]*\)lén)/, 'ex$1co'],
  ['de víceras', 'devíceras', /de(\([^()]*\)) ví(?=\([^()]*\)ce\([^()]*\)ras)/, 'de$1ví'],
  // A word written twice: «sceptrum géntium» (the Liturgia Horarum has the stanza otherwise).
  ['sceptrum témporum', 'sceptrum géntium', /(scep\([^()]*\)trum\([^()]*\)\s+)tém(\([^()]*\))po(\([^()]*\))rum/, '$1gén$2ti$3um'],
  ['rex in signis victóriæ', 'rex insígnis victóriæ', /in(\([^()]*\))\s+s[ií]g(\([^()]*\)nis\([^()]*\)\s+vic)/, 'in$1síg$2'],
  ['fundávit ac María', 'fundávit ac mária', /ac(\([^()]*\)) Ma(\([^()]*\))rí(\([^()]*\))a/, 'ac$1 má$2ri$3a'],
  // The clause that follows begins a line, its comma left out («Cæléstis formam glóriæ»).
  ['corda levat fidélium\nunde', 'corda levat fidélium,\nunde'],
  ['virgo mater mirífica,', 'virgo mater mirífica,', /(rí\([^()]*\)fi\([^()]*\)ca)\.(?=\([^()]*\) \(::\))/, '$1,'],
];

/**
 * Bars and Amens of the scores, mended before the English is set under them:
 * - the Amen the Liturgia Horarum prints, left out of the score: sung as the same melody sings it in the
 *   book's other hymns («Te, Catharína», «Quod chorus vatum»);
 * - Saint Dominic's last stanzas, a syllable out with their notes («ad-iún-gens» sung as four, «De-o et» as two
 *   of its own), run together, the number «5.» set as a sung word and the Amen without a bar: set as the first three;
 * - Saints Michael, Gabriel and Raphael: a syllable («Fílio») with no notes, a stop after the Amen's.
 */
const BARS: [text: string, score: RegExp, right: string][] = [
  ['natális est', /(sǽ\(hi\)cu\(hg\)la\.\(g\.\) \(::\))\s*$/, '$1 A(ghg)men.(fg..) (::)'],
  ['morte imitémur', /(mi\(f\)té\(g\.\)mur\.\(g\.\) \(::\))\s*$/, '$1 A(ghg)men.(fg..) (::)'],
  ['Sit trino Deo', /cre\(g\)bros\(i\) a\(j\)di\(k\)ún[^]*?\s*A\(ghg\)men/,
    'cre(g)bros(i) ad(j)iún(k)gens(klk) sé(j)du(i)lis(hig.) (,)\nfle(g)tus(d) o(g)ra(g)ti(ghg)ó(ge)ni(fg)bus.(g.) (::)\n'
    + '<c>5.</c> Sit(g) tri(d)no(g) De(g)<i>o</i> et(ghg) sím(ge)pli(fg)ci(g.) (,)\nlaus,(h!iwji) ho(h)nor,(g) de(h)cus,(gf) gló(e)ri(f)a,(g.) (;)\n'
    + 'qui(g) nos(i) pre(j)ce(k) Do(klk)mí(j)ni(i)ci(hig.) (,)\ndu(g)cat(d) ad(g) cæ(g)li(ghg) gáu(ge)di(fg)a.(g.) (::)\nA(ghg)men'],
  ['archángeli', /rén\(j\)ti\(ij\) et\(k\) Fí\(j\)lio \(,\)/, 'rén(j)t<i>i</i> et(ij) Fí(k)li(j)o(ih__) (,)'],
  ['archángeli', /men\(de\.\.\)\.\(::\)/, 'men.(de..) (::)'],
];

export function fixHymnBars(gabc: string, textLa: string): string {
  return withAmen(BARS.reduce((g, [text, score, right]) => (textLa.includes(text) ? g.replace(score, right) : g), unnoteElided(gabc)), textLa);
}

/** Compline's antiphons of Our Lady, filed with the hymns, have no Amen. */
const NO_AMEN = /^\W*(?:Alma Redempt|Ave,? Reg[ií]na|Salve,? Reg[ií]na|Reg[ií]na c|Sub tuum)/i;

/**
 * The Amen the Liturgia Horarum prints after every hymn, where the score of the whole hymn leaves it out (seventeen,
 * «Ætérne lucis Cónditor»), and the text read from it too. It is sung on the melody's last note as 280 of the
 * book's 300 hymns sing it: the note, the one above, the note again; the one below, and the note.
 */
export function withAmen(gabc: string, textLa: string): string {
  if (NO_AMEN.test(textLa) || (gabc.match(/\(::\)/g) ?? []).length < 2) return gabc;
  const at = gabc.indexOf('%%') + 2;
  const words = gabc.slice(at).replace(/\([^()]*\)|<[^>]*>/g, '');
  if (/\bA-?men\W*$/i.test(words)) return gabc;
  const last = /([a-m])[^a-m()]*\)\s*\(::\)\s*$/.exec(gabc)?.[1];
  if (!last || last < 'b' || last > 'l') return gabc;
  const step = (n: number) => String.fromCharCode(last.charCodeAt(0) + n);
  return `${gabc.trimEnd()}\nA(${last}${step(1)}${last})men.(${step(-1)}${last}..) (::)`;
}

/**
 * Verses of the Hours' hymns pointed one way in one volume and another in the next («Splendor patérnæ, glóriæ»,
 * «Nunc, Sancte, nobis Spíritus»), or in the tones' appendix: as the Ordinary prints them, everywhere, in the
 * text and in the score, where each syllable has its notes in brackets. One score sets a space before its stop
 * («me(ghg)rí(fe)di(de)es ;(e)»), which got a second stop, «merídies;;» (29 December 2026).
 */
const VERSE_POINTS = [
  'Splendor patérnæ', 'Nunc, Sancte, nobis, Spíritus,', 'Christe, qui splendor et dies,', 'tenébras détegis,', 'beátis prǽdicans.',
  'Te lucis ante términum', 'rerum creátor, póscimus,', 'ígnibus merídiem,', 'succéssibus detérminans,', 'trinæ virtútis glóriam,',
  'veræ salútis glória,', 'beáti Agni hóstia,', 'tenébricat merídies;',
  // The melodies' books point these otherwise than the Liturgia Horarum («infúnde amórem, córdibus», «sit æqua, Iesu glória»), 28 December 2026.
  'infúnde amórem córdibus,', 'Iesu, tibi sit', 'Præsta, beáta', 'concéde, simplex', 'sit æqua, Iesu, glória,', 'egrégie, Paule, mores',
  'potéstas atque', 'ex tunc et modo', 'Patris ac Nati,', 'cum Patre et almo', 'una Patri Filióque',
].map((verse): [RegExp, string[]] => {
  const words = verse.split(' ');
  const notes = '(?:\\([^()]*\\))*';
  const letters = (w: string) => [...w.replace(/[,;.]/, '')].map(c => (c === 'ǽ' ? "(?:ǽ|'æ)" : c)).join(notes);
  return [new RegExp(`(?<!\\p{L})${words.map(w => `(${letters(w)})((?: ?[,;.])?)(${notes})`).join('(\\s+)')}(?!\\p{L})`, 'giu'), words.map(w => /[,;.]$/.exec(w)?.[0] ?? '')];
});

export function fixVersePoints(text: string): string {
  return VERSE_POINTS.reduce((t, [verse, points]) => t.replace(verse, (...m) =>
    points.map((point, i) => `${m[4 * i + 1]}${point}${m[4 * i + 3]}${i < points.length - 1 ? m[4 * i + 4] : ''}`).join('')), text);
}

/**
 * A small word with a capital at a line's beginning, though the sentence goes on («vestris oratiónibus / Nos ferte»,
 * «sit glória, / Eiúsque soli Fílio»): the melody's book began its lines so. The Liturgia Horarum has none, in the
 * text or under the notes, where a bar stands for the line's end. Names and titles keep theirs.
 */
const LINE_WORDS = ['Ut', 'Ac', 'Et', 'Tu', 'In', 'Sed', 'Nox', 'Dum', 'Nos', 'Unum', 'Præsta', 'Appáre', 'Eiúsque'];
const NOTES = '(?:\\([^()]*\\))?';
const LINE_CAPITAL = new RegExp(`(?<=[\\p{L},;][ \\r]*\\n[ \\r]*)(?:${LINE_WORDS.join('|')})(?=[ ,])`, 'gu');
const BAR_CAPITAL = new RegExp(`(?<=[\\p{L}>,;]\\([^()]*\\)\\s*\\([,;]\\)\\s*)(?:${LINE_WORDS.map((w) => [...w].join(NOTES)).join('|')})(?=,?\\()`, 'gu');
const smallFirst = (w: string) => w[0].toLowerCase() + w.slice(1);

/** The hymn's text once its stanzas and verses are parted (enrich.ts): a stanza keeps its capital. */
export function smallLineStarts(text: string): string {
  return text.replace(LINE_CAPITAL, smallFirst);
}

export function fixHymnText(text: string): string {
  // …and the words the books spell one way but for a hymn or two (latin-accent-fixes.ts; under the notes, `rightDivisions`).
  return fixVersePoints(FIXES.reduce((t, [wrong, right]) => t.replace(wrong, right), text)).replace(/(?<=\p{L})[ \u00a0\u202f]+(?=[:;!?])/gu, '')
    .replace(/([IÍí])nclyt/g, '$1nclit').replace(/\bHevæ/g, 'Evæ').replace(/\bunquam/g, 'umquam').replace(/(?<!\p{L})Amen\s*$/u, 'Amen.').replace(/\bsolémn/g, 'sollémn').replace(/(?<!\p{L})cœnæ/gu, 'cenæ');
}

/**
 * The same misprints in the score; a score is mended only where its text has the fault. An English hymn under
 * the notes (`english`) elides nothing: «Thre*e* hours», «pur*e*, as» had the Latin's italics, 24-25 December 2026.
 */
export function fixHymnScore(gabc: string, textLa: string, english = false): string {
  const mended = FIXES.reduce((g, [wrong, , score, right]) => (score && textLa.includes(wrong) ? g.replace(score, right!) : g), fixHymnBars(gabc, textLa));
  const pointed = fixVersePoints(mended).replace(BAR_CAPITAL, english ? (w) => w : smallFirst).replace(/ ~;\(;\)/g, ' (;)');
  return english ? pointed : italicElisions(pointed);
}

/**
 * A word of two syllables whose second is elided, written whole over the first one's note («domo(i) æ(h)tér»,
 * «Christi(g) a(f)mó»): seventeen places, where nothing showed that the last vowel is not sung. It is parted as the
 * rest are, «do(i)mo() æ(h)tér».
 */
function partElided(gabc: string): string {
  return gabc.replace(/(?<![\p{L}>)\\'])(\p{L}+[aeiouæ]m?)([,;:.]?)\(([a-m][^()]*)\)(?=\s*[aeiouáéíóúæœǽh])/giu, (m, word: string, point: string, notes: string) => {
    const parts = splitLatinWord(word);
    return parts.length === 2 && !/^cui$/i.test(word) ? `${parts[0]}(${notes})${parts[1]}${point}()` : m;
  });
}

/**
 * Five hymns gave the elided vowel a hollow note («Chris(hi)tí(g)que(hr) a(h)mó»), which no other hymn has. One had
 * the next vowel's first note beside it («be(ed)á(g)te(ghr) A(h)pós»): that goes to the vowel that is sung. It goes
 * before the English is fitted, which filled it with a syllable too many («refusing the love»).
 */
function unnoteElided(gabc: string): string {
  return gabc.replace(/([aeiouæœ]m?(?:<\/i>)?[,;:.]?) ?\(([a-m]?)([a-m])r\)(\s*)([aeiouáéíóúæœǽh]\p{L}*)\(([^()]*)\)/giu,
    (_, vowel: string, first: string, _hollow: string, space: string, next: string, notes: string) => `${vowel}()${space}${next}(${first}${notes})`);
}

/**
 * A vowel elided in singing has no notes of its own. Some scores set it in italics («Patr<i>e</i>() et»), most
 * did not («Pa(i)tre() et(j)»), and a singer gave it a note: in italics in all, before a vowel or an h.
 */
export function italicElisions(gabc: string): string {
  return partElided(gabc).replace(/(?<=\)\s*)(\p{L}*?)(ae|oe|[aeiouáéíóúæœ]m?)([,;:.]?)\(\)(?=\s*(?:<[^>]*>)?[aeiouáéíóúæœǽh])/giu, '$1<i>$2</i>$3()');
}

/** The stanza that closes each of the three parts of the Dies iræ, as «Quid sum miser» sings it. */
const TU_DEUS = 'O(f) tu,(e) De(f)us(d) ma(e)ies(c)tá(d)tis,(d.) (;)\nal(f)me(fg) can(fe)dor(dc) Tri(e)ni(f)tá(e)tis,(d.) (;)\nnos(a) con(cd)iún(d)ge(dc) cum(e) be(f)á(e)tis.(d.) (::)\nA(cefvED)men.(c.d.) (::)';

/**
 * The Dies iræ as the Liturgia Horarum divides it over the Hours of Week XXXIV (IV, 489-491): six stanzas at the Office of
 * Readings, six at Lauds, the rest at Vespers, each part closing with «O tu, Deus maiestátis». The chant's sources have
 * the whole sequence of the Requiem Mass for the first, and Vespers without that close (the owner, 27 December 2026). The
 * whole sequence stands in the Appendix (`appendix-tones.ts`).
 */
export function breviaryDiesIrae(gabc: string): string {
  if (/^\W*Di\(f\)es\(e\) i\(f\)r/i.test(gabc.replace(/^[\s\S]*?%%/, '').replace(/^\s*\(c4\)/, ''))) {
    return gabc.replace(/(ma\(d\)né\(f\)bit\.\(ecd\.\) \(::\))[\s\S]*$/, `$1\n${TU_DEUS}`).replace(/Quid(?=\(fe\)quid)/, 'Quic');
  }
  if (/Pec\(f\)ca\(e\)trí\(f\)cem/.test(gabc)) return gabc.replace(/(ce,\(f\) De\(e\)us\.\(d\.\) \(::\))\s*A\([^()]*\)men[\s\S]*$/, `$1\n8. ${TU_DEUS}`);
  return gabc;
}

/** The whole sequence with its stanzas numbered and its words spelled as the rest of the book; its last three are couplets. */
export function wholeDiesIrae(gabc: string): string {
  let n = 2;
  return closeUpStops(gabc).replace(/j(?=[^()]*\()/g, 'i').replace(/J(?=[^()]*\()/g, 'I').replace(/ae(?=[^()]*\()/g, 'æ')
    .replace(/\(::\)\s*(?=\S)(?!A\()/g, () => `(::)\n<c>${n++}.</c> `);
}
