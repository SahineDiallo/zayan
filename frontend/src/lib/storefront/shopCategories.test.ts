import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryPath, findCategory, menuFamilies, shopSearchPath, type CategoryNode } from './shopCategories.js';

const node = (name: string, slug: string, product_count: number, children: CategoryNode[] = []): CategoryNode => ({
  name,
  slug,
  product_count,
  children,
});

// Arbre tel que le renvoie /api/vendors/<slug>/categories-tree/ : les
// produits sont comptés sur la catégorie où ils sont rangés, pas sur ses parents.
const TREE: CategoryNode[] = [
  node('Bijoux et accessoires', 'bijoux-et-accessoires', 0, [
    node('Colliers', 'colliers', 3),
    node('Sacs à main', 'sacs-a-main', 2),
  ]),
  node('Parfums & Fragrances', 'parfums-fragrances', 1, [
    node('Parfums Femme', 'parfums-femme', 4),
    node('Coffrets parfum', 'coffrets-parfum', 0),
  ]),
  node('Cheveux', 'cheveux', 0, [node('Shampoings', 'shampoings', 0)]),
];

test('le menu garde les familles qui ont des produits, avec leur total', () => {
  const families = menuFamilies(TREE);
  assert.deepEqual(
    families.map((f) => [f.name, f.count]),
    [
      ['Bijoux et accessoires', 5],
      ['Parfums & Fragrances', 5],
    ],
  );
});

test('une famille ne montre que ses sous-catégories qui ont des produits', () => {
  const parfums = menuFamilies(TREE)[1];
  assert.deepEqual(parfums.children, [{ name: 'Parfums Femme', slug: 'parfums-femme', count: 4 }]);
});

test('aucun produit : aucune famille', () => {
  assert.deepEqual(menuFamilies([]), []);
  assert.deepEqual(menuFamilies([node('Cheveux', 'cheveux', 0)]), []);
});

test("l'adresse d'une catégorie est /categorie/<slug>", () => {
  assert.equal(categoryPath('sacs-a-main'), '/categorie/sacs-a-main');
  assert.equal(categoryPath('a b'), '/categorie/a%20b');
});

test("l'adresse évite /categories/, que nginx envoie à Django sur tous les domaines", () => {
  // https://zayden.zayan-sn.com/categories/x répondait « Bad Request (400) » de Django.
  assert.ok(!categoryPath('huiles-capillaires').startsWith('/categories/'));
});

test('une famille est retrouvée sans parent, avec ses sous-catégories', () => {
  const found = findCategory(TREE, 'bijoux-et-accessoires');
  assert.ok(found);
  assert.equal(found.category.name, 'Bijoux et accessoires');
  assert.equal(found.category.count, 5);
  assert.deepEqual(found.parent, null);
  assert.deepEqual(
    found.category.children.map((c) => c.slug),
    ['colliers', 'sacs-a-main'],
  );
});

test('une sous-catégorie est retrouvée avec sa famille pour le fil d’Ariane', () => {
  const found = findCategory(TREE, 'colliers');
  assert.ok(found);
  assert.equal(found.category.count, 3);
  assert.deepEqual(found.parent, { name: 'Bijoux et accessoires', slug: 'bijoux-et-accessoires' });
});

test('une catégorie sans produit ou inconnue de la boutique est introuvable', () => {
  assert.equal(findCategory(TREE, 'coffrets-parfum'), null);
  assert.equal(findCategory(TREE, 'cheveux'), null);
  assert.equal(findCategory(TREE, 'robes'), null);
});

test('la recherche du menu mène au catalogue, avec le texte tapé', () => {
  assert.equal(shopSearchPath('  huile de ricin '), '/boutique?q=huile%20de%20ricin');
  assert.equal(shopSearchPath('savon & karité'), '/boutique?q=savon%20%26%20karit%C3%A9');
});

test('sans texte, la recherche ouvre le catalogue avec son champ de recherche actif', () => {
  assert.equal(shopSearchPath('   '), '/boutique?recherche=1');
});
