// Même page que sur la marketplace (src/app/commander/page.tsx), dans le site de la
// boutique : ses liens y restent (useSiteHref, ShopSiteContext). Le panier
// est celui de l'adresse affichée (rangé dans le navigateur).

export { default } from '@/src/app/commander/page';

export const metadata = { title: 'Commande', robots: { index: false } };
