'use client';

import { useMemo, useState } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type VendorExpense,
} from '@/src/hooks/useVendorExpenses';

interface VendorExpenseHistoryTabProps {
  expenses: VendorExpense[];
  onChange: () => void;
}

type PeriodFilter = 'day' | 'week' | 'month' | 'all';

const CATEGORY_OPTIONS = Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][];

const PERIOD_OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: 'day', label: "Aujourd'hui" },
  { value: 'week', label: 'Cette semaine' },
  { value: 'month', label: 'Ce mois-ci' },
  { value: 'all', label: 'Tout' },
];

function formatFCFA(amount: string | number) {
  return `${Math.round(Number(amount)).toLocaleString('fr-FR')} FCFA`;
}

function startOfWeek(d: Date) {
  const date = new Date(d);
  const day = date.getDay(); // 0 = Sunday
  const diff = day === 0 ? 6 : day - 1; // Monday-start week
  date.setDate(date.getDate() - diff);
  date.setHours(0, 0, 0, 0);
  return date;
}

function isInPeriod(dateStr: string, period: PeriodFilter) {
  if (period === 'all') return true;
  const d = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  if (period === 'day') {
    return d.toDateString() === now.toDateString();
  }
  if (period === 'week') {
    const weekStart = startOfWeek(now);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);
    return d >= weekStart && d < weekEnd;
  }
  // month
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

const VendorExpenseHistoryTab = ({ expenses, onChange }: VendorExpenseHistoryTabProps) => {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('OTHER');
  const [editLabel, setEditLabel] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editDate, setEditDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const entries = expenses.filter((e) => e.recurrence === 'NONE');
  const filtered = useMemo(
    () => entries.filter((e) => isInPeriod(e.date, period)).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [entries, period]
  );
  const periodTotal = filtered.reduce((sum, e) => sum + Number(e.amount), 0);

  const startEdit = (item: VendorExpense) => {
    setEditingId(item.pkId);
    setEditCategory(item.category);
    setEditLabel(item.label);
    setEditAmount(String(item.amount));
    setEditDate(item.date);
    setError(null);
  };

  const cancelEdit = () => setEditingId(null);

  const saveEdit = async (id: string) => {
    setError(null);
    setSaving(true);
    try {
      await apiClient.patch(`/expenses/${id}/`, {
        category: editCategory,
        label: editLabel,
        amount: editAmount,
        date: editDate,
      });
      setEditingId(null);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de modifier cette dépense.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await apiClient.delete(`/expenses/${id}/`);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de supprimer cette dépense.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="font-cockpit-body">
      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-4 mb-4 flex-wrap">
        <div className="flex gap-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriod(opt.value)}
              className={`text-xs font-semibold px-3 py-1.5 rounded-full transition-colors ${
                period === opt.value ? 'bg-cockpit-primary-container text-white' : 'bg-cockpit-surface-container text-cockpit-on-surface-variant hover:bg-cockpit-surface-high'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-cockpit-on-surface-variant">
          Total : <span className="font-semibold text-cockpit-on-surface">{formatFCFA(periodTotal)}</span>
        </p>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-cockpit-on-surface-variant">Aucune dépense sur cette période.</p>
      ) : (
        <div className="border border-cockpit-outline-variant/40 rounded-lg divide-y divide-cockpit-outline-variant/20">
          {filtered.map((item) =>
            editingId === item.pkId ? (
              <div key={item.pkId} className="p-3 space-y-3 bg-cockpit-surface-low">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={cockpitLabelClass}>Catégorie</label>
                    <select
                      className={cockpitInputClass} value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                    >
                      {CATEGORY_OPTIONS.map(([value, text]) => (
                        <option key={value} value={value}>{text}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={cockpitLabelClass}>Montant (FCFA)</label>
                    <input
                      type="number" min="0" step="1"
                      className={cockpitInputClass} value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className={cockpitLabelClass}>Description</label>
                  <input
                    type="text" className={cockpitInputClass} value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                  />
                </div>
                <div>
                  <label className={cockpitLabelClass}>Date</label>
                  <input
                    type="date" className={cockpitInputClass} value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button" disabled={saving}
                    onClick={() => saveEdit(item.pkId)}
                    className="flex-1 h-9 text-sm font-semibold text-white bg-cockpit-primary-container rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {saving ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                  <button
                    type="button" onClick={cancelEdit}
                    className="h-9 px-4 text-sm font-medium text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div key={item.pkId} className="p-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-cockpit-on-surface truncate">{item.label}</p>
                  <p className="text-xs text-cockpit-on-surface-variant">
                    {EXPENSE_CATEGORY_LABELS[item.category]} · {new Date(item.date + 'T00:00:00').toLocaleDateString('fr-FR')}
                    {item.staff_member_name && ` · ${item.staff_member_name}`}
                    {item.generated_from && ' · récurrente'}
                  </p>
                </div>
                <span className="text-sm font-semibold text-cockpit-on-surface shrink-0">{formatFCFA(item.amount)}</span>
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  aria-label="Modifier"
                  className="shrink-0 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.pkId)}
                  disabled={deletingId === item.pkId}
                  aria-label="Supprimer"
                  className="shrink-0 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};

export default VendorExpenseHistoryTab;
