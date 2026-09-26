import { cn } from '@/src/lib/utils';

export const cockpitTh = 'px-3 py-3 text-left text-xs font-cockpit-body font-bold uppercase tracking-wide text-cockpit-on-surface-variant/80 whitespace-nowrap';
export const cockpitTd = 'px-3 py-3 font-cockpit-body text-sm text-cockpit-on-surface';

export const CockpitTableWrap = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest overflow-x-auto', className)} {...props} />
);

export const CockpitTable = ({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) => (
  <table className={cn('w-full border-collapse', className)} {...props} />
);

export const CockpitThead = ({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={cn('border-b border-cockpit-outline-variant/30 bg-cockpit-surface-low', className)} {...props} />
);

export const CockpitTbody = ({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={cn('divide-y divide-cockpit-outline-variant/20', className)} {...props} />
);

export const CockpitTr = ({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) => (
  <tr className={cn('hover:bg-cockpit-surface-low/60 transition-colors', className)} {...props} />
);
