import { accentedLapse, restressed } from './latin-accent-lapses';

/**
 * Latin words printed with two accents, in the Liturgia Horarum's text
 * («Dóminúm», «Humíliávit») or in the chant's words («vídéret», «mýstérium»):
 * a word bears one, and each is given the one its pronunciation takes. Every
 * correction keeps the word's letters and changes only accents.
 */
export const LATIN_ACCENT_FIXES: Record<string, string> = {
  // The Liturgia Horarum (source PDF)
  Adíuvémus: 'Adiuvémus', adiúvábit: 'adiuvábit', adinventióníbus: 'adinventiónibus', állelúia: 'allelúia',
  allelúía: 'allelúia', ámóris: 'amóris', caritáté: 'caritáte', cœpérúnt: 'cœpérunt', consecrávít: 'consecrávit',
  constítuít: 'constítuit', défécimus: 'defécimus', Dóminúm: 'Dóminum', edúxí: 'edúxi', egrédiébar: 'egrediébar',
  exsístít: 'exsístit', fécísti: 'fecísti', fidélés: 'fidéles', fíéri: 'fíeri', flagrávít: 'flagrávit', frátrí: 'frátri',
  Géntibús: 'Géntibus', Glóriá: 'Glória', Hílárii: 'Hilárii', hónóres: 'honóres', Humíliávit: 'Humiliávit',
  íllíus: 'illíus', immórtalitátis: 'immortalitátis', immútátus: 'immutátus', imperturbábilís: 'imperturbábilis',
  ímperántur: 'imperántur', ingrediebátúr: 'ingrediebátur', iníquitátes: 'iniquitátes', lócútum: 'locútum',
  Loquebátúr: 'Loquebátur', medíátor: 'mediátor', miserícórdia: 'misericórdia', murmurátiónis: 'murmuratiónis',
  narrábít: 'narrábit', nitíónibus: 'nitiónibus', nóminí: 'nómini', nuncúpáti: 'nuncupáti', orántés: 'orántes',
  perpétuó: 'perpétuo', persecútóre: 'persecutóre', prædícán: 'prædicán', prófessióne: 'professióne',
  provídéntiam: 'providéntiam', regenerávít: 'regenerávit', Régnávit: 'Regnávit', reputátús: 'reputátus',
  sacrifícíum: 'sacrifícium', salutárís: 'salutáris', sapiéntíæ: 'sapiéntiæ', símulácris: 'simulácris',
  spíritáli: 'spiritáli', súbdítus: 'súbditus', superábíles: 'superábiles', superædíficáti: 'superædificáti',
  suscítávit: 'suscitávit', sústentábat: 'sustentábat', Sustínúi: 'Sustínui', tortórís: 'tortóris',
  venántíum: 'venántium', veritátém: 'veritátem', virgínitátis: 'virginitátis', voluntátís: 'voluntátis',
  // A word of one syllable bears none (Vespers of 22 December; Weeks XX and XXII).
  ín: 'in', Quís: 'Quis', Sí: 'Si',
  // The chant (GregoBase, the OCO indexes)
  adæquávít: 'adæquávit', adórémus: 'adorémus', Allélúia: 'Allelúia', annúntiáte: 'annuntiáte',
  audiérítis: 'audiéritis', candídióres: 'candidióres', celebratíónem: 'celebratiónem', cǽléstis: 'cæléstis',
  clámó: 'clámo', cómmínus: 'cómminus', delíctórum: 'delictórum', dícéntium: 'dicéntium',
  discípulórum: 'discipulórum', díxéritis: 'dixéritis', dominátiónes: 'dominatiónes', egrédiátur: 'egrediátur',
  érípe: 'éripe', érípias: 'erípias', erípuísti: 'eripuísti', exsultatíóne: 'exsultatióne', ǽtérnum: 'ætérnum',
  Fáciébat: 'Faciébat', fídéles: 'fidéles', húmílis: 'húmilis', Hýmnósque: 'Hymnósque', íánuas: 'iánuas',
  Ierosólýmam: 'Ierosólymam', immáculáti: 'immaculáti', ímpósitis: 'impósitis', ínclýta: 'ínclyta',
  ínclýtas: 'ínclytas', invéniámus: 'inveniámus', íúgiter: 'iúgiter', júcunditátem: 'jucunditátem',
  lácrimárum: 'lacrimárum', Mártýres: 'Mártyres', murmurátiónem: 'murmuratiónem', mýstérium: 'mystérium',
  nátivitátem: 'nativitátem', péctóra: 'péctora', profíciébat: 'proficiébat', rénítens: 'rénitens',
  resúrrectiónem: 'resurrectiónem', salutátiónis: 'salutatiónis', sanctificátióne: 'sanctificatióne',
  sólvéris: 'sólveris', Sýracusána: 'Syracusána', tenébrárum: 'tenebrárum', týránni: 'tyránni',
  týránnum: 'tyránnum', véniént: 'vénient', vídéret: 'vidéret', vírginitáte: 'virginitáte',
  vísitásti: 'visitásti', volátílibus: 'volatílibus',
};

