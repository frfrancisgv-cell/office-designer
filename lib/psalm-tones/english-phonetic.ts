/**
 * English syllable division and word stress — the one source both the
 * Gregorian tone engine (server) and the 1/2/3 pointer (client) read from.
 *
 * No Node dependencies, so it runs in the browser, and it is also what
 * psalmtone.js is given to divide English with (see psalmtone-wrapper.ts).
 */
import {
  ENGLISH_STRESS,
  ENGLISH_RARELY_ACCENTED,
  ENGLISH_UNSTRESSED_PREFIXES,
} from './english-stress';

export const ENGLISH_PSALM_DICT: Record<string, string[]> = {
  'glorious': ['glo', 'ri', 'ous'], 'sanctuary': ['sanc', 'tu', 'a', 'ry'],
  'upholds': ['up', 'holds'], 'uphold': ['up', 'hold'],
  'redemption': ['re', 'demp', 'tion'],
  'remembering': ['re', 'mem', 'bering'], 'remémbering': ['re', 'mém', 'bering'],
  'remember': ['re', 'mem', 'ber'], 'remémber': ['re', 'mém', 'ber'],
  'remembered': ['re', 'mem', 'bered'], 'remémbered': ['re', 'mém', 'bered'],
  'gathering': ['gath', 'ering'], 'gáthering': ['gáth', 'ering'],
  'offering': ['of', 'fering'], 'óffering': ['óf', 'fering'],
  'offerings': ['of', 'ferings'], 'ófferings': ['óf', 'ferings'],
  'suffering': ['suf', 'fering'], 'súffering': ['súf', 'fering'],
  'sufferings': ['suf', 'ferings'], 'súfferings': ['súf', 'ferings'],
  'natural': ['nat', 'ural'], 'nátural': ['nát', 'ural'],
  'several': ['sev', 'eral'], 'séveral': ['sév', 'eral'],
  'general': ['gen', 'eral'], 'géneral': ['gén', 'eral'],
  'cultural': ['cul', 'tural'], 'cúltural': ['cúl', 'tural'],
  'pastoral': ['pas', 'toral'], 'pástoral': ['pás', 'toral'],
  'every': ['ev', 'ery'], 'évery': ['év', 'ery'],
  'tongue': ['tongue'], 'tongues': ['tongues'], 'tóngue': ['tóngue'], 'tóngues': ['tóngues'],
  'zion': ['zi', 'on'], 'zíon': ['zí', 'on'], 'sion': ['si', 'on'], 'síon': ['sí', 'on'],

  'israel': ['is', 'ra', 'el'], 'ísrael': ['ís', 'ra', 'el'],
  'jerusalem': ['je', 'ru', 'sa', 'lem'], 'jerúsalem': ['je', 'rú', 'sa', 'lem'],
  'babylon': ['bab', 'y', 'lon'], 'bábylon': ['báb', 'y', 'lon'],
  'blessed': ['bles', 'sed'], 'blessèd': ['bles', 'sèd'], 'blesséd': ['blés', 'sed'],
  'scorners': ['scor', 'ners'], 'scorner': ['scor', 'ner'],
  'abides': ['a', 'bides'], 'abide': ['a', 'bide'],
  'ever': ['ev', 'er'], 'forever': ['for', 'ev', 'er'],
  'rebel': ['reb', 'el'], 'rebels': ['reb', 'els'],
  'righteous': ['righ', 'teous'], 'righteousness': ['righ', 'teous', 'ness'],
  'enemy': ['en', 'e', 'my'], 'enemies': ['en', 'e', 'mies'],
  'holy': ['ho', 'ly'], 'glory': ['glo', 'ry'], 'mercy': ['mer', 'cy'],
  'father': ['fa', 'ther'], 'spirit': ['spi', 'rit'],
  'heavens': ['heav', 'ens'], 'heaven': ['heav', 'en'],
  'majestic': ['ma', 'jes', 'tic'], 'majesty': ['ma', 'jes', 'ty'],
  'children': ['chil', 'dren'], 'peoples': ['peo', 'ples'], 'nations': ['na', 'tions'],
  'fetters': ['fet', 'ters'], 'counsel': ['coun', 'sel'], 'company': ['com', 'pa', 'ny'],
  'salvation': ['sal', 'va', 'tion'], 'delight': ['de', 'light'], 'ponders': ['pon', 'ders'],
  'conspire': ['con', 'spire'], 'shatter': ['shat', 'ter'], 'shattered': ['shat', 'tered'],
  'truest': ['tru', 'est'], 'highest': ['high', 'est'], 'lowest': ['low', 'est'],
  'power': ['pow', 'er'], 'powers': ['pow', 'ers'], 'prayer': ['pray', 'er'], 'prayers': ['pray', 'ers'],
  'shelter': ['shel', 'ter'], 'refuge': ['ref', 'uge'], 'fortress': ['for', 'tress'],
  'deliver': ['de', 'liv', 'er'], 'deliverer': ['de', 'liv', 'er', 'er'], 'deliverance': ['de', 'liv', 'er', 'ance'],
  'blessing': ['bless', 'ing'], 'blessings': ['bless', 'ings'],
  'lovingkindness': ['lov', 'ing', 'kind', 'ness'], 'steadfast': ['stead', 'fast'], 'faithfulness': ['faith', 'ful', 'ness'],
  'assembly': ['as', 'sem', 'bly'], 'heritage': ['her', 'i', 'tage'], 'possession': ['pos', 'ses', 'sion'],
  'exult': ['ex', 'ult'], 'trembling': ['trem', 'bling'], 'blazing': ['bla', 'zing'],
  'dishonored': ['dis', 'hon', 'ored'], 'futile': ['fu', 'tile'], 'wonders': ['won', 'ders'],
  'faithful': ['faith', 'ful'], 'sacrifice': ['sac', 'ri', 'fice'], 'increase': ['in', 'crease'],
  'asleep': ['a', 'sleep'], 'safety': ['safe', 'ty'], 'anguish': ['an', 'guish'],
  'torment': ['tor', 'ment'], 'reproach': ['re', 'proach'], 'grief': ['grief'],
  'trouble': ['trou', 'ble'], 'lament': ['la', 'ment'], 'darkness': ['dark', 'ness'],
  'light': ['light'], 'stronghold': ['strong', 'hold'], 'chaff': ['chaff'], 'wind': ['wind'],
  'wicked': ['wick', 'ed'], 'sinners': ['sin', 'ners'], 'scorn': ['scorn'], 'law': ['law'],
  'day': ['day'], 'night': ['night'], 'tree': ['tree'], 'planted': ['plant', 'ed'],
  'streams': ['streams'], 'water': ['wa', 'ter'], 'yields': ['yields'], 'fruit': ['fruit'],
  'season': ['sea', 'son'], 'leaves': ['leaves'], 'wither': ['with', 'er'], 'prospers': ['pros', 'pers']
};

