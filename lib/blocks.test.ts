import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_LABELS, nameElements, nameSource } from './blocks';
import type { Block, BlockType } from './types';

const b = (type: BlockType, content: string, more: Partial<Block> = {}): Block => ({ id: content, type, content, ...more });
const G = { gabcScore: '(c4) A(g)' };

test('each element of an office is named for what it is', () => {
  const office = [
    b('heading', 'INTRODUCTION'), b('antiphon', 'God, come to my assistance.', G),
    b('heading', 'PSALMODY'), b('antiphon', 'Ant. 1. Come.', G), b('rubric', 'Psalm 139'),
    b('antiphon', 'O Lord, you search me', { ...G, psalmNumber: 139 }), b('psalm', 'you know', { psalmNumber: 139 }), b('antiphon', 'Ant. 1. Come.', G),
    b('heading', 'READING'), b('rubric', 'All sit.'), b('text', 'Brethren'),
    b('heading', 'RESPONSORY'), b('antiphon', '℟. Come', G),
    b('heading', 'GOSPEL CANTICLE'), b('antiphon', 'Save us, O Lord', G), b('psalm', 'Now, Lord'),
    b('heading', 'INTERCESSIONS'), b('text', 'Let us pray'), b('heading', 'OUR FATHER'), b('antiphon', 'Our Father', G),
    b('heading', 'DISMISSAL'), b('text', 'The Lord be with you.'),
  ];
  const named = nameElements(office);
  assert.deepEqual(named.filter(x => x.type !== 'heading').map(x => x.type), [
    'versicle', 'antiphon', 'psalm-title', 'first-verse', 'psalm', 'antiphon', 'rubric', 'reading', 'responsory', 'antiphon', 'psalm',
    'intercessions', 'prayer', 'versicle',
  ]);
  assert.deepEqual(nameSource(named), named);
  for (const block of named) assert.ok(BLOCK_LABELS[block.type]);
});

test('a kind chosen by hand stands', () => {
  const office = [b('heading', 'READING'), b('reading', 'Brethren'), b('text', 'A note')];
  assert.equal(nameElements(office)[2].type, 'text');
});
