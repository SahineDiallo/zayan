// Données structurées de l'accueil pour les moteurs de recherche (schema.org).
// Module pur, testé par node:test.

/** FAQ au format FAQPage ; « < » échappé : un texte ne peut pas fermer la balise <script>. */
export function faqJsonLd(items: { q: string; a: string }[]): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
