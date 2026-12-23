/**
 * Standalone Canonical Liturgical Office Structural Engine (GILH)
 *
 * Constructs the canonical sequence of Block objects for any Liturgical Hour:
 * - Lauds (Morning Prayer)
 * - Vespers (Evening Prayer)
 * - Compline (Night Prayer)
 * - Ora Media (Terce / Sext / None)
 * - Office of Readings
 *
 * Runs 100% offline using local data sources (psalter-schema, local psalms, GABC data).
 *
 * OCO (Ordo Cantus Officii) is the ground truth for psalm/canticle assignments.
 * GILH provides the structural rubrics.
 */

import type { Block } from '@/lib/types';
import { COMPLEMENTARY_PSALMODY, DAYTIME_PSALTER, OFFICE_OF_READINGS_PSALTER, PSALTER_SCHEMA, COMPLINE_PSALMS, SUNDAY_FIRST_VESPERS } from './data/psalter-schema';
import { getPsalmText, getCanticleText } from '@/lib/psalm-tones/psalm-index';
import { getProperHymn } from './data/hymns';
import { getLatinPsalmText, getLatinCanticleText, getLatinGospelCanticleText } from './latin-texts';
import { getEnglishGospelCanticleText } from './english-canticles';
import type { GospelCanticle } from './english-canticles';
import { getLiturgicalContext } from './calendar-context';
import type { OfficeHour } from './calendar-context';
import { getOfflineProper } from './offline-propers';
import { buildInvitatoryBlocks } from './invitatory';
import type { InvitatoryChant } from './invitatory';
import { defaultTonePointing } from './default-tone';
import { resolveProperPsalmody } from './proper-psalmody';
import {
  COMPLINE_GOSPEL_ANTIPHON,
  COMPLINE_ORDINARY,
  COMPLINE_RESPONSORY,
  COMPLINE_TRANSLATION_NOTICE,
  COMPLINE_WEEKDAY_SOLEMNITY_PRAYER,
  TE_DEUM,
  complineMarianAntiphon,
  type ComplineDay,
} from './data/ordinary';
import { getLatinOfficeReadings } from './latin-office-readings';
import { getMachineEnglishOfficeReadings } from './machine-office-readings';
import { getLatinDaytimeText } from './latin-daytime';
import { getCorpusGospelCanticle, getCorpusHour, getCorpusLatinCanticle, PROVISIONAL_NOTICE, withLatinStrophes } from './horarum-corpus';

export interface OfficeSpec {
  date: Date;
  hour: OfficeHour;
  lang?: 'en' | 'la';
  collection?: 'grail' | 'abbey';
  psalterWeek?: 1 | 2 | 3 | 4;
  rank?: 'SOLEMNITY' | 'SUNDAY' | 'FEAST' | 'MEMORIAL' | 'FERIAL';
  saintName?: string;
  /**
   * The one daytime hour normally uses the four-week psalter. When another
   * daytime hour is also celebrated, set this to `complementary` for that
   * additional hour (GILH 81–82).
   */
  daytimePsalmody?: 'psalter' | 'complementary';
  /**
   * The Invitatory begins whichever of Lauds or the Office of Readings is
   * celebrated first (GILH 35). For compatibility, omission means Lauds is
   * the first office; pass true for Readings-first or false for Lauds-after-
   * Readings.
   */
  includeInvitatory?: boolean;
  /**
   * The day's invitatory antiphon and its psalm tone, already resolved from
   * OCO and Gregobase. The engine assembles the Invitatory but does not look
   * it up: the chant indexes live under `app/api/ibreviary`, and `lib/` is
   * not to reach into them. If the office begins with the Invitatory and this
   * is absent, the section names the gap rather than inventing a psalm.
   */
  invitatory?: InvitatoryChant | null;
}

const generateId = () => Math.random().toString(36).substring(2, 11);

const WEEKDAY_KEYS = [
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
] as const satisfies readonly ComplineDay[];

// ── Liturgical Day Name ───────────────────────────────────────────────────────

const ORDINAL_NAMES = [
  '', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh',
  'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth',
  'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth',
  'Twentieth', 'Twenty-first', 'Twenty-second', 'Twenty-third', 'Twenty-fourth',
  'Twenty-fifth', 'Twenty-sixth', 'Twenty-seventh', 'Twenty-eighth', 'Twenty-ninth',
  'Thirtieth', 'Thirty-first', 'Thirty-second', 'Thirty-third', 'Thirty-fourth',
];

const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Return a proper liturgical day name string like:
 *   "Monday of the Seventeenth Week in Ordinary Time"
 *   "Easter Sunday"
 *   "Third Sunday of Advent"
 * Falls back to a generic string when the season is uncertain.
 */
