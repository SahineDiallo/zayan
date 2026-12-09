import { Banknote, Smartphone } from 'lucide-react';

// The template shows Visa/Mastercard/PayPal/Apple Pay icons here, but this
// site doesn't process card payments at all — only these four methods are
// ever actually accepted (see catalog/views.py's valid_methods). Showing
// card logos nobody can use would be misleading, so this badge row lists
// the real options instead of porting the template's icons literally.
const PAYMENT_METHODS = [
  { label: 'Cash à la livraison', icon: Banknote },
  { label: 'Orange Money', icon: Smartphone },
  { label: 'Wave', icon: Smartphone },
  { label: 'Free Money', icon: Smartphone },
];

const PaymentTrustBadges = () => (
  <fieldset className="border-t border-[var(--line,#eee)] pt-4 mt-4">
    <p className="text-xs font-semibold text-body uppercase tracking-wide mb-3 text-center">
      Paiement sécurisé garanti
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
