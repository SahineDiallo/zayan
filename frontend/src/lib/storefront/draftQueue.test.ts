// Tests de la file d'enregistrement du brouillon, lancés par Node seul :
//   cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DraftQueue } from './draftQueue.js';

type Saved = { version: number };

function queueWith(save: (document: string, version: number) => Promise<Saved>, conflictOn?: string) {
  return new DraftQueue<string, Saved>({
    save,
    saved: () => {},
    failed: (error) => error instanceof Error && error.message === conflictOn,
  });
}

test("un enregistrement refusé juste avant de publier empêche la publication", async () => {
  const queue = queueWith(async () => {
    throw new Error('400 invalid_document');
  });
  queue.push('témoignage sans citation');
  assert.equal(await queue.settle(), false);
});

test('un enregistrement réussi après un refus permet de nouveau de publier', async () => {
  let calls = 0;
  const queue = queueWith(async (_document, version) => {
    calls += 1;
    if (calls === 1) throw new Error('400 invalid_document');
    return { version: version + 1 };
  });
  queue.push('témoignage sans citation');
  await queue.settle();
  queue.push('témoignage complété');
  assert.equal(await queue.settle(), true);
});

test('chaque envoi reprend la version renvoyée par le précédent', async () => {
  const versions: number[] = [];
  const queue = queueWith(async (_document, version) => {
    versions.push(version);
    return { version: version + 1 };
  });
  queue.loaded(4);
  queue.push('a');
  const first = queue.flush();
  queue.push('b');
  await first;
  assert.equal(await queue.settle(), true);
  assert.deepEqual(versions, [4, 5]);
});

test('un conflit arrête la file et interdit la publication', async () => {
  const queue = queueWith(async () => {
    throw new Error('409');
  }, '409');
  queue.push('a');
  assert.equal(await queue.settle(), false);
  queue.push('b');
  await queue.flush();
  assert.equal(queue.conflict, true);
});
