'use client';

import { Minus, Plus } from 'lucide-react';

interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  size?: 'sm' | 'lg';
}

const QuantityStepper = ({ value, onChange, min = 1, max = 99, disabled, size = 'sm' }: QuantityStepperProps) => {
  const buttonClass = size === 'lg' ? 'w-12 h-12' : 'w-9 h-9';
  const iconClass = size === 'lg' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const labelClass = size === 'lg' ? 'w-10' : 'w-9';

  return (
    <div className="inline-flex items-center border border-[var(--line,#e0e0e0)] rounded-lg overflow-hidden shrink-0">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={disabled || value <= min}
        aria-label="Diminuer la quantité"
        className={`${buttonClass} flex items-center justify-center hover:bg-[var(--surface-alt,#f8f8f8)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        <Minus className={iconClass} />
      </button>
      <span className={`${labelClass} text-center text-sm font-semibold select-none`}>{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={disabled || value >= max}
        aria-label="Augmenter la quantité"
        className={`${buttonClass} flex items-center justify-center hover:bg-[var(--surface-alt,#f8f8f8)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        <Plus className={iconClass} />
      </button>
    </div>
  );
};

export default QuantityStepper;
