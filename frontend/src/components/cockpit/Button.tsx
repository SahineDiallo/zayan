import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

// Merchant Cockpit's own button — separate from src/components/ui/button.tsx
// (the storefront's), styled per the cockpit design system (rounded-lg,
// berry-rose primary, hairline-border secondary). Never used outside
// /vendeur.
const cockpitButtonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-cockpit-body font-semibold text-sm transition-all disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-cockpit-primary-container text-cockpit-on-primary hover:bg-cockpit-primary shadow-[0_4px_14px_rgba(190,24,93,0.22)]',
        secondary:
          'bg-cockpit-surface-lowest text-cockpit-on-surface border border-cockpit-outline-variant/50 hover:bg-cockpit-surface-container',
        ghost: 'text-cockpit-on-surface-variant hover:bg-cockpit-surface-container hover:text-cockpit-on-surface',
        destructive: 'bg-cockpit-error text-cockpit-on-error hover:bg-cockpit-error/90',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-9 px-3 text-[13px]',
        lg: 'h-12 px-6',
        icon: 'h-9 w-9 shrink-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  }
);

export interface CockpitButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof cockpitButtonVariants> {
  asChild?: boolean;
}

const CockpitButton = React.forwardRef<HTMLButtonElement, CockpitButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(cockpitButtonVariants({ variant, size, className }))} ref={ref} {...props} />;
  }
);
CockpitButton.displayName = 'CockpitButton';

export { CockpitButton, cockpitButtonVariants };
