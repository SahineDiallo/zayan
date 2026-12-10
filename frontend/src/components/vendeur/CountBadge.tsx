import { countBadge } from '@/src/lib/nav/countBadge';

/** Pastille « à traiter » d'une rubrique : dans la ligne (barre latérale) ou
 * dans un coin (menus du téléphone). Rien à 0. */
export default function CountBadge({ n, corner = false }: { n?: number; corner?: boolean }) {
  const text = countBadge(n);
  if (!text) return null;
  return (
    <span
      aria-label={`${text} à traiter`}
      className={`min-w-5 rounded-full bg-cockpit-error px-1.5 text-center text-[11px] font-bold leading-5 text-white ${
        corner ? 'absolute -right-1 -top-1' : 'ml-auto'
      }`}
    >
      {text}
    </span>
  );
}
