'use client';

import { useMemo, useState } from 'react';
import {
  Banknote, Building2, ChevronLeft, ChevronRight, Download, Flame, Landmark, Lightbulb,
  Package, Pencil, Plus, Receipt, Router, Scale, ShieldCheck, Trash2, TrendingDown, TrendingUp,
  Truck, Wallet, X, Zap,
} from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import {
  useVendorExpenses, useExpenseSummary,
  EXPENSE_CATEGORY_LABELS, EXPENSE_RECURRENCE_LABELS, EXPENSE_PAYMENT_METHOD_LABELS,
  type ExpenseCategory, type ExpenseRecurrence, type ExpensePaymentMethod, type VendorExpense,
} from '@/src/hooks/useVendorExpenses';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import VendorExpenseSalariesTab from '@/src/components/vendeur/VendorExpenseSalariesTab';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import PlanLockedBanner from '@/src/components/vendeur/PlanLockedBanner';
import { usePlanGate } from '@/src/hooks/usePlanGate';
import { Skeleton } from '@/src/components/ui/skeleton';
import { CockpitCard, CockpitStat } from '@/src/components/cockpit/Card';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import Select from '@/src/components/ui/select';

const fmtFCFA = (amount: string | number) => `${Math.round(Number(amount)).toLocaleString('fr-FR')} FCFA`;
const todayISO = () => new Date().toISOString().slice(0, 10);

const CATEGORY_OPTIONS = Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][];
const RECURRENCE_OPTIONS = Object.entries(EXPENSE_RECURRENCE_LABELS) as [ExpenseRecurrence, string][];
const PAYMENT_METHOD_OPTIONS = Object.entries(EXPENSE_PAYMENT_METHOD_LABELS) as [ExpensePaymentMethod, string][];

// Per-category accent (dot color + icon), matching the mockup's colored
// legend dots and table row icon chips — cycled by index so any category set
// still gets a distinct look.
const CATEGORY_ACCENTS: { dot: string; iconBg: string; iconText: string; icon: React.ElementType }[] = [
  { dot: '#970046', iconBg: 'bg-cockpit-primary-fixed/50', iconText: 'text-cockpit-primary-container', icon: Building2 },
  { dot: '#be185d', iconBg: 'bg-cockpit-primary-fixed/30', iconText: 'text-cockpit-primary', icon: Zap },
  { dot: '#575e70', iconBg: 'bg-cockpit-secondary-container/60', iconText: 'text-cockpit-secondary', icon: Router },
  { dot: '#ffd5dd', iconBg: 'bg-cockpit-surface-container', iconText: 'text-cockpit-on-surface', icon: Package },
  { dot: '#e1e3e4', iconBg: 'bg-cockpit-surface-container', iconText: 'text-cockpit-on-surface-variant', icon: Truck },
  { dot: '#96004c', iconBg: 'bg-cockpit-primary-fixed/40', iconText: 'text-cockpit-primary-container', icon: Banknote },
];

const PAYMENT_METHOD_STYLE: Record<ExpensePaymentMethod | '', { icon: React.ElementType; className: string }> = {
  WAVE: { icon: Zap, className: 'text-[#00A4DE] font-semibold' },
  ORANGE_MONEY: { icon: Flame, className: 'text-[#FF7900] font-semibold' },
  CASH: { icon: Wallet, className: 'text-cockpit-on-surface' },
  TRANSFER: { icon: Landmark, className: 'text-cockpit-on-surface' },
  '': { icon: Wallet, className: 'text-cockpit-on-surface-variant' },
};

const PAGE_SIZE = 5;

/* ---------- New expense form (modal) ---------- */

