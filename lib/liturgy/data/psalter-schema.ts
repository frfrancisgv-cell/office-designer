/**
 * 4-Week Psalter Schema (GILH)
 *
 * Psalm and Canticle assignments for Weeks 1–4 across all days of the week.
 * Sources: Ordo Cantus Officii (OCO) feria file, cross-referenced with GILH.
 *
 * Antiphon codes: nHd = Week n, day d (1=Sunday, 2=Mon, ..., 7=Sat)
 * OCO office codes: L=Laudes, V=Vesperae, Ol=Off. Lect., Hm=Horae Mediae
 *
 * For Lauds, the three psalmodia units are:
 *   1. A morning psalm
 *   2. An OT canticle
 *   3. A praise psalm (typically from Pss 148-150 range)
 *
 * For Vespers, the three psalmodia units are:
 *   1. Psalm 1
 *   2. Psalm 2
 *   3. NT Canticle
 */

export interface PsalmodiaUnit {
  type: 'psalm' | 'ot-canticle' | 'nt-canticle';
  id: string;       // psalm number or canticle ID (e.g. "63", "ot-1", "nt-2")
  title: string;    // human-readable short title (used in antiphon label)
  subtitle?: string; // descriptive psalm heading shown as rubric (e.g. "God is the unfailing support of the just")
  defaultTone?: string;  // e.g. "8.G"
  verses?: string;
}

export interface HourPsalterAssignment {
  units: [PsalmodiaUnit, PsalmodiaUnit, PsalmodiaUnit];
}

export interface DayPsalterAssignment {
  lauds: HourPsalterAssignment;
  vespers: HourPsalterAssignment;
}

/**
 * First Vespers of the four Sundays. It belongs to the coming Sunday, but its
 * psalmody is not that Sunday's Second Vespers psalmody.
 */
export const SUNDAY_FIRST_VESPERS: Record<1 | 2 | 3 | 4, HourPsalterAssignment> = {
  1: { units: [
    { type: 'psalm', id: '141', title: 'Psalm 141', defaultTone: '1.D', verses: '1-9' },
    { type: 'psalm', id: '142', title: 'Psalm 142', defaultTone: '1.D' },
    { type: 'nt-canticle', id: '5', title: 'NT Canticle (Phil 2:6-11)', defaultTone: '8.G' },
  ] },
  2: { units: [
    { type: 'psalm', id: '119.105-112', title: 'Psalm 119 XIV', defaultTone: '1.D' },
    { type: 'psalm', id: '16', title: 'Psalm 16', defaultTone: '1.D' },
    { type: 'nt-canticle', id: '5', title: 'NT Canticle (Phil 2:6-11)', defaultTone: '8.G' },
  ] },
  3: { units: [
    { type: 'psalm', id: '113', title: 'Psalm 113', defaultTone: '1.D' },
    { type: 'psalm', id: '116', title: 'Psalm 116B', defaultTone: '1.D', verses: '10-19' },
    { type: 'nt-canticle', id: '5', title: 'NT Canticle (Phil 2:6-11)', defaultTone: '8.G' },
  ] },
  4: { units: [
    { type: 'psalm', id: '122', title: 'Psalm 122', defaultTone: '1.D' },
    { type: 'psalm', id: '130', title: 'Psalm 130', defaultTone: '1.D' },
    { type: 'nt-canticle', id: '5', title: 'NT Canticle (Phil 2:6-11)', defaultTone: '8.G' },
  ] },
};

// ── Compline Fixed Night Psalms (same across all 4 weeks) ──────────────────
export const COMPLINE_PSALMS: Record<string, PsalmodiaUnit[]> = {
  // Sunday night, after Second Vespers (GILH Sunday II)
  sunday: [
    { type: 'psalm', id: '91', title: 'Psalm 91', defaultTone: '8.G' },
  ],
  // Monday: Ps 86
  monday: [
    { type: 'psalm', id: '86', title: 'Psalm 86', defaultTone: '8.G' },
  ],
  // Tuesday: Ps 143
  tuesday: [
    { type: 'psalm', id: '143', title: 'Psalm 143', defaultTone: '8.G', verses: '1-11' },
  ],
  // Wednesday: Ps 31:2-6 + Ps 130. The first unit is not the whole psalm.
  wednesday: [
    { type: 'psalm', id: '31',  title: 'Psalm 31',  defaultTone: '8.G', verses: '2-6' },
    { type: 'psalm', id: '130', title: 'Psalm 130', defaultTone: '8.G' },
  ],
  // Thursday: Ps 16
  thursday: [
    { type: 'psalm', id: '16', title: 'Psalm 16', defaultTone: '8.G' },
  ],
  // Friday: Ps 88
  friday: [
    { type: 'psalm', id: '88', title: 'Psalm 88', defaultTone: '8.G' },
  ],
  // Saturday night / after First Vespers (GILH Sunday I)
  saturday: [
    { type: 'psalm', id: '4',   title: 'Psalm 4',   defaultTone: '8.G' },
    { type: 'psalm', id: '134', title: 'Psalm 134', defaultTone: '8.G' },
  ],
};

// ── Daytime Prayer ─────────────────────────────────────────────────────────
// GILH 76–83 prescribes one three-part psalmody from the four-week psalter for
// the daytime hour that is actually celebrated. It is not one Psalm 119
// strophe chosen independently by Terce/Sext/None. If more than one daytime
// hour is celebrated, the other hour(s) use one of the complementary series.
//
// Indexed week → Sunday(0)…Saturday(6). These assignments were checked across
// a complete four-week cycle against iBreviary's shared daytime psalmody.
const p = (id: string, title: string, verses?: string): PsalmodiaUnit => ({
  type: 'psalm', id, title, defaultTone: '8.G', ...(verses ? { verses } : {}),
});

