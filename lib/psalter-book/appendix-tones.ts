/**
 * The Appendix of Tones and Chants.
 *
 * The Ordinary engraves each of its chants once, in the form most often sung:
 * the festive *Deus, in adiutórium*, the ferial hymn melodies, and the
 * *Venite* in tone E (Sunday, Tuesday, Thursday and Friday through the year,
 * and Lent). Everything else that a cue may call for is gathered here, so
 * that it is printed once and nothing is lost: the other ten *Venite*
 * settings, the ferial versicle and Benedicamus, and the Sunday, festal and
 * seasonal melodies of the Ordinary's hymns.
 *
 * Its folios are starred (1*, 2*, …) so that they never collide with the
 * Liturgia Horarum page numbers the rest of the book keeps.
 */

import { getGrego, getHyms, getInvs } from '@/app/api/ibreviary/gabc-loaders';
import { invitatoryToneByMode } from '@/app/api/ibreviary/gabc-lookup';
import { firstHymnStanza } from '@/lib/chant-tools/hymn-edition';
import { closeUpStops } from '@/lib/liturgy/antiphon-fixes';
import { gabcText } from '@/lib/liturgy/gabc-text';
import { wholeDiesIrae } from '@/lib/liturgy/hymn-fixes';
import { splitInvitatoryTone } from '@/lib/liturgy/invitatory';
import { getPsalmText } from '@/lib/psalm-tones/psalm-index';
import { accentLapses } from './latin-accent-lapses';
import type { BookSection, HourKey, PsalterBlock } from './types';

export const TONE_APPENDIX_SECTION_ID = 'appendix-tonorum-all';

/** The Venite the Ordinary engraves; every other mode is in the appendix. */
export const ORDINARY_VENITE_MODE = 'E';

/** The other settings, the ordinary week's first (Mon/Wed, then Saturday). */
const APPENDIX_VENITE_MODES = ['6', 'D', '2', '3', '4', '4*', '4**', '5', '6*', '7'];

/**
 * The Ordinary's hymns have one sentence to a stanza, and some of their melodies' sources begin its lines, or «Creátor»,
 * with a capital («íngeri, Nostro refúsus»). Only the first word and the names of God keep theirs, as in the Ordinary.
 */
export function sentenceCapitals(gabc: string): string {
  const at = gabc.indexOf('%%') < 0 ? 0 : gabc.indexOf('%%') + 2;
  let first = true;
  return gabc.slice(0, at) + gabc.slice(at).replace(/(?<=^|[\s)])(\p{Lu})((?:\p{L}|\([^()\s]*\)|[,;:.])*)/gu, (whole, capital: string, rest: string) => {
    if (first) { first = false; return whole; }
    const word = capital + rest.replace(/\([^()]*\)|[^\p{L}]/gu, '');
    return /^(?:S[aá]nct|Sp[ií]r[ií]t|Patr|F[ií]li|De(?:us|o|i|um)$|D[oó]min|Christ)/.test(word) ? whole : capital.toLowerCase() + rest;
    // The books print no comma in «dignáre promptus íngeri nostro refúsus péctori».
  }).replace(/([ií]n\([^()]*\)ge\([^()]*\)ri),/u, '$1');
}

export const veniteKey = (mode: string) => `venite:${mode}`;
export const FERIAL_VERSICLE_KEY = 'ordinary-chant:deus-in-adiutorium:ferial';
export const FERIAL_BENEDICAMUS_KEY = 'ordinary-chant:benedicamus:ferial';
export const DIES_IRAE_KEY = 'sequence:dies-irae';
export const hymnMelodiesKey = (occasion: string) => `hymns:${occasion}`;

/**
 * The tones the Benedictus and Magnificat antiphons of the book are sung in
 * (owner, 15 December 2026: the canticles pointed in each tone, each antiphon
 * naming its tone and page). Endings that point the canticle alike share one
 * setting; `detail-fixes.test.ts` checks that every antiphon's tone is here.
 */