/**
 * Words no rule below divides rightly: vowels in hiatus («cre-a-tion»), silent
 * letters inside a word («bride-groom»). Checked against the CMU Pronouncing
 * Dictionary over both psalters (21 December 2026).
 */
const ENGLISH_DIVISIONS: ReadonlyMap<string, string[]> = new Map((
  'a-ve al-le-lu-ia al-le-lu-ias be-yond some-thing eve-ning eve-nings ev-ery-thing ev-ery-one ev-ery-where '
  + 'awe-some bride-groom bride-grooms fore-bears waste-land live-stock fore-told fore-front life-blood else-where '
  + 'there-fore there-by where-fore where-by whole-heart-ed-ly whole-heart-ed for-give-ness gate-ways like-wise '
  + 'cre-ate cre-ates cre-a-ted cre-a-ting cre-a-tion cre-a-tion\'s cre-a-tor cre-a-tor\'s cre-a-tive un-cre-a-ted re-cre-a-ted re-cre-ate '
  + 'i-sa-iah je-re-mi-ah mo-ab phil-is-ti-a phi-lis-ti-a as-syr-i-a e-thi-o-pi-a '
  + 'ru-in ru-ins ru-ined li-on li-ons li-ar li-ars tri-umph tri-umphs tri-umphed tri-um-phant tri-um-phant-ly '
  + 'vi-o-lence vi-o-lent vi-o-late vi-o-lat-ed char-i-ot char-i-ots cham-pi-on cham-pi-ons who-ev-er what-ev-er when-ev-er wher-ev-er '
  + 'glo-ri-ous-ly qui-et qui-et-ly qui-ets res-cu-er pur-su-er pur-su-ers de-fi-ant de-fi-ance e-vil-do-er e-vil-do-ers '
  + 'spir-i-tu-al o-be-di-ent o-be-di-ence dis-o-be-di-ence hat-red wretch-ed crook-ed na-ked sa-cred an-y-one a-ny-one '
  + 'di-a-dem ra-di-ant ra-di-ance bril-liant jo-si-ah tri-une di-et sci-ence gi-ant gi-ants po-et po-em '
  + 'flu-ent in-flu-ence me-di-a-tor pi-e-ty i-de-a o-a-sis no-el jo-el ga-bri-el cha-os '
  + 'ag-nes ag-nes\'s mat-thi-as hap-pi-est ho-li-est might-i-est low-li-est a-ged a-cre a-cres re-in-force re-in-forced fi-ery '
  + 'first-fruits cock-crow day-star day-star\'s hand-maid hand-maids crafts-man crafts-man\'s whirl-wind whirl-winds sanc-ti-fied sanc-ti-fy '
  + 'un-ceas-ing un-ceas-ing-ly ship-wreck sheep-fold re-straint ev-er-last-ing ev-er-last-ing-ly law-giv-er '
  + 'house-hold house-holds eye-sight love-li-ness kind-ness kind-ness-es lamp-stand lamp-stands temp-ter ex-ul-ta-tion be-stow-er '
  + 'in-vi-o-late si-me-on si-me-on\'s mu-tu-al mu-tu-al-ly jo-a-chim sup-pli-ant sup-pli-ants chur-ch\'s '
  + 'for-ev-er-more ev-er-more eye eyes eye-lid eye-lids false-hood blood-shed rug-ged'
).split(' ').map((w) => [w.replace(/-/g, ''), w.split('-')]));

