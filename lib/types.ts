import type { CreatedTone } from './psalm-tones/creator';
export type BlockType = 
  | 'heading' 
  | 'subheading'
  | 'psalm-title'
  | 'rubric' 
  | 'text' 
  | 'versicle'
  | 'reading'
  | 'responsory'
  | 'intercessions'
  | 'prayer'
  | 'psalm'
  /** A psalm's first verse, or in Latin its first two, with the notes. */
  | 'first-verse'
  | 'psalm-prayer' 
  | 'antiphon' 
  | 'invitatory-antiphon'
  | 'hymn'
  | 'page-break';

/** A hymn's rhymed English, verse by verse, and its score with those words under the notes. */
export interface HymnEnglish { text: string; score?: string }

/** `read`, a plain translation; `rhymed`, the rhymed one; `sung`, that one under the notes. */
export type HymnEnglishMode = 'read' | 'rhymed' | 'sung';

/** A block's text in the office's other language. */
export interface SecondText {
  content: string;
  lang: 'en' | 'la';
  layout: 'side-by-side' | 'stacked';
  /** It stands at the left, or above, rather than after. */
  first?: boolean;
  /** What belongs to this text while it is the block's own, kept for when it is again. */
  own?: Partial<Block>;
}

/** A single GABC candidate from OCO / gregobase for user selection */
export interface GabcCandidate {
  incipit: string;
  text?: string;
  gabc: string;
  mode?: string;
  office?: string;
  occasion?: string;
  source: 'OCO' | 'gregobase';
  gbId?: number;
  place?: string;
  hymnEnglish?: HymnEnglish;
  /** The row's other copy of its score (the index's own or GregoBase's), where their words differ. */
  otherGabc?: string;
}

export interface Block {
  /** Complete Latin hymn, even when the score notates only its first stanza. */
  fullHymnText?: string;
  /** The rhymed English of the hymn whose score this is. */
  hymnEnglish?: HymnEnglish;
  /** Which of its Englishes the hymn is in, and what it was before (`setHymnEnglish`). */
  hymnEnglishMode?: HymnEnglishMode;
  hymnPlain?: { content: string; gabcScore?: string; fullHymnText?: string; printTranslation?: boolean };
  /** The same text in the office's other language, beside or under it. */
  second?: SecondText;
  /** The same, not printed now: chosen again in the block's Languages. */
  setAside?: SecondText;
  /** An antiphon after its psalm is printed as words alone: these, where they were changed by hand. */
  repeatText?: string;
  /** Whether an antiphon after its psalm has its notes again, where not as the Page menu says. */
  repeatNotes?: boolean;
  id: string;
  type: BlockType;
  content: string;
  musicDataUri?: string;
  gabcScore?: string;
  /** Include accompanying translation below the chant; defaults to true. */
  printTranslation?: boolean;
  gabcCandidates?: GabcCandidate[]; // Multiple OCO options; user picks one
  place?: string | null;
  /** Psalm number parsed from iBreviary rubric (e.g. 117, "119.1-8") */
  psalmNumber?: number | string;
  /** Gregorian tone detected from the preceding antiphon (e.g. "8.", "Custom") */
  psalmTone?: string;
  /** Visual examples and derived formula travel with saved/shared offices. */
  createdTone?: CreatedTone;
  /** Tone variant/termination code (e.g. "G", "G*", "D") */
  psalmVariant?: string;
  /**
   * Where `psalmTone` came from: `'oco'` when the antiphon over this psalm
   * recorded a mode the table in `lib/psalm-tones/mode-map.ts` could read,
   * `'default'` when it did not and the psalter schema's own tone stood. The
   * user has accepted a plausible fallback for the *tone*, so the difference
   * is recorded rather than hidden — a fallback nobody can count is a fallback
   * nobody notices growing.
   */
  toneSource?: 'oco' | 'default';
  /**
   * Sing the tone's solemn mediant rather than its simple one. Traditional
   * for the Gospel canticles, which is why it defaults on for them — but it
   * changes the chant, so it is stored and shown rather than inferred at the
   * moment of pointing.
   */
  solemnTone?: boolean;
  /** Optional custom GABC string for mediant formula (e.g. "g h jr 'k jr j.") */
  customMediant?: string;
  /** Optional custom GABC string for termination formula (e.g. "jr i j 'h gr g.") */
  customTermination?: string;
  /** Clean unpointed source text baseline before pointing was applied */
  originalContent?: string;
  /** Original iBreviary text before lypsautierant stressed text was loaded */
  ibreviaryContent?: string;
  /** Language for pointing engine ('en' | 'la') */
  lang?: 'en' | 'la';
  /** Lypsautierant mode family ('modes'|'french'|'english'|'gregorian') */
  lypsautierantFamily?: string;
  /** Lypsautierant mode name ('one'|'two'|...|'peregrinus') */
  lypsautierantMode?: string;
  /** Lypsautierant termination variation ('a'|'b'|'a_prime'|...) */
  lypsautierantVariation?: string;
  /**
   * The accented text the english/gregorian lypsautierant tones are pointed
   * from, one hemistich per line.
   *
   * It has to be kept apart from `content` and `originalContent`. `content` is
   * pointed HTML with the mark glyphs in it as real text nodes, and
   * `originalContent` may only ever hold unpointed text — so hand-corrections
   * to the accents had nowhere to live and were thrown away on every
   * re-point. This is where they live.
   */
  lypsautierantAccents?: string;
  /** True while `lypsautierantAccents` is what the stress dictionary guessed. */
  lypsautierantAccentsDerived?: boolean;
}



