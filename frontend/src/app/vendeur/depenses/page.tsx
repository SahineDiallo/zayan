'use client';

import { useState } from 'react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorExpenses, useExpenseSummary, EXPENSE_CATEGORY_LABELS } from '@/src/hooks/useVendorExpenses';
import VendorExpenseCategoriesTab from '@/src/components/vendeur/VendorExpenseCategoriesTab';
import VendorExpenseHistoryTab from '@/src/components/vendeur/VendorExpenseHistoryTab';
import VendorExpenseSalariesTab from '@/src/components/vendeur/VendorExpenseSalariesTab';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import { Skeleton } from '@/src/components/ui/skeleton';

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
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-bold text-foreground">Dépenses</h2>
      </div>

      <p className="text-sm text-body mb-6">
        Suivez le loyer, les charges, les salaires et tous les frais de votre boutique — configurez ceux qui se répètent une seule fois, Zayan les ajoute automatiquement chaque période.
      </p>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5 mb-6">
        {summaryLoading ? (
          <Skeleton className="h-8 w-40" />
        ) : (
          <>
            <p className="text-xs text-body mb-1">Total ce mois-ci</p>
            <p className="text-2xl font-bold text-foreground">
              {Math.round(Number(summary?.month_total ?? 0)).toLocaleString('fr-FR')} FCFA
            </p>
            {summary && summary.by_category.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {summary.by_category.map((c) => (
                  <span key={c.category} className="text-xs text-body bg-[#f8f8f8] border border-[#e0e0e0] rounded-full px-2.5 py-1">
                    {EXPENSE_CATEGORY_LABELS[c.category]}: {Math.round(Number(c.total)).toLocaleString('fr-FR')} FCFA
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex gap-1 border-b border-[#e0e0e0] mb-5">
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === t.value
                ? 'border-primary text-primary'
                : 'border-transparent text-body hover:text-foreground'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5">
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
      </div>
    </div>
  );
};

export default VendeurDepensesPage;