const FIXES = new Map(Object.entries(LATIN_ACCENT_FIXES).map(([wrong, right]) => [wrong.normalize('NFC'), right.normalize('NFC')]));

const UNFIXES = new Map([...FIXES].map(([wrong, right]) => [right, wrong]));

/** The line with the corrected words as the source printed them, to find what was keyed by it. */
export function unfixLatinAccents(text: string): string {
  return text.replace(/\p{L}+/gu, (word) => UNFIXES.get(word.normalize('NFC')) ?? word);
}

/** A line of Latin with its doubly accented words put right. */
export function fixLatinAccents(text: string): string {
  if (!/[áéíóúýǽ].*[áéíóúýǽ]/u.test(text)) return text;
  return text.replace(/\p{L}+/gu, (word) => FIXES.get(word.normalize('NFC')) ?? word);
}

/**
 * The same in a score's words, which its notes break into syllables
 * («ví(j)dé(k)ret»): each letter keeps its place, so the notes keep theirs.
 */
export function fixGabcLatinAccents(gabc: string): string {
  if (!/[áéíóúýǽ][\s\S]*[áéíóúýǽ]/u.test(gabc.normalize('NFC'))) return gabc;
  return replaceSungWords(gabc, (word) => FIXES.get(word));
}

/** A score with its sung words put as `mend` gives them, letter for letter: a word of another length stays. */
function replaceSungWords(gabc: string, mend: (word: string) => string | undefined): string {
  const nfc = gabc.normalize('NFC');
  const fixed = nfc.replace(/[^\s]+/g, (token) => {
    // The positions of the token's sung letters, outside its notes and tags.
    const at: number[] = [];
    let notes = 0, tag = false;
    for (let i = 0; i < token.length; i++) {
      const c = token[i];
      if (c === '(') notes++;
      else if (c === ')') notes = Math.max(0, notes - 1);
      else if (!notes && c === '<') tag = true;
      else if (!notes && tag && c === '>') tag = false;
      else if (!notes && !tag) at.push(i);
    }
    const sung = at.map((i) => token[i]).join('');
    let out = token;
    for (const m of sung.matchAll(/\p{L}+/gu)) {
      const right = mend(m[0].normalize('NFC'));
      if (!right || right.length !== m[0].length) continue;
      const chars = out.split('');
      for (let k = 0; k < right.length; k++) chars[at[m.index! + k]] = right[k];
      out = chars.join('');
    }
    return out;
  });
  // Unchanged, the score is left as it was written, in whatever normal form.
  return fixed === nfc ? gabc : fixed;
}

const bare = (word: string) => word.normalize('NFC').replace(/[áéíóúýǽÁÉÍÓÚÝǼ]/g, (c) => c.normalize('NFD')[0]);

/**
 * A score's unaccented words given the accent its text has («dominum» under the notes,
 * «dóminum» in the responsory's words; «Igne divini», all without): some GregoBase and
 * OCO scores write none. A word already accented, or one the text has both ways, stays.
 */
