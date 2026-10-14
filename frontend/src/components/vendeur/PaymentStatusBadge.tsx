import { Banknote, CircleX, Clock, RotateCcw } from 'lucide-react';
import type { OrderPaymentStatus } from '@/src/lib/api';

interface PaymentStatusBadgeProps {
  status: OrderPaymentStatus;
  label: string;
}

// Deliberately a DIFFERENT visual language from OrderStatusBadge (delivery
// status) even though both are small rounded pills — an icon + the word
// "Paiement" implied by context is what keeps a shop owner from conflating
// "paid or not" with "shipped or not": these are two independent tracks on
// the same order (see VendorOrder.payment_status docs), and cash-on-
// delivery is the one case they're ever linked.
const STATUS_CONFIG: Record<OrderPaymentStatus, { classes: string; Icon: typeof Clock }> = {
  PENDING: { classes: 'bg-cockpit-warning-container text-cockpit-warning', Icon: Clock },
  PAID: { classes: 'bg-cockpit-success-container text-cockpit-success', Icon: Banknote },
  FAILED: { classes: 'bg-cockpit-error-container text-cockpit-error', Icon: CircleX },
  REFUNDED: { classes: 'bg-cockpit-surface-container text-cockpit-on-surface-variant', Icon: RotateCcw },
};

const PaymentStatusBadge = ({ status, label }: PaymentStatusBadgeProps) => {
  const { classes, Icon } = STATUS_CONFIG[status];
  return (
    <span className={`inline-flex items-center gap-1 font-cockpit-body text-xs font-semibold px-2 py-1 rounded shrink-0 whitespace-nowrap ${classes}`}>
      <Icon className="w-3 h-3" />
      {label}
    </span>
  );
};

export default PaymentStatusBadge;
