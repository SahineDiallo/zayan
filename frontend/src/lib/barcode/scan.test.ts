import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChecksumException, FormatException, NotFoundException } from '@zxing/library';
import { isStillSearching, normalizeBarcode, scanCharFromKey } from './scan.js';

const key = (k: string, code: string, extra: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) =>
  ({ key: k, code, ctrlKey: false, metaKey: false, altKey: false, ...extra });

test('douchette sur clavier AZERTY : la rangée des chiffres donne des chiffres', () => {
  // Une douchette réglée en QWERTY (réglage d’usine) envoie la touche « 1 » ;
  // un ordinateur en AZERTY la lit « & ». La position de la touche reste Digit1.
  assert.equal(scanCharFromKey(key('&', 'Digit1')), '1');
  assert.equal(scanCharFromKey(key('é', 'Digit2')), '2');
  assert.equal(scanCharFromKey(key('à', 'Digit0')), '0');
  // Douchette réglée en AZERTY : elle envoie Maj + touche, le navigateur lit « 1 ».
  assert.equal(scanCharFromKey(key('1', 'Digit1')), '1');
  assert.equal(scanCharFromKey(key('7', 'Numpad7')), '7');
});

test('les lettres et symboles gardent la touche lue, les raccourcis sont ignorés', () => {
  assert.equal(scanCharFromKey(key('A', 'KeyQ')), 'A');
  assert.equal(scanCharFromKey(key('-', 'Minus')), '-');
  assert.equal(scanCharFromKey(key('Shift', 'ShiftLeft')), null);
  assert.equal(scanCharFromKey(key('Enter', 'Enter')), null);
  assert.equal(scanCharFromKey(key('c', 'KeyC', { ctrlKey: true })), null);
});

test('un code tapé en AZERTY est remis en chiffres', () => {
  assert.equal(normalizeBarcode('-&&&é"\'(-è_çà'), '6111234567890');
  assert.equal(normalizeBarcode('  é&&&é"\'(-è_ç9 '), '2111234567899');
});

test('un vrai code reste intact', () => {
  assert.equal(normalizeBarcode('6111234567890'), '6111234567890');
  assert.equal(normalizeBarcode('AB-1234'), 'AB-1234');
  assert.equal(normalizeBarcode('12-34'), '12-34');
  assert.equal(normalizeBarcode(''), '');
});

test('la caméra continue de chercher après un code mal lu', () => {
  assert.equal(isStillSearching(new NotFoundException()), true);
  assert.equal(isStillSearching(new ChecksumException()), true);
  assert.equal(isStillSearching(new FormatException()), true);
  assert.equal(isStillSearching(new Error('caméra débranchée')), false);
});
