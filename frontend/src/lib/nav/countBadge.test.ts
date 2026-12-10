import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countBadge } from './countBadge.js';

test('rien à zéro ou sans nombre, « 99+ » au-delà de 99', () => {
  assert.equal(countBadge(undefined), null);
  assert.equal(countBadge(0), null);
  assert.equal(countBadge(7), '7');
  assert.equal(countBadge(99), '99');
  assert.equal(countBadge(140), '99+');
});
