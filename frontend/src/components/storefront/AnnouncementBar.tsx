// Barre d'annonce au-dessus de l'en-tête (« Livraison à Dakar en 24 h »).

import SiteLink from './SiteLink';
import type { ResolvedPage } from '@/src/lib/storefront/types';

export default function AnnouncementBar({ announcement }: { announcement: ResolvedPage['site']['announcement'] }) {
  if (!announcement.enabled || !announcement.text) return null;
  const text = <span className="inline-flex min-h-8 items-center">{announcement.text}</span>;
  return (
    <div className="bg-[var(--brand)] px-4 py-1 text-center text-sm font-medium text-[var(--on-brand)]">
      {announcement.link ? (
        <SiteLink link={announcement.link} className="inline-flex min-h-8 items-center underline-offset-4 hover:underline">
          {text}
        </SiteLink>
      ) : (
        text
      )}
    </div>
  );
}
