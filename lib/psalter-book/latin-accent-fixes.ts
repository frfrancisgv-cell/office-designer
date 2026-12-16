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
  const nfc = gabc.normalize('NFC');
  if (!/[áéíóúýǽ][\s\S]*[áéíóúýǽ]/u.test(nfc)) return gabc;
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
      const right = FIXES.get(m[0].normalize('NFC'));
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
