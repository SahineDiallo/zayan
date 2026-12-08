// Tests du service worker de l'espace (public/sw.js), lancés par Node seul : cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

type Window = { url: string };
const context: Record<string, unknown> = { self: { addEventListener() {}, registration: { scope: '' } }, URL };
vm.runInNewContext(readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8'), context);
const pick = context.fenetrePourNotification as (fenetres: Window[], url: string, portee: string) => Window | null;

const SCOPE = 'http://zayan.localhost:3000/vendeur';
const market = { url: 'http://zayan.localhost:3000/produits/savon' };
const orders = { url: 'http://zayan.localhost:3000/vendeur/commandes' };
const cash = { url: 'http://zayan.localhost:3000/vendeur/caisse' };

test('clic sur une notification : une fenêtre de l’espace, jamais une page de la marketplace du même domaine', () => {
  assert.equal(pick([market, cash], `${SCOPE}/commandes`, SCOPE), cash);
});

test('clic : la fenêtre déjà sur la bonne page d’abord', () => {
  assert.equal(pick([cash, orders], `${SCOPE}/commandes`, SCOPE), orders);
});

test('clic sans fenêtre de l’espace : aucune (une nouvelle s’ouvrira)', () => {
  assert.equal(pick([market], `${SCOPE}/commandes`, SCOPE), null);
});
