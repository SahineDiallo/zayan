'use client';

import { useState } from 'react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorExpenses, useExpenseSummary, EXPENSE_CATEGORY_LABELS } from '@/src/hooks/useVendorExpenses';
import VendorExpenseCategoriesTab from '@/src/components/vendeur/VendorExpenseCategoriesTab';
import VendorExpenseHistoryTab from '@/src/components/vendeur/VendorExpenseHistoryTab';
import VendorExpenseSalariesTab from '@/src/components/vendeur/VendorExpenseSalariesTab';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import { Skeleton } from '@/src/components/ui/skeleton';
import { CockpitCard } from '@/src/components/cockpit/Card';
import { CockpitBadge } from '@/src/components/cockpit/Badge';
import { CockpitTabs } from '@/src/components/cockpit/Tabs';

type Tab = 'categories' | 'history' | 'salaries';

const TABS: { value: Tab; label: string }[] = [
  { value: 'salaries', label: 'Salaires' },
  { value: 'categories', label: 'Catégories' },
  { value: 'history', label: 'Historique' },
];

const VendeurDepensesPage = () => {
  const { vendor } = useVendor();
  const { expenses, isLoading, refresh } = useVendorExpenses(vendor?.id);
  const { summary, isLoading: summaryLoading, refresh: refreshSummary } = useExpenseSummary(vendor?.id);
  const [tab, setTab] = useState<Tab>('salaries');

  if (!vendor) return null;
  if (!vendor.my_permissions?.expenses) return <NoSectionAccess />;

  const handleChange = () => {
    refresh();
    refreshSummary();
  };

  return (
    <div className="font-cockpit-body max-w-5xl">
      <div className="flex items-center justify-between gap-4 mb-1">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Dépenses & Charges</h1>
      </div>

      <p className="text-sm text-cockpit-on-surface-variant mb-6">
        Suivez le loyer, les charges, les salaires et tous les frais de votre boutique — configurez ceux qui se répètent une seule fois, Zayan les ajoute automatiquement chaque période.
      </p>

      <CockpitCard className="mb-6">
        {summaryLoading ? (
          <Skeleton className="h-8 w-40" />
        ) : (
          <>
            <p className="text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant/80 mb-1">Total ce mois-ci</p>
            <p className="font-cockpit-display text-3xl font-semibold text-cockpit-on-surface">
              {Math.round(Number(summary?.month_total ?? 0)).toLocaleString('fr-FR')} FCFA
            </p>
            {summary && summary.by_category.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {summary.by_category.map((c) => (
                  <CockpitBadge key={c.category} tone="neutral" className="rounded-full">
                    {EXPENSE_CATEGORY_LABELS[c.category]}: {Math.round(Number(c.total)).toLocaleString('fr-FR')} FCFA
                  </CockpitBadge>
                ))}
              </div>
            )}
          </>
        )}
      </CockpitCard>

      <CockpitTabs tabs={TABS} value={tab} onChange={setTab} className="mb-5" />

      <CockpitCard>
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        ) : tab === 'salaries' ? (
          <VendorExpenseSalariesTab vendorId={vendor.id} onChange={handleChange} />
        ) : tab === 'categories' ? (
          <VendorExpenseCategoriesTab vendorId={vendor.id} expenses={expenses} onChange={handleChange} />
        ) : (
          <VendorExpenseHistoryTab expenses={expenses} onChange={handleChange} />
        )}
      </CockpitCard>
    </div>
  );
};

export default VendeurDepensesPage;
