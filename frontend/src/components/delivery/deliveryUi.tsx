'use client';

import { STATUS_LABEL, STATUS_STYLE, type DeliveryStatus } from '@/src/hooks/useDelivery';

/** Deterministic hue (0-359) from a quartier name, so the same quartier always
 * gets the same colour dot across the table. */
export function quartierHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

export function QuartierDot({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className ?? ''}`}
      style={{ backgroundColor: `hsl(${quartierHue(name)} 62% 52%)` }}
    />
  );
}

export function QuartierTag({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-foreground">
      <QuartierDot name={name} />
      {name}
    </span>
  );
}

export function StatusPill({ status }: { status: DeliveryStatus }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

const VEHICLE_ICON: Record<string, string> = {
  MOTO: '🛵', TRICYCLE: '🛺', CAR: '🚗', VAN: '🚐', BICYCLE: '🚲', ON_FOOT: '🚶',
};

export function VehicleBadge({ type, label }: { type: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#f4f4f4] px-2 py-0.5 text-[11px] text-body">
      <span aria-hidden>{VEHICLE_ICON[type] ?? '📦'}</span>
      {label}
    </span>
  );
}

/* shared table primitives — keep every delivery/livreur table consistent */
export const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-body';
export const td = 'px-3 py-2.5 text-sm text-foreground align-middle';
