/**
 * The day's texts from the exported Liturgia Horarum corpus. The corpus is
 * not in the repository; without it these tests have nothing to read and pass.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { getLiturgicalContext } from './calendar-context';
import type { OfficeHour } from './calendar-context';
import { corpusLayers, englishAntiphon, getCorpusGospelCanticle, getCorpusHour, getCorpusLatinCanticle } from './horarum-corpus';

const present = fs.existsSync(path.join(process.cwd(), 'liturgia-horarum', 'corpus', 'index.json'));
const day = (date: string, hour: OfficeHour) => getLiturgicalContext(new Date(`${date}T00:00:00.000Z`), hour);

test('a weekday of Advent takes its reading from the season and nothing from another day', { skip: !present }, async () => {
  const lauds = getCorpusHour(await day('2026-12-16', 'lauds'), 'lauds', 'la')!;
  assert.equal(lauds.reading?.citation, 'Is 7, 14b-15');
  assert.match(lauds.responsory!.text, /^℟\. Super te, Ierúsalem/);
  assert.match(lauds.gospelAntiphon!.text, /^Consolámini/);
  assert.match(lauds.intercessions!.text, /^Verbum Dei in nobis/);
  assert.match(lauds.prayer!.text, /^Præsta, quǽsumus, omnípotens Deus, ut Fílii tui ventúra/);
});

test('from 17 December the date is asked before the week', { skip: !present }, async () => {
  const layers = corpusLayers(await day('2026-12-18', 'vespers'), 'vespers');
  assert.ok(layers.length >= 2 && layers[0].length > 0, 'no dated sections for 18 December');
});

test('a weekday of Ordinary Time is the psalter’s, with the Hour’s own collect', { skip: !present }, async () => {
  const context = await day('2027-07-13', 'sext');
  const sext = getCorpusHour(context, 'sext', 'la')!;
  assert.ok(sext.reading && sext.versicle && sext.prayer);
  assert.match(sext.prayer!.source, /^psalterium-w\d-d2-daytime$/);
});

test('a memorial keeps its saint’s collect at Vespers and the weekday’s reading', { skip: !present }, async () => {
  const vespers = getCorpusHour(await day('2027-01-28', 'vespers'), 'vespers', 'la')!;
  assert.match(vespers.prayer!.source, /^sanctis-/);
  assert.match(vespers.reading!.source, /^psalterium-/);
});

test('a Sunday sings the Gospel antiphon of its year', { skip: !present }, async () => {
  const context = await day('2027-01-17', 'lauds');
  const lauds = getCorpusHour(context, 'lauds', 'la')!;
  const byYear = { a: /^Ecce Agnus Dei/, b: /^Erat Andréas/, c: /^Núptiæ factæ sunt/ };
  assert.match(lauds.gospelAntiphon!.text, byYear[context.liturgicalYear]);
});

test('a feast does not borrow the psalter’s texts', { skip: !present }, async () => {
  const layers = corpusLayers(await day('2027-08-10', 'lauds'), 'lauds');
  assert.ok(layers.flat().every(id => !id.startsWith('psalterium-') && !id.startsWith('tempore-')));
});

test('English is the book’s, and marked when a machine drafted it', { skip: !present }, async () => {
  const lauds = getCorpusHour(await day('2026-12-16', 'lauds'), 'lauds', 'en')!;
  assert.match(lauds.intercessions!.text, /Emmanuel/);
  assert.equal(lauds.intercessions!.provisional, true);
  assert.match(englishAntiphon('Inclína, Dómine, aurem tuam et exáudi me.')!.text, /^Incline your ear/);
});

test('the psalter’s Latin canticles are found by their Abbey number', { skip: !present }, () => {
  const text = getCorpusLatinCanticle('OT 33')!;
  assert.match(text, /^Audíte, qui longe estis/);
  assert.match(text, /Glória Patri/);
  assert.doesNotMatch(text, /^\d/m);
  assert.match(getCorpusLatinCanticle('NT 12') ?? '', /allel[uú]ia/i);
});

test('the Gospel canticles are the breviary’s own Latin, in its strophes', { skip: !present }, () => {
  for (const [name, words] of [['Magnificat', /sanctum nomen eius/], ['Benedictus', /quia visitávit/], ['Nunc dimittis', /in pace/]] as const) {
    const text = getCorpusGospelCanticle(name)!;
    assert.match(text, words);
    assert.match(text, /Glória Patri/);
    const strophes = text.split(/\n\s*\n/);
    if (name !== 'Nunc dimittis') assert.ok(strophes.length >= 3, name);
  }
});
