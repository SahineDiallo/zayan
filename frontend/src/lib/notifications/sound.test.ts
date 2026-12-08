// Tests du carillon de la cloche, lancés par Node seul : cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chimeOn, nextChime, type ChimeAudio } from './sound.js';

/** Moteur audio factice : compte les notes jouées. */
function fakeAudio(state: AudioContextState, resume: () => Promise<void>) {
  const audio = {
    state,
    currentTime: 0,
    destination: {} as AudioDestinationNode,
    played: 0,
    resume,
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }),
    createOscillator: () => ({
      type: 'sine',
      frequency: { value: 0 },
      connect: (n: { connect?: unknown }) => n,
      start: () => { audio.played += 1; },
      stop() {},
    }),
  };
  return audio;
}

test('moteur actif : deux notes tout de suite', async () => {
  const audio = fakeAudio('running', async () => {});
  assert.equal(await chimeOn(audio as unknown as ChimeAudio), true);
  assert.equal(audio.played, 2);
});

test('moteur suspendu qui repart aussitôt : le carillon sonne', async () => {
  const audio = fakeAudio('suspended', async () => {});
  assert.equal(await chimeOn(audio as unknown as ChimeAudio, () => 0), true);
  assert.equal(audio.played, 2);
});

test('moteur suspendu qui ne repart qu’au geste suivant : rien, pas de carillon en retard', async () => {
  const times = [0, 60_000];
  const audio = fakeAudio('suspended', async () => {});
  assert.equal(await chimeOn(audio as unknown as ChimeAudio, () => times.shift() ?? 60_000), false);
  assert.equal(audio.played, 0);
});

test('reprise refusée : ni carillon ni erreur', async () => {
  const audio = fakeAudio('suspended', () => Promise.reject(new Error('bloqué')));
  assert.equal(await chimeOn(audio as unknown as ChimeAudio, () => 0), false);
  assert.equal(audio.played, 0);
});

test('nouvelle notification dans la même boutique : carillon', () => {
  const first = nextChime(null, 'boutique-a', 2);
  assert.equal(first.ring, false);
  assert.deepEqual(nextChime(first.state, 'boutique-a', 3).ring, true);
  assert.deepEqual(nextChime(first.state, 'boutique-a', 2).ring, false);
  assert.deepEqual(nextChime(first.state, 'boutique-a', 0).ring, false);
});

test('changement de boutique : jamais de carillon, le compte repart de la nouvelle', () => {
  const a = nextChime(null, 'boutique-a', 1);
  const b = nextChime(a.state, 'boutique-b', 5);
  assert.equal(b.ring, false);
  assert.deepEqual(b.state, { vendor: 'boutique-b', unread: 5 });
  assert.equal(nextChime(b.state, 'boutique-b', 6).ring, true);
});
