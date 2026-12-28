/**
 * The psalm index, checked against the files it reads.
 *
 * Two things went wrong at once when Psalm 116:10-19 was asked for. The psalm
 * is on file in two parts, 116A and 116B, each ending in its own Glory Be;
 * they were joined by concatenating the *rendered* text of each and parsing
 * that again, so the parser met part A's doxology in the middle, took it for
 * the end of the psalm, and swept the whole of part B into the Glory Be. The
 * verse numbers had been stripped by the first render, so nothing was left for
 * the range to match on, and the "10-19" selection came back empty — leaving
 * the doxology, printed first, as the entire psalm.
 *
 * Underneath that, every psalm lost its strophes: the parser dropped the blank
 * lines and the renderer put one back between every verse, so a strophe of two
 * verses came out as two strophes. The strophes are what gets sung, so the
 * invariant this file leans on is that a rendered psalm is its source file
 * again, exactly, minus the heading line and the verse labels — including the
 * bracketed ones Psalms 41, 72 and 106 write after the portion divider, and
 * the unspaced "6Your ríght hand" of OT 2 and OT 15.
 *
 * Run with: npm run test:unit
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getPsalmText, getEntryByKey, listAllKeys } from './psalm-index';
import { describeStructure } from './lypsautierant-engine';
import type { PsalmEntry } from './psalm-index';

const DIRS: Record<string, string> = {
  grail: 'revisedGrailPsalter',
  abbey: 'theAbbeyPsalmsAndCanticles',
};
const VERSE_LABEL = /^(?:(?:\d+:)?\d+[a-z]?\s+|\[(?:\d+:)?\d+[a-z]?\]\s*|(?:\d+:)?\d+(?=[A-ZÁÉÍÓÚ]))(\S.*)$/;

function sourceBlocks(entry: PsalmEntry): string[][] {
  const raw = fs.readFileSync(
    path.join(process.cwd(), 'vendor', 'psautier', DIRS[entry.source], entry.title), 'utf8',
  );
  const blocks: string[][] = [];
  let current: string[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (trimmed) current.push(trimmed);
    else if (current.length) { blocks.push(current); current = []; }
  }
  if (current.length) blocks.push(current);
  return blocks;
}

const blockText = (block: string[]) =>
  (block[0].match(VERSE_LABEL)?.[1] ?? block[0]).trim();

/** A strophe that is nothing but the Hallel's "Alleluia!", which is dropped. */
const isHallelujahBlock = (block: string[]) =>
  block.length === 1 && /^allel[u\u00fa]ia\s*[!.]?$/i.test(blockText(block));

/** A strophe that is nothing but NT 7's response, which is dropped with it. */
const isResponseBlock = (block: string[]) =>
  block.length === 1 && /^R\.\s/.test(blockText(block));

/** Either — the two lone refrains the index drops as it reads. */
const isRefrainBlock = (block: string[]) =>
  isHallelujahBlock(block) || isResponseBlock(block);

test('a rendered psalm is its file again, strophes and all', () => {
  const keys = listAllKeys();
  assert.ok(keys.length > 200, `only ${keys.length} entries indexed`);

  const wrong: string[] = [];
  for (const key of keys) {
    const entry = getEntryByKey(key)!;
    const blocks = sourceBlocks(entry);
    if (entry.heading) blocks.shift();
    const expected = blocks
      .filter(block => !isRefrainBlock(block))
      .map(block => block.map(l => l.match(VERSE_LABEL)?.[1] ?? l).join('\n'))
      .join('\n\n');
    // The files end with the older Glory Be; the book has one of its own everywhere.
    const verses = (t: string) => t.replace(/\n\nGl[oó]ry (?:be )?to the F[aá]ther[\s\S]*$/, '');
    if (verses(expected) !== verses(entry.rawText)) wrong.push(key);
  }
  // These differ from their files by the misprints mended as they are read (TEXT_MISPRINTS), a long dash's spaces among them, and by the capitals
  // left in the middle of a sentence (MID_SENTENCE_CAPITAL).
  assert.deepEqual(wrong, ['nt-5', 'nt-6', 'nt-8', 'nt-9', 'ot-1', 'ot-11', 'ot-19', 'ot-2', 'ot-23', 'ot-25', 'ot-30', 'ot-38', 'ot-40', 'ot-41', 'ot-45', 'ot-46', 'ot-5', 'ot-54',
    'ot-55', 'ot-58', 'ot-6', 'ot-8', 'psalm-105', 'psalm-120', 'psalm-123', 'psalm-124', 'psalm-125', 'psalm-136', 'psalm-145', 'psalm-149', 'psalm-45', 'psalm-48', 'psalm-50', 'psalm-53', 'psalm-69', 'psalm-78', 'psalm-7800', 'psalm-8', 'psalm-84', 'psalm-89', 'psalm-8900']);
});

