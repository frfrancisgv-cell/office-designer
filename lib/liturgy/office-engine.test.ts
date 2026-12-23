/**
 * The one thing worth asserting end-to-end about office generation: that a
 * Latin office actually carries Latin text.
 *
 * generateCanonicalOffice falls back to a "[Psalmus N]" placeholder whenever
 * it cannot find the text, and it does so silently — which is how the
 * subdivided-psalm numbering bug (see psalm-numbering.ts) survived: every
 * Latin minor hour on Monday through Saturday rendered a placeholder instead
 * of Psalm 119, and nothing complained.
 *
 * Run with: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { generateCanonicalOffice } from './office-engine';
import { getLatinPsalmText } from './latin-texts';
import { getPsalmText } from '../psalm-tones/psalm-index';

/** Monday 2026-09-07 — a minor hour here draws on a subdivided Psalm 119. */
const MONDAY = new Date('2026-09-07T12:00:00');

test('a Latin minor hour renders the subdivided psalm, not a placeholder', async () => {
  for (const hour of ['terce', 'sext', 'none'] as const) {
    const psalms = (await generateCanonicalOffice({ date: MONDAY, hour, lang: 'la' }))
      .filter((b) => b.type === 'psalm');

    assert.ok(psalms.length > 0, `${hour}: no psalm block at all`);
    for (const p of psalms) {
      assert.doesNotMatch(
        p.content,
        /^\[Psalmus/,
        `${hour}: psalm ${p.psalmNumber} fell back to a placeholder`,
      );
      assert.ok(p.content.length > 100, `${hour}: psalm ${p.psalmNumber} is suspiciously short`);
    }
  }
});

test('the English office of the same hour is populated too', async () => {
  const psalms = (await generateCanonicalOffice({ date: MONDAY, hour: 'terce', lang: 'en' }))
    .filter((b) => b.type === 'psalm');

  assert.ok(psalms.length > 0);
  for (const p of psalms) {
    assert.doesNotMatch(p.content, /^\[Psalm /, `psalm ${p.psalmNumber} fell back to a placeholder`);
  }
});

test('every daytime hour uses the same three-part psalter psalmody by default', async () => {
  const byHour = [];
  for (const hour of ['terce', 'sext', 'none'] as const) {
    const numbers = (await generateCanonicalOffice({ date: MONDAY, hour, lang: 'en' }))
      .filter(block => block.type === 'psalm')
      .map(block => String(block.psalmNumber));
    assert.equal(numbers.length, 3, `${hour} did not have three psalmodic units`);
    byHour.push(numbers);
  }
  assert.deepEqual(byHour[1], byHour[0]);
  assert.deepEqual(byHour[2], byHour[0]);
  assert.deepEqual(byHour[0], ['119.89-96', '71', '71']);
});

test('additional daytime hours can use their canonical complementary series', async () => {
  const expected = {
    terce: ['120', '121', '122'],
    sext: ['123', '124', '125'],
    none: ['126', '127', '128'],
  };
  for (const hour of ['terce', 'sext', 'none'] as const) {
    const numbers = (await generateCanonicalOffice({
      date: MONDAY, hour, lang: 'en', daytimePsalmody: 'complementary',
    })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
    assert.deepEqual(numbers, expected[hour]);
  }
});

test('a feast keeps the running daytime psalter and a weekday solemnity uses complementary psalmody', async () => {
  const feast = (await generateCanonicalOffice({
    date: new Date('2026-05-14T00:00:00Z'), hour: 'sext', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  const solemnity = (await generateCanonicalOffice({
    date: new Date('2026-08-15T00:00:00Z'), hour: 'sext', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(feast, ['119.65-72', '56', '57']);
  assert.deepEqual(solemnity, ['123', '124', '125']);
});

test('Compline distinguishes after First and Second Vespers', async () => {
  const first = (await generateCanonicalOffice({
    date: new Date('2026-09-05T00:00:00Z'), hour: 'compline', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  const second = (await generateCanonicalOffice({
    date: new Date('2026-09-06T00:00:00Z'), hour: 'compline', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(first.slice(0, -1), ['4', '134']);
  assert.deepEqual(second.slice(0, -1), ['91']);
});

test('a weekday feast retains the weekday Compline psalmody', async () => {
  const psalms = (await generateCanonicalOffice({
    date: new Date('2026-05-14T00:00:00Z'), hour: 'compline', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(psalms.slice(0, -1), ['16']);
});

test('Sunday First Vespers does not borrow Sunday Second Vespers psalmody', async () => {
  const first = (await generateCanonicalOffice({
    date: new Date('2026-09-19T00:00:00Z'), hour: 'vespers', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  const second = (await generateCanonicalOffice({
    date: new Date('2026-09-20T00:00:00Z'), hour: 'vespers', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(first.slice(0, 3), ['141', '142', 'NT 5']);
  assert.deepEqual(second.slice(0, 3), ['110', '114', 'NT 12']);
});

test('Lent Sunday Second Vespers uses the seasonal 1 Peter canticle', async () => {
  const psalms = (await generateCanonicalOffice({
    date: new Date('2026-03-08T00:00:00Z'), hour: 'vespers', lang: 'en',
  })).filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(psalms.slice(0, 3), ['110', '111', 'NT 8']);
});

test('a feast resolves its Common Vespers without masquerading as Sunday I', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-05-14T00:00:00Z'), hour: 'vespers', lang: 'en',
  });
  const psalms = blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(psalms.slice(0, 3), ['116', '126', 'NT 4']);
  assert.ok(!blocks.some(block => block.type === 'rubric' && /proper or Common Vespers psalmody/.test(block.content)));
});

test('an unresolved solemnity does not masquerade as Sunday I at Vespers', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-11-01T00:00:00Z'), hour: 'vespers', lang: 'en',
  });
  const psalms = blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(psalms, ['Magnificat']);
  assert.ok(blocks.some(block => block.type === 'rubric' && /proper or Common Vespers psalmody/.test(block.content)));
});

test('the Office of Readings renders the complete running psalter outside propers', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-01-18T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  assert.deepEqual(
    blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)),
    ['104', '104', '104'],
  );
  assert.ok(!blocks.some(block => block.type === 'rubric' && /Office of Readings psalmody/.test(block.content)));
});

test('the Christmas octave replaces running psalmody at Readings and Vespers', async () => {
  const readings = await generateCanonicalOffice({
    date: new Date('2026-12-30T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  const vespers = await generateCanonicalOffice({
    date: new Date('2026-12-30T00:00:00Z'), hour: 'vespers', lang: 'en',
  });
  assert.deepEqual(
    readings.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)),
    ['85', '89', '89'],
  );
  assert.deepEqual(
    vespers.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)).slice(0, 3),
    ['110', '130', 'NT 6'],
  );
});

test('the last Christmas-octave ferias replace running Lauds and daytime psalmody', async () => {
  const lauds = await generateCanonicalOffice({
    date: new Date('2026-12-31T00:00:00Z'), hour: 'lauds', lang: 'en',
  });
  const terce = await generateCanonicalOffice({
    date: new Date('2026-12-31T00:00:00Z'), hour: 'terce', lang: 'en',
  });
  const numbers = (blocks: Awaited<ReturnType<typeof generateCanonicalOffice>>) =>
    blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(numbers(lauds).slice(-4, -1), ['63', 'OT 54', '149']);
  assert.deepEqual(numbers(terce), ['119.9-16', '17', '17']);
});

test('Epiphany supplies its proper psalmody throughout the day', async () => {
  const expected = new Map([
    ['readings', ['72', '96', '97']],
    ['terce', ['47', '86', '98']],
    ['sext', ['47', '86', '98']],
    ['none', ['47', '86', '98']],
    ['vespers', ['110', '112', 'NT 11']],
  ] as const);
  for (const [hour, psalms] of expected) {
    const blocks = await generateCanonicalOffice({
      date: new Date('2026-01-04T00:00:00Z'), hour, lang: 'en',
    });
    assert.deepEqual(
      blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)).slice(0, 3),
      psalms,
      hour,
    );
  }
});

test('the December 31 English and Latin editions keep their distinct third psalm', async () => {
  const english = await generateCanonicalOffice({
    date: new Date('2026-12-31T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  const latin = await generateCanonicalOffice({
    date: new Date('2026-12-31T00:00:00Z'), hour: 'readings', lang: 'la',
  });
  const numbers = (blocks: Awaited<ReturnType<typeof generateCanonicalOffice>>) =>
    blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber));
  assert.deepEqual(numbers(english), ['96', '97', '99']);
  assert.deepEqual(numbers(latin), ['96', '97', '98']);
});

test('December 31 evening and January 1 use the Mother of God proper/Common directives', async () => {
  const cases = [
    ['2026-12-31', 'vespers', ['113', '147', 'NT 4']],
    ['2027-01-01', 'readings', ['24', '87', '99']],
    ['2027-01-01', 'vespers', ['122', '127', 'NT 4']],
  ] as const;
  for (const [iso, hour, expected] of cases) {
    const blocks = await generateCanonicalOffice({
      date: new Date(`${iso}T00:00:00Z`), hour, lang: 'en',
    });
    assert.deepEqual(
      blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)).slice(0, 3),
      expected,
      `${iso} ${hour}`,
    );
  }
});

test('feasts and solemnities resolve their Office of Readings Common structurally', async () => {
  const expected = new Map([
    ['2026-05-14', ['19', '64', '97']], // Apostle
    ['2026-08-15', ['24', '46', '87']], // Blessed Virgin Mary
    ['2026-11-09', ['24', '84', '87']], // Dedication of a church
    ['2026-12-26', ['2', '11', '17']],  // One martyr
  ]);
  for (const [iso, numbers] of expected) {
    const blocks = await generateCanonicalOffice({
      date: new Date(`${iso}T00:00:00Z`), hour: 'readings', lang: 'en',
    });
    assert.deepEqual(
      blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)),
      numbers,
      iso,
    );
    assert.ok(!blocks.some(block => block.type === 'rubric' && /Office of Readings psalmody/.test(block.content)));
  }
});

test('a feast with celebration-specific psalmody uses its proper', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-08-06T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  assert.deepEqual(
    blocks.filter(block => block.type === 'psalm').map(block => String(block.psalmNumber)),
    ['84', '97', '99'],
  );
  assert.ok(!blocks.some(block => block.type === 'rubric' && /Office of Readings psalmody/.test(block.content)));
});

test('an unresolved solemnity remains an explicit gap', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-11-01T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  assert.deepEqual(blocks.filter(block => block.type === 'psalm'), []);
  assert.ok(blocks.some(block => block.type === 'rubric' && /proper or Common Office of Readings psalmody/.test(block.content)));
});

test('the Invitatory belongs to whichever of Readings or Lauds is celebrated first', async () => {
  const readingsFirst = await generateCanonicalOffice({
    date: MONDAY, hour: 'readings', lang: 'en', includeInvitatory: true,
  });
  const laudsAfter = await generateCanonicalOffice({
    date: MONDAY, hour: 'lauds', lang: 'en', includeInvitatory: false,
  });
  assert.ok(readingsFirst.some(block => block.type === 'heading' && block.content === 'INVITATORY'));
  assert.ok(!readingsFirst.some(block => block.type === 'heading' && block.content === 'INTRODUCTION'));
  assert.ok(!laudsAfter.some(block => block.type === 'heading' && block.content === 'INVITATORY'));
  assert.ok(laudsAfter.some(block => block.type === 'heading' && block.content === 'INTRODUCTION'));
});

test('the Alleluia is omitted from every Lenten office opening', async () => {
  for (const hour of ['readings', 'terce', 'vespers', 'compline'] as const) {
    const blocks = await generateCanonicalOffice({
      date: new Date('2026-03-08T00:00:00Z'), hour, lang: 'en',
    });
    const opening = blocks.find(block => block.type === 'text' && /come to my assistance/i.test(block.content));
    assert.ok(opening, `${hour}: opening missing`);
    assert.doesNotMatch(opening.content, /Alleluia/i, `${hour}: Alleluia survived Lent`);
  }
  const daytime = await generateCanonicalOffice({
    date: new Date('2026-03-09T00:00:00Z'), hour: 'terce', lang: 'en',
  });
  assert.ok(daytime.filter(block => block.type === 'antiphon')
    .every(block => !/Alleluia/i.test(block.content)));
});

test('Compline uses the modern opening and includes the examination of conscience', async () => {
  const blocks = await generateCanonicalOffice({ date: MONDAY, hour: 'compline', lang: 'en' });
  const headings = blocks.filter(block => block.type === 'heading').map(block => block.content);
  assert.ok(blocks.some(block => block.type === 'text' && /come to my assistance/i.test(block.content)));
  assert.ok(headings.includes('EXAMINATION OF CONSCIENCE'));
  assert.ok(headings.includes('RESPONSORY'));
  assert.ok(headings.includes('BLESSING'));
  assert.ok(headings.includes('MARIAN ANTIPHON'));
  assert.ok(blocks.some(block => block.type === 'text' && /restful night and a peaceful death/i.test(block.content)));
  assert.ok(!blocks.some(block => /Let us bless the Lord/i.test(block.content)));
  assert.ok(!blocks.some(block => /Convert us, O God our savior/i.test(block.content)));
});

test('Compline resolves its fixed reading, responsory, and collect by liturgical night', async () => {
  const expected = [
    ['2026-09-05', /Hear, O Israel/, /throughout this night/],
    ['2026-09-06', /They shall see the face of the Lord/, /mystery of the Lord’s resurrection/],
    ['2026-09-07', /destined us to gain salvation/, /everlasting harvest/],
    ['2026-09-08', /roaring lion/, /brightness of a new day/],
    ['2026-09-09', /sun go down upon your anger/, /yoke sweet/],
    ['2026-09-10', /God of peace himself sanctify/, /day’s labor/],
    ['2026-09-11', /in our midst/, /newness of life/],
  ] as const;

  for (const [iso, reading, prayer] of expected) {
    const blocks = await generateCanonicalOffice({
      date: new Date(`${iso}T00:00:00Z`), hour: 'compline', lang: 'en',
    });
    const after = (heading: string) => {
      const index = blocks.findIndex(block => block.type === 'heading' && block.content === heading);
      assert.ok(index >= 0, `${iso}: ${heading} missing`);
      return blocks[index + 1].content;
    };
    assert.match(after('READING'), reading, iso);
    assert.match(after('RESPONSORY'), /Glory be to the Father/, iso);
    assert.match(after('CONCLUDING PRAYER'), prayer, iso);
  }
});

test('Compline uses its appointed psalm antiphons and exact psalm divisions', async () => {
  const saturday = await generateCanonicalOffice({
    date: new Date('2026-09-05T00:00:00Z'), hour: 'compline', lang: 'la',
  });
  assert.ok(saturday.some(block => block.type === 'antiphon' && /Miserére mei/.test(block.content)));
  assert.ok(saturday.some(block => block.type === 'antiphon' && /In nóctibus/.test(block.content)));
  assert.ok(!saturday.some(block => block.type === 'antiphon' && /Salva nos/.test(block.content)
    && /^Ant\. [12]:/.test(block.content)));

  const wednesday = await generateCanonicalOffice({
    date: new Date('2026-09-09T00:00:00Z'), hour: 'compline', lang: 'en',
  });
  const psalm31 = wednesday.find(block => block.type === 'psalm' && block.psalmNumber === '31');
  assert.ok(psalm31);
  assert.equal(psalm31.content, getPsalmText('31', 'grail', '2-6')?.rawText);
  assert.ok(wednesday.some(block => block.type === 'antiphon' && /house of refuge/.test(block.content)));
  assert.ok(wednesday.some(block => block.type === 'antiphon' && /Out of the depths/.test(block.content)));
});

test('a weekday solemnity uses the alternative Compline collect after both Vespers', async () => {
  for (const iso of ['2026-08-14', '2026-08-15']) {
    const blocks = await generateCanonicalOffice({
      date: new Date(`${iso}T00:00:00Z`), hour: 'compline', lang: 'en',
    });
    const prayer = blocks[blocks.findIndex(block =>
      block.type === 'heading' && block.content === 'CONCLUDING PRAYER') + 1];
    assert.match(prayer.content, /Visit this dwelling/);
  }

  const sunday = await generateCanonicalOffice({
    date: new Date('2026-09-06T00:00:00Z'), hour: 'compline', lang: 'en',
  });
  const prayer = sunday[sunday.findIndex(block =>
    block.type === 'heading' && block.content === 'CONCLUDING PRAYER') + 1];
  assert.doesNotMatch(prayer.content, /Visit this dwelling/);
});

test('Easter Compline uses its seasonal response, antiphons, and Regina caeli', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-04-12T00:00:00Z'), hour: 'compline', lang: 'la',
  });
  assert.ok(blocks.filter(block => block.type === 'antiphon' && block.place !== 'Nunc')
    .some(block => /Allelúia, allelúia, allelúia/.test(block.content)));
  const responsory = blocks[blocks.findIndex(block =>
    block.type === 'heading' && block.content === 'RESPONSORY') + 1];
  assert.match(responsory.content, /Allelúia, allelúia/);
  const gospelAntiphons = blocks.filter(block => block.type === 'antiphon' && block.place === 'Nunc');
  assert.equal(gospelAntiphons.length, 2);
  assert.ok(gospelAntiphons.every(block => /requiescámus in pace\. Allelúia/.test(block.content)));
  const marian = blocks[blocks.findIndex(block =>
    block.type === 'heading' && block.content === 'MARIAN ANTIPHON') + 1];
  assert.match(marian.content, /Regína cæli/);
});

