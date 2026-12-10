import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canFinish, driverGroup, nextDriverStep, whatsappLink } from './driverSpace.js';

test('les livraisons se rangent dans les trois groupes', () => {
  assert.equal(driverGroup('ASSIGNED'), 'a_recuperer');
  assert.equal(driverGroup('PREPARING'), 'a_recuperer');
  assert.equal(driverGroup('OUT_FOR_DELIVERY'), 'en_route');
  assert.equal(driverGroup('FAILED'), 'en_route');
  assert.equal(driverGroup('DELIVERED'), 'terminees');
});

test('un seul bouton pour avancer, rien une fois livrée', () => {
  assert.equal(nextDriverStep('ASSIGNED')?.status, 'PICKED_UP');
  assert.equal(nextDriverStep('PICKED_UP')?.status, 'OUT_FOR_DELIVERY');
  assert.equal(nextDriverStep('FAILED')?.status, 'OUT_FOR_DELIVERY');
  assert.equal(nextDriverStep('OUT_FOR_DELIVERY'), null);
  assert.equal(nextDriverStep('DELIVERED'), null);
});

test('Livrée et Échec suivent les transitions du serveur', () => {
  assert.deepEqual(canFinish('OUT_FOR_DELIVERY'), { delivered: true, failed: true });
  assert.deepEqual(canFinish('FAILED'), { delivered: true, failed: false });
  assert.deepEqual(canFinish('PICKED_UP'), { delivered: false, failed: false });
});

test('lien WhatsApp avec indicatif du Sénégal', () => {
  assert.equal(whatsappLink('77 123 45 67'), 'https://wa.me/221771234567');
  assert.equal(whatsappLink('+221771234567'), 'https://wa.me/221771234567');
});
