import { test } from 'node:test';
import assert from 'node:assert/strict';

import { getLiturgicalContext } from './calendar-context';
import { getLatinDaytimeText } from './latin-daytime';

test('all 28 Ordinary Time psalter days resolve three distinct Latin daytime sets', async () => {
  const covered = new Set<string>();
  for (let offset = 0; offset < 330 && covered.size < 28; offset++) {
    const date = new Date('2026-01-12T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + offset);
    const context = await getLiturgicalContext(date, 'terce');
    if (context.season !== 'ordinary' || context.rank === 'SOLEMNITY' || context.rank === 'FEAST') continue;
    const key = `${context.psalterWeek}-${context.celebrationDate.getUTCDay()}`;
    if (covered.has(key)) continue;

    const offices = (['terce', 'sext', 'none'] as const).map(hour =>
      getLatinDaytimeText(context, hour));
    for (let index = 0; index < offices.length; index++) {
      const office = offices[index];
      assert.ok(office, `${key} ${(['terce', 'sext', 'none'] as const)[index]} missing`);
      assert.match(office.reading, /^\S/);
      assert.match(office.versicle, /^℣\.[\s\S]*\n℞\./);
      if (context.celebrationDate.getUTCDay() !== 0) {
        assert.match(office.prayer ?? '', /^Orémus\./);
        assert.match(office.prayer ?? '', /Amen\.$/);
      }
      assert.ok(office.sourcePages.length > 0);
    }
    assert.equal(new Set(offices.map(office => office!.reading)).size, 3, `${key}: readings collapsed`);
    assert.equal(new Set(offices.map(office => office!.versicle)).size, 3, `${key}: versicles collapsed`);
    if (context.celebrationDate.getUTCDay() !== 0) {
      assert.equal(new Set(offices.map(office => office!.prayer)).size, 3, `${key}: collects collapsed`);
    } else {
      assert.ok(offices.every(office => office!.prayer === undefined));
    }
    covered.add(key);
  }
  assert.equal(covered.size, 28);
});

test('Week IV Monday exposes the printed Terce, Sext, and None texts', async () => {
  const context = await getLiturgicalContext(new Date('2026-11-16T00:00:00Z'), 'terce');
  assert.equal(context.psalterWeek, 1);

  // Change only the structural psalter key; the resolver is intentionally
  // independent of civil dates.
  const weekFour = { ...context, psalterWeek: 4 as const };
  const terce = getLatinDaytimeText(weekFour, 'terce');
  const sext = getLatinDaytimeText(weekFour, 'sext');
  const none = getLatinDaytimeText(weekFour, 'none');
  assert.match(terce?.reading ?? '', /Lv 20, 26[\s\S]*Eritis mihi sancti/);
  assert.match(sext?.reading ?? '', /Sap 15, 1\. 3[\s\S]*Tu, Deus noster/);
  assert.match(none?.reading ?? '', /Bar 4, 21-22[\s\S]*Confídite, fílii/);
  assert.match(terce?.prayer ?? '', /labórem homínibus/);
  assert.match(sext?.prayer ?? '', /messis ac víneæ/);
  assert.match(none?.prayer ?? '', /ad templum ascendébant Apóstoli/);
});
