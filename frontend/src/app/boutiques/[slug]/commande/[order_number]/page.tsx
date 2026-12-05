// Même page que sur la marketplace (src/app/commande/[order_number]/page.tsx), dans le site de la
// boutique : ses liens y restent (useSiteHref, ShopSiteContext). Le panier
// est celui de l'adresse affichée (rangé dans le navigateur).

export { default } from '@/src/app/commande/[order_number]/page';

export const metadata = { title: 'Suivi de commande', robots: { index: false } };
