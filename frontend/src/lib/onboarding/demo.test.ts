// Tests du lien de la démo et de la lecture des réponses transmises, lancés par Node seul :
//   cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoQuery, parseSeed } from './demo.js';

test('démo intacte : aucun paramètre', () => {
  assert.equal(demoQuery({ name: '', sells: [], theme: 'KARITE' }), '');
  assert.equal(demoQuery({ name: '   ', sells: [], theme: 'KARITE' }), '');
});

test('le nom est nettoyé', () => {
  assert.equal(demoQuery({ name: '  Atelier   Nafi ', sells: [], theme: 'KARITE' }), '?nom=Atelier+Nafi');
});

test('les offres suivent l’ordre de la liste ; le thème conseillé n’est pas transmis', () => {
  assert.equal(demoQuery({ name: 'Awa', sells: ['parfums', 'soins'], theme: 'KARITE' }), '?nom=Awa&vend=soins%2Cparfums');
});

test('un thème choisi autre que le conseillé est transmis', () => {
  assert.equal(demoQuery({ name: 'Awa', sells: ['soins'], theme: 'SALOUM' }), '?nom=Awa&vend=soins&theme=SALOUM');
  assert.equal(demoQuery({ name: '', sells: [], theme: 'BISSAP' }), '?theme=BISSAP');
});

test('le nom transmis fait au plus 80 caractères', () => {
  const nom = new URLSearchParams(demoQuery({ name: 'É'.repeat(100), sells: [], theme: 'KARITE' })).get('nom');
  assert.equal(nom?.length, 80);
});

test('lecture des trois réponses', () => {
  assert.deepEqual(parseSeed(new URLSearchParams('nom=Atelier+Nafi&vend=soins,parfums&theme=SALOUM')), {
    name: 'Atelier Nafi',
    sells: ['soins', 'parfums'],
    theme: 'SALOUM',
  });
});

test('offres inconnues, doublons et thème inconnu écartés', () => {
  assert.deepEqual(parseSeed(new URLSearchParams('vend=parfums,inconnu,soins,parfums&theme=VIOLET')), { sells: ['soins', 'parfums'] });
});

test('nom trop long coupé, nom vide ignoré, adresse vide', () => {
  assert.equal(parseSeed(new URLSearchParams(`nom=${'a'.repeat(5000)}`)).name?.length, 80);
  assert.deepEqual(parseSeed(new URLSearchParams('nom=%20%20')), {});
  assert.deepEqual(parseSeed(new URLSearchParams('vend=inconnu')), {});
  assert.deepEqual(parseSeed(new URLSearchParams('')), {});
});
