import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partVerses } from './hymn-text';

test('two verses run together on a line are parted, by the measure of the hymn', () => {
  assert.equal(partVerses('A Patre Unigénite Ad nos venis per Vírginem,\nBaptísmi rore cónsecrans Cunctos, fide regénerans.\nAmen.'),
    'A Patre Unigénite\nAd nos venis per Vírginem,\nBaptísmi rore cónsecrans\nCunctos, fide regénerans.\nAmen.');
  assert.equal(partVerses('Ave maris stella,\nDei Mater alma,\nAtque semper Virgo, Felix cæli porta.'), 'Ave maris stella,\nDei Mater alma,\nAtque semper Virgo,\nFelix cæli porta.');
});

test('a hymn of long verses is left as it is', () => {
  const roma = 'O Roma felix, quæ tantórum príncipum\nes purpuráta pretióso sánguine,\nnon laude tua, sed ipsórum méritis';
  assert.equal(partVerses(roma), roma);
});

test('a verse the source breaks over two lines is one again', () => {
  const stanza = 'Laus uni ac trino Dómino,\nqui nos eius precátibus,\nperácto vitæ término,\nconiúngat\ncæli cívibus. Amen.';
  assert.equal(partVerses(stanza), stanza.replace('coniúngat\n', 'coniúngat '));
  // …and is not parted again where the Amen has lost its stop, as Volume III prints it.
  const whole = stanza.replace('coniúngat\n', 'coniúngat ').replace('Amen.', 'Amen');
  assert.equal(partVerses(whole), whole);
});

test('a verse does not end with the small word its last vowel is elided into', () => {
  const verses = 'confugiéntes, póscimus\nnostris ut adsis précibus.';
  assert.equal(partVerses(`Mole graváti críminum ad te, regína cǽlitum,\n${verses}`), `Mole graváti críminum\nad te, regína cǽlitum,\n${verses}`);
  assert.equal(partVerses('cum Spíritu Paráclito, in sempitérna sǽcula.\nDeo Patri sit glória\neiúsque soli Fílio'), 'cum Spíritu Paráclito,\nin sempitérna sǽcula.\nDeo Patri sit glória\neiúsque soli Fílio');
});
