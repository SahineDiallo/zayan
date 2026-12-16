import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryTrail,
  searchCategories,
  usedCategories,
  visibleFamilies,
  type PickerCategory,
} from './categoryPicker.js';

const cat = (pkId: string, name: string, children: PickerCategory[] = []): PickerCategory => ({ pkId, name, children });

const TREE: PickerCategory[] = [
  cat('b', 'Bijoux et accessoires', [cat('b1', 'Colliers'), cat('b2', 'Boucles d’oreilles'), cat('b3', 'Sacs à main')]),
  cat('m', 'Mode et vêtements', [cat('m1', 'Robes'), cat('m2', 'Chemises')]),
  cat('t', 'Tenues africaines', [cat('t1', 'Costumes africains'), cat('t2', 'Robes africaines')]),
  cat('p', 'Parfums & Fragrances', [cat('p1', 'Parfums Femme')]),
  cat('x', 'Divers'),
];

test('sans famille choisie, toutes les familles sont proposées', () => {
  assert.deepEqual(visibleFamilies(TREE, [], false).map((f) => f.pkId), ['b', 'm', 't', 'p', 'x']);
});

test('les familles choisies par la boutique, dans l’ordre de l’arbre', () => {
  assert.deepEqual(visibleFamilies(TREE, ['t', 'b'], false).map((f) => f.pkId), ['b', 't']);
});

test('« voir toutes les catégories » ignore le choix', () => {
  assert.deepEqual(visibleFamilies(TREE, ['t'], true).length, 5);
});

test('des familles choisies qui n’existent plus : toutes sont proposées', () => {
  assert.deepEqual(visibleFamilies(TREE, ['disparue'], false).length, 5);
});

test('la recherche ignore accents, majuscules et apostrophes', () => {
  assert.deepEqual(
    searchCategories(TREE, 'COLL').map((r) => [r.category.name, r.family?.name]),
    [['Colliers', 'Bijoux et accessoires']],
  );
  assert.deepEqual(searchCategories(TREE, "boucles d'o").map((r) => r.category.pkId), ['b2']);
  assert.deepEqual(searchCategories(TREE, 'vetements').map((r) => r.category.pkId), []);
});

test('les noms qui commencent par la recherche passent en premier', () => {
  assert.deepEqual(
    searchCategories(TREE, 'robe').map((r) => r.category.name),
    ['Robes', 'Robes africaines'],
  );
  assert.deepEqual(searchCategories(TREE, 'africain').map((r) => r.category.name), ['Costumes africains', 'Robes africaines']);
});

test('une famille sans sous-catégorie se trouve aussi ; recherche vide : rien', () => {
  assert.deepEqual(searchCategories(TREE, 'divers').map((r) => [r.category.pkId, r.family]), [['x', null]]);
  assert.deepEqual(searchCategories(TREE, '  '), []);
});

test('le chemin affiché dans le champ', () => {
  assert.equal(categoryTrail(TREE, 'b1'), 'Bijoux et accessoires › Colliers');
  assert.equal(categoryTrail(TREE, 'x'), 'Divers');
  assert.equal(categoryTrail(TREE, 'inconnue'), null);
});

test('les catégories déjà utilisées, les plus remplies d’abord, 6 au plus', () => {
  const vendorTree = [
    { pkId: 'b', name: 'Bijoux et accessoires', product_count: 0, children: [
      { pkId: 'b1', name: 'Colliers', product_count: 2, children: [] },
      { pkId: 'b3', name: 'Sacs à main', product_count: 5, children: [] },
      { pkId: 'b2', name: 'Boucles d’oreilles', product_count: 0, children: [] },
    ] },
    { pkId: 'x', name: 'Divers', product_count: 1, children: [] },
  ];
  assert.deepEqual(usedCategories(vendorTree).map((c) => c.name), ['Sacs à main', 'Colliers', 'Divers']);
  const many = Array.from({ length: 9 }, (_, i) => ({ pkId: `c${i}`, name: `C${i}`, product_count: 1, children: [] }));
  assert.equal(usedCategories(many).length, 6);
});
