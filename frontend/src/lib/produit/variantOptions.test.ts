import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestedOptions, valueChips } from './variantOptions.js';

const names = (family: string | null) => suggestedOptions(family).map((o) => o.name);

test('chaque famille propose ses propres options', () => {
  assert.deepEqual(names('Parfums & Fragrances'), ['Contenance']);
  assert.deepEqual(names('Mode et vêtements'), ['Taille', 'Couleur', 'Pointure']);
  assert.deepEqual(names('Cheveux'), ['Longueur', 'Couleur', 'Contenance']);
  assert.deepEqual(names('Maquillage'), ['Teinte']);
  assert.deepEqual(names('Épicerie bio et naturelle'), ['Poids', 'Contenance']);
});

test('sans famille connue : les options les plus courantes', () => {
  assert.deepEqual(names(null), ['Contenance', 'Taille', 'Couleur', 'Modèle']);
  assert.deepEqual(names('Famille inconnue'), ['Contenance', 'Taille', 'Couleur', 'Modèle']);
});

test('les contenances d’un parfum sont proposées dans l’ordre croissant', () => {
  assert.deepEqual(suggestedOptions('Parfums & Fragrances')[0].values, ['30 ml', '50 ml', '100 ml']);
});

test('les valeurs suggérées viennent d’abord, reliées à celles qui existent déjà', () => {
  const existing = [{ pkId: 'a', value: 'Rouge' }, { pkId: 'b', value: '50 ML' }];
  assert.deepEqual(valueChips(existing, ['30 ml', '50 ml']), [
    { label: '30 ml', pkId: null },
    { label: '50 ML', pkId: 'b' },
    { label: 'Rouge', pkId: 'a' },
  ]);
});
