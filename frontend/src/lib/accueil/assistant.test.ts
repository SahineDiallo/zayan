import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSISTANT_SCENARIOS } from './assistant.js';

test('chaque scénario commence par le commerçant et finit par l’assistant', () => {
  assert.ok(ASSISTANT_SCENARIOS.length >= 4);
  for (const scenario of ASSISTANT_SCENARIOS) {
    assert.equal(scenario.messages[0].from, 'merchant', scenario.id);
    assert.equal(scenario.messages[scenario.messages.length - 1].from, 'assistant', scenario.id);
  }
});

test('rien n’est enregistré sans un « oui » du commerçant', () => {
  for (const scenario of ASSISTANT_SCENARIOS) {
    scenario.messages.forEach((message, i) => {
      if (message.from !== 'assistant' || !message.done) return;
      const previous = scenario.messages[i - 1];
      const question = scenario.messages[i - 2];
      assert.equal(previous?.text, 'oui', scenario.id);
      assert.match(question?.text ?? '', /oui ou non/, scenario.id);
    });
  }
});

test('identifiants uniques', () => {
  const ids = ASSISTANT_SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});
