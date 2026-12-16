// Démo de l'assistant WhatsApp sur l'accueil : des conversations d'exemple,
// une par question, fidèles aux outils de catalog/services/assistant.py
// (ventes du jour, stock, commandes à livrer, vente, nouveau produit). Une
// écriture n'est faite qu'après un « oui » : `done` marque ce message.
// Module pur, testé par node:test.

export type ChatMessage = {
  from: 'merchant' | 'assistant';
  text?: string;
  /** Message vocal : sa durée en secondes. */
  voice?: { seconds: number };
  /** L'assistant confirme une écriture faite après le « oui ». */
  done?: boolean;
};

export type AssistantScenario = { id: string; label: string; messages: ChatMessage[] };

export const ASSISTANT_SCENARIOS: AssistantScenario[] = [
  {
    id: 'stock',
    label: 'Mon stock',
    messages: [
      { from: 'merchant', voice: { seconds: 9 } },
      { from: 'assistant', text: 'Il vous reste 4 Beurre de karité 250 g et 2 Huile de baobab 100 ml.' },
      { from: 'merchant', text: 'Ajoute le savon noir à 2 500, 20 pièces' },
      { from: 'assistant', text: 'Je crée « Savon noir », 2 500 FCFA, 20 en stock ? Répondez oui ou non.' },
      { from: 'merchant', text: 'oui' },
      { from: 'assistant', text: 'C’est fait : Savon noir est en vente.', done: true },
    ],
  },
  {
    id: 'ventes',
    label: 'Mes ventes du jour',
    messages: [
      { from: 'merchant', text: 'Combien j’ai vendu aujourd’hui ?' },
      { from: 'assistant', text: 'Aujourd’hui : 6 commandes, 84 500 FCFA de chiffre d’affaires.' },
    ],
  },
  {
    id: 'livraisons',
    label: 'Commandes à livrer',
    messages: [
      { from: 'merchant', text: 'Quelles commandes je dois encore livrer ?' },
      { from: 'assistant', text: '2 commandes non livrées :\n– Moussa Diop, en préparation\n– Awa Sarr, expédiée' },
    ],
  },
  {
    id: 'vente',
    label: 'Enregistrer une vente',
    messages: [
      { from: 'merchant', text: 'Vendu 2 savons noirs, payé par Wave' },
      { from: 'assistant', text: 'J’enregistre 2 Savon noir, 5 000 FCFA, payé avec Wave ? Répondez oui ou non.' },
      { from: 'merchant', text: 'oui' },
      { from: 'assistant', text: 'Vente enregistrée. Il reste 18 Savon noir.', done: true },
    ],
  },
];
