'use client';

import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { DayPicker } from 'react-day-picker';
import { fr } from 'date-fns/locale';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/src/lib/utils';

export interface DateFieldProps {
  value?: string;
  onChange?: (e: { target: { value: string } }) => void;
  wrapperClassName?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

// Parses/formats using local calendar fields (not UTC) so a date picked in
// the calendar always round-trips to the same YYYY-MM-DD the caller sees —
// going through Date's own ISO/UTC methods here would shift the date near
// midnight depending on the browser's timezone offset.
const toIsoString = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const fromIsoString = (value?: string): Date | undefined => {
  if (!value) return undefined;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
};

const formatDisplay = (date: Date) =>
  `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;

const DateField = React.forwardRef<HTMLButtonElement, DateFieldProps>(
  ({ className, wrapperClassName, value, onChange, disabled, id }, ref) => {
    const [open, setOpen] = React.useState(false);
    const selected = fromIsoString(value);

    const handleSelect = (date: Date | undefined) => {
      onChange?.({ target: { value: date ? toIsoString(date) : '' } });
      setOpen(false);
    };

    return (
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <div className={cn('relative', wrapperClassName)}>
          <PopoverPrimitive.Trigger asChild>
            <button
              ref={ref}
              id={id}
              type="button"
              disabled={disabled}
              className={cn(
                'w-full h-9 text-sm border border-[#e0e0e0] rounded-[3px] outline-none focus:border-primary transition-colors bg-white cursor-pointer hover:border-primary/60 inline-flex items-center text-left disabled:cursor-not-allowed disabled:opacity-50',
                !selected && 'text-body',
                className,
                // Always wins over any px-*/pr-* the caller's className may
                // carry (e.g. cockpitInputClass) — the calendar icon is
                // absolutely positioned at right-3 and needs this space
                // reserved, or it renders on top of the date text instead
                // of clear of it.
                'pl-3.5 pr-9'
              )}
            >
              {selected ? formatDisplay(selected) : 'jj/mm/aaaa'}
            </button>
          </PopoverPrimitive.Trigger>
          <Calendar className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-body" />
          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
              sideOffset={4}
              align="start"
              className="z-50 bg-white border border-[#e0e0e0] rounded-[5px] shadow-lg p-3"
            >
              <DayPicker
                mode="single"
                selected={selected}
                onSelect={handleSelect}
                locale={fr}
                weekStartsOn={1}
                showOutsideDays
                labels={{
                  labelPrevious: () => 'Mois précédent',
                  labelNext: () => 'Mois suivant',
                }}
                components={{
                  Chevron: ({ orientation }) =>
                    orientation === 'left' ? (
                      <ChevronLeft className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    ),
                }}
                classNames={{
                  months: 'flex flex-col',
                  month: 'space-y-2',
                  month_caption: 'flex items-center justify-center h-8 font-semibold text-sm text-foreground',
                  nav: 'flex items-center justify-between absolute inset-x-1 top-3',
                  button_previous: 'p-1 rounded-[3px] hover:bg-primary/10 text-body transition-colors',
                  button_next: 'p-1 rounded-[3px] hover:bg-primary/10 text-body transition-colors',
                  month_grid: 'border-collapse',
                  weekdays: 'flex',
                  weekday: 'text-body text-xs font-medium w-8 h-8 flex items-center justify-center',
                  week: 'flex',
                  day: 'p-0 w-8 h-8 text-center text-sm',
                  day_button:
                    'w-8 h-8 rounded-[3px] flex items-center justify-center text-foreground hover:bg-primary/10 transition-colors cursor-pointer',
                  selected: '[&>button]:bg-primary [&>button]:text-white [&>button]:hover:bg-primary',
                  today: '[&>button]:font-bold',
                  outside: '[&>button]:text-body/50',
                  disabled: '[&>button]:opacity-40 [&>button]:cursor-not-allowed [&>button]:hover:bg-transparent',
                }}
              />
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </div>
      </PopoverPrimitive.Root>
    );
  }
);
DateField.displayName = 'DateField';

export default DateField;
