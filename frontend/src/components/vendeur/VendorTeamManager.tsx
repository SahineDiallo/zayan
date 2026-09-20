'use client';

import { useState } from 'react';
import { Check, Copy, Trash2, UserPlus } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import { useSession } from '@/src/hooks/useSession';
import type { VendorStaffMember } from '@/src/hooks/useVendorStaff';

interface VendorTeamManagerProps {
  vendorId: string;
  staff: VendorStaffMember[];
  onChange: () => void;
}

const MAX_STAFF = 3;

const PERMISSION_FIELDS: { key: 'can_manage_products' | 'can_manage_orders' | 'can_manage_storefront' | 'can_manage_settings' | 'can_use_pos' | 'can_manage_expenses'; label: string }[] = [
  { key: 'can_manage_products', label: 'Produits & Inventaire' },
  { key: 'can_manage_orders', label: 'Commandes' },
  { key: 'can_manage_storefront', label: 'Ma boutique' },
  { key: 'can_manage_settings', label: 'Paramètres' },
  { key: 'can_use_pos', label: 'Caisse' },
  { key: 'can_manage_expenses', label: 'Dépenses' },
];

const VendorTeamManager = ({ vendorId, staff, onChange }: VendorTeamManagerProps) => {
  const { user } = useSession();
  const [phone, setPhone] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<{ phone: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const ownerRow = staff.find((s) => s.role === 'OWNER');
  const isOwner = ownerRow?.user_id === user?.id;
  const atLimit = staff.length >= MAX_STAFF;

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInviting(true);
    try {
      const result = await apiClient.post<VendorStaffMember & { temporary_password?: string }>(
        '/vendors/staff/',
        { vendor: vendorId, phone, first_name: firstName, last_name: lastName }
      );
      if (result.temporary_password) {
        setTempPassword({ phone, password: result.temporary_password });
      }
      setPhone('');
      setFirstName('');
      setLastName('');
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'ajouter ce membre."));
    } finally {
      setInviting(false);
    }
  };

  const handleRemove = async (member: VendorStaffMember) => {
    const isSelf = member.user_id === user?.id;
    if (!confirm(isSelf ? 'Quitter cette équipe ?' : `Retirer ${member.first_name || member.phone} de l'équipe ?`)) return;
    setError(null);
    setRemovingId(member.id);
    try {
      await apiClient.delete(`/vendors/staff/${member.id}/`);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de retirer ce membre.'));
    } finally {
      setRemovingId(null);
    }
  };

  const handleTogglePermission = async (
    member: VendorStaffMember,
    field: (typeof PERMISSION_FIELDS)[number]['key'],
    checked: boolean
  ) => {
    setError(null);
    try {
      await apiClient.patch(`/vendors/staff/${member.id}/`, { [field]: checked });
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de modifier les permissions.'));
    }
  };

  const handleCopy = async () => {
    if (!tempPassword) return;
    await navigator.clipboard.writeText(tempPassword.password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <label className={labelClass}>
        Membres <span className="text-body font-normal">({staff.length}/{MAX_STAFF})</span>
      </label>

      {error && (
        <p className="mb-3 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      {tempPassword && (
        <div className="mb-3 border border-primary/30 bg-primary/5 rounded-[3px] px-3 py-3">
          <p className="text-sm text-foreground mb-2">
            Compte créé pour <strong>{tempPassword.phone}</strong>. Partagez ce mot de passe temporaire — il ne sera plus affiché :
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm font-mono bg-white border border-[#e0e0e0] rounded-[3px] px-2.5 py-1.5">
              {tempPassword.password}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setTempPassword(null)}
            className="mt-2 text-xs text-body hover:text-foreground transition-colors"
          >
            Fermer
          </button>
        </div>
      )}

      <div className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0] mb-3">
        {staff.map((member) => {
          const isSelf = member.user_id === user?.id;
          const isSoleOwner = member.role === 'OWNER' && staff.filter((s) => s.role === 'OWNER').length === 1;
          const canRemove = !isSoleOwner && (isSelf || isOwner);
          return (
            <div key={member.id} className="p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">
                    {member.first_name || member.last_name ? `${member.first_name} ${member.last_name}`.trim() : member.phone}
                  </p>
                  <p className="text-xs text-body">{member.phone}</p>
                </div>
                <span
                  className={`text-xs font-semibold px-2 py-1 rounded shrink-0 ${
                    member.role === 'OWNER' ? 'bg-primary/10 text-primary' : 'bg-[#f0f0f0] text-body'
                  }`}
                >
                  {member.role === 'OWNER' ? 'Propriétaire' : 'Employé'}
                </span>
                {canRemove && (
                  <button
                    type="button"
                    onClick={() => handleRemove(member)}
                    disabled={removingId === member.id}
                    aria-label="Retirer"
                    className="shrink-0 text-body hover:text-discount transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {isOwner && member.role !== 'OWNER' && (
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2.5 pt-2.5 border-t border-[#f0f0f0]">
                  {PERMISSION_FIELDS.map((field) => (
                    <label key={field.key} className="flex items-center gap-1.5 text-xs text-body cursor-pointer">
                      <input
                        type="checkbox"
                        checked={member[field.key]}
                        onChange={(e) => handleTogglePermission(member, field.key, e.target.checked)}
                        className="w-3.5 h-3.5 accent-black"
                      />
                      {field.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {atLimit ? (
        <p className="text-sm text-body">
          Maximum {MAX_STAFF} membres atteint — retirez un membre pour en ajouter un nouveau.
        </p>
      ) : (
        <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Téléphone (ex: 771234567)"
            className={`${inputClass} sm:flex-1`}
          />
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Prénom (optionnel)"
            className={`${inputClass} sm:w-40`}
          />
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Nom (optionnel)"
            className={`${inputClass} sm:w-40`}
          />
          <button
            type="submit"
            disabled={inviting}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-4 py-2 rounded-[3px] disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" />
            Ajouter
          </button>
        </form>
      )}
    </div>
  );
};

export default VendorTeamManager;
