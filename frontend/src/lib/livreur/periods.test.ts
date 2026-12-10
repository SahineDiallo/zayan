import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodLabel, periodRange, proposedPay } from './periods.js';

const today = new Date(2026, 11, 10);

test('les périodes se calculent en dates locales, bornes comprises', () => {
  assert.deepEqual(periodRange('today', today), { start: '2026-12-10', end: '2026-12-10' });
  assert.deepEqual(periodRange('week', today), { start: '2026-12-04', end: '2026-12-10' });
  assert.deepEqual(periodRange('month', today), { start: '2026-12-01', end: '2026-12-10' });
});

test('une semaine peut commencer le mois précédent', () => {
  assert.deepEqual(periodRange('week', new Date(2026, 11, 3)), { start: '2026-11-27', end: '2026-12-03' });
});

test('la période s’affiche en français', () => {
  assert.equal(periodLabel('2026-12-01', '2026-12-10'), 'du 01/12/2026 au 10/12/2026');
  assert.equal(periodLabel('2026-12-10', '2026-12-10'), 'le 10/12/2026');
});

test('le montant proposé suit les jours corrigés et ne descend pas sous zéro', () => {
  assert.equal(proposedPay({ mode: 'DAILY', rate: 3000, days: 4, due: 6000, paid: 2000 }), 10000);
  assert.equal(proposedPay({ mode: 'PER_DELIVERY', rate: 500, days: 9, due: 1500, paid: 500 }), 1000);
  assert.equal(proposedPay({ mode: 'MONTHLY', rate: 50000, days: 2, due: 50000, paid: 60000 }), 0);
});