// ── Office of Readings ───────────────────────────────────────────────────────────────
// Exact three-part ordinary-time psalmody transcribed from volumes III–IV of
// the Latin Liturgia Horarum in liturgia-horarum/pages.jsonl. Volumes I–II
// replace four rows with the historical Psalms 78, 105, and 106; those
// season-level substitutions are recorded separately below. The ids use
// Hebrew numbering, as do the text loaders; the printed Latin headings show
// the Vulgate number in parentheses. Discontiguous selections are intentional,
// not transcription errors (notably Friday of Week I and Monday of Week II).
// Psalm 35:3 is stored only as a whole verse by the local text corpora; the
// book prescribes 3c, so that one unit necessarily includes 3a–b as well until
// the English and Latin sources gain sub-verse boundaries.
export const OFFICE_OF_READINGS_PSALTER: Record<number, Record<number, PsalmodiaUnit[]>> = {
  1: {
    0: [p('1', 'Psalm 1', '1-6'), p('2', 'Psalm 2', '1-12'), p('3', 'Psalm 3', '2-9')],
    1: [p('6', 'Psalm 6', '2-11'), p('9', 'Psalm 9 I', '2-11'), p('9', 'Psalm 9 II', '12-21')],
    2: [p('10', 'Psalm 10 I', '1-11'), p('10', 'Psalm 10 II', '12-18'), p('12', 'Psalm 12', '2-8')],
    3: [p('18', 'Psalm 18 I', '2-7'), p('18', 'Psalm 18 II', '8-20'), p('18', 'Psalm 18 III', '21-30')],
    4: [p('18', 'Psalm 18 IV', '31-35'), p('18', 'Psalm 18 V', '36-46'), p('18', 'Psalm 18 VI', '47-51')],
    5: [p('35', 'Psalm 35 I', '1-3,9-12'), p('35', 'Psalm 35 II', '13-16'), p('35', 'Psalm 35 III', '17-19,22-23,27-28')],
    6: [p('131', 'Psalm 131', '1-3'), p('132', 'Psalm 132 I', '1-10'), p('132', 'Psalm 132 II', '11-18')],
  },
  2: {
    0: [p('104', 'Psalm 104 I', '1-12'), p('104', 'Psalm 104 II', '13-23'), p('104', 'Psalm 104 III', '24-35')],
    1: [p('31', 'Psalm 31 I', '2-9'), p('31', 'Psalm 31 II', '10-17'), p('31', 'Psalm 31 III', '20-25')],
    2: [p('37', 'Psalm 37 I', '1-11'), p('37', 'Psalm 37 II', '12-29'), p('37', 'Psalm 37 III', '30-40')],
    3: [p('39', 'Psalm 39 I', '2-7'), p('39', 'Psalm 39 II', '8-14'), p('52', 'Psalm 52', '3-11')],
    4: [p('44', 'Psalm 44 I', '2-9'), p('44', 'Psalm 44 II', '10-17'), p('44', 'Psalm 44 III', '18-26')],
    5: [p('38', 'Psalm 38 I', '2-5'), p('38', 'Psalm 38 II', '6-13'), p('38', 'Psalm 38 III', '14-23')],
    6: [p('136', 'Psalm 136 I', '1-9'), p('136', 'Psalm 136 II', '10-15'), p('136', 'Psalm 136 III', '16-26')],
  },
  3: {
    0: [p('145', 'Psalm 145 I', '1-9'), p('145', 'Psalm 145 II', '10-13'), p('145', 'Psalm 145 III', '14-21')],
    1: [p('50', 'Psalm 50 I', '1-6'), p('50', 'Psalm 50 II', '7-15'), p('50', 'Psalm 50 III', '16-23')],
    2: [p('68', 'Psalm 68 I', '2-11'), p('68', 'Psalm 68 II', '12-24'), p('68', 'Psalm 68 III', '25-36')],
    3: [p('89', 'Psalm 89 I', '2-19'), p('89', 'Psalm 89 II', '20-30'), p('89', 'Psalm 89 III', '31-38')],
    4: [p('89', 'Psalm 89 IV', '39-46'), p('89', 'Psalm 89 V', '47-53'), p('90', 'Psalm 90', '1-17')],
    5: [p('69', 'Psalm 69 I', '2-13'), p('69', 'Psalm 69 II', '14-22'), p('69', 'Psalm 69 III', '30-37')],
    6: [p('107', 'Psalm 107 I', '1-16'), p('107', 'Psalm 107 II', '17-32'), p('107', 'Psalm 107 III', '33-43')],
  },
  4: {
    0: [p('24', 'Psalm 24', '1-10'), p('66', 'Psalm 66 I', '1-12'), p('66', 'Psalm 66 II', '13-20')],
    1: [p('73', 'Psalm 73 I', '1-12'), p('73', 'Psalm 73 II', '13-20'), p('73', 'Psalm 73 III', '21-28')],
    2: [p('102', 'Psalm 102 I', '2-12'), p('102', 'Psalm 102 II', '13-23'), p('102', 'Psalm 102 III', '24-29')],
    3: [p('103', 'Psalm 103 I', '1-7'), p('103', 'Psalm 103 II', '8-16'), p('103', 'Psalm 103 III', '17-22')],
    4: [p('44', 'Psalm 44 I', '2-9'), p('44', 'Psalm 44 II', '10-17'), p('44', 'Psalm 44 III', '18-26')],
    5: [p('55', 'Psalm 55 I', '2-9'), p('55', 'Psalm 55 II', '10-15'), p('55', 'Psalm 55 III', '17-24')],
    6: [p('50', 'Psalm 50 I', '1-6'), p('50', 'Psalm 50 II', '7-15'), p('50', 'Psalm 50 III', '16-23')],
  },
};

/**
 * Historical-psalm rows used by volumes I–II (Advent, Christmas, Lent, and
 * Easter) in place of the ordinary-time rows from volumes III–IV. This is the
 * concrete psalter implementation of GILH 130, not a list of civil dates.
 */
export const OFFICE_OF_READINGS_SEASONAL_CYCLE: Partial<
  Record<number, Partial<Record<number, PsalmodiaUnit[]>>>
> = {
  1: {
    6: [p('105', 'Psalm 105 I', '1-15'), p('105', 'Psalm 105 II', '16-22'), p('105', 'Psalm 105 III', '23-45')],
  },
  2: {
    6: [p('106', 'Psalm 106 I', '1-18'), p('106', 'Psalm 106 II', '19-33'), p('106', 'Psalm 106 III', '34-48')],
  },
  4: {
    5: [p('78', 'Psalm 78 I', '1-16'), p('78', 'Psalm 78 II', '17-31'), p('78', 'Psalm 78 III', '32-39')],
    6: [p('78', 'Psalm 78 IV', '40-51'), p('78', 'Psalm 78 V', '52-64'), p('78', 'Psalm 78 VI', '65-72')],
  },
};

/**
 * Three-part psalmody of the Roman Commons at the Office of Readings.
 *
 * These are transcribed from the Common `Ad Off Lectionis` sections of the
 * local Liturgia Horarum, not from vendor/psautier's expanded "VIGILS"
 * sections (which contain a different, six-unit arrangement). Several Commons
 * deliberately share a schema: Doctors take Pastors; holy men take the same
 * Psalm 21/92 division; holy women take the Virgins division.
 */
export const OFFICE_OF_READINGS_COMMON_PSALTER = {
  dedication: [p('24', 'Psalm 24'), p('84', 'Psalm 84'), p('87', 'Psalm 87')],
  bvm: [p('24', 'Psalm 24'), p('46', 'Psalm 46'), p('87', 'Psalm 87')],
  apostles: [p('19', 'Psalm 19A', '2-7'), p('64', 'Psalm 64'), p('97', 'Psalm 97')],
  severalMartyrs: [p('2', 'Psalm 2'), p('33', 'Psalm 33 I', '1-11'), p('33', 'Psalm 33 II', '12-22')],
  oneMartyr: [p('2', 'Psalm 2'), p('11', 'Psalm 11'), p('17', 'Psalm 17')],
  pastors: [p('21', 'Psalm 21', '2-8,14'), p('92', 'Psalm 92 I', '2-9'), p('92', 'Psalm 92 II', '10-16')],
  virgins: [p('19', 'Psalm 19A', '2-7'), p('45', 'Psalm 45 I', '2-10'), p('45', 'Psalm 45 II', '11-18')],
  holyMen: [p('21', 'Psalm 21', '2-8,14'), p('92', 'Psalm 92 I', '2-9'), p('92', 'Psalm 92 II', '10-16')],
  holyWomen: [p('19', 'Psalm 19A', '2-7'), p('45', 'Psalm 45 I', '2-10'), p('45', 'Psalm 45 II', '11-18')],
} satisfies Record<string, PsalmodiaUnit[]>;

export type OfficeOfReadingsCommon = keyof typeof OFFICE_OF_READINGS_COMMON_PSALTER;

/**
 * Proper Office of Readings psalmody which cannot be derived from a Common.
 *
 * Stable Romcal celebration keys are corpus indexes here, not calendar
 * branches in the office engine. This is the correct place for material that
 * the liturgical books make unique to one celebration.
 */
