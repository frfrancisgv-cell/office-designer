/**
 * Psalm text index for the lypsautierant collection.
 *
 * Reads plain-text psalm files with acute-accent stress markings:
 *   é á í ó ú on stressed vowels (e.g. "Bléssed", "mán")
 *
 * Collections:
 *   revisedGrailPsalter/  — Psalm N (Revised Grail psalms)
 *   theAbbeyPsalmsAndCanticles/ — OT N, NT N (Abbey canticles)
 *
 * File shape, which the parser below relies on and which was verified across
 * every file in both collections:
 *
 *   Psalm 116B          ← optional heading line, alone in its own block
 *                       ← blank line
 *   10 first verse…     ← a strophe: one or more verses, no blank line inside
 *   second line of 10
 *   11 next verse…
 *                       ← blank line separates strophes
 *   12 …
 *
 *   Glóry to the Fáther…← the doxology, always the last block, always its own
 *
 * The blank lines are the strophes, and the strophes are what gets sung, so
 * they are carried through parsing as `strophe` and put back by `render`.
 *
 * The index is built once at module load time (server-side only).
 */

import fs from 'fs';
import path from 'path';

export type PsalmCollection = 'grail' | 'abbey';

export interface PsalmVerse {
  num: number;           // verse number as printed ("11:17" and "1b" both count)
  text: string;          // the verse's own lines, joined with '\n', label stripped
  strophe: number;       // index of the blank-line-separated block it belongs to
}

export interface PsalmEntry {
  key: string;           // e.g. "psalm-1", "ot-3", "nt-2"
  source: PsalmCollection;
  title: string;         // original file name
  heading: string;       // the file's own heading line, e.g. "Psalm 116B" ('' if none)
  rawText: string;       // full text as stored, with stress marks
  verses: PsalmVerse[];  // individual verse texts (may span multiple lines)
  doxology: string;      // The Glory Be
}

type PsalmIndex = Map<string, PsalmEntry>;

// ─── Build the index ──────────────────────────────────────────────────────────

// vendor/psautier, not the lypsautierant submodule: this is read on every
// request, and a clone without --recurse-submodules must still serve psalms.
// See vendor/psautier/VENDORED.md.
const LYPSAUTIER_ROOT = path.join(process.cwd(), 'vendor', 'psautier');
const GRAIL_DIR = path.join(LYPSAUTIER_ROOT, 'revisedGrailPsalter');
const ABBEY_DIR = path.join(LYPSAUTIER_ROOT, 'theAbbeyPsalmsAndCanticles');

let _index: PsalmIndex | null = null;

function normaliseKey(filename: string): string {
  // "Psalm 1" → "psalm-1"
  // "Psalm 116A" → "psalm-116a"
  // "Psalm 119.1-8" → "psalm-119.1-8"
  // "OT 3" → "ot-3"
  // "NT 12" → "nt-12"
  return filename.toLowerCase().replace(/\s+/g, '-');
}

// A verse label: "10 ", "1b " (Abbey's part-verses), "11:17 " (Abbey's
// chapter:verse canticle references). The captured number is the *verse*, so
// "11:17" is verse 17 — a chapter number is not something a range asks for.
//
// Two more shapes were text rather than labels until this matched them, so
// their digits were syllabified as words — every mark on the line shifted —
// and no verse range reached them:
//
//   "[14] Blést be the Lórd"  Psalms 41, 72 and 106, after the portion
//   "[18]Blést be the Lórd"   divider, sometimes with no space at all;
//   "6Your ríght hand"        OT 2 and OT 15, the space simply missing.
//
// The unspaced bare form is admitted only before a capital, so that the "b"
// of a part-verse "12b" is never mistaken for the start of a word.
const VERSE_LABEL = /^(?:(?:\d+:)?(\d+)[a-z]?\s+|\[(?:\d+:)?(\d+)[a-z]?\]\s*|(?:\d+:)?(\d+)(?=[A-ZÁÉÍÓÚ]))(\S.*)$/;

// A heading is the file naming itself — "Psalm 116B", "Psalm 119:1-8", "OT 2" —
// alone on its block's only line. Anything else in first place is text of the
// canticle, whatever becomes of it later: NT 12 opens on "Allelúia!" and NT 7
// on a response, and neither names the piece.
const HEADING = /^(?:Psalm|Canticle|OT|NT)\s+[\d.:A-Za-z-]+(?:\s+[A-Z])?$/i;

/**
 * The Hebrew *Hallelujah* that heads or closes fifteen of the Grail psalms,
 * standing alone in a strophe of its own.
 *
 * It is a superscription, not a verse, and the office does not sing it. The
 * psalter of the Liturgy of the Hours drops it: `jgabc-psalms/NovaVulgata.txt`
 * — the office's own Latin psalter, Psalm 111 (110) and the rest of the Hallel
 * included — has not one "alleluia" in all 150 psalms. The Grail files keep it
 * because the psautier prints the psalter, not the office, and the two
 * languages have disagreed here ever since.
 *
 * Left in, it is worse than a stray word. A strophe of one line takes a slot
 * in the mediant/termination alternation that runs the length of the psalm, so
 * every hemistich after it is pointed backwards: the eight psalms that open on
 * one were mispointed from their first line to their last, and the ten that
 * close on one had their Glory Be inverted.
 *
 * Only a strophe that is *nothing but* the Alleluia goes. NT 12, the canticle
 * of Revelation 19, opens each of its strophes with an "Allelúia!" that is the
 * response and is sung; it stands with the two lines of its verse, never
 * alone, and is left where it is.
 */
