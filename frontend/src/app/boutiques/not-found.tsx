// Boutique inconnue ou non publique (notFound() de app/boutiques/[slug]/layout.tsx),
// avec un vrai code 404 : une page « introuvable » répondue en 200 serait
// indexée comme une page vide. Le lien vise le site principal, la page
// pouvant être affichée sur un sous-domaine (inconnue.zayan-sn.com).
// Une page inconnue d'une boutique existante : [slug]/not-found.tsx.

import Link from 'next/link';
import { mainSiteUrl, MARKETPLACE_PUBLIC, ZAYAN_HOME_URL } from '@/src/lib/shopUrl';

export default function VendorStorefrontNotFound() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center max-w-md mx-auto px-4">
        <div className="w-16 h-16 bg-discount/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-3xl">❌</span>
        </div>
        <h1 className="text-2xl font-bold text-foreground mb-2">Boutique introuvable</h1>
        <p className="text-sm text-body mb-6">
          Cette boutique n&apos;existe pas ou n&apos;est pas disponible pour le moment.
        </p>
        <Link
          href={MARKETPLACE_PUBLIC ? mainSiteUrl('/boutique') : ZAYAN_HOME_URL}
          className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
        >
          {MARKETPLACE_PUBLIC ? 'Retour à la boutique' : 'Découvrir Zayan'}
        </Link>
      </div>
    </div>
  );
}
