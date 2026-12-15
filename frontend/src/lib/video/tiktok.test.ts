import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reorderPatches, tiktokAccount, tiktokVideoId } from './tiktok.js';

const FULL = 'https://www.tiktok.com/@ma.boutique/video/7679949868126735623';

test('numéro et compte de la vidéo', () => {
  assert.equal(tiktokVideoId(FULL), '7679949868126735623');
  assert.equal(tiktokVideoId(`${FULL}?_r=1`), '7679949868126735623');
  assert.equal(tiktokVideoId('https://vt.tiktok.com/ZSGrQLokg/'), undefined);
  assert.equal(tiktokAccount(FULL), '@ma.boutique');
  assert.equal(tiktokAccount('https://vt.tiktok.com/ZSGrQLokg/'), undefined);
});

test('déplacer une vidéo renumérote les positions, même en doublon', () => {
  const videos = [
    { pkId: 'a', position: 2 },
    { pkId: 'b', position: 2 },
    { pkId: 'c', position: 5 },
  ];
  // b monte en tête : ordre b, a, c -> positions 0, 1, 2
  assert.deepEqual(reorderPatches(videos, 1, -1), [
    { pkId: 'b', position: 0 },
    { pkId: 'a', position: 1 },
    { pkId: 'c', position: 2 },
  ]);
  assert.deepEqual(reorderPatches(videos, 0, -1), []);
  assert.deepEqual(reorderPatches(videos, 2, 1), []);
});

test('seules les positions qui changent sont envoyées', () => {
  const videos = [
    { pkId: 'a', position: 0 },
    { pkId: 'b', position: 1 },
    { pkId: 'c', position: 2 },
  ];
  assert.deepEqual(reorderPatches(videos, 1, 1), [
    { pkId: 'c', position: 1 },
    { pkId: 'b', position: 2 },
  ]);
});