const LONE_ALLELUIA = /^allel[uú]ia\s*[!.]?$/i;

/**
 * `R.` is the psautier's own marker for a response, and in all of
 * `vendor/psautier` it falls in one file: `theAbbeyPsalmsAndCanticles/NT 7`,
 * the canticle of 1 Timothy 3:16 sung at Week 4 Tuesday Vespers, where
 * "R. O práise the Lórd, all you nátions." stands four times as a strophe of
 * its own between the verses.
 *
 * It is the same defect as the Hallel's Alleluia from a different cause. Each
 * response takes a slot in the alternation, so the whole canticle comes out
 * inverted — termination where the mediant belongs, from the first hemistich
 * to the last.
 *
 * The response is real text of the Liturgy of the Hours, where the Alleluia
 * was not, but it is sung the way an antiphon is sung and not as a hemistich
 * of the canticle. The user's ruling: "Drop the alleluias like we do in the
 * LOTH." So it is dropped here, where the text is read, and the pointing
 * engines are left alone.
 */
const LONE_RESPONSE = /^R\.\s/;

/** How many verses share a strophe — one means the verse is the whole of it. */
function stropheSize(verses: PsalmVerse[], strophe: number): number {
  return verses.reduce((n, v) => n + (v.strophe === strophe ? 1 : 0), 0);
}

/**
 * A superscription standing alone in its strophe: the Hallel's Alleluia, or
 * NT 7's response. Standing alone is the whole of the test — a refrain that
 * comes with the lines it belongs to is sung with them, which is why NT 12's
 * "Allelúia!" survives it.
 */
function isLoneRefrain(verse: PsalmVerse, verses: PsalmVerse[]): boolean {
  const text = verse.text.trim();
  return (LONE_ALLELUIA.test(text) || LONE_RESPONSE.test(text))
    && stropheSize(verses, verse.strophe) === 1;
}

/**
 * The Glory Be, in the text of the new English Liturgy of the Hours, which
 * replaces the old one ("Glory to the Father … and will be for ever. Amen.")
 * everywhere. The Grail and Abbey files still carry the old one; every psalm
 * and canticle is given this instead. Divided where English chant has always
 * divided it, after «ever shall be» (Br. Philip-Thomas's pointing too).
 */
export const ENGLISH_DOXOLOGY =
  'Glóry be to the Fáther, and to the Són,\n' +
  'and to the Hóly Spírit,\n' +
  'as it wás in the begínning, is nów, and éver shall bé,\n' +
  'world without énd. Amén.';

function isDoxology(line: string): boolean {
  const plain = stripStressMarks(line).toLowerCase();
  return plain.startsWith('glory to the father') || plain.startsWith('glory be to the father');
}

/** Split a file into its blank-line-separated blocks of trimmed lines. */
function splitBlocks(rawText: string): string[][] {
  const blocks: string[][] = [];
  let current: string[] = [];
  for (const line of rawText.split('\n')) {
    const trimmed = line.trim();
    if (trimmed) {
      current.push(trimmed);
    } else if (current.length) {
      blocks.push(current);
      current = [];
    }
  }
  if (current.length) blocks.push(current);
  return blocks;
}

interface ParsedFile {
  heading: string;
  verses: PsalmVerse[];
  doxology: string;
}

function parsePsalmFile(rawText: string): ParsedFile {
  const blocks = splitBlocks(rawText);

  let heading = '';
  if (blocks.length && blocks[0].length === 1
      && !VERSE_LABEL.test(blocks[0][0])
      && HEADING.test(stripStressMarks(blocks[0][0]))) {
    heading = blocks.shift()![0];
  }

  let doxology = '';
  if (blocks.length && isDoxology(blocks[blocks.length - 1][0])) {
    blocks.pop();
    doxology = ENGLISH_DOXOLOGY;
  }

  // Text before any label is the verse before the first one written: the Grail
  // leaves Psalms 114 and 149 without «1», and as verse 0 no range reached it.
  const firstLabel = blocks.flat().map((l) => l.match(VERSE_LABEL)).find(Boolean);
  const opening = firstLabel ? Math.max(1, parseInt(firstLabel[1] ?? firstLabel[2] ?? firstLabel[3], 10) - 1) : 0;
  const verses: PsalmVerse[] = [];
  blocks.forEach((block, strophe) => {
    let current: PsalmVerse | null = null;
    for (const line of block) {
      const match = line.match(VERSE_LABEL);
      if (match) {
        current = { num: parseInt(match[1] ?? match[2] ?? match[3], 10), text: match[4], strophe };
        verses.push(current);
      } else if (current) {
        // A continuation line of the verse in progress.
        current.text += '\n' + line;
      } else {
        // Unnumbered text opening a strophe — NT 7's response, the line under
        // a Hallel psalm's "1 Alleluia!". It is sung with the verse it stands
        // next to, so it inherits that number and a range that reaches the
        // neighbour reaches it too.
        // A title left in the first strophe («OT 2») stays verse 0, out of every range.
        const num = verses.length ? verses[verses.length - 1].num : HEADING.test(stripStressMarks(line)) ? 0 : opening;
        current = { num, text: line, strophe };
        verses.push(current);
      }
    }
  });

  // The lone refrains are dropped here rather than before parsing so that the
  // verse number they carry is still inherited by the line beneath — Psalm 111
  // writes "1 Alleluia!" and leaves "I will práise the Lórd" unlabelled, and
  // that line is verse 1.
  return { heading, verses: verses.filter(v => !isLoneRefrain(v, verses)), doxology };
}

