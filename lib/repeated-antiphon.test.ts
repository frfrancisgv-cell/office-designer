import assert from 'node:assert/strict';
import test from 'node:test';
import { withRepeat } from './repeated-antiphon';
import type { Block } from './types';

const office = (score?: string): Block[] => [
  { id: 'a', type: 'antiphon', content: 'Ant. 1. Come, Lord.', gabcScore: score },
  { id: 'p', type: 'psalm', content: 'A psalm.' },
  { id: 'b', type: 'antiphon', content: 'Ant. Come, Lord.', gabcScore: score, repeatText: 'Veni.' },
  { id: 'c', type: 'antiphon', content: 'Ant. 2. Another.', gabcScore: score },
];
const scores = (blocks: Block[]) => blocks.map(block => block.gabcScore);

test('an antiphon given other chant has it after its psalm too', () => {
  assert.deepEqual(scores(withRepeat(office(), 'a', { gabcScore: 'X(g)' })), ['X(g)', undefined, 'X(g)', undefined]);
  const changed = withRepeat(office('Y(g)'), 'a', { gabcScore: 'X(g)' });
  assert.deepEqual(scores(changed), ['X(g)', undefined, 'X(g)', 'Y(g)']);
  assert.equal(changed[2].repeatText, undefined);
  assert.equal(withRepeat(office('Y(g)'), 'a', { gabcScore: 'Y(h)' })[2].repeatText, 'Veni.');
});

test('the repeat can be changed alone, and then stays as it is', () => {
  const alone = withRepeat(office('Y(g)'), 'b', { gabcScore: 'Z(g)' });
  assert.deepEqual(scores(alone), ['Y(g)', undefined, 'Z(g)', 'Y(g)']);
  assert.deepEqual(scores(withRepeat(alone, 'a', { gabcScore: 'X(g)' })), ['X(g)', undefined, 'Z(g)', 'Y(g)']);
});