export const GOSPEL_CANTICLE_TONES = [
  '1a', '1a2', '1a3', '1d', '1d2', '1d3', '1f', '1g', '1g2', '1g3',
  '2d', '2a', '2*a', '2*c', '2*d', '2*f', '2*-4a', '2*-4d',
  '3a', '3a2', '3b', '3g', '4e', '4*e', '5a', '6c', '6f',
  '7a', '7c', '7c2', '7d', '8c', '8g', '8g2',
];
export type GospelCanticleName = 'benedictus' | 'magnificat';
/** A setting's key names the canticle and every tone it serves. */
export const canticleKey = (name: GospelCanticleName, modes: string[]) => `canticle:${name}:${modes.join(',')}`;
const canticleTitle = (name: string) => name === 'benedictus' ? 'Benedictus' : 'Magnificat';

/** The heading an item is printed under, the same in both languages so it can be found in the PDF. */
export function toneAnchorHeading(key: string): string {
  if (key.startsWith('venite:')) return `Venite exsultemus — tonus ${key.slice('venite:'.length)}`;
  if (key.startsWith('canticle:')) {
    const [, name, modes] = key.split(':');
    return `${canticleTitle(name)} — ${modes.includes(',') ? 'toni' : 'tonus'} ${modes.split(',').join(', ')}`;
  }
  if (key === FERIAL_VERSICLE_KEY) return 'Deus, in adiutorium — tonus ferialis';
  if (key === FERIAL_BENEDICAMUS_KEY) return 'Benedicamus Domino — tonus ferialis';
  if (key === DIES_IRAE_KEY) return 'Sequentia Dies iræ';
  const occasion = HYMN_OCCASIONS.find(o => hymnMelodiesKey(o.tag) === key);
  if (occasion) return `Hymni — ${occasion.la}`;
  return key;
}

/** The same heading in English, printed where headings are set in English. */
export function toneAnchorHeadingEn(key: string): string {
  if (key.startsWith('venite:')) return `Venite (Psalm 95 [94]) — tone ${key.slice('venite:'.length)}`;
  if (key.startsWith('canticle:')) {
    const [, name, modes] = key.split(':');
    return `${canticleTitle(name)} — ${modes.includes(',') ? 'tones' : 'tone'} ${modes.split(',').join(', ')}`;
  }
  if (key === FERIAL_VERSICLE_KEY) return 'O God, come to my assistance — ferial tone';
  if (key === FERIAL_BENEDICAMUS_KEY) return 'Let us bless the Lord — ferial tone';
  if (key === DIES_IRAE_KEY) return 'The Sequence Dies Iræ';
  const occasion = HYMN_OCCASIONS.find(o => hymnMelodiesKey(o.tag) === key);
  if (occasion) return `Hymns — ${occasion.en}`;
  return key;
}

const HYMN_OCCASIONS = [
  { tag: 'dom', la: 'in dominicis', en: 'Sundays' },
  { tag: 'soll', la: 'in sollemnitatibus', en: 'Solemnities' },
  { tag: 'fest', la: 'in festis', en: 'Feasts' },
  { tag: 'mem', la: 'in memoriis', en: 'Memorials' },
  { tag: 'Adv', la: 'tempore Adventus', en: 'Advent' },
  { tag: 'Nat', la: 'tempore Nativitatis', en: 'Christmas Time' },
  { tag: 'Quad', la: 'tempore Quadragesimæ', en: 'Lent' },
] as const;

