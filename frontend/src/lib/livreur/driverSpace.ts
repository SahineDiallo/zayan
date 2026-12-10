// Espace livreur (/livreur) : types et règles d'affichage, sans React.

export type DriverStatus =
  | 'UNASSIGNED' | 'ASSIGNED' | 'PREPARING' | 'PICKED_UP' | 'OUT_FOR_DELIVERY'
  | 'DELIVERED' | 'FAILED' | 'CANCELLED';

export interface DriverDelivery {
  id: string;
  order_number: string;
  vendor_name: string;
  status: DriverStatus;
  status_display: string;
  quartier: string;
  customer_name: string;
  /** null après le jour de la livraison (données de la cliente). */
  customer_phone: string | null;
  address: string | null;
  items: { name: string; quantity: number }[];
  cod_amount: string;
  cod_collected: boolean;
  failure_reason: string;
  delivered_at: string | null;
}

export type DriverGroup = 'a_recuperer' | 'en_route' | 'terminees';

export const DRIVER_GROUPS: { key: DriverGroup; label: string }[] = [
  { key: 'a_recuperer', label: 'À récupérer' },
  { key: 'en_route', label: 'En route' },
  { key: 'terminees', label: "Terminées aujourd'hui" },
];

export function driverGroup(status: DriverStatus): DriverGroup {
  if (status === 'DELIVERED') return 'terminees';
  if (status === 'PICKED_UP' || status === 'OUT_FOR_DELIVERY' || status === 'FAILED') return 'en_route';
  return 'a_recuperer';
}

/** L'étape donnée par un simple bouton ; Livrée et Échec ont leur formulaire. */
export function nextDriverStep(status: DriverStatus): { status: DriverStatus; label: string } | null {
  if (status === 'ASSIGNED' || status === 'PREPARING') return { status: 'PICKED_UP', label: 'Colis récupéré' };
  if (status === 'PICKED_UP') return { status: 'OUT_FOR_DELIVERY', label: 'Je pars livrer' };
  if (status === 'FAILED') return { status: 'OUT_FOR_DELIVERY', label: 'Réessayer la livraison' };
  return null;
}

/** Livrée et Échec se déclarent seulement en route (Échec : une fois en livraison). */
export function canFinish(status: DriverStatus): { delivered: boolean; failed: boolean } {
  return { delivered: status === 'OUT_FOR_DELIVERY' || status === 'FAILED', failed: status === 'OUT_FOR_DELIVERY' };
}

/** Lien WhatsApp d'un numéro sénégalais (9 chiffres) ou complet. */
export function whatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits.length === 9 ? `221${digits}` : digits}`;
}
