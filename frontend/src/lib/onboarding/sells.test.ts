// Tests du thème conseillé, du texte d'accueil et de l'adresse calculée, lancés par Node seul :
//   cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommendTheme, sellsText, slugFromName } from './sells.js';

test('le thème qui recueille le plus de réponses est conseillé', () => {
  assert.equal(recommendTheme(['parfums', 'bijoux', 'soins']), 'SALOUM');
});

test('égalité : Karité, puis Bissap, puis Saloum', () => {
  assert.equal(recommendTheme(['maquillage', 'parfums']), 'BISSAP');
  assert.equal(recommendTheme(['soins', 'mode']), 'KARITE');
});

test('« Autre chose » seul mène à Teranga, aucune réponse à Karité', () => {
  assert.equal(recommendTheme(['autre']), 'TERANGA');
  assert.equal(recommendTheme(['autre', 'soins']), 'KARITE');
  assert.equal(recommendTheme([]), 'KARITE');
});

test('texte d’accueil : mêmes phrases que le serveur (storefront/document.py)', () => {
  assert.equal(sellsText(['parfums', 'soins', 'bijoux']), 'Soins, parfums et bijoux, à commander en ligne.');
  assert.equal(sellsText(['mode']), 'Mode, à commander en ligne.');
  assert.equal(sellsText(['epicerie']), 'Épicerie bio, à commander en ligne.');
  assert.equal(sellsText(['autre']), 'Découvrez notre sélection, à commander en ligne.');
  assert.equal(sellsText(['cheveux', 'cheveux', 'naturel']), 'Produits capillaires et produits naturels, à commander en ligne.');
});

test('adresse : mêmes résultats que subdomain_slug_base (vendors/subdomains.py)', () => {
  const cases: Record<string, string> = {
    'Awa Beauté': 'awa-beaute',
    "L'Atelier__Glow": 'latelier-glow',
    '!!!': 'ma-boutique',
    app: 'boutique-app',
    'Ñandú & Co': 'nandu-co',
    '  Glow--Co  ': 'glow-co',
    'xn--abc': 'xn-abc',
    'Café_Noir 2': 'cafe-noir-2',
    ['a'.repeat(60)]: 'a'.repeat(50),
  };
  for (const [name, slug] of Object.entries(cases)) assert.equal(slugFromName(name), slug, name);
});
