'use client';

import { useState } from 'react';
import { Check, Copy, Trash2, UserPlus } from 'lucide-react';
import { ApiError, apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { useSession } from '@/src/hooks/useSession';
import { usePlans } from '@/src/hooks/usePlans';
import { useVendor } from '@/src/hooks/useVendor';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { isPlanLimitBody, limitBody, openPlanPrompt } from '@/src/lib/planLimits';
import type { VendorStaffMember } from '@/src/hooks/useVendorStaff';
import { APP_SUBDOMAIN_ENABLED, appUrl } from '@/src/lib/shopUrl';

interface VendorTeamManagerProps {
  vendorId: string;
  staff: VendorStaffMember[];
  onChange: () => void;
}

// Refus de l'offre : le message de montée s'ouvre déjà (apiClient), pas
// besoin de répéter la phrase en rouge sous la liste.
const isPlanRefusal = (err: unknown) => err instanceof ApiError && isPlanLimitBody(err.body);

// Adresse de connexion des employés, sans « https:// ». Le message WhatsApp
// (vendors/views.py) donne toujours zayan-sn.com/connexion-employe, qui
// redirige vers app.zayan-sn.com quand l'espace y est servi.
const EMPLOYEE_LOGIN = APP_SUBDOMAIN_ENABLED
  ? appUrl('/connexion-employe').replace(/^https?:\/\//, '')
  : 'zayan-sn.com/connexion-employe';

const PERMISSION_FIELDS: { key: 'can_manage_products' | 'can_manage_orders' | 'can_manage_storefront' | 'can_manage_settings' | 'can_use_pos' | 'can_manage_expenses'; label: string }[] = [
  { key: 'can_manage_products', label: 'Produits & Inventaire' },
  { key: 'can_manage_orders', label: 'Commandes' },
  { key: 'can_manage_storefront', label: 'Ma boutique' },
  { key: 'can_manage_settings', label: 'Paramètres' },
  { key: 'can_use_pos', label: 'Caisse' },
  { key: 'can_manage_expenses', label: 'Dépenses' },
];

/** Lien WhatsApp pré-rempli, envoyé depuis le téléphone de la propriétaire :
 * marche même quand l'envoi automatique échoue. */
function waLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, '');
  const to = digits.length === 9 ? `221${digits}` : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

const VendorTeamManager = ({ vendorId, staff, onChange }: VendorTeamManagerProps) => {
  const { user } = useSession();
  const { vendor, refresh: refreshVendor } = useVendor();
  const { plans } = usePlans();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [tempPassword, setTempPassword] = useState<{ phone: string; password: string; whatsappSent: boolean; text: string } | null>(null);
  const [addedNotice, setAddedNotice] = useState<{ phone: string; whatsappSent: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const ownerRow = staff.find((s) => s.role === 'OWNER');
  const isOwner = ownerRow?.user_id === user?.id;
  // Places = employés actifs en plus de la propriétaire (null = illimité).
  const seats = vendor?.plan_usage?.staff_seats.limit ?? null;
  const activeEmployees = staff.filter((s) => s.role !== 'OWNER' && !s.suspended_at).length;
  const atLimit = seats !== null && activeEmployees >= seats;
  const planName = vendor?.plan_info.name ?? '';

  const promptSeats = () => {
    if (!vendor) return;
    openPlanPrompt(limitBody(
      { ...vendor, plan_usage: { ...vendor.plan_usage, staff_seats: { used: activeEmployees, limit: seats } } },
      plans, 'staff_seats',
    ));
  };

  const handleSuspension = async (member: VendorStaffMember, action: 'suspend' | 'reactivate') => {
    setError(null);
    setBusyId(member.id);
    try {
      await apiClient.post(`/vendors/staff/${member.id}/${action}/`);
      onChange();
      refreshVendor();
    } catch (err) {
      if (!isPlanRefusal(err)) setError(extractErrorMessage(err, 'Impossible de modifier ce membre.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInviting(true);
    try {
      const result = await apiClient.post<
        VendorStaffMember & { temporary_password?: string; whatsapp_sent?: boolean; whatsapp_text?: string }
      >('/vendors/staff/', { vendor: vendorId, phone, first_name: firstName, last_name: lastName });
      setAddedNotice(null);
      setTempPassword(null);
      if (result.temporary_password) {
        setTempPassword({
          phone,
          password: result.temporary_password,
          whatsappSent: Boolean(result.whatsapp_sent),
          text: result.whatsapp_text ?? '',
        });
      } else {
        setAddedNotice({ phone, whatsappSent: Boolean(result.whatsapp_sent), text: result.whatsapp_text ?? '' });
      }
      setPhone('');
      setFirstName('');
      setLastName('');
      onChange();
      refreshVendor();
    } catch (err) {
      if (!isPlanRefusal(err)) setError(extractErrorMessage(err, "Impossible d'ajouter ce membre."));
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
    <div className="font-cockpit-body">
      <label className={cockpitLabelClass}>
        Employés{' '}
        <span className="text-cockpit-on-surface-variant font-normal">
          ({seats === null ? activeEmployees : `${activeEmployees}/${seats} ${seats > 1 ? 'places' : 'place'}`})
        </span>
      </label>

      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {tempPassword && (
        <div className="mb-3 border border-cockpit-primary-container/30 bg-cockpit-primary-fixed/30 rounded-lg px-3 py-3">
          <p className="text-sm text-cockpit-on-surface mb-2">
            Compte créé pour <strong>{tempPassword.phone}</strong>, connexion sur <strong>{EMPLOYEE_LOGIN}</strong>.{' '}
            {tempPassword.whatsappSent ? (
              <>Ses identifiants lui ont été envoyés par WhatsApp — vous pouvez aussi les partager vous-même, ce mot de passe ne sera plus affiché :</>
            ) : (
              <>L&apos;envoi WhatsApp automatique a échoué — partagez ce mot de passe temporaire vous-même, il ne sera plus affiché :</>
            )}
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-sm font-mono bg-white border border-cockpit-outline-variant/40 rounded-lg px-2.5 py-1.5">
              {tempPassword.password}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-primary-container hover:underline"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
          {tempPassword.text && (
            <a
              href={waLink(tempPassword.phone, tempPassword.text)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-cockpit-primary-container hover:underline"
            >
              Lui envoyer depuis mon WhatsApp
            </a>
          )}
          <button
            type="button"
            onClick={() => setTempPassword(null)}
            className="mt-2 text-xs text-cockpit-on-surface-variant hover:text-cockpit-on-surface transition-colors"
          >
            Fermer
          </button>
        </div>
      )}

      {addedNotice && (
        <div className="mb-3 border border-cockpit-primary-container/30 bg-cockpit-primary-fixed/30 rounded-lg px-3 py-3 text-sm text-cockpit-on-surface">
          <p>
            <strong>{addedNotice.phone}</strong> avait déjà un compte Zayan : il/elle se connecte sur{' '}
            <strong>{EMPLOYEE_LOGIN}</strong> avec son mot de passe habituel.{' '}
            {addedNotice.whatsappSent
              ? 'Un message WhatsApp le/la prévient.'
              : "L'envoi WhatsApp automatique a échoué : prévenez-le/la vous-même."}
          </p>
          <div className="mt-2 flex gap-4">
            {addedNotice.text && (
              <a
                href={waLink(addedNotice.phone, addedNotice.text)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-cockpit-primary-container hover:underline"
              >
                Lui envoyer depuis mon WhatsApp
              </a>
            )}
            <button type="button" onClick={() => setAddedNotice(null)} className="text-xs text-cockpit-on-surface-variant">
              Fermer
            </button>
          </div>
        </div>
      )}

      <div className="border border-cockpit-outline-variant/40 rounded-xl divide-y divide-cockpit-outline-variant/20 mb-3">
        {staff.map((member) => {
          const isSelf = member.user_id === user?.id;
          const isSoleOwner = member.role === 'OWNER' && staff.filter((s) => s.role === 'OWNER').length === 1;
          const canRemove = !isSoleOwner && (isSelf || isOwner);
          return (
            <div key={member.id} className="p-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-cockpit-on-surface truncate">
                    {member.first_name || member.last_name ? `${member.first_name} ${member.last_name}`.trim() : member.phone}
                  </p>
                  <p className="text-xs text-cockpit-on-surface-variant">{member.phone}</p>
                </div>
                <span
                  className={`text-xs font-semibold px-2 py-1 rounded shrink-0 ${
                    member.role === 'OWNER'
                      ? 'bg-cockpit-primary-fixed/60 text-cockpit-primary-container'
                      : member.suspended_at
                        ? 'bg-cockpit-error-container text-cockpit-error'
                        : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'
                  }`}
                >
                  {member.role === 'OWNER' ? 'Propriétaire' : member.suspended_at ? 'Suspendu' : 'Employé'}
                </span>
                {isOwner && member.role !== 'OWNER' && (
                  <CockpitButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busyId === member.id}
                    onClick={() => handleSuspension(member, member.suspended_at ? 'reactivate' : 'suspend')}
                  >
                    {member.suspended_at ? 'Réactiver' : 'Suspendre'}
                  </CockpitButton>
                )}
                {canRemove && (
                  <button
                    type="button"
                    onClick={() => handleRemove(member)}
                    disabled={removingId === member.id}
                    aria-label="Retirer"
                    className="shrink-0 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {isOwner && member.role !== 'OWNER' && (
                <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2.5 pt-2.5 border-t border-cockpit-outline-variant/30">
                  {PERMISSION_FIELDS.map((field) => (
                    <label key={field.key} className="flex items-center gap-1.5 text-xs text-cockpit-on-surface-variant cursor-pointer">
                      <input
                        type="checkbox"
                        checked={member[field.key]}
                        onChange={(e) => handleTogglePermission(member, field.key, e.target.checked)}
                        className="w-3.5 h-3.5 accent-cockpit-primary-container"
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
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-cockpit-on-surface-variant">
            {seats === 0
              ? `${planName} ne comprend pas d'employé.`
              : `${seats === 1 ? 'La place' : `Les ${seats} places`} de ${planName} ${seats === 1 ? 'est prise' : 'sont prises'} : suspendez un employé pour en ajouter un autre, ou passez à une offre supérieure.`}
          </p>
          {isOwner && (
            <CockpitButton type="button" variant="secondary" size="sm" className="self-start sm:self-auto" onClick={promptSeats}>
              Ajouter un employé
            </CockpitButton>
          )}
        </div>
      ) : (
        <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-2">
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Téléphone (ex: 771234567)"
            className={`${cockpitInputClass} sm:flex-1`}
          />
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="Prénom (optionnel)"
            className={`${cockpitInputClass} sm:w-40`}
          />
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Nom (optionnel)"
            className={`${cockpitInputClass} sm:w-40`}
          />
          <button
            type="submit"
            disabled={inviting}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-60"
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