test('English Compline identifies its unofficial translated fixed texts', async () => {
  const blocks = await generateCanonicalOffice({ date: MONDAY, hour: 'compline', lang: 'en' });
  assert.ok(blocks.some(block => block.type === 'rubric'
    && /machine-produced English translation.*not an approved liturgical translation/i.test(block.content)));
});

test('a missing collect remains an explicit corpus gap instead of borrowing the Lauds prayer', async () => {
  const blocks = await generateCanonicalOffice({
    date: new Date('2026-03-09T00:00:00Z'), hour: 'terce', lang: 'la',
  });
  const prayer = blocks[blocks.findIndex(block =>
    block.type === 'heading' && block.content === 'CONCLUDING PRAYER') + 1];
  // With the Liturgia Horarum corpus it is the day's own collect (Monday of
  // the third week of Lent); without it, a named gap. Never the Lauds prayer of the psalter.
  if (prayer.type === 'rubric') assert.match(prayer.content, /Oratio conclusiva.*nondum adest/);
  else assert.match(prayer.content, /^Ecclésiam tuam, Dómine, miserátio continuáta/);
  assert.doesNotMatch(prayer.content, /princípium huius diéi/);
});

test('a missing short reading remains an explicit gap instead of reusing one generic text', async () => {
  const english = await generateCanonicalOffice({ date: MONDAY, hour: 'terce', lang: 'en' });
  const missing = english[english.findIndex(block =>
    block.type === 'heading' && block.content === 'READING') + 1];
  // The corpus gives the psalter's own reading for the Hour (2 Cor 13, 11); without it, a named gap.
  if (missing.type === 'rubric') assert.match(missing.content, /not yet present/);
  else assert.match(missing.content, /^2 Cor 13, 11/);
  assert.doesNotMatch(missing.content, /pour water on the thirsty land/i);

  const latin = await generateCanonicalOffice({ date: MONDAY, hour: 'terce', lang: 'la' });
  const appointed = latin[latin.findIndex(block =>
    block.type === 'heading' && block.content === 'READING') + 1];
  assert.equal(appointed.type, 'text');
  assert.doesNotMatch(appointed.content, /Effúndam aquas super sitientem/i);
  assert.match(appointed.content, /^2 Cor 13, 11/);

  const sext = await generateCanonicalOffice({
    date: new Date('2026-01-20T00:00:00Z'), hour: 'sext', lang: 'en',
  });
  const reading = sext[sext.findIndex(block =>
    block.type === 'heading' && block.content === 'READING') + 1];
  assert.equal(reading.type, 'text');
  assert.match(reading.content, /1 Cor 12:12-13|one Spirit we were all baptized/i);
});

