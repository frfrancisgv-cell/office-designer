import { englishPhoneticSyllabify, inferEnglishSecondaryStress, inferEnglishWordStress, isUnstressedWord, wordAccentIndex } from '../english-phonetic';
import { getPhilipThomasToneTable, PHILIP_THOMAS_DOXOLOGY, type PhilipThomasCadence, type PhilipThomasSlot, type PhilipThomasToneId } from './tones';

export interface PhilipThomasSyllable {
  text: string;
  join: boolean;
  mark: 'B' | 'I' | 'U' | '';
  slur?: boolean;
  note: string;
  role?: PhilipThomasPlacement['role'];
}

export interface PhilipThomasResult { syllables: PhilipThomasSyllable[]; warnings: string[]; }
export type PhilipThomasConvention = '2024' | '2025';
export interface PhilipThomasPlacement {
  role: 'reciting' | 'rising' | 'preparatory' | 'accent' | 'held' | 'trailing' | 'slur' | 'moving';
  note: string;
}

type Work = PhilipThomasSyllable & { stress: boolean; secondaryStress: boolean; word: string; wordStart: boolean };
const LETTER = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;

function parse(line: string, reciting: string): Work[] {
  const result: Work[] = [];
  for (const match of line.matchAll(LETTER)) {
    const word = match[0];
    const parts = englishPhoneticSyllabify(word);
    const explicit = wordAccentIndex(word);
    const inferred = explicit >= 0 ? null : inferEnglishWordStress(word, parts);
    const secondary = inferEnglishSecondaryStress(word, parts);
    parts.forEach((part, index) => result.push({
      text: part, join: index > 0, mark: '', note: reciting,
      stress: explicit >= 0 ? index === explicit : !!inferred?.[index],
      secondaryStress: !!secondary[index],
      word, wordStart: index === 0,
    }));
  }
  // Function words are useful as syllable carriers but are poor phrase accents.
  // Preserve explicit acutes; otherwise prefer the last lexical stress.
  return result;
}

function lexicalStress(syllable: Work): boolean {
  return syllable.stress && !isUnstressedWord(syllable.word);
}

function stressPositions(syllables: Work[]): number[] {
  const all = syllables.map((s, i) => s.stress ? i : -1).filter(i => i >= 0);
  const lexical = syllables.map((s, i) => lexicalStress(s) ? i : -1).filter(i => i >= 0);
  if (!lexical.length) return all;
  // A cadence may legitimately finish on a normally weak word ("I shall
  // not want", "to the Lord"). Keep a final inferred word stress when it is
  // later than the last content stress; otherwise the formula would put its
  // final accent two syllables early and rely on typographic absorption.
  const lastAll = all.at(-1);
  return lastAll !== undefined && lastAll > lexical.at(-1)! ? [...lexical, lastAll] : lexical;
}

function setMark(s: Work, mark: Work['mark'], note: string, slur = false): void {
  s.mark = mark; s.note = note; if (slur) s.slur = true;
}

function markFor(role: PhilipThomasPlacement['role'], convention: PhilipThomasConvention, cadence: PhilipThomasCadence): Work['mark'] {
  if (cadence === 'flex') return role === 'reciting' ? '' : 'I';
  if (role === 'accent' || role === 'held') return 'B';
  if (role === 'moving') return convention === '2024' ? '' : 'B';
  if (role === 'rising') return 'U';
  if (role === 'preparatory') return 'I';
  return '';
}

const OBJECT_PRONOUNS = new Set(['you', 'me', 'him', 'her', 'us', 'them', 'it']);
const PREPOSITIONS = new Set(['to', 'in', 'with', 'like', 'for', 'on', 'from', 'upon', 'before', 'of']);

function isPrepositionalObject(syllables: Work[], index: number): boolean {
  return OBJECT_PRONOUNS.has(syllables[index]?.word.toLowerCase() ?? '')
    && PREPOSITIONS.has(syllables[index - 1]?.word.toLowerCase() ?? '');
}