test('the lone refrains go: the Hallel\'s Alleluia and NT 7\'s response', () => {
  // The superscription is not sung in the office — the Latin psalter of the
  // Liturgy of the Hours has no "alleluia" in any of its 150 psalms — and a
  // one-line strophe takes a slot in the mediant/termination alternation, so
  // leaving it in pointed everything after it backwards.
  const withLoneAlleluia = listAllKeys().filter(key => {
    const entry = getEntryByKey(key)!;
    return entry.rawText.split(/\n\s*\n/)
      .some(strophe => /^allel[u\u00fa]ia\s*[!.]?$/i.test(strophe.trim()));
  });
  assert.deepEqual(withLoneAlleluia, []);

  // Fifteen files carry one; eight of them open on it, so those psalms were
  // mispointed from their first line to their last.
  const dropped = listAllKeys().filter(key => {
    const entry = getEntryByKey(key)!;
    return sourceBlocks(entry).some(isHallelujahBlock);
  });
  assert.equal(dropped.length, 15, `expected 15 Hallel files, got ${dropped.join(', ')}`);

  // NT 12's "Allelúia!" is the response of the canticle of Revelation 19, and
  // stands with the two lines of its verse rather than alone in a strophe.
  const nt12 = getEntryByKey('nt-12')!;
  assert.equal(nt12.rawText.match(/^Allel\u00faia!$/gm)?.length, 4);

  // "R." is the psautier's own marker for a response and falls in one file:
  // NT 7, 1 Timothy 3:16, where it stands four times as a strophe of its own.
  // The user's ruling was to drop it as the Alleluia is dropped.
  const withResponse = listAllKeys().filter(key => {
    const entry = getEntryByKey(key)!;
    return entry.rawText.split(/\n\s*\n/).some(strophe => /^R\.\s/.test(strophe.trim()));
  });
  assert.deepEqual(withResponse, []);

  const withResponseInFile = listAllKeys()
    .filter(key => sourceBlocks(getEntryByKey(key)!).some(isResponseBlock));
  assert.deepEqual(withResponseInFile, ['nt-7']);
});

test('NT 7 alternates mediant and termination once its response is gone', () => {
  // Each response took a slot in the alternation, so the whole canticle came
  // out inverted — termination where the mediant belongs, first line to last.
  const roles = describeStructure(getEntryByKey('nt-7')!.rawText)
    .flat()
    .filter(h => h.role !== 'divider');

  assert.equal(roles[0].role, 'first');
  assert.match(roles[0].text, /^He was m\u00e1nifested/);
  for (let i = 0; i < roles.length; i++) {
    if (roles[i].role === 'flex') continue;
    const expected = roles[i - 1]?.role === 'first' ? 'termination' : 'first';
    assert.equal(roles[i].role, expected, `line ${i} "${roles[i].text}"`);
  }
});

test('a psalm that opened on Alleluia now alternates mediant and termination', () => {
  // Psalm 111's "1 Alleluia!" used to take the first slot, so every verse of
  // the psalm was sung to the wrong half of the tone.
  const roles = describeStructure(getPsalmText(111, 'grail')!.rawText)
    .flat()
    .filter(h => h.role !== 'divider');
  assert.equal(roles[0].role, 'first');
  assert.match(roles[0].text, /^I will pr\u00e1ise the L\u00f3rd/);

  // Every verse is a mediant followed by a termination. A flex takes no part
  // in that alternation: it opens a three-line verse, so a mediant follows it.
  for (let i = 0; i < roles.length; i++) {
    if (roles[i].role === 'flex') continue;
    const expected = roles[i - 1]?.role === 'first' ? 'termination' : 'first';
    assert.equal(roles[i].role, expected, `line ${i} "${roles[i].text}"`);
  }
});