export function accentSungWords(gabc: string, text: string): string {
  if (/^language:\s*en/im.test(gabc)) return gabc;
  const forms = new Map<string, Set<string>>();
  for (const [word] of text.normalize('NFC').replace(/<[^>]*>/g, '').matchAll(/\p{L}+/gu)) {
    const key = bare(word).toLowerCase();
    forms.set(key, (forms.get(key) ?? new Set()).add(word.toLowerCase()));
  }
  const sep = gabc.indexOf('%%') + 1 ? gabc.indexOf('%%') + 2 : 0;
  return gabc.slice(0, sep) + replaceSungWords(gabc.slice(sep), (word) => {
    const known = forms.get(word.toLowerCase());
    if (bare(word) !== word) return undefined;
    // Its text has not the word at all, or no accent either: the one the rest of the book gives it.
    if (!known || (known.size === 1 && known.has(word.toLowerCase()))) return accentedLapse(word);
    if (known.size !== 1) return accentedLapse(word);
    const [right] = known;
    if (right === word.toLowerCase()) return undefined;
    // A capital keeps its letter, and bears no accent the book's text does not give it.
    return [...right].map((c, k) => (/\p{Lu}/u.test(word[k]) ? (text.includes(c.toUpperCase() + right.slice(k + 1)) ? c.toUpperCase() : word[k]) : c)).join('');
  });
}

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

/** Latin text with I for J, as the book spells it; markup is left alone. */
export function latinWithI(text: string): string {
  return text.replace(/(<[^>]*>)|[jJ]/g, (m, tag) => tag ?? (m === 'j' ? 'i' : 'I'));
}

/**
 * Words of two syllables printed with an accent, which the Liturgia Horarum
 * leaves unmarked («hereditátem súam», «Chríste»): each was read in its place
 * on 22 December 2026. Not here: «iérunt», «iísdem», «árguo», of three
 * syllables, and «illíc», stressed on its last.
 */
const TWO_SYLLABLES = new Set(`ábsque áddens áffert álter bonám cárnem cásta Chrísti Chríste clámo cǽlis córdes córdis crúcis
  dábo Dábit dáre dátus Déus dícens dómnum dóna éssent fécit Fíli flébant flóres flúctus Fúlget Gáudens gráti grávi gréssa
  hórum Iámque iácens iácent ílle ímplens ínquit ínter ípse ípsum iústum lége Línguis línguæ lóquens lúcens Lústra máior
  máius Máius máre Mémor Mísit mísit míssis músto náta nátus návi nóbis nólo nómen novít pánem Páuli pávent píngui plácent
  plórent pœná póstquam Prǽbes Prǽsta prǽstans Prǽstat quándo quídem quóque quórum Quórum quǽrunt rédit sácro sátor sérvant
  sígnis stántem státe státim Stémus súam suís témpus túa túrbæ vagós vérbis vídent vírum vítæ vívit vúltu
  áquæ áutem cáptus cúius dédi dúlce flére ílli máre méæ ménti mórtis múnda múndum nátum nóster pánis pástor Pátri Píe pórtas prímum régnum
  sálvum séras stílla tótum túo úna válle vére vítam vívæ`.split(/\s+/).map((w) => w.normalize('NFC')));
const UNMARKED: Record<string, string> = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y', ǽ: 'æ' };

/** A line of Latin with those words unmarked. */
export function unmarkTwoSyllables(text: string): string {
  return text.replace(/(?<![\p{L}>-])\p{L}+(?![\p{L}<-])/gu, (word) => (TWO_SYLLABLES.has(word.normalize('NFC'))
    ? word.normalize('NFC').replace(/[áéíóúýǽ]/g, (c) => UNMARKED[c]) : word));
}

/** A score's words unmarked likewise («mú-sto ma-dé-re» is «mu-sto ma-dé-re»), its guillemets spaced as in the text; an English score is left alone. */
export function unmarkSungTwoSyllables(gabc: string): string {
  if (/^language:\s*en/im.test(gabc)) return gabc;
  const sep = gabc.indexOf('%%') + 1 ? gabc.indexOf('%%') + 2 : 0;
  return gabc.slice(0, sep) + replaceSungWords(gabc.slice(sep), (word) => (TWO_SYLLABLES.has(word) ? unmarkTwoSyllables(word) : restressed(word)))
    // A guillemet set over a bar («(,)No…) goes with its word after it.
    .replace(/«\(([,;:]*)\)\s*(?=\p{L})/gu, (_, bar: string) => (bar ? `(${bar}) «` : '«'))
    .replace(/«(?=\p{L})/gu, '« ').replace(/(?<=\S)»/g, ' »');
}