/** The Ordinary's hymns, by the index's incipit, in the order the Ordinary prints them. */
const ORDINARY_HYMNS: { incipit: string; hour: HourKey; la: string; en: string }[] = [
  { incipit: 'Nunc Sancte', hour: 'terce', la: 'Ad Tertiam (hebd. I et III)', en: 'Terce (Weeks I and III)' },
  { incipit: 'Certum tenentes', hour: 'terce', la: 'Ad Tertiam (hebd. II et IV)', en: 'Terce (Weeks II and IV)' },
  { incipit: 'Rector potens', hour: 'sext', la: 'Ad Sextam (hebd. I et III)', en: 'Sext (Weeks I and III)' },
  { incipit: 'Dicamus laudes', hour: 'sext', la: 'Ad Sextam (hebd. II et IV)', en: 'Sext (Weeks II and IV)' },
  { incipit: 'Rerum Deus tenax', hour: 'none', la: 'Ad Nonam (hebd. I et III)', en: 'None (Weeks I and III)' },
  { incipit: 'Ternis horarum', hour: 'none', la: 'Ad Nonam (hebd. II et IV)', en: 'None (Weeks II and IV)' },
  { incipit: 'Te lucis', hour: 'compline', la: 'Ad Completorium (hebd. I et III)', en: 'Compline (Weeks I and III)' },
  { incipit: 'Christe qui splendor', hour: 'compline', la: 'Ad Completorium (hebd. II et IV)', en: 'Compline (Weeks II and IV)' },
];

/**
 * The invitatory antiphons as the books print them: the index has them without accents or commas («Christum natum qui
 * beatum hodie coronavit Stephanum venite adoremus»), and the list before each Venite was so (25 December 2026).
 */
const INVITATORIES = new Map(`
  Adorémus Dóminum qui fecit nos|Agnum Dei quem Ioánnes in passióne præcéssit, veníte, adorémus|Agnum Dei, quem lætus monstrávit Ioánnes, veníte, adorémus
  Allelúia, Christum Dóminum, ascendéntem in cælum, veníte, adorémus|Allelúia, Christum Dóminum, qui putári dignátus est fabri fílius, veníte, adorémus
  Allelúia, Spíritus Dómini replévit orbem terrárum|Christum, Dei Fílium, Maríæ et Ioseph súbditum, veníte, adorémus|Christum, Dei Fílium, qui suo nos redémit sánguine, veníte, adorémus
  Christum Dóminum pro nobis passum et sepúltum, veníte, adorémus|Christum Dóminum pro nobis tentátum et passum, veníte, adorémus
  Christum Dóminum, qui Sanctum nobis promísit Spíritum, veníte, adorémus|Christum Dóminum qui diléxit Ecclésiam, veníte, adorémus
  Christum, Fílium diléctum, in quo Pater sibi complácuit, veníte, adorémus|Christum Maríæ fílium, veníte, adorémus
  Christum natum, qui Innocéntes coronávit mártyres, veníte, adorémus|Christum natum qui beátum hódie coronávit Stéphanum, veníte, adorémus
  Christum, pastórum príncipem, veníte, adorémus|Christum regem pro nobis in cruce exaltátum, veníte, adorémus|Christum regem, qui suam coronávit Matrem, veníte, adorémus
  Christus appáruit nobis|Christus natus est nobis|Cor Iesu, amóre nostri vulnerátum, veníte, adorémus|Deum, qui glorificátur in concílio sanctórum, veníte, adorémus
  Deum verum, unum in Trinitáte et Trinitátem in Unitáte, veníte, adorémus|Dóminum Deum nostrum, veníte, adorémus|Dóminum loquéntem in evangélio, veníte, adorémus
  Dóminum qui fecit nos, veníte, adorémus|Domum Dei decet sanctitúdo|Ecce venit ad templum sanctum suum dominátor Dóminus|Exsúltent in Dómino sancti
  Festivitátem Vírginis Maríæ celebrémus|Fontem sapiéntiæ, Dóminum, veníte, adorémus|Hódie sciétis quia véniet Dóminus, et mane vidébitis glóriam eius
  Hódie, si vocem Dómini audiéritis, nolíte obduráre corda vestra|Iesum Christum, regem regum, veníte, adorémus|Immaculátam Conceptiónem Vírginis Maríæ celebrémus
  Iubilémus Deo salutári nostro|Laudémus Deum nostrum in confessióne beáti Martíni|Laudémus Deum nostrum in conversióne Doctóris géntium
  Laudémus Deum nostrum in sollemnitáte beáti Ioseph|Maternitátem Vírginis Maríæ celebrémus|Mirábilem in sanctis suis Dóminum, veníte, adorémus
  Nativitátem Vírginis Maríæ celebrémus|Panem vitæ, Christum Dóminum, veníte, adorémus|Pópulus Dómini et oves páscuæ eius, veníte, adorémus eum
  Prope est iam Dóminus|Regem angelórum Dóminum, veníte, adorémus|Regem Apostolórum Dóminum, veníte, adorémus|Regem, cui ómnia vivunt, veníte, adorémus
  Regem magnum Dóminum, veníte, adorémus|Regem mártyrum Dóminum, veníte, adorémus|Regem ventúrum Dóminum, veníte, adorémus|Regem vírginum Dóminum, veníte, adorémus
  Salvatórem mundi qui passióni suæ sociávit Matrem, veníte, adorémus|Summum Regem glóriæ, veníte, adorémus|Surréxit Dóminus vere
  Veníte, adorémus Regem regum, cuius hódie ad æthéreum Virgo Mater assúmpta est cælum|Veníte, exsultémus Dómino|Verbum caro factum est
  Visitatiónem Vírginis Maríæ celebrémus
`.trim().split(/\s*[|\n]\s*/).map((text): [string, string] => [indexWords(text), text]));