/** A word that keeps its own silent «e» before one of these: «price-less», «com-plete-ly». */
const SILENT_E_SUFFIX = /^(.*[aeiouy].*[bcdfghklmnprstuvwz]e)(less(?:ly|ness)?|ness|ly|ful(?:ly|ness)?|some|ment|ments)$/;

const ENGLISH_SECONDARY_STRESS: ReadonlyMap<string, number> = new Map([
  ['recapitulate', 4],
]);

/**
 * The form a word is looked up under in ENGLISH_STRESS and ENGLISH_UNSTRESSED.
 * scripts/build-english-stress.mjs keys the dictionary exactly this way; the
 * two must not drift apart.
 */
export function stressKey(word: string): string {
  return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\u2019/g, "'");
}

/** Split English word into phonetic singing syllables. */
export function englishPhoneticSyllabify(word: string): string[] {
  if (!word) return [];

  // A printed hyphen is a compound boundary, not another consonant inside a
  // single phonetic word. Treating "false-hearted" as one word found four
  // vowel nuclei (fal-se-hear-ted), while psalmtone.js quite reasonably
  // printed three singing syllables (false-hear-ted). Divide each member and
  // retain the visible hyphen on the preceding singing syllable so the text
  // and the staff continue to round-trip exactly.
  if (word.includes('-')) {
    const members = word.split('-');
    const result: string[] = [];
    members.forEach((member, i) => {
      const divided = member ? englishPhoneticSyllabify(member) : [];
      if (i < members.length - 1) {
        if (divided.length) divided[divided.length - 1] += '-';
        else if (result.length) result[result.length - 1] += '-';
      }
      result.push(...divided);
    });
    return result.length ? result : [word];
  }
  const clean = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (ENGLISH_PSALM_DICT[clean]) {
    const parts = ENGLISH_PSALM_DICT[clean];
    const res: string[] = [];
    let pos = 0;
    for (const p of parts) {
      res.push(word.slice(pos, pos + p.length));
      pos += p.length;
    }
    if (pos < word.length) res[res.length - 1] += word.slice(pos);
    return res;
  }

  // The curly apostrophe is a letter of the same length: one form for both.
  const key = clean.replace(/\u2019/g, "'");
  const cutAs = (parts: string[]): string[] => {
    let at = 0;
    return parts.map((part, i) => (i === parts.length - 1 ? word.slice(at) : word.slice(at, at += part.length)));
  };
  const division = ENGLISH_DIVISIONS.get(key);
  if (division) return cutAs(division);
  // «life's» is «life» and an s; only after a hissing sound is it a syllable.
  if (/'s$/.test(key) && !/(?:[sxz]|ch|sh|[cgsz]e)'s$/.test(key)) {
    const stem = englishPhoneticSyllabify(key.slice(0, -2));
    return cutAs([...stem.slice(0, -1), `${stem.at(-1)}'s`]);
  }
  // «fore-tell», «fore-most»; not «forest» or «foreign».
  if (/^fore(?=[bcdfghklmnpqrtw]|s[aeiou])/.test(key)) return cutAs(['fore', ...englishPhoneticSyllabify(key.slice(4))]);
  const suffixed = key.match(SILENT_E_SUFFIX);
  if (suffixed) return cutAs([...englishPhoneticSyllabify(suffixed[1]), ...englishPhoneticSyllabify(suffixed[2])]);

  // Silent 'ue' / 'ues' check: words like tongue, tongues, plague, plagues, rogue, vague, league
  if (/(?:ng|g|q)ues?$/i.test(clean)) {
    return [word];
  }

  // Compound prefix rules e.g. with-in, with-out, with-hold, with-held, with-drawn
  if (/^with(in|out|hold|held|drawn|stand)/i.test(clean)) {
    const p1 = word.slice(0, 4);
    const p2 = englishPhoneticSyllabify(word.slice(4));
    return [p1, ...p2];
  }

  // Phonetic nucleus syllabifier
  const vowelPattern = /[aeiouy]+(?:[aeiouy]+)?/gi;
  let tempWord = clean;
  if (/[b-df-hj-np-tv-z]e$/i.test(tempWord) && !/[aeiouy]{2}e$/i.test(tempWord)) tempWord = tempWord.slice(0, -1);
  if (/[b-df-hj-np-tv-z]es$/i.test(tempWord) && !/(?:[cgszx]|ch|sh)$/i.test(tempWord.slice(0, -2))) tempWord = tempWord.slice(0, -2);
  if (/[b-df-hj-np-tv-z]ed$/i.test(tempWord) && !/[td]$/i.test(tempWord.slice(0, -2))) tempWord = tempWord.slice(0, -2);

  const matches: Array<{ index: number; length: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = vowelPattern.exec(tempWord)) !== null) {
    matches.push({ index: m.index, length: m[0].length });
  }

  // «pray-ing», «ly-ing», «go-ing», «roy-al»: a «y» or a vowel before «-ing»,
  // and a «y» before another vowel, close their syllable. («prayed», «eyes»
  // have lost their silent ending above.)
  for (let i = 0; i < matches.length; i++) {
    const { index, length } = matches[i];
    const run = tempWord.slice(index, index + length);
    const rest = tempWord.slice(index);
    let at = -1;
    if (length > 1 && /ings?$/.test(rest) && rest.length === length + (/s$/.test(rest) ? 3 : 2) && run.endsWith('i')) at = length - 1;
    else if (index + run.indexOf('y') > 0 && /y[aeiou]/.test(run)) at = run.indexOf('y') + 1;
    if (at > 0 && at < length) matches.splice(i, 1, { index, length: at }, { index: index + at, length: length - at }), i++;
  }
  // «peo-ple», «tem-ples», «hum-bled»: a consonant and «le» is a syllable.
  const le = clean.match(/([bcdfgkptz])le[sd]?$/);
  const leAt = le && matches.length && matches[0].index < le.index! ? le.index! : -1;
  if (leAt > 0 && matches.at(-1)!.index < leAt) {
    matches.push({ index: leAt + 2, length: 1 });
  }

  if (matches.length <= 1) return [word];

  const sylls: string[] = [];
  let lastEnd = 0;
  for (let i = 0; i < matches.length - 1; i++) {
    const currV = matches[i];
    const nextV = matches[i + 1];
    const consBetween = clean.slice(currV.index + currV.length, nextV.index);

    let splitOffset = Math.floor(consBetween.length / 2);
    if (consBetween.length >= 2) splitOffset = 1;

    // Digraph rule: keep 'th', 'sh', 'ch', 'ph', 'wh' together
    if (consBetween.length >= 2 && /^(th|sh|ch|ph|wh)/i.test(consBetween)) {
      splitOffset = 0; // Digraph stays together at onset of next syllable
      // …but closes its own before another consonant: «faith-less», «flesh-ly», «noth-ing» aside.
      if (/^(th|sh|ch|ph)[bcdfghjklmnpqstvwz]/i.test(consBetween)) splitOffset = 2;
    }
    // «sight-less», «up-right-ness», «cock-crow», «quick-ly».
    if (/^ght[a-z]/i.test(consBetween)) splitOffset = 3;
    else if (/^ght$/i.test(consBetween)) splitOffset = 2; // «migh-ty», «daugh-ter»
    else if (/^ck[a-z]/i.test(consBetween)) splitOffset = 2;

    // «peo-ple», «hum-ble», «daz-zle», «trou-ble»; «ck» stays whole: «fick-le».
    if (i === matches.length - 2 && nextV.index === leAt + 2 && leAt > 0) splitOffset = Math.max(0, consBetween.length - 2) + (/ckl$/.test(consBetween) ? 1 : 0);
    if (/^stl$/.test(consBetween) && nextV.index === leAt + 2) splitOffset = 1;

    const cutPoint = currV.index + currV.length + splitOffset;
    sylls.push(word.slice(lastEnd, cutPoint));
    lastEnd = cutPoint;
  }
  sylls.push(word.slice(lastEnd));
  return sylls;
}

