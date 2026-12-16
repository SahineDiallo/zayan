import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAYONS, stockState } from './rayons.js';

test('état du stock : même seuil que l’application (moins de 5 = stock bas)', () => {
  assert.equal(stockState(0), 'rupture');
  assert.equal(stockState(1), 'bas');
  assert.equal(stockState(4), 'bas');
  assert.equal(stockState(5), 'ok');
  assert.equal(stockState(40), 'ok');
});

test('chaque rayon montre au moins trois variantes, dont une à surveiller', () => {
  assert.equal(RAYONS.length, 4);
  for (const rayon of RAYONS) {
    assert.ok(rayon.variants.length >= 3, rayon.id);
    assert.ok(rayon.variants.some((v) => stockState(v.stock) !== 'ok'), rayon.id);
    assert.ok(rayon.variants.every((v) => v.price > 0 && Number.isInteger(v.stock)), rayon.id);
    assert.equal(rayon.points.length, 3, rayon.id);
  }
  assert.equal(new Set(RAYONS.map((r) => r.id)).size, RAYONS.length);
});