export const OFFICE_OF_READINGS_PROPER_PSALTER = {
  divine_mercy_sunday: [
    p('1', 'Psalm 1', '1-6'),
    p('2', 'Psalm 2', '1-12'),
    p('3', 'Psalm 3', '2-9'),
  ],
  epiphany_of_the_lord: [
    p('72', 'Psalm 72'),
    p('96', 'Psalm 96'),
    p('97', 'Psalm 97'),
  ],
  mary_mother_of_god: [
    p('24', 'Psalm 24'),
    p('87', 'Psalm 87'),
    p('99', 'Psalm 99'),
  ],
  transfiguration_of_the_lord: [
    p('84', 'Psalm 84'),
    p('97', 'Psalm 97'),
    p('99', 'Psalm 99'),
  ],
  exaltation_of_the_holy_cross: [
    p('2', 'Psalm 2'),
    p('8', 'Psalm 8'),
    p('96', 'Psalm 96'),
  ],
  michael_gabriel_and_raphael_archangels: [
    p('97', 'Psalm 97'),
    p('103', 'Psalm 103 I', '1-13'),
    p('103', 'Psalm 103 II', '14-22'),
  ],
  most_holy_body_and_blood_of_christ: [
    p('23', 'Psalm 23'),
    p('42', 'Psalm 42'),
    p('81', 'Psalm 81'),
  ],
} satisfies Record<string, PsalmodiaUnit[]>;

export type OfficeOfReadingsProper = keyof typeof OFFICE_OF_READINGS_PROPER_PSALTER;

/** Temporal propers within the Christmas octave which replace the psalter. */
export const OFFICE_OF_READINGS_SEASONAL_PSALTER = {
  christmas_octave_day_5: [
    p('46', 'Psalm 46'),
    p('72', 'Psalm 72 I', '1-11'),
    p('72', 'Psalm 72 II', '12-19'),
  ],
  christmas_octave_day_6: [
    p('85', 'Psalm 85'),
    p('89', 'Psalm 89 I', '2-19'),
    p('89', 'Psalm 89 II', '20-30'),
  ],
  christmas_octave_day_7: [
    p('96', 'Psalm 96'),
    p('97', 'Psalm 97'),
    p('98', 'Psalm 98'),
  ],
} satisfies Record<string, PsalmodiaUnit[]>;

export type OfficeOfReadingsSeasonal = keyof typeof OFFICE_OF_READINGS_SEASONAL_PSALTER;

/**
 * Verified edition differences. The English office uses Psalm 99 as the
 * third psalm on 31 December; the Latin editio typica uses Psalm 98.
 */
export const OFFICE_OF_READINGS_ENGLISH_OVERRIDES = {
  christmas_octave_day_7: [
    p('96', 'Psalm 96'),
    p('97', 'Psalm 97'),
    p('99', 'Psalm 99'),
  ],
} satisfies Partial<Record<OfficeOfReadingsSeasonal, PsalmodiaUnit[]>>;

