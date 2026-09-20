'use client';

import { useState } from 'react';
import { CheckCircle2, Pencil, X } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import { useVendorStaff, type VendorStaffMember } from '@/src/hooks/useVendorStaff';
import { useSalarySummary } from '@/src/hooks/useVendorExpenses';

interface VendorExpenseSalariesTabProps {
  vendorId: string;
  onChange: () => void;
}

function formatFCFA(amount: string | number) {
  return `${Math.round(Number(amount)).toLocaleString('fr-FR')} FCFA`;
}

const VendorExpenseSalariesTab = ({ vendorId, onChange }: VendorExpenseSalariesTabProps) => {
  const { staff, isLoading: staffLoading, refresh: refreshStaff } = useVendorStaff();
  const { salaries, isLoading: salariesLoading, refresh: refreshSalaries } = useSalarySummary(vendorId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [salaryInput, setSalaryInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = () => {
    refreshStaff();
    refreshSalaries();
    onChange();
  };

  const startEdit = (member: VendorStaffMember) => {
    setEditingId(member.id);
    setSalaryInput(member.monthly_salary ?? '');
    setError(null);
  };

  const saveSalary = async (memberId: string) => {
    setSaving(true);
    setError(null);
    try {
      await apiClient.patch(`/vendors/staff/${memberId}/`, {
        monthly_salary: salaryInput === '' ? null : salaryInput,
      });
      setEditingId(null);
      refreshAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de modifier ce salaire.'));
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (staffId: string) => {
    setPayingId(staffId);
    setError(null);
    try {
      await apiClient.post('/expenses/pay_salary/', { vendor: vendorId, staff_id: staffId });
      refreshAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible d\'enregistrer ce paiement.'));
    } finally {
      setPayingId(null);
    }
  };

  if (staffLoading || salariesLoading) {
    return <p className="text-sm text-body">Chargement...</p>;
  }

  const rowsByStaffId = new Map((salaries?.rows ?? []).map((r) => [r.staff_id, r]));

  return (
    <div>
      {error && (
        <p className="mb-3 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      {salaries && salaries.rows.length > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-5">
          <div className="border border-[#e0e0e0] rounded-[5px] p-3">
            <p className="text-xs text-body mb-1">Attendu ce mois</p>
            <p className="text-lg font-bold text-foreground">{formatFCFA(salaries.expected_total)}</p>
          </div>
          <div className="border border-[#e0e0e0] rounded-[5px] p-3">
            <p className="text-xs text-body mb-1">Déjà payé</p>
            <p className="text-lg font-bold text-foreground">{formatFCFA(salaries.paid_total)}</p>
          </div>
          <div className="border border-[#e0e0e0] rounded-[5px] p-3">
            <p className="text-xs text-body mb-1">Reste à payer</p>
            <p className={`text-lg font-bold ${Number(salaries.due_total) > 0 ? 'text-discount' : 'text-foreground'}`}>
              {formatFCFA(salaries.due_total)}
            </p>
          </div>
        </div>
      )}

      <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0]">
        {staff.map((member) => {
          const row = rowsByStaffId.get(member.id);
          const name = `${member.first_name} ${member.last_name}`.trim() || member.phone;
          const isEditing = editingId === member.id;

          return (
            <div key={member.id} className="p-3">
              {isEditing ? (
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-foreground flex-1 truncate">{name}</p>
                  <input
                    type="number" min="0" step="1" autoFocus
                    placeholder="Salaire mensuel"
                    className={`${inputClass} w-40`}
                    value={salaryInput}
                    onChange={(e) => setSalaryInput(e.target.value)}
                  />
                  <button
                    type="button" disabled={saving}
                    onClick={() => saveSalary(member.id)}
                    className="h-9 px-3 text-sm font-semibold text-white bg-primary rounded-[3px] hover:opacity-90 transition-opacity disabled:opacity-50"
                  >
                    {saving ? '...' : 'OK'}
                  </button>
                  <button
                    type="button" onClick={() => setEditingId(null)}
                    className="h-9 px-2 text-body hover:text-foreground transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground truncate">{name}</p>
                    {member.monthly_salary ? (
                      <p className="text-xs text-body">{formatFCFA(member.monthly_salary)} / mois</p>
                    ) : (
                      <p className="text-xs text-body">Aucun salaire défini</p>
                    )}
                  </div>

                  {row?.paid_this_month ? (
                    <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#2a7a25] bg-[#e6f7e6] rounded-full px-2.5 py-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Payé{row.paid_date ? ` le ${new Date(row.paid_date + 'T00:00:00').toLocaleDateString('fr-FR')}` : ''}
                    </span>
                  ) : member.monthly_salary ? (
                    <button
                      type="button"
                      disabled={payingId === member.id}
                      onClick={() => handlePay(member.id)}
                      className="shrink-0 text-xs font-semibold text-white bg-primary rounded-full px-3 py-1.5 hover:opacity-90 transition-opacity disabled:opacity-50"
                    >
                      {payingId === member.id ? 'Enregistrement...' : 'Marquer payé'}
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => startEdit(member)}
                    aria-label="Modifier le salaire"
                    className="shrink-0 text-body hover:text-primary transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {staff.length === 0 && (
        <p className="text-sm text-body">Aucun membre d&apos;équipe pour l&apos;instant.</p>
      )}
    </div>
  );
};

export default VendorExpenseSalariesTab;
