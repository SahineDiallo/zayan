import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded font-cockpit-body text-xs font-semibold px-2 py-1 whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'bg-cockpit-surface-container text-cockpit-on-surface-variant',
        primary: 'bg-cockpit-primary-fixed/60 text-cockpit-primary',
        success: 'bg-cockpit-success-container text-cockpit-success',
        warning: 'bg-cockpit-warning-container text-cockpit-warning',
        error: 'bg-cockpit-error-container text-cockpit-error',
      },
    },
    defaultVariants: { tone: 'neutral' },
  }
);

export interface CockpitBadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export const CockpitBadge = ({ className, tone, ...props }: CockpitBadgeProps) => (
  <span className={cn(badgeVariants({ tone, className }))} {...props} />
);

// A tiny colored dot + label — used for "Boutique en ligne", "Session
// Ouverte", "Actif" style live-status indicators throughout the mockups.
export const CockpitStatusDot = ({
  tone = 'success',
  children,
  className,
}: {
  tone?: 'success' | 'warning' | 'error' | 'neutral';
  children: React.ReactNode;
  className?: string;
}) => {
  const dot = {
    success: 'bg-cockpit-success',
    warning: 'bg-cockpit-warning',
    error: 'bg-cockpit-error',
    neutral: 'bg-cockpit-on-surface-variant',
  }[tone];
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-cockpit-body text-xs text-cockpit-on-surface-variant', className)}>
      <span className={cn('inline-block h-1.5 w-1.5 rounded-full shrink-0', dot)} />
      {children}
    </span>
  );
};