/** Second Vespers, or the one Vespers of a feast, from each Roman Common. */
export const VESPERS_COMMON_PSALTER = {
  dedication: { units: [p('46', 'Psalm 46'), p('122', 'Psalm 122'),
    { type: 'nt-canticle', id: '12', title: 'NT Canticle (Rev 19:1-7)', defaultTone: '8.G' }] },
  bvm: { units: [p('122', 'Psalm 122'), p('127', 'Psalm 127'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  apostles: { units: [p('116', 'Psalm 116B', '10-19'), p('126', 'Psalm 126'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  severalMartyrs: { units: [p('116', 'Psalm 116A', '1-9'), p('116', 'Psalm 116B', '10-19'),
    { type: 'nt-canticle', id: '9', title: 'NT Canticle (Rev 4:11; 5:9-12)', defaultTone: '8.G' }] },
  oneMartyr: { units: [p('116', 'Psalm 116A', '1-9'), p('116', 'Psalm 116B', '10-19'),
    { type: 'nt-canticle', id: '9', title: 'NT Canticle (Rev 4:11; 5:9-12)', defaultTone: '8.G' }] },
  pastors: { units: [p('15', 'Psalm 15'), p('112', 'Psalm 112'),
    { type: 'nt-canticle', id: '11', title: 'NT Canticle (Rev 15:3-4)', defaultTone: '8.G' }] },
  virgins: { units: [p('122', 'Psalm 122'), p('127', 'Psalm 127'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  holyMen: { units: [p('15', 'Psalm 15'), p('112', 'Psalm 112'),
    { type: 'nt-canticle', id: '11', title: 'NT Canticle (Rev 15:3-4)', defaultTone: '8.G' }] },
  holyWomen: { units: [p('122', 'Psalm 122'), p('127', 'Psalm 127'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
} satisfies Record<OfficeOfReadingsCommon, HourPsalterAssignment>;

/** First Vespers psalmody supplied by the Roman Commons for solemnities. */
export const VESPERS_FIRST_COMMON_PSALTER = {
  dedication: { units: [p('147', 'Psalm 147A', '1-11'), p('147', 'Psalm 147B', '12-20'),
    { type: 'nt-canticle', id: '12', title: 'NT Canticle (Rev 19:1-7)', defaultTone: '8.G' }] },
  bvm: { units: [p('113', 'Psalm 113'), p('147', 'Psalm 147B', '12-20'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  apostles: { units: [p('117', 'Psalm 117'), p('147', 'Psalm 147B', '12-20'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  severalMartyrs: { units: [p('118', 'Psalm 118 I', '1-18'), p('118', 'Psalm 118 II', '19-29'),
    { type: 'nt-canticle', id: '8', title: 'NT Canticle (1 Pet 2:21-24)', defaultTone: '8.G' }] },
  oneMartyr: { units: [p('118', 'Psalm 118 I', '1-18'), p('118', 'Psalm 118 II', '19-29'),
    { type: 'nt-canticle', id: '8', title: 'NT Canticle (1 Pet 2:21-24)', defaultTone: '8.G' }] },
  pastors: { units: [p('113', 'Psalm 113'), p('146', 'Psalm 146'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  virgins: { units: [p('113', 'Psalm 113'), p('147', 'Psalm 147B', '12-20'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  holyMen: { units: [p('113', 'Psalm 113'), p('146', 'Psalm 146'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
  holyWomen: { units: [p('113', 'Psalm 113'), p('147', 'Psalm 147B', '12-20'),
    { type: 'nt-canticle', id: '4', title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' }] },
} satisfies Record<OfficeOfReadingsCommon, HourPsalterAssignment>;

/**
 * Celebration-specific Vespers psalmody. `second` is also used for the sole
 * Vespers of a weekday feast; `first` is selected only when calendar
 * precedence says the celebration actually begins the previous evening.
 */
export const VESPERS_PROPER_PSALTER = {
  // The Second Sunday of Easter directs both Vespers to the psalmody printed
  // for Easter Sunday (Liturgia Horarum II, pp. 438-440, 520, 529).
  divine_mercy_sunday: {
    first: { units: [p('110', 'Psalm 110', '1-5,7'), p('114', 'Psalm 114'),
      { type: 'nt-canticle', id: '12', title: 'NT Canticle (Rev 19:1-7)', defaultTone: '8.G' }] },
    second: { units: [p('110', 'Psalm 110', '1-5,7'), p('114', 'Psalm 114'),
      { type: 'nt-canticle', id: '12', title: 'NT Canticle (Rev 19:1-7)', defaultTone: '8.G' }] },
  },
  epiphany_of_the_lord: {
    first: { units: [p('135', 'Psalm 135 I', '1-12'), p('135', 'Psalm 135 II', '13-21'),
      { type: 'nt-canticle', id: '7', title: 'NT Canticle (1 Tim 3:16)', defaultTone: '8.G' }] },
    second: { units: [p('110', 'Psalm 110', '1-5,7'), p('112', 'Psalm 112'),
      { type: 'nt-canticle', id: '11', title: 'NT Canticle (Rev 15:3-4)', defaultTone: '8.G' }] },
  },
  ascension_of_the_lord: {
    first: { units: [p('113', 'Psalm 113'), p('117', 'Psalm 117'),
      { type: 'nt-canticle', id: '10', title: 'NT Canticle (Rev 11:17-18; 12:10-12)', defaultTone: '8.G' }] },
    second: { units: [p('110', 'Psalm 110', '1-5,7'), p('47', 'Psalm 47'),
      { type: 'nt-canticle', id: '10', title: 'NT Canticle (Rev 11:17-18; 12:10-12)', defaultTone: '8.G' }] },
  },
  holy_guardian_angels: {
    second: { units: [p('34', 'Psalm 34 I', '2-11'), p('34', 'Psalm 34 II', '12-23'),
      { type: 'nt-canticle', id: '10', title: 'NT Canticle (Rev 11:17-18; 12:10-12)', defaultTone: '8.G' }] },
  },
  immaculate_conception_of_the_blessed_virgin_mary: {
    first: VESPERS_FIRST_COMMON_PSALTER.bvm,
    second: VESPERS_COMMON_PSALTER.bvm,
  },
  most_holy_body_and_blood_of_christ: {
    first: { units: [p('111', 'Psalm 111'), p('147', 'Psalm 147B', '12-20'),
      { type: 'nt-canticle', id: '10', title: 'NT Canticle (Rev 11:17-18; 12:10-12)', defaultTone: '8.G' }] },
    second: { units: [p('110', 'Psalm 110', '1-5,7'), p('116', 'Psalm 116B', '10-19'),
      { type: 'nt-canticle', id: '12', title: 'NT Canticle (Rev 19:1-7)', defaultTone: '8.G' }] },
  },
  mary_mother_of_god: {
    first: VESPERS_FIRST_COMMON_PSALTER.bvm,
    second: VESPERS_COMMON_PSALTER.bvm,
  },
  transfiguration_of_the_lord: {
    first: { units: [p('113', 'Psalm 113'), p('117', 'Psalm 117'),
      { type: 'nt-canticle', id: '12', title: 'NT Canticle (Rev 19:1-7)', defaultTone: '8.G' }] },
    second: { units: [p('110', 'Psalm 110', '1-5,7'), p('121', 'Psalm 121'),
      { type: 'nt-canticle', id: '7', title: 'NT Canticle (1 Tim 3:16)', defaultTone: '8.G' }] },
  },
  exaltation_of_the_holy_cross: {
    first: { units: [p('147', 'Psalm 147A', '1-11'), p('147', 'Psalm 147B', '12-20'),
      { type: 'nt-canticle', id: '5', title: 'NT Canticle (Phil 2:6-11)', defaultTone: '8.G' }] },
    second: { units: [p('110', 'Psalm 110', '1-5,7'), p('116', 'Psalm 116B', '10-19'),
      { type: 'nt-canticle', id: '9', title: 'NT Canticle (Rev 4:11; 5:9-12)', defaultTone: '8.G' }] },
  },
  michael_gabriel_and_raphael_archangels: {
    second: { units: [p('8', 'Psalm 8'), p('138', 'Psalm 138'),
      { type: 'nt-canticle', id: '6', title: 'NT Canticle (Col 1:12-20)', defaultTone: '8.G' }] },
  },
} satisfies Record<string, Partial<Record<'first' | 'second', HourPsalterAssignment>>>;

export type VespersProper = keyof typeof VESPERS_PROPER_PSALTER;

/** Temporal Vespers schemas that override a saint's Common. */
export const VESPERS_SEASONAL_PSALTER = {
  christmasOctave: { units: [p('110', 'Psalm 110', '1-5,7'), p('130', 'Psalm 130'),
    { type: 'nt-canticle', id: '6', title: 'NT Canticle (Col 1:12-20)', defaultTone: '8.G' }] },
} satisfies Record<string, HourPsalterAssignment>;

/**
 * Lauds propers supplied by a temporal season rather than celebration rank.
 * The ferias of 29–31 December all prescribe Sunday Week I psalmody even
 * when their civil weekday would select another row of the running psalter.
 */
const SUNDAY_WEEK_I_LAUDS: HourPsalterAssignment = { units: [
  p('63', 'Psalm 63'),
  { type: 'ot-canticle', id: '54', title: 'OT Canticle (Daniel 3:57-88, 56)', defaultTone: '8.G' },
  p('149', 'Psalm 149'),
] };

/** Celebration-specific Lauds psalmody, including memorials with a proper. */
export const LAUDS_PROPER_PSALTER = {
  divine_mercy_sunday: SUNDAY_WEEK_I_LAUDS,
  immaculate_conception_of_the_blessed_virgin_mary: SUNDAY_WEEK_I_LAUDS,
  most_holy_body_and_blood_of_christ: SUNDAY_WEEK_I_LAUDS,
  holy_guardian_angels: { units: [
    p('63', 'Psalm 63'),
    { type: 'ot-canticle', id: '54', title: 'OT Canticle (Daniel 3:57-88, 56)', defaultTone: '8.G' },
    p('149', 'Psalm 149'),
  ] },
} satisfies Record<string, HourPsalterAssignment>;

export const LAUDS_SEASONAL_PSALTER = {
  christmas_octave_day_5: SUNDAY_WEEK_I_LAUDS,
  christmas_octave_day_6: SUNDAY_WEEK_I_LAUDS,
  christmas_octave_day_7: SUNDAY_WEEK_I_LAUDS,
} satisfies Record<string, HourPsalterAssignment>;

/** Celebration propers shared by Terce, Sext, and None. */
export const DAYTIME_PROPER_PSALTER = {
  // The octave Sunday repeats Easter Sunday's three divisions of Psalm 118
  // at the daytime hour rather than taking the Week II Sunday row.
  divine_mercy_sunday: [
    p('118', 'Psalm 118 I', '1-9'),
    p('118', 'Psalm 118 II', '10-18'),
    p('118', 'Psalm 118 III', '19-29'),
  ],
  epiphany_of_the_lord: [
    p('47', 'Psalm 47'),
    p('86', 'Psalm 86', '1-10'),
    p('98', 'Psalm 98'),
  ],
} satisfies Record<string, PsalmodiaUnit[]>;

/**
 * Fixed temporal rows for the last three ferias of the Christmas octave.
 * They are the Monday, Tuesday, and Wednesday rows of Week I respectively,
 * independent of the weekday on which the fixed date falls.
 */
export const DAYTIME_SEASONAL_PSALTER = {
  christmas_octave_day_5: [p('19', 'Psalm 19B', '8-15'), p('7', 'Psalm 7 I', '2-10'), p('7', 'Psalm 7 II', '11-18')],
  christmas_octave_day_6: [p('119.1-8', 'Psalm 119 I'), p('13', 'Psalm 13'), p('14', 'Psalm 14')],
  christmas_octave_day_7: [p('119.9-16', 'Psalm 119 II'), p('17', 'Psalm 17 I', '1-9'), p('17', 'Psalm 17 II', '10-15')],
} satisfies Record<string, PsalmodiaUnit[]>;

export const DAYTIME_PSALTER: Record<number, Record<number, PsalmodiaUnit[]>> = {
  1: {
    0: [p('118', 'Psalm 118 I', '1-9'), p('118', 'Psalm 118 II', '10-18'), p('118', 'Psalm 118 III', '19-29')],
    1: [p('19', 'Psalm 19B', '8-15'), p('7', 'Psalm 7 I', '2-10'), p('7', 'Psalm 7 II', '11-18')],
    2: [p('119.1-8', 'Psalm 119 I'), p('13', 'Psalm 13'), p('14', 'Psalm 14')],
    3: [p('119.9-16', 'Psalm 119 II'), p('17', 'Psalm 17 I', '1-9'), p('17', 'Psalm 17 II', '10-15')],
    4: [p('119.17-24', 'Psalm 119 III'), p('25', 'Psalm 25 I', '1-11'), p('25', 'Psalm 25 II', '12-22')],
    5: [p('119.25-32', 'Psalm 119 IV'), p('26', 'Psalm 26'), p('28', 'Psalm 28', '1-9')],
    6: [p('119.33-40', 'Psalm 119 V'), p('34', 'Psalm 34 I', '2-11'), p('34', 'Psalm 34 II', '12-23')],
  },
  2: {
    0: [p('23', 'Psalm 23'), p('76', 'Psalm 76 I', '2-7'), p('76', 'Psalm 76 II', '8-13')],
    1: [p('119.41-48', 'Psalm 119 VI'), p('40', 'Psalm 40 I', '2-9'), p('40', 'Psalm 40 II', '10-18')],
    2: [p('119.49-56', 'Psalm 119 VII'), p('53', 'Psalm 53'), p('54', 'Psalm 54', '1-9')],
    3: [p('119.57-64', 'Psalm 119 VIII'), p('55', 'Psalm 55 I', '2-15'), p('55', 'Psalm 55 II', '16-24')],
    4: [p('119.65-72', 'Psalm 119 IX'), p('56', 'Psalm 56', '2-14'), p('57', 'Psalm 57')],
    5: [p('119.73-80', 'Psalm 119 X'), p('59', 'Psalm 59', '2-18'), p('60', 'Psalm 60')],
    6: [p('119.81-88', 'Psalm 119 XI'), p('61', 'Psalm 61'), p('64', 'Psalm 64')],
  },
  3: {
    0: [p('118', 'Psalm 118 I', '1-9'), p('118', 'Psalm 118 II', '10-18'), p('118', 'Psalm 118 III', '19-29')],
    1: [p('119.89-96', 'Psalm 119 XII'), p('71', 'Psalm 71 I', '1-13'), p('71', 'Psalm 71 II', '14-24')],
    2: [p('119.97-104', 'Psalm 119 XIII'), p('74', 'Psalm 74 I', '1-12'), p('74', 'Psalm 74 II', '13-23')],
    3: [p('119.105-112', 'Psalm 119 XIV'), p('70', 'Psalm 70'), p('75', 'Psalm 75')],
    4: [p('119.113-120', 'Psalm 119 XV'), p('79', 'Psalm 79', '1-13'), p('80', 'Psalm 80')],
    5: [p('22', 'Psalm 22 I', '2-12'), p('22', 'Psalm 22 II', '13-23'), p('22', 'Psalm 22 III', '24-32')],
    6: [p('119.121-128', 'Psalm 119 XVI'), p('34', 'Psalm 34 I', '2-11'), p('34', 'Psalm 34 II', '12-23')],
  },
  4: {
    0: [p('23', 'Psalm 23'), p('76', 'Psalm 76 I', '2-7'), p('76', 'Psalm 76 II', '8-13')],
    // Unlike the nearby rows, Psalm 82 is not divided: the third unit is
    // Psalm 120 (Liturgia Horarum I-IV, Monday of Week IV).
    1: [p('119.129-136', 'Psalm 119 XVII'), p('82', 'Psalm 82'), p('120', 'Psalm 120')],
    2: [p('119.137-144', 'Psalm 119 XVIII'), p('88', 'Psalm 88 I', '2-8'), p('88', 'Psalm 88 II', '9-19')],
    3: [p('119.145-152', 'Psalm 119 XIX'), p('94', 'Psalm 94 I', '1-11'), p('94', 'Psalm 94 II', '12-23')],
    4: [p('119.153-160', 'Psalm 119 XX'), p('128', 'Psalm 128'), p('129', 'Psalm 129')],
    5: [p('119.161-168', 'Psalm 119 XXI'), p('133', 'Psalm 133'), p('140', 'Psalm 140', '1-14')],
    6: [p('119.169-176', 'Psalm 119 XXII'), p('45', 'Psalm 45 I', '2-10'), p('45', 'Psalm 45 II', '11-18')],
  },
};

/** Complementary psalmody: series I at Terce, II at Sext, III at None. */
export const COMPLEMENTARY_PSALMODY: Record<'terce' | 'sext' | 'none', PsalmodiaUnit[]> = {
  terce: [p('120', 'Psalm 120'), p('121', 'Psalm 121'), p('122', 'Psalm 122')],
  sext: [p('123', 'Psalm 123'), p('124', 'Psalm 124'), p('125', 'Psalm 125')],
  none: [p('126', 'Psalm 126'), p('127', 'Psalm 127'), p('128', 'Psalm 128')],
};

// ── Canticle identifiers ───────────────────────────────────────────────────
// OT and NT ids are the Abbey Psalms and Canticles identifiers used by both
// text loaders, not ordinal positions within the four-week psalter. The
// citation-to-id authority lives in canticle-refs.ts. Keeping one numbering
// system here prevents a plausible but entirely different canticle from being
// rendered when a slot is correct only by its old local ordinal.

// ── NT Canticle mapping ────────────────────────────────────────────────────
//   Rev 19:1-7 -> nt-1     Eph 1:3-10 -> nt-2         Rev 4:11;5:9-12 -> nt-3
//   Col 1:12-20 -> nt-4    Rev 11:17-18;12:10-12 -> nt-5  Rev 15:3-4 -> nt-6
//   Ap 4:11 -> nt-3 (alt)  Eph 1:4 -> nt-2 (alt)     Sap 10:17 -> (ot canticle)
//   Ap 5:12 -> nt-3 (alt)  Col 1:12 -> nt-4 (alt)     Ap 12:10 -> nt-5
//   Ap 15:3 -> nt-6        Rev 19 -> nt-1              Rev 21:2 -> nt-7

// ── 4-Week Psalter Schema for Lauds and Vespers ────────────────────────────
// Key: week (1-4) -> day (0=Sun, 1=Mon, ..., 6=Sat) -> { lauds, vespers }
// Psalm IDs reference the Abbey Psalms collection for canticles,
// and the Grail Psalter for psalms.
// OCO source: oco_fer.tex (PSALTERIUM sections)
export const PSALTER_SCHEMA: Record<number, Record<number, DayPsalterAssignment>> = {

  // ═══════════════════════════════════════════════════════
  // WEEK 1
  // ═══════════════════════════════════════════════════════
  1: {
    // Sunday — 1H1
    0: {
      lauds: { units: [
        { type: 'psalm',       id: '63',  title: 'Psalm 63',             defaultTone: '7.a' },
        { type: 'ot-canticle', id: '54',  title: 'OT Canticle (Dan 3:57-88)', defaultTone: '8.G' },
        { type: 'psalm',       id: '149', title: 'Psalm 149',            defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',            defaultTone: '1.D' },
        { type: 'psalm',       id: '114', title: 'Psalm 114',            defaultTone: '1.D' },
        { type: 'nt-canticle', id: '12',   title: 'NT Canticle (Rev 19)', defaultTone: '8.G' },
      ]},
    },
    // Monday — 1H2 (OCO: Ps 5 | OT 1Chr 29 | Ps 29 / Vespers: Ps 11, Ps 15, Eph 1)
    1: {
      lauds: { units: [
        { type: 'psalm',       id: '5',  title: 'Psalm 5',                    defaultTone: '1.D' },
        { type: 'ot-canticle', id: '9',  title: 'OT Canticle (1 Chr 29)',     defaultTone: '1.D' },
        { type: 'psalm',       id: '29', title: 'Psalm 29',                   defaultTone: '1.D' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '11', title: 'Psalm 11',                   defaultTone: '8.G' },
        { type: 'psalm',       id: '15', title: 'Psalm 15',                   defaultTone: '8.G' },
        { type: 'nt-canticle', id: '4',  title: 'NT Canticle (Eph 1:3-10)',   defaultTone: '8.G' },
      ]},
    },
    // Tuesday — 1H3 (OCO: Ps 24 | Tob 13 | Ps 33 / Vespers: Ps 20, Ps 21, Rev 4-5)
    2: {
      lauds: { units: [
        { type: 'psalm',       id: '24', title: 'Psalm 24',                       defaultTone: '4.E' },
        { type: 'ot-canticle', id: '10', title: 'OT Canticle (Tob 13)',           defaultTone: '4.E' },
        { type: 'psalm',       id: '33', title: 'Psalm 33',                       defaultTone: '4.E' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '20', title: 'Psalm 20',                       defaultTone: '2.D' },
        { type: 'psalm',       id: '21', title: 'Psalm 21',                       defaultTone: '2.D' },
        { type: 'nt-canticle', id: '9',  title: 'NT Canticle (Rev 4:11; 5:9-12)', defaultTone: '2.D' },
      ]},
    },
    // Wednesday — 1H4 (OCO: Ps 36 | Jdt 16 | Ps 47 / Vespers: Ps 27, Ps 27b, Col 1)
    3: {
      lauds: { units: [
        { type: 'psalm',       id: '36', title: 'Psalm 36',                     defaultTone: '7.c' },
        { type: 'ot-canticle', id: '14', title: 'OT Canticle (Jdt 16)',         defaultTone: '7.c' },
        { type: 'psalm',       id: '47', title: 'Psalm 47',                     defaultTone: '7.c' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '27',   title: 'Psalm 27 (1–6)',             defaultTone: '8.G', verses: '1-6' },
        { type: 'psalm',       id: '27',   title: 'Psalm 27 (7–14)',            defaultTone: '8.G', verses: '7-14' },
        { type: 'nt-canticle', id: '6',    title: 'NT Canticle (Col 1:12-20)', defaultTone: '8.G' },
      ]},
    },
    // Thursday — 1H5 (Ps 57 | Jer 31 | Ps 48)
    4: {
      lauds: { units: [
        { type: 'psalm',       id: '57', title: 'Psalm 57',                         defaultTone: '2.D' },
        { type: 'ot-canticle', id: '49', title: 'OT Canticle (Jer 31:10-14)',       defaultTone: '2.D' },
        { type: 'psalm',       id: '48', title: 'Psalm 48',                         defaultTone: '2.D' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '30', title: 'Psalm 30',                          defaultTone: '8.G' },
        { type: 'psalm',       id: '32', title: 'Psalm 32',                          defaultTone: '8.G' },
        { type: 'nt-canticle', id: '10',  title: 'NT Canticle (Rev 11:17-18; 12:10-12)', defaultTone: '8.G' },
      ]},
    },
    // Friday — 1H6 (Ps 51 | Is 45 | Ps 100)
    5: {
      lauds: { units: [
        { type: 'psalm',       id: '51',  title: 'Psalm 51',                 defaultTone: '4.E' },
        { type: 'ot-canticle', id: '39',  title: 'OT Canticle (Is 45:15-25)', defaultTone: '4.E' },
        { type: 'psalm',       id: '100', title: 'Psalm 100',                defaultTone: '4.E' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '41', title: 'Psalm 41',                  defaultTone: '1.D' },
        { type: 'psalm',       id: '46', title: 'Psalm 46',                  defaultTone: '1.D' },
        { type: 'nt-canticle', id: '11',  title: 'NT Canticle (Rev 15:3-4)',  defaultTone: '1.D' },
      ]},
    },
    // Saturday — 1H7 (Ps 119 XIX | Ex 15 | Ps 117)
    6: {
      lauds: { units: [
        { type: 'psalm',       id: '119.145-152', title: 'Psalm 119 XIX',         defaultTone: '8.G' },
        { type: 'ot-canticle', id: '1',   title: 'OT Canticle (Ex 15:1-18)',     defaultTone: '8.G' },
        { type: 'psalm',       id: '117', title: 'Psalm 117',                    defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',             defaultTone: '1.D' },
        { type: 'psalm',       id: '114', title: 'Psalm 114',             defaultTone: '1.D' },
        { type: 'nt-canticle', id: '5',   title: 'NT Canticle (Phil 2:6-11)', defaultTone: '8.G' },
      ]},
    },
  },

  // ═══════════════════════════════════════════════════════
  // WEEK 2
  // ═══════════════════════════════════════════════════════
  2: {
    // Sunday — 2H1 (OCO: Ps 118 | Dan 3:51 | Ps 150 / Vespers: Ps 110, Ps 111, Nt)
    0: {
      lauds: { units: [
        { type: 'psalm',       id: '118', title: 'Psalm 118',             defaultTone: '8.G' },
        { type: 'ot-canticle', id: '53',  title: 'OT Canticle (Dan 3:52-57)', defaultTone: '8.G' },
        { type: 'psalm',       id: '150', title: 'Psalm 150',             defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',            defaultTone: '1.D' },
        { type: 'psalm',       id: '115', title: 'Psalm 115',            defaultTone: '1.D' },
        { type: 'nt-canticle', id: '12',   title: 'NT Canticle (Rev 19)', defaultTone: '8.G' },
      ]},
    },
    // Monday — 2H2 (Ps 42 | Sir 36 | Ps 19A)
    1: {
      lauds: { units: [
        { type: 'psalm',       id: '42', title: 'Psalm 42',               defaultTone: '8.G' },
        { type: 'ot-canticle', id: '25', title: 'OT Canticle (Sir 36)',    defaultTone: '8.G' },
        { type: 'psalm',       id: '19', title: 'Psalm 19A',               defaultTone: '8.G', verses: '2-7' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '45', title: 'Psalm 45',               defaultTone: '1.D', verses: '2-10' },
        { type: 'psalm',       id: '45', title: 'Psalm 45 (cont.)',       defaultTone: '1.D', verses: '11-18' },
        { type: 'nt-canticle', id: '4',  title: 'NT Canticle (Eph 1:3-10)', defaultTone: '8.G' },
      ]},
    },
    // Tuesday — 2H3 (OCO: Ps 43 | Is 38 | Ps 65 / Vespers: Ps 49, Is 38, Rev 5)
    2: {
      lauds: { units: [
        { type: 'psalm',       id: '43', title: 'Psalm 43',                defaultTone: '4.E' },
        { type: 'ot-canticle', id: '35', title: 'OT Canticle (Is 38)',     defaultTone: '4.E' },
        { type: 'psalm',       id: '65', title: 'Psalm 65',                defaultTone: '4.E' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '49', title: 'Psalm 49 (I)',                defaultTone: '2.D', verses: '2-13' },
        { type: 'psalm',       id: '49', title: 'Psalm 49 (II)',        defaultTone: '2.D', verses: '14-21' },
        { type: 'nt-canticle', id: '9',  title: 'NT Canticle (Rev 4:11; 5:9-12)', defaultTone: '2.D' },
      ]},
    },
    // Wednesday — 2H4 (OCO: Ps 77 | 1 Sam 2 | Ps 97 / Vespers: Ps 62, Ps 67, Wis 7)
    3: {
      lauds: { units: [
        { type: 'psalm',       id: '77', title: 'Psalm 77',                  defaultTone: '7.c' },
        { type: 'ot-canticle', id: '8',  title: 'OT Canticle (1 Sam 2)',     defaultTone: '7.c' },
        { type: 'psalm',       id: '97', title: 'Psalm 97',                  defaultTone: '7.c' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '62', title: 'Psalm 62',                  defaultTone: '8.G' },
        { type: 'psalm',       id: '67', title: 'Psalm 67',                  defaultTone: '8.G' },
        { type: 'nt-canticle', id: '6',  title: 'NT Canticle (Col 1:12-20)',       defaultTone: '8.G' },
      ]},
    },
    // Thursday — 2H5 (OCO: Ps 80 | Is 12 | Ps 81 / Vespers: Ps 72, Ps 72b, Rev 12)
    4: {
      lauds: { units: [
        { type: 'psalm',       id: '80', title: 'Psalm 80',                  defaultTone: '2.D' },
        { type: 'ot-canticle', id: '30', title: 'OT Canticle (Is 12)',       defaultTone: '2.D' },
        { type: 'psalm',       id: '81', title: 'Psalm 81',                  defaultTone: '2.D' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '72', title: 'Psalm 72 (I)',                  defaultTone: '8.G', verses: '1-11' },
        { type: 'psalm',       id: '72', title: 'Psalm 72 (II)',          defaultTone: '8.G', verses: '12-19' },
        { type: 'nt-canticle', id: '10',  title: 'NT Canticle (Rev 11:17-18; 12:10-12)',   defaultTone: '8.G' },
      ]},
    },
    // Friday — 2H6 (OCO: Ps 51 | Hab 3 | Ps 147A / Vespers: Ps 115, Ps 121, Ps 111)
    5: {
      lauds: { units: [
        { type: 'psalm',       id: '51',   title: 'Psalm 51',                defaultTone: '4.E' },
        { type: 'ot-canticle', id: '57', title: 'OT Canticle (Hab 3)',       defaultTone: '4.E' },
        { type: 'psalm',       id: '147', title: 'Psalm 147B',               defaultTone: '4.E', verses: '12-20' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '116', title: 'Psalm 116A',                defaultTone: '1.D', verses: '1-9' },
        { type: 'psalm',       id: '121', title: 'Psalm 121',                defaultTone: '1.D' },
        { type: 'nt-canticle', id: '11',   title: 'NT Canticle (Rev 15:3-4)',   defaultTone: '1.D' },
      ]},
    },
    // Saturday — 2H7 (Ps 92 | Deut 32 | Ps 8)
    6: {
      lauds: { units: [
        { type: 'psalm',       id: '92',  title: 'Psalm 92',                 defaultTone: '8.G' },
        { type: 'ot-canticle', id: '4',   title: 'OT Canticle (Deut 32:1-12)', defaultTone: '8.G' },
        { type: 'psalm',       id: '8',   title: 'Psalm 8',                  defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',                defaultTone: '1.D' },
        { type: 'psalm',       id: '114', title: 'Psalm 114',                defaultTone: '1.D' },
        { type: 'nt-canticle', id: '6',   title: 'NT Canticle (Col 1:12-20)',     defaultTone: '8.G' },
      ]},
    },
  },

  // ═══════════════════════════════════════════════════════
  // WEEK 3
  // ═══════════════════════════════════════════════════════
  3: {
    // Sunday — 3H1 (OCO: Ps 93 | Dan 3:57 | Ps 148 / Vespers: Ps 110, Ps 111, Nt)
    0: {
      lauds: { units: [
        { type: 'psalm',       id: '93',  title: 'Psalm 93',                defaultTone: '8.G' },
        { type: 'ot-canticle', id: '54',  title: 'OT Canticle (Dan 3:57-88)', defaultTone: '8.G' },
        { type: 'psalm',       id: '148', title: 'Psalm 148',               defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',               defaultTone: '1.D' },
        { type: 'psalm',       id: '111', title: 'Psalm 111',               defaultTone: '1.D' },
        { type: 'nt-canticle', id: '12',   title: 'NT Canticle (Rev 19)',    defaultTone: '8.G' },
      ]},
    },
    // Monday — 3H2 (OCO: Ps 84 | Is 2 | Ps 96 / Vespers: Ps 123, Ps 124)
    1: {
      lauds: { units: [
        { type: 'psalm',       id: '84', title: 'Psalm 84',                  defaultTone: '8.G' },
        { type: 'ot-canticle', id: '28', title: 'OT Canticle (Is 2:2-5)',   defaultTone: '8.G' },
        { type: 'psalm',       id: '96', title: 'Psalm 96',                  defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '123', title: 'Psalm 123',                defaultTone: '8.G' },
        { type: 'psalm',       id: '124', title: 'Psalm 124',                defaultTone: '8.G' },
        { type: 'nt-canticle', id: '4',   title: 'NT Canticle (Eph 1:3-10)',             defaultTone: '8.G' },
      ]},
    },
    // Tuesday — 3H3 (OCO: Ps 85 | Is 26 | Ps 67 / Vespers: Ps 125, Ps 131)
    2: {
      lauds: { units: [
        { type: 'psalm',       id: '85', title: 'Psalm 85',                  defaultTone: '4.E' },
        { type: 'ot-canticle', id: '31', title: 'OT Canticle (Is 26:1-12)', defaultTone: '4.E' },
        { type: 'psalm',       id: '67', title: 'Psalm 67',                  defaultTone: '4.E' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '125', title: 'Psalm 125',                defaultTone: '2.D' },
        { type: 'psalm',       id: '131', title: 'Psalm 131',                defaultTone: '2.D' },
        { type: 'nt-canticle', id: '9',   title: 'NT Canticle (Rev 4:11; 5:9-12)',             defaultTone: '2.D' },
      ]},
    },
    // Wednesday — 3H4 (OCO: Ps 86 | Ps 119 | Ps 98 / Vespers: Ps 126, Ps 127)
    3: {
      lauds: { units: [
        { type: 'psalm',       id: '86', title: 'Psalm 86',                  defaultTone: '7.c' },
        { type: 'ot-canticle', id: '33', title: 'OT Canticle (Is 33:13-16)',defaultTone: '7.c' },
        { type: 'psalm',       id: '98', title: 'Psalm 98',                  defaultTone: '7.c' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '126', title: 'Psalm 126',                defaultTone: '8.G' },
        { type: 'psalm',       id: '127', title: 'Psalm 127',                defaultTone: '8.G' },
        { type: 'nt-canticle', id: '6',   title: 'NT Canticle (Col 1:12-20)',             defaultTone: '8.G' },
      ]},
    },
    // Thursday — 3H5 (Ps 87 | Is 40 | Ps 99)
    4: {
      lauds: { units: [
        { type: 'psalm',       id: '87',  title: 'Psalm 87',                defaultTone: '2.D' },
        { type: 'ot-canticle', id: '37',  title: 'OT Canticle (Is 40:10-17)', defaultTone: '2.D' },
        { type: 'psalm',       id: '99',  title: 'Psalm 99',                defaultTone: '2.D' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '132', title: 'Psalm 132',                defaultTone: '8.G', verses: '1-10' },
        { type: 'psalm',       id: '132', title: 'Psalm 132 (cont.)',        defaultTone: '8.G', verses: '11-18' },
        { type: 'nt-canticle', id: '10',  title: 'NT Canticle (Rev 11:17-18; 12:10-12)',             defaultTone: '8.G' },
      ]},
    },
    // Friday — 3H6 (Ps 51 | Jer 14 | Ps 100)
    5: {
      lauds: { units: [
        { type: 'psalm',       id: '51',  title: 'Psalm 51',                defaultTone: '4.E' },
        { type: 'ot-canticle', id: '47',  title: 'OT Canticle (Jer 14:17-21)', defaultTone: '4.E' },
        { type: 'psalm',       id: '100', title: 'Psalm 100',               defaultTone: '4.E' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '135', title: 'Psalm 135',               defaultTone: '1.D', verses: '1-12' },
        { type: 'psalm',       id: '135', title: 'Psalm 135 (cont.)',       defaultTone: '1.D', verses: '13-21' },
        { type: 'nt-canticle', id: '11',  title: 'NT Canticle (Rev 15:3-4)',            defaultTone: '1.D' },
      ]},
    },
    // Saturday — 3H7 (Ps 119 XIX | Wis 9 | Ps 117)
    6: {
      lauds: { units: [
        { type: 'psalm',       id: '119.145-152', title: 'Psalm 119 XIX',    defaultTone: '8.G' },
        { type: 'ot-canticle', id: '19',  title: 'OT Canticle (Wis 9:1-11)', defaultTone: '8.G' },
        { type: 'psalm',       id: '117', title: 'Psalm 117',               defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',               defaultTone: '1.D' },
        { type: 'psalm',       id: '114', title: 'Psalm 114',               defaultTone: '1.D' },
        { type: 'nt-canticle', id: '7',   title: 'NT Canticle (1 Tim 3:16)',    defaultTone: '8.G' },
      ]},
    },
  },

  // ═══════════════════════════════════════════════════════
  // WEEK 4
  // ═══════════════════════════════════════════════════════
  4: {
    // Sunday — 4H1 (OCO: Ps 118 | Dan 3:57 | Ps 150)
    0: {
      lauds: { units: [
        { type: 'psalm',       id: '118', title: 'Psalm 118',               defaultTone: '8.G' },
        { type: 'ot-canticle', id: '53',  title: 'OT Canticle (Dan 3:52-57)', defaultTone: '8.G' },
        { type: 'psalm',       id: '150', title: 'Psalm 150',               defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',               defaultTone: '1.D' },
        { type: 'psalm',       id: '112', title: 'Psalm 112',               defaultTone: '1.D' },
        { type: 'nt-canticle', id: '12',   title: 'NT Canticle (Rev 19)',    defaultTone: '8.G' },
      ]},
    },
    // Monday — 4H2 (Ps 90 | Is 42 | Ps 135 / Vespers: Ps 136 I-II)
    1: {
      lauds: { units: [
        { type: 'psalm',       id: '90',  title: 'Psalm 90',                defaultTone: '1.D' },
        { type: 'ot-canticle', id: '38',  title: 'OT Canticle (Is 42:10-16)', defaultTone: '1.D' },
        { type: 'psalm',       id: '135', title: 'Psalm 135',               defaultTone: '1.D', verses: '1-12' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '136', title: 'Psalm 136',               defaultTone: '8.G', verses: '1-9' },
        { type: 'psalm',       id: '136', title: 'Psalm 136 (cont.)',        defaultTone: '8.G', verses: '10-26' },
        { type: 'nt-canticle', id: '4',   title: 'NT Canticle (Eph 1:3-10)',     defaultTone: '8.G' },
      ]},
    },
    // Tuesday — 4H3 (Ps 101 | Dan 3:26-41 | Ps 144)
    2: {
      lauds: { units: [
        { type: 'psalm',       id: '101', title: 'Psalm 101',               defaultTone: '4.E' },
        { type: 'ot-canticle', id: '52',  title: 'OT Canticle (Dan 3:26-41)', defaultTone: '4.E' },
        { type: 'psalm',       id: '144', title: 'Psalm 144',               defaultTone: '4.E' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '137', title: 'Psalm 137',               defaultTone: '2.D' },
        { type: 'psalm',       id: '138', title: 'Psalm 138',               defaultTone: '2.D' },
        { type: 'nt-canticle', id: '9',   title: 'NT Canticle (Rev 4:11; 5:9-12)',     defaultTone: '2.D' },
      ]},
    },
    // Wednesday — 4H4 (OCO: Ps 108 | Is 62 | Ps 146 / Vespers: Ps 139, Ps 139b)
    3: {
      lauds: { units: [
        { type: 'psalm',       id: '108', title: 'Psalm 108',               defaultTone: '7.c' },
        { type: 'ot-canticle', id: '42',  title: 'OT Canticle (Is 61:10–62:5)', defaultTone: '7.c' },
        { type: 'psalm',       id: '146', title: 'Psalm 146',               defaultTone: '7.c' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '139', title: 'Psalm 139',               defaultTone: '8.G', verses: '1-12' },
        { type: 'psalm',       id: '139', title: 'Psalm 139 (cont.)',       defaultTone: '8.G', verses: '13-24' },
        { type: 'nt-canticle', id: '6',   title: 'NT Canticle (Col 1:12-20)',     defaultTone: '8.G' },
      ]},
    },
    // Thursday — 4H5 (OCO: Ps 143 | Is 66 | Ps 147 / Vespers: Ps 144, Ps 144b)
    4: {
      lauds: { units: [
        { type: 'psalm',       id: '143',  title: 'Psalm 143',              defaultTone: '2.D' },
        { type: 'ot-canticle', id: '45',   title: 'OT Canticle (Is 66:10-14)', defaultTone: '2.D' },
        { type: 'psalm',       id: '147',  title: 'Psalm 147A',             defaultTone: '2.D', verses: '1-11' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '144', title: 'Psalm 144',               defaultTone: '8.G', verses: '1-8' },
        { type: 'psalm',       id: '144', title: 'Psalm 144 (cont.)',       defaultTone: '8.G', verses: '9-15' },
        { type: 'nt-canticle', id: '10',   title: 'NT Canticle (Rev 11:17-18; 12:10-12)',    defaultTone: '8.G' },
      ]},
    },
    // Friday — 4H6 (Ps 51 | Tob 13 | Ps 147B)
    5: {
      lauds: { units: [
        { type: 'psalm',       id: '51',   title: 'Psalm 51',               defaultTone: '4.E' },
        { type: 'ot-canticle', id: '12',   title: 'OT Canticle (Tob 13:8-16)', defaultTone: '4.E' },
        { type: 'psalm',       id: '147',  title: 'Psalm 147B',             defaultTone: '4.E', verses: '12-20' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '145', title: 'Psalm 145',               defaultTone: '1.D', verses: '1-13' },
        { type: 'psalm',       id: '145', title: 'Psalm 145 (cont.)',       defaultTone: '1.D', verses: '14-21' },
        { type: 'nt-canticle', id: '11',   title: 'NT Canticle (Rev 15:3-4)',    defaultTone: '1.D' },
      ]},
    },
    // Saturday — 4H7 (OCO: Ps 92 | Ez 36 | Ps 8 / Vespers: Ps 110, Ps 114, Rev 19)
    6: {
      lauds: { units: [
        { type: 'psalm',       id: '92', title: 'Psalm 92',                 defaultTone: '8.G' },
        { type: 'ot-canticle', id: '51', title: 'OT Canticle (Ez 36:24-28)', defaultTone: '8.G' },
        { type: 'psalm',       id: '8',  title: 'Psalm 8',                  defaultTone: '8.G' },
      ]},
      vespers: { units: [
        { type: 'psalm',       id: '110', title: 'Psalm 110',               defaultTone: '1.D' },
        { type: 'psalm',       id: '114', title: 'Psalm 114',               defaultTone: '1.D' },
        { type: 'nt-canticle', id: '8',   title: 'NT Canticle (1 Pet 2:21-24)',    defaultTone: '8.G' },
      ]},
    },
  },
};
