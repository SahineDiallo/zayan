'use client';

import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import {
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_RECURRENCE_LABELS,
  type ExpenseCategory,
  type ExpenseRecurrence,
  type VendorExpense,
} from '@/src/hooks/useVendorExpenses';

interface VendorExpenseManagerProps {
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

const VendorExpenseManager = ({ vendorId, expenses, onChange }: VendorExpenseManagerProps) => {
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
  const oneOffEntries = expenses.filter((e) => e.recurrence === 'NONE');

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
    <div>
      {error && (
        <p className="mb-3 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-4 mb-4">
        <h3 className="text-sm font-semibold text-foreground">Nouvelle dépense</h3>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showForm ? 'Annuler' : 'Ajouter une dépense'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="border border-[#e0e0e0] rounded-[5px] p-4 mb-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Catégorie</label>
              <select className={inputClass} value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                {CATEGORY_OPTIONS.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Montant (FCFA)</label>
              <input
                type="number" min="0" step="1" required
                className={inputClass} value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Description</label>
            <input
              type="text" required placeholder="Ex: Loyer boutique, Salaire Fatou"
              className={inputClass} value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Date</label>
              <input
                type="date" required
                className={inputClass} value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass}>Répétition</label>
              <select className={inputClass} value={recurrence} onChange={(e) => setRecurrence(e.target.value as ExpenseRecurrence)}>
                {RECURRENCE_OPTIONS.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelClass}>Note (optionnel)</label>
            <input type="text" className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <button
            type="submit" disabled={saving}
            className="w-full h-9 text-sm font-semibold text-white bg-primary rounded-[3px] hover:opacity-90 transition-opacity disabled:opacity-50"
          >
            {saving ? 'Ajout...' : 'Ajouter'}
          </button>
        </form>
      )}

      {recurringTemplates.length > 0 && (
        <>
        <h3 className="text-sm font-semibold text-foreground mb-3">Dépenses récurrentes</h3>
        <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0] mb-6">
          {recurringTemplates.map((item) => (
            <div key={item.pkId} className="p-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{item.label}</p>
                <p className="text-xs text-body">
                  {EXPENSE_CATEGORY_LABELS[item.category]} · {EXPENSE_RECURRENCE_LABELS[item.recurrence]}
                  {item.next_due_date && ` · prochaine: ${new Date(item.next_due_date).toLocaleDateString('fr-FR')}`}
                </p>
              </div>
              <span className="text-sm font-semibold text-foreground shrink-0">{formatFCFA(item.amount)}</span>
              <button
                type="button"
                onClick={() => toggleActive(item)}
                className={`shrink-0 text-xs font-semibold px-2 py-1 rounded ${
                  item.is_active ? 'bg-primary/10 text-primary' : 'bg-[#f0f0f0] text-body'
                }`}
              >
                {item.is_active ? 'Active' : 'Arrêtée'}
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
          ))}
        </div>
        </>
      )}

      <h3 className="text-sm font-semibold text-foreground mb-3">Historique</h3>
      {oneOffEntries.length === 0 ? (
        <p className="text-sm text-body">Aucune dépense enregistrée pour le moment.</p>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0]">
          {oneOffEntries.map((item) => (
            <div key={item.pkId} className="p-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">{item.label}</p>
                <p className="text-xs text-body">
                  {EXPENSE_CATEGORY_LABELS[item.category]} · {new Date(item.date).toLocaleDateString('fr-FR')}
                  {item.staff_member_name && ` · ${item.staff_member_name}`}
                </p>
              </div>
              <span className="text-sm font-semibold text-foreground shrink-0">{formatFCFA(item.amount)}</span>
              {!item.generated_from && (
                <button
                  type="button"
                  onClick={() => handleDelete(item.pkId)}
                  disabled={deletingId === item.pkId}
                  aria-label="Supprimer"
                  className="shrink-0 text-body hover:text-discount transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default VendorExpenseManager;
