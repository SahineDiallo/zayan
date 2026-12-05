// app/rafraichir-routine/layout.tsx : métadonnées de la page (composant client, qui
// ne peut pas les déclarer lui-même). Page « bientôt disponible » : pas
// d'indexation (ni dans le plan du site) tant qu'elle n'a pas de contenu ;
// retirer robots quand elle en aura.

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Rafraîchir votre routine | Zayan',
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