function getLiturgicalDayName(date: Date): string {
  const y = date.getUTCFullYear();
  const dayOfWeek = date.getUTCDay();
  const dayName = DAY_NAMES_EN[dayOfWeek];

  const easter = getEasterDate(y);
  const ashWednesday = new Date(easter.getTime() - 46 * 24 * 60 * 60 * 1000);
  const pentecost = new Date(easter.getTime() + 49 * 24 * 60 * 60 * 1000);
  const advent1 = getAdvent1(y);

  // Jan 6 anchor
  const jan6 = new Date(Date.UTC(y, 0, 6));
  const dayOfWeekJan6 = jan6.getUTCDay();
  const baptismSunday = new Date(Date.UTC(y, 0, 6 + (7 - dayOfWeekJan6) % 7));
  const otStart = new Date(Date.UTC(baptismSunday.getUTCFullYear(), baptismSunday.getUTCMonth(), baptismSunday.getUTCDate() + 1));
  const trinityWeekStart = new Date(pentecost.getTime() + 7 * 24 * 60 * 60 * 1000);

  // Advent
  if (date >= advent1) {
    const advWeek = Math.floor((date.getTime() - advent1.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
    const weekOrd = ORDINAL_NAMES[Math.min(advWeek, 4)] || `Week ${advWeek}`;
    if (dayOfWeek === 0) return `${weekOrd} Sunday of Advent`;
    return `${dayName} of the ${weekOrd} Week of Advent`;
  }

  // Christmas Season — Dec 25 to Jan 5 (approx)
  const dec25 = new Date(Date.UTC(y, 11, 25));
  const jan5 = new Date(Date.UTC(y + 1, 0, 6));
  if ((date >= dec25) || (date < otStart && date >= new Date(Date.UTC(y, 0, 1)) && date < jan5)) {
    return 'Christmas Season';
  }

  // Ash Wednesday / Lent
  const ashWedStr = ashWednesday.toISOString().split('T')[0];
  const dateStr = date.toISOString().split('T')[0];
  if (dateStr === ashWedStr) return 'Ash Wednesday';

  if (date >= ashWednesday && date < easter) {
    const lentWeeks = Math.floor((date.getTime() - ashWednesday.getTime()) / (7 * 24 * 60 * 60 * 1000));
    // Palm Sunday is day before Holy Week
    const palmSunday = new Date(easter.getTime() - 7 * 24 * 60 * 60 * 1000);
    if (date >= palmSunday) return 'Holy Week';
    const weekNum = lentWeeks + 1;
    const weekOrd = ORDINAL_NAMES[Math.min(weekNum, 6)] || `Week ${weekNum}`;
    if (dayOfWeek === 0) return `${weekOrd} Sunday of Lent`;
    return `${dayName} of the ${weekOrd} Week of Lent`;
  }

  // Easter
  const easterStr = easter.toISOString().split('T')[0];
  if (dateStr === easterStr) return 'Easter Sunday';
  if (date > easter && date < pentecost) {
    const easterWeek = Math.floor((date.getTime() - easter.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
    const weekOrd = ORDINAL_NAMES[Math.min(easterWeek, 7)] || `Week ${easterWeek}`;
    if (dayOfWeek === 0) return `${weekOrd} Sunday of Easter`;
    return `${dayName} of the ${weekOrd} Week of Easter`;
  }

  // Pentecost
  const pentStr = pentecost.toISOString().split('T')[0];
  if (dateStr === pentStr) return 'Pentecost Sunday';

  // Ordinary Time — early (before Ash Wednesday)
  if (date >= otStart && date < ashWednesday) {
    const weekCount = Math.floor((date.getTime() - otStart.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
    const weekOrd = ORDINAL_NAMES[weekCount] || `${weekCount}th`;
    if (dayOfWeek === 0) return `${weekOrd} Sunday in Ordinary Time`;
    return `${dayName} of the ${weekOrd} Week in Ordinary Time`;
  }

  // Ordinary Time — later (after Pentecost)
  if (date >= trinityWeekStart && date < advent1) {
    // Count from the week where OT Week 10 began (roughly Trinity Sunday week + 1)
    const weeksFromTrinity = Math.floor((date.getTime() - trinityWeekStart.getTime()) / (7 * 24 * 60 * 60 * 1000));
    // OT weeks resume at ~Week 10 after Pentecost
    // Compute how many OT weeks elapsed total in OT1 before Ash Wed
    const otWeek1Count = Math.floor((ashWednesday.getTime() - otStart.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1;
    const weekCount = otWeek1Count + weeksFromTrinity + 1;
    const weekOrd = ORDINAL_NAMES[weekCount] || `${weekCount}th`;
    if (dayOfWeek === 0) return `${weekOrd} Sunday in Ordinary Time`;
    return `${dayName} of the ${weekOrd} Week in Ordinary Time`;
  }

  return `${dayName} in Ordinary Time`;
}


// ── Moveable Date Helpers ─────────────────────────────────────────────────────
// Used only by getLiturgicalDayName above. The psalter week itself comes from
// romcal, via calendar-context.

function getEasterDate(year: number): Date {
  // Computus (Gregorian)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function getAdvent1(year: number): Date {
  // First Sunday of Advent = 4 Sundays before Christmas (Dec 25)
  const christmas = new Date(Date.UTC(year, 11, 25));
  const dow = christmas.getUTCDay(); // 0=Sun
  const daysBack = dow === 0 ? 22 : dow + 21;
  return new Date(Date.UTC(year, 11, 25 - daysBack));
}

const latinPsalm = (id: number | string, verses?: string): string | null => {
  const text = getLatinPsalmText(id, verses);
  return text && withLatinStrophes(text, id);
};

// ── Gospel Canticle Loader ────────────────────────────────────────────────────

function getGospelCanticleText(canticleName: GospelCanticle, lang: 'en' | 'la'): string {
  // Latin and English have separate sources, and neither may stand in for the
  // other. The English branch used to look under a `lypsautierant/psautier/`
  // path left behind when the submodule was vendored, miss, and then fall
  // through to `jgabc-psalms/<name>.txt` — which is Latin. An English Vespers
  // therefore printed the Magnificat in Latin.
  const text = lang === 'la'
    ? getCorpusGospelCanticle(canticleName) || getLatinGospelCanticleText(canticleName)
    : getEnglishGospelCanticleText(canticleName);
  if (text) return text;

  // Two verses, so a missing source is obvious on the page rather than a
  // blank block, and the office can still be prayed from it.
  const opening: Record<GospelCanticle, { en: string; la: string }> = {
    'Benedictus': {
      la: 'Benedíctus Dóminus Deus Israël, * quia visitávit et fecit redemptiónem plebis suæ.',
      en: 'Blessed be the Lord God of Israel:\nfor he has visited his people and redeemed them;',
    },
    'Magnificat': {
      la: 'Magníficat * ánima mea Dóminum.\nEt exsultávit spíritus meus * in Deo salutári meo.',
      en: 'My soul proclaims the greatness of the Lord,\nand my spirit rejoices in God my Savior,',
    },
    'Nunc dimittis': {
      la: 'Nunc dimíttis servum tuum, Dómine, * secúndum verbum tuum in pace.',
      en: 'Now you dismiss your servant in peace,\naccording to your word, O Master;',
    },
  };
  const fallback = opening[canticleName];
  if (!fallback) return `[${canticleName}]`;
  return lang === 'la' ? fallback.la : fallback.en;
}

// ── Main Generator ────────────────────────────────────────────────────────────

/**
 * Generate canonical office blocks for the requested hour.
 */
export async function generateCanonicalOffice(spec: OfficeSpec): Promise<Block[]> {
  const { hour, lang = 'en', collection = 'grail' } = spec;

  // Resolve one authoritative calendar context. Evening precedence can move
  // Vespers and Compline to a coming Sunday or solemnity, so the hour is part
  // of context resolution rather than an after-the-fact Saturday adjustment.
  const calendar = await getLiturgicalContext(spec.date, hour);
  const proper = lang === 'en' ? getOfflineProper(calendar, hour) : { sourceFiles: [] };
  const longReadings = hour === 'readings'
    ? lang === 'la'
      ? getLatinOfficeReadings(calendar)
      : getMachineEnglishOfficeReadings(calendar)
    : null;
  const translationNotice = longReadings
    && 'translationNotice' in longReadings
    && typeof longReadings.translationNotice === 'string'
    ? longReadings.translationNotice
    : null;
  const rank = spec.rank || calendar.rank;
  // A Latin office names its day in Latin. An explicit spec.saintName still wins.
  const saintName = spec.saintName || (lang === 'la' ? calendar.latinName : calendar.name);
  const isSolemnityOrFeast = rank === 'SOLEMNITY' || rank === 'FEAST';
  const civilDay = WEEKDAY_KEYS[calendar.celebrationDate.getUTCDay()] ?? 'sunday';
  const complineDay: ComplineDay | null = hour === 'compline'
    ? calendar.vespersKind === 'first'
      ? 'saturday'
      : calendar.vespersKind === 'second'
        ? 'sunday'
        : civilDay
    : null;
  const complineOrdinary = complineDay ? COMPLINE_ORDINARY[complineDay] : null;
  const latinDaytime = lang === 'la' && (hour === 'terce' || hour === 'sext' || hour === 'none')
    ? getLatinDaytimeText(calendar, hour)
    : null;

  // The day's own texts as the Liturgia Horarum prints them (englishPsalter's
  // reading of it). They fill what the sources above do not hold; a part taken
  // in machine English is named as such once, after the concluding prayer.
  const corpus = getCorpusHour(calendar, hour, lang);
  let provisionalEnglish = false;
  const fromCorpus = (part: { text: string; provisional: boolean } | undefined): string | undefined => {
    if (!part) return undefined;
    provisionalEnglish ||= part.provisional;
    return part.text;
  };

  // Lauds of solemnities and feasts uses Sunday Week I psalmody. Their Vespers
  // and Office of Readings resolve a proper/Common/seasonal corpus below; an
  // unsupported celebration remains an explicit gap rather than being given
  // Sunday psalmody.
  const effectiveDayOfWeek = isSolemnityOrFeast ? 0 : calendar.celebrationDate.getUTCDay();
  const effectivePsalterWeek: 1 | 2 | 3 | 4 = isSolemnityOrFeast
    ? 1
    : (spec.psalterWeek || calendar.psalterWeek);

  const blocks: Block[] = [];

  // ── 1. Heading & Subheading ────────────────────────────────────────────────────────
  const hourLabels: Record<string, string> = {
    lauds: 'LAUDS — Morning Prayer',
    vespers: 'VESPERS — Evening Prayer',
    compline: 'COMPLINE — Night Prayer',
    terce: 'TERCE — Midmorning Prayer',
    sext: 'SEXT — Midday Prayer',
    none: 'NONE — Midafternoon Prayer',
    readings: 'OFFICE OF READINGS',
  };
  blocks.push({ id: generateId(), type: 'heading', content: hourLabels[hour] || hour.toUpperCase() });

  // Calendar date display (e.g. "Monday, July 27, 2026")
  const dateDisplayOptions: Intl.DateTimeFormatOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' };
  const dateDisplay = spec.date.toLocaleDateString('en-US', dateDisplayOptions);
  blocks.push({ id: generateId(), type: 'subheading', content: dateDisplay });

  // Liturgical day name (e.g. "Monday of the Seventeenth Week in Ordinary Time")
  const liturgicalDayName = saintName || getLiturgicalDayName(spec.date);
  blocks.push({ id: generateId(), type: 'subheading', content: liturgicalDayName });

  // Service name (e.g. "Evening Prayer")
  const serviceNames: Record<string, string> = {
    lauds: 'Morning Prayer',
    vespers: 'Evening Prayer',
    compline: 'Night Prayer',
    terce: 'Midmorning Prayer',
    sext: 'Midday Prayer',
    none: 'Midafternoon Prayer',
    readings: 'Office of Readings',
  };
  blocks.push({ id: generateId(), type: 'subheading', content: serviceNames[hour] || hour });

  if (hour === 'compline' && lang === 'en') {
    blocks.push({
      id: generateId(), type: 'rubric', content: COMPLINE_TRANSLATION_NOTICE,
    });
  }

  // Easter Sunday does not use the ordinary hymn–psalmody–two-lesson shape.
  // The book says that this office begins immediately with four readings
  // from the Paschal Vigil, with their chants and prayers. Model that order
  // directly; an unavailable language gets visible gaps in the same shape.
  if (hour === 'readings' && calendar.key === 'easter_sunday') {
    if (translationNotice) {
      blocks.push({
        id: generateId(), type: 'rubric',
        content: translationNotice,
      });
    }
    blocks.push({
      id: generateId(), type: 'rubric',
      content: longReadings?.introductoryRubric
        ?? (lang === 'la'
          ? '[Vigilia Officii lectionis dominicæ Paschæ in fontibus localibus nondum adest.]'
          : '[The four-reading Easter Vigil form of the Office of Readings is not yet present in the English offline corpus.]'),
    });
    const labels = ['I', 'II', 'III', 'IV'];
    for (let index = 0; index < 4; index++) {
      const lesson = longReadings?.structure === 'easterVigil'
        ? longReadings.lessons?.[index]
        : undefined;
      blocks.push({ id: generateId(), type: 'heading', content: `READING ${labels[index]}` });
      blocks.push({
        id: generateId(), type: lesson?.reading ? 'text' : 'rubric',
        content: lesson?.reading
          ?? (lang === 'la' ? '[Lectio vigiliæ paschalis nondum adest.]' : '[Easter Vigil reading not present.]'),
      });
      if (index < 3) {
        blocks.push({ id: generateId(), type: 'heading', content: 'RESPONSE' });
        blocks.push({
          id: generateId(), type: lesson?.response ? 'text' : 'rubric',
          content: lesson?.response
            ?? (lang === 'la' ? '[Canticum post lectionem nondum adest.]' : '[Canticle after the reading not present.]'),
        });
      }
      if (index < 2) {
        blocks.push({ id: generateId(), type: 'heading', content: 'PRAYER' });
        blocks.push({
          id: generateId(), type: lesson?.prayer ? 'text' : 'rubric',
          content: lesson?.prayer
            ?? (lang === 'la' ? '[Oratio post canticum nondum adest.]' : '[Prayer after the canticle not present.]'),
        });
      }
    }
    blocks.push({ id: generateId(), type: 'heading', content: 'TE DEUM' });
    blocks.push({ id: generateId(), type: 'text', content: TE_DEUM[lang] });
    blocks.push({ id: generateId(), type: 'heading', content: 'CONCLUDING PRAYER' });
    blocks.push({
      id: generateId(), type: longReadings?.concludingPrayer ? 'text' : 'rubric',
      content: longReadings?.concludingPrayer
        ?? (lang === 'la' ? '[Oratio conclusiva nondum adest.]' : '[Concluding prayer not present.]'),
    });
    return blocks;
  }

  // ── 2. Opening Verse ─────────────────────────────────────────────────────
  // The Invitatory opens whichever of Lauds or the Office of Readings is said
  // first and *replaces* "Deus in adiutorium" (GILH 34–35). The historical
  // default remains Lauds-first, but callers can designate Readings instead.
  const includeInvitatory = spec.includeInvitatory ?? hour === 'lauds';
  if (includeInvitatory && (hour === 'lauds' || hour === 'readings')) {
    blocks.push(...buildInvitatoryBlocks(lang, spec.invitatory, generateId));
  } else {
    blocks.push({ id: generateId(), type: 'heading', content: 'INTRODUCTION' });
    const alleluia = calendar.season === 'lent' ? '' : lang === 'la' ? ' Allelúia.' : ' Alleluia.';
    const introText = (lang === 'la'
      ? 'V. Deus, in adiutórium meum inténde.\nR. Dómine, ad adiuvándum me festína.\nGlória Patri, et Fílio, et Spirítui Sancto: sicut erat in princípio, et nunc et semper, et in sǽcula sæculórum. Amen.'
      : 'God, + come to my assistance. — Lord, make haste to help me. Glory be to the Father, and to the Son, and to the Holy Spirit, as it was in the beginning, is now, and ever shall be, world without end. Amen.') + alleluia;
    blocks.push({ id: generateId(), type: 'text', content: introText });
    if (hour === 'compline') {
      blocks.push({ id: generateId(), type: 'heading', content: 'EXAMINATION OF CONSCIENCE' });
      blocks.push({
        id: generateId(), type: 'rubric',
        content: lang === 'la'
          ? 'Fit conscientiæ discussio vel inseritur actus pænitentialis.'
          : 'An examination of conscience is made. In a communal celebration a penitential rite may follow.',
      });
    }
  }

  // ── 3. Hymn ──────────────────────────────────────────────────────────────
  blocks.push({ id: generateId(), type: 'heading', content: 'HYMN' });
  blocks.push({
    id: generateId(), type: 'hymn',
    content: proper.hymn || getProperHymn(effectiveDayOfWeek, hour, lang),
  });

  // ── 4. Psalmody ──────────────────────────────────────────────────────────
  blocks.push({ id: generateId(), type: 'heading', content: 'PSALMODY' });

  const dayName = WEEKDAY_KEYS[effectiveDayOfWeek] || 'sunday';

  if (hour === 'compline') {
    // After First Vespers use Sunday I Compline (Pss 4, 134); after Second
    // Vespers use Sunday II (Ps 91), regardless of the civil weekday on which
    // a solemnity falls. Other nights retain the weekday cycle.
    const compUnits = COMPLINE_PSALMS[complineDay!] || COMPLINE_PSALMS.sunday;
    for (let i = 0; i < compUnits.length; i++) {
      const unit = compUnits[i];
      const antNum = i + 1;
      const tone = unit.defaultTone || '8.G';
      const appointed = calendar.season === 'easter'
        ? { en: 'Alleluia, alleluia, alleluia.', la: 'Allelúia, allelúia, allelúia.' }
        : complineOrdinary!.psalmAntiphons[i];
      const label = compUnits.length > 1 ? `Ant. ${antNum}:` : 'Ant.';
      const antText = `${label} ${appointed[lang]}`;

      blocks.push({ id: generateId(), type: 'antiphon', content: antText, place: String(antNum) });

      const textContent = lang === 'la'
        ? (latinPsalm(unit.id, unit.verses) || `[Psalmus ${unit.id}]`)
        : (getPsalmText(unit.id, collection, unit.verses)?.rawText || `[Psalm ${unit.id}]`);

      blocks.push({
        id: generateId(), type: 'psalm',
        content: textContent,
        psalmNumber: unit.id,
        ...defaultTonePointing(tone),
        lang,
      });

      blocks.push({ id: generateId(), type: 'antiphon', content: antText, place: String(antNum) });
    }

  } else if (hour === 'lauds' || hour === 'vespers') {
    const needsProperVespersPsalmody = hour === 'vespers' && isSolemnityOrFeast;
    const resolvedMajorPsalmody = resolveProperPsalmody(calendar, hour, lang);
    const resolvedVespersPsalmody = hour === 'vespers'
      ? resolvedMajorPsalmody
      : null;
    if (needsProperVespersPsalmody && !resolvedVespersPsalmody) {
      blocks.push({
        id: generateId(), type: 'rubric',
        content: lang === 'la'
          ? '[Psalmódia propria vel de Communi huius celebrationis in fontibus localibus nondum adest.]'
          : '[The proper or Common Vespers psalmody for this celebration is not yet present in the offline corpus.]',
      });
    } else {
    // Major Hours: 4-week psalter assignments
    const weekData = PSALTER_SCHEMA[effectivePsalterWeek]?.[effectiveDayOfWeek]
                  || PSALTER_SCHEMA[1][0];
    const baseHourData = hour === 'lauds'
      ? resolvedMajorPsalmody
        ? { units: resolvedMajorPsalmody.units }
        : weekData.lauds
      : resolvedVespersPsalmody
        ? { units: resolvedVespersPsalmody.units }
      : calendar.rank === 'SUNDAY' && calendar.isFirstVespers
        ? SUNDAY_FIRST_VESPERS[effectivePsalterWeek]
        : weekData.vespers;
    // On Sundays of Lent, Second Vespers replaces the Apocalypse canticle
    // with the Christ-hymn from 1 Peter 2:21-24. This is a seasonal rule, not
    // a proper attached to an individual Sunday.
    const hourData = hour === 'vespers'
      && calendar.rank === 'SUNDAY'
      && !calendar.isFirstVespers
      && calendar.season === 'lent'
      ? { units: [
          baseHourData.units[0],
          baseHourData.units[1],
          { type: 'nt-canticle' as const, id: '8', title: 'NT Canticle (1 Pet 2:21-24)', defaultTone: '8.G' },
        ] as typeof baseHourData.units }
      : baseHourData;

    for (let i = 0; i < hourData.units.length; i++) {
      const unit = hourData.units[i];
      const antNum = i + 1;
      const tone = unit.defaultTone || '8.G';
      const antLabel = lang === 'la' ? `Ant. ${antNum}.` : `Ant. ${antNum}:`;

      blocks.push({
        id: generateId(), type: 'antiphon',
        content: `${antLabel} ${unit.title}`,
        place: String(antNum),
      });

      // Psalm/canticle title rubric (e.g. "Psalm 11 God is the unfailing support")
      blocks.push({
        id: generateId(), type: 'rubric',
        content: unit.title,
      });

      // The unit's *type* has to be settled before its language. Testing
      // `lang === 'la'` first sent canticles through the psalm loader, where
      // their index was read as a psalm number: NT canticle 6 (Col 1:12-20)
      // came back as Psalm 6, silently, in every Latin Lauds and Vespers.
      const isCanticle = unit.type === 'ot-canticle' || unit.type === 'nt-canticle';
      const kind = unit.type === 'ot-canticle' ? 'ot' : 'nt';
      const slot = parseInt(unit.id, 10);

      // The schema stores the same Abbey identifiers used by the English
      // index, the Latin lookup and `/api/psalm-text`; no local slot-number
      // translation is permitted here.
      const num = slot;

      let textContent = '';
      if (isCanticle && lang === 'la') {
        textContent = getCorpusLatinCanticle(`${kind.toUpperCase()} ${num}`)
          || getLatinCanticleText(kind, num)
          || `[Canticum ${kind.toUpperCase()} ${unit.id} — ${unit.title} — nondum in fontibus latinis]`;
      } else if (isCanticle) {
        const c = getCanticleText(kind, isNaN(num) ? 1 : num);
        textContent = c?.rawText || `[${kind.toUpperCase()} Canticle ${unit.id} — ${unit.title}]`;
      } else if (lang === 'la') {
        // `unit.verses` matters here as much as it does in English: Psalm 27
        // is prayed as 1-6 and 7-14 on the same day, and without the range
        // both slots printed the whole psalm.
        textContent = latinPsalm(unit.id, unit.verses) || `[Psalmus ${unit.id}]`;
      } else {
        const p = getPsalmText(unit.id, collection, unit.verses);
        textContent = p?.rawText || `[Psalm ${unit.id}]`;
      }

      blocks.push({
        id: generateId(), type: 'psalm',
        content: textContent,
        // "OT 4" / "NT 6" is the form /api/psalm-text parses, so the editor's
        // "load Latin" and "load stressed English" buttons address the
        // canticle rather than the psalm that shares its index.
        psalmNumber: isCanticle ? `${kind.toUpperCase()} ${num}` : unit.id,
        ...defaultTonePointing(tone),
        lang,
      });

      blocks.push({
        id: generateId(), type: 'antiphon',
        content: `${antLabel} ${unit.title}`,
        place: String(antNum),
      });
    }
    }

  } else if (hour === 'terce' || hour === 'sext' || hour === 'none') {
    // Daytime Prayer always has three psalmodic units. The psalter is used at
    // the one hour celebrated; additional daytime hours use the complementary
    // series assigned to their hour.
    const solemnityUsesComplementary = rank === 'SOLEMNITY'
      && calendar.celebrationDate.getUTCDay() !== 0;
    const resolvedDaytimePsalmody = resolveProperPsalmody(calendar, hour, lang);
    const minorPsalms = spec.daytimePsalmody === 'complementary'
      ? COMPLEMENTARY_PSALMODY[hour]
      : resolvedDaytimePsalmody
        ? resolvedDaytimePsalmody.units
        : solemnityUsesComplementary
          ? COMPLEMENTARY_PSALMODY[hour]
          : (DAYTIME_PSALTER[spec.psalterWeek || calendar.psalterWeek]
          ?.[calendar.celebrationDate.getUTCDay()]
        || DAYTIME_PSALTER[1][0]);

    for (let i = 0; i < minorPsalms.length; i++) {
      const unit = minorPsalms[i];
      const tone = unit.defaultTone || '8.G';

      const daytimeAntiphon = calendar.season === 'lent'
        ? 'Ant.'
        : lang === 'la' ? 'Ant. Allelúia.' : 'Ant. Alleluia.';
      blocks.push({
        id: generateId(), type: 'antiphon',
        content: daytimeAntiphon,
        place: String(i + 1),
      });

      const textContent = lang === 'la'
        ? (latinPsalm(unit.id, unit.verses) || `[Psalmus ${unit.id}]`)
        : (getPsalmText(unit.id, collection, unit.verses)?.rawText || `[Psalm ${unit.id} — ${unit.title}]`);

      blocks.push({
        id: generateId(), type: 'psalm',
        content: textContent,
        psalmNumber: unit.id,
        ...defaultTonePointing(tone),
        lang,
      });

      blocks.push({
        id: generateId(), type: 'antiphon',
        content: daytimeAntiphon,
        place: String(i + 1),
      });
    }

  } else if (hour === 'readings') {
    // Office of Readings psalmody (Ol = Officium lectionis). The complete
    // ferial four-week cycle is local. Feasts and solemnities still require
    // their proper or Common; substituting a ferial day there would create a
    // complete-looking but liturgically false office.
    const resolvedPsalmody = resolveProperPsalmody(calendar, hour, lang);
    const dayOlPsalms = resolvedPsalmody?.units
      ?? (isSolemnityOrFeast
        ? undefined
        : OFFICE_OF_READINGS_PSALTER[spec.psalterWeek || calendar.psalterWeek]
            ?.[calendar.celebrationDate.getUTCDay()]);

    if (!dayOlPsalms) {
      blocks.push({
        id: generateId(), type: 'rubric',
        content: lang === 'la'
          ? '[Psalmódia propria vel de Communi Officii lectionis huius celebrationis in fontibus localibus nondum adest.]'
          : '[The proper or Common Office of Readings psalmody for this celebration is not yet present in the offline corpus.]',
      });
    }
    for (let i = 0; i < (dayOlPsalms?.length ?? 0); i++) {
      const unit = dayOlPsalms![i];
      const tone = unit.defaultTone || '8.G';
      const antNum = i + 1;

      blocks.push({
        id: generateId(), type: 'antiphon',
        content: `${lang === 'la' ? `Ant. ${antNum}.` : `Ant. ${antNum}:`} ${unit.title}`,
        place: String(antNum),
      });

      const textContent = lang === 'la'
        ? (latinPsalm(unit.id, unit.verses) || `[Psalmus ${unit.id}]`)
        : (getPsalmText(unit.id, collection, unit.verses)?.rawText || `[Psalm ${unit.id}]`);

      blocks.push({
        id: generateId(), type: 'psalm',
        content: textContent,
        psalmNumber: unit.id,
        ...defaultTonePointing(tone),
        lang,
      });

      blocks.push({
        id: generateId(), type: 'antiphon',
        content: `${lang === 'la' ? `Ant. ${antNum}.` : `Ant. ${antNum}:`} ${unit.title}`,
        place: String(antNum),
      });
    }
  }

  // ── 5. Short Reading (Capitulum) ─────────────────────────────────────────
  if (hour !== 'readings') {
    blocks.push({ id: generateId(), type: 'heading', content: 'READING' });
    const shortReading = hour === 'compline'
      ? complineOrdinary!.reading[lang]
      : latinDaytime?.reading
        // The psalter's English files give the citation alone; the corpus has the words.
        ?? (corpus?.reading
          ? [corpus.reading.citation, fromCorpus(corpus.reading)].filter(Boolean).join('\n')
          : undefined)
        ?? proper.reading;
    blocks.push({
      id: generateId(), type: shortReading ? 'text' : 'rubric',
      content: shortReading ?? (lang === 'la'
        ? '[Lectio brevis huius diei in fontibus localibus nondum adest.]'
        : '[The short reading for this day is not yet present in the offline corpus.]'),
    });

    if (hour === 'compline') {
      // Short Responsory for Compline
      blocks.push({ id: generateId(), type: 'heading', content: 'RESPONSORY' });
      blocks.push({
        id: generateId(), type: 'text',
        content: COMPLINE_RESPONSORY[calendar.season === 'easter' ? 'easter' : 'ordinary'][lang],
      });
    } else {
      // The short response is a required section of every hour. OCO chant is
      // injected by the API route for the major hours; name a corpus gap
      // explicitly instead of silently deleting the section.
      const isDaytime = hour === 'terce' || hour === 'sext' || hour === 'none';
      blocks.push({
        id: generateId(), type: 'heading',
        content: isDaytime ? 'VERSICLE' : 'RESPONSORY',
      });
      const corpusResponse = isDaytime ? corpus?.versicle : corpus?.responsory;
      const response = latinDaytime?.versicle ?? fromCorpus(corpusResponse) ?? proper.responsory;
      if (response) {
        // A responsory that comes with its chant is the one the book prints for
        // the day; the route leaves it in place.
        blocks.push(!latinDaytime?.versicle && corpusResponse?.gabcScore
          ? { id: generateId(), type: 'antiphon', content: response, gabcScore: corpusResponse.gabcScore }
          : { id: generateId(), type: 'text', content: response });
      } else {
        blocks.push({
          id: generateId(), type: 'rubric',
          content: lang === 'la'
            ? isDaytime
              ? '[Versiculus huius diei in fontibus localibus nondum adest.]'
              : '[Responsorium breve huius diei in fontibus localibus nondum adest.]'
            : isDaytime
              ? '[The versicle for this day is not yet present in the offline corpus.]'
              : '[The short responsory for this day is not yet present in the offline corpus.]',
        });
      }
    }
  } else {
    if (translationNotice) {
      blocks.push({
        id: generateId(), type: 'rubric',
        content: translationNotice,
      });
    }
    // The versicle turns the office from psalmody to attentive hearing of the
    // word (GILH 63). Its text varies with the day/season, but its position is
    // invariant and must not disappear merely because the local corpus lacks
    // that day's wording.
    blocks.push({ id: generateId(), type: 'heading', content: 'VERSICLE' });
    if (longReadings?.versicle) {
      blocks.push({ id: generateId(), type: 'text', content: longReadings.versicle });
    } else {
      blocks.push({
        id: generateId(), type: 'rubric',
        content: lang === 'la'
          ? '[Versiculus ante lectiones huius diei in fontibus localibus nondum adest.]'
          : '[The versicle before the readings for this day is not yet present in the offline corpus.]',
      });
    }

    // Office of Readings: add Reading I and Reading II placeholders
    blocks.push({ id: generateId(), type: 'heading', content: 'READING I' });
    blocks.push({
      id: generateId(), type: 'rubric',
      content: lang === 'la'
        ? '(Lectio prima e Scriptura Sacra)'
        : '(First Reading from Sacred Scripture)',
    });
    blocks.push({
      id: generateId(), type: longReadings?.readingOne ? 'text' : 'rubric',
      content: longReadings?.readingOne
        ?? (lang === 'la' ? '[Lectio biblica huius diei nondum adest.]' : '[Scripture reading for the day]'),
    });

    blocks.push({ id: generateId(), type: 'heading', content: 'RESPONSORY I' });
    blocks.push({
      id: generateId(), type: longReadings?.responsoryOne ? 'text' : 'rubric',
      content: longReadings?.responsoryOne
        ?? (lang === 'la' ? '[Responsorium post lectionem primam nondum adest.]' : '[Responsory]'),
    });

    blocks.push({ id: generateId(), type: 'heading', content: 'READING II' });
    blocks.push({
      id: generateId(), type: 'rubric',
      content: lang === 'la'
        ? '(Lectio altera e scriptis Patrum aut Doctorum Ecclesiæ)'
        : '(Second Reading from the Fathers or Doctors of the Church)',
    });
    blocks.push({
      id: generateId(), type: longReadings?.readingTwo ? 'text' : 'rubric',
      content: longReadings?.readingTwo
        ?? (lang === 'la' ? '[Lectio altera huius diei nondum adest.]' : '[Patristic reading for the day]'),
    });

    blocks.push({ id: generateId(), type: 'heading', content: 'RESPONSORY II' });
    blocks.push({
      id: generateId(), type: longReadings?.responsoryTwo ? 'text' : 'rubric',
      content: longReadings?.responsoryTwo
        ?? (lang === 'la' ? '[Responsorium post lectionem alteram nondum adest.]' : '[Responsory]'),
    });

    // Te Deum on Sundays outside Lent, feasts, solemnities, and every day
    // within the Easter and Christmas octaves; never merely because the day
    // is a memorial (GILH 68).
    const month = calendar.celebrationDate.getUTCMonth() + 1;
    const day = calendar.celebrationDate.getUTCDate();
    const isChristmasOctave = calendar.season === 'christmas'
      && ((month === 12 && day >= 26) || (month === 1 && day === 1));
    const isEasterOctave = calendar.season === 'easter' && calendar.seasonWeek === 1;
    const hasTeDeum = rank === 'SOLEMNITY' || rank === 'FEAST'
      || (rank === 'SUNDAY' && calendar.season !== 'lent')
      || isChristmasOctave || isEasterOctave;
    if (hasTeDeum) {
      blocks.push({ id: generateId(), type: 'heading', content: 'TE DEUM' });
      blocks.push({
        id: generateId(), type: 'text',
        content: TE_DEUM[lang],
      });
      blocks.push({
        id: generateId(), type: 'rubric',
        content: lang === 'la'
          ? 'Pars hymni a «Salvum fac pópulum tuum» ad finem ad libitum omitti potest.'
          : 'The concluding part of the hymn, from “Save your people, Lord” to the end, may be omitted.',
      });
    }
  }

  // ── 6. Gospel Canticle ───────────────────────────────────────────────────
  if (hour === 'lauds' || hour === 'vespers' || hour === 'compline') {
    const canticleName =
      hour === 'lauds' ? 'Benedictus'
      : hour === 'vespers' ? 'Magnificat'
      : 'Nunc dimittis';

    blocks.push({
      id: generateId(), type: 'heading',
      content: `GOSPEL CANTICLE — ${canticleName.toUpperCase()}`,
    });
    const corpusAntiphon = fromCorpus(corpus?.gospelAntiphon);
    const corpusGospelAntiphon = corpusAntiphon ? `Ant. ${corpusAntiphon}` : undefined;

    const canticlePlace = hour === 'lauds' ? 'B' : hour === 'vespers' ? 'M' : 'Nunc';

    const complineGospelAntiphon = hour === 'compline'
      ? `${COMPLINE_GOSPEL_ANTIPHON[lang]}${calendar.season === 'easter'
        ? lang === 'la' ? ' Allelúia.' : ' Alleluia.'
        : ''}`
      : null;

    // Antiphon for the canticle
    blocks.push({
      id: generateId(), type: 'antiphon',
      content: complineGospelAntiphon || proper.gospelAntiphon || corpusGospelAntiphon || (lang === 'la'
        ? (hour === 'lauds' ? 'Ant. Benedíctus Dóminus Deus Israël.'
            : hour === 'vespers' ? 'Ant. Magníficat ánima mea Dóminum.'
            : 'Ant. Salva nos, Dómine, vigilántes.')
        : (hour === 'lauds' ? 'Ant. Blessed be the Lord, the God of Israel.'
            : hour === 'vespers' ? 'Ant. My soul proclaims the greatness of the Lord.'
            : 'Ant. Save us, Lord, while we are awake.')),
      place: canticlePlace,
    });

    const canticleText = getGospelCanticleText(canticleName as GospelCanticle, lang);
    blocks.push({
      id: generateId(), type: 'psalm',
      content: canticleText,
      psalmNumber: canticleName,
      ...defaultTonePointing('8.G'),
      lang,
    });

    blocks.push({
      id: generateId(), type: 'antiphon',
      content: complineGospelAntiphon || proper.gospelAntiphon || corpusGospelAntiphon || (lang === 'la'
        ? (hour === 'lauds' ? 'Ant. Benedíctus Dóminus Deus Israël.'
            : hour === 'vespers' ? 'Ant. Magníficat ánima mea Dóminum.'
            : 'Ant. Salva nos, Dómine, vigilántes.')
        : (hour === 'lauds' ? 'Ant. Blessed be the Lord, the God of Israel.'
            : hour === 'vespers' ? 'Ant. My soul proclaims the greatness of the Lord.'
            : 'Ant. Save us, Lord, while we are awake.')),
      place: canticlePlace,
    });
  }

  // ── 7. Intercessions ─────────────────────────────────────────────────────
  if (hour === 'lauds' || hour === 'vespers') {
    blocks.push({ id: generateId(), type: 'heading', content: 'INTERCESSIONS' });
    const intercessions = fromCorpus(corpus?.intercessions);
    blocks.push({
      id: generateId(), type: intercessions ? 'text' : 'rubric',
      content: intercessions ?? (lang === 'la'
        ? '[Preces huius diei in fontibus localibus nondum adsunt.]'
        : '[The intercessions for this day are not yet present in the offline corpus.]'),
    });
    // Our Father
    blocks.push({ id: generateId(), type: 'heading', content: 'OUR FATHER' });
    blocks.push({
      id: generateId(), type: 'text',
      content: lang === 'la'
        ? 'Pater noster, qui es in cælis,\nsanctificétur nomen tuum;\nadvéniat regnum tuum;\nfiat volúntas tua, sicut in cælo, et in terra.\nPanem nostrum cotidiánum da nobis hódie;\net dimítte nobis débita nostra,\nsicut et nos dimíttimus debitóribus nostris;\net ne nos indúcas in tentatiónem;\nsed líbera nos a malo.'
        : 'Our Father, who art in heaven,\nhallowed be thy name;\nthy kingdom come,\nthy will be done on earth as it is in heaven.\nGive us this day our daily bread,\nand forgive us our trespasses,\nas we forgive those who trespass against us;\nand lead us not into temptation,\nbut deliver us from evil.',
    });
  }

  // ── 8. Concluding Prayer (Collecta) ─────────────────────────────────────
  const isWeekdaySolemnityCompline = hour === 'compline'
    && rank === 'SOLEMNITY'
    && calendar.celebrationDate.getUTCDay() !== 0;
  const concludingPrayer = hour === 'compline'
    ? (isWeekdaySolemnityCompline
      ? COMPLINE_WEEKDAY_SOLEMNITY_PRAYER[lang]
      : complineOrdinary!.prayer[lang])
    : latinDaytime?.prayer ?? proper.prayer ?? fromCorpus(corpus?.prayer);
  blocks.push({ id: generateId(), type: 'heading', content: 'CONCLUDING PRAYER' });
  blocks.push({
    id: generateId(), type: concludingPrayer ? 'text' : 'rubric',
    content: concludingPrayer ?? (lang === 'la'
      ? '[Oratio conclusiva huius diei in fontibus localibus nondum adest.]'
      : '[The concluding prayer for this day is not yet present in the offline corpus.]'),
  });
  if (provisionalEnglish) {
    blocks.push({ id: generateId(), type: 'rubric', content: PROVISIONAL_NOTICE });
  }

  // ── 9. Dismissal ─────────────────────────────────────────────────────────
  if (hour === 'compline') {
    blocks.push({ id: generateId(), type: 'heading', content: 'BLESSING' });
    blocks.push({
      id: generateId(), type: 'text',
      content: lang === 'la'
        ? 'Noctem quiétam et finem perféctum concédat nobis Dóminus omnípotens. ℟. Amen.'
        : 'May the all-powerful Lord grant us a restful night and a peaceful death. — Amen.',
    });
    blocks.push({ id: generateId(), type: 'heading', content: 'MARIAN ANTIPHON' });
    const marianAntiphon = complineMarianAntiphon(calendar.season);
    blocks.push({
      id: generateId(), type: 'text', content: marianAntiphon[lang],
    });
  } else {
    blocks.push({ id: generateId(), type: 'heading', content: 'DISMISSAL' });
    blocks.push({
      id: generateId(), type: 'text',
      content: lang === 'la'
        ? 'V. Benedicámus Dómino.\n℟. Deo grátias.'
        : 'If a priest or deacon presides, he dismisses the people:\nThe Lord be with you. — And with your spirit.\nMay almighty God bless you, the Father, and the Son, ✠ and the Holy Spirit. — Amen.\n\nGo in peace. — Thanks be to God.\n\nOtherwise:\nMay the Lord bless us, protect us from all evil and bring us to everlasting life. — Amen.',
    });
  }

  return blocks;
}
