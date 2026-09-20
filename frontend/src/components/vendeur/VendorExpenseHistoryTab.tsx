'use client';

import { useMemo, useState } from 'react';
import { Pencil, Trash2, X } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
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
    <div>
      {error && (
        <p className="mb-3 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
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
                period === opt.value ? 'bg-primary text-white' : 'bg-[#f0f0f0] text-body hover:bg-[#e6e6e6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-sm text-body">
          Total : <span className="font-semibold text-foreground">{formatFCFA(periodTotal)}</span>
        </p>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-body">Aucune dépense sur cette période.</p>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0]">
          {filtered.map((item) =>
            editingId === item.pkId ? (
              <div key={item.pkId} className="p-3 space-y-3 bg-[#fafafa]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Catégorie</label>
                    <select
                      className={inputClass} value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                    >
                      {CATEGORY_OPTIONS.map(([value, text]) => (
                        <option key={value} value={value}>{text}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Montant (FCFA)</label>
                    <input
                      type="number" min="0" step="1"
                      className={inputClass} value={editAmount}
                      onChange={(e) => setEditAmount(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Description</label>
                  <input
                    type="text" className={inputClass} value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelClass}>Date</label>
                  <input
                    type="date" className={inputClass} value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button" disabled={saving}
                    onClick={() => saveEdit(item.pkId)}
                    className="flex-1 h-9 text-sm font-semibold text-white bg-primary rounded-[3px] hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {saving ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                  <button
                    type="button" onClick={cancelEdit}
                    className="h-9 px-4 text-sm font-medium text-body hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div key={item.pkId} className="p-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{item.label}</p>
                  <p className="text-xs text-body">
                    {EXPENSE_CATEGORY_LABELS[item.category]} · {new Date(item.date + 'T00:00:00').toLocaleDateString('fr-FR')}
                    {item.staff_member_name && ` · ${item.staff_member_name}`}
                    {item.generated_from && ' · récurrente'}
                  </p>
                </div>
                <span className="text-sm font-semibold text-foreground shrink-0">{formatFCFA(item.amount)}</span>
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  aria-label="Modifier"
                  className="shrink-0 text-body hover:text-primary transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.pkId)}
                  disabled={deletingId === item.pkId}
                  aria-label="Supprimer"
                  className="shrink-0 text-body hover:text-discount transition-colors disabled:opacity-50"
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
