'use client';

import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  wrapperClassName?: string;
  onChange?: (e: { target: { value: string } }) => void;
}

// Radix reserves the empty string internally for "nothing selected," so a
// real empty-value placeholder option (e.g. commander/page.tsx's "Sélectionner
// votre quartier...") needs a stand-in value on the way into Radix, translated
// straight back to '' on the way out — invisible to every call site.
const EMPTY_VALUE = '__select_empty__';

interface ParsedOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

const parseOptions = (children: React.ReactNode): ParsedOption[] =>
  React.Children.toArray(children)
    .filter((child): child is React.ReactElement<React.OptionHTMLAttributes<HTMLOptionElement>> =>
      React.isValidElement(child)
    )
    .map((child) => ({
      value: child.props.value === '' || child.props.value === undefined ? EMPTY_VALUE : String(child.props.value),
      label: child.props.children,
      disabled: child.props.disabled,
    }));

const Select = React.forwardRef<HTMLButtonElement, SelectProps>(
  ({ className, wrapperClassName, children, value, onChange, disabled, id, name, required }, ref) => {
    const options = React.useMemo(() => parseOptions(children), [children]);
    const radixValue = value === '' || value === undefined ? EMPTY_VALUE : String(value);

    return (
      <SelectPrimitive.Root
        value={radixValue}
        onValueChange={(next) => onChange?.({ target: { value: next === EMPTY_VALUE ? '' : next } })}
        disabled={disabled}
        name={name}
        required={required}
      >
        <div className={cn('relative', wrapperClassName)}>
          <SelectPrimitive.Trigger
            ref={ref}
            id={id}
            className={cn(
              'w-full h-9 pl-3.5 pr-9 text-sm border border-[var(--line,#e0e0e0)] rounded-[3px] outline-none focus:border-primary transition-colors bg-[var(--surface,#fff)] cursor-pointer hover:border-primary/60 inline-flex items-center text-left disabled:cursor-not-allowed disabled:opacity-50',
              className
            )}
          >
            <span className="flex-1 min-w-0 truncate">
              <SelectPrimitive.Value />
            </span>
            <SelectPrimitive.Icon asChild>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-body" />
            </SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>
          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              position="popper"
              sideOffset={4}
              className="z-50 overflow-hidden bg-[var(--surface,#fff)] border border-[var(--line,#e0e0e0)] rounded-[5px] shadow-lg w-[var(--radix-select-trigger-width)] max-h-[min(20rem,var(--radix-select-content-available-height))]"
            >
              <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center bg-[var(--surface,#fff)] text-body">
                <ChevronDown className="w-3.5 h-3.5 rotate-180" />
              </SelectPrimitive.ScrollUpButton>
              <SelectPrimitive.Viewport className="p-1 max-h-[inherit] overflow-y-auto">
                {options.map((opt) => (
                  <SelectPrimitive.Item
                    key={opt.value}
                    value={opt.value}
                    disabled={opt.disabled}
                    className="relative flex items-center justify-between gap-2 rounded-[3px] px-3 py-2 text-sm text-foreground cursor-pointer outline-none select-none data-[highlighted]:bg-primary/10 data-[state=checked]:font-semibold data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed"
                  >
                    <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                    <SelectPrimitive.ItemIndicator>
                      <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                    </SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Viewport>
              <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center bg-[var(--surface,#fff)] text-body">
                <ChevronDown className="w-3.5 h-3.5" />
              </SelectPrimitive.ScrollDownButton>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </div>
      </SelectPrimitive.Root>
    );
  }
);
Select.displayName = 'Select';

export default Select;