function NewExpenseModal({ vendorId, onClose, onSaved }: { vendorId: string; onClose: () => void; onSaved: () => void }) {
  const [category, setCategory] = useState<ExpenseCategory>('RENT');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [recurrence, setRecurrence] = useState<ExpenseRecurrence>('NONE');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod | ''>('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiClient.post('/expenses/', {
        vendor: vendorId,
        category,
        label,
        amount,
        date,
        recurrence,
        next_due_date: recurrence !== 'NONE' ? date : null,
        payment_method: paymentMethod || undefined,
        notes,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'ajouter cette dépense."));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Nouvelle dépense</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={cockpitLabelClass}>Catégorie</label>
              <select className={cockpitInputClass} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                {CATEGORY_OPTIONS.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={cockpitLabelClass}>Montant (FCFA)</label>
              <input type="number" min="0" step="1" required className={cockpitInputClass} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          <div>
            <label className={cockpitLabelClass}>Description</label>
            <input type="text" required placeholder="Ex: Loyer boutique, Salaire Fatou" className={cockpitInputClass} value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={cockpitLabelClass}>Date</label>
              <input type="date" required className={cockpitInputClass} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className={cockpitLabelClass}>Répétition</label>
              <select className={cockpitInputClass} value={recurrence} onChange={(e) => setRecurrence(e.target.value as ExpenseRecurrence)}>
                {RECURRENCE_OPTIONS.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={cockpitLabelClass}>Mode de règlement (optionnel)</label>
            <select className={cockpitInputClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod | '')}>
              <option value="">Non précisé</option>
              {PAYMENT_METHOD_OPTIONS.map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={cockpitLabelClass}>Note (optionnel)</label>
            <input type="text" className={cockpitInputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <CockpitButton type="submit" disabled={saving} className="w-full">
            {saving ? 'Ajout...' : 'Ajouter la dépense'}
          </CockpitButton>
        </form>
      </div>
    </div>
  );
}

/* ---------- Edit row (inline) ---------- */

function EditExpenseRow({ item, onCancel, onSaved }: { item: VendorExpense; onCancel: () => void; onSaved: () => void }) {
  const [category, setCategory] = useState<ExpenseCategory>(item.category);
  const [label, setLabel] = useState(item.label);
  const [amount, setAmount] = useState(String(item.amount));
  const [date, setDate] = useState(item.date);
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod | ''>(item.payment_method || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      await apiClient.patch(`/expenses/${item.pkId}/`, {
        category, label, amount, date, payment_method: paymentMethod || '',
      });
      onSaved();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de modifier cette dépense.'));
      setSaving(false);
    }
  };

  return (
    <tr className="bg-cockpit-surface-low">
      <td colSpan={7} className="p-4">
        {error && <p className="mb-3 text-sm text-cockpit-error">{error}</p>}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <select className={cockpitInputClass} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {CATEGORY_OPTIONS.map(([value, text]) => (
              <option key={value} value={value}>{text}</option>
            ))}
          </select>
          <input type="text" className={cockpitInputClass} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Désignation" />
          <input type="number" min="0" step="1" className={cockpitInputClass} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Montant" />
          <input type="date" className={cockpitInputClass} value={date} onChange={(e) => setDate(e.target.value)} />
          <select className={cockpitInputClass} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod | '')}>
            <option value="">Mode : non précisé</option>
            {PAYMENT_METHOD_OPTIONS.map(([value, text]) => (
              <option key={value} value={value}>{text}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2 mt-3">
          <CockpitButton type="button" size="sm" disabled={saving} onClick={save}>
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </CockpitButton>
          <CockpitButton type="button" size="sm" variant="ghost" onClick={onCancel}>Annuler</CockpitButton>
        </div>
      </td>
    </tr>
  );
}

/* ---------- Page ---------- */

const VendeurDepensesPage = () => {
  const { vendor } = useVendor();
  const gate = usePlanGate();
  const { expenses, isLoading, refresh } = useVendorExpenses(vendor?.id);
  const { summary, isLoading: summaryLoading, refresh: refreshSummary } = useExpenseSummary(vendor?.id);
  const [showNewModal, setShowNewModal] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>('month');
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleChange = () => {
    refresh();
    refreshSummary();
  };

  const now = new Date();
  const filtered = useMemo(() => {
    return expenses
      .filter((e) => (categoryFilter ? e.category === categoryFilter : true))
      .filter((e) => (paymentFilter ? e.payment_method === paymentFilter : true))
      .filter((e) => {
        if (periodFilter === 'all') return true;
        const d = new Date(e.date + 'T00:00:00');
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [expenses, categoryFilter, paymentFilter, periodFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Real weekly aggregation from the loaded expenses (one-off, this month) —
  // the mockup's bar chart, driven by actual data.
  const weeklyBars = useMemo(() => {
    const buckets = new Map<string, number>();
    expenses
      .filter((e) => e.recurrence === 'NONE')
      .forEach((e) => {
        const d = new Date(e.date + 'T00:00:00');
        if (d.getFullYear() !== now.getFullYear() || d.getMonth() !== now.getMonth()) return;
        const weekStart = new Date(d);
        const day = weekStart.getDay();
        weekStart.setDate(weekStart.getDate() - (day === 0 ? 6 : day - 1));
        const key = weekStart.toISOString().slice(0, 10);
        buckets.set(key, (buckets.get(key) ?? 0) + Number(e.amount));
      });
    return Array.from(buckets.entries())
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([weekStart, total], i) => ({
        label: `Sem. ${i + 1}`,
        total,
        weekStart,
      }));
  }, [expenses]); // eslint-disable-line react-hooks/exhaustive-deps

  const monthTotal = Number(summary?.month_total ?? 0);
  const donutData = (summary?.by_category ?? [])
    .map((c, i) => ({
      name: EXPENSE_CATEGORY_LABELS[c.category],
      value: Number(c.total),
      pct: monthTotal > 0 ? (Number(c.total) / monthTotal) * 100 : 0,
      accent: CATEGORY_ACCENTS[i % CATEGORY_ACCENTS.length],
    }))
    .sort((a, b) => b.value - a.value);
  const dominant = donutData.length > 0 ? donutData[0] : null;

  // Donut drawn as stacked SVG stroke arcs (matches the mockup exactly),
  // circumference for r=40 is 2*PI*40 ≈ 251.33.
  const CIRCUMFERENCE = 251.33;
  let donutOffset = 0;
  const donutArcs = donutData.map((d) => {
    const arc = { ...d, dasharray: (d.pct / 100) * CIRCUMFERENCE, offset: -donutOffset };
    donutOffset += (d.pct / 100) * CIRCUMFERENCE;
    return arc;
  });

  const peakWeek = weeklyBars.length > 0 ? [...weeklyBars].sort((a, b) => b.total - a.total)[0] : null;
  const daysElapsedThisMonth = now.getDate();
  const dailyAverage = monthTotal > 0 ? monthTotal / daysElapsedThisMonth : 0;
  const netMarginAmount = Number(summary?.net_margin_amount ?? 0);
  const coveragePct = monthTotal > 0 ? Math.max(0, Math.min(100, ((netMarginAmount + monthTotal) / monthTotal) * 100)) : 100;

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette dépense ?')) return;
    setDeletingId(id);
    try {
      await apiClient.delete(`/expenses/${id}/`);
      handleChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de supprimer cette dépense.'));
    } finally {
      setDeletingId(null);
    }
  };

  if (!vendor) return null;
  if (!vendor.my_permissions?.expenses) return <NoSectionAccess />;

  const monthLabel = now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <div className="font-cockpit-body">
      <PlanLockedBanner feature="expenses" />
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-1">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-bold uppercase text-cockpit-primary-container bg-cockpit-primary-fixed/50 px-2 py-0.5 rounded-full tracking-wider">
              Trésorerie & Marges
            </span>
            <span className="text-[11px] font-semibold text-cockpit-on-surface-variant flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              Exercice {monthLabel}
            </span>
          </div>
          <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface tracking-tight">Dépenses & Charges d&apos;exploitation</h1>
          <p className="text-sm text-cockpit-on-surface-variant mt-1 max-w-xl">
            Suivez vos sorties d&apos;argent, arbitrez vos charges fixes et mesurez la marge nette réelle de votre boutique {vendor.name}.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <CockpitButton type="button" variant="secondary" onClick={() => window.print()}>
            <Download className="w-4 h-4" />
            Rapport PDF
          </CockpitButton>
          <CockpitButton type="button" onClick={gate.withFeature('expenses', () => setShowNewModal(true))}>
            <Plus className="w-4 h-4" />
            Nouvelle dépense
          </CockpitButton>
        </div>
      </div>

      {error && (
        <p className="my-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 my-6">
        <CockpitStat
          label="Total dépenses (mois)"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : fmtFCFA(summary?.month_total ?? 0)}
          icon={<Receipt className="w-4 h-4" />}
        />
        <CockpitStat
          label="Charges fixes"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : fmtFCFA(summary?.fixed_total ?? 0)}
          icon={<Landmark className="w-4 h-4" />}
          hint="Loyer, salaires, énergie"
          progressPct={summary && Number(summary.month_total) > 0 ? (Number(summary.fixed_total) / Number(summary.month_total)) * 100 : undefined}
        />
        <CockpitStat
          label="Charges variables"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : fmtFCFA(summary?.variable_total ?? 0)}
          icon={<Zap className="w-4 h-4" />}
          hint="Fournitures, transport, autres"
          progressPct={summary && Number(summary.month_total) > 0 ? (Number(summary.variable_total) / Number(summary.month_total)) * 100 : undefined}
        />
        <CockpitStat
          label="Marge nette estimée"
          value={
            summaryLoading ? (
              <Skeleton className="h-7 w-24" />
            ) : (
              <span className={netMarginAmount >= 0 ? 'text-emerald-800' : 'text-cockpit-error'}>{fmtFCFA(summary?.net_margin_amount ?? 0)}</span>
            )
          }
          icon={summary && Number(summary.net_margin_amount) >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          hint={summary?.net_margin_pct !== null && summary?.net_margin_pct !== undefined ? `${summary.net_margin_pct}% de rentabilité` : 'Pas encore de ventes ce mois-ci'}
          badge={
            summary && Number(summary.gross_revenue) > 0 ? (
              <span className="font-cockpit-body text-xs font-semibold rounded-full px-1.5 py-0.5 text-cockpit-on-surface-variant bg-cockpit-surface-container">
                CA brut : {fmtFCFA(summary.gross_revenue)}
              </span>
            ) : undefined
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-6">
        <CockpitCard className="lg:col-span-5">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Ventilation des charges</h3>
              <p className="text-xs text-cockpit-on-surface-variant">Répartition budgétaire de la période</p>
            </div>
            <span className="text-xs font-semibold text-cockpit-on-surface-variant bg-cockpit-surface-container px-2.5 py-1 rounded-full shrink-0">
              {donutData.length} poste{donutData.length > 1 ? 's' : ''}
            </span>
          </div>
          {summaryLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : donutData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-cockpit-on-surface-variant">Aucune dépense ce mois-ci</div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row items-center justify-around gap-4 py-1">
                <div className="relative w-40 h-40 shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" fill="transparent" r="40" stroke="#f3f4f5" strokeWidth="12" />
                    {donutArcs.map((d) => (
                      <circle
                        key={d.name}
                        cx="50" cy="50" fill="transparent" r="40" strokeWidth="12"
                        stroke={d.accent.dot}
                        strokeDasharray={`${d.dasharray} ${CIRCUMFERENCE}`}
                        strokeDashoffset={d.offset}
                      />
                    ))}
                  </svg>
                  {dominant && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-[9px] font-bold uppercase text-cockpit-on-surface-variant/70">Dominante</span>
                      <span className="text-sm font-bold text-cockpit-primary-container text-center leading-tight px-2">
                        {dominant.name} {dominant.pct.toFixed(0)}%
                      </span>
                    </div>
                  )}
                </div>
                <div className="space-y-2.5 w-full sm:w-auto min-w-0">
                  {donutData.map((d) => (
                    <div key={d.name} className="flex items-center justify-between sm:justify-start gap-4">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-3 w-3 rounded-full shrink-0" style={{ background: d.accent.dot }} />
                        <span className="text-sm text-cockpit-on-surface font-medium truncate">{d.name}</span>
                      </div>
                      <span className="text-xs text-cockpit-on-surface-variant font-semibold shrink-0">
                        {d.pct.toFixed(0)}% ({fmtFCFA(d.value)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              {dominant && dominant.pct < 45 && (
                <div className="mt-4 p-2.5 bg-cockpit-surface-container rounded-lg flex items-center justify-between text-cockpit-on-surface-variant gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lightbulb className="w-4 h-4 text-cockpit-primary-container shrink-0" />
                    <span className="text-xs truncate">Poids de « {dominant.name} » maîtrisé : conforme au ratio &lt; 45%</span>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-cockpit-primary-container shrink-0">Optimal</span>
                </div>
              )}
            </>
          )}
        </CockpitCard>

        <CockpitCard className="lg:col-span-7">
          <div className="mb-4">
            <h3 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Évolution hebdomadaire des décaissements</h3>
            <p className="text-xs text-cockpit-on-surface-variant">Dépenses ponctuelles par semaine, ce mois-ci</p>
          </div>
          {isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : weeklyBars.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-sm text-cockpit-on-surface-variant">Aucune dépense ponctuelle ce mois-ci</div>
          ) : (
            <>
              <div className="h-44 w-full flex items-end justify-between gap-3 px-2 pt-4">
                {weeklyBars.map((w) => {
                  const maxTotal = Math.max(...weeklyBars.map((b) => b.total), 1);
                  const heightPct = Math.max(6, (w.total / maxTotal) * 100);
                  return (
                    <div key={w.weekStart} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                      <span className="text-xs font-semibold text-cockpit-on-surface">{fmtFCFA(w.total)}</span>
                      <div className="w-full bg-cockpit-surface-container rounded-t-lg overflow-hidden flex flex-col justify-end h-32">
                        <div className="w-full bg-cockpit-primary-container rounded-t-lg" style={{ height: `${heightPct}%` }} />
                      </div>
                      <span className="text-xs text-cockpit-on-surface-variant">{w.label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2">
                <div className="p-2.5 rounded-lg bg-cockpit-surface-container flex flex-col">
                  <span className="text-[10px] font-bold uppercase text-cockpit-on-surface-variant/70">Pic de décaissement</span>
                  <span className="text-sm text-cockpit-on-surface font-bold truncate">{peakWeek?.label ?? '—'}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cockpit-surface-container flex flex-col">
                  <span className="text-[10px] font-bold uppercase text-cockpit-on-surface-variant/70">Moyenne quotidienne</span>
                  <span className="text-sm text-cockpit-on-surface font-bold truncate">{fmtFCFA(dailyAverage)} / jour</span>
                </div>
                <div className="p-2.5 rounded-lg bg-cockpit-surface-container flex flex-col">
                  <span className="text-[10px] font-bold uppercase text-cockpit-on-surface-variant/70">Solde prévisionnel</span>
                  <span className="text-sm text-cockpit-primary-container font-bold truncate">Couvert à {coveragePct.toFixed(0)}%</span>
                </div>
              </div>
            </>
          )}
        </CockpitCard>
      </div>

      <CockpitCard className="mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Journal des dépenses</h3>
            <p className="text-xs text-cockpit-on-surface-variant">Tous les règlements comptabilisés, récurrents et ponctuels</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={categoryFilter}
              onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
              className={cockpitSelectClass}
              wrapperClassName="w-44"
            >
              <option value="">Toutes catégories</option>
              {CATEGORY_OPTIONS.map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </Select>
            <Select
              value={paymentFilter}
              onChange={(e) => { setPaymentFilter(e.target.value); setPage(1); }}
              className={cockpitSelectClass}
              wrapperClassName="w-48"
            >
              <option value="">Tous modes (Wave, OM, Cash...)</option>
              {PAYMENT_METHOD_OPTIONS.map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </Select>
            <Select
              value={periodFilter}
              onChange={(e) => { setPeriodFilter(e.target.value as 'month' | 'all'); setPage(1); }}
              className={cockpitSelectClass}
              wrapperClassName="w-40"
            >
              <option value="month">Ce mois-ci</option>
              <option value="all">Tout l&apos;historique</option>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
          </div>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-cockpit-on-surface-variant py-8 text-center">Aucune dépense ne correspond à ces filtres.</p>
        ) : (
          <>
            {/* Mobile — card list, one expense per card */}
            <div className="sm:hidden space-y-2">
              {pageItems.map((item) => {
                const accent = CATEGORY_ACCENTS[CATEGORY_OPTIONS.findIndex(([v]) => v === item.category) % CATEGORY_ACCENTS.length];
                const CategoryIcon = accent.icon;
                const payment = PAYMENT_METHOD_STYLE[item.payment_method];
                const PaymentIcon = payment.icon;
                return (
                  <div key={item.pkId} className="bg-cockpit-surface-lowest rounded-xl p-3 shadow-sm flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${accent.iconBg} ${accent.iconText}`}>
                        <CategoryIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-cockpit-on-surface truncate">{item.label}</p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-cockpit-on-surface-variant">
                          <span className={`flex items-center gap-0.5 ${payment.className}`}>
                            <PaymentIcon className="w-3 h-3" />
                            {item.payment_method ? EXPENSE_PAYMENT_METHOD_LABELS[item.payment_method] : '—'}
                          </span>
                          <span className="text-cockpit-outline-variant font-bold">•</span>
                          <span>{new Date(item.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0 ml-2">
                      <span className="text-sm font-bold text-cockpit-on-surface whitespace-nowrap">-{fmtFCFA(item.amount)}</span>
                      <button
                        type="button"
                        onClick={() => setEditingId(item.pkId)}
                        className="text-[11px] font-semibold text-cockpit-primary-container mt-0.5"
                      >
                        Modifier
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead>
                  <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                    <th className="px-3 py-3">Désignation de la dépense</th>
                    <th className="px-3 py-3">Poste budgétaire</th>
                    <th className="px-3 py-3">Récurrence</th>
                    <th className="px-3 py-3">Mode de règlement</th>
                    <th className="px-3 py-3">Date valeur</th>
                    <th className="px-3 py-3 text-right">Montant</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cockpit-outline-variant/20">
                  {pageItems.map((item) => {
                    const accent = CATEGORY_ACCENTS[CATEGORY_OPTIONS.findIndex(([v]) => v === item.category) % CATEGORY_ACCENTS.length];
                    const CategoryIcon = accent.icon;
                    const payment = PAYMENT_METHOD_STYLE[item.payment_method];
                    const PaymentIcon = payment.icon;
                    return editingId === item.pkId ? (
                      <EditExpenseRow
                        key={item.pkId}
                        item={item}
                        onCancel={() => setEditingId(null)}
                        onSaved={() => { setEditingId(null); handleChange(); }}
                      />
                    ) : (
                      <tr key={item.pkId} className="hover:bg-cockpit-surface-low/70 transition-colors">
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${accent.iconBg} ${accent.iconText}`}>
                              <CategoryIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-cockpit-on-surface truncate max-w-[220px]">{item.label}</p>
                              {item.staff_member_name && <p className="text-xs text-cockpit-on-surface-variant truncate">{item.staff_member_name}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-cockpit-on-surface-variant whitespace-nowrap">{EXPENSE_CATEGORY_LABELS[item.category]}</td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <span className="text-xs font-semibold px-2 py-1 rounded-full bg-cockpit-surface-container text-cockpit-on-surface-variant">
                            {EXPENSE_RECURRENCE_LABELS[item.recurrence]}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <div className={`flex items-center gap-1.5 text-sm ${payment.className}`}>
                            <PaymentIcon className="w-4 h-4" />
                            {item.payment_method ? EXPENSE_PAYMENT_METHOD_LABELS[item.payment_method] : '—'}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-cockpit-on-surface-variant whitespace-nowrap">
                          {new Date(item.date + 'T00:00:00').toLocaleDateString('fr-FR')}
                        </td>
                        <td className="px-3 py-3.5 text-right font-bold text-cockpit-on-surface whitespace-nowrap">{fmtFCFA(item.amount)}</td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingId(item.pkId)}
                              aria-label="Modifier"
                              className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item.pkId)}
                              disabled={deletingId === item.pkId}
                              aria-label="Supprimer"
                              className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4">
              <p className="text-sm text-cockpit-on-surface-variant">
                Affichage de {(page - 1) * PAGE_SIZE + 1} à {(page - 1) * PAGE_SIZE + pageItems.length} sur {filtered.length} dépense{filtered.length > 1 ? 's' : ''}
              </p>
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-1.5 rounded-lg bg-cockpit-surface-container hover:bg-cockpit-surface-high text-cockpit-on-surface-variant disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={`min-w-8 h-8 px-2 rounded-lg text-sm font-medium transition-colors ${
                        p === page ? 'bg-cockpit-primary-container text-white' : 'hover:bg-cockpit-surface-container text-cockpit-on-surface'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-1.5 rounded-lg bg-cockpit-surface-container hover:bg-cockpit-surface-high text-cockpit-on-surface-variant disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </CockpitCard>

      <div className="mb-6">
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-3">Salaires de l&apos;équipe</h2>
        <CockpitCard>
          <VendorExpenseSalariesTab vendorId={vendor.id} onChange={handleChange} />
        </CockpitCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-4 rounded-xl shadow-sm flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cockpit-primary-fixed flex items-center justify-center text-cockpit-primary-container shrink-0">
            <Banknote className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-cockpit-on-surface">Rapprochement Wave</h4>
            <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
              Le rapprochement automatique de vos dépenses réglées par Wave n&apos;est pas encore disponible — enregistrez-les manuellement pour l&apos;instant.
            </p>
          </div>
        </div>
        <div className="bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-4 rounded-xl shadow-sm flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cockpit-secondary-container flex items-center justify-center text-cockpit-secondary shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-cockpit-on-surface">Seuil de rentabilité</h4>
            <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
              Le calcul automatique du point mort arrive bientôt — la carte Marge nette ci-dessus reflète déjà votre rentabilité réelle du mois.
            </p>
          </div>
        </div>
        <div className="bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-4 rounded-xl shadow-sm flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cockpit-tertiary-container/20 flex items-center justify-center text-cockpit-tertiary shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-cockpit-on-surface">Archivage des justificatifs</h4>
            <p className="text-xs text-cockpit-on-surface-variant mt-0.5">
              L&apos;ajout de photos de factures/reçus n&apos;est pas encore disponible — notez les références utiles dans le champ Note.
            </p>
          </div>
        </div>
      </div>

      {showNewModal && (
        <NewExpenseModal
          vendorId={vendor.id}
          onClose={() => setShowNewModal(false)}
          onSaved={handleChange}
        />
      )}
    </div>
  );
};

export default VendeurDepensesPage;
