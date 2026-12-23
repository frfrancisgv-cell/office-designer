/** Br. Philip-Thomas's printed formulas, expressed as musical slots rather than rules.
 *
 * A slot is deliberately small: the engine decides which syllable occupies it
 * from the English stresses, while this file says what that syllable does.
 */
export type PhilipThomasToneId = '1' | '1-solemn' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | 'peregrinus';
export type PhilipThomasCadence = 'mediation' | 'termination' | 'flex';
export type PhilipThomasSlotKind = 'reciting' | 'accent' | 'preparatory' | 'underline' | 'slur' | 'trailing' | 'moving';
export type PhilipThomasDoxologyHalf = 'glory' | 'as';

export interface PhilipThomasSlot {
  kind: PhilipThomasSlotKind;
  note: string;
  /** An optional slot may be omitted when the line is short. */
  optional?: boolean;
  /** Accent slots absorb following syllables on the same note. */
  absorbs?: boolean;
}

export interface PhilipThomasTone {
  id: PhilipThomasToneId;
  reciting: string;
  mediation: PhilipThomasSlot[];
  termination: PhilipThomasSlot[];
  flex?: PhilipThomasSlot[];
  abruptMediation?: PhilipThomasSlot[];
  alternativeTermination?: PhilipThomasSlot[];
  /** Two moving notes follow an unbounded held span between two accents. */
  holdThroughMoving?: { mediation?: boolean; termination?: boolean };
  /** Number of accent slots in the formula, read from left to right. */
  accentCount: { mediation: number; termination: number };
}

/** Dominant hand-pointing of the two fixed English doxology half-lines in
 * the February 2024 book. Word names keep this independent of syllable
 * spelling (for example, whether every is split two or three ways). */
export const PHILIP_THOMAS_DOXOLOGY: Record<PhilipThomasToneId, Record<PhilipThomasDoxologyHalf, Record<'B' | 'I' | 'U', string[]>>> = {
  '1': { glory: { B: ['father', 'and', 'son'], I: [], U: [] }, as: { B: ['now', 'and', 'shall'], I: [], U: [] } },
  '1-solemn': { glory: { B: ['father', 'and', 'son'], I: [], U: [] }, as: { B: ['now', 'and', 'shall'], I: [], U: [] } },
  '2': { glory: { B: [], I: [], U: ['the'] }, as: { B: [], I: [], U: ['ever#last'] } },
  '3': { glory: { B: ['son'], I: ['the'], U: [] }, as: { B: ['shall'], I: ['ever'], U: [] } },
  '4': { glory: { B: ['son'], I: ['to', 'the'], U: [] }, as: { B: ['shall'], I: ['ever'], U: [] } },
  '5': { glory: { B: [], I: [], U: ['the'] }, as: { B: [], I: [], U: ['ever#last'] } },
  '6': { glory: { B: ['son'], I: ['to', 'the'], U: [] }, as: { B: ['shall'], I: ['ever'], U: [] } },
  '7': { glory: { B: ['father', 'and', 'son'], I: [], U: [] }, as: { B: ['now', 'and', 'shall'], I: [], U: [] } },
  '8': { glory: { B: [], I: [], U: ['the'] }, as: { B: [], I: [], U: ['ever#last'] } },
  peregrinus: { glory: { B: ['father', 'and', 'son'], I: [], U: [] }, as: { B: ['now', 'and', 'shall'], I: [], U: [] } },
};

const r = (note: string, optional = false): PhilipThomasSlot => ({ kind: 'reciting', note, optional });
const a = (note: string, optional = false): PhilipThomasSlot => ({ kind: 'accent', note, optional, absorbs: true });
const i = (note: string, optional = false): PhilipThomasSlot => ({ kind: 'preparatory', note, optional });
const u = (note: string): PhilipThomasSlot => ({ kind: 'underline', note });
const s = (note: string): PhilipThomasSlot => ({ kind: 'slur', note });
const t = (note: string, optional = false): PhilipThomasSlot => ({ kind: 'trailing', note, optional });
const m = (note: string): PhilipThomasSlot => ({ kind: 'moving', note });

