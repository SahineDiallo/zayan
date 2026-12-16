import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMarketplaceOnlyPage } from './visibility.js';

test('les pages qui montrent les produits de toutes les boutiques sont propres à la marketplace', () => {
  for (const path of ['/', '/boutique', '/boutique/', '/boutiques', '/meilleures-ventes', '/gammes', '/gammes/soins-eclat']) {
    assert.equal(isMarketplaceOnlyPage(path), true, path);
  }
});

test('le site d’une boutique, le panier, la commande et les pages d’information restent servis', () => {
  for (const path of [
    '/boutiques/awa', '/boutiques/awa/contact', '/panier', '/commander', '/commande/abc',
    '/compte', '/connexion', '/contact', '/mentions-legales', '/presentation', '/fonctionnalites/caisse',
    '/boutiquex', '/gammesx',
  ]) {
    assert.equal(isMarketplaceOnlyPage(path), false, path);
  }
});

test('une fiche produit n’est pas traitée ici : sa page renvoie vers le site de la boutique', () => {
  assert.equal(isMarketplaceOnlyPage('/produits/huile-de-ricin'), false);
});
