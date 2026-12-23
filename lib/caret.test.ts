import test from 'node:test';
import assert from 'node:assert/strict';
import { findPlace, placeOf } from './caret';

test('a click on the printed text is found again in the text being edited', () => {
  const edited = 'Ant. 1. Glory to God *\nand glory to God in "the" highest';
  const place = placeOf('Ant.  Glory to God ', '* and glory to God in “the” highest');
  assert.equal(edited.slice(findPlace(edited, place)), 'and glory to God in "the" highest');
  // The nearer of two that read the same.
  assert.equal(findPlace('to God to God', placeOf('to God ', 'to God')), 7);
  assert.equal(findPlace('nothing alike', placeOf('', 'xyz')), 13);
});
