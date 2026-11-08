/**
 * derive-context.ts
 *
 * Derives the OCO occasion code and related liturgical calendar context from
 * the iBreviary liturgical day name string + the request date.
 *
 * The main menu page is always fetched in English (see route.ts) so that the
 * regex patterns below can rely on fixed English phrase structure.
 */

import { FEAST_CALENDAR, ORDINALS, DAY_TO_FERIA } from './constants';
import {
  antiphonOccasionCodes, getCommonOccasionCode, getLiturgicalContext, getObservances,
  hymnOccasionCodes, invitatoryOccasionCodes, responsoryOccasionCodes,
} from '@/lib/liturgy/calendar-context';
import type { LiturgicalContext, OfficeHour } from '@/lib/liturgy/calendar-context';
import { hasOcoProper } from './gabc-lookup';

// ── Public types ───────────────────────────────────────────────────────────────

export interface AvailableOccasion {
  label: string;
  value: string;
}

export interface DerivedContext {
  occasionCode: string | null;
  ferialCode: string | null;
  availableOccasions: AvailableOccasion[];
  otWeekNum: number | null;
  liturgicalYear: 'a' | 'b' | 'c';
  /** romcal's reckoning of the day, or null if romcal failed. The chains below are built on it. */
  calendar: LiturgicalContext | null;
  /**
   * The OCO codes to try for each index, most specific first — the day's own
   * section, then its common, then the season, then the psalter.
   *
   * The iBreviary route used to pass one code, and that code came from the
   * name on iBreviary's main menu, **which is always the temporal day**: on 8
   * September 2026 the menu reads "Tuesday of the Twenty-Third Week in
   * Ordinary Time", not the Nativity of the Blessed Virgin Mary. The sanctoral
   * therefore reached the office only through `FEAST_CALENDAR`, a hand-kept
   * list of some sixty dates, and every memorial outside it sang the psalter:
   * Saint Peter Claver's *Frange esurienti* is filed under `9/9` and no part of
   * the route ever asked for it.
   */
  antiphonCodes: string[];
  hymnCodes: string[];
  responsoryCodes: string[];
  invitatoryCodes: string[];
}

/** The hour names the route accepts, mapped onto romcal's. */
export function officeHourOf(hour: string): OfficeHour {
  switch (hour.toLowerCase()) {
    case 'lauds': return 'lauds';
    case 'compline': return 'compline';
    case 'terce': return 'terce';
    case 'sext': return 'sext';
    case 'none': return 'none';
    case 'matins':
    case 'office-of-readings':
    case 'office_of_readings':
    case 'readings': return 'readings';
    default: return 'vespers';
  }
}

const CELEBRATION_NAME_FILLER = new Set([
  'saint', 'saints', 'the', 'of', 'and', 'apostle', 'apostles', 'evangelist',
  'bishop', 'doctor', 'church', 'virgin', 'martyr', 'martyrs', 'priest',
  'deacon', 'abbot', 'blessed', 'lord',
]);

function celebrationNameWords(name: string): string[] {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter(word => word && !CELEBRATION_NAME_FILLER.has(word));
}

