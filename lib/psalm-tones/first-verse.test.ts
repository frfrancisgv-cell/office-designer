import test from 'node:test';
import assert from 'node:assert/strict';
import { firstVerseTexts, latinVerses, firstVerseRange, firstVerseText, sungVerseInBase, sungVerseRange } from './first-verse';

test('a verse printed on one line is one line', () => {
  const psalm = 'Magníficat * ánima mea Dóminum.\nEt exsultávit spíritus meus * in Deo salutári meo.';
  assert.deepEqual(firstVerseRange(psalm), { start: 0, end: 1 });
  assert.equal(firstVerseText(psalm), 'Magníficat * ánima mea Dóminum.');
});

test('a verse iBreviary broke after its asterisk is rejoined', () => {
  // iBreviary prints the termination half under the mediant half, so the
  // first line has nothing after its `*` and the score used to come out
  // empty — a Latin Magnificat printed as pointed text with no notation.
  const psalm = 'Magníficat*\n   ánima mea Dóminum,\net exsultávit spíritus meus*\n   in Deo salvatóre meo,';
  assert.deepEqual(firstVerseRange(psalm), { start: 0, end: 2 });
  assert.equal(firstVerseText(psalm), 'Magníficat* ánima mea Dóminum,');
});

test('a verse with a flex takes all three of its lines', () => {
  const psalm = 'The Lord’s revelation to my Master: †\n“Sit on my right: *\nyour foes I will put beneath your feet.”\n\nThe Lord will wield.';
  assert.deepEqual(firstVerseRange(psalm), { start: 0, end: 3 });
});

test('leading blank lines are skipped and a stanza break stops the search', () => {
  assert.deepEqual(firstVerseRange('\n\nOnly verse * pointed.'), { start: 2, end: 3 });
  // A psalm left hanging on a marker at the end of its stanza cannot run on
  // into the next one.
  assert.deepEqual(firstVerseRange('Hanging half *\n\nNext stanza.'), { start: 0, end: 1 });
});

test('unmarked text is left as a single line', () => {
  // The Grail psalter carries no markers; the pointing engine infers them,
  // and this runs before that, so it must not guess.
  assert.equal(firstVerseText('The Lórd’s revelátion to my Lórd:\n``Sít at my right hánd,'), 'The Lórd’s revelátion to my Lórd:');
});

test('text with nothing in it has no first verse', () => {
  assert.equal(firstVerseRange('   \n\n  '), null);
  assert.equal(firstVerseText(''), '');
});

test('the lines an English verse has beyond its notes stay with the psalm', () => {
  const psalm = 'My sóul procláims the gréatness of the <b>Lórd</b>, †\nand my spírit rejóices *\nin Gód.';
  assert.deepEqual(sungVerseRange(psalm, '(c4) My(f) sóul(g) pro(h)cláims(h) the(h) gréat(h)ness(h) of(h) the(h) Lórd,(h.) (::)'), { start: 0, end: 1 });
});

test('English pointed without marks has its verse found where the pointing put them', () => {
  const base = 'By the rívers of Bábylon\nthere we sat and wépt,\nremémbering Síon;\non the póplars';
  const pointed = 'By the rívers of <b>Báb</b>ylon †\nthere we sat and <b>wépt</b>, *\nremémbering <b>Sí</b>on;\non the póplars *';
  const gabc = '(c4) By(f) the(g) rí(h)vers(h) of(h) Báb(h)y(h)lon(h) †(:) there(h) we(h) sat(h) and(h) wépt,(h) *(:) re(h)mém(h)ber(h)ing(h) Sí(h)on;(h)';
  assert.deepEqual(sungVerseInBase(base, pointed, gabc), { start: 0, end: 3 });
});

test('Latin alone has its first two verses with notes, and the psalm goes on from the third', () => {
  const psalm = 'Dómine, scrutátus es *\net cognovísti me.\n\nTu cognovísti *\nsessiónem meam.\nIntellexísti *\nde longe.';
  assert.deepEqual(firstVerseTexts(psalm, 2), ['Dómine, scrutátus es * et cognovísti me.', 'Tu cognovísti * sessiónem meam.']);
  const one = '(c4) Dó(f)mi(g)ne,(h) scru(h)tá(h)tus(h) es(h) *(:) et(h) co(h)gno(h)ví(h)sti(h) me.(h)';
  assert.deepEqual(sungVerseRange(psalm, one), { start: 0, end: 2 });
  assert.deepEqual(sungVerseRange(psalm, `${one} (::) Tu(h) co(h)gno(h)ví(h)sti(h) *(:) ses(h)si(h)ó(h)nem(h) me(h)am.(h)`), { start: 0, end: 5 });
  assert.deepEqual(latinVerses({ lang: 'la', psalmNumber: 'Magnificat' }), { verses: 2, intoneEach: true });
  assert.deepEqual(latinVerses({ lang: 'la', psalmNumber: 139 }), { verses: 2, intoneEach: false });
  assert.deepEqual(latinVerses({ lang: 'en' }), {});
  assert.deepEqual(latinVerses({ lang: 'la', second: { content: '', lang: 'en', layout: 'side-by-side' } as never }), {});
});
