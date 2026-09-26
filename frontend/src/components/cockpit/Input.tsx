import * as React from 'react';
import { cn } from '@/src/lib/utils';

export const cockpitInputClass =
  'h-10 w-full rounded-lg border border-cockpit-outline-variant/50 bg-cockpit-surface-lowest px-3 font-cockpit-body text-sm text-cockpit-on-surface placeholder:text-cockpit-on-surface-variant/60 outline-none transition-colors focus:border-cockpit-primary-container focus:ring-2 focus:ring-cockpit-primary-container/15';

export const CockpitInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input ref={ref} className={cn(cockpitInputClass, className)} {...props} />
  )
);
CockpitInput.displayName = 'CockpitInput';

export const cockpitLabelClass = 'block font-cockpit-body text-xs font-semibold text-cockpit-on-surface-variant mb-1.5';

// For src/components/ui/select.tsx's `className` prop (its trigger) — that
// component is shared with the storefront, so cockpit pages pass this in
// per-usage rather than restyling the shared component itself.
export const cockpitSelectClass =
  'h-10 border-cockpit-outline-variant/50 rounded-lg bg-cockpit-surface-lowest font-cockpit-body text-cockpit-on-surface hover:border-cockpit-primary-container/60 focus:border-cockpit-primary-container';