export const PHILIP_THOMAS_TONES: Record<PhilipThomasToneId, PhilipThomasTone> = {
  '1': {
    id: '1', reciting: 'A4', accentCount: { mediation: 2, termination: 1 },
    mediation: [a('B♭4'), m('A4'), m('G4'), a('A4')], holdThroughMoving: { mediation: true },
    termination: [i('G4'), i('F4'), a('D4')], flex: [a('G4'), r('G4')],
  },
  '1-solemn': {
    id: '1-solemn', reciting: 'A4', accentCount: { mediation: 2, termination: 1 },
    mediation: [a('B♭4'), r('A4'), r('A4', true), i('G4'), r('A4', true), a('A4')],
    termination: [i('G4'), i('F4'), a('G4'), s('F4'), s('E4'), s('D4')],
  },
  '2': {
    id: '2', reciting: 'F4', accentCount: { mediation: 1, termination: 1 },
    mediation: [u('G4'), a('F4'), r('F4', true)],
    termination: [i('E4'), i('C4'), a('D4'), r('D4', true)], flex: [a('D4')],
  },
  '3': {
    id: '3', reciting: 'C5', accentCount: { mediation: 1, termination: 1 },
    mediation: [i('B4'), i('A4'), a('C5'), r('C5', true)],
    termination: [a('A4'), r('C5'), r('C5', true), i('B4'), i('A4')], flex: [a('A4')],
  },
  '4': {
    id: '4', reciting: 'A4', accentCount: { mediation: 1, termination: 1 },
    mediation: [i('G4'), i('A4'), a('B4'), r('A4', true), r('A4', true)],
    termination: [i('B4'), i('A4'), a('G4'), r('G4', true), i('F4'), i('E4')], flex: [a('G4')],
    abruptMediation: [i('G4'), i('A4'), a('B4')], alternativeTermination: [a('G4'), r('G4', true)],
  },
  '5': {
    id: '5', reciting: 'C5', accentCount: { mediation: 1, termination: 2 },
    mediation: [u('D5'), a('C5')],
    termination: [a('D5'), m('B4'), m('C5'), a('A4')], holdThroughMoving: { termination: true }, flex: [a('A4')],
  },
  '6': {
    id: '6', reciting: 'A4', accentCount: { mediation: 1, termination: 2 },
    mediation: [i('G4'), i('A4'), a('F4')],
    termination: [a('F4'), m('G4'), m('A4'), a('G4')], holdThroughMoving: { termination: true }, flex: [a('G4')],
  },
  '7': {
    id: '7', reciting: 'D5', accentCount: { mediation: 2, termination: 1 },
    mediation: [a('F5'), m('E5'), m('D5'), a('E5')], holdThroughMoving: { mediation: true },
    termination: [i('E5'), i('D5'), i('C5'), r('C5', true), i('B4'), a('D5')], flex: [a('C5')],
  },
  '8': {
    id: '8', reciting: 'C5', accentCount: { mediation: 1, termination: 1 },
    mediation: [u('D5'), a('C5')],
    // The 2025 sheet omits the accent glyph here; the 2024 book consistently
    // bolds the last stressed syllable, so retain that typographic fact.
    termination: [r('B4'), i('C5'), r('A4'), r('G4', true), a('G4')], flex: [a('A4')],
  },
  peregrinus: {
    id: 'peregrinus', reciting: 'A4', accentCount: { mediation: 2, termination: 1 },
    mediation: [a('B♭4'), r('A4'), r('A4', true), i('G4'), a('F4')],
    termination: [a('D4'), r('F4'), r('F4', true), i('E4'), i('D4')], flex: [a('G4')],
  },
};

/** The February 2024 presentation.  It is kept separate because this is a
 * musical revision, not merely a different typography convention. */
export const PHILIP_THOMAS_TONES_2024: Record<PhilipThomasToneId, PhilipThomasTone> = {
  '1': { ...PHILIP_THOMAS_TONES['1'],
    // The 2024 mediation has no preparatory G before its final accent.
    mediation: [a('B♭4'), m('A4'), m('G4'), a('A4')], holdThroughMoving: { mediation: true },
    termination: [i('G4'), i('F4'), a('G4'), t('G4', true)],
  },
  '1-solemn': { ...PHILIP_THOMAS_TONES['1-solemn'],
    termination: [i('G4'), i('F4'), a('G4'), s('F4'), s('E4'), s('D4')],
  },
  '2': { ...PHILIP_THOMAS_TONES['2'], mediation: [u('G4'), a('F4'), t('F4', true)] },
  '3': { ...PHILIP_THOMAS_TONES['3'],
    // b_ is the reciting note; only a is preparatory.  The final c is
    // trailing, not a held accent in the 2024 book.
    mediation: [i('A4'), a('C5'), t('C5', true)],
    termination: [i('B4'), i('A4'), a('C5')],
  },
  '4': { ...PHILIP_THOMAS_TONES['4'] },
  '5': { ...PHILIP_THOMAS_TONES['5'],
    mediation: [u('D5'), a('C5')],
    termination: [a('D5'), m('B4'), m('C5'), a('A4')], holdThroughMoving: { termination: true },
  },
  '6': { ...PHILIP_THOMAS_TONES['6'],
    // The 2024 termination has no italic run between its two accents.  The
    // first following note is held on the first accent, then the next note
    // is plain reciting before the final accent.
    termination: [a('F4'), m('G4'), m('A4'), a('G4')], holdThroughMoving: { termination: true },
  },
  '7': { ...PHILIP_THOMAS_TONES['7'],
    mediation: [a('F5'), m('E5'), m('D5'), a('E5')], holdThroughMoving: { mediation: true },
    // The two preparations are the syllables immediately before the final
    // accent (the printed formula does not reach back over a third syllable).
    termination: [i('B4'), i('C5'), a('D5')],
  },
  '8': { ...PHILIP_THOMAS_TONES['8'], mediation: [u('D5'), a('C5')],
    // In 2024 the two italic syllables precede two plain syllables; the
    // 2025 sheet's nearer-preparation layout is not the book layout.
    termination: [i('B4'), i('C5'), r('A4'), r('G4', true), a('G4')],
  },
  peregrinus: { ...PHILIP_THOMAS_TONES.peregrinus },
};

export function getPhilipThomasTone(id: PhilipThomasToneId): PhilipThomasTone {
  return PHILIP_THOMAS_TONES[id];
}

export function getPhilipThomasToneTable(year: '2024' | '2025' = '2025'): Record<PhilipThomasToneId, PhilipThomasTone> {
  return year === '2024' ? PHILIP_THOMAS_TONES_2024 : PHILIP_THOMAS_TONES;
}
