/**
 * Checked-in, machine-produced English translations of the Latin lesson
 * corpus. Translation is a build-time editorial operation; rendering never
 * calls an AI service and never silently treats these texts as approved.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getCommonOccasionCode, type LiturgicalContext } from './calendar-context';
import { getLatinOfficeReadings, type LatinOfficeReadings } from './latin-office-readings';

export interface OfficeReadingReference {
  versicle?: string;
  readingOne?: string;
  responsoryOne?: string;
  readingTwo?: string;
  responsoryTwo?: string;
  structure?: 'easterVigil';
  introductoryRubric?: string;
  lessons?: Array<{ reading: string; response?: string; prayer?: string }>;
  concludingPrayer?: string;
  sourcePages: number[];
}

interface TranslationCorpus {
  meta: {
    notice: string;
  };
  translations: Record<string, { text: string }>;
  offices?: Record<string, OfficeReadingReference>;
}

export interface MachineEnglishOfficeReadings extends LatinOfficeReadings {
  translationNotice: string;
}

const CORPUS = path.join(
  process.cwd(),
  'lib', 'liturgy', 'data', 'machine-office-readings.en.json',
);

let corpusCache: TranslationCorpus | null | undefined;

export function officeReadingSourceHash(text: string): string {
  return crypto.createHash('sha256').update(text.normalize('NFC')).digest('hex');
}

/**
 * Structural source-selection key, not a civil-date exception. Its fields are
 * exactly the calendar facts that can change the temporal/sanctoral/Common
 * composition selected by the Latin resolver.
 */
export function officeReadingContextKey(context: LiturgicalContext): string {
  const date = context.celebrationDate;
  return [
    context.key,
    context.rank,
    context.season,
    context.seasonWeek ?? 0,
    context.psalterWeek,
    date.getUTCDay(),
    getCommonOccasionCode(context) ?? '',
    context.properOccasionCode ?? '',
    context.ferialOccasionCode,
  ].join('|');
}

function hash(text: string | undefined): string | undefined {
  return text ? officeReadingSourceHash(text) : undefined;
}

/** Compile a resolved Latin office into a compact, source-hash-only manifest. */
export function officeReadingReference(office: LatinOfficeReadings): OfficeReadingReference {
  return {
    sourcePages: office.sourcePages,
    ...(office.structure ? { structure: office.structure } : {}),
    ...(hash(office.versicle) ? { versicle: hash(office.versicle) } : {}),
    ...(hash(office.readingOne) ? { readingOne: hash(office.readingOne) } : {}),
    ...(hash(office.responsoryOne) ? { responsoryOne: hash(office.responsoryOne) } : {}),
    ...(hash(office.readingTwo) ? { readingTwo: hash(office.readingTwo) } : {}),
    ...(hash(office.responsoryTwo) ? { responsoryTwo: hash(office.responsoryTwo) } : {}),
    ...(hash(office.introductoryRubric)
      ? { introductoryRubric: hash(office.introductoryRubric) }
      : {}),
    ...(hash(office.concludingPrayer) ? { concludingPrayer: hash(office.concludingPrayer) } : {}),
    ...(office.lessons ? {
      lessons: office.lessons.map(lesson => ({
        reading: officeReadingSourceHash(lesson.reading),
        ...(hash(lesson.response) ? { response: hash(lesson.response) } : {}),
        ...(hash(lesson.prayer) ? { prayer: hash(lesson.prayer) } : {}),
      })),
    } : {}),
  };
}

function corpus(): TranslationCorpus | null {
  if (corpusCache !== undefined) return corpusCache;
  try {
    corpusCache = JSON.parse(fs.readFileSync(CORPUS, 'utf8')) as TranslationCorpus;
  } catch {
    corpusCache = null;
  }
  return corpusCache;
}

function translate(sourceHash: string | undefined, data: TranslationCorpus): string | undefined {
  return sourceHash ? data.translations[sourceHash]?.text : undefined;
}

/** Return only translations actually present in the reviewed local corpus. */
export function getMachineEnglishOfficeReadings(
  context: LiturgicalContext,
): MachineEnglishOfficeReadings | null {
  const data = corpus();
  if (!data) return null;
  const reference = data.offices?.[officeReadingContextKey(context)]
    ?? (() => {
      const latin = getLatinOfficeReadings(context);
      return latin ? officeReadingReference(latin) : null;
    })();
  if (!reference) return null;

  const translated: MachineEnglishOfficeReadings = {
    sourcePages: reference.sourcePages,
    translationNotice: data.meta.notice,
    ...(reference.structure ? { structure: reference.structure } : {}),
    ...(translate(reference.versicle, data) ? { versicle: translate(reference.versicle, data) } : {}),
    ...(translate(reference.readingOne, data) ? { readingOne: translate(reference.readingOne, data) } : {}),
    ...(translate(reference.responsoryOne, data) ? { responsoryOne: translate(reference.responsoryOne, data) } : {}),
    ...(translate(reference.readingTwo, data) ? { readingTwo: translate(reference.readingTwo, data) } : {}),
    ...(translate(reference.responsoryTwo, data) ? { responsoryTwo: translate(reference.responsoryTwo, data) } : {}),
    ...(translate(reference.introductoryRubric, data)
      ? { introductoryRubric: translate(reference.introductoryRubric, data) }
      : {}),
    ...(translate(reference.concludingPrayer, data)
      ? { concludingPrayer: translate(reference.concludingPrayer, data) }
      : {}),
    ...(reference.lessons ? {
      lessons: reference.lessons.map(lesson => ({
        reading: translate(lesson.reading, data) ?? '',
        ...(translate(lesson.response, data) ? { response: translate(lesson.response, data) } : {}),
        ...(translate(lesson.prayer, data) ? { prayer: translate(lesson.prayer, data) } : {}),
      })),
    } : {}),
  };

  const hasText = translated.versicle || translated.readingOne || translated.responsoryOne
    || translated.readingTwo || translated.responsoryTwo
    || translated.lessons?.some(lesson => lesson.reading || lesson.response || lesson.prayer);
  return hasText ? translated : null;
}

export function resetMachineEnglishOfficeReadingsCache(): void {
  corpusCache = undefined;
}