function finalWordAccent(syllables: Work[]): number {
  const lastWord = syllables.at(-1)?.word;
  if (!lastWord) return syllables.length - 1;
  const indexes = syllables.map((s, i) => s.word === lastWord ? i : -1).filter(i => i >= 0);
  if (isPrepositionalObject(syllables, indexes.at(-1)!)) {
    return indexes.at(-1)!;
  }
  // «his faithful one»: a final «one» after its adjective is as weak as a
  // pronoun (Ps 4, 2025: «*for his* **faith**ful one»).
  const weakOne = lastWord.toLowerCase() === 'one' && indexes[0] > 0 && !PREPOSITIONS.has(syllables[indexes[0] - 1]?.word.toLowerCase() ?? '')
    && !/^(the|a|this|that|holy)$/i.test(syllables[indexes[0] - 1]?.word ?? '');
  if (OBJECT_PRONOUNS.has(lastWord.toLowerCase()) || weakOne) {
    const before = syllables.slice(0, indexes.at(-1)!).findLastIndex(s => s.stress || s.secondaryStress);
    return before >= 0 ? before : indexes.at(-1)!;
  }
  return indexes.findLast(i => syllables[i].stress) ?? indexes.at(-1)!;
}

/**
 * Where a fixed place for an inner accent falls inside a longer word, on a
 * syllable that word does not stress, the word's own stressed syllable before
 * it: «gene**ra**tions will call *me*», not «genera**tions**». His pages set a
 * bold on a small word in that place («rejoice **as** they take»), never on the
 * weak syllable of a longer one.
 */
function onWordStress(syllables: Work[], at: number): number {
  if (!syllables[at] || syllables[at].stress || syllables[at].secondaryStress) return at;
  let start = at;
  while (start > 0 && !syllables[start].wordStart) start--;
  for (let i = at - 1; i >= start; i--) if (syllables[i].stress) return i;
  return at;
}

function lastStressBefore(syllables: Work[], before: number): number | undefined {
  const stressablePronouns = new Set(['you', 'him', 'me']);
  return syllables.slice(0, before).map((s, i) => s.stress || s.secondaryStress
    || (s.wordStart && stressablePronouns.has(s.word.toLowerCase())) ? i : -1).filter(i => i >= 0).at(-1);
}

