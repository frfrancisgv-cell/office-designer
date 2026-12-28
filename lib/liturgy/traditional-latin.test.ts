import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateCanonicalOffice } from './office-engine';
import { getLatinPsalmText } from './latin-texts';
import { latinPsalm, latinPsalterOf, traditionalCanticle, traditionalPsalm, type LatinPsalter, type VulgatePsalter } from './traditional-latin';

const sample: VulgatePsalter = {
  psalms: { '27': [[1, null, 'a * b'], [1, null, 'c * d'], [2, 3, 'e * f'], [4, null, 'g * h'], [7, null, 'i * k']] },
  divisions: { '27|1-4|I': [[0, 1], [2, 3]], '27|1-7': [[0], [1, 2, 3], [4]], '2|1-2': [[0], [1]] },
  texts: { 'Lc 1, 46': '46 Magníficat *\nánima mea\n\n47 Et exsultávit', 'Is 66, 10-14a': '10 Lætámini' },
};

test('a part of a psalm has its own verses, in the strophes the books give that part', () => {
  assert.equal(traditionalPsalm(sample, '27', '1-4'), 'a * b\nc * d\n\ne * f\ng * h');
  assert.equal(traditionalPsalm(sample, '27.7-14'), 'i * k');
  assert.equal(traditionalPsalm(sample, 27), 'a * b\n\nc * d\ne * f\ng * h\n\ni * k');
  assert.equal(traditionalPsalm(sample, '28'), null);
});

test('a canticle is found by the book\'s reference, and loses its verse numbers', () => {
  assert.equal(traditionalCanticle(sample, 'Lc 1, 46'), 'Magníficat *\nánima mea\n\nEt exsultávit');
  assert.equal(traditionalCanticle(sample, 'Cf. Is 66, 10-14 a'), 'Lætámini');
  assert.equal(traditionalCanticle(sample, 'Is 1, 1'), null);
});

test('the Nova Vulgata is what is given unasked', () => {
  assert.equal(latinPsalterOf(null), 'nova-vulgata');
  assert.equal(latinPsalterOf('something'), 'nova-vulgata');
  assert.match(latinPsalm('23')!, /^Dóminus pascit me/);
  assert.equal(latinPsalm('23')!.replace(/\n+/g, '\n'), getLatinPsalmText('23')!.replace(/\n+/g, '\n'));
});

// The text itself comes with the files copied from englishPsalter (scripts/psalter-shared.txt).
if (!fs.existsSync('data/vulgate-psalter.json')) {
  test('without the traditional text the office says so, and does not print the other in its place', async () => {
    const office = { date: new Date('2026-12-30T00:00:00Z'), hour: 'vespers' as const, lang: 'la' as const };
    await assert.rejects(generateCanonicalOffice({ ...office, latinPsalter: 'vulgate' }), /has not been copied here yet/);
    assert.ok((await generateCanonicalOffice(office)).length);
  });
} else {
  test('every psalm of the four weeks has its traditional Latin, whole and without numbers', async () => {
    const wrong = new Set<string>();
    let count = 0;
    for (let k = 0; k < 28; k++) for (const hour of ['lauds', 'vespers', 'readings', 'sext', 'compline'] as const) {
      const psalms = async (latinPsalter: LatinPsalter) => (await generateCanonicalOffice({
        date: new Date(Date.UTC(2026, 0, 4 + k)), hour, lang: 'la', psalterWeek: (Math.floor(k / 7) + 1) as 1 | 2 | 3 | 4, latinPsalter,
      })).filter(b => b.type === 'psalm');
      const nova = await psalms('nova-vulgata');
      (await psalms('vulgate')).forEach((b, i) => {
        count += 1;
        const { content } = nova[i];
        if (/^\d/.test(String(b.psalmNumber)) && b.content === content) wrong.add(`${b.psalmNumber}: not the traditional text`);
        if (/\d/.test(b.content)) wrong.add(`${b.psalmNumber}: a number`);
        if (b.content.includes('Glória Patri') !== content.includes('Glória Patri')) wrong.add(`${b.psalmNumber}: the Glory Be`);
        // The Vulgate's Psalm 14 is the longest beside the other: its third verse goes on with «Sepúlcrum patens est guttur eórum».
        if (b.content.length < content.length * 0.75 || b.content.length > content.length * 1.5) wrong.add(`${b.psalmNumber}: ${content.length} letters, ${b.content.length} here`);
        if (b.psalmNumber === 'Magnificat') assert.match(b.content, /a progénie in progénies/);
      });
    }
    assert.ok(count > 400, `${count}`);
    assert.deepEqual([...wrong], []);
  });
}
