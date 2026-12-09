import { Banknote, Smartphone } from 'lucide-react';

// Seuls les moyens réellement proposés à la commande (voir
// app/commander/page.tsx) : Wave en ligne, ou espèces à la livraison. Orange
// Money et Free Money n'y sont pas : les afficher ici promettait un paiement
// impossible au moment de commander.
const PAYMENT_METHODS = [
  { label: 'Wave', icon: Smartphone },
  { label: 'Espèces à la livraison', icon: Banknote },
];

const PaymentTrustBadges = () => (
  <fieldset className="border-t border-[var(--line,#eee)] pt-4 mt-4">
    <p className="text-xs font-semibold text-body uppercase tracking-wide mb-3 text-center">
      Moyens de paiement
    </p>
    <div className="flex flex-wrap items-center justify-center gap-2">
      {PAYMENT_METHODS.map(({ label, icon: Icon }) => (
        <span
          key={label}
          className="flex items-center gap-1.5 border border-[var(--line,#e0e0e0)] rounded-full px-3 py-1.5 text-xs font-medium text-body"
        >
          <Icon className="w-3.5 h-3.5" />
          {label}
        </span>
      ))}
    </div>
  </fieldset>
);

export default PaymentTrustBadges;
