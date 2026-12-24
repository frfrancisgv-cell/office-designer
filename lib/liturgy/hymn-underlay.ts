/**
 * A Latin hymn's score with metrical English under the same notes.
 *
 * Each English stanza is a list of the melody's phrases (the music between two
 * bars), and each phrase has exactly as many syllables as the Latin has note
 * groups there. A vowel the Latin elides («San-cte() u-tri-ús-que») has no note
 * and need have no syllable: English made to fill it ran to nine in a line of
 * eight. Notes, bars, line breaks and the Amen are left as they are.
 */
import { englishPhoneticSyllabify } from '../psalm-tones/english-phonetic';
import divisions from '../../data/english-word-divisions.json' with { type: 'json' };

interface Token { text: string; notes: string }
type Phrase = number[]; // the tokens that carry a syllable

const LETTER = /\p{L}/u;
const isBar = (t: Token) => !LETTER.test(t.text.replace(/<c>.*?<\/c>/g, '')) && /^(?:[,;:`]|::)/.test(t.notes.trim());
const plain = (text: string) => text.replace(/<c>.*?<\/c>/g, '').replace(/<[^>]+>/g, '').replace(/[{}]/g, '');
/** «2. Be» or «<c>2.</c> Be», or «[alt:Pro papa:] <c>4.</c> Tu»: the number that opens a stanza, and whom it is for. */
const NUMBER = /^\s*((?:\[alt:[^\]]*\]\s*)?(?:<c>\s*)?\d+\.?\s*(?:<\/c>)?\.?(?:\s*<c><i>[^<]*<\/i><\/c>)?)\s*/;
/** The rubric after a number, said in English over an English stanza. */
const RUBRICS: Record<string, string> = { 'Pro uno defuncto:': 'For a man:', 'Pro una defuncta:': 'For a woman:', 'Pro pluribus:': 'For several:',
  'Pro papa:': 'For a pope:', 'Pro epíscopo:': 'For a bishop:', 'Pro episcopo:': 'For a bishop:', 'Pro presbytero:': 'For a priest:' };

function read(gabc: string): { head: string; tokens: Token[]; tail: string; stanzas: Phrase[][]; amen: Phrase | null } {
  const at = gabc.indexOf('%%');
  const head = at < 0 ? '' : gabc.slice(0, at + 2);
  const body = at < 0 ? gabc : gabc.slice(at + 2);
  const tokens: Token[] = [];
  let end = 0;
  for (const m of body.matchAll(/([^()]*)\(([^()]*)\)/g)) { tokens.push({ text: m[1], notes: m[2] }); end = m.index + m[0].length; }
  const stanzas: Phrase[][] = [];
  let stanza: Phrase[] = [], phrase: Phrase = [];
  const endPhrase = () => { if (phrase.length) stanza.push(phrase); phrase = []; };
  const endStanza = () => { endPhrase(); if (stanza.length) stanzas.push(stanza); stanza = []; };
  tokens.forEach((t, i) => {
    if (isBar(t)) { endPhrase(); if (t.notes.trim().startsWith('::')) endStanza(); return; }
    if (NUMBER.test(t.text)) endStanza();
    if (LETTER.test(plain(t.text))) phrase.push(i);
  });
  endStanza();
  // An Amen is sung as it stands. The Office for the Dead has one after each of its last stanzas («Pro uno defuncto», …).
  const isAmen = (s: Phrase[]) => s.length === 1 && s[0].map((i) => plain(tokens[i].text)).join('').replace(/\P{L}/gu, '').toLowerCase() === 'amen';
  const last = stanzas.at(-1);
  return { head, tokens, tail: body.slice(end), stanzas: stanzas.filter((s) => !isAmen(s)), amen: last && isAmen(last) ? last[0] : null };
}

/** The syllables each phrase of each stanza of a score has, with the Latin's elided vowels or, if `sung`, without them. */
export function hymnPattern(gabc: string, sung = false): number[][] {
  const { tokens, stanzas } = read(gabc);
  return stanzas.map((stanza) => stanza.map((phrase) => (sung ? voiced(tokens, phrase) : phrase).length));
}

/** The pitches of a note group, without its flats and naturals; a clef has none. */
const pitches = (notes: string): string[] => (/^[cf]b?\d/.test(notes) ? [] : notes.replace(/[a-m][xy#]/g, '').toLowerCase().match(/[a-m]/g) ?? []);

/** A phrase's syllables that have a note of their own. */
const voiced = (tokens: Token[], phrase: Phrase): Phrase => phrase.filter((i) => pitches(tokens[i].notes).length);

/**
 * A word parted as a dictionary parts it («king-dom», «neigh-bor»). The phonetic split counts its syllables,
 * but was made to place pointing marks and parts words no one prints so («kin-gdom», «fir-stborn», «chur-ch's»).
 */
function divided(word: string): string[] {
  const counted = englishPhoneticSyllabify(word);
  if (counted.length < 2) return counted;
  const pieces = word.split(/(?<=[-–])/);
  const parts = pieces.flatMap((piece) => {
    const [, body, hyphen] = piece.match(/^(.*?)([-–]?)$/)!;
    const known = (divisions as Record<string, string>)[body.toLowerCase().replace(/’/g, "'")]?.split('-');
    if (!known) return englishPhoneticSyllabify(piece);
    let at = 0;
    const cut = known.map((k) => body.slice(at, (at += k.length)));
    cut[cut.length - 1] += hyphen;
    return cut;
  });
  return parts.length === counted.length && parts.join('') === word ? parts : counted;
}

/** A phrase's sung syllables, each with its punctuation; a word opens with a space. */
export function sungSyllables(phrase: string): string[] {
  const out: string[] = [];
  for (const chunk of phrase.trim().split(/\s+/)) {
    const m = chunk.match(/^(\P{L}*)(.*\p{L})(\P{L}*)$/u);
    if (!m) { if (out.length) out[out.length - 1] += ` ${chunk}`; continue; }
    const parts = divided(m[2]);
    parts.forEach((part, i) => out.push(`${i ? '' : ` ${m[1]}`}${part}${i === parts.length - 1 ? m[3] : ''}`));
  }
  return out;
}

/** Whether every phrase of these stanzas has a syllable for each note group, the elided vowels filled or left out. */
export function hymnFits(gabc: string, stanzas: string[][]): boolean {
  const all = hymnPattern(gabc), sung = hymnPattern(gabc, true);
  if (!all.length || stanzas.length < all.length) return false;
  return stanzas.every((stanza, s) => {
    const k = all[s] ? s : 0;
    return stanza.length === all[k].length && stanza.every((phrase, p) => [all[k][p], sung[k][p]].includes(sungSyllables(phrase).length));
  });
}

/**
 * The score with the English under it, or undefined where it does not fit.
 * A score that gives only its first stanza is written out for all of them,
 * unless `everyStanza` is false.
 */
export function underlayHymn(gabc: string, stanzas: string[][], everyStanza = true): string | undefined {
  const { head: latinHead, tokens, tail, stanzas: notated, amen } = read(gabc);
  // Marked English, so that the Latin's «j» → «i» leaves «judge» and «rejoice» alone.
  const head = `${latinHead.replace(/^language:.*\n?/gim, '').replace(/%%$/, '')}language: en;\n%%`;
  if (!hymnFits(gabc, stanzas)) return undefined;
  const sing = (stanza: string[], phrases: Phrase[], number?: string): Map<number, string> => {
    const texts = new Map<number, string>();
    phrases.forEach((phrase, p) => {
      const syllables = sungSyllables(stanza[p]);
      const sung = syllables.length === phrase.length ? phrase : voiced(tokens, phrase);
      for (const token of phrase) texts.set(token, '');
      sung.forEach((token, i) => texts.set(token, syllables[i]));
    });
    const first = phrases[0].find((token) => texts.get(token))!;
    texts.set(first, `${number ? ` ${number}` : ''} ${texts.get(first)!.trim()}`);
    return texts;
  };
  const repeated = (at: number): string => {
    for (let i = at - 1; i >= 0; i--) if (pitches(tokens[i].notes).length) return pitches(tokens[i].notes).at(-1)!;
    return pitches(tokens.slice(at).find((t) => pitches(t.notes).length)?.notes ?? '').at(0) ?? '';
  };
  const write = (from: number, to: number, texts: Map<number, string>) => tokens.slice(from, to).map((t, k) => {
    const text = texts.get(from + k);
    if (text === '') return ''; // a vowel the Latin elides, which the English leaves out
    // The Latin's own line breaks stand before a syllable; keep them where the English begins a word there,
    // for inside one they part it («glo ry»).
    const words = text === undefined ? t.text : /\n/.test(t.text) && /^\s/.test(text) ? `\n${text.trimStart()}` : text;
    // A vowel the Latin elides has no note («San-cte() u-tri-ús-que»); the English has a syllable there, and sings
    // the note before it again.
    return `${words}(${text !== undefined && !pitches(t.notes).length ? repeated(from + k) : t.notes})`;
  }).join('')
    // A bar written close against the word before it («peo(h.)ple,(h.)(,) on») is taken for more of that word,
    // and a hyphen drawn between them («people,-», Saint Luke).
    .replace(/\)(\([,;:]+\d?\))(?=\s|$)/g, ') $1');
  const texts = new Map<number, string>();
  notated.forEach((phrases, s) => {
    const number = tokens[phrases[0][0]].text.match(NUMBER)?.[1].replace(/<i>([^<]*)<\/i>/, (_, r) => `<i>${RUBRICS[r.trim()] ?? r}</i>`)
      .replace(/\[alt:([^\]]*)\]/, (_, r) => `[alt:${RUBRICS[r.trim()] ?? r}]`);
    for (const [k, v] of sing(stanzas[s], phrases, number)) texts.set(k, v);
  });
  if (!(everyStanza && notated.length === 1 && stanzas.length > 1)) return `${head}\n${write(0, tokens.length, texts).trimStart()}${tail}`;
  const from = notated[0][0][0];
  const lastSung = notated[0].at(-1)!.at(-1)!;
  // The stanza closes with the bar after its last syllable.
  let to = lastSung + 1;
  while (to < tokens.length && !LETTER.test(plain(tokens[to].text)) && !amen?.includes(to)) to++;
  const bars = /\(::\)\s*$/;
  const close = (s: string) => (bars.test(s) ? s : `${s.replace(/\s*\([,;:]+\)\s*$/, '')} (::)`);
  const all = stanzas.map((stanza, s) => close(write(from, to, sing(stanza, notated[0], s ? `${s + 1}.` : undefined)).trim()));
  return `${head}\n${write(0, from, new Map())}${all.join('\n')}\n${write(to, tokens.length, new Map())}${tail}`;
}