/** True when two calendar titles refer to the same named celebration. */
export function celebrationNamesMatch(expected: string, actual: string): boolean {
  const expectedWords = celebrationNameWords(expected);
  const actualWords = new Set(celebrationNameWords(actual));
  if (!expectedWords.length || !actualWords.size) return false;
  const overlap = expectedWords.filter(word => actualWords.has(word)).length;
  return overlap >= Math.ceil(Math.min(expectedWords.length, actualWords.size) / 2);
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Derive OCO occasion code AND calendar context from the liturgical day name + date.
 *
 * @param liturgicalName - English liturgical name from the iBreviary main menu
 * @param hour           - Office hour (e.g. "vespers")
 * @param date           - Calendar date of the request
 */
export async function deriveContext(liturgicalName: string, hour: string, date: Date): Promise<DerivedContext> {
  // The date parts are read in UTC, as the rest of this file reads them. They
  // used to be read locally here and in `_parseFerialContext`, and the app is
  // deployed west of Greenwich, so `new Date('2026-04-07')` — UTC midnight —
  // answered Monday 6 April to `getDay()`. That shifted the whole Easter
  // octave and the dated days of late Advent onto the day before, and put
  // 1 December in the wrong year of the lectionary cycle.
  const m = date.getUTCMonth();
  const y = date.getUTCFullYear();
  const liturgicalStartYear = m >= 11 ? y : y - 1;
  const yearCycle = (['a', 'b', 'c'] as const)[((liturgicalStartYear - 2022) % 3 + 3) % 3];

  const ferialData = _parseFerialContext(liturgicalName, date, yearCycle);
  let ferialCode = ferialData.occasionCode;
  let otWeekNum = ferialData.otWeekNum;

  const feastDay   = date.getUTCDate();
  const feastMonth = date.getUTCMonth() + 1;
  const feastDateCode = `${feastDay}/${feastMonth}`;
  let feastCode: string | null = null;
  if (FEAST_CALENDAR[feastDateCode]) {
    feastCode = feastDateCode;
  }

  const availableOccasions: AvailableOccasion[] = [];

  // romcal's own reckoning of the day, which knows the sanctoral the menu name
  // does not show and which the four code chains are built from. A romcal
  // failure has always left this route working off the name alone, so it still
  // does: the chains come back empty and `populateGabc` falls to the single
  // code, as it did before there were chains.
  const officeHour = officeHourOf(hour);
  const calendar = await getLiturgicalContext(date, officeHour).catch(err => {
    console.error('Romcal error:', err);
    return null;
  });
  // Romcal is also the authority for evening precedence. This replaces the
  // old "every Saturday anticipates Sunday" arithmetic, and also handles a
  // solemnity's First Vespers on any weekday and collisions with Second
  // Vespers. The menu-name parser remains only as the network-failure fallback.
  if (calendar) {
    ferialCode = calendar.ferialOccasionCode;
    otWeekNum = calendar.season === 'ordinary' ? calendar.seasonWeek : null;
    const resolvedDateCode = `${calendar.celebrationDate.getUTCDate()}/${calendar.celebrationDate.getUTCMonth() + 1}`;
    feastCode = FEAST_CALENDAR[resolvedDateCode] ? resolvedDateCode : null;
  }
  const isFirstVespers = calendar?.isFirstVespers ?? false;

  // The day's own dated section — `9/9` for Saint Peter Claver — offered only
  // when OCO actually holds it. romcal has already resolved precedence, so an
  // optional memorial that was not taken up leaves this null and the day keeps
  // the feria.
  const datedProper = calendar?.properOccasionCode && hasOcoProper(calendar.properOccasionCode)
    ? calendar.properOccasionCode
    : null;

  try {
    // romcal returns the observed celebration first, then the optional
    // memorials that may be taken up in its place.
    const observances = await getObservances(calendar?.celebrationDate ?? date);
    const observed = observances[0];

    // A fixed sanctoral date does not automatically outrank the celebration
    // actually observed that year. For example, Ss. Philip and James (May 3)
    // can be displaced by an Easter Sunday, and St. Stephen can be displaced
    // by Holy Family. Romcal has already resolved that precedence.
    if (feastCode) {
      const configuredName = FEAST_CALENDAR[feastCode];
      const observedNames = [liturgicalName, ...observances.map(o => o.name)];
      const isObserved = observedNames.some(name => celebrationNamesMatch(configuredName, name));
      const hasCompetingObservance = observed.romcalRank !== 'WEEKDAY';
      if (hasCompetingObservance && !isObserved) feastCode = null;
    }

    if (ferialCode) {
      let shortName = liturgicalName;
      if (isFirstVespers) {
        shortName = `1st Vespers of ${calendar?.name ?? liturgicalName}`;
      }
      availableOccasions.push({ label: `Ferial/Sunday (${shortName})`, value: ferialCode });
    }

    for (const observance of observances) {
      if (!['MEMORIAL', 'OPTIONAL_MEMORIAL', 'FEAST'].includes(observance.romcalRank)) continue;
      // The celebration actually observed is offered under its own dated
      // section where OCO has one; the rest, and any celebration OCO does not
      // date, under the common. Offered only when some code can be named for
      // it: a menu entry matching nothing in the indexes would yield no chant.
      const ocoCode = (observance === observed ? datedProper : null) ?? getCommonOccasionCode(observance);
      if (ocoCode) availableOccasions.push({ label: `Memorial/Feast (${observance.name})`, value: ocoCode });
    }

    if (feastCode && !availableOccasions.find(o => o.label.includes('Feast') || o.label.includes('Memorial'))) {
      availableOccasions.push({ label: `Feast/Memorial (${FEAST_CALENDAR[feastCode]})`, value: feastCode });
    }
  } catch (err) {
    console.error('Romcal error:', err);
    if (feastCode) {
      availableOccasions.push({ label: `Feast/Memorial (${FEAST_CALENDAR[feastCode]})`, value: feastCode });
    }
    if (ferialCode) {
      let shortName = liturgicalName;
      if (isFirstVespers) {
        shortName = `1st Vespers of ${calendar?.name ?? liturgicalName}`;
      }
      availableOccasions.push({ label: `Ferial/Sunday (${shortName})`, value: ferialCode });
    }
  }

  // Memorials do not have First Vespers and are superseded by Sunday.
  //
  // `datedProper` is romcal's answer and `feastCode` the hand-kept list's; the
  // first covers the second and more besides, so it leads. Where neither names
  // the day, a memorial still has the common of its own class — a Pastor, a
  // Virgin — which the psalter does not, and that comes before the feria.
  const defaultOccasion = datedProper || feastCode
    || (calendar && getCommonOccasionCode(calendar)) || ferialCode;

  return {
    occasionCode: defaultOccasion,
    ferialCode,
    availableOccasions,
    otWeekNum,
    liturgicalYear: yearCycle,
    calendar,
    // First Vespers of a Sunday takes nothing from the Saturday's sanctoral,
    // and `getLiturgicalContext` has already moved the celebration onto the
    // Sunday for it, so the chains are the coming Sunday's either way.
    antiphonCodes: calendar ? antiphonOccasionCodes(calendar, officeHour) : [],
    hymnCodes: calendar ? hymnOccasionCodes(calendar, officeHour) : [],
    responsoryCodes: calendar ? responsoryOccasionCodes(calendar, officeHour) : [],
    invitatoryCodes: calendar ? invitatoryOccasionCodes(calendar) : [],
  };
}

// ── Internal helpers ──────────────────────────────────────────────────────────

function _parseFerialContext(
  liturgicalName: string,
  date: Date,
  yearCycle: 'a' | 'b' | 'c',
): { occasionCode: string | null; otWeekNum: number | null; liturgicalYear: 'a' | 'b' | 'c' } {
  const lower = liturgicalName.toLowerCase();
  const monthNum  = date.getUTCMonth();
  const dayOfMonth = date.getUTCDate();

  // ── Ordinary Time ────────────────────────────────────────────────────────────

  const ferialMatch = lower.match(
    /^(monday|tuesday|wednesday|thursday|friday|saturday)\s+of\s+the\s+([\w-]+)\s+week\s+in\s+ordinary\s+time/,
  );
  if (ferialMatch) {
    const feriaNum = DAY_TO_FERIA[ferialMatch[1]];
    const weekNum  = ORDINALS[ferialMatch[2]];
    if (feriaNum && weekNum) {
      const psalterWeek = ((weekNum - 1) % 4) + 1;
      console.log(`[OCO] ${liturgicalName} → psalterWeek ${psalterWeek}, feria ${feriaNum}, year ${yearCycle.toUpperCase()}`);
      return { occasionCode: `${psalterWeek}H${feriaNum}`, otWeekNum: weekNum, liturgicalYear: yearCycle };
    }
  }

  const sundayMatch = lower.match(/^([\w-]+)\s+sunday\s+in\s+ordinary\s+time/);
  if (sundayMatch) {
    const weekNum = ORDINALS[sundayMatch[1]];
    if (weekNum) {
      const psalterWeek = ((weekNum - 1) % 4) + 1;
      return { occasionCode: `${psalterWeek}H1`, otWeekNum: weekNum, liturgicalYear: yearCycle };
    }
  }

  // ── Advent Season ────────────────────────────────────────────────────────────

  const advFerialMatch = lower.match(
    /^(monday|tuesday|wednesday|thursday|friday|saturday)\s+of\s+the\s+([\w-]+)\s+week\s+of\s+advent/,
  );
  if (advFerialMatch) {
    const feriaNum = DAY_TO_FERIA[advFerialMatch[1]];
    const weekNum  = ORDINALS[advFerialMatch[2]];
    if (feriaNum && weekNum) {
      if (monthNum === 11 && dayOfMonth >= 17 && dayOfMonth <= 24) {
        return { occasionCode: `A-${dayOfMonth}/12`, otWeekNum: null, liturgicalYear: yearCycle };
      }
      return { occasionCode: `${weekNum}A${feriaNum}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  const advSundayMatch = lower.match(/^([\w-]+)\s+sunday\s+of\s+advent/);
  if (advSundayMatch) {
    const weekNum = ORDINALS[advSundayMatch[1]];
    if (weekNum) {
      return { occasionCode: `${weekNum}A1`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  // Special check for ferial late Advent by date (Dec 17-24)
  if (monthNum === 11 && dayOfMonth >= 17 && dayOfMonth <= 24 && date.getUTCDay() !== 0) {
    return { occasionCode: `A-${dayOfMonth}/12`, otWeekNum: null, liturgicalYear: yearCycle };
  }

  // ── Lent Season ──────────────────────────────────────────────────────────────

  const lentFerialMatch = lower.match(
    /^(monday|tuesday|wednesday|thursday|friday|saturday)\s+of\s+the\s+([\w-]+)\s+week\s+(?:of|in)\s+(?:lent|passiontide)/,
  );
  if (lentFerialMatch) {
    const feriaNum = DAY_TO_FERIA[lentFerialMatch[1]];
    const weekNum  = ORDINALS[lentFerialMatch[2]];
    if (feriaNum && weekNum) {
      return { occasionCode: `${weekNum}Q${feriaNum}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  const lentSundayMatch = lower.match(/^([\w-]+)\s+sunday\s+(?:of|in)\s+(?:lent|passiontide)/);
  if (lentSundayMatch) {
    const weekNum = ORDINALS[lentSundayMatch[1]];
    if (weekNum) {
      return { occasionCode: `${weekNum}Q1`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  // ── Easter Season ────────────────────────────────────────────────────────────

  const easterFerialMatch = lower.match(
    /^(monday|tuesday|wednesday|thursday|friday|saturday)\s+of\s+the\s+([\w-]+)\s+week\s+(?:of|in)\s+easter/,
  );
  if (easterFerialMatch) {
    const feriaNum = DAY_TO_FERIA[easterFerialMatch[1]];
    const weekNum  = ORDINALS[easterFerialMatch[2]];
    if (feriaNum && weekNum) {
      return { occasionCode: `${weekNum}P${feriaNum}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  const easterSundayMatch = lower.match(/^([\w-]+)\s+sunday\s+(?:of|in)\s+easter/);
  if (easterSundayMatch) {
    const weekNum = ORDINALS[easterSundayMatch[1]];
    if (weekNum) {
      return { occasionCode: `${weekNum}P1`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  // Easter Octave ferial
  if (
    lower.includes('octave of easter') || lower.includes('easter monday') ||
    lower.includes('easter tuesday') || lower.includes('easter wednesday') ||
    lower.includes('easter thursday') || lower.includes('easter friday') ||
    lower.includes('easter saturday')
  ) {
    const dayOfWeek = date.getUTCDay();
    if (dayOfWeek > 0) {
      return { occasionCode: `1P${dayOfWeek + 1}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  // ── Italian Name Fallbacks ───────────────────────────────────────────────────

  const IT_ORDINALS: Record<string, number> = {
    i:1, ii:2, iii:3, iv:4, v:5, vi:6, vii:7,
    prima:1, seconda:2, terza:3, quarta:4, quinta:5, sesta:6, settima:7,
    primo:1, secondo:2, terzo:3, quarto:4, quinto:5, sesto:6, settimo:7,
  };
  const IT_DAYS: Record<string, number> = {
    lunedi:2, lunedì:2, martedi:3, martedì:3, mercoledi:4, mercoledì:4,
    giovedi:5, giovedì:5, venerdi:6, venerdì:6, sabato:7,
  };

  if (lower.includes('avvento')) {
    const itAdv = lower.match(/^(lunedi|lunedì|martedi|martedì|mercoledi|mercoledì|giovedi|giovedì|venerdi|venerdì|sabato)\s+(?:della|del)\s+([\w-]+)\s+settimana/);
    if (itAdv) {
      const feriaNum = IT_DAYS[itAdv[1]], weekNum = IT_ORDINALS[itAdv[2]];
      if (feriaNum && weekNum) {
        if (monthNum === 11 && dayOfMonth >= 17 && dayOfMonth <= 24) {
          return { occasionCode: `A-${dayOfMonth}/12`, otWeekNum: null, liturgicalYear: yearCycle };
        }
        return { occasionCode: `${weekNum}A${feriaNum}`, otWeekNum: null, liturgicalYear: yearCycle };
      }
    }
    const itAdvSun = lower.match(/^([\w-]+)\s+domenica/);
    if (itAdvSun) {
      const weekNum = IT_ORDINALS[itAdvSun[1]];
      if (weekNum) return { occasionCode: `${weekNum}A1`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  } else if (lower.includes('quaresima')) {
    const itLent = lower.match(/^(lunedi|lunedì|martedi|martedì|mercoledi|mercoledì|giovedi|giovedì|venerdi|venerdì|sabato)\s+(?:della|del)\s+([\w-]+)\s+settimana/);
    if (itLent) {
      const feriaNum = IT_DAYS[itLent[1]], weekNum = IT_ORDINALS[itLent[2]];
      if (feriaNum && weekNum) return { occasionCode: `${weekNum}Q${feriaNum}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
    const itLentSun = lower.match(/^([\w-]+)\s+domenica/);
    if (itLentSun) {
      const weekNum = IT_ORDINALS[itLentSun[1]];
      if (weekNum) return { occasionCode: `${weekNum}Q1`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  } else if (lower.includes('pasqua')) {
    const itEaster = lower.match(/^(lunedi|lunedì|martedi|martedì|mercoledi|mercoledì|giovedi|giovedì|venerdi|venerdì|sabato)\s+(?:della|del)\s+([\w-]+)\s+settimana/);
    if (itEaster) {
      const feriaNum = IT_DAYS[itEaster[1]], weekNum = IT_ORDINALS[itEaster[2]];
      if (feriaNum && weekNum) return { occasionCode: `${weekNum}P${feriaNum}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
    const itEasterSun = lower.match(/^([\w-]+)\s+domenica/);
    if (itEasterSun) {
      const weekNum = IT_ORDINALS[itEasterSun[1]];
      if (weekNum) return { occasionCode: `${weekNum}P1`, otWeekNum: null, liturgicalYear: yearCycle };
    }
    if (lower.includes('ottava')) {
      const dayOfWeek = date.getUTCDay();
      if (dayOfWeek > 0) return { occasionCode: `1P${dayOfWeek + 1}`, otWeekNum: null, liturgicalYear: yearCycle };
    }
  }

  return { occasionCode: null, otWeekNum: null, liturgicalYear: yearCycle };
}