/**
 * Words the source misprints or runs together, each as it stands on one page (22 December 2026):
 * «fi» for «fl», «Ou» for «Qu», «œ» for «æ», an «i» left over from a mark, a space lost. They are
 * mended here, on the finished blocks, so the English found by the source's spelling is not lost.
 */
const MISREAD_WORDS: Record<string, string> = {
  Afllíxit: 'Afflíxit', Aiudíciis: 'A iudíciis', 'Asǽculo': 'A sǽculo', 'FlaminíqueSancto': 'Flaminíque Sancto',
  'Iudǽtestaméntum': 'Iudæ testaméntum', 'Iædunt': 'lædunt', Onmes: 'Omnes', 'Philisthœ́um': 'Philisthǽum',
  'Fædus': 'Fœdus', 'fæderis': 'fœderis', 'Ægýtum': 'Ægýptum', 'Æyýpto': 'Ægýpto', 'Ouómodo': 'Quómodo', Ouia: 'Quia', Ouis: 'Quis',
  'adoptiánis': 'adoptiónis', 'adseredeúntem': 'ad se redeúntem', 'canticumetantiphonæ': 'canticum et antiphonæ',
  'cogitatiónein': 'cogitatiónem', 'dumcælumetterra': 'dum cælum et terra', 'effiagitáret': 'efflagitáret',
  'etquæsequebántur': 'et quæ sequebántur', 'quæpræcedébant': 'quæ præcedébant', fiamma: 'flamma', 'fiagellántur': 'flagellántur',
  'iapériens': 'apériens', illuis: 'illíus', ills: 'illis', 'imágineni': 'imáginem', 'imágmem': 'imáginem', 'sángumem': 'sánguinem',
  inchoaviti: 'inchoavit', inexpugnabi1is: 'inexpugnabilis', 'innúmeraalitmília': 'innúmera alit mília',
  'inxstimábile': 'inæstimábile', 'inǽdibus': 'in ǽdibus', 'iquæ': 'quæ', 'iustítæ': 'iustítiæ', 'locátisper': 'locátis per',
  necmali: 'nec mali', 'nelacerári': 'ne lacerári', 'prateríbit': 'præteríbit', 'pugnœ': 'pugnæ', sancii: 'sancti', solasi: 'solas',
  starei: 'staret', 'superffluéntem': 'supereffluéntem', textummenti: 'textum menti', 'tuaǽrea': 'tua ǽrea',
  'tuædoctrínæ': 'tuæ doctrínæ', 'tœdere': 'tædére', verter: 'vester', 'ærúnmas': 'ærúmnas', 'ígnorum': 'pígnorum',
  'deVírgine': 'de Vírgine', nAb: 'Ab', 'iMóyses': 'Móyses', 'iEgréssus': 'Egréssus', 'prǽmiúm': 'prǽmium', 'sǽculórum': 'sæculórum',
  'pharisœ́i': 'pharisǽi', 'pharisœórum': 'pharisæórum', donee: 'donec', 'habitáhit': 'habitábit', tempia: 'templa', piena: 'plena',
  'prœbens': 'præbens', 'fíliœ': 'fíliæ', 'pæna': 'pœna', 'pœniténtiam': 'pæniténtiam', 'cœlis': 'cælis', notte: 'nocte', fatti: 'facti',
};
const MISREAD_PHRASES: [RegExp, string][] = [
  [/(ad gentem, quæ non invocábat nomen meum)$/, '$1.'], // Is 65, 1 at None: the stop lost
  // A stop read inside a sentence, or none where one ends (every text searched, 22 December 2026).
  [/Omnípotens ætérnæ Deus/g, 'Omnípotens ætérne Deus'],
  [/inscrutabília; investigabília;/g, 'inscrutabília, investigabília;'],
  [/panis vite(?=[;,.])/g, 'panis vitæ'], [/in verbum\. tuum/g, 'in verbum tuum'], [/ánimam\. meam/g, 'ánimam meam'], [/a mórtuis\. hábitat/g, 'a mórtuis, hábitat'],
  [/montem Dómini\. quia/g, 'montem Dómini, quia'], [/sústulit\. ceu/g, 'sústulit ceu'], [/quidquam\. exprobrásse/g, 'quidquam exprobrásse'],
  [/per ornásse/g, 'perornásse'], [/afféctu\. conformári/g, 'afféctu conformári'], [/confundámur\. ab eo/g, 'confundámur ab eo'],
  [/deférre\. ut possímus/g, 'deférre, ut possímus'], [/insúrgit\. ómnia/g, 'insúrgit. Ómnia'], [/obrýzo\. et/g, 'obrýzo, et'],
  [/fundaménta terræ\. cum eo eram/g, 'fundaménta terræ, cum eo eram'], [/invéniet vitam\. et/g, 'invéniet vitam et'],
  [/dabit dolórem\. et/g, 'dabit dolórem, et'], [/in profúndo\. et vita/g, 'in profúndo, et vita'], [/stillæ pluviárum\. et/g, 'stillæ pluviárum, et'],
  [/cubículum\. regis/g, 'cubículum regis'], [/vidébitur\. et exíbit/g, 'vidébitur, et exíbit'], [/animále\. tunc/g, 'animále, tunc'],
  [/mundum\. serváre/g, 'mundum serváre'], [/Verum\. ómnia/g, 'Verum ómnia'], [/enim\. Matrem vírginem/g, 'enim Matrem vírginem'],
  [/me\.Modo/g, 'me. Modo'], [/Væ,qui/g, 'Væ, qui'], [/fœ́deris tui Nonne/g, 'fœ́deris tui. Nonne'], [/in éremo Paráte/g, 'in éremo: Paráte'],
  [/^Et dixit Beátus quem/g, 'Et dixi: Beátus quem'], [/Christi Fili tui, Dei mei/g, 'Christi Fílii tui, Dei mei'], [/álias álias excípere/g, 'álias alias excípere'],
  // «dixi:», its colon read as a t: the prophets and the psalms speak in the first person there.
  [/\b(Et|tunc) dixit «/g, '$1 dixi: «'], [/Nec dixit «/g, 'Nec dixit: «'], [/sapièntiæ/g, 'sapiéntiæ'], [/abiciàmus/g, 'abiciámus'],
  [/adiuménto habúimus salvári,$/g, 'adiuménto habúimus salvári.'],
  [/\bIsræl/g, 'Israel'], [/\bIncípit\b/g, 'Íncipit'],
  // Quotations opened and never closed, or closed and never opened, in their own reading.
  [/véniat ad me Et vecórdi/g, 'véniat ad me ». Et vecórdi'], [/Et ait rex: Vir bonus est/g, 'Et ait rex: « Vir bonus est'],
  [/impúberem sive púberem in Israel\.$/g, 'impúberem sive púberem in Israel ».'], [/pro peccáto ánimæ meæ\? Indicátum/g, 'pro peccáto ánimæ meæ? ». Indicátum'],
  [/investígant eum » Siléte/g, 'investígant eum ». Siléte'], [/in die furóris Dómini »\.$/g, 'in die furóris Dómini.'],
  [/Ierúsalem: « Custódes/g, 'Ierúsalem: “Custódes'], [/cóntumax erat », dicit/g, 'cóntumax erat”, dicit'],
  [/búcinæ\? « Quia stultus/g, 'búcinæ? “Quia stultus'], [/fácere nésciunt »\. Aspéxi/g, 'fácere nésciunt”. Aspéxi'],
  [/Hæc enim dicit Dóminus: « Desérta erit/g, 'Hæc enim dicit Dóminus: “Desérta erit'], [/nec avértar ab eo »\.$/g, 'nec avértar ab eo” ».'],
  [/Hæc dicit Dóminus: Invénit grátiam in desérto/g, 'Hæc dicit Dóminus: « Invénit grátiam in desérto'],
  [/supra quam potes ferre\. Non hoc a me/g, 'supra quam potes ferre ». Non hoc a me'], [/cor eius « Et congregávit/g, 'cor eius. Et congregávit'],
  [/locum immúndum\. « Et cogitavérunt/g, 'locum immúndum. Et cogitavérunt'],
  [/(moléstos esse homínibus[^]*quia nobíscum Deus)\.$/g, '$1 ».'], [/(complerétur, asportábunt foras castra[^]*ingrediétur in castra)\.$/g, '$1 ».'],
  [/collaudáte cum, omnes/g, 'collaudáte eum, omnes'], [/interrogavérunt cum, et/g, 'interrogavérunt eum, et'],
  [/vos cum, tremóre/g, 'vos cum tremóre'], [/ipse cum\. Patre/g, 'ipse cum Patre'], [/mundi\s+c[oó]rdes(?=\s*»)/g, 'mundicórdes'],
  [/ália quálibet creatúra/g, 'ália quǽlibet creatúra'],
  // One copy of a psalm or canticle against all its others (each copy compared word by word, 22 December 2026).
  [/(usque ad occásum \*\s+)laudáte nomen/g, '$1laudábile nomen'], // Ps 112 (113), 3
  [/\biet secúndum multitúdinem/g, 'et secúndum multitúdinem'], [/erunt tibi fíliis;/g, 'erunt tibi fílii;'], // Ps 50; Ps 44
  [/super ómnia mánuum tuárum/g, 'super ópera mánuum tuárum'], [/a fácie Dómini, quid venit/g, 'a fácie Dómini, quia venit'], // Ps 8; Ps 95
  [/illúxit vobis\. \*/g, 'illúxit nobis. *'], [/et sancti tui benedícam tibi/g, 'et sancti tui benedícant tibi'], // Ps 117; Ps 144
  [/es tu, et Confitébor/g, 'es tu, et confitébor'], [/\bGr[aá]tia[ms] agámus Deo Patri/g, 'Grátias agámus Deo Patri'], // Ps 117; Col 1
  [/eius, qua superabundávit/g, 'eius, quam superabundávit'], [/\bAccingere gládio/g, 'Accíngere gládio'], // Eph 1; Ps 44
  [/Dixit Dóminus Dómino, meo/g, 'Dixit Dóminus Dómino meo'], // Ps 110, at the Ascension
  [/\bInclina, Dómine, aurem/g, 'Inclína, Dómine, aurem'], [/iudícia sua Ísrael/g, 'iudícia sua Israel'], // Ps 85; Ps 147
  // One volume against its sister, where the four print the same saint (each pair compared word by word, 22 December 2026).
  [/Et die ella dixit/g, 'Et die illa dixit'],
  [/Velahradii in/g, 'Velehradii in'],
  [/Dóminæ nostri usque/g, 'Dóminæ nostræ usque'],
  [/verum étiam sui et sociórum/g, 'verum étiam suæ et sociórum'],
  [/amóris summi ópera, qua in eo/g, 'amóris summi ópera, quæ in eo'],
  [/consuevére, viæ dici/g, 'consuevére, vix dici'],
  [/flagélla, qui páteris/g, 'flagélla, quæ páteris'],
  [/frater, dura verbéribus/g, 'frater, dum verbéribus'],
  [/qui invéntus es sine mácula/g, 'qui invéntus est sine mácula'],
  [/ad vaccam illo/g, 'ad vaccam illam'],
  [/ministravit; mirabilia fuit/g, 'ministravit; mirabilis fuit'],
  [/ut non recédet laus/g, 'ut non recédat laus'],
  [/Scitis qui, hæc pátimur pro nómine Dómine/g, 'Scitis quia hæc pátimur pro nómine Dómini'],
  [/adventúrus esse Spíritus/g, 'adventúrus esset Spíritus'],
  [/in omni témpore qui intrávit/g, 'in omni témpore quo intrávit'],
  [/cum invído, largus/g, 'cum ínvido, largus'],
  [/confundétur pópulus mens/g, 'confundétur pópulus meus'],
  [/probántur doctrínas/g, 'probántur doctrínæ'],
  [/vaticinátos esse prophétis/g, 'vaticinátos esse prophétas'],
  [/ipsius regis persona addicti/g, 'ipsius regis personæ addicti'],
  [/Unde lucérna hic legis/g, 'Unde lucérna hæc legis'],
  [/ab imperatore Constantino in/g, 'ab imperatore Constantio in'],
  [/mýstica Trínitas, qua nos/g, 'mýstica Trínitas, quæ nos'],
  [/paralyticos/g, 'paralýticos'],
  [/córpore exhalavit/g, 'córpore exhalávit'],
  [/nomen Iesu assidue/g, 'nomen Iesu assídue'],
  [/electiónem, ideo/g, 'electiónem, ídeo'],
  [/Scriptúræ divína testimóniis/g, 'Scriptúræ divínæ testimóniis'],
  // A word against the other volumes, which print the same text and agree (every text compared, 22 December 2026).
  [/nec est in me finis matériæ/g, 'nec est in me ignis matériæ'],
  [/ut per hic instruménta/g, 'ut per hæc instruménta'],
  [/lætíficas, da vobis, ipsórum/g, 'lætíficas, da nobis, ipsórum'],
  [/docuísti, da vobis, ut/g, 'docuísti, da nobis, ut'],
  [/qui in ómnium sanctórum tuórum/g, 'qui nos ómnium sanctórum tuórum'],
  [/ígitur sunt, qui exspectántibus/g, 'ígitur sunt, quæ exspectántibus'],
  [/per viam portæ, qui respiciébat/g, 'per viam portæ, quæ respiciébat'],
  [/nostri córporis nat[uú]ra de Matre/g, 'nostri córporis natum de Matre'],
  [/repromissiónem revéla, qua ad/g, 'repromissiónem revéla, quæ ad'],
  [/quœ(?= (sunt ad Deum|ante sunt))/g, 'quæ'],
  [/dicar cristiánus/g, 'dicar christiánus'],
  [/párvulus minábit cos/g, 'párvulus minábit eos'],
  [/ut donum spiritálem, tamquam/g, 'ut domum spiritálem, tamquam'],
  [/legúntur, indicántes implevérunt/g, 'legúntur, iudicántes implevérunt'],
  [/filiórum recipirémus/g, 'filiórum reciperémus'],
  [/váriam apud creatúris/g, 'váriam apud creatúras'],
  [/ipsíus nostri condiciónis/g, 'ipsíus nostræ condiciónis'],
  [/ætérni sacerdótes viva/g, 'ætérni sacerdótis viva'],
  [/exércent, ipse ad vitæ/g, 'exércent, ipsi ad vitæ'],
  [/recoléntibus, ut, qui abs te/g, 'recoléntibus, ut, quæ abs te'],
  [/Paulus itero ádeo/g, 'Paulus item ádeo'],
  [/córpori glóriæ sum secúndum/g, 'córpori glóriæ suæ secúndum'],
  [/tribulatiónis nostri supra/g, 'tribulatiónis nostræ supra'],
  [/ut essent sancta córpore/g, 'ut essent sanctæ córpore'],
  [/humilitátis nostri, ut/g, 'humilitátis nostræ, ut'],
  [/derisióne abundántiam et/g, 'derisióne abundántium et'],
  [/contríta es virgo/g, 'contríta est virgo'],
  [/laudavérunt unamíniter/g, 'laudavérunt unanímiter'],
  [/ánnua beáti N\. festivitáte lætíficas, da, quǽsumus, ut(,?) quam/g, 'ánnua beátæ N. festivitáte lætíficas, da, quǽsumus, ut, quam'],
  // Every short text read against its translation (24 December 2026): what its grammar, its Scripture or its own repeat shows.
  [/baptízabit vos Spíritu/g, 'baptizábit vos Spíritu'],
  [/fecit nobíscum, misericórdiam/g, 'fecit nobíscum misericórdiam'],
  [/éruit servos, suos qui/g, 'éruit servos suos, qui'],
  [/crede quid nondum vides/g, 'crede quod nondum vides'],
  [/scríbimus nos, \* Et gáudium/g, 'scríbimus nos, * Ut gáudium'], [/(\bin nómine eius\. \* )Et gáudium\./g, '$1Ut gáudium.'],
  [/\* Glóriam, Dómini/g, '* Glóriam Dómini'],
  [/exiérunt óbviam, ei/g, 'exiérunt óbviam ei'],
  [/quos dedísti mini/g, 'quos dedísti mihi'],
  [/(Glória Patri\. Ego),$/g, '$1.'],
  [/(qui miserétur páuperi\.) Amen\./g, '$1 * Amen dico.'],
  [/(portántes manípulos suos\. \*) Et vénient\./g, '$1 Et fluent.'],
  [/qui cepit in vobis opus bonum/g, 'qui cœpit in vobis opus bonum'],
  [/℣\. Expéctat Dóminus/g, '℣. Exspéctat Dóminus'],
  [/℣\. Ergo Dóminus Deus tuus/g, '℣. Ego Dóminus Deus tuus'],
  [/eleemósinam/g, 'eleemósynam'], [/néminem dammans/g, 'néminem damnans'],
  [/ténebræ meæ loquúntur mihi/g, 'ténebræ meæ loquántur mihi'],
  [/℣\. r A fínibus/g, '℣. A fínibus'],
  [/non rápiet eas quisque de/g, 'non rápiet eas quisquam de'], [/indóctos quoque erúdiet/g, 'indóctos quosque erúdiet'],
  [/fidélius crédimus, et sperémus fírmius/g, 'fidélius crédimus, et sperámus fírmius'],
  [/ambulémus in decréto eius/g, 'ambulémus in decrétis eius'], [/vocem commotiónis magni/g, 'vocem commotiónis magnæ'],
  [/mártyris and Romános/g, 'mártyris ad Romános'], [/Ecclesiastico 44 1b/g, 'Ecclesiastico 44, 1b'], [/Oratiónibus santi/g, 'Oratiónibus sancti'],
  [/retribúere vobis; qui tribulámini/g, 'retribúere vobis, qui tribulámini'], [/Dóminus autem, intuétur cor/g, 'Dóminus autem intuétur cor'],
  [/profert germen, suum et sicut/g, 'profert germen suum, et sicut'],
  [/ite rogámus, ut per totum/g, 'te rogámus, ut per totum'], [/pura fídei incólimus consciéntia/g, 'pura fídei cólimus consciéntia'],
  [/\bregni cui (?=gáudia concéde|primítias ad cælum)/g, 'regni tui '], [/ut Evangélio, tuo hunc/g, 'ut Evangélio tuo hunc'],
  [/qui Apóstolis, in Spíritu tuo/g, 'qui Apóstolis in Spíritu tuo'], [/discutiéndam óriens\.(?=\s*—)/g, 'discutiéndam óriens,'],
  [/clementíssime; quem plena/g, 'clementíssime, quem plena'], [/spem vitæ ætérnæ, concéde/g, 'spem vitæ ætérnæ concéde'],
  // Joseph, set «lord of his house»: not the Lord (Ps 104, 21; the Easter form prints it so).
  [/(Constítuit eum \* )Dóminum(?= domus suæ)/g, '$1dóminum'], [/(possessiónis suæ\. \* )Dóminum(?= domus suæ)/g, '$1dóminum'],
];
/** «ae» and «oe» left unjoined where the source sets a chant book's words; not in «Israel», «aer», «Noe», nor
 *  in a word split by its pointing or a page reference's key (⟦lh:…⟧). */
