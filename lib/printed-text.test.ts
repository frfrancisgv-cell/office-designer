import test from 'node:test';
import assert from 'node:assert/strict';
import { headingHtml, hungHtml, labelledText, precesText, proseHtml, safeHtml, verseHtml } from './printed-text';

test('only the tags of print come through', () => {
  assert.equal(safeHtml('<b onclick="x()">a</b><script>1</script><img src=x onerror=y> 1 < 2'), '<b>a</b>1 1 &lt; 2');
  assert.equal(safeHtml('<span class="lyps-star" style="x">*</span>'), '<span class="lyps-star">*</span>');
  assert.equal(safeHtml('one<div>two</div>'), 'one\ntwo');
});

test('quotation marks and red signs as the PDF has them', () => {
  assert.equal(proseHtml('V. He said, "Come," *'), '<span class="red-sign">℣.</span>\u00a0He said, “Come,”\u00a0<span class="red-sign">*</span>');
});

test('no line is broken between a number, a sign or a guillemet and its word', () => {
  assert.equal(proseHtml('He died on January 1, under her wings (Mt 23, 37).'), 'He died on January\u00a01, under her wings (Mt\u00a023,\u00a037).');
  assert.equal(proseHtml('In manus tuas, * Comméndo « spíritum ».'), 'In manus tuas, <span class="red-sign">*</span>\u00a0Comméndo «\u00a0spíritum\u00a0».');
});

test('whom a stanza is for is in red italics, not markup', () => {
  assert.equal(proseHtml('[alt:For a pope:] You ruled the fold.'), '<i class="red-sign">For a pope:</i> You ruled the fold.');
});

test('each line of a translation beside its chant is a box of its own, to be hung', () => {
  assert.equal(hungHtml('Lofty man,\nreceive *'),
    '<div class="hung-line">Lofty man,</div><div class="hung-line">receive\u00a0<span class="red-sign">*</span></div>');
  assert.equal(hungHtml('one <i>two\nthree</i> four'),
    '<div class="hung-line">one <i>two</i></div><div class="hung-line"><i>three</i> four</div>', 'italics go on over the line’s end');
});

test('a heading’s Scripture reference keeps its own letters', () => {
  assert.equal(headingHtml('Short Reading (1 Sm 15, 22)'), 'Short Reading<span class="normal-case"> (1\u00a0Sm\u00a015,\u00a022)</span>');
  assert.equal(headingHtml('Hymn'), 'Hymn');
});

test('the people’s response in the intercessions is in italics, and «Vel:» in red', () => {
  assert.equal(proseHtml(precesText('Let us pray: Come and save us.\n\nLord Jesus,\n— come quickly. Come and save us.')),
    'Let us pray: <i>Come and save us.</i>\n\nLord Jesus,\n— come quickly. <i>Come and save us.</i>');
  assert.equal(proseHtml(precesText('Petámus: Exáudi nos. Vel: Kýrie, eléison.')),
    'Petámus: <i>Exáudi nos.</i> <i class="red-sign">Vel:</i>\u00a0<i>Kýrie, eléison.</i>', '«Vel:» stays on the line of the response it offers');
  assert.equal(precesText('No response here.'), 'No response here.');
});

test('the bracketed «vel:» before a petition offered for another is in red, its bracket not', () => {
  assert.equal(proseHtml(precesText('Orémus: Exáudi nos.\n\nPópulum tuum custódi.\n(vel: Gentem nostram defénde.)')),
    'Orémus: <i>Exáudi nos.</i>\n\nPópulum tuum custódi.\n(<i class="red-sign">vel:</i>\u00a0Gentem nostram defénde.)');
  assert.equal(proseHtml(precesText('Let us pray: Hear us.\n\nGuard your people.\n(or: Kindly defend our nation.)')),
    'Let us pray: <i>Hear us.</i>\n\nGuard your people.\n(<i class="red-sign">or:</i>\u00a0Kindly defend our nation.)');
  assert.doesNotMatch(precesText('We pray (for: all).'), /red-sign/, 'the end of a word is not «or:»');
});

test('a label run into an antiphon is in red, in the language of the directions', () => {
  const block = { type: 'prose' as const, textLa: 'Pro presbytero: Omnibus ómnia factus sum.', textEn: 'For a priest: I have become all things to all.' };
  assert.equal(proseHtml(labelledText(block, 'la', true)!), '<i class="red-sign">For a priest:</i> Omnibus ómnia factus sum.');
  assert.equal(proseHtml(labelledText(block, 'la', false)!), '<i class="red-sign">Pro presbytero:</i> Omnibus ómnia factus sum.');
  assert.equal(proseHtml(labelledText(block, 'en', false)!), '<i class="red-sign">For a priest:</i> I have become all things to all.');
  assert.equal(labelledText({ ...block, textLa: 'In illo témpore: Dixit Iesus.' }, 'la', true), undefined);
});

test('a pointed word is not broken at its marks, nor the star from its word', () => {
  assert.equal(verseHtml('the <span class="lyps-pt">Lord</span>ly one <span class="lyps-star">*</span>'),
    '<span class="whole-word">the</span> <span class="whole-word"><span class="lyps-pt">Lord</span>ly</span> <span class="whole-word">one\u00a0<span class="lyps-star">*</span></span>');
  assert.match(verseHtml('tuam, *'), /tuam,\u00a0<span class="red-sign">\*<\/span>/);
});

test('a star or a cross is red wherever it stands in a verse, and only once', () => {
  assert.equal(verseHtml('meus, † et *'),
    '<span class="whole-word">meus,\u00a0<span class="red-sign">†</span></span> <span class="whole-word">et\u00a0<span class="red-sign">*</span></span>');
  assert.equal(verseHtml('one<sup class="lyps-flex">†</sup>'), '<span class="whole-word">one\u00a0<sup class="lyps-flex">†</sup></span>');
});

test('a dash is not parted from the word before it', () => {
  assert.equal(verseHtml('the earth —'), '<span class="whole-word">the</span> <span class="whole-word">earth\u00a0—</span>');
  assert.equal(verseHtml('— come'), '<span class="whole-word">—</span> <span class="whole-word">come</span>');
});