/**
 * Where the stress falls in an English word.
 *
 * The answer comes from ENGLISH_STRESS: 2,013 word forms read off the acutes
 * that the editors of the Revised Grail psalter and The Abbey Psalms and
 * Canticles put on their own text. Two hand-written lists used to stand here
 * instead — about fifty words with their stress patterns, and forty-five
 * "functional words" — and between them they covered a fraction of a psalm.
 *
 * `sylls` must be this file's own division of the word: the dictionary stores
 * a syllable number, and the number only means anything against
 * englishPhoneticSyllabify.
 *
 * Words the dictionary has never seen fall back to a rule: the penult, or,
 * for a word of two syllables, the second unless the first is a syllable the
 * psalters stress off — a prefix. On the Abbey psalter the bare penult rule
 * was right 83.4% of the time and the dictionary 99.5% of the time on the
 * 89.2% it covered.
 *
 * The prefix clause is there because "the first of two" stresses prefixes,
 * which English does not. "began" is the word that showed it: the psalters
 * use it once and leave it unpointed, so the dictionary cannot help, and the
 * bare rule sang "bégan". Over the two-syllable forms the Revised Grail never
 * pointed, consulting ENGLISH_UNSTRESSED_PREFIXES first takes the fallback
 * from 65.2% to 84.3% agreement with the Abbey psalter's editors.
 *
 * A word the psalters seldom point at all gets no stress: the cadence has to
 * pass over it. That is a claim about which WORD carries the accent, and it
 * is only consulted when the text marks none of its own — where the acutes
 * are there, in Latin or in lypsautierant's English psalms, they decide.
 */
