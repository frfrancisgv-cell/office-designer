/**
 * Experimental note-specific English psalmody.
 *
 * These tones are not fixed GABC formulae.  They first discern stresses in a
 * phrase, then choose notes from the distance between those stresses.  GABC
 * is consequently the result of this module, not its input language.
 *
 * Where a brother supplied placement rules but not a complete melody, the
 * corresponding Gregorian catalogue formula supplies only the missing part.
 */
import { accentuateEnglish, englishPhoneticSyllabify } from './english-phonetic';
import { DEFAULT_DISCERNED_DISTANCE, DEFAULT_DISCERNED_PLACEMENT, DEFAULT_DISCERNED_RULE, DEFAULT_DISCERNED_STRESS, scoreSyllables, type DiscernedToneRule } from './creator';
import { describeStructure } from './lypsautierant-engine';
import { applyPsalmTone, gabcWithoutIntonation, splitGabcIntonation } from './psalmtone-wrapper';

const ACUTE = /[áéíóúýÁÉÍÓÚÝ]/;

export type DiscernedStress = 'none' | 'minor' | 'major';
export type DiscernedCadence = 'mediation' | 'ending' | 'flex';
export interface DiscernedSyllable {
  text: string;
  /** True when this syllable continues the preceding word. */
  join: boolean;
  /** True for a new word joined by punctuation rather than whitespace. */
  tight?: boolean;
  stress: DiscernedStress;
  /** GABC notes under this syllable, in a c4 clef. */
  notes: string;
  /** Stable word/syllable key used by the editor's stress overrides. */
  key?: string;
  /** Stable half-line/syllable key used for contextual stress corrections. */
  occurrenceKey?: string;
  /** The heuristic supplied this stress rather than the dictionary or user. */
  inferred?: boolean;
}
export interface DiscernedLine {
  syllables: DiscernedSyllable[];
  warnings: string[];
}
export interface DiscernedResult {
  gabc: string;
  warnings: string[];
  /** Phrase stresses supplied by the rhythmic heuristic, for human review. */
  inferences: string[];
  accented: string;
  accentsDerived: boolean;
  trace: { text: string; cadence: DiscernedCadence; inherited: boolean; syllables: DiscernedSyllable[]; warnings: string[] }[];
}

/** Words which can bear a secondary phrase accent more readily than glue words. */
const PRONOUNS = new Set('i you he she we they me him her us them who whom'.split(' '));
const RHYTHMIC = new Set('not no now then there here still yet all each both'.split(' '));
const POSSESSIVES = new Set('my your his her our their its'.split(' '));
const GLUE = new Set(('a an the and or but for nor so yet as at by from in into of off on onto per ' +
  'than to up upon with without am are be been being is was were do does did have has had may might ' +
  'must shall should can could will would').split(' '));

function plain(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z']/g, '');
}

