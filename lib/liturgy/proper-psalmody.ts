/**
 * Rank-aware psalmody resolution outside the running four-week psalter.
 *
 * This is the one boundary at which a proper, Common, season, and Vespers
 * kind are allowed to compete. Office of Readings and Vespers both resolve
 * through this boundary, so the office engine never learns individual dates
 * or saint names.
 */

import type { OfficeHour, LiturgicalContext } from './calendar-context';
import { getCommonOccasionCode } from './calendar-context';
import {
  OFFICE_OF_READINGS_COMMON_PSALTER,
  OFFICE_OF_READINGS_ENGLISH_OVERRIDES,
  OFFICE_OF_READINGS_PROPER_PSALTER,
  OFFICE_OF_READINGS_SEASONAL_CYCLE,
  OFFICE_OF_READINGS_SEASONAL_PSALTER,
  LAUDS_PROPER_PSALTER,
  LAUDS_SEASONAL_PSALTER,
  DAYTIME_PROPER_PSALTER,
  DAYTIME_SEASONAL_PSALTER,
  VESPERS_COMMON_PSALTER,
  VESPERS_PROPER_PSALTER,
  VESPERS_SEASONAL_PSALTER,
  type OfficeOfReadingsCommon,
  type OfficeOfReadingsProper,
  type OfficeOfReadingsSeasonal,
  type HourPsalterAssignment,
  type PsalmodiaUnit,
  type VespersProper,
} from './data/psalter-schema';

export interface ProperPsalmodyResolution {
  units: PsalmodiaUnit[];
  source: 'proper' | 'common' | 'season';
  key: string;
}

type PsalmodyContext = Pick<LiturgicalContext,
  'key' | 'rank' | 'commons' | 'titles' | 'saintCount' | 'vespersKind' |
  'season' | 'psalterWeek' | 'celebrationDate'>;

/** Proper celebrations whose book explicitly directs this Common psalmody. */
const READINGS_COMMON_BY_PROPER_KEY: Partial<Record<string, OfficeOfReadingsCommon>> = {
  assumption_of_the_blessed_virgin_mary: 'bvm',
  immaculate_conception_of_the_blessed_virgin_mary: 'bvm',
};

const hasAny = (values: string[], wanted: string[]) =>
  wanted.some(value => values.includes(value));

/** Select a Roman Common only where Romcal gives enough facts to do so. */
export function officeOfReadingsCommon(context: PsalmodyContext): OfficeOfReadingsCommon | null {
  const properCommon = READINGS_COMMON_BY_PROPER_KEY[context.key];
  if (properCommon) return properCommon;
  // The dedication of the Lateran is the universal-calendar dedication feast
  // currently named by Romcal and has its own Common in Liturgia Horarum.
  if (context.key === 'dedication_of_the_lateran_basilica') return 'dedication';

  const code = getCommonOccasionCode(context);
  switch (code) {
    case 'Ap': return 'apostles';
    case 'BMV': return 'bvm';
    case 'PlM': return 'severalMartyrs';
    case 'UnM': return 'oneMartyr';
    case 'Doct':
    case 'Past': return 'pastors';
    case 'Virg': return 'virgins';
    case 'Mul': return 'holyWomen';
  }

  // Romcal can name these more precisely than OCO's occasion-code vocabulary.
  // Use that precision, while leaving a generic "Religious" or "Saints"
  // unresolved rather than inferring sex from a display name.
  if (hasAny(context.commons, ['HolyMen'])) return 'holyMen';
  if (hasAny(context.commons, ['HolyWomen'])) return 'holyWomen';
  if (code === 'Rel') {
    if (hasAny(context.commons, ['Nuns']) || hasAny(context.titles, ['ABBESS', 'NUN'])) return 'holyWomen';
    if (hasAny(context.commons, ['Monks', 'Abbots']) || hasAny(context.titles, ['ABBOT', 'MONK'])) return 'holyMen';
  }

  return null;
}