export function inferEnglishWordStress(word: string, sylls: string[]): boolean[] {
  const key = stressKey(word);
  const res = new Array(sylls.length).fill(false);

  const known = ENGLISH_STRESS.get(key);
  if (known !== undefined && known < sylls.length) {
    res[known] = true;
    return res;
  }

  if (ENGLISH_RARELY_ACCENTED.has(key)) return res;
  if (sylls.length === 1) return [true];

  // Two syllables and the first is a prefix — be-gan, re-turn, un-done — puts
  // the stress on the second. Three or more and the penult is already off the
  // first syllable, so the prefix has nothing left to say.
  if (sylls.length === 2) {
    res[ENGLISH_UNSTRESSED_PREFIXES.has(sylls[0].toLowerCase()) ? 1 : 0] = true;
    return res;
  }

  res[sylls.length - 2] = true;
  return res;
}

/** Secondary lexical stresses which may carry an inner cadence accent. */
export function inferEnglishSecondaryStress(word: string, sylls: string[]): boolean[] {
  const res = new Array(sylls.length).fill(false);
  const index = ENGLISH_SECONDARY_STRESS.get(stressKey(word));
  if (index !== undefined && index < sylls.length) res[index] = true;
  return res;
}

/**
 * True when the psalters seldom point this word — under 30% of the time — so
 * a cadence should pass over it and land on the word before.
 */