function indexWords(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-zæœ]+/g, ' ').trim();
}

/** An antiphon of the index as the books print it, with the Alleluias it ends with as one; as it is, if none is known. */
export function printedInvitatory(name: string): string {
  const [, words, alleluia] = indexWords(name).match(/^(.+?)((?: alleluia)*)$/)!;
  const printed = INVITATORIES.get(words);
  return printed ? `${printed}${alleluia ? ', allelúia' : ''}` : name;
}

/**
 * The invitatory antiphons sung with a mode's Venite, by their own words: «veníte, adorémus» ended some of the list
 * and not others («Prope est iam Dóminus; Regem, cui ómnia vivunt, veníte, adorémus»: 26 December 2026).
 */
export function antiphonsInMode(mode: string): string[] {
  const seen = new Set<string>();
  for (const inv of getInvs()) {
    if (inv.mode !== mode) continue;
    const name = (inv.text || inv.incipit).split(/[,:;.]/)[0].trim();
    if (name) seen.add(printedInvitatory(name).replace(/, veníte, adorémus(?: eum)?(?=, allelúia$|$)/u, ''));
  }
  return [...seen];
}

export type NewBlock = Omit<PsalterBlock, 'id' | 'sectionId' | 'sourcePdfPage' | 'sourcePrintedPage' | 'sourceTome'>;

/**
 * The English of a sung strophe of the Venite: the Abbey Psalms' Psalm 95 for the
 * same verses (owner, 12 December 2026). The chant sings the older Roman psalter,
 * whose words differ («Quóniam non repéllet Dóminus plebem suam» is not in the
 * Abbey text); the strophes are matched by their opening, verses 1-2, 3-4, 5-7a,
 * 7b-9, 10-11 and the doxology, and nothing is added to the Abbey's words.
 */
