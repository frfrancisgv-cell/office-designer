/**
 * Misprints of the antiphons' scores, whose words the antiphon's text is taken
 * from. The word is right in the Ordo Cantus Officii's index and in the Liturgia
 * Horarum («Sitívit in te ánima mea», where the score has «in me»).
 * Applied to the finished book: the English is keyed by the text as printed.
 */
const FIXES: [text: string, right: string, score: RegExp, scoreRight: string][] = [
  ['Ecclésiæ, fruménto ádipe', 'Ecclésiæ, fruménti ádipe', /mén\(h>\)to\(gxge\) á/, 'mén(h>)ti(gxge) á'],
  ['Sitívit in me ánima', 'Sitívit in te ánima', /in\(i\) me\(j\) á/, 'in(i) te(j) á'],
  ['laudis honorificávit me', 'laudis honorificábit me', /cá\(e\)vit\(f\) me/, 'cá(e)bit(f) me'],
  ['ut quis te intérrogat', 'ut quis te intérroget', /ro\(fg\)gat,/, 'ro(fg)get,'],
  ['unde véniet et quo vadat', 'unde véniat et quo vadat', /vé\(h\)ni\(g\)et\(h\) et\(h\) quo/, 'vé(h)ni(g)at(h) et(h) quo'],
  ['Si ergo vos, cum estis mali', 'Si ergo vos, cum sitis mali', /cum\(gf~\) e\(g\)stis\(hi>\)/, 'cum(gf~) si(g)tis(hi>)'],
  ['mittam vobis a Patre, Spíritus veritátis', 'mittam vobis a Patre, Spíritum veritátis', /ri\(dc\)tus\(dewf\) ve\(f\)ri/, 'ri(dc)tum(dewf) ve(f)ri'],
  ['numquid iráscitur per síngulos dies.', 'numquid iráscitur per síngulos dies?', /los\(h\) di\(g\)es\./, 'los(h) di(g)es?'],
  ['Salvos nos fac Dómine cóngrega', 'Salvos nos fac, Dómine, cóngrega', /fac\(ef\) Dó\(g\)mi\(fe\)ne\(d\)/, 'fac,(ef) Dó(g)mi(fe)ne,(d)'],
  // The chant order's dash between its two sentences; the breviary prints none.
  ['domum suam. — Hódie huic', 'domum suam. Hódie huic', /-(?=\(:\) Hó\()/, ''],
  ['domum suam. - Hódie huic', 'domum suam. Hódie huic', /-(?=\(:\) Hó\()/, ''],
  // The third Person's name, as every other doxology has it; its score already does.
  ['cum Fílio, sancto simul Paráclito', 'cum Fílio, Sancto simul Paráclito', /(?!)/, ''],
  // The comma of the vocative, which the source has wherever else it prints the words («Cor mundum crea in me, Deus»).
  ['Cor mundum crea in me Deus', 'Cor mundum crea in me, Deus', /in\(gh>\) me\(f\) De/, 'in(gh>) me,(f) De'],
  ['Meménto Dómine, et osténde', 'Meménto, Dómine, et osténde', /mén\(f\)to\(hg\) Dó/, 'mén(f)to,(hg) Dó'],
  ['invocábimus nomen tuum Dómine', 'invocábimus nomen tuum, Dómine', /tu\(i\)um\(g\) Dó/, 'tu(i)um,(g) Dó'],
  // As their other days print them (the scores are their own books').
  ['salutatiónem Maríæ Elísabeth, exclamávit', 'salutatiónem Maríæ, Elísabeth exclamávit', /(?!)/, ''],
  ['Surréxit Dóminus vere allelúia', 'Surréxit Dóminus vere, allelúia', /(?!)/, ''],
  ['Regem apostolórum Dóminum', 'Regem Apostolórum Dóminum', /(?!)/, ''],
  ['Tu Dómine universórum', 'Tu, Dómine universórum', /Tu\(e\) Dó/, 'Tu,(e) Dó'],
  // Here the text has its commas and the score alone lacks them.
  ['Beáti, qui hábitant in domo tua, Dómine', 'Beáti, qui hábitant in domo tua, Dómine', /ti\(f\) qui\(ed\)([^]*?) tu\(g\)a\(fe\) Dó/, 'ti,(f) qui(ed)$1 tu(g)a,(fe) Dó'],
  ['Amen amen dico', 'Amen, amen dico', /A(\([^()]*\))men(\([^()]*\)) a(?=\([^()]*\)men)/, 'A$1men,$2 a'],
  ['Amen, amen dico', 'Amen, amen dico', /A(\([^()]*\))men(\([^()]*\)) a(?=\([^()]*\)men)/, 'A$1men,$2 a'],
  ['et erit iste pax. T.P. pax. allelúia', 'et erit iste pax. T.P. pax, allelúia', /pax\.(\([^()]*\)) al(?=\()/, 'pax,$1 al'],
  // Again the score alone: a full stop where the sentence goes on.
  ['ad montem Dómini, quia de Sion', 'ad montem Dómini, quia de Sion', /ni\.(\([^()]*\) \(;\) qui\()/, 'ni,$1'],
  // The common of several martyrs, its score made from that of one.
  ['Coronávit eos /eas Dóminus coróna iustítiæ et dedit illi nomen', 'Coronávit eos /eas Dóminus coróna iustítiæ et dedit illis nomen', /li\(gf\) no/, 'lis(gf) no'],
  // Scores under another clef than the one their notes are for (none at all, for Saint Mark's): the melody
  // ends, and its psalm ending stands, where no antiphon of the tone does.
  ['Ierúsalem, réspice ad Oriéntem', 'Ierúsalem, réspice ad Oriéntem', /\(c4\)(?=Ie\(ef\)rú\(h\))/, '(c3)'],
  ['Assúmpta est María in cælum, gaudent', 'Assúmpta est María in cælum, gaudent', /\(c4\)(?=As\(e\)súm\(e\))/, '(c3)'],
  ['Tu es Petrus, et super hanc petram', 'Tu es Petrus, et super hanc petram', /\(c4\)(?=Tu\(ig\) es\(ij\))/, '(c3)'],
  ['Próprio Fílio suo non pepércit', 'Próprio Fílio suo non pepércit', /\(c4\)(?=Pró\(g\)pri\(e\))/, '(c2)'],
  ['Isti sunt viri sancti et amíci', 'Isti sunt viri sancti et amíci', /^((?:[^]*%%\s*)?)(?=Is\(f\)ti\(fg\))/, '$1(c4)'],
  // Psalm endings written a step, a clef or a syllable off from the tone's own.
  ['Suscitábo mihi sacerdótem', 'Suscitábo mihi sacerdótem', /a\(i\) e\.\(jh\)/, 'a(j) e.(ih)'],
  ['Tu es, Dómine, qui restítues', 'Tu es, Dómine, qui restítues', /E\(g\) u\(g\) o\(e\) u\(g\) a\(h\) e\.\(g\)/, 'E(h) u(h) o(f) u(h) a(i) e.(h)'],
  ['Malos male perdet', 'Malos male perdet', /E\(j\) u\(j\) o\(h\) u/, 'E(j) u(j) o(i) u'],
  ['Dixit autem Iesus ad mulíerem: Fides', 'Dixit autem Iesus ad mulíerem: Fides', /E\(j\) u\(j\) o\(i\) u\(j\) a\(h\) e\.\(g\)/, 'E(h) u(h) o(g) u(h) a(f) e.(e)'],
  ['Zachǽe, festínans descénde', 'Zachǽe, festínans descénde', /E\(i\) u\(i\) o\(j\) u\(i\) a\(h\)/, 'E(j) u(j) o(i) u(j) a(h)'],
  ['Deus adiútor et redémptor', 'Deus adiútor et redémptor', /E\(j\) u\(j\) o\(i\) u\(j\) a\(h\) e\.\(ghg\)/, 'E(h) u(h) o(g) u(h) a(f) e.(efe)'],
  ['Non turbétur cor vestrum neque formídet', 'Non turbétur cor vestrum neque formídet', /ia,?\(g\) al\(gh\)le\(f\)lú\(f\)ia\.\(h\) E\(h\) u\(f\) o\(gh\) u\(g\) a\(f\) \(::\) e\.\(\)/, 'ia,(fe) al(g)le(gh)lú(f)ia.(f) (::) E(h) u(h) o(f) u(gh) a(g) e.(f)'],
  ['nomen eus vinum', 'nomen eius: vinum', /e\(ji~\)us\(h\) \(;\) vi/, 'e(ji~)ius:(h) (;) vi'],
  // Every antiphon read against its translation (24 December 2026): the Liturgia Horarum prints these words so.
  ['hódie exsúltent iusti', 'hódie exsúltant iusti', /\)tent\(h>\) iu/, ')tant(h>) iu'],
  ['cæléstis, exércitus', 'cæléstis exércitus', /stis,\(g\) \(;\) ex/, 'stis(g) (;) ex'],
  ['sicut grano sinápis', 'sicut granum sinápis', /no\(hvGF\) si/, 'num(hvGF) si'],
  ['pro ávibus suis', 'pro óvibus suis', /á\(([^()]*)\)vi\(([^()]*)\)bus/, 'ó($1)vi($2)bus'],
  // The comma before the relative, as the responsories and the psalm print the same words.
  ['perficiéntur in te quæ dicta sunt', 'perficiéntur in te, quæ dicta sunt', /te(\([^()]*\) \(,\)) quæ/, 'te,$1 quæ'],
  ['Spíritus Patris vestri qui lóquitur', 'Spíritus Patris vestri, qui lóquitur', /stri(\([^()]*\) \(,\)) qui/, 'stri,$1 qui'],
  ['Virgo María quæ ómnium', 'Virgo María, quæ ómnium', /rí\(gh\)a\(f\) \(,\) quæ/, 'rí(gh)a,(f) (,) quæ'],
  ['Tu es Deus qui facis', 'Tu es Deus, qui facis', /De\(h\)us\(h\)/, 'De(h)us,(h)'],
  ['nisi Pater qui misit me tráxerit', 'nisi Pater, qui misit me, tráxerit', /ter\(j\) qui\(k\) mi\(l\)sit\(jk~\) me\(k\)/, 'ter,(j) qui(k) mi(l)sit(jk~) me,(k)'],
  // And these their grammar or their Gospel: Jn 1, 33 and 3, 32; Gal 1, 12; Lk 16, 20; «Quo audíto», as the readings have it.
  ['baptizábit vos Spíritu', 'baptizábit vos Spíritu', /ti\(f\)zá\(g\)vi([^]*?)tí\(fh\)za\(hhi\)/, 'ti(f)zá(g)vi$1ti(fh)zá(hhi)'],
  ['nemo accépit;', 'nemo áccipit;', /ac\(hi\)cé\(i\)pit;/, 'ác(hi)ci(i)pit;'],
  ['non est a me neque ab hómine; accépi illud', 'non est a me, neque ab hómine accépi illud', /me\(ggo\)([^]*?)ne;\(fe\)/, 'me,(ggo)$1ne(fe)'],
  ['et erat quidem méndicus', 'et erat quidam mendícus', /dem\(h\) mén\(ixih~\)di\(/, 'dam(h) men(ixih~)dí('],
  ['cárcere; quæ audíto', 'cárcere; quo audíto', /quæ\(d\) au/, 'quo(d) au'],
  ['obtínuit et, virginálem', 'obtínuit et virginálem', /et,\(dgFE\)/, 'et(dgFE)'],
  // The index's row has the alleluia under one note, its notes given to «E u o», and nothing for «u a e»: the ending of tone 7a.
  ['portántes múnera sua, allelúia', 'portántes múnera sua, allelúia', /allelúia\(d\)\s*E\(fhfg\) u\(e\) o\(e\) \(::\) u\(\) a\(\) e\.\(\)/, 'al(d)le(fhfg)lú(e)ia.(e) (::) E(i) u(i) o(j) u(i) a(h) e.(gf) (::)'],
  // A stray «r» made two notes hollow; the Dominican books' copy of the melody has «su(deDC)um».
  ['exspectántibus dóminum suum', 'exspectántibus dóminum suum', /su\(derDC\)um/, 'su(deDC)um'],
  // A bracket left out ran the star into the notes.
  ['Lætétur cor quæréntium', 'Lætétur cor quæréntium', /tur\(f\\greheightstar\(\)/, 'tur(f) \\greheightstar()'],
  ['super eum, allelúia allelúia', 'super eum, allelúia, allelúia', /(?!)/, ''],
];

export function fixAntiphonText(text: string): string {
  // A score's other word («eum /eos») is the Liturgia Horarum's «eum (eos)».
  return FIXES.reduce((t, [wrong, right]) => t.replace(wrong, right), text).replace(/(?<=\p{L}) \/(\p{L}+)/gu, ' ($1)');
}

/** «Spirítui sancto» under the doxology's notes, in the Dedication's responsories. */
export function fixResponsoryScore(gabc: string): string {
  return gabc.replace(/(Sp[ií]\([^)]*\)r[ií]\([^)]*\)tu\([^)]*\)i\([^)]*\)\s+)s(?=an)/g, '$1S');
}

/** A score is mended only where its text has the fault. */
export function fixAntiphonScore(gabc: string, textLa: string): string {
  // A score with the endings of two tones («In cýmbalis», IV Sunday of Lent) keeps the first, whose tone it is given.
  const oneEnding = gabc.replace(/(\(::\)\s*E\([^)]*\)\s*u\([^:]*\(::\))\s*E\([^)]*\)\s*u\([^:]*\(::\)\s*$/, '$1');
  return FIXES.reduce((g, [wrong, , score, right]) => (textLa.includes(wrong) ? g.replace(score, right) : g), oneEnding);
}

/**
 * Verses of the psalms and canticles that one copy in the source prints without
 * their last stop, where its other copies have it (Ps 86, 5; 116, 16; 118, 5;
 * 122, 5; Eph 1, 8). A line may carry the pointing's tags.
 */
const VERSE_STOPS: [end: RegExp, stop: string][] = [
  [/ómnibus invocántibus te$/, '.'],
  [/ego servus tuus et fílius ancíllæ tuæ$/, '.'],
  [/edúcens in latitúdinem Dóminus$/, '.'],
  [/^sedes domus David$/, '.'],
  [/^in omni sapiéntia et prudéntia$/, ','],
];

export function fixVerseStops(text: string): string {
  return text.split('\n').map((line) => {
    const plain = line.replace(/<[^>]*>/g, '').trim();
    const stop = VERSE_STOPS.find(([end]) => end.test(plain))?.[1];
    return stop ? line.trimEnd() + stop : line;
  }).join('\n');
}

/**
 * Lines of the psalms and canticles that one or two copies in the source point otherwise than all the rest
 * («Hæc, est generátio», «seras portárum, tuárum»). Left alone: Psalm 98's «orbis terrárum et qui hábitant»,
 * which is not Psalm 24's, and the lines that agree within one book («et colles, sicut agni óvium»).
 */
const PSALM_LINES = [
  'Sicut erat in princípio, et nunc, et semper', 'Christus Iesus, cum in forma Dei esset',
  'advérsus Dóminum et advérsus christum eius', 'Exsúrge, Dómine; salvum me fac, Deus meus',
  'Benedíctus, qui venit in nómine Dómini', 'Instrúite sollemnitátem in ramis condénsis usque ad córnua altáris',
  'adoráte Dóminum in splendóre sancto', 'Dómine, quis habitábit in tabernáculo tuo', 'Hæc est generátio quæréntium eum',
  'Redémit enim Dóminus Iacob', 'Respícite ad eum et illuminámini', 'in ætérnum, in finem', 'nec est quod se abscóndat a calóre eius',
  'Quóniam confortávit seras portárum tuárum', 'Emíttet verbum suum, et liquefáciet ea', 'quóniam in ætérnum misericórdia eius',
  'ut annúntient quóniam rectus Dóminus, refúgium meum', 'Vota mea Dómino reddam', 'in médio tui, Ierúsalem',
  'Exaltábo te, Deus meus, rex', 'Állevat Dóminus omnes, qui córruunt', 'Veníte, et ascendámus ad montem Dómini',
  'Verúmtamen Deus confrínget cápita inimicórum suórum', 'Dómine, exáudi vocem meam', 'Homo: sicut fenum dies eius',
  'Exíbit spíritus eius, et revertétur in terram suam', 'Præcínite Dómino in confessióne',
  'flagellábit te in opéribus mánuum tuárum', 'et qui timétis eum, pusílli et magni',
];
const TAGS = '(?:<[^>]*>)*';
const PSALM_LINE_RULES = PSALM_LINES.map((right): [RegExp, string[]] => {
  const words = right.split(' ');
  const letters = (w: string) => [...w.replace(/[,;:]$/, '')].join(TAGS);
  return [new RegExp(`(?<!\\p{L})${words.map((w) => `(${TAGS}${letters(w)}${TAGS})`).join(`[,;:]?(${TAGS}\\s+)`)}(?!\\p{L})`, 'gu'),
    words.map((w) => /[,;:]$/.exec(w)?.[0] ?? '')];
});

export function fixPsalmLines(text: string): string {
  return PSALM_LINE_RULES.reduce((t, [line, stops]) => t.replace(line, (...m) =>
    stops.map((stop, i) => m[2 * i + 1] + (i < stops.length - 1 ? stop + m[2 * i + 2] : '')).join('')), text);
}

/**
 * The Te Deum's score: the commas of «Dómine» its text has, and without a direction to the congregation in English
 * («All kneel while this verse is sung»), which stands among the sung words and is not in the Liturgia Horarum.
 */
export function fixTeDeumScore(gabc: string): string {
  return gabc.replace(/^All kneel while this verse is sung\.\s*\n/m, '')
    .replace(/(tu\(f\)um)(\(f\) Dó)/, '$1,$2')
    .replace(/(Tu)(\(gj\) ad\(j\) li)/, '$1,$2')
    .replace(/(Di\(h\)gná\(h\)re)(\(h\) Dó\(h\)mi\(h\)ne)(\(h\))/, '$1,$2,$3')
    .replace(/(no\(h'\)stri)(\(g\) Dó)/, '$1,$2')
    .replace(/(tu\(h\)a)(\(h\.\) Dó\(h\)mi\(h'\)ne)(\(g\))/, '$1,$2,$3')
    .replace(/(In\(c\) te)(\(df\) Dó\(fe\)mi\(d\)ne)(\(f\))/, '$1,$2,$3');
}

/** The French space before a colon («laudámus :»), in the scores of French editions; the book's own text has none. */
export function closeUpStops(gabc: string): string {
  return gabc.replace(/(?<=\p{L})[ \u00a0\u202f]+(?=[:;!?]\()/gu, '');
}

/**
 * Short responsories that one day prints with other points than all its other days («Dómine Deus, virtútum»,
 * «* Glóriam. Dómini», «Redemísti ℣.»), a star lost, and a versicle with a comma too many. Differences the
 * source keeps between two books, or that change the sense, are left.
 */
const RESPONSORY_POINTS: [RegExp, string][] = [
  // The response's first words alone after the Gloria, as every other responsory has them.
  [/(Glória Patri\. Redemísti) nos, Dómine, in sánguine tuo\./g, '$1.'],
  [/(Glória Patri\. Tibi) laus\./g, '$1.'],
  [/\s(Glória Patri\. Adorábunt) eum omnes reges terræ\./g, ' $1.'],
  [/(Glória Patri\. Elégit) eam Dóminus et præelégit eam, allelúia, allelúia\./g, '$1.'],
  [/(Benedícam Dóminum)\. \* (?=In omni)/g, '$1 * '],
  // «Ave», as after the Gloria and in the other volumes.
  [/(\* Dóminus tecum\. Ave),? María\./g, '$1.'],
  [/\bDómine Deus,? virtútum/g, 'Dómine, Deus virtútum'],
  [/(Osténde fáciem tuam),? et salvi érimus[.,] \*/g, '$1, et salvi érimus. *'],
  [/(Qui ventúrus es in mundum), \*/g, '$1. *'],
  [/(℣\. Salutáre suum), \*/g, '$1. *'],
  [/(Mittet de cælo et liberábit me), \*/g, '$1. *'],
  [/(℟\. Adorábunt eum)\. \*/g, '$1 *'],
  [/(℟\. Christe, Fili Dei vivi,) Miserére nobis\. Christe/g, '$1 * Miserére nobis. Christe'],
  [/(Christe, Fili Dei vivi, miserére nobis)\. \* Allelúia/g, '$1, * Allelúia'],
  [/\* Allelúia allelúia\./g, '* Allelúia, allelúia.'],
  [/(\* In sánguine tuo\. Redemísti)(?=\s*℣)/g, '$1.'],
  [/\* Glóriam[.,] Dómini\./g, '* Glóriam Dómini.'],
  [/(℟\. Elégit eam Deus) \*/g, '$1, *'],
  // Its chant for Easter Time, as at every other season, has «Deus» and «facit».
  [/(℟\. Elégit eam) Dóminus,? (?=et præelégit eam, \* Allelúia)/g, '$1 Deus, '],
  [/(eam, \* Allelúia, allelúia\. Elégit\.\s*℣\. In tabernáculo suo habitáre) fecit/g, '$1 facit'],
  // The cue in one form on every day: the source has «Ego», «Iusti» and «Elégit» each time, «Benedíctus es» twice in four.
  [/((?:\* Miserére mei|Glória Patri)\. Ego) dixi\./g, '$1.'],
  [/((?:\* In perpétuum vivent|Glória Patri)\. Iusti) autem\./g, '$1.'],
  [/((?:\* Et præelégit eam|Glória Patri)\. Elégit) eam\./g, '$1.'],
  [/(\* In firmaménto cæli\.\s+(?:Glória Patri\. )?Benedíctus)\./g, '$1 es.'],
  [/(℟\. Sancti et iusti) (?=in Dómino)/g, '$1, '],
  [/(℟\. Fulgébunt iusti), (?=sicut sol)/g, '$1 '],
  [/(℣\. Et lætabúntur omnes recti corde), \*/g, '$1. *'],
  [/\bAve María(?=[,.])/g, 'Ave, María'],
  [/\bTénui eum, nec, dimíttam/g, 'Ténui eum nec dimíttam'],
];

export function fixResponsoryPoints(text: string): string {
  return RESPONSORY_POINTS.reduce((t, [wrong, right]) => t.replace(wrong, right), text);
}

/** Collects one Hour prints with other points than another of the same day, Common or week: as the Missal has them. */
const COLLECT_POINTS: [string, string][] = [
  ['da, quǽsumus, ut; eius exémplo', 'da, quǽsumus, ut, eius exémplo'],
  ['Unigéniti tui mystérium, nostræ vota', 'Unigéniti tui mystérium nostræ vota'],
  ['consolántem præséntiam, sustinémus', 'consolántem præséntiam sustinémus'],
  ['nostri conféssio, indulgéntiam', 'nostri conféssio indulgéntiam'],
  ['in illa caritáte qua Fílius', 'in illa caritáte, qua Fílius'],
  ['da cunctis, qui christiána', 'da cunctis qui christiána'],
  ['qui nos in pace custódiant, et benedíctio', 'qui nos in pace custódiant; et benedíctio'],
  ['cuius urgénte caritáte, beátæ', 'cuius urgénte caritáte beátæ'],
  ['súpplices exorámus, ut sicut Unigénitus', 'súpplices exorámus, ut, sicut Unigénitus'],
  ['te díligat, te sequátur et ad', 'te díligat, te sequátur, et ad'],
  ['glóriam recoléntibus, ut quæ abs te', 'glóriam recoléntibus, ut, quæ abs te'],
  ['sibi commíssis custódi, et dírige', 'sibi commíssis custódi et dírige'],
  ['vincit mundum, insígnem sanctis', 'vincit mundum, insígnem, sanctis'],
  ['ad meliórem vitam Sanctórum tuórum', 'ad meliórem vitam sanctórum tuórum'],
  ['quátenus beáti N. cuius', 'quátenus beáti N., cuius'],
  ['beátæ N. exémplo caritátis', 'beátæ N. exémplo, caritátis'],
  ['sǽculo transiérunt beáta María', 'sǽculo transiérunt, beáta María'],
];

export function fixCollectPoints(text: string): string {
  return COLLECT_POINTS.reduce((t, [wrong, right]) => t.replace(wrong, right), text);
}