function movedItalicIndex(syllables: Work[], final: number): number {
  const finalWord = syllables[final]?.word;
  const finalIndexes = syllables.map((s, i) => s.word === finalWord ? i : -1).filter(i => i >= 0);
  if (finalIndexes.length === 1) {
    const previousWord = syllables[final - 1]?.word.toLowerCase().replace(/[’']/g, '');
    const twoBefore = syllables[final - 2];
    const determiner = new Set(['the', 'his', 'my', 'your', 'our', 'their', 'her', 'its']);
    if (isPrepositionalObject(syllables, final) && twoBefore?.stress) {
      return final - 2;
    }
    const previousIsSubjectI = syllables[final - 1]?.word.toLowerCase() === 'i';
    if (determiner.has(previousWord ?? '') || (twoBefore?.stress && !syllables[final - 1]?.stress && !previousIsSubjectI)) return final - 2;
  }
  return final - 1;
}

function doxologyHalf(line: string): 'glory' | 'as' | 'holy' | 'end' | null {
  if (/^Glory\s+be\s+to\s+the\s+Father/i.test(line)) return 'glory';
  if (/^As\s+it\s+was\s+in\s+the\s+beginning/i.test(line)) return 'as';
  if (/^and\s+to\s+the\s+Holy\s+Spirit/i.test(line)) return 'holy';
  if (/^world\s+without\s+end/i.test(line)) return 'end';
  return null;
}

function applyDoxologyMarks(syllables: Work[], tone: PhilipThomasToneId, line: string, convention: PhilipThomasConvention): boolean {
  const half = doxologyHalf(line);
  if (!half) return false;
  if (convention === '2025' && (tone === '1' || tone === '7')) {
    syllables.forEach(s => { s.mark = ''; });
    const markWord = (word: string, mark: Work['mark']) => {
      const parts = syllables.filter(s => s.word.toLowerCase() === word);
      // An accent goes on the syllable the word stresses: «**Fath**er», «**Spi**rit».
      const target = mark === 'B' ? parts.findLast(s => s.stress) ?? parts.at(-1) : parts.at(-1);
      if (target) target.mark = mark;
    };
    const markWhole = (word: string, mark: Work['mark']) => syllables.filter(s => s.word.toLowerCase() === word).forEach(s => { s.mark = mark; });
    if (half === 'glory') { markWord('father', 'B'); markWord('to', 'I'); markWord('son', 'B'); }
    else if (half === 'as') { markWord('now', 'B'); markWord('ever', 'I'); markWord('shall', 'B'); }
    else if (half === 'holy') {
      if (tone === '7') { markWord('to', 'I'); markWord('the', 'I'); }
      const holyParts = syllables.filter(s => s.word.toLowerCase() === 'holy');
      if (tone === '7' && holyParts.length > 1) { holyParts[0].mark = 'B'; holyParts[1].mark = 'I'; }
      else holyParts.forEach(s => { s.mark = 'I'; });
      markWord('spirit', 'B');
    } else if (half === 'end') {
      if (tone === '7') { markWhole('without', 'I'); markWord('end', 'B'); }
      else markWord('end', 'I');
      // «*A***men**»
      markWhole('amen', 'I');
      const amen = syllables.findLast(s => s.word.toLowerCase() === 'amen');
      if (amen) amen.mark = 'B';
    }
    return true;
  }
  if (half === 'holy' || half === 'end') return false;
  const table = PHILIP_THOMAS_DOXOLOGY[tone][half];
  syllables.forEach(s => { s.mark = ''; });
  const words = new Map<string, number[][]>();
  syllables.forEach((s, i) => {
    const word = s.word.toLowerCase().replace(/[’']/g, '').replace(/[.,;:!?]+$/, '');
    const groups = words.get(word) ?? [];
    if (s.wordStart || !groups.length) groups.push([]);
    groups.at(-1)!.push(i); words.set(word, groups);
  });
  (['B', 'I', 'U'] as const).forEach(mark => table[mark].forEach(targetWord => {
    const lastOnly = targetWord.endsWith('#last');
    const word = lastOnly ? targetWord.slice(0, -5) : targetWord;
    const indexes = words.get(word)?.at(-1) ?? [];
    // Repeated function words in the fixed text point at the final one
    // (the cadence word), e.g. the second “the” in “to the Son”.
    const target = mark === 'B' ? [indexes.findLast(i => syllables[i].stress) ?? indexes.at(-1)]
      : lastOnly ? [indexes.at(-1)] : indexes;
    target.filter((i): i is number => i !== undefined).forEach(i => { syllables[i].mark = mark; });
  }));
  return true;
}

/** Place musical roles first. Typography is deliberately a separate pass. */
function placeSlots(syllables: Work[], slots: PhilipThomasSlot[], accentPositions: number[], warnings: string[], holdThroughMoving = false, convention: PhilipThomasConvention = '2025'): PhilipThomasPlacement[] {
  const accents = slots.filter(s => s.kind === 'accent');
  const roles: PhilipThomasPlacement[] = syllables.map(s => ({ role: 'reciting', note: s.note }));
  const targets = accentPositions.slice(-accents.length);
  const accentAt = new Map<number, number>();
  accents.forEach((slot, i) => { const at = targets[i]; if (at !== undefined) { accentAt.set(slots.indexOf(slot), at); roles[at] = { role: 'accent', note: slot.note }; } });
  const assign = (at: number, slot: PhilipThomasSlot) => {
    if (at < 0 || at >= syllables.length) return false;
    const previous = roles.slice(0, at).findLast(r => r.role === 'accent');
    const role = slot.kind === 'underline' ? 'rising' : slot.kind === 'preparatory' ? 'preparatory' : slot.kind === 'slur' ? 'slur' : slot.kind === 'moving' ? (convention === '2025' ? 'preparatory' : 'moving') : slot.kind === 'trailing' ? (previous?.note === slot.note ? 'held' : 'trailing') : (previous?.note === slot.note ? 'held' : 'reciting');
    roles[at] = { role, note: slot.note }; return true;
  };
  const firstTarget = targets[0] ?? syllables.length - 1;
  for (let si = slots.findIndex(s => s.kind === 'accent') - 1, at = firstTarget - 1; si >= 0; si--) {
    const slot = slots[si]; if (slot.optional && at < 0) continue;
    if (!assign(at--, slot) && !slot.optional) warnings.push('cadence is shorter than its printed preparation');
  }
  for (let ai = 0; ai < accents.length - 1; ai++) {
    const left = accentAt.get(slots.indexOf(accents[ai]))!;
    const right = accentAt.get(slots.indexOf(accents[ai + 1]))!;
    if (holdThroughMoving) {
      const moving = slots.slice(slots.indexOf(accents[ai]) + 1, slots.indexOf(accents[ai + 1])).filter(s => s.kind === 'moving');
      const firstMoving = right - moving.length;
      for (let p = left + 1; p < firstMoving; p++) roles[p] = { role: 'held', note: accents[ai].note };
      moving.forEach((slot, i) => assign(firstMoving + i, slot));
      continue;
    }
    let at = left + 1;
    for (let si = slots.indexOf(accents[ai]) + 1; si < slots.indexOf(accents[ai + 1]); si++) {
      const slot = slots[si]; if (slot.optional && at >= right) continue;
      if (at < right) assign(at++, slot);
    }
  }
  const lastSlot = slots.findLastIndex(s => s.kind === 'accent');
  let at = accentAt.get(lastSlot)! + 1;
  for (let si = lastSlot + 1; si < slots.length; si++) {
    const slot = slots[si]; if (slot.optional && at >= syllables.length) continue;
    if (at < syllables.length) assign(at++, slot);
  }
  return roles;
}

/** 2025: the syllables a psalm's first half-line underlines for its
 * intonation (Daniel 3 tone 3 «_Bless _the», Ps 4 tone 6 «_O _God», Ps 119
 * tone 2 «_Bless-ed»). Tones 1, 5, 7 and 8 print none in the 2025 pages seen. */
const INTONATION_2025: Partial<Record<PhilipThomasToneId, number>> = { '2': 1, '3': 2, '6': 2 };

export function pointPhilipThomas(halfLine: string, cadence: PhilipThomasCadence, tone: PhilipThomasToneId, options: { tones?: '2024' | '2025'; convention?: PhilipThomasConvention; intonation?: boolean } = {}): PhilipThomasResult {
  const formula = getPhilipThomasToneTable(options.tones ?? '2025')[tone];
  const convention = options.convention ?? '2025';
  const syllables = parse(halfLine.replace(/[＊*†]+\s*$/, ''), formula.reciting);
  const warnings: string[] = [];
  if (!syllables.length) return { syllables: [], warnings: ['half-line has no sung syllables'] };
  const positions = stressPositions(syllables);
  if (cadence === 'flex') {
    const slots = formula.flex ?? [{ kind: 'reciting', note: formula.reciting } as PhilipThomasSlot];
    const roles = placeSlots(syllables, slots, positions, warnings);
    roles.forEach((role, i) => { syllables[i].role = role.role; setMark(syllables[i], markFor(role.role, convention, cadence), role.note, role.role === 'slur'); });
    const accent = convention === '2025' ? finalWordAccent(syllables) : (positions.at(-1) ?? syllables.length - 1);
    if (convention === '2025') syllables.forEach(s => { s.mark = ''; });
    for (let i = accent; i < syllables.length; i++) setMark(syllables[i], 'I', roles[i].note);
  } else {
    const slots = formula[cadence];
    const count = formula.accentCount[cadence];
    let selected = positions.slice(-Math.max(count, 1));
    const final = convention === '2025' && !(cadence === 'mediation' && (tone === '1' || tone === '7'))
      ? finalWordAccent(syllables) : (positions.at(-1) ?? syllables.length - 1);
    if (convention === '2025' && (tone === '1' || tone === '7')) {
      const italic = movedItalicIndex(syllables, final);
      const inner = lastStressBefore(syllables, italic - 1);
      if (count === 2 && inner !== undefined) selected = [inner, final];
    } else if (convention === '2024' && (tone === '1' || tone === '7' || (formula.holdThroughMoving?.[cadence] && count === 2))) {
      const inner = positions.slice(0, -1).findLast(p => final - p >= 3);
      if (count === 2 && inner !== undefined) selected = [inner, final];
    } else if (formula.holdThroughMoving?.[cadence] && count === 2) {
      selected = [positions.slice(0, -1).at(-1) ?? final, final];
    }
    if (convention === '2025' && count === 1) selected = [final];
    if (positions.length < count) warnings.push(`needed ${count} stresses, found ${positions.length}`);
    const roles = placeSlots(syllables, slots, selected, warnings, formula.holdThroughMoving?.[cadence] ?? false, convention);
    if (convention === '2024' && cadence === 'termination' && tone === '8') {
      const finalAccent = roles.findLastIndex(role => role.role === 'accent');
      if (finalAccent >= 0) {
        for (let i = 0; i < finalAccent; i++) if (roles[i].role === 'preparatory') roles[i] = { role: 'reciting', note: formula.reciting };
        // Normally the two italic notes sit at -3 and -2. When -2 is itself
        // stressed, the book gives that stress the A note and keeps the
        // optional G before the final G: the two italic notes move back one
        // syllable, leaving two plain syllables before the accent.
        const first = Math.max(0, finalAccent - (syllables[finalAccent - 2]?.stress ? 4 : 3));
        if (first < finalAccent) roles[first] = { role: 'preparatory', note: 'B4' };
        if (first + 1 < finalAccent) roles[first + 1] = { role: 'preparatory', note: 'C5' };
      }
    }
    roles.forEach((role, i) => { syllables[i].role = role.role; setMark(syllables[i], markFor(role.role, convention, cadence), role.note, role.role === 'slur'); });
    // The 2024 book never carries bold through the last accent.  A same-note
    // trailing slot is musically held, but typographically plain once the
    // final accent has passed (it remains bold when it lies between accents).
    if (convention === '2024') {
      const finalAccent = roles.findLastIndex(role => role.role === 'accent');
      if (finalAccent >= 0) {
        for (let i = finalAccent + 1; i < syllables.length; i++) {
          if (roles[i].role === 'held' || roles[i].role === 'trailing') syllables[i].mark = '';
        }
      }
    }
    if (convention === '2024' && cadence === 'mediation' && ['2', '5', '8'].includes(tone)) {
      syllables.forEach(s => { if (s.mark === 'B') s.mark = ''; });
    }
    if (convention === '2024' && applyDoxologyMarks(syllables, tone, halfLine, convention)) {
      // The doxology is a fixed hand-pointed text, so its marks supersede
      // stress-derived cadence placement.
    }

    if (convention === '2025') {
      const finalAccent = finalWordAccent(syllables);
      if (cadence === 'mediation' && (tone === '2' || tone === '5' || tone === '8')) {
        syllables.forEach(s => { if (s.mark === 'B') s.mark = ''; });
      }
      if ((tone === '1' || tone === '7') && cadence === 'mediation') {
        syllables.forEach(s => { s.mark = ''; });
        const italic = movedItalicIndex(syllables, finalAccent);
        if (syllables[italic]) syllables[italic].mark = 'I';
        if (italic === finalAccent - 2 && syllables[finalAccent - 1]) syllables[finalAccent - 1].mark = '';
        const stressablePronouns = new Set(['you', 'him', 'me']);
        const contextuallyStressablePronoun = (s: Work, i: number) => s.wordStart
          && s.word.toLowerCase() === 'you'
          && ['for', 'remember'].includes(syllables[i - 1]?.word.toLowerCase() ?? '');
        const innerCandidates = syllables.map((s, i) => {
          const pronoun = OBJECT_PRONOUNS.has(s.word.toLowerCase());
          return (lexicalStress(s) || s.secondaryStress) && !pronoun
            || contextuallyStressablePronoun(s, i) ? i : -1;
        }).filter(i => i >= 0);
        const secondaryInner = innerCandidates.filter(p => p < italic - 1 && syllables[p].secondaryStress);
        let inner = secondaryInner.at(-1) ?? innerCandidates.filter(p => p < italic - 1).at(-1);
        const contextualPronoun = innerCandidates.filter(i => contextuallyStressablePronoun(syllables[i], i) && i < italic).at(-1);
        if (contextualPronoun !== undefined) inner = contextualPronoun;
        if (inner !== undefined && inner >= 0 && ['my', 'for'].includes(syllables[inner].word.toLowerCase())) {
          inner = innerCandidates.filter(p => p < inner!).at(-1);
        }
        if (inner !== undefined && inner >= 0 && syllables[inner].word.toLowerCase() === 'my' && syllables[inner + 1]?.stress) inner++;
        if (inner !== undefined && inner >= 0 && syllables[inner]?.word.toLowerCase() === 'mem') {
          const you = syllables.slice(0, inner).findLastIndex(s => s.word.toLowerCase() === 'you');
          if (you >= 0) inner = you;
        }
        if (inner !== undefined && inner >= 0 && !syllables[inner].stress && !syllables[inner].secondaryStress
          && !stressablePronouns.has(syllables[inner].word.toLowerCase())) inner = innerCandidates.filter(p => p < inner!).at(-1);
        inner ??= italic - 2;
        if (inner !== undefined && inner >= 0) syllables[inner].mark = 'B';
        if (syllables[finalAccent]) syllables[finalAccent].mark = 'B';
      }
      if (tone === '5' && cadence === 'termination') {
        syllables.forEach(s => { s.mark = ''; });
        if (syllables[finalAccent]) syllables[finalAccent].mark = 'B';
        if (syllables[finalAccent - 1]) syllables[finalAccent - 1].mark = 'I';
        const d = onWordStress(syllables, [finalAccent - 3, finalAccent - 4].find(i => i >= 0 && syllables[i].stress) ?? finalAccent - 4);
        if (syllables[d]) syllables[d].mark = 'B';
      }
      if (tone === '7' && cadence === 'termination') {
        syllables.forEach(s => { s.mark = ''; });
        if (syllables[finalAccent]) syllables[finalAccent].mark = 'B';
        const b = finalAccent - 1;
        if (syllables[b]) syllables[b].mark = 'I';
        const cNormal = finalAccent - 2;
        const c = onWordStress(syllables, syllables[finalAccent - 3]?.stress ? finalAccent - 3 : cNormal);
        if (syllables[c]) syllables[c].mark = 'B';
        for (let p = c + 1; p <= cNormal; p++) syllables[p].mark = '';
        if (syllables[c - 1]) syllables[c - 1].mark = 'I';
        if (syllables[c - 2]) syllables[c - 2].mark = 'I';
      }
      if (tone === '3' && cadence === 'termination') {
        // 2025 (Daniel 3): the final accent unmarked, italic just before it,
        // one plain syllable, then the bold accent on the last stress before
        // that: «Stars of **heav**en, bless *the* Lord.»
        syllables.forEach(s => { s.mark = ''; });
        if (syllables[finalAccent - 1]) syllables[finalAccent - 1].mark = 'I';
        const bold = syllables.slice(0, Math.max(0, finalAccent - 2)).findLastIndex(s => lexicalStress(s) || s.secondaryStress);
        const at = bold >= 0 ? bold : finalAccent - 3;
        if (syllables[at]) syllables[at].mark = 'B';
      }
      if (tone === '6' && cadence === 'termination') {
        // 2025 (Ps 4): one bold inner accent, as in tones 1 and 7, then
        // reciting, the two italic moving notes, and the bold final accent:
        // «for you alone, O LORD, **make** me *dwell in* **safe**ty.»
        syllables.forEach(s => { s.mark = ''; });
        if (syllables[finalAccent]) syllables[finalAccent].mark = 'B';
        if (syllables[finalAccent - 1]) syllables[finalAccent - 1].mark = 'I';
        if (syllables[finalAccent - 2]) syllables[finalAccent - 2].mark = 'I';
        const inner = syllables.slice(0, Math.max(0, finalAccent - 2)).findLastIndex(s => lexicalStress(s) || s.secondaryStress);
        const at = inner >= 0 ? inner : finalAccent - 4;
        if (syllables[at]) syllables[at].mark = 'B';
      }
      if (tone === '8' && cadence === 'termination') {
        syllables.forEach(s => { s.mark = ''; });
        const twoBeforeEnd = syllables.length - 2;
        const forcedStress = new Set(['their', 'he', 'hum', 'can']);
        const second = syllables[twoBeforeEnd]?.stress || forcedStress.has(syllables[twoBeforeEnd]?.word.toLowerCase() ?? '')
          ? twoBeforeEnd : twoBeforeEnd - 1;
        const first = second - 2;
        if (syllables[first]) syllables[first].mark = 'I';
        if (syllables[second]) syllables[second].mark = 'I';
        // The 2025 sheet accepts a whole-word italic on “ever”.
        if (syllables[second]?.word.toLowerCase() === 'ever') syllables.filter(s => s.word === 'ever').forEach(s => s.mark = 'I');
      }
      if (applyDoxologyMarks(syllables, tone, halfLine, convention)) {
        // Fixed 2025 doxology marks supersede stress-derived placement.
      }
      const finalMark = finalWordAccent(syllables);
      for (let i = finalMark + 1; i < syllables.length; i++) syllables[i].mark = '';
      const intone = options.intonation && cadence === 'mediation' ? INTONATION_2025[tone] ?? 0 : 0;
      for (let i = 0; i < intone && i < syllables.length; i++) if (!syllables[i].mark) syllables[i].mark = 'U';
    }
  }
  return { syllables: syllables.map(({ stress: _stress, secondaryStress: _secondaryStress, word: _word, wordStart: _wordStart, ...s }) => s), warnings };
}
