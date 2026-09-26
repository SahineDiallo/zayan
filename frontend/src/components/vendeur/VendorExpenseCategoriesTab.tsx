'use client';

import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_RECURRENCE_LABELS,
  type ExpenseCategory,
  type ExpenseRecurrence,
  type VendorExpense,
} from '@/src/hooks/useVendorExpenses';

interface VendorExpenseCategoriesTabProps {
  vendorId: string;
  expenses: VendorExpense[];
  onChange: () => void;
}

const CATEGORY_OPTIONS = Object.entries(EXPENSE_CATEGORY_LABELS) as [ExpenseCategory, string][];
const RECURRENCE_OPTIONS = Object.entries(EXPENSE_RECURRENCE_LABELS) as [ExpenseRecurrence, string][];

const todayISO = () => new Date().toISOString().slice(0, 10);

function formatFCFA(amount: string | number) {
  return `${Math.round(Number(amount)).toLocaleString('fr-FR')} FCFA`;
}

const VendorExpenseCategoriesTab = ({ vendorId, expenses, onChange }: VendorExpenseCategoriesTabProps) => {
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('RENT');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [recurrence, setRecurrence] = useState<ExpenseRecurrence>('NONE');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const recurringTemplates = expenses.filter((e) => e.recurrence !== 'NONE');

  const resetForm = () => {
    setCategory('RENT');
    setLabel('');
    setAmount('');
    setDate(todayISO());
    setRecurrence('NONE');
    setNotes('');
  };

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
        notes,
      });
      resetForm();
      setShowForm(false);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'ajouter cette dépense."));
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

  const toggleActive = async (item: VendorExpense) => {
    try {
      await apiClient.patch(`/expenses/${item.pkId}/`, { is_active: !item.is_active });
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de modifier cette récurrence.'));
    }
  };

  return (
    <div className="font-cockpit-body">
      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-4 mb-4">
        <h3 className="text-sm font-bold text-cockpit-on-surface">Nouvelle dépense</h3>
        <CockpitButton type="button" variant="ghost" size="sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Annuler' : 'Ajouter une dépense'}
        </CockpitButton>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-lg border border-cockpit-outline-variant/40 p-4 mb-5 space-y-3">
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
              <input
                type="number" min="0" step="1" required
                className={cockpitInputClass} value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className={cockpitLabelClass}>Description</label>
            <input
              type="text" required placeholder="Ex: Loyer boutique, Salaire Fatou"
              className={cockpitInputClass} value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={cockpitLabelClass}>Date</label>
              <input
                type="date" required
                className={cockpitInputClass} value={date}
                onChange={(e) => setDate(e.target.value)}
              />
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
            <label className={cockpitLabelClass}>Note (optionnel)</label>
            <input type="text" className={cockpitInputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <CockpitButton type="submit" disabled={saving} className="w-full">
            {saving ? 'Ajout...' : 'Ajouter'}
          </CockpitButton>
        </form>
      )}

      <h3 className="text-sm font-bold text-cockpit-on-surface mb-3">Dépenses récurrentes</h3>
      {recurringTemplates.length === 0 ? (
        <p className="text-sm text-cockpit-on-surface-variant">
          Aucune dépense récurrente configurée. Créez-en une ci-dessus (loyer, électricité, salaires...) pour que Zayan l&apos;ajoute automatiquement chaque période.
        </p>
      ) : (
        <div className="rounded-lg border border-cockpit-outline-variant/40 divide-y divide-cockpit-outline-variant/20">
          {recurringTemplates.map((item) => (
            <div key={item.pkId} className="p-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-cockpit-on-surface truncate">{item.label}</p>
                <p className="text-xs text-cockpit-on-surface-variant">
                  {EXPENSE_CATEGORY_LABELS[item.category]} · {EXPENSE_RECURRENCE_LABELS[item.recurrence]}
                  {item.next_due_date && ` · prochaine: ${new Date(item.next_due_date).toLocaleDateString('fr-FR')}`}
                </p>
              </div>
              <span className="text-sm font-semibold text-cockpit-on-surface shrink-0">{formatFCFA(item.amount)}</span>
              <button
                type="button"
                onClick={() => toggleActive(item)}
                className={`shrink-0 text-xs font-semibold px-2 py-1 rounded ${
                  item.is_active ? 'bg-cockpit-primary-fixed/60 text-cockpit-primary' : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                }`}
              >
                {item.is_active ? 'Active' : 'Arrêtée'}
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
          ))}
        </div>
      )}
    </div>
  );
};

export default VendorExpenseCategoriesTab;
