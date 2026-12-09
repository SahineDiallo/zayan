// Page inconnue du site d'une boutique existante : affichée dans son site
// (en-tête, pied de page), avec des liens vers ses pages. Une boutique
// inconnue : ../not-found.tsx.

import { ShopLink } from '@/src/components/boutique/ShopSiteContext';

export default function ShopPageNotFound() {
  return (
    <div className="site-container flex min-h-[50vh] flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">Erreur 404</p>
      <h1 className="mt-3 text-2xl font-bold text-foreground md:text-3xl">Page introuvable</h1>
      <p className="mt-3 max-w-md text-sm text-body">Cette page n&apos;existe pas, ou plus, dans cette boutique.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ShopLink
          href="/"
          className="rounded-md bg-action px-6 py-2.5 text-sm font-semibold text-on-action transition-colors hover:bg-action-dark"
        >
          Accueil de la boutique
        </ShopLink>
        <ShopLink
          href="/boutique"
          className="rounded-md border border-[var(--line,#e0e0e0)] px-6 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-foreground"
        >
          Voir les produits
        </ShopLink>
      </div>
    </div>
  );
}