/** Put the verses back as text, one blank line between strophes, none inside. */
function render(verses: PsalmVerse[], doxology: string): string {
  const strophes: string[][] = [];
  let currentStrophe: number | null = null;
  for (const verse of verses) {
    if (verse.strophe !== currentStrophe) {
      strophes.push([]);
      currentStrophe = verse.strophe;
    }
    strophes[strophes.length - 1].push(verse.text);
  }
  const parts = strophes.map(lines => lines.join('\n'));
  if (doxology) parts.push(doxology);
  return parts.join('\n\n');
}

/**
 * Misprints in the vendored texts, mended as they are read (vendor/psautier is
 * edited only upstream: see its VENDORED.md).
 */
const TEXT_MISPRINTS: [RegExp, string][] = [
  [/\bthe són ot your hándmaid\b/g, 'the són of your hándmaid'], // Wis 9, 5
  [/^vou forgót the Gód\b/gm, 'you forgót the Gód'], // Dt 32, 18
  [/\bFor Ihéy are a rebéllious\b/g, 'For théy are a rebéllious'], // Dt 32, 20
  [/^tor thév will áll\b/gm, 'for théy will áll'], // Tb 13, 13
  [/\bO Lóro, shátters\b/g, 'O Lórd, shátters'], // Ex 15, 6
  [/\bhimsélf has tom asúnder\b/g, 'himsélf has torn asúnder'], // Hos 6, 1
  [/\byour fírst-bom\b/g, 'your fírst-born'], // Sir 36
  [/\benóugh in Lébanon to búm\b/g, 'enóugh in Lébanon to búrn'], // Is 40, 16
  [/\bMóuntains and lúlls\b/g, 'Móuntains and hílls'], // Is 42, 15
  [/\ball yon chósen\b/g, 'all you chósen'], // Tb 13, 8
  [/\bthe ríghteous\.one\./g, 'the ríghteous one.'], // Is 26, 7
  [/ •$/gm, ''], // Tb 13, 5
  [/\bSéas and rívers; bléss\b/g, 'Séas and rívers, bléss'], // Dn 3, 77: a comma, as in every other verse
  [/\bsin you mércy\b/g, 'show you mércy'], // Tb 13, 6
  [/\bwill be páved \.$/gm, 'will be páved'], // Tb 13, 17
  [/(\bhis náme is exálted\.) 5$/gm, '$1'], // Is 12, 4
  [/\bthe éarth are the Lórds;/g, 'the éarth are the Lórd’s;'], // 1 Sm 2, 8
  [/LÓRDs\b/g, 'lórds'], // Ps 123, 2; 136, 3: men's lords, not the divine name
  // Col 1, 12-20, sung each Wednesday: two lines hold two half-verses of the Latin each («in quo habémus redemptiónem, *
  // remissiónem peccatórum»), and verse 19 is numbered a line early; with these its verses are the Latin's.
  [/^(14 in whóm we have redémption,) (?=the forgíveness of síns)/gm, '$1\n'],
  [/^(whether thrónes or domínions,) (?=principálities or pówers)/gm, '$1\n'],
  [/^19 (that hé may have prímacy in áll things\.\s+)(?=For in hím all the fúllness)/gm, '$1' + '19 '],
  // A sentence begun with a small letter, in two verses.
  [/^he (?=will nót withhóld any góod$)/gm, 'He '], // Ps 84, 12
  [/^(8 )bléss (?=the Lórd, all yo[nu] chósen)/gm, '$1Bléss '], // Tb 13, 8
  // Ex 15, 18, one line for the two of «Dóminus regnábit * in ætérnum et ultra!».
  [/^(?:18 )?(The L(?:ord|ÓRD) will réign) (?=foréver and éver\.$)/gm, '18 $1\n'],
  // A verse's number left out, or misprinted: the rows of the two languages are matched by it.
  [/^(?=Then the máiden shall rejóice)/gm, '13 '], // Jer 31
  [/^1 (?=O Lórd, have mércy on ús,$)/gm, '2 '], // Is 33
  // Is 61, 8: the scan lost the word after its first, stressed syllable. «Récompense» has its stress there
  // («rewárd» has not), and is the word of the NRSV and the New American Bible.
  [/\bgíve them their ré "A,/g, 'gíve them their récompense,'],
  // A long dash is spaced, as everywhere in the book («for consolers — not one could I find»).
  [/(?<=[\p{L},;])—/gu, ' —'], [/—(?=\p{L})/gu, '— '],
];

/**
 * A capital in the middle of a sentence, left where the translation began a verse («you put all things under his feet, /
 * All of them, sheep and oxen»): a line after a comma, or after no stop, goes on in small letters; so does «And», «Then», «Who» after a semicolon or colon, and «When» after a semicolon.
 */
const MID_SENTENCE_CAPITAL = /(?<=[\p{Ll},][ \t*†]*\n\s*(?:\d+\p{Ll}?[ \t]+)?)(?:[AÁ](?:nd|ll)|T[oóhH](?:[aáeé][tn])?|S[oó]|[OÓ]r|H[eé]|S[aá]ying|Y[oó]u)(?=\s)|(?<=[;:][ \t*†]*\n\s*(?:\d+\p{Ll}?[ \t]+)?)(?:[AÁ]nd|Th[eé]n|Wh[oó])(?=\s)|(?<=;[ \t*†]*\n\s*(?:\d+\p{Ll}?[ \t]+)?)Wh[eé]n(?=\s)/gu;

function loadDir(dir: string, source: PsalmCollection, index: PsalmIndex): void {
  if (!fs.existsSync(dir)) return;
  const files = fs.readdirSync(dir);
  for (const file of files) {
    if (file.startsWith('.')) continue;
    // accents.pl and fixformat live beside the texts; they are tooling.
    if (!/^(?:Psalm|Canticle|OT|NT)\b/i.test(file)) continue;
    const fullPath = path.join(dir, file);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      const rawText = TEXT_MISPRINTS.reduce((text, [wrong, right]) => text.replace(wrong, right), fs.readFileSync(fullPath, 'utf8'))
        .replace(MID_SENTENCE_CAPITAL, (word) => word.toLowerCase());
      const key = normaliseKey(file);
      const { heading, verses, doxology } = parsePsalmFile(rawText);

      index.set(key, {
        key,
        source,
        title: file,
        heading,
        rawText: render(verses, doxology),
        verses,
        doxology,
      });
    } catch {
      // Skip unreadable files silently
    }
  }
}

