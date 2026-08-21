import type { OrderStatus } from '@/src/lib/api';

interface OrderStatusBadgeProps {
  status: OrderStatus;
  label: string;
}

const STATUS_CLASSES: Record<OrderStatus, string> = {
  PENDING: 'bg-[#f0f0f0] text-body',
  CONFIRMED: 'bg-primary/10 text-primary',
  PROCESSING: 'bg-primary/10 text-primary',
  SHIPPED: 'bg-primary/10 text-primary',
  DELIVERED: 'bg-[#e6f7e6] text-[#2a7a25]',
  CANCELLED: 'bg-discount/10 text-discount',
  REFUNDED: 'bg-discount/10 text-discount',
};

const OrderStatusBadge = ({ status, label }: OrderStatusBadgeProps) => (
  <span className={`text-xs font-semibold px-2 py-1 rounded shrink-0 whitespace-nowrap ${STATUS_CLASSES[status]}`}>
    {label}
  </span>
);

export default OrderStatusBadge;