const UNJOINED = /(?<![\p{L}>]|⟦[^⟧]*)(?:(?:[Qq]u|[Hh]|[Vv]|[LlCcPpSs]|[Uu]naqu|[Cc]oll|[Aa]dh)?[Aa][eé](?=[tcdglmnrsv])\p{L}+|[Pp]ra[eé]\p{L}+|\p{L}{2,}ae|[Vv]ae|[Pp]oen\p{L}+|[Aa]moen\p{L}+|[Pp]roel\p{L}+|[Ff]oed\p{L}+|[Cc]oep\p{L}+|[Cc]oetus)(?![\p{L}<])/gu;
const NOT_JOINED = /^[Aa][eé]r|^[Cc]aesar$/;

/** A finished line of Latin with the misread words mended. */
export function mendMisreadWords(text: string): string {
  let out = text.normalize('NFC');
  for (const [wrong, right] of MISREAD_PHRASES) out = out.replace(wrong, right);
  out = out.replace(/(?<![\p{L}\p{M}>]|⟦[^⟧]*)[\p{L}\p{M}\d]+(?![\p{L}\p{M}<])/gu, (word) => (Object.hasOwn(MISREAD_WORDS, word) ? MISREAD_WORDS[word] : word));
  return out.replace(UNJOINED, (word) => (NOT_JOINED.test(word) ? word : word.replace(/ae/g, 'æ').replace(/Ae/g, 'Æ')
    .replace(/aé/g, 'ǽ').replace(/Aé/g, 'Ǽ').replace(/oe/g, 'œ')));
}

/** « Quotations » spaced within, as the Liturgia Horarum sets nearly all of them. */
export function spacedGuillemets(text: string): string {
  return text.replace(/«(?=[^\s<&])/g, '« ').replace(/(?<=[^\s>;])»/g, ' »')
    .replace(/(?<!\.)\.\.(?=\[\[fn:)/g, '.'); // a stop doubled before its note
}
