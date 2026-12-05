// Même page que sur la marketplace (src/app/panier/page.tsx), dans le site de la
// boutique : ses liens y restent (useSiteHref, ShopSiteContext). Le panier
// est celui de l'adresse affichée (rangé dans le navigateur).

export { default } from '@/src/app/panier/page';

export const metadata = { title: 'Panier', robots: { index: false } };