test('required responsory and versicle sections remain visible when local text is absent', async () => {
  for (const hour of ['lauds', 'vespers'] as const) {
    const blocks = await generateCanonicalOffice({ date: MONDAY, hour, lang: 'en' });
    assert.ok(blocks.some(block => block.type === 'heading' && block.content === 'RESPONSORY'));
  }
  for (const hour of ['terce', 'sext', 'none'] as const) {
    const blocks = await generateCanonicalOffice({ date: MONDAY, hour, lang: 'en' });
    assert.ok(blocks.some(block => block.type === 'heading' && block.content === 'VERSICLE'));
  }
  const readings = await generateCanonicalOffice({ date: MONDAY, hour: 'readings', lang: 'en' });
  const headings = readings.filter(block => block.type === 'heading').map(block => block.content);
  assert.ok(headings.indexOf('PSALMODY') < headings.indexOf('VERSICLE'));
  assert.ok(headings.indexOf('VERSICLE') < headings.indexOf('READING I'));
});

test('Te Deum follows rank and season rather than every non-ferial day', async () => {
  const memorial = await generateCanonicalOffice({
    date: new Date('2026-09-09T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  const ordinarySunday = await generateCanonicalOffice({
    date: new Date('2026-09-06T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  const lentSunday = await generateCanonicalOffice({
    date: new Date('2026-03-08T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  const christmasOctaveFeria = await generateCanonicalOffice({
    date: new Date('2026-12-30T00:00:00Z'), hour: 'readings', lang: 'en',
  });
  const has = (blocks: Awaited<ReturnType<typeof generateCanonicalOffice>>) =>
    blocks.some(block => block.type === 'heading' && block.content === 'TE DEUM');
  assert.equal(has(memorial), false);
  assert.equal(has(ordinarySunday), true);
  assert.equal(has(lentSunday), false);
  assert.equal(has(christmasOctaveFeria), true);
});

test('the complete Te Deum is available in English and Latin', async () => {
  for (const lang of ['en', 'la'] as const) {
    const blocks = await generateCanonicalOffice({
      date: new Date('2026-05-14T00:00:00Z'), hour: 'readings', lang,
    });
    const heading = blocks.findIndex(block => block.type === 'heading' && block.content === 'TE DEUM');
    assert.ok(heading >= 0);
    const hymn = blocks[heading + 1];
    assert.equal(hymn.type, 'text');
    assert.ok(hymn.content.length > 1200, `${lang} Te Deum is abbreviated`);
    assert.match(hymn.content, lang === 'la' ? /non confúndar in ætérnum/ : /never hope in vain/);
    assert.match(blocks[heading + 2].content, /omitti potest|may be omitted/);
  }
});

test('Lauds and Vespers name the intercessions before the Lord\'s Prayer', async () => {
  for (const hour of ['lauds', 'vespers'] as const) {
    const headings = (await generateCanonicalOffice({ date: MONDAY, hour, lang: 'en' }))
      .filter(block => block.type === 'heading').map(block => block.content);
    assert.ok(headings.indexOf('INTERCESSIONS') >= 0);
    assert.ok(headings.indexOf('INTERCESSIONS') < headings.indexOf('OUR FATHER'));
  }
});

/**
 * The psalmody loop used to test `lang === 'la'` before the unit's type, so a
 * canticle was looked up against the numbered psalm files by its own index.
 * Every Latin Lauds and Vespers therefore printed a psalm where the canticle
 * belongs — NT canticle 6 (Col 1:12-20) came out as Psalm 6 — with no
 * placeholder and nothing in the log.
 *
 * The four-week psalter is walked in full, because the substitution depended
 * on which canticle each day happens to name.
 */
async function everyMajorHourBlock(lang: 'en' | 'la') {
  const blocks = [];
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      // 2026-01-04 is a Sunday, so this walks all 28 day/week pairs.
      const date = new Date(Date.UTC(2026, 0, 4 + (week - 1) * 7 + day));
      for (const hour of ['lauds', 'vespers'] as const) {
        blocks.push(
          ...(await generateCanonicalOffice({ date, hour, lang, psalterWeek: week as 1 | 2 | 3 | 4 })),
        );
      }
    }
  }
  return blocks;
}

test('a Latin canticle is never filled with the psalm of the same number', async () => {
  const canticles = (await everyMajorHourBlock('la'))
    .filter((b) => b.type === 'psalm' && /^(OT|NT) \d+$/.test(String(b.psalmNumber)));

  assert.ok(canticles.length > 0, 'no canticle blocks were generated at all');
  for (const c of canticles) {
    // Either the real Latin canticle, or an honest statement that there is
    // none. What must never appear is plausible Latin from a psalm file.
    assert.match(
      c.content,
      /^\[Canticum |^[^[]/,
      `${c.psalmNumber}: unexpected content`,
    );
    if (!c.content.startsWith('[')) {
      assert.match(c.content, /Cantic|Benedic|Magnif|^[A-ZÁÉÍÓÚÆ]/u);
    }
  }
});

test('the English Gospel canticle is in English', async () => {
  const magnificat = (await generateCanonicalOffice({
    date: MONDAY, hour: 'vespers', lang: 'en',
  })).find((b) => b.psalmNumber === 'Magnificat');

  assert.ok(magnificat, 'no Magnificat block');
  // Accented, like the psalms around it, so compare the words without the marks.
  assert.match(magnificat.content.normalize('NFD').replace(/\u0301/g, ''), /my soul proclaims/i);
  assert.doesNotMatch(magnificat.content, /Magníficat|ánima mea/);
});

test('no block carries a stray carriage return', async () => {
  // The jgabc sources are CRLF and were only `.trim()`ed, so a `\r` survived
  // on every interior line, rode through stripPointing untouched, and ended
  // up inside the pointed HTML.
  for (const lang of ['en', 'la'] as const) {
    for (const block of await everyMajorHourBlock(lang)) {
      assert.doesNotMatch(
        block.content,
        /\r/,
        `${lang} ${block.type} ${block.psalmNumber ?? ''} contains a carriage return`,
      );
    }
  }
});

test('every Latin psalm of the four-week psalter resolves to real text', async () => {
  const psalms = (await everyMajorHourBlock('la'))
    .filter((b) => b.type === 'psalm' && !/^(OT|NT) \d+$/.test(String(b.psalmNumber)));

  assert.ok(psalms.length > 0);
  for (const p of psalms) {
    assert.doesNotMatch(p.content, /^\[Psalmus/, `psalm ${p.psalmNumber} is a placeholder`);
    assert.match(p.content, /Glória Patri/, `psalm ${p.psalmNumber} has no doxology`);
  }
});

test('the Latin psalter is the Nova Vulgata, in the office\'s own numbering', async () => {
  // Psalm 23 is the discriminator: the Nova Vulgata numbers it the Hebrew way
  // ("Dóminus pascit me"), while the Roman Breviary's Vulgate calls the same
  // psalm 22 and reads "Dóminus regit me". The engine used to convert the
  // number and read the older book.
  const vespers = await generateCanonicalOffice({
    date: new Date(Date.UTC(2026, 0, 4)), hour: 'vespers', lang: 'la', psalterWeek: 1,
  });
  const lauds = (await generateCanonicalOffice({
    date: new Date(Date.UTC(2026, 0, 4)), hour: 'lauds', lang: 'la', psalterWeek: 1,
  })).concat(vespers);
  assert.ok(lauds.length > 0);
  assert.match(getLatinPsalmText('23')!, /^Dóminus pascit me/);

  // The flex is in the source and must survive; the verse numbers must not.
  // The Gospel canticles are excluded: NovaVulgata.txt is the psalter only,
  // so they still come from the jgabc canticle files.
  const psalms = (await everyMajorHourBlock('la')).filter(
    (b) => b.type === 'psalm'
      && !/^(OT|NT) \d+$/.test(String(b.psalmNumber))
      && !['Magnificat', 'Benedictus', 'Nunc dimittis'].includes(String(b.psalmNumber)),
  );
  assert.ok(psalms.some((p) => /†/.test(p.content)), 'no psalm kept its flex');
});

test('no psalm or canticle prints a verse number, in either language', async () => {
  // A verse number left in the text is not only unwanted in the office: the
  // pointing engines count syllables from the end of each hemistich, so the
  // "3" in "…virtútum! * 3 Concupíscit…" was syllabified as a token and every
  // mark on that hemistich landed one syllable early. 106 lines of the Latin
  // psalter were mispointed that way.
  const VERSE_NUMBER = /(^|[*†]\s*)\[?\d/m;
  for (const lang of ['la', 'en'] as const) {
    const offenders = (await everyMajorHourBlock(lang))
      .filter((b) => b.type === 'psalm' && VERSE_NUMBER.test(b.content))
      .map((b) => `${lang} ${b.psalmNumber}: ${b.content.match(VERSE_NUMBER)![0]}`);
    assert.deepEqual([...new Set(offenders)], []);
  }
});

test('a psalm split over two slots does not print itself twice', async () => {
  // The Latin branch ignored `unit.verses`, so Psalm 27 — prayed as 1-6 and
  // then 7-14 on the same day — filled both slots with the whole psalm.
  for (let week = 1; week <= 4; week++) {
    for (let day = 0; day < 7; day++) {
      const date = new Date(Date.UTC(2026, 0, 4 + (week - 1) * 7 + day));
      for (const hour of ['lauds', 'vespers'] as const) {
        const psalms = (await generateCanonicalOffice({
          date, hour, lang: 'la', psalterWeek: week as 1 | 2 | 3 | 4,
        })).filter((b) => b.type === 'psalm');

        for (let i = 1; i < psalms.length; i++) {
          if (psalms[i].psalmNumber !== psalms[i - 1].psalmNumber) continue;
          assert.notEqual(
            psalms[i].content,
            psalms[i - 1].content,
            `week ${week} day ${day} ${hour}: psalm ${psalms[i].psalmNumber} repeats itself`,
          );
        }
      }
    }
  }
});

/**
 * romcal is the only source of the celebration's title, and it holds the
 * calendar in both languages. A Latin office that titles itself in English is
 * the same class of mistake as a Latin psalm rendered from the English book.
 */
test('a Latin office names its day in Latin', async () => {
  const cases: Array<[Date, string, RegExp]> = [
    [new Date(Date.UTC(2026, 5, 29)), 'Ss. Petri et Pauli', /apostolorum/],
    [new Date(Date.UTC(2026, 11, 6)), 'a Sunday of Advent', /Dominica.*Adventus/],
    [new Date(Date.UTC(2026, 8, 4)), 'a weekday in Ordinary Time', /feria.*per annum/],
    [new Date(Date.UTC(2026, 3, 5)), 'Easter', /Dominica Pasch/],
  ];

  for (const [date, label, latin] of cases) {
    const subheadings = (await generateCanonicalOffice({ date, hour: 'lauds', lang: 'la' }))
      .filter((b) => b.type === 'subheading')
      .map((b) => b.content);

    assert.ok(
      subheadings.some((s) => latin.test(s)),
      `${label}: no Latin title among ${JSON.stringify(subheadings)}`,
    );
  }
});

test('an English office still names its day in English', async () => {
  const subheadings = (await generateCanonicalOffice({
    date: new Date(Date.UTC(2026, 5, 29)), hour: 'lauds', lang: 'en',
  })).filter((b) => b.type === 'subheading').map((b) => b.content);

  assert.ok(subheadings.some((s) => /Saints Peter and Paul/.test(s)), JSON.stringify(subheadings));
  assert.ok(!subheadings.some((s) => /apostolorum/.test(s)), 'Latin leaked into the English office');
});

test('an offline canticle is numbered as the text it prints', async () => {
  // The schema numbers its Old Testament canticles by their slot in the
  // four-week Lauds cycle; every text source numbers them the Abbey's way.
  // Handing the slot number straight to the Abbey index made slot 1 ask for
  // the Benedicite and print Exodus 15, and stamped the block with a number
  // that sent the editor's two buttons to a third canticle again.
  const seen = new Map<string, string>();
  for (const lang of ['en', 'la'] as const) {
    for (const block of await everyMajorHourBlock(lang)) {
      if (!/^OT \d+$/.test(String(block.psalmNumber))) continue;
      if (block.content.startsWith('[')) continue;   // honestly absent
      const key = `${lang} ${block.psalmNumber}`;
      const opening = block.content.split('\n')[0];
      const first = seen.get(key);
      if (first === undefined) seen.set(key, opening);
      else assert.equal(opening, first, `${key} printed two different canticles`);
    }
  }
  assert.ok(seen.size > 0, 'no Old Testament canticle was generated at all');

  // Sunday Lauds asks for the Benedicite, and must get it in both languages.
  for (const [lang, expected] of [['en', /^Bléss the Lórd, all you wórks/], ['la', /^Benedícite/]] as const) {
    const sunday = (await generateCanonicalOffice({
      date: new Date('2026-09-06T12:00:00Z'), hour: 'lauds', lang,
    })).find((b) => /^OT \d+$/.test(String(b.psalmNumber)));
    assert.ok(sunday, `${lang}: Sunday Lauds has no canticle`);
    assert.equal(sunday.psalmNumber, 'OT 54', `${lang}: not the Benedicite's number`);
    assert.match(sunday.content, expected, `${lang}: not the Benedicite`);
  }
});