export type PaperSize = 'Letter' | 'HalfLetter' | 'Trade6x9' | 'RoyalOctavo' | 'A4' | 'A5' | 'Custom';

export type BookFont =
  | 'EB Garamond' | 'Adobe Caslon Pro' | 'Adobe Jenson Pro' | 'Charis SIL'
  | 'Berenis ADF Pro' | 'Latin Modern Roman' | 'Inter';

export interface OfficeMargins { top: number; bottom: number; inner: number; outer: number }

/** Read through lib/office-settings.ts: an office shared earlier lacks what was added since. */
export interface OfficeSettings {
  paperSize: PaperSize;
  /** The page of a `Custom` paper. */
  paperWidthIn?: number;
  paperHeightIn?: number;
  /** Unset: the paper's own margins. */
  marginsIn?: OfficeMargins;
  /** Inner and outer margins change sides from page to page, as in a bound book. */
  twoSide?: boolean;
  /** Two-sided: the side page 1 is on. */
  firstPage?: 'left' | 'right';
  baseFontSize: number;
  /** `serif` and `sans` are how offices shared before 2027 name EB Garamond and Inter. */
  fontFamily: BookFont | 'serif' | 'sans';
  rubricColor: string;
  lineSpacing: 'tight' | 'normal' | 'relaxed';
  /** The chant's size in the PDF, in Gregorio's own measure. */
  staffSize?: number;
  /** The mode over a score's initial. */
  showModes?: boolean;
  showPageNumbers?: boolean;
  /** The day and the Hour at the head of each page, as in the psalter book. */
  runningHeader?: boolean;
  /** The antiphon after its psalm with its notes again, and not its words alone. */
  repeatWithNotes?: boolean;
  /** How far psalms and unscored hymns stand in from the margin. */
  verseIndentEm?: number;
}

export type OfficeLanguage = 'en' | 'la' | 'it' | 'fr' | 'es';
export type PointingEngine = 'gregorian' | 'lypsautierant' | 'philip-thomas' | 'simple' | 'none';
export type PointingSystem = 'auto' | 'english' | 'gregorian' | 'modes' | 'french';

export type PsalmLanguage = 'office' | 'en' | 'la';

export interface PsalmPointingPreference {
  language: PsalmLanguage;
  engine: PointingEngine;
  /** Lypsautierant family. `auto` follows the family inferred from the antiphon. */
  family: PointingSystem;
  simplePreparations: 1 | 2 | 3;
  /**
   * Sing the Gregorian tone's solemn mediant rather than its simple one — the
   * `solemnTone` of each psalm block, chosen once for a whole class of them.
   *
   * Traditional for the Gospel canticles and for nothing else, which is why
   * the two profiles default differently. It was inferred from the canticle
   * rather than stored, so the one place it is not wanted — a house that
   * sings the Benedictus to the simple mediant — had no way to say so.
   * Read only by the Gregorian engine; the other three have no such mediant.
   */
  solemnTone: boolean;
}

/** A lypsautierant family a psalm can actually be sung by; `auto` is not one. */
export type PointingFamily = Exclude<PointingSystem, 'auto'>;

/**
 * The engines an override may name. `simple` and `none` are left out on
 * purpose: an override says which *tone* to sing, and neither of those two
 * sings one.
 */
export type OverrideEngine = 'gregorian' | 'lypsautierant' | 'created';

/**
 * One row of the psalm-tone override table.
 *
 * The row is keyed — in `UserPreferences.psalmToneOverrides` — on the
 * Gregorian tone and termination the antiphon called for, which is what
 * `propagateTones` and `defaultTonePointing` have already written onto the
 * psalm block as `psalmTone` and `psalmVariant`. Where a row matches and is
 * enabled, the engine chosen under Psalm defaults is bypassed altogether and
 * this is sung instead.
 *
 * Which of the target fields are read depends on `engine`, and the ones that
 * are not are still kept: a row switched from one engine to another and back
 * finds its old target where it left it.
 */
