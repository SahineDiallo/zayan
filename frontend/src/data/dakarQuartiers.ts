// Shared list of Dakar neighborhoods ("quartiers"), used both at checkout
// (customer picks their delivery quartier) and in vendor delivery-zone
// settings (vendor sets a fee per quartier) — kept as one list so the two
// sides speak the same vocabulary. Les villes hors de Dakar sont dans
// SENEGAL_VILLES : une boutique peut livrer partout où elle en est capable,
// et peut aussi saisir une zone absente de ces listes.
export const DAKAR_QUARTIERS = [
  'Plateau',
  'Médina',
  'Fann',
  'Point E',
  'Mermoz',
  'Sacré-Coeur',
  'Sacré-Coeur 3',
  'Liberté 1',
  'Liberté 6',
  'Grand Dakar',
  'HLM',
  'Colobane',
  'Gueule Tapée',
  'Fass',
  'Dieuppeul',
  'Derklé',
  'Baobab',
  'Ouakam',
  'Ngor',
  'Yoff',
  'Almadies',
  'Mamelles',
  'Cambérène',
  'Grand Yoff',
  "Patte d'Oie",
  'Parcelles Assainies',
  'Cité Keur Gorgui',
  'Sicap Liberté',
  'Hann',
  'Bel Air',
  'Pikine',
  'Guédiawaye',
  'Thiaroye',
  'Keur Massar',
  'Rufisque',
  'Bargny',
  'Diamniadio',
] as const;

/** Villes et localités hors de la région de Dakar, proposées aux boutiques
 * qui livrent plus loin (une boutique peut aussi en saisir une autre). */
export const SENEGAL_VILLES = [
  'Thiès', 'Mbour', 'Saly', 'Somone', 'Joal-Fadiouth', 'Tivaouane', 'Mboro', 'Khombole', 'Pout',
  'Saint-Louis', 'Richard-Toll', 'Dagana', 'Podor',
  'Louga', 'Kébémer', 'Linguère',
  'Touba', 'Mbacké', 'Diourbel', 'Bambey',
  'Kaolack', 'Fatick', 'Foundiougne', 'Sokone', 'Kaffrine',
  'Ziguinchor', 'Cap Skirring', 'Oussouye', 'Bignona', 'Kolda', 'Sédhiou',
  'Tambacounda', 'Kédougou', 'Matam', 'Ourossogui',
] as const;

/** Toutes les zones proposées par défaut, Dakar d'abord. */
export const ALL_DELIVERY_PLACES: string[] = [...DAKAR_QUARTIERS, ...SENEGAL_VILLES];

/** Ville à enregistrer sur la commande pour une zone choisie. */
export function cityForZone(zone: string): string {
  return (DAKAR_QUARTIERS as readonly string[]).includes(zone) ? 'Dakar' : zone;
}
