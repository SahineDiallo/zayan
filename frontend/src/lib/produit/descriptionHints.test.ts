import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descriptionHint } from './descriptionHints.js';

test('un vêtement propose matière, coupe et tailles', () => {
  const hint = descriptionHint('Robes');
  assert.match(hint.details, /matière, coupe, tailles disponibles, entretien/);
  assert.match(hint.example, /robe en wax/);
});

test('un bijou ou un accessoire propose matière, finition et dimensions', () => {
  for (const name of ['Boucles d’oreilles', 'Montres homme', 'Sacs à main', 'Foulards et voiles']) {
    assert.match(descriptionHint(name).details, /matière, finition, dimensions/, name);
  }
});

test('les tenues africaines ont le conseil de la mode', () => {
  for (const name of ['Tenues africaines', 'Costumes africains', 'Tailles basses', 'Ndokettes', 'Babouches']) {
    assert.match(descriptionHint(name).details, /matière, coupe, tailles disponibles/, name);
  }
});

test('la famille elle-même donne le même conseil que ses catégories', () => {
  assert.deepEqual(descriptionHint('Mode et vêtements'), descriptionHint('Tissus wax'));
  assert.deepEqual(descriptionHint('Bijoux et accessoires'), descriptionHint('Colliers'));
});

test('la beauté, une catégorie inconnue ou absente gardent le conseil de départ', () => {
  const beauty = descriptionHint('Crèmes hydratantes');
  assert.match(beauty.details, /texture, usage, public, parfum/);
  assert.match(beauty.example, /karité/);
  assert.deepEqual(descriptionHint('Catégorie ajoutée plus tard'), beauty);
  assert.deepEqual(descriptionHint(undefined), beauty);
});

test('l’épicerie propose origine, poids et conservation', () => {
  for (const name of ['Épicerie bio et naturelle', 'Miels', 'Superaliments']) {
    assert.match(descriptionHint(name).details, /origine/, name);
  }
});