function buildIndex(): PsalmIndex {
  const index: PsalmIndex = new Map();
  loadDir(GRAIL_DIR, 'grail', index);
  loadDir(ABBEY_DIR, 'abbey', index);
  return index;
}

function getIndex(): PsalmIndex {
  if (!_index) _index = buildIndex();
  return _index;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** Parse "10-19", "10–19", "10", or "1-3,9-12" into inclusive bounds. */
type VerseRange = { start: number, end: number, startHalf?: 'a' | 'b', endHalf?: 'a' | 'b', lastLine?: boolean, lines?: [number, number] };

/** «1-13a», «13b-21»: a range may begin or end at half a verse; «3c» is a verse's last line alone (Ps 35); «5/3-7», its third to seventh lines. */
function parseVerseSelection(versesRange: string): VerseRange[] | null {
  const ranges = versesRange.trim().split(/\s*[,;]\s*/).map(part => {
    const third = part.match(/^(\d+)c$/);
    if (third) return { start: Number(third[1]), end: Number(third[1]), lastLine: true };
    const some = part.match(/^(\d+)\/(\d+)(?:-(\d+))?$/);
    if (some) return { start: Number(some[1]), end: Number(some[1]), lines: [Number(some[2]), Number(some[3] ?? some[2])] as [number, number] };
    const match = part.match(/^(\d+)([ab])?\s*(?:[-–]\s*(\d+)([ab])?)?$/);
    if (!match) return null;
    const start = parseInt(match[1], 10);
    const end = match[3] === undefined ? start : parseInt(match[3], 10);
    return end < start ? null : { start, end, startHalf: match[2] as 'a' | 'b' | undefined, endHalf: match[4] as 'a' | 'b' | undefined };
  });
  return ranges.length && ranges.every(Boolean)
    ? ranges as VerseRange[]
    : null;
}

/**
 * Whether the verse at `index` of `verses` is in the range. Half a verse is
 * its first or its other entries, where the text has the verse in two.
 */
function inRange(range: VerseRange, verses: PsalmVerse[], index: number): boolean {
  const v = verses[index];
  if (v.num < range.start || v.num > range.end) return false;
  const same = verses.filter(w => w.num === v.num);
  if (same.length < 2) return true;
  const first = same[0] === v;
  if (v.num === range.start && range.startHalf === 'b' && first) return false;
  if (v.num === range.end && range.endHalf === 'a' && !first) return false;
  return true;
}

/**
 * Cut an entry down to a verse range. Returns null when the range names no
 * verse the psalm has: the caller's placeholder is a better answer than a
 * psalm consisting of nothing but its Glory Be, which is what a silently
 * empty selection used to produce.
 */
function applyVersesRange(entry: PsalmEntry, versesRange?: string): PsalmEntry | null {
  if (!versesRange) return entry;

  const ranges = parseVerseSelection(versesRange);
  if (!ranges) return entry;

  const filtered = entry.verses.filter((_v, i) =>
    ranges.some(range => inRange(range, entry.verses, i)),
  );
  if (!filtered.length) return null;
  // The last line alone goes on from the verse before it, in one strophe with it.
  for (const range of ranges) {
    const at = range.lastLine ? filtered.findIndex((v) => v.num === range.start) : -1;
    if (at >= 0) filtered[at] = { ...filtered[at], text: filtered[at].text.trim().split('\n').pop()!, strophe: filtered[at - 1]?.strophe ?? filtered[at].strophe };
  }

  for (const { start, lines } of ranges) {
    const at = lines ? filtered.findIndex((v) => v.num === start) : -1;
    if (at >= 0) filtered[at] = { ...filtered[at], text: filtered[at].text.trim().split('\n').slice(lines![0] - 1, lines![1]).join('\n') };
    // A verse cut before its end closes there («they watch my very footsteps.», Ps 56).
    if (at >= 0) filtered[at].text = filtered[at].text.replace(/,$/, '.');
    // Words quoted to the end of the verse are now quoted to the end of the line kept («his right hand is exalted.", Ps 118).
    const said = filtered.map((v) => v.text).join('\n');
    if (at >= 0 && said.split('``').length > said.split('"').length) filtered[at].text += '"';
  }

  return { ...entry, verses: filtered, rawText: render(filtered, entry.doxology) };
}

/**
 * Order the parts of a split psalm as they are prayed: 116A before 116B, and
 * 119.9-16 before 119.105-112 — which is the opposite of what sorting the keys
 * as strings gives.
 */
function comparePartKeys(a: string, b: string): number {
  const first = (key: string) => {
    const match = key.match(/\.(\d+)/);
    return match ? parseInt(match[1], 10) : NaN;
  };
  const [na, nb] = [first(a), first(b)];
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b);
}

