import type { OrderStatus } from '@/src/lib/api';

interface OrderStatusBadgeProps {
  status: OrderStatus;
  label: string;
}

const STATUS_CLASSES: Record<OrderStatus, string> = {
  PENDING: 'bg-cockpit-surface-container text-cockpit-on-surface-variant',
  CONFIRMED: 'bg-cockpit-primary-fixed/60 text-cockpit-primary',
  PROCESSING: 'bg-cockpit-primary-fixed/60 text-cockpit-primary',
  SHIPPED: 'bg-cockpit-primary-fixed/60 text-cockpit-primary',
  DELIVERED: 'bg-cockpit-success-container text-cockpit-success',
  CANCELLED: 'bg-cockpit-error-container text-cockpit-error',
  REFUNDED: 'bg-cockpit-error-container text-cockpit-error',
};

// Same semantic mapping as STATUS_CLASSES above, as solid hex fills — for
// contexts (e.g. chart bars) that can't use Tailwind utility classes.
// Only ever used from cockpit (/vendeur) chart contexts — see
// VendorStatsCharts.tsx — so these mirror the cockpit palette, not the
// storefront's.
export const STATUS_COLORS: Record<OrderStatus, string> = {
  PENDING: '#8d7075',
  CONFIRMED: '#970046',
  PROCESSING: '#970046',
  SHIPPED: '#970046',
  DELIVERED: '#1a8a4a',
  CANCELLED: '#ba1a1a',
  REFUNDED: '#ba1a1a',
};

const OrderStatusBadge = ({ status, label }: OrderStatusBadgeProps) => (
  <span className={`font-cockpit-body text-xs font-semibold px-2 py-1 rounded shrink-0 whitespace-nowrap ${STATUS_CLASSES[status]}`}>
    {label}
  </span>
);

export default OrderStatusBadge;