export function veniteStropheEnglish(latin: string): string | undefined {
  const opening = latin.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const verses = getPsalmText(95, 'grail')?.verses;
  const doxology = getPsalmText(95, 'grail')?.doxology;
  if (!verses) return undefined;
  const plain = (t: string) => t.normalize('NFD').replace(/\u0301/g, '').normalize('NFC')
    .replace(/``/g, '“').replace(/"\s*$/, '”');
  const text = (from: number, to: number) => verses.filter(v => v.num >= from && v.num <= to).map(v => v.text).join('\n');
  // Verse 7 ends with «O that today you would listen to his voice!», which the chant sings with verse 8.
  const [seven, today] = (() => {
    const lines = text(7, 7).split('\n');
    const at = lines.findIndex(l => /^O that tod/i.test(plain(l)));
    return at > 0 ? [lines.slice(0, at).join('\n'), lines.slice(at).join('\n')] : [lines.join('\n'), ''];
  })();
  let en: string | undefined;
  if (/^venite,? exsultemus/.test(opening)) en = text(1, 2);
  else if (/^quoniam deus magnus/.test(opening)) en = text(3, 4);
  else if (/^quoniam ipsius est mare/.test(opening)) en = `${text(5, 6)}\n${seven}`;
  else if (/^hodie/.test(opening)) en = [today, text(8, 9)].filter(Boolean).join('\n');
  else if (/^quadraginta/.test(opening)) en = text(10, 11);
  else if (/^gloria patri/.test(opening)) en = doxology;
  return en ? plain(en).trim() : undefined;
}

/**
 * One spelling for the Venite in every tone: the transcriptions differ in the
 * space inside « », one leaves the quotation open and two write «jubilémus, jurávi».
 */
export function tidyVeniteStrophe(gabc: string): string {
  let out = gabc
    .replace(/'ae(?=\()/g, 'ǽ')
    .replace(/«\s*\(,\)\s*/g, '(,) « ')
    .replace(/«\s*(?=\p{L})/gu, '« ')
    .replace(/\s*»/g, ' »')
    // «iubilémus, eius, iurávi», as the Hours spell them; the notes in ( ) and tags in < > keep their j.
    .replace(/\([^)]*\)|<[^>]*>|[jJ]/g, m => (m === 'j' ? 'i' : m === 'J' ? 'I' : m));
  // The Lord's words begin at «Nolíte» and end with this strophe, «in réquiem meam».
  if (/^quadraginta/i.test(gabcText(out).normalize('NFD').replace(/\p{M}/gu, '')) && !out.includes('»')) {
    out = out.replace(/am\.(?=\([^)]*\)\s*(?:\([^)]*\)\s*)*$)/, 'am. »');
  }
  return out;
}

/**
 * The strophe with the accents, points and small letters of the Ordinary's setting: the two of tone 4 write «Rex magnus»,
 * «Quoniam» and fewer commas. Only the letters and points under the notes change; a strophe with other words is left alone.
 */
export function veniteWordsAs(model: string, gabc: string): string {
  const read = (score: string) => {
    const parts = score.match(/\([^)]*\)|<[^>]*>|\s+|[^]/gu) ?? [];
    const words: Array<{ letters: number[]; points: number[] }> = [];
    let open = false;
    parts.forEach((part, i) => {
      if (/^\s/.test(part)) open = false;
      else if (/^\p{L}$/u.test(part)) {
        if (!open) words.push({ letters: [], points: [] });
        open = true;
        words[words.length - 1].letters.push(i);
      } else if (open && /^[,;:.]$/.test(part)) words[words.length - 1].points.push(i);
    });
    return { parts, words };
  };
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const of = (score: ReturnType<typeof read>) => score.words.map(w => plain(w.letters.map(i => score.parts[i]).join('')));
  const right = read(model.normalize('NFC'));
  const own = read(gabc.normalize('NFC'));
  if (of(right).join(' ') !== of(own).join(' ')) return gabc;
  own.words.forEach((word, n) => {
    const as = right.words[n];
    word.letters.forEach((at, i) => {
      const letter = right.parts[as.letters[i]];
      // A great initial («VE-níte») keeps its capitals.
      if (letter.toLowerCase() !== own.parts[at].toLowerCase() || (i === 0 && letter !== letter.toUpperCase())) own.parts[at] = letter;
    });
    word.points.forEach(at => { own.parts[at] = ''; });
    own.parts[word.letters[word.letters.length - 1]] += as.points.map(i => right.parts[i]).join('');
  });
  return own.parts.join('');
}

