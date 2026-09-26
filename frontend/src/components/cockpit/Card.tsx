import * as React from 'react';
import { cn } from '@/src/lib/utils';

// Level-1 surface per the cockpit design system: white card over the warm
// off-white canvas, hairline border, no shadow at rest.
export const CockpitCard = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-5',
      className
    )}
    {...props}
  />
);

export const CockpitCardHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex items-start justify-between gap-4 mb-4', className)} {...props} />
);

export const CockpitCardTitle = ({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
  <h3 className={cn('font-cockpit-display text-xl font-semibold text-cockpit-on-surface', className)} {...props} />
);

export const CockpitCardSubtitle = ({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
  <p className={cn('font-cockpit-body text-sm text-cockpit-on-surface-variant mt-1', className)} {...props} />
);

// The metric tile seen across every mockup page (TOTAL VENTES, VALEUR
// MARCHANDE, etc): an uppercase label, a big number, and an optional
// trend/context line underneath.
export const CockpitStat = ({
  label,
  value,
  unit,
  hint,
  trend,
  icon,
  className,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: React.ReactNode;
  trend?: { direction: 'up' | 'down'; label: string };
  icon?: React.ReactNode;
  className?: string;
}) => (
  <CockpitCard className={cn('p-4', className)}>
    <div className="flex items-center justify-between mb-2">
      <span className="font-cockpit-body text-[11px] font-bold uppercase tracking-wide text-cockpit-on-surface-variant/80">
        {label}
      </span>
      {icon && <span className="text-cockpit-primary-container shrink-0">{icon}</span>}
      {trend && (
        <span
          className={cn(
            'font-cockpit-body text-xs font-semibold rounded-full px-1.5 py-0.5',
            trend.direction === 'up'
              ? 'text-cockpit-success bg-cockpit-success-container'
              : 'text-cockpit-error bg-cockpit-error-container'
          )}
        >
          {trend.direction === 'up' ? '↑' : '↓'} {trend.label}
        </span>
      )}
    </div>
    <div className="font-cockpit-display text-[28px] leading-none font-semibold text-cockpit-on-surface">
      {value}
      {unit && <span className="font-cockpit-body text-sm font-medium text-cockpit-on-surface-variant ml-1">{unit}</span>}
    </div>
    {hint && <p className="font-cockpit-body text-xs text-cockpit-on-surface-variant mt-2">{hint}</p>}
  </CockpitCard>
);
