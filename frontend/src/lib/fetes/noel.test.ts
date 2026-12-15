import { test } from 'node:test';
import assert from 'node:assert/strict';
import { garlandBulbs, garlandPath, isFestiveSeason } from './noel.js';

// Dakar vit à l'heure UTC toute l'année : les dates sont données en UTC.
const at = (iso: string) => new Date(`${iso}Z`);

test('période des fêtes : du 1er décembre au 6 janvier inclus', () => {
  assert.equal(isFestiveSeason(at('2026-12-01T00:00:00')), true);
  assert.equal(isFestiveSeason(at('2026-12-15T12:00:00')), true);
  assert.equal(isFestiveSeason(at('2026-12-31T23:59:59')), true);
  assert.equal(isFestiveSeason(at('2027-01-06T23:59:59')), true);
});

test('hors période', () => {
  assert.equal(isFestiveSeason(at('2026-11-30T23:59:59')), false);
  assert.equal(isFestiveSeason(at('2027-01-07T00:00:00')), false);
  assert.equal(isFestiveSeason(at('2026-07-14T10:00:00')), false);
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
