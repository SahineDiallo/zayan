'use client';
// Lien du document de l'accueil (bouton, menu, barre d'annonce) : rendu
// seulement si sa cible existe encore. Utilisable dans un composant serveur.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useLinkHref } from '@/src/components/boutique/ShopSiteContext';
import type { ResolvedLink } from '@/src/lib/storefront/types';

export default function SiteLink({
  link,
  className,
  children,
}: {
  link: ResolvedLink | null | undefined;
  className?: string;
  children: ReactNode;
}) {
  const target = useLinkHref()(link);
  if (!target) return null;
  if (target.external) {
    return (
      <a href={target.href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={target.href} className={className}>
      {children}
    </Link>
  );
}