test('Psalm 111 keeps verse 1 on the line the office actually sings', () => {
  // The dropped strophe carried the verse number; the unlabelled line beneath
  // it inherits it, so a range that asks for verse 1 still finds the psalm.
  const entry = getPsalmText(111, 'grail')!;
  assert.equal(entry.verses[0].num, 1);
  assert.match(entry.verses[0].text, /^I will pr\u00e1ise the L\u00f3rd/);
  assert.ok(getPsalmText(111, 'grail', '1-4'));
});

test('no entry is nothing but its Glory Be', () => {
  // NT 10, NT 12, OT 16 and nine others open on a line the old parser could
  // not label — a chapter:verse reference, an "Allelúia!", a response — and
  // it dropped every unlabelled verse on the floor.
  const hollow = listAllKeys().filter((key) => {
    const entry = getEntryByKey(key)!;
    return !entry.rawText.replace(entry.doxology, '').trim();
  });
  assert.deepEqual(hollow, []);
});

test('Psalm 116:10-19 opens on verse 10 and ends on one doxology', () => {
  const entry = getPsalmText(116, 'grail', '10-19');
  assert.ok(entry, 'Psalm 116 verses 10-19 not found');

  assert.deepEqual(
    [...new Set(entry.verses.map(v => v.num))],
    [10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  );
  assert.ok(entry.doxology, 'no doxology parsed');
  assert.ok(!entry.rawText.startsWith(entry.doxology), 'the doxology came first');
  assert.ok(entry.rawText.trimEnd().endsWith(entry.doxology), 'the doxology is not last');
  assert.equal(entry.rawText.split(entry.doxology).length - 1, 1, 'more than one doxology');

  // 10 and 11 are one strophe in the file, 12 and 13 the next, and so on.
  assert.equal(entry.verses[0].strophe, entry.verses[1].strophe);
  assert.notEqual(entry.verses[1].strophe, entry.verses[2].strophe);
});

test('the two halves of Psalm 116 are cut apart at the right verse', () => {
  const first = getPsalmText(116, 'grail', '1-9')!;
  const second = getPsalmText(116, 'grail', '10-19')!;
  assert.deepEqual([...new Set(first.verses.map(v => v.num))], [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const body = (e: PsalmEntry) => e.rawText.replace(e.doxology, '').trim();
  assert.notEqual(body(first), body(second));
  assert.ok(!body(first).includes(body(second)));
});

test('a range naming no verse of the psalm yields nothing, not a bare Glory Be', () => {
  assert.equal(getPsalmText(116, 'grail', '900-999'), null);
});

test('a discontiguous Office of Readings selection omits the intervening verses', () => {
  const entry = getPsalmText(35, 'grail', '1-3,9-12');
  assert.ok(entry);
  assert.deepEqual([...new Set(entry.verses.map(verse => verse.num))], [1, 2, 3, 9, 10, 11, 12]);
  assert.ok(!entry.verses.some(verse => verse.num >= 4 && verse.num <= 8));
});

test('the strophes of Psalm 119 join in the order they are prayed', () => {
  // Sorting the keys as strings puts 119.105-112 before 119.9-16, which would
  // print the psalm out of order. Each part's text must appear in the joined
  // psalm, once, in the order its verses are numbered.
  const parts = listAllKeys()
    .filter(k => k.startsWith('psalm-119.'))
    .map(k => getEntryByKey(k)!)
    .sort((a, b) => a.verses[0].num - b.verses[0].num);
  assert.equal(parts.length, 22, 'Psalm 119 is on file in 22 strophes');

  const whole = getPsalmText(119, 'grail')!;
  let previous = -1;
  for (const part of parts) {
    const body = part.rawText.replace(part.doxology, '').trim();
    const at = whole.rawText.indexOf(body);
    assert.ok(at > previous, `strophe ${part.title} is out of order`);
    previous = at;
  }
  assert.equal(whole.rawText.split(whole.doxology).length - 1, 1, 'one doxology per psalm');
  assert.equal(whole.verses[0].num, 1);
  assert.equal(whole.verses[whole.verses.length - 1].num, 176);
});

test("the Grail's «* * *» takes no part in the chanting (Psalm 24)", async () => {
  const { getPsalmText, chantMarkedStrophes, unmarkChantLines } = await import('./psalm-index');
  const entry = getPsalmText(24, 'grail', '1-10')!;
  const marked = chantMarkedStrophes(entry.verses).join('\n\n');
  assert.ok(marked.includes('\n* * *\n') || /^\* \* \*$/m.test(marked));
  assert.doesNotMatch(marked, /^\* \* \* [*†]$/m);
  assert.equal(unmarkChantLines('* * *\nthe kíng of glóry! *'), '* * *\nthe kíng of glóry!');
});

test('a line that goes on with its sentence has no capital, a proper name and a quotation keep theirs', () => {
  assert.match(getPsalmText(8, 'grail')!.rawText, /his féet,\s+áll of them, shéep/);
  assert.match(getPsalmText(105, 'grail')!.rawText, /to anóther,\s+he allówed/);
  assert.match(getPsalmText(105, 'grail')!.rawText, /ahéad of them,\s+Jóseph/);
  assert.match(getEntryByKey('nt-5')!.rawText, /líkeness;\s+and fóund/);
  for (const key of listAllKeys()) assert.doesNotMatch(getEntryByKey(key)!.rawText, /,\n+(?:And|Ánd|To|So|Só|Or|He|Yóu|Áll)\s/, key);
});

test('the canticle of Colossians is divided as its Latin: each half-verse a line, verse 19 where it begins', async () => {
  const { chantMarkedStrophes } = await import('./psalm-index');
  const latin = `12 Grátias agámus Deo Patri, *\nqui idóneos nos fecit in partem sortis sanctórum in lúmine;
13 qui erípuit nos de potestáte tenebrárum *\net tránstulit in regnum Fílii dilectiónis suæ,
14 in quo habémus redemptiónem, *\nremissiónem peccatórum;\n
15 qui est imágo Dei invisíbilis, *\nprimogénitus omnis creatúræ,
16 quia in ipso cóndita sunt univérsa †\nin cælis et in terra, *\nvisibília et invisibília,
sive throni sive dominatiónes *\nsive principátus sive potestátes.\n
Ómnia per ipsum et in ipsum creáta sunt, †\n17 et ipse est ante ómnia, *\net ómnia in ipso constant.\n
18 Et ipse est caput córporis ecclésiæ; †\nqui est princípium, primogénitus ex mórtuis, *\nut sit in ómnibus ipse primátum tenens,
19 quia in ipso complácuit omnem plenitúdinem habitáre *\n20 et per eum reconciliáre ómnia in ipsum,
pacíficans per sánguinem crucis eius, *\nsive quæ in terris sive quæ in cælis sunt.`;
  const marked = chantMarkedStrophes(getEntryByKey('nt-6')!.verses, latin).join('\n');
  assert.match(marked, /we have redémption, \*\nthe forgíveness of síns\./);
  assert.match(marked, /whether thrónes or domínions, \*\nprincipálities or pówers\./);
  assert.match(marked, /the Chúrch, †\n.*the déad \*\nthat hé may have prímacy in áll things\.\nFor in hím .* dwéll, \*/);
});

test('no line of a psalm or canticle begins a sentence with a small letter', () => {
  for (const key of listAllKeys()) {
    assert.doesNotMatch(getEntryByKey(key)!.rawText, /\.\n+(?:\d+\p{Ll}?\s+)?\p{Ll}/u, key);
  }
});

test('a verse with a flex does not run over the English strophe break (Ps 139, 3-4)', async () => {
  const { chantMarkedStrophes: marked, getPsalmText: psalm } = await import('./psalm-index');
  // The Nova Vulgata's verses, «Et omnes vias meas perspexísti, † quia nondum…, * et ecce…».
  const latin = '1 a, *\n2 b.\nc, *\n3 d.\nE, †\n4 f, *\ng.\n5 H, *\ni.';
  const strophes = marked(psalm(139, 'grail', '1-6')!.verses, latin);
  assert.match(strophes[0], /through and thr[oó]ugh\.$/);
  assert.match(strophes[1], /^Before [eé]ver a w[oó]rd is on my t[oó]ngue, \*\n/);
  // A couplet over the break stays one verse (Ps 6, 4).
  assert.match(marked(psalm(6, 'grail', undefined)!.verses).join('\n\n'), /sh[aá]ken[.,;]? \*\n\nBut y?/);
});