/**
 * A Venite setting as blocks: what it is used with, then its divisions.
 * Shared by the Ordinary (tone E) and the appendix (the rest).
 */
export function veniteBlocks(mode: string, anchor: boolean): NewBlock[] {
  const tone = invitatoryToneByMode(mode);
  const heading = toneAnchorHeading(veniteKey(mode));
  const out: NewBlock[] = [{
    type: 'section-heading', area: 'headings', hourKey: 'invitatory', textLa: heading, textEn: toneAnchorHeadingEn(veniteKey(mode)),
    enSource: 'revised-2nd-ed', ...(anchor ? { toneAnchor: veniteKey(mode) } : {}),
  }];
  const antiphons = antiphonsInMode(mode);
  if (antiphons.length) {
    out.push({
      type: 'rubric', area: 'rubrics', hourKey: 'invitatory', enSource: 'revised-2nd-ed',
      textLa: `${antiphons.length > 1 ? 'Cum antiphonis' : 'Cum antiphona'}: ${antiphons.join('; ')}.`,
      textEn: `With the ${antiphons.length > 1 ? 'antiphons' : 'antiphon'}: ${antiphons.join('; ')}.`,
    });
  }
  if (!tone) {
    out.push({
      type: 'rubric', area: 'rubrics', hourKey: 'invitatory', enSource: 'revised-2nd-ed',
      textLa: `[Venite in tono ${mode} in Gregobase non invenitur.]`,
      textEn: `[No Venite in tone ${mode} in Gregobase.]`,
    });
    return out;
  }
  const model = splitInvitatoryTone(invitatoryToneByMode(ORDINARY_VENITE_MODE)?.gabc ?? '').map(tidyVeniteStrophe);
  const strophes = splitInvitatoryTone(tone.gabc).map(tidyVeniteStrophe).map((s, i) => (model[i] ? veniteWordsAs(model[i], s) : s));
  for (const strophe of strophes) {
    const words = gabcText(strophe);
    const english = veniteStropheEnglish(words);
    out.push({
      type: 'psalm', area: 'invitatory', hourKey: 'invitatory', gabcScore: strophe,
      textLa: words, ...(english ? { textEn: english, enSource: 'revised-2nd-ed' as const } : { textEn: words, enSource: 'latin-fallback' as const }),
    });
  }
  return out;
}

/**
 * The appendix itself. `ordinaryChant` supplies the scores the enrichment
 * already knows how to find for the Ordinary's versicles.
 */