export function isUnstressedWord(word: string): boolean {
  return ENGLISH_RARELY_ACCENTED.has(stressKey(word));
}

// ─── Accentuation ─────────────────────────────────────────────────────────────

/** The acute form of each vowel, in both cases. */
const ACUTE_FOR: Record<string, string> = {
  a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý',
  A: 'Á', E: 'É', I: 'Í', O: 'Ó', U: 'Ú', Y: 'Ý',
};

/** Words and the acutes already on them; punctuation and numerals are not touched. */
const WORD_RE = /[A-Za-z'’áéíóúýÁÉÍÓÚÝ]+/g;

const HAS_ACUTE = /[áéíóúýÁÉÍÓÚÝ]/;

/** The plain vowel under each acute, for taking an accent back off. */
const PLAIN_FOR: Record<string, string> = Object.fromEntries(
  Object.entries(ACUTE_FOR).map(([plain, acute]) => [acute, plain]),
);

/**
 * The vowel of a syllable that carries the acute.
 *
 * `y` counts as a vowel only where the syllable has no other: "cým-bals" and
 * "whý" take it, but "years" is "yéars", not "ýears" — a word-initial y is a
 * consonant, and searching one class of vowels found it first.
 */
function nucleus(syllable: string): number {
  const real = syllable.search(/[aeiouAEIOU]/);
  return real >= 0 ? real : syllable.search(/[yY]/);
}

/** Which syllable of the word carries an acute, or -1 if none does. */
export function wordAccentIndex(word: string): number {
  const at = [...word].findIndex(c => HAS_ACUTE.test(c));
  if (at < 0) return -1;
  const sylls = englishPhoneticSyllabify(stripWordAccents(word));
  let pos = 0;
  for (let i = 0; i < sylls.length; i++) {
    if (at < pos + sylls[i].length) return i;
    pos += sylls[i].length;
  }
  return sylls.length - 1;
}

/** The word with every acute taken off it. */
export function stripWordAccents(word: string): string {
  return word.replace(/[áéíóúýÁÉÍÓÚÝ]/g, c => PLAIN_FOR[c] ?? c);
}

/**
 * Move the word's acute onto the vowel of `syllable`, or take it off with
 * `null`. The syllable is numbered as englishPhoneticSyllabify divides the
 * word — which is how ENGLISH_STRESS numbers it, and how the accent editor
 * addresses the syllables it draws.
 */
export function setWordAccent(word: string, syllable: number | null): string {
  const plain = stripWordAccents(word);
  if (syllable === null) return plain;

  const sylls = englishPhoneticSyllabify(plain);
  if (syllable < 0 || syllable >= sylls.length) return plain;

  let offset = 0;
  for (let i = 0; i < syllable; i++) offset += sylls[i].length;
  const v = nucleus(sylls[syllable]);
  if (v < 0) return plain;

  const i = offset + v;
  const accented = ACUTE_FOR[plain[i]];
  return accented ? plain.slice(0, i) + accented + plain.slice(i + 1) : plain;
}

/**
 * The syllable accentuateEnglish puts the acute on by dictionary alone, or -1
 * for a word it passes over. No override is consulted.
 *
 * This is what a correction is measured against: an accent moved off this
 * syllable is a fact about the word worth saving, and one moved back onto it
 * is a saved correction that has become unnecessary.
 */
export function dictionaryAccentIndex(word: string): number {
  const key = stressKey(word);
  if (!/[a-z]/.test(key)) return -1;
  if (ENGLISH_RARELY_ACCENTED.has(key)) return -1;
  const sylls = englishPhoneticSyllabify(key);
  return inferEnglishWordStress(key, sylls).indexOf(true);
}

/**
 * Put acutes on the stressed syllables of unaccented English psalm text.
 *
 * This is what lets an iBreviary psalm — the 1963 Grail, printed without
 * accents — be sung to the lypsautierant English and gregorian tones, which
 * find their stresses by reading acutes and mark almost nothing without them.
 *
 * Which words take an accent comes from ENGLISH_RARELY_ACCENTED and which
 * syllable from ENGLISH_STRESS, both read off the psalters' own pointing.
 * Measured against the Abbey psalter, held out from that dictionary: 92.3% of
 * words are marked or passed over as the editors did, 90.6% carry the acute on
 * exactly the letter they chose, and 54.9% of lines come out identical.
 *
 * Words already carrying an acute are left alone, so this is safe to run over
 * half-corrected text and safe to run twice.
 *
 * `overrides` is the word layer of the saved corrections — `stressKey(word)`
 * to the syllable the user moved the accent onto — and it is read ahead of the
 * dictionary, so a correction made once in one psalm is made everywhere. See
 * accent-corrections.ts. Nothing else in the app reads it: the jgabc side has
 * its own pointing and the two systems stay apart.
 */
export function accentuateEnglish(
  text: string,
  overrides?: ReadonlyMap<string, number>,
): string {
  return text.replace(WORD_RE, (word) => {
    if (HAS_ACUTE.test(word)) return word;

    const key = stressKey(word);
    if (!/[a-z]/.test(key)) return word;
    // Position arithmetic below indexes the original word with offsets taken
    // from the key's syllables, so the two must line up character for
    // character. They do for precomposed accents; a decomposed one would not.
    if (key.length !== word.length) return word;

    const sylls = englishPhoneticSyllabify(key);
    // A saved correction outranks the dictionary. Out of range it is ignored
    // rather than obeyed: it was saved against a syllable division that has
    // since changed, and the dictionary's answer is better than none.
    const saved = overrides?.get(key);
    const at = saved !== undefined && saved >= 0 && saved < sylls.length
      ? saved
      : dictionaryAccentIndex(key);
    if (at < 0) return word;

    let offset = 0;
    for (let i = 0; i < at; i++) offset += sylls[i].length;
    const v = nucleus(sylls[at]);
    if (v < 0) return word;

    const i = offset + v;
    const accented = ACUTE_FOR[word[i]];
    return accented ? word.slice(0, i) + accented + word.slice(i + 1) : word;
  });
}
