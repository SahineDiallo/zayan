import type { OrderChannel } from '@/src/lib/api';

interface ChannelBadgeProps {
  channel: OrderChannel;
  // Commandes only flags the exceptional case (a POS sale mixed in with its
  // online orders) — nothing shown for ONLINE there. Ventes shows both
  // channels side by side, where telling them apart at a glance is the
  // whole point of the page, so it opts in to showing ONLINE too.
  showOnline?: boolean;
}

const ChannelBadge = ({ channel, showOnline = false }: ChannelBadgeProps) => {
  if (channel === 'ONLINE') {
    if (!showOnline) return null;
    return (
      <span className="inline-block font-cockpit-body text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cockpit-primary-fixed/60 text-cockpit-primary whitespace-nowrap">
        En ligne
      </span>
    );
  }
  return (
    <span className="inline-block font-cockpit-body text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cockpit-surface-container text-cockpit-on-surface-variant whitespace-nowrap">
      Vente en magasin
    </span>
  );
};

export default ChannelBadge;
