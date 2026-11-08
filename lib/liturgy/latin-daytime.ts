/**
 * Ordinary-Time daytime readings, versicles, and collects from the local
 * Liturgia Horarum extraction.
 *
 * The four-week psalter gives a separate set to Terce, Sext, and None on each
 * day.  This resolver indexes that printed structure by psalter week, weekday,
 * and hour.  It deliberately does not use civil dates and does not substitute
 * these Ordinary-Time texts for seasonal or proper offices.
 */

import fs from 'fs';
import path from 'path';
import type { LiturgicalContext, OfficeHour } from './calendar-context';

interface ExtractedLine {
  size: number;
  text: string;
}

interface ExtractedPage {
  pdf: number;
  tome: number | null;
  crumb: string[];
  lines: ExtractedLine[];
}

export interface LatinDaytimeText {
  reading: string;
  versicle: string;
  prayer?: string;
  sourcePages: number[];
}

type DaytimeHour = Extract<OfficeHour, 'terce' | 'sext' | 'none'>;

const CORPUS = path.join(process.cwd(), 'liturgia-horarum', 'pages.jsonl');
const WEEK = ['', 'I', 'II', 'III', 'IV'] as const;
const WEEKDAY = ['Dominica', 'Feria II', 'Feria III', 'Feria IV', 'Feria V', 'Feria VI', 'Sabbato'] as const;
const HOUR_HEADING: Record<DaytimeHour, RegExp> = {
  terce: /^Ad Tertiam$/i,
  sext: /^Ad Sextam$/i,
  none: /^Ad Nonam$/i,
};

let pagesCache: ExtractedPage[] | null | undefined;
const officeCache = new Map<string, LatinDaytimeText | null>();

function pages(): ExtractedPage[] | null {
  if (pagesCache !== undefined) return pagesCache;
  try {
    pagesCache = fs.readFileSync(CORPUS, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(line => JSON.parse(line) as ExtractedPage)
      .sort((left, right) => left.pdf - right.pdf);
  } catch {
    pagesCache = null;
  }
  return pagesCache;
}

function normalizeSign(text: string): string {
  return text
    .replace(/^(?:∫+V|V∫)\.*\s*/u, '℣. ')
    .replace(/^R∫\s*\.*\s*/u, '℞. ')
    .replace(/^V\.\s*/u, '℣. ')
    .replace(/^R\.\s*/u, '℞. ')
    .replace(/^([℣℞])\s*\.?\s*/u, '$1. ')
    .replace(/^([℣℞])\.\s*[yi](?=\p{Lu})/u, '$1. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function render(lines: ExtractedLine[], responses = false): string {
  const out: string[] = [];
  for (const line of lines) {
    if (line.size < 22 && /^\d+[a-z]?$/.test(line.text.trim())) continue;
    const text = normalizeSign(line.text);
    if (!text) continue;
    if (out.length && out[out.length - 1].endsWith('-')) {
      out[out.length - 1] = out[out.length - 1].slice(0, -1) + text;
    } else if (responses && /^[℣℞]/u.test(text)) {
      out.push(`${out.length ? '\n' : ''}${text}`);
    } else {
      out.push(`${out.length ? ' ' : ''}${text}`);
    }
  }
  return out.join('').trim();
}

function lineAt(lines: ExtractedLine[], pattern: RegExp, after = 0): number {
  return lines.findIndex((line, index) => index >= after && pattern.test(line.text.trim()));
}

function sourceLines(
  corpus: ExtractedPage[],
  psalterWeek: 1 | 2 | 3 | 4,
  weekday: number,
): { lines: ExtractedLine[]; sourcePages: number[] } | null {
  const required = ['Psalterium', `Hebd ${WEEK[psalterWeek]}`, WEEKDAY[weekday]];
  const start = corpus.findIndex(page => page.tome === 3
    && required.every((crumb, index) => page.crumb[index] === crumb)
    && page.lines.some(line => /^Ad Tertiam$/i.test(line.text.trim())));
  if (start < 0) return null;

  const selected: ExtractedPage[] = [];
  for (let index = start; index < corpus.length && selected.length < 7; index++) {
    const page = corpus[index];
    if (page.tome !== 3) break;
    const sameDay = required.every((crumb, crumbIndex) => page.crumb[crumbIndex] === crumb);
    const carriesConclusion = selected.length > 0
      && page.lines.some(line => /^Ad (?:II )?Vesperas$/i.test(line.text.trim()));
    if (!sameDay && !carriesConclusion) break;
    selected.push(page);
    if (carriesConclusion) {
      break;
    }
  }
  return {
    lines: selected.flatMap(page => page.lines),
    sourcePages: selected.map(page => page.pdf),
  };
}

function parseHour(
  lines: ExtractedLine[],
  sourcePages: number[],
  hour: DaytimeHour,
): LatinDaytimeText | null {
  const start = lineAt(lines, HOUR_HEADING[hour]);
  if (start < 0) return null;
  const nextHeading = hour === 'terce' ? HOUR_HEADING.sext
    : hour === 'sext' ? HOUR_HEADING.none
      : /^Ad (?:II )?Vesperas$/i;
  const end = lineAt(lines, nextHeading, start + 1);
  if (end < 0 && hour !== 'none') return null;
  const segment = lines.slice(start + 1, end < 0 ? undefined : end);

  const readingAt = lineAt(segment, /^LECTIO BREVIS\b/i);
  const versicleAt = lineAt(segment, /^(?:℣|∫+V|V∫|V\.)/u, readingAt + 1);
  const responseAt = lineAt(segment, /^(?:℞|R∫|R\.)/u, versicleAt + 1);
  const prayerAt = lineAt(segment, /^Oratio$/i, responseAt + 1);
  if ([readingAt, versicleAt, responseAt].some(index => index < 0)) return null;

  const reading = render(segment.slice(readingAt, versicleAt)).replace(/^LECTIO BREVIS\s*/i, '');
  const versicle = render(segment.slice(versicleAt, prayerAt < 0 ? undefined : prayerAt), true);
  const prayerEnd = prayerAt < 0 ? -1
    : lineAt(segment, /^(?:Oratio, ut|Conclusio Horæ)/i, prayerAt + 1);
  const prayer = prayerAt < 0 ? ''
    : render(segment.slice(prayerAt + 1, prayerEnd < 0 ? undefined : prayerEnd));
  if (!reading || !versicle) return null;
  return {
    reading,
    versicle,
    ...(prayer ? { prayer: `Orémus.\n${prayer} Amen.` } : {}),
    sourcePages,
  };
}

export function getLatinDaytimeText(
  context: LiturgicalContext,
  hour: DaytimeHour,
): LatinDaytimeText | null {
  if (context.season !== 'ordinary') return null;
  if (context.rank === 'SOLEMNITY' || context.rank === 'FEAST') return null;
  const weekday = context.celebrationDate.getUTCDay();
  const key = `${context.psalterWeek}-${weekday}-${hour}`;
  if (officeCache.has(key)) return officeCache.get(key) ?? null;

  const corpus = pages();
  if (!corpus) {
    officeCache.set(key, null);
    return null;
  }
  const source = sourceLines(corpus, context.psalterWeek, weekday);
  const result = source ? parseHour(source.lines, source.sourcePages, hour) : null;
  officeCache.set(key, result);
  return result;
}

export function resetLatinDaytimeCache(): void {
  pagesCache = undefined;
  officeCache.clear();
}