/** Join the parts of a split psalm into one entry, with a single doxology. */
function combineParts(key: string, parts: PsalmEntry[]): PsalmEntry {
  const verses: PsalmVerse[] = [];
  let stropheOffset = 0;
  for (const part of parts) {
    for (const verse of part.verses) {
      verses.push({ ...verse, strophe: verse.strophe + stropheOffset });
    }
    stropheOffset += part.verses.reduce((max, v) => Math.max(max, v.strophe), -1) + 1;
  }
  // Every part carries its own Glory Be; the joined psalm gets one, at the end.
  const doxology = parts.map(p => p.doxology).find(Boolean) ?? '';

  return {
    key,
    source: parts[0].source,
    title: key,
    heading: parts[0].heading,
    rawText: render(verses, doxology),
    verses,
    doxology,
  };
}

/**
 * Get stressed psalm text by psalm number. There is one English psalter: the
 * psalms from revisedGrailPsalter/, the canticles from theAbbeyPsalmsAndCanticles/
 * (their keys differ), so `collection` chooses nothing.
 */
export function getPsalmText(
  psalmNum: number | string,
  collection: PsalmCollection = 'grail',
  versesRange?: string
): PsalmEntry | null {
  const idx = getIndex();
  const rawNum = String(psalmNum).toLowerCase();
  const key = `psalm-${rawNum}`;
  const entry = idx.get(key);
  if (entry) return applyVersesRange(entry, versesRange);

  // Psalms 116, 119 and 147 are on file only in their prayed parts: combine
  // "psalm-116a" + "psalm-116b", or all 22 strophes of "psalm-119.N-M".
  const matchingKeys = Array.from(idx.keys()).filter(k =>
    k === `psalm-${rawNum}a` ||
    k === `psalm-${rawNum}b` ||
    k.startsWith(`psalm-${rawNum}.`)
  ).sort(comparePartKeys);

  if (matchingKeys.length > 0) {
    // Combine the parsed verses, not the rendered text: re-parsing the joined
    // text found part A's doxology in the middle and swept everything after it
    // into the Glory Be, which is how Psalm 116:10-19 came out doxology-first.
    const parts = matchingKeys.map(k => idx.get(k)!).filter(Boolean);
    return applyVersesRange(combineParts(key, parts), versesRange);
  }

  return null;
}


// ─── Chant verses ─────────────────────────────────────────────────────────────