/** Resolve non-ferial major-hour psalmody without date-specific branching. */
export function resolveProperPsalmody(
  context: PsalmodyContext,
  hour: OfficeHour,
  lang: 'en' | 'la' = 'en',
): ProperPsalmodyResolution | null {
  if (hour === 'lauds') {
    const proper = LAUDS_PROPER_PSALTER[
      context.key as keyof typeof LAUDS_PROPER_PSALTER
    ];
    if (proper) return { units: proper.units, source: 'proper', key: context.key };

    const seasonal = LAUDS_SEASONAL_PSALTER[
      context.key as keyof typeof LAUDS_SEASONAL_PSALTER
    ];
    if (seasonal) {
      return { units: seasonal.units, source: 'season', key: context.key };
    }
  }

  if (hour === 'terce' || hour === 'sext' || hour === 'none') {
    const proper = DAYTIME_PROPER_PSALTER[
      context.key as keyof typeof DAYTIME_PROPER_PSALTER
    ];
    if (proper) return { units: proper, source: 'proper', key: context.key };

    const seasonal = DAYTIME_SEASONAL_PSALTER[
      context.key as keyof typeof DAYTIME_SEASONAL_PSALTER
    ];
    if (seasonal) return { units: seasonal, source: 'season', key: context.key };
  }

  if (hour === 'readings') {
    const seasonalKey = context.key as OfficeOfReadingsSeasonal;
    const seasonal = lang === 'en'
      ? (OFFICE_OF_READINGS_ENGLISH_OVERRIDES as
          Partial<Record<OfficeOfReadingsSeasonal, PsalmodiaUnit[]>>)[seasonalKey]
        ?? OFFICE_OF_READINGS_SEASONAL_PSALTER[seasonalKey]
      : OFFICE_OF_READINGS_SEASONAL_PSALTER[seasonalKey];
    if (seasonal) {
      return { units: seasonal, source: 'season', key: context.key };
    }

    // A printed celebration proper outranks both the seasonal four-week row
    // and rank-based Common selection. This includes Sundays with a unique
    // Office, notably the Second Sunday of Easter.
    const proper = OFFICE_OF_READINGS_PROPER_PSALTER[
      context.key as OfficeOfReadingsProper
    ];
    if (proper) {
      return { units: proper, source: 'proper', key: context.key };
    }

    if (context.rank !== 'SOLEMNITY' && context.rank !== 'FEAST'
      && ['advent', 'christmas', 'lent', 'easter'].includes(context.season)) {
      const cycle = OFFICE_OF_READINGS_SEASONAL_CYCLE[context.psalterWeek]
        ?.[context.celebrationDate.getUTCDay()];
      if (cycle) return { units: cycle, source: 'season', key: 'historicalPsalms' };
    }

    if (context.rank !== 'SOLEMNITY' && context.rank !== 'FEAST') return null;
    const common = officeOfReadingsCommon(context);
    if (common) {
      return {
        units: OFFICE_OF_READINGS_COMMON_PSALTER[common],
        source: READINGS_COMMON_BY_PROPER_KEY[context.key] ? 'proper' : 'common',
        key: common,
      };
    }
  }

  if (hour === 'vespers') {
    const month = context.celebrationDate.getUTCMonth() + 1;
    const day = context.celebrationDate.getUTCDate();
    const isChristmasOctaveVespers = context.season === 'christmas'
      && month === 12 && day >= 26 && day <= 31
      && context.key !== 'holy_family_of_jesus_mary_and_joseph';
    if (isChristmasOctaveVespers) {
      return {
        units: VESPERS_SEASONAL_PSALTER.christmasOctave.units,
        source: 'season',
        key: 'christmasOctave',
      };
    }

    const kind = context.vespersKind === 'first' ? 'first' : 'second';
    const properOffices = VESPERS_PROPER_PSALTER[context.key as VespersProper] as
      Partial<Record<'first' | 'second', HourPsalterAssignment>> | undefined;
    const proper = properOffices?.[kind];
    if (proper) {
      return { units: proper.units, source: 'proper', key: context.key };
    }

    if (context.rank !== 'SOLEMNITY' && context.rank !== 'FEAST') return null;

    // Feasts have one Vespers and may direct it to a Common. Solemnities have
    // two Vespers and commonly carry proper assignments; do not manufacture
    // either one from a saint category unless a proper directive is recorded.
    if (context.rank === 'FEAST') {
      const common = officeOfReadingsCommon(context);
      if (common) {
        return { units: VESPERS_COMMON_PSALTER[common].units, source: 'common', key: common };
      }
    }
  }

  return null;
}
