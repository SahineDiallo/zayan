import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faqJsonLd } from './seo.js';

test('FAQ structurée : une question et sa réponse par entrée', () => {
  const data = JSON.parse(faqJsonLd([{ q: 'Combien ?', a: 'Rien.' }]));
  assert.equal(data['@type'], 'FAQPage');
  assert.deepEqual(data.mainEntity[0], { '@type': 'Question', name: 'Combien ?', acceptedAnswer: { '@type': 'Answer', text: 'Rien.' } });
});

test('un texte ne peut pas fermer la balise script', () => {
  const json = faqJsonLd([{ q: '</script><b>', a: 'x' }]);
  assert.ok(!json.includes('<'));
  assert.equal(JSON.parse(json).mainEntity[0].name, '</script><b>');
});