export interface PsalmToneOverride {
  enabled: boolean;
  engine: OverrideEngine;
  /** `gregorian`: a key of `PSALM_TONES`, e.g. `'4. alt'`. */
  tone?: string;
  /** `gregorian`: one of `getVariants(tone)`. */
  variant?: string;
  /** `lypsautierant`: the psautier book to point from. */
  family?: PointingFamily;
  /** `lypsautierant`: `'one'` … `'eight'`, `'peregrinus'`. */
  mode?: string;
  /** `lypsautierant`: a variation that family and mode actually define. */
  variation?: string;
  /** `created`: the id of a tone saved in the Psalm Tone Creator. */
  createdToneId?: string;
  /** The name that id had when it was chosen, for naming a tone since deleted. */
  createdToneName?: string;
}

export type IbreviarySection =
  | 'introduction' | 'invitatory' | 'hymn' | 'psalmody' | 'reading'
  | 'responsory' | 'gospel-canticle' | 'intercessions' | 'lords-prayer'
  | 'concluding-prayer' | 'dismissal';

export interface OfficeBlockVisibility {
  /** «Psalm 139», a canticle's name and place. */
  psalmTitles: boolean;
  metadata: boolean;
  rubrics: boolean;
  psalmPrayers: boolean;
  repeatedAntiphons: boolean;
}

export interface OfficeStructureTemplate {
  sectionOrder: IbreviarySection[];
  /**
   * What the saved office did with the blocks that sit INSIDE its sections —
   * read off that office when it was saved, so deleting every psalm prayer and
   * every repeated antiphon and then saving the structure is remembered as
   * such. Section order alone cannot express that: both live under headings
   * the office keeps.
   *
   * Undefined in templates saved before this was recorded, and by that older
   * meaning those offices deferred to the general `blockVisibility`; they keep
   * doing so rather than being guessed at retroactively.
   */
  blockVisibility?: OfficeBlockVisibility;
}

/**
 * Which setting each part of the sung ordinary uses — a gregobase id from
 * `ORDINARY_CHANTS`, or the empty string to leave that part spoken.
 */
export interface ChantedOrdinaryPreference {
  introduction: string;
  lordsPrayer: string;
  dismissal: string;
}

/** How the chant is printed and what the psalms are sung to. */
export interface ChantPreference {
  /** Which chant has its notes: all, the antiphons' alone, or none. */
  scores: 'all' | 'antiphons-only' | 'text-only';
  /** An English office's hymn: a plain translation, or the rhymed one, printed or under the notes. */
  hymnEnglish: HymnEnglishMode;
  /** Notes for every stanza, or for the first with the rest as text. */
  hymnStanzas: 'full' | 'first-verse';
  /** Each psalm to its antiphon's tone, or all to one. */
  toneSource: 'antiphon' | 'fixed';
  fixedTone: string;
  fixedVariant: string;
  /** Sing every psalm of a mode to one ending, whatever its antiphon asks. */
  oneEndingPerMode: boolean;
  /** By mode, `1` to `8`: `8G`, `4E`. */
  endingPerMode: Record<string, string>;
  gloriaPatri: boolean;
}

/** An office in both English and Latin. */
export interface SecondLanguagePreference {
  layout: 'none' | SecondText['layout'];
  /** Which stands at the left, or above. */
  order: 'en-la' | 'la-en';
  sections: Record<IbreviarySection, boolean>;
}

/** Browser-local defaults used when a new office is loaded or generated. */
export interface UserPreferences {
  version: 1;
  defaultLanguage: OfficeLanguage;
  showTranslations: boolean;
  /** The Latin of the psalms and canticles: the Liturgia Horarum's Nova Vulgata, or the traditional Vulgate of the Roman Breviary. */
  latinPsalter: 'nova-vulgata' | 'vulgate';
  psalms: PsalmPointingPreference;
  gospelCanticles: PsalmPointingPreference;
  selectProperGospelAntiphon: boolean;
  /**
   * On a ferial weekday of Ordinary Time, say the collect of that week's
   * Sunday rather than the psalter's own prayer for the day.
   */
  sundayCollectOnFerials: boolean;
  chantedOrdinary: ChantedOrdinaryPreference;
  chant: ChantPreference;
  secondLanguage: SecondLanguagePreference;
  ibreviarySections: Record<IbreviarySection, boolean>;
  /**
   * Per-tone overrides, keyed by `psalmToneOverrideKey(tone, variant)` — the
   * tone and termination the antiphon called for.
   */
  psalmToneOverrides: Record<string, PsalmToneOverride>;
  blockVisibility: OfficeBlockVisibility;
  structureTemplates: Record<string, OfficeStructureTemplate>;
}