/** A line that closes a sentence: where a flex's verse ends, by modes.pl's test. */
const CHANT_SENTENCE_END = /["”!.?]$/;

/**
 * The roles of the lines of one sung verse: couplets of mediant and
 * termination, with one flex when the count is odd. The flex opens a
 * three-line verse, so it falls on an even line; the first whose verse ends
 * a sentence is taken, else the last that can be.
 */
function chantVerseRoles(count: number, lines: string[]): ChantRole[] {
  const roles: ChantRole[] = [];
  let flexAt = -1;
  if (count % 2 === 1 && count >= 3) {
    flexAt = count - 3;
    for (let i = 0; i <= count - 3; i += 2) {
      if (CHANT_SENTENCE_END.test(lines[i + 2].trim())) { flexAt = i; break; }
    }
  }
  let half = 0;
  for (let i = 0; i < count; i++) {
    if (i === flexAt) { roles.push('flex'); continue; }
    roles.push(half++ % 2 === 0 ? 'first' : 'termination');
  }
  return roles;
}

/**
 * The verses' strophes with each line marked for chanting: `*` ends a
 * mediant, `†` a flex, a termination is unmarked.
 *
 * The strophes of the Grail are a reader's divisions and do not hold the
 * psalm's verses: Psalm 6:4, «and my soul is greatly shaken. / But you,
 * O Lord, how long?», runs from one strophe into the next. Paired by strophe,
 * as the pointing does with unmarked text, every odd strophe takes a flex
 * and the pairs that follow are one line out — «how long?» became a flex and
 * the verse it ends was split. The verses are what is sung, as in the Latin
 * («Et ánima mea turbáta est valde, * sed tu, Dómine, úsquequo?»), so the
 * lines are paired within each numbered verse, which may cross a strophe.
 * A verse of one line (a canticle's half-verse) is sung with its neighbour.
 */
export function chantMarkedStrophes(verses: PsalmVerse[], latin?: string): string[] {
  const all = verses.flatMap((v) => v.text.split('\n').map((text) => ({ text, num: v.num, strophe: v.strophe })));
  // «* * *», the Grail's portion divider (Psalm 24), is not a half-verse: it
  // took a mediant's star, put the pairs after it one line out, and the marked
  // verses were set aside for the unmarked strophes (2026-12-09).
  const divider = (text: string) => /^\s*\*(?:\s*\*)+\s*$/.test(text);
  const lines = all.filter((l) => !divider(l.text));
  const sung = withinStrophes(lines, (latin ? rolesFromLatin(lines, latin) : null) ?? rolesByVerse(lines));
  let k = 0;
  const roles = all.map((l) => (divider(l.text) ? undefined : sung[k++]));
  const strophes: string[][] = [];
  all.forEach((line, i) => {
    if (i === 0 || line.strophe !== all[i - 1].strophe) strophes.push([]);
    const mark = roles[i] === 'first' ? ' *' : roles[i] === 'flex' ? ' †' : '';
    strophes[strophes.length - 1].push(line.text + mark);
  });
  return strophes.map((s) => s.join('\n'));
}

import { splitInterStarTermination } from './psalm-tone-engine';

type ChantRole = 'first' | 'termination' | 'flex';
interface ChantLine { text: string; num: number; strophe: number }

/** A Latin verse label: at a line's head, or after a mediant, flex, or inter-star termination boundary. */
const LATIN_LABEL = /(^|[*†\u0002])[ \t]*\[?(\d+)(?::\d+)?[a-z]?\]?(?=[ \t]|[A-ZÁÉÍÓÚÆŒ])/gm;

/**
 * The Latin's half-verses as it sings them, each with the verse it begins
 * in: `*` closes a mediant, `†` a flex, the end of a chanting verse a termination.
 * The Nova Vulgata's lines are only where the page turned them.
 */
function latinHalfVerses(latin: string): { num: number; role: ChantRole }[] | null {
  const body = latin
    .split(/\n\s*\n(?=Gl[óo]ria Patri)/)[0]
    .replace(/^([ \t]*(?:\[?\d+(?::\d+)?[a-z]?\]?[ \t]+)?)†[ \t]*/gm, '$1')
    .replace(/(?<=[*†][ \t]*)\n\s*\n/g, '\n');
  if (!/^\s*\[?\d/m.test(body)) return null;
  const out: { num: number; role: ChantRole }[] = [];
  let num = 0;
  for (const rawStanza of body.split(/\n\s*\n/)) {
    const filtered = rawStanza.split('\n').filter((l) => !/^[*\s]+$/.test(l)).join('\n');
    const starParts = filtered.split('*');
    const withTermBoundaries = starParts
      .map((part, idx) => {
        if (idx === 0 || idx === starParts.length - 1) return part;
        const split = splitInterStarTermination(part);
        return split ? `${split[0]}\u0002${split[1]}` : part;
      })
      .join('*');
    const text = withTermBoundaries.replace(
      LATIN_LABEL,
      (_m, mark: string, n: string) => `${mark}\u0001${n}\u0001`
    );
    let open = false;
    let start = num;
    for (const token of text.split(/([*†\u0002]|\u0001\d+\u0001)/)) {
      const label = token.match(/^\u0001(\d+)\u0001$/);
      if (label) {
        num = Number(label[1]);
        if (!open) start = num;
      } else if (token === '*' || token === '†') {
        if (open) out.push({ num: start, role: token === '*' ? 'first' : 'flex' });
        open = false;
        start = num;
      } else if (token === '\u0002') {
        if (open) out.push({ num: start, role: 'termination' });
        open = false;
        start = num;
      } else if (token.trim()) {
        if (!open) start = num;
        open = true;
      }
    }
    if (open) out.push({ num: start, role: 'termination' });
  }
  return out.length ? out : null;
}

/**
 * The English lines sung as the Latin sings its verses. The two divide a
 * verse alike when they give it as many lines as half-verses, and then the
 * English takes the Latin's division line for line: Psalm 6:7, «I am
 * exhausted with my groaning; † every night I drench my bed with tears, *»,
 * is the Latin's «Laborávi in gémitu meo, † lavábam…». Where they do not, the
 * English lines between the same points where a Latin verse ends are paired
 * among themselves (verse by verse, if the Latin lacks one of the verses); so
 * one free translation does not unsettle the rest.
 */
function rolesFromLatin(lines: ChantLine[], latin: string): ChantRole[] | null {
  const halves = latinHalfVerses(latin);
  if (!halves) return null;
  const latinNums = new Set(halves.map((h) => h.num));
  const enNums = [...new Set(lines.map((l) => l.num))];
  if (!enNums.some((n) => latinNums.has(n))) return null;
  // A span may close after verse n when the Latin's last half of n ends a
  // sung verse, and the next verse begins one.
  const closesAfter = (n: number): boolean => {
    let last = -1;
    halves.forEach((h, i) => { if (h.num === n) last = i; });
    return last >= 0 && halves[last].role === 'termination' && (last === halves.length - 1 || halves[last + 1].num !== n);
  };
  const spans: number[][] = [];
  let current: number[] = [];
  for (const n of enNums) {
    current.push(n);
    if (closesAfter(n)) { spans.push(current); current = []; }
  }
  if (current.length) spans.push(current);
  // A span of a single English line cannot be sung alone.
  const lineCount = (span: number[]) => lines.filter((l) => span.includes(l.num)).length;
  for (let s = 0; s < spans.length; s++) {
    if (spans.length > 1 && lineCount(spans[s]) === 1) {
      if (s + 1 < spans.length) spans[s + 1].unshift(...spans[s]);
      else spans[s - 1].push(...spans[s]);
      spans.splice(s, 1);
      s -= 1;
    }
  }
  const roles: ChantRole[] = new Array(lines.length);
  for (const span of spans) {
    const idx = lines.map((l, i) => (span.includes(l.num) ? i : -1)).filter((i) => i >= 0);
    const latinRoles = halves.filter((h) => span.includes(h.num)).map((h) => h.role);
    // Only whole sung verses: flex, mediant, termination.
    const letter: Record<ChantRole, string> = { flex: 'f', first: 'm', termination: 't' };
    const whole = /^(?:f?mt)+$/.test(latinRoles.map((r) => letter[r]).join(''));
    const own = whole && latinRoles.length === idx.length ? latinRoles
      : span.every((n) => latinNums.has(n)) ? chantVerseRoles(idx.length, idx.map((i) => lines[i].text))
      : rolesByVerse(idx.map((i) => lines[i]));
    idx.forEach((i, k) => { roles[i] = own[k]; });
  }
  return roles;
}

/**
 * No verse of three lines runs over the English's own strophe break where the strophes can be sung
 * apart: Ps 139 joined «you know all my ways through and through. †» to «Before ever a word is on my
 * tongue, * you know it, O Lord, through and through», as the Nova Vulgata joins them, and cut the
 * sentence it ends (the owner, 27 December 2026). The strophes so joined are divided each by itself, into
 * couplets and, where its lines are odd, one verse with a flex: at the ends of sentences first, then
 * where the Latin ends a verse. A couplet over a break stays (Ps 6, 4: «But you, O Lord, how long?»),
 * and so does a division whose verses end better in the sense (Ps 141, 5: «If a good man strikes me it is
 * kindness; † but let the oil of the wicked not anoint my head.»).
 */
function withinStrophes(lines: ChantLine[], roles: ChantRole[]): ChantRole[] {
  const out = [...roles];
  const spans: [number, number][] = [];
  lines.forEach((l, i) => {
    if (i && l.strophe === lines[i - 1].strophe) spans[spans.length - 1][1] = i + 1;
    else spans.push([i, i + 1]);
  });
  const joined = (s: number) => s + 1 < spans.length && roles[spans[s][1] - 1] !== 'termination';
  const withFlex = (s: number) => {
    const at = spans[s][1];
    let from = at - 1;
    while (from > 0 && roles[from - 1] !== 'termination') from -= 1;
    return roles[from] === 'flex';
  };
  for (let s = 0; s < spans.length; s++) {
    let e = s;
    while (joined(e)) e += 1;
    const run = spans.slice(s, e + 1);
    if (e > s && run.some((_, k) => k < run.length - 1 && withFlex(s + k)) && run.every(([a, b]) => b - a > 1)) {
      // What the verses' ends cost: nothing at a sentence's, 1 at a semicolon, 2 within a clause, and 1 for each break sung over.
      const cost = (by: ChantRole[]) => {
        let sum = 0;
        for (let i = run[0][0]; i < run[run.length - 1][1]; i++) {
          if (by[i] === 'termination') sum += CHANT_SENTENCE_END.test(lines[i].text.trim()) ? 0 : /[;:]$/.test(lines[i].text.trim()) ? 1 : 2;
          else if (run.some(([, b]) => b === i + 1)) sum += 1;
        }
        return sum;
      };
      for (const [a, b] of run) {
        const count = b - a;
        const ends = (i: number) => (CHANT_SENTENCE_END.test(lines[i].text.trim()) ? 3 : /[;:]$/.test(lines[i].text.trim()) ? 1.5 : 0)
          + (roles[i] === 'termination' ? 1 : 0);
        let flexAt = -1;
        let best = -1;
        for (let f = 0; count % 2 && f <= count - 3; f += 2) {
          let score = 0;
          for (let i = 1; i < f; i += 2) score += ends(a + i);
          for (let i = f + 2; i < count - 1; i += 2) score += ends(a + i);
          if (score > best) { best = score; flexAt = f; }
        }
        let half = 0;
        for (let i = 0; i < count; i++) out[a + i] = i === flexAt ? 'flex' : half++ % 2 === 0 ? 'first' : 'termination';
      }
      if (cost(out) >= cost(roles)) for (let i = run[0][0]; i < run[run.length - 1][1]; i++) out[i] = roles[i];
    }
    s = e;
  }
  return out;
}

/** The lines paired within each numbered verse, which may cross a strophe. */
function rolesByVerse(lines: ChantLine[]): ChantRole[] {
  const units: number[][] = [];
  lines.forEach((line, i) => {
    const last = units[units.length - 1];
    if (last && lines[last[0]].num === line.num) last.push(i);
    else units.push([i]);
  });
  // A one-line verse joins the next, unless the next is even and the one
  // before is odd: the pair it makes then is the one before. The last joins the
  // one before in any case (Sir 39, 21), or it is left a first half with no second.
  for (let u = 0; u < units.length; u++) {
    if (units.length < 2 || units[u].length !== 1) continue;
    const prev = units[u - 1];
    const next = units[u + 1];
    if (prev && (!next || (prev.length % 2 === 1 && next.length % 2 === 0))) {
      prev.push(...units[u]);
      units.splice(u, 1);
      u -= 1;
    } else if (next) {
      next.unshift(...units[u]);
      units.splice(u, 1);
      u -= 1;
    }
  }
  const roles: ChantRole[] = new Array(lines.length);
  for (const unit of units) {
    const own = chantVerseRoles(unit.length, unit.map((i) => lines[i].text));
    unit.forEach((i, k) => { roles[i] = own[k]; });
  }
  return roles;
}

/** The Gloria Patri, or any lines sung as one verse, marked as chantMarkedStrophes marks them. */
export function chantMarkedLines(text: string): string {
  const lines = text.split('\n');
  const roles = chantVerseRoles(lines.length, lines);
  return lines.map((l, k) => (roles[k] === 'first' ? `${l} *` : roles[k] === 'flex' ? `${l} †` : l)).join('\n');
}

/** The text as printed: chantMarkedStrophes' line-end marks removed. */
export function unmarkChantLines(text: string): string {
  return text.split('\n').map((l) => (/^\s*\*(?:\s*\*)+\s*$/.test(l) ? l : l.replace(/ [*†]$/, ''))).join('\n');
}

/**
 * Get an OT or NT canticle by its number.
 */
export function getCanticleText(type: 'ot' | 'nt', num: number): PsalmEntry | null {
  const idx = getIndex();
  const key = `${type}-${num}`;
  return idx.get(key) ?? null;
}

/**
 * Get any entry by its normalised key (e.g. "psalm-1", "ot-3", "psalm-119.1-8").
 */
export function getEntryByKey(key: string): PsalmEntry | null {
  return getIndex().get(key.toLowerCase()) ?? null;
}

/**
 * List all available keys (useful for debugging / UI autocomplete).
 */
export function listAllKeys(): string[] {
  return Array.from(getIndex().keys()).sort();
}

/**
 * Extract the plain text (without stress marks) for comparison with iBreviary text.
 * Removes acute accents from stressed vowels.
 */
export function stripStressMarks(text: string): string {
  return text
    .replace(/[áàâä]/g, 'a')
    .replace(/[éèêë]/g, 'e')
    .replace(/[íìîï]/g, 'i')
    .replace(/[óòôö]/g, 'o')
    .replace(/[úùûü]/g, 'u')
    .replace(/[ÁÀÂÄ]/g, 'A')
    .replace(/[ÉÈÊË]/g, 'E')
    .replace(/[ÍÌÎÏ]/g, 'I')
    .replace(/[ÓÒÔÖ]/g, 'O')
    .replace(/[ÚÙÛÜ]/g, 'U')
    .replace(/ý/g, 'y')
    .replace(/Ý/g, 'Y');
}
