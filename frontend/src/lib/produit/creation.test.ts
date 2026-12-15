import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  firstInvalidField,
  isDescriptionEmpty,
  moveItem,
  productChecklist,
  serverFieldErrors,
  validateNewProduct,
} from './creation.js';

const OK = { name: 'Savon au karité', price: '2500', stock: '12', hasCategory: true };

test('un formulaire complet ne renvoie aucune erreur', () => {
  assert.deepEqual(validateNewProduct(OK), {});
});

test('nom, prix, stock et catégorie manquants ou faux', () => {
  const errors = validateNewProduct({ name: '  ', price: '0', stock: '-1', hasCategory: false });
  assert.deepEqual(Object.keys(errors).sort(), ['category', 'name', 'price', 'stock']);
  assert.match(errors.price!, /supérieur à 0/);
});

test('prix vide ou non numérique refusé, stock vide accepté comme 0', () => {
  assert.ok(validateNewProduct({ ...OK, price: '' }).price);
  assert.ok(validateNewProduct({ ...OK, price: 'abc' }).price);
  assert.equal(validateNewProduct({ ...OK, stock: '' }).stock, undefined);
  assert.ok(validateNewProduct({ ...OK, stock: '2.5' }).stock);
});

test('premier champ en erreur dans l’ordre de la page', () => {
  assert.equal(firstInvalidField({ category: 'x', price: 'y' }), 'price');
  assert.equal(firstInvalidField({ barcode: 'x', name: 'y' }), 'name');
  assert.equal(firstInvalidField({}), null);
});

test('erreurs du serveur rangées sous le bon champ', () => {
  const body = {
    name: ['Ce champ est obligatoire.'],
    category_pkId: ['Category not found.'],
    default_variant: { price: ['Le prix doit être supérieur à 0.'], barcode: ['Ce code-barres est déjà utilisé par un autre produit.'] },
    detail: 'autre',
  };
  const { fields, rest } = serverFieldErrors(body);
  assert.equal(fields.name, 'Ce champ est obligatoire.');
  assert.equal(fields.category, 'Category not found.');
  assert.equal(fields.price, 'Le prix doit être supérieur à 0.');
  assert.equal(fields.barcode, 'Ce code-barres est déjà utilisé par un autre produit.');
  assert.equal(rest, 'autre');
});

test('réponse du serveur sans champ connu', () => {
  assert.deepEqual(serverFieldErrors('Erreur'), { fields: {}, rest: null });
  assert.deepEqual(serverFieldErrors({ non_field_errors: ['Limite atteinte'] }), { fields: {}, rest: 'Limite atteinte' });
});

test('description vide même avec des balises', () => {
  assert.equal(isDescriptionEmpty(''), true);
  assert.equal(isDescriptionEmpty('<p></p>'), true);
  assert.equal(isDescriptionEmpty('<p> &nbsp; </p>'), true);
  assert.equal(isDescriptionEmpty('<p>Doux</p>'), false);
});

test('liste « À compléter »', () => {
  const missing = productChecklist({ images: [], description: '<p></p>', category: null });
  assert.deepEqual(missing.map((i) => i.key), ['photos', 'description', 'category']);
  assert.deepEqual(productChecklist({ images: [{}], description: '<p>Doux</p>', category: {} }), []);
});

test('déplacer une photo', () => {
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(moveItem(['a', 'b'], 0, 5), ['a', 'b']);
});
