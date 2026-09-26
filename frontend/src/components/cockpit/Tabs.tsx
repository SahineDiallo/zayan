import { cn } from '@/src/lib/utils';

interface CockpitTab<T extends string> {
  value: T;
  label: string;
}

export function CockpitTabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: CockpitTab<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex gap-1 border-b border-cockpit-outline-variant/30', className)}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          onClick={() => onChange(tab.value)}
          className={cn(
            'px-4 py-2.5 font-cockpit-body text-sm font-semibold border-b-2 -mb-px transition-colors',
            value === tab.value
              ? 'border-cockpit-primary-container text-cockpit-primary-container'
              : 'border-transparent text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