export function buildToneAppendixBlocks(
  section: BookSection,
  ordinaryChant: (key: string) => string | undefined,
  gospelCanticles: () => NewBlock[] = () => [],
  /** A book without the Invitatory (the companion) cites no Venite. */
  withVenite = true,
  /** The book sings each mode to one ending (`oneEndingPerMode`). */
  oneEnding = false,
  /** A book of the psalms alone sings neither the Ordinary's versicles nor its hymns. */
  withOrdinary = true,
  /** Whether the book prints an Hour: a hymn's melody is given only for the Hours it does. */
  printsHour: (hour: HourKey) => boolean = () => true,
): PsalterBlock[] {
  const blocks: NewBlock[] = [];
  const heading = (hourKey: HourKey, la: string, en: string) =>
    blocks.push({ type: 'hour-heading', area: 'headings', hourKey, textLa: la, textEn: en, enSource: 'revised-2nd-ed' });
  const rubric = (hourKey: HourKey, la: string, en: string) =>
    blocks.push({ type: 'rubric', area: 'rubrics', hourKey, textLa: la, textEn: en, enSource: 'revised-2nd-ed' });

  blocks.push({
    type: 'day-heading', area: 'headings', hourKey: 'general', enSource: 'revised-2nd-ed',
    textLa: 'APPENDIX TONORUM ET CANTUUM', textEn: 'APPENDIX OF TONES AND CHANTS',
  });
  rubric('general',
    'Hic inveniuntur toni et cantus qui in Ordinario non imprimuntur, ad quos Officia remittunt.',
    'Here are the tones and chants that the Ordinary does not print, and to which the offices refer.');

  if (withVenite) {
    heading('invitatory', 'Psalmus invitatorius', 'The Invitatory Psalm');
    rubric('invitatory',
      `Venite cantatur in tono suæ antiphonæ. Tonus ${ORDINARY_VENITE_MODE} invenitur in Ordinario.`,
      `The Venite is sung in the tone of its antiphon. Tone ${ORDINARY_VENITE_MODE} is in the Ordinary.`);
    for (const mode of APPENDIX_VENITE_MODES) blocks.push(...veniteBlocks(mode, true));
  }

  const canticles = gospelCanticles();
  if (canticles.length) {
    heading('lauds', 'Cantica evangelica', 'The Gospel Canticles');
    rubric('lauds',
      'Canticum evangelicum cantatur in tono suæ antiphonæ, quem antiphona cum pagina indicat. ' + (oneEnding
        ? 'Unicuique modo una terminatio assignatur.' : 'Toni quorum notæ eadem sunt simul ponuntur.'),
      'The Gospel canticle is sung in the tone of its antiphon, which the antiphon names with its page. ' + (oneEnding
        ? 'Each mode has one ending.' : 'Tones whose pointing is the same are printed together.'));
    blocks.push(...canticles);
  }

  if (withOrdinary) heading('general', 'Versus et acclamationes', 'Versicles and Acclamations');
  if (withOrdinary) for (const [key, hourKey, la, en] of [
    // The words the Ordinary prints with the festive tone, all of which the ferial tone sings too.
    [FERIAL_VERSICLE_KEY, 'lauds', '℣. Deus, in adiutórium meum inténde.\n℟. Dómine, ad adiuvándum me festína. Glória Patri. Sicut erat. Allelúia.', '℣. O God, come to my assistance.\n℟. O Lord, make haste to help me. Glory be to the Father. As it was. Alleluia.'],
    [FERIAL_BENEDICAMUS_KEY, 'lauds', '℣. Benedicámus Dómino.\n℟. Deo grátias.', '℣. Let us bless the Lord.\n℟. Thanks be to God.'],
  ] as const) {
    const title = toneAnchorHeading(key);
    blocks.push({ type: 'section-heading', area: 'headings', hourKey, textLa: title, textEn: toneAnchorHeadingEn(key), enSource: 'revised-2nd-ed', toneAnchor: key });
    rubric(hourKey, 'In feriis.', 'On weekdays.');
    const gabc = ordinaryChant(key);
    blocks.push({ type: 'versicle', area: 'ordinarium', hourKey, textLa: la, textEn: en, enSource: 'revised-2nd-ed', ...(gabc ? { gabcScore: gabc } : {}) });
  }

  if (withOrdinary) heading('general', 'Melodiæ hymnorum Ordinarii', 'Melodies of the Ordinary’s Hymns');
  if (withOrdinary) rubric('general',
    'Prima stropha tantum notatur; ceteræ, eadem melodia, ut in Ordinario.',
    'Only the first stanza is notated; the others are sung to the same melody, as in the Ordinary.');
  const grego = getGrego();
  const hyms = getHyms();
  if (withOrdinary) for (const occasion of HYMN_OCCASIONS) {
    const rows = ORDINARY_HYMNS.filter((hymn) => printsHour(hymn.hour)).flatMap(hymn => {
      const row = hyms.find(h => h.incipit.startsWith(hymn.incipit)
        && new RegExp(`\\(${occasion.tag}\\.?\\)`).test(h.incipit));
      const gabc = row && grego[row.gregobaseId]?.gabc;
      // «tér(de)mi-(e)num»: a hyphen the score writes within a word is no part of it.
      return gabc ? [{ hymn, gabc: sentenceCapitals(closeUpStops(firstHymnStanza(gabc).replace(/(\p{L})-(?=\()/gu, '$1'))) }] : [];
    });
    if (!rows.length) continue;
    const title = toneAnchorHeading(hymnMelodiesKey(occasion.tag));
    blocks.push({ type: 'section-heading', area: 'headings', hourKey: 'general', textLa: title, textEn: toneAnchorHeadingEn(hymnMelodiesKey(occasion.tag)), enSource: 'revised-2nd-ed', toneAnchor: hymnMelodiesKey(occasion.tag) });
    for (const { hymn, gabc } of rows) {
      rubric(hymn.hour, hymn.la, hymn.en);
      const words = gabcText(gabc);
      blocks.push({ type: 'hymn', area: 'hymns', hourKey: hymn.hour, gabcScore: gabc, textLa: words, textEn: words, enSource: 'latin-fallback' });
    }
  }

  // The whole Dies iræ, which the Hours of Week XXXIV divide in three (the owner, 27 December 2026).
  // A book of Compline alone has none of those Hours.
  const diesIrae = withOrdinary && printsHour('general') ? hyms.find(h => /^Dies ir/.test(h.incipit)) : undefined;
  const sequence = diesIrae && grego[diesIrae.gregobaseId]?.gabc && wholeDiesIrae(grego[diesIrae.gregobaseId].gabc);
  if (sequence) {
    blocks.push({ type: 'hour-heading', area: 'headings', hourKey: 'general', textLa: toneAnchorHeading(DIES_IRAE_KEY), textEn: toneAnchorHeadingEn(DIES_IRAE_KEY), enSource: 'revised-2nd-ed', toneAnchor: DIES_IRAE_KEY });
    rubric('general', 'Integra, ut in Missa pro defunctis; in hebdomada XXXIV per annum in tres Horas dividitur.',
      'Whole, as in the Mass for the Dead; in Week XXXIV of Ordinary Time it is divided over three Hours.');
    const words = gabcText(sequence);
    blocks.push({ type: 'hymn', area: 'hymns', hourKey: 'general', gabcScore: sequence, textLa: words, textEn: words, enSource: 'latin-fallback' });
  }

  return blocks.map((block, index) => ({
    ...block,
    // Its psalm and hymns come from the scores, with a word here and there unaccented («Quoniam», «hora diei»).
    ...(block.type === 'psalm' || block.type === 'hymn' ? { textLa: accentLapses(block.textLa, true) } : {}),
    id: `${section.id}::b${index}::${block.type}`,
    sectionId: section.id,
    sourceTome: section.tome,
  }));
}

/**
 * Find each item's folio in the compiled appendix: the page whose text holds
 * its heading. pdftotext gives one form feed per page; the folio is read from
 * the page's own starred number where it can be, and counted otherwise.
 */
/**
 * Each item's page in the book, from the typeset appendix's text: the page
 * its heading is found on, counted from the appendix's first page.
 */
export function tonePagesFromText(pdfText: string, keys: string[], firstPage = 1): Record<string, string> {
  const flat = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9*]+/g, ' ').trim();
  const pages = pdfText.split('\f');
  const out: Record<string, string> = {};
  for (const key of keys) {
    // The heading is printed in Latin, in English, or both, as the headings are set.
    const wanted = new Set([flat(toneAnchorHeading(key)), flat(toneAnchorHeadingEn(key))]);
    const index = pages.findIndex(page => page.split('\n').some(line =>
      line.split(/\s{2,}/).some(cell => wanted.has(flat(cell)))));
    if (index >= 0) out[key] = String(firstPage + index);
  }
  return out;
}

export { toneRefText } from './tone-ref';