/** Read the score syllabifier's ` -- ` convention into stable syllable records. */
function divided(line: string): DiscernedSyllable[] {
  const result: DiscernedSyllable[] = [];
  for (const token of line.trim().split(/\s+/)) {
    // Apostrophes and hyphens belong to a word only between letter runs;
    // a closing quotation mark such as the one in `príde.’` is punctuation,
    // not a one-character phantom word.
    const words = [...token.matchAll(/[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu)];
    // Verse numbers and other standalone directives are not sung and the
    // Gregorian renderer omits them. They must not become selectable phantom
    // syllables in the stress map.
    if (!words.length) continue;
    let cursor = 0;
    for (const [wordIndex, match] of words.entries()) {
      const word = match[0];
      const prefix = token.slice(cursor, match.index);
      const parts = englishPhoneticSyllabify(word);
      for (const [partIndex, part] of parts.entries()) {
        result.push({
          text: (partIndex === 0 ? prefix : '') + part,
          join: partIndex > 0,
          tight: wordIndex > 0 && partIndex === 0,
          stress: ACUTE.test(part) ? 'major' : 'none',
          notes: 'h',
        });
      }
      cursor = match.index + word.length;
    }
    result[result.length - 1].text += token.slice(cursor);
  }
  for (let first = 0; first < result.length;) {
    let last = first + 1;
    while (last < result.length && result[last].join) last++;
    const word = plain(result.slice(first, last).map(s => s.text).join(''));
    for (let i = first; i < last; i++) result[i].key = `${word}:${i - first}`;
    first = last;
  }
  const phrase = result.map(s => `${s.join ? '' : '-'}${plain(s.text)}`).join('').replace(/^-/, '').slice(0, 350) || 'line';
  for (let i = 0; i < result.length; i++) result[i].occurrenceKey = `${phrase}:${i}`;
  return result;
}

/** The complete word containing a syllable, used only to rank minor stresses. */
function wordAt(syllables: DiscernedSyllable[], at: number): string {
  let first = at;
  while (first > 0 && syllables[first].join) first--;
  let last = at + 1;
  while (last < syllables.length && syllables[last].join) last++;
  return plain(syllables.slice(first, last).map(s => s.text).join(''));
}

function minorSuitability(word: string, allowGlue: boolean): number {
  if (PRONOUNS.has(word)) return 40;
  if (RHYTHMIC.has(word)) return 40;
  if (POSSESSIVES.has(word)) return 15;
  if (GLUE.has(word)) return allowGlue ? 1 : 0;
  // An ordinary content word is at least as natural a secondary beat as a
  // pronoun. Proximity to the middle then decides between them: this keeps
  // the inferred beat rhythmic instead of dragging it beside the next major
  // stress merely because that syllable is “I” or “you”.
  return 40;
}

/**
 * Add one secondary stress inside a gap of three or more unstressed syllables.
 *
 * The psalter dictionary deliberately passes over function words.  Here that
 * is useful evidence, but not an absolute prohibition: personal pronouns can
 * bear a rhythmic secondary stress (the supplied example chooses "you"),
 * whereas an article, preposition, or auxiliary is a last resort.  A tie is
 * settled by proximity to the middle of the gap, then by the earlier word.
 */
function addMinorStresses(syllables: DiscernedSyllable[], policy: NonNullable<DiscernedToneRule['stress']> = DEFAULT_DISCERNED_STRESS): void {
  const majors = syllables.flatMap((s, i) => s.stress === 'major' ? [i] : []);
  for (let k = 1; k < majors.length; k++) {
    const left = majors[k - 1], right = majors[k];
    if (right - left - 1 <= policy.minorAfter) continue;
    const middle = (left + right) / 2;
    const candidates = [] as { at: number; suitability: number; distance: number }[];
    for (let at = left + 1; at < right; at++) {
      // A word receives a phrase stress on its own lexical syllable.  In
      // already-accentuated text an unaccented multisyllable word supplies no
      // trustworthy lexical position, so do not manufacture one inside it.
      if (syllables[at].join || syllables[at + 1]?.join) continue;
      candidates.push({ at, suitability: minorSuitability(wordAt(syllables, at), policy.allowGlue), distance: Math.abs(at - middle) });
    }
    candidates.sort((a, b) => policy.prefer === 'center'
      ? a.distance - b.distance || b.suitability - a.suitability || a.at - b.at
      : b.suitability - a.suitability || a.distance - b.distance || a.at - b.at);
    if (candidates[0] && candidates[0].suitability > 0) {
      syllables[candidates[0].at].stress = 'minor';
      syllables[candidates[0].at].inferred = true;
    }
  }
}

export function analyzeDiscernedLine(line: string, policy: NonNullable<DiscernedToneRule['stress']> = DEFAULT_DISCERNED_STRESS): DiscernedSyllable[] {
  const syllables = divided(line);
  for (const syllable of syllables) {
    const override = (syllable.occurrenceKey && policy.occurrences?.[syllable.occurrenceKey])
      || (syllable.key && policy.overrides?.[syllable.key]);
    if (override) syllable.stress = override;
  }
  // A real phrase made entirely of normally unaccented function words still
  // needs a cadence (“you who are and who were” occurs in the psalter). The
  // dictionary intentionally passes all of those words over; in that one
  // case the final syllable is the least surprising phrase stress and keeps
  // every conditional rule defined. Ordinary lines retain their dictionary
  // stresses unchanged.
  if (syllables.length && !syllables.some(s => s.stress === 'major')) {
    syllables[syllables.length - 1].stress = 'major';
    syllables[syllables.length - 1].inferred = true;
  }
  addMinorStresses(syllables, policy);
  return syllables;
}

function isMelodicStress(syllable: DiscernedSyllable | undefined, includeMinor: boolean): boolean {
  return !!syllable && (syllable.stress === 'major' || (includeMinor && syllable.stress === 'minor'));
}

function stresses(syllables: DiscernedSyllable[], includeMinor = false): number[] {
  return syllables.flatMap((s, i) => isMelodicStress(s, includeMinor) ? [i] : []);
}

function usesMinorAnchor(rule: DiscernedToneRule, cadence: DiscernedCadence): boolean {
  return cadence === 'flex' ? false : rule.minorAnchors?.[cadence] ?? false;
}

/** Apply the rules supplied for Tone 1, without filling in any missing tone. */
export function applyDiscernedTone1(
  line: string,
  cadence: DiscernedCadence,
  rule: DiscernedToneRule = DEFAULT_DISCERNED_RULE,
): DiscernedLine {
  const label = rule.kind === 'tone-7' ? 'Tone 7' : 'Tone 1';
  const syllables = analyzeDiscernedLine(line, rule.stress).map(s => ({ ...s, notes: rule.reciting }));
  const warnings: string[] = [];
  const accented = stresses(syllables, usesMinorAnchor(rule, cadence));
  const distance = rule.distance ?? DEFAULT_DISCERNED_DISTANCE;

  if (cadence === 'flex') {
    warnings.push(`${label} flex was not supplied; this flex remains on the reciting note ${rule.reciting}.`);
    return { syllables, warnings };
  }
  if (!accented.length) {
    warnings.push(`${label} ${cadence} needs a stress, but none was found; this line remains on ${rule.reciting}.`);
    return { syllables, warnings };
  }

  // A learned secondary anchor can carry a melodic stress note between major
  // stresses, but it must never replace the printed last stress of an ending.
  const last = cadence === 'ending'
    ? syllables.findLastIndex(s => s.stress === 'major')
    : accented.at(-1)!;
  if (cadence === 'ending') {
    // Earlier-to-later, the two syllables before the final stress are G, F;
    // the final stress and any syllables following it remain on D.
    if (last >= 2) {
      syllables[last - 2].notes = rule.ending.preparations[0];
      syllables[last - 1].notes = rule.ending.preparations[1];
    } else if (rule.shortLine === 'recite') {
      warnings.push(`${label} ending does not fit; the short line remains on ${rule.reciting}.`);
      return { syllables, warnings };
    } else {
      warnings.push(`${label} ending has fewer than two syllables before its final stress; only the notes that fit were used.`);
      if (last === 1) syllables[0].notes = rule.ending.preparations[1];
    }
    for (let i = last; i < syllables.length; i++) syllables[i].notes = rule.ending.final;
    return { syllables, warnings };
  }

  if (accented.length < 2) {
    if (rule.shortLine === 'recite') {
      warnings.push(`${label} mediation does not have two stresses; the short line remains on ${rule.reciting}.`);
      return { syllables, warnings };
    }
    syllables[last].notes = rule.mediation.return;
    if (rule.kind === 'tone-7' && rule.mediation.close) {
      for (let i = last + 1; i < syllables.length; i++) syllables[i].notes = rule.mediation.close;
    }
    warnings.push(`${label} mediation needs two stresses; only the final ${rule.mediation.return} could be placed.`);
    return { syllables, warnings };
  }
  const previous = accented.at(-2)!;
  const between = last - previous - 1;
  syllables[previous].notes = rule.mediation.previous;
  syllables[last].notes = rule.mediation.return;

  if (between === 1) {
    if (distance.oneGap === 'slur') syllables[previous].notes = rule.mediation.previous + rule.mediation.return;
    syllables[previous + 1].notes = rule.mediation.passing;
  } else if (between === 2) {
    const notes = distance.twoGap === 'return-passing'
      ? [rule.mediation.return, rule.mediation.passing]
      : [rule.mediation.passing, rule.mediation.return];
    syllables[previous + 1].notes = notes[0];
    syllables[previous + 2].notes = notes[1];
  } else if (between >= 3) {
    if (last === syllables.length - 1) {
      const [passingBefore, returnBefore] = distance.longFinal;
      if (last - passingBefore >= 0) syllables[last - passingBefore].notes = rule.mediation.passing;
      if (last - returnBefore >= 0) syllables[last - returnBefore].notes = rule.mediation.return;
    } else {
      if (last - distance.longNonfinal >= 0) syllables[last - distance.longNonfinal].notes = rule.mediation.passing;
    }
  } else {
    // Two adjacent stressed syllables have no place for the intervening G.
    // Preserve both stated anchor notes and report the compression.
    warnings.push(`${label} mediation has adjacent final stresses; both stress notes were kept without an intervening passing note.`);
  }
  if (rule.kind === 'tone-7' && rule.mediation.close) {
    for (let i = last + 1; i < syllables.length; i++) syllables[i].notes = rule.mediation.close;
  }
  return { syllables, warnings };
}

function applyDiscernedTone3(line: string, cadence: DiscernedCadence, rule: DiscernedToneRule): DiscernedLine | null {
  if (cadence === 'flex') return null;
  const syllables = analyzeDiscernedLine(line, rule.stress).map(s => ({ ...s, notes: rule.reciting }));
  const includeMinor = rule.minorAnchors?.[cadence] ?? false;
  const accented = stresses(syllables, includeMinor);
  const warnings: string[] = [];
  if (!accented.length) return { syllables, warnings: ['Tone 3 needs a stress, but none was found; the line remains on the reciting note.'] };
  const last = accented.at(-1)!;
  if (cadence === 'mediation') {
    if (last >= 2) syllables[last - 2].notes = rule.mediation.previous;
    if (last >= 1) syllables[last - 1].notes = rule.mediation.passing;
    syllables[last].notes = rule.mediation.return;
    if (last < 2) {
      if (rule.shortLine === 'recite') {
        for (const syllable of syllables) syllable.notes = rule.reciting;
        warnings.push('Tone 3 mediation does not fit; the short line remains on the reciting note.');
      } else warnings.push('Tone 3 mediation was compressed because fewer than two syllables precede the final stress.');
    }
    return { syllables, warnings };
  }

  const placement = rule.placement ?? DEFAULT_DISCERNED_PLACEMENT;
  const [near, far] = placement.preferredFromEnd;
  const secondLast = accented.at(-2);
  const fromEnd = secondLast === undefined ? 0 : syllables.length - secondLast;
  let start = secondLast !== undefined && (fromEnd === near || fromEnd === far || (fromEnd === placement.strongFromEnd && syllables[secondLast].stress === 'major'))
    ? secondLast : -1;
  if (start < 0) {
    const candidates = [syllables.length - far, syllables.length - near].filter(i => i >= 0 && i < last);
    candidates.sort((a, b) => Number(isMelodicStress(syllables[b], includeMinor)) - Number(isMelodicStress(syllables[a], includeMinor)) || a - b);
    start = candidates[0] ?? Math.max(0, last - 1);
  }
  const placed = new Map<number, string[]>();
  const place = (at: number, note: string) => {
    if (at < 0 || at >= syllables.length) return;
    const notes = placed.get(at) ?? [];
    if (notes.at(-1) !== note) notes.push(note);
    placed.set(at, notes);
  };
  place(start, rule.ending.preparations[0]);
  place(start + 1, rule.ending.preparations[1]);
  if (last > start + 1) place(last - 1, rule.mediation.previous);
  place(last, rule.mediation.passing);
  if (last === syllables.length - 1) place(last, rule.ending.final);
  for (let i = last + 1; i < syllables.length; i++) syllables[i].notes = rule.ending.final;
  for (const [at, notes] of placed) syllables[at].notes = notes.join('');
  return { syllables, warnings };
}

function applyDiscernedTone8(line: string, cadence: DiscernedCadence, rule: DiscernedToneRule): DiscernedLine | null {
  if (cadence !== 'ending') return null;
  const syllables = analyzeDiscernedLine(line, rule.stress).map(s => ({ ...s, notes: rule.reciting }));
  const includeMinor = rule.minorAnchors?.ending ?? false;
  const accented = stresses(syllables, includeMinor);
  const warnings: string[] = [];
  if (!accented.length) return { syllables, warnings: ['Tone 8 ending needs a stress, but none was found; the line remains on the reciting note.'] };
  const last = accented.at(-1)!;
  const placement = rule.placement ?? DEFAULT_DISCERNED_PLACEMENT;
  const [near, far] = placement.preferredFromEnd;
  const candidates = [syllables.length - far, syllables.length - near].filter(i => i >= 0 && i < syllables.length - 1);
  if (!candidates.length && rule.shortLine === 'recite') {
    return { syllables, warnings: ['Tone 8 ending does not fit; the short line remains on the reciting note.'] };
  }
  if (!candidates.length) warnings.push('Tone 8 ending is too short to begin fourth or fifth from the end; its final notes were compressed onto the syllables available.');
  else if (placement.avoidReturnStress && !candidates.some(i => !isMelodicStress(syllables[i + 1], includeMinor))) {
    warnings.push('Tone 8 cannot both begin fourth or fifth from the end and keep its return to C off a stress on this line; the fourth-from-last start was retained.');
  }
  // Prefer a stressed departure, but never put the following return to C on a stress.
  candidates.sort((a, b) => {
    const score = (i: number) => (placement.avoidReturnStress && !isMelodicStress(syllables[i + 1], includeMinor) ? 4 : 0)
      + (isMelodicStress(syllables[i], includeMinor) ? 2 : 0);
    return score(b) - score(a) || a - b;
  });
  const start = candidates[0] ?? Math.max(0, last - 1);
  // A bears a non-final last stress; when the stress is final, it may bear the closing G.
  syllables[last].notes = last === syllables.length - 1 ? rule.ending.final : rule.mediation.passing;
  for (let i = last + 1; i < syllables.length; i++) syllables[i].notes = rule.ending.final;
  // Place the fourth/fifth-from-last modulation after the post-accent close:
  // on lines whose only major stress is early, doing this in the opposite
  // order erased B-C altogether. If one of these syllables is itself the
  // final stress, keep both parts as a neume rather than dropping either.
  const place = (at: number, note: string) => {
    if (at >= syllables.length) return;
    syllables[at].notes = at === last ? note + syllables[at].notes : note;
  };
  place(start, rule.ending.preparations[0]);
  place(start + 1, rule.ending.preparations[1]);
  return { syllables, warnings };
}

/** Apply the conditional portion of a rule; null means use its Gregorian fallback. */
export function applyDiscernedLine(line: string, cadence: DiscernedCadence, rule: DiscernedToneRule): DiscernedLine | null {
  const useRule = rule.useRule ?? {
    mediation: ['tone-1', 'tone-3', 'tone-7'].includes(rule.kind),
    ending: ['tone-1', 'tone-3', 'tone-8'].includes(rule.kind),
  };
  if (cadence === 'flex' || !useRule[cadence]) return null;
  return (rule.kind === 'tone-1' || rule.kind === 'tone-7') ? applyDiscernedTone1(line, cadence, rule)
    : rule.kind === 'tone-3' ? applyDiscernedTone3(line, cadence, rule)
      : rule.kind === 'tone-8' ? applyDiscernedTone8(line, cadence, rule) : null;
}

function gabcLine(syllables: DiscernedSyllable[]): string {
  return syllables.map((s, i) => `${s.join || s.tight ? '' : i ? ' ' : ''}${s.text}(${s.notes}${i === syllables.length - 1 ? '.' : ''})`).join('');
}

/** Rebuild a half-line with invisible jgabc markers after every melodic anchor. */
function lineWithDiscernedStresses(syllables: DiscernedSyllable[], includeMinor: boolean): string {
  return syllables.map((syllable, i) => {
    // Remove printed acutes before calling jgabc: otherwise an explicit
    // correction to the stress map is silently undone when its parser reads
    // the original acute again. Stars are the sole musical anchor channel;
    // the original spelling is restored when gabcLine serializes the score.
    const plain = syllable.text.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
    const text = isMelodicStress(syllable, includeMinor)
      ? plain.replace(/([\p{L}\p{M}'’-]+)([^\p{L}\p{M}'’-]*)$/u, '$1*$2')
      : plain;
    return `${syllable.join || syllable.tight ? '' : i ? ' ' : ''}${text}`;
  }).join('');
}

/**
 * The vendored Gregorian engine throws when a fixed formula has more required
 * notes than a very short half-line has syllables. Compress such a cadence to
 * its tenor, last accent note, and close: the accented note and close share a
 * neume when the stress is final, otherwise the close occupies the trailing
 * syllables. This is the same musical information the full formula preserves
 * at its end, without inventing enough syllables to fit its preparations.
 */
function compressedFallback(
  line: string,
  formula: string,
  tenor: string,
  stressPolicy: DiscernedToneRule['stress'] = DEFAULT_DISCERNED_STRESS,
): DiscernedLine {
  const tokens = formula.trim().split(/\s+/);
  const clean = (token: string) => token.replace(/^'/, '').replace(/r/g, '').replace(/\.+$/, '');
  const accent = clean([...tokens].reverse().find(token => token.startsWith("'")) ?? tokens.at(-1) ?? tenor);
  const close = clean(tokens.at(-1) ?? tenor);
  const syllables = analyzeDiscernedLine(line, stressPolicy).map(s => ({ ...s, notes: tenor }));
  const last = syllables.findLastIndex(s => s.stress === 'major');
  if (last === syllables.length - 1) syllables[last].notes = accent === close ? close : accent + close;
  else {
    syllables[last].notes = accent;
    for (let i = last + 1; i < syllables.length; i++) syllables[i].notes = close;
  }
  return { syllables, warnings: ['The inherited Gregorian cadence was compressed to fit this unusually short half-line.'] };
}

/** Point a complete English psalm and serialize the chosen notes as GABC. */
export function pointDiscernedTone(text: string, rule: DiscernedToneRule = DEFAULT_DISCERNED_RULE, clef = 'c4'): DiscernedResult {
  const accentsDerived = !ACUTE.test(text);
  const accented = accentsDerived ? accentuateEnglish(text) : text;
  const warnings: string[] = [];
  const inferences: string[] = [];
  const trace: DiscernedResult['trace'] = [];
  const stanzas = describeStructure(accented);
  let firstSungColon = true;
  const score = stanzas.map(stanza => stanza.map(part => {
    if (part.role === 'divider') return '';
    const keepIntonation = firstSungColon;
    firstSungColon = false;
    const cadence: DiscernedCadence = part.role === 'first' ? 'mediation'
      : part.role === 'termination' ? 'ending' : 'flex';
    const applied = applyDiscernedLine(part.text, cadence, rule);
    const analyzed = applied?.syllables ?? analyzeDiscernedLine(part.text, rule.stress);
    const lineWarnings = applied?.warnings ?? [];
    trace.push({ text: part.text, cadence, inherited: !applied, syllables: analyzed, warnings: lineWarnings });
    if (applied) warnings.push(...lineWarnings.map(w => `${part.text}: ${w}`));
    // A human correction is already a decision, not an inference to review.
    const minor = analyzed.filter(s => applied && s.stress === 'minor' && s.inferred)
      .map(s => `“${s.text.replace(/[^\p{L}\p{M}'’-]/gu, '')}”`);
    if (minor.length) inferences.push(`${part.text}: inferred minor ${minor.length === 1 ? 'stress' : 'stresses'} on ${minor.join(', ')}.`);
    const marker = part.role === 'first' ? ' *(:)' : part.role === 'flex' ? ' †(;)' : ' (::)';
    if (applied) return gabcLine(applied.syllables) + marker;
    const cadenceFormula = cadence === 'mediation' ? rule.fallback.mediation : cadence === 'ending' ? rule.fallback.ending : rule.fallback.flex;
    const opening = splitGabcIntonation(rule.fallback.mediation, clef).intonation;
    const formula = keepIntonation
      ? [opening, gabcWithoutIntonation(cadenceFormula, clef)].filter(Boolean).join(' ')
      : gabcWithoutIntonation(cadenceFormula, clef);
    try {
      const sung = applyPsalmTone({
        text: lineWithDiscernedStresses(analyzed, usesMinorAnchor(rule, cadence)), gabc: formula, clef, lang: 'en', useBoldItalic: false,
        ...(keepIntonation ? { favor: 'intonation' } : {}),
      });
      const scored = scoreSyllables(sung);
      if (scored.length === analyzed.length) {
        scored.forEach((syllable, i) => { analyzed[i].notes = syllable.notes || rule.reciting; });
        return gabcLine(analyzed) + marker;
      } else {
        const warning = `The stress map divided this half-line into ${analyzed.length} syllables, but the Gregorian renderer sang ${scored.length}; review this line's preview.`;
        lineWarnings.push(warning);
        warnings.push(`${part.text}: ${warning}`);
      }
      return sung + marker;
    } catch {
      if (rule.shortLine === 'recite') {
        const recited = analyzeDiscernedLine(part.text, rule.stress).map(s => ({ ...s, notes: rule.reciting }));
        recited.forEach((syllable, i) => { if (analyzed[i]) analyzed[i].notes = syllable.notes; });
        warnings.push(`${part.text}: The inherited cadence does not fit; the short line remains on ${rule.reciting}.`);
        return gabcLine(recited) + marker;
      }
      const compressed = compressedFallback(part.text, formula, rule.reciting, rule.stress);
      compressed.syllables.forEach((syllable, i) => { if (analyzed[i]) analyzed[i].notes = syllable.notes; });
      warnings.push(...compressed.warnings.map(w => `${part.text}: ${w}`));
      return gabcLine(compressed.syllables) + marker;
    }
  }).filter(Boolean).join(' ')).join(' ');
  return {
    gabc: `(${clef}) ${score}`,
    warnings: [...new Set(warnings)],
    inferences: [...new Set(inferences)],
    accented,
    accentsDerived,
    trace,
  };
}

/**
 * Accepted pointings are executable specifications, not documentation. A
 * learned tone is valid only while its current deterministic rule sings every
 * one of them note-for-note.
 */
export function verifyDiscernedLessons(rule: DiscernedToneRule, clef = 'c4'): string[] {
  return (rule.lessons ?? []).flatMap(lesson => {
    const first = 'The Lórd is my líght * for yóu I lóng.';
    const text = lesson.cadence === 'ending'
      ? `The Lórd is my líght * ${lesson.text}`
      : lesson.intoned ? `${lesson.text} * for yóu I lóng.`
        : `${first}\n${lesson.text} * for yóu I lóng.`;
    const result = pointDiscernedTone(text, { ...rule, lessons: [] }, clef);
    const sung = result.trace.findLast(line => line.cadence === lesson.cadence && line.text === lesson.text);
    if (!sung) return [`The learned ${lesson.cadence} “${lesson.text}” is no longer found in the rule's output.`];
    const mismatch = sung.syllables.findIndex((s, i) => lesson.notes[i] !== s.notes);
    if (sung.syllables.length !== lesson.notes.length || mismatch >= 0) {
      const at = mismatch >= 0 ? sung.syllables[mismatch]?.text ?? `syllable ${mismatch + 1}` : 'its syllable division';
      const expected = mismatch >= 0 ? lesson.notes[mismatch] : `${lesson.notes.length} syllables`;
      const actual = mismatch >= 0 ? sung.syllables[mismatch]?.notes ?? 'nothing' : `${sung.syllables.length} syllables`;
      return [`The learned ${lesson.cadence} “${lesson.text}” no longer follows its pointing at “${at}”: expected ${expected}, now ${actual}.`];
    }
    return [];
  });
}

/** Backwards-compatible name for saved Tone 1 tests and callers. */
export const pointDiscernedTone1 = pointDiscernedTone;
