// Tests des destinations de liens du document, lancés par Node seul :
//   cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkTarget } from './links.js';

test('une catégorie ouvre sa propre page /categories/<slug>', () => {
  assert.deepEqual(linkTarget({ kind: 'category', value: 'x', slug: 'soins visage' }), {
    scope: 'shop',
    path: '/categories/soins%20visage',
  });
});

test('une gamme reste sur la marketplace', () => {
  assert.deepEqual(linkTarget({ kind: 'gamme', value: 'x', slug: 'coffret' }), { scope: 'site', path: '/gammes/coffret' });
});

test('une cible supprimée ne donne aucun lien', () => {
  assert.equal(linkTarget({ kind: 'product', value: 'x' }), null);
});
