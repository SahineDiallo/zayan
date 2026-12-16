import { test } from 'node:test';
import assert from 'node:assert/strict';
import { festiveMoment, garlandBulbs, garlandPath, sparkles } from './noel.js';

// Dakar vit à l'heure UTC toute l'année : les dates sont données en UTC.
const at = (iso: string) => new Date(`${iso}Z`);

test('période des fêtes : du 1er décembre au 6 janvier inclus', () => {
  assert.equal(festiveMoment(at('2026-12-01T00:00:00')) !== null, true);
  assert.equal(festiveMoment(at('2026-12-15T12:00:00')) !== null, true);
  assert.equal(festiveMoment(at('2026-12-31T23:59:59')) !== null, true);
  assert.equal(festiveMoment(at('2027-01-06T23:59:59')) !== null, true);
});

test('hors période', () => {
  assert.equal(festiveMoment(at('2026-11-30T23:59:59')) !== null, false);
  assert.equal(festiveMoment(at('2027-01-07T00:00:00')) !== null, false);
  assert.equal(festiveMoment(at('2026-07-14T10:00:00')) !== null, false);
});

test('ampoules de la guirlande : réparties sur chaque feston, au creux au milieu', () => {
  const bulbs = garlandBulbs({ swags: 4, perSwag: 3, depth: 10 });
  assert.equal(bulbs.length, 12);
  assert.deepEqual(bulbs[1], { x: 12.5, y: 10 });
  assert.deepEqual(bulbs[0], { x: 6.25, y: 7.5 });
  assert.ok(bulbs.every((b, i) => i === 0 || b.x > bulbs[i - 1].x));
  assert.ok(bulbs.every((b) => b.y > 0 && b.y <= 10));
});

test('fil de la guirlande : un arc par feston, accroché en haut', () => {
  assert.equal(garlandPath({ swags: 2, depth: 10 }), 'M0 0 Q25 20 50 0 Q75 20 100 0');
});

test('Noël du 1er au 25 décembre, puis le nouvel an jusqu’au 6 janvier', () => {
  assert.deepEqual(festiveMoment(at('2026-12-01T00:00:00')), { phase: 'noel', year: 2027 });
  assert.deepEqual(festiveMoment(at('2026-12-25T23:59:59')), { phase: 'noel', year: 2027 });
  assert.deepEqual(festiveMoment(at('2026-12-26T00:00:00')), { phase: 'nouvel-an', year: 2027 });
  assert.deepEqual(festiveMoment(at('2027-01-01T00:00:00')), { phase: 'nouvel-an', year: 2027 });
  assert.deepEqual(festiveMoment(at('2027-01-06T23:59:59')), { phase: 'nouvel-an', year: 2027 });
});

test('pas de fête hors période', () => {
  assert.equal(festiveMoment(at('2026-11-30T23:59:59')), null);
  assert.equal(festiveMoment(at('2027-01-07T00:00:00')), null);
});

test('paillettes : toujours les mêmes, réparties sur toute la largeur', () => {
  const first = sparkles(16);
  assert.deepEqual(sparkles(16), first);
  assert.equal(first.length, 16);
  for (const s of first) {
    assert.ok(s.left >= 0 && s.left <= 100);
    assert.ok(s.top >= 0 && s.top <= 100);
    assert.ok(s.size >= 5 && s.size <= 13);
    assert.ok(s.duration >= 10 && s.duration <= 18);
    assert.ok(s.delay <= 0);
  }
  assert.ok(first.some((s) => s.left < 25) && first.some((s) => s.left > 75));
});
