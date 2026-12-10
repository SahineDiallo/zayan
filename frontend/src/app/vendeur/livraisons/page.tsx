'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight, KeyRound, Loader2, MapPin, Pencil, Phone, Plus, Printer, Trash2, Truck, UserRound, X,
} from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { deliveryReceipt, printReceipt, type ReceiptShop } from '@/src/lib/receipt/print';
import {
  useDeliveries, useDrivers, useDriverStats, useQuartierDefaults,
  createDriver, updateDriver, deleteDriver, setDriverAccess,
  setQuartierDefault, removeQuartierDefault,
  assignDelivery, bulkAssignDeliveries, setDeliveryStatus, setDeliveryCod,
  nextDeliveryStatus, STATUS_LABEL, VEHICLE_TYPES, PAY_MODES,
  type Delivery, type Driver, type VehicleType,
} from '@/src/hooks/useDelivery';
import type { PayMode } from '@/src/lib/livreur/periods';
import ComptesTab from './ComptesTab';
import {
  QuartierDot, QuartierTag, StatusPill, VehicleBadge, th, td,
} from '@/src/components/delivery/deliveryUi';
import Select from '@/src/components/ui/select';
import { cockpitSelectClass } from '@/src/components/cockpit/Input';
import { ALL_DELIVERY_PLACES } from '@/src/data/dakarQuartiers';
import { Skeleton } from '@/src/components/ui/skeleton';
import { extractErrorMessage } from '@/src/lib/errors';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';

const F = (n: string | number) => Math.round(Number(n)).toLocaleString('fr-FR');
const TABS = ['livraisons', 'livreurs', 'quartiers', 'comptes'] as const;
type Tab = (typeof TABS)[number];

/* ============================ LIVREURS ============================ */

function LivreursTab({ vendorId }: { vendorId: string }) {
  const { drivers, isLoading, refresh } = useDrivers({ vendor: vendorId });
  const { stats, refresh: refreshStats } = useDriverStats(vendorId);
  const statById = useMemo(() => Object.fromEntries(stats.map((s) => [s.driver_id, s])), [stats]);

  // null = closed, 'new' = create, Driver = edit
  const [editing, setEditing] = useState<Driver | 'new' | null>(null);

  const afterChange = () => { refresh(); refreshStats(); };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-cockpit-on-surface-variant">{drivers.length} livreur(s)</p>
        <button
          type="button"
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-1.5 rounded-full bg-cockpit-primary-container px-4 py-2 text-sm font-semibold text-white hover:bg-cockpit-primary"
        >
          <Plus className="h-4 w-4" /> Ajouter un livreur
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : drivers.length === 0 ? (
        <p className="rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest py-10 text-center text-sm text-cockpit-on-surface-variant">
          Aucun livreur. Cliquez « Ajouter un livreur ».
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest">
          <table className="w-full min-w-[860px] border-collapse">
            <thead className="border-b border-cockpit-outline-variant/30 bg-cockpit-surface-low">
              <tr>
                <th className={th}>Livreur</th>
                <th className={th}>Véhicule</th>
                <th className={`${th} text-right`}>Charge</th>
                <th className={`${th} text-right`}>Livrées 7j</th>
                <th className={`${th} text-right`}>Livrées 30j</th>
                <th className={`${th} text-right`}>Échecs 7j</th>
                <th className={`${th} text-right`}>Réussite</th>
                <th className={`${th} text-right`}>Délai moy.</th>
                <th className={`${th} text-right`}>Encaissé 7j</th>
                <th className={th}>Statut</th>
                <th className={`${th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cockpit-outline-variant/20">
              {drivers.map((d) => (
                <DriverRow
                  key={d.pkId}
                  d={d}
                  stat={statById[d.pkId]}
                  onChanged={afterChange}
                  onEdit={() => setEditing(d)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {editing !== null && (
          <DriverModal
            vendorId={vendorId}
            driver={editing === 'new' ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={() => { setEditing(null); afterChange(); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- create / edit modal ---------- */

function DriverModal({ vendorId, driver, onClose, onSaved }: {
  vendorId: string; driver: Driver | null; onClose: () => void; onSaved: () => void;
}) {
  const isEdit = driver !== null;
  const [name, setName] = useState(driver?.name ?? '');
  const [fullName, setFullName] = useState(driver?.full_name ?? '');
  const [phone, setPhone] = useState(driver?.phone ?? '');
  const [vehicle, setVehicle] = useState<VehicleType>(driver?.vehicle_type ?? 'MOTO');
  const [isActive, setIsActive] = useState(driver?.is_active ?? true);
  const [notes, setNotes] = useState(driver?.notes ?? '');
  const [payMode, setPayMode] = useState<PayMode>(driver?.pay_mode ?? 'NONE');
  const [payRate, setPayRate] = useState(driver ? String(Math.round(Number(driver.pay_rate))) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ name?: string; phone?: string; payRate?: string }>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = async () => {
    const fe: { name?: string; phone?: string; payRate?: string } = {};
    if (name.trim().length < 2) fe.name = 'Nom requis (2 caractères min.).';
    if (phone.trim().replace(/\D/g, '').length < 8) fe.phone = 'Téléphone invalide.';
    if (payMode !== 'NONE' && !(Number(payRate) > 0)) fe.payRate = 'Indiquez un montant.';
    setFieldErr(fe);
    if (Object.keys(fe).length) return;

    setBusy(true); setErr(null);
    try {
      const body = {
        name: name.trim(), full_name: fullName.trim(),
        phone: phone.trim(), vehicle_type: vehicle,
        is_active: isActive, notes: notes.trim(),
        pay_mode: payMode, pay_rate: payMode === 'NONE' ? '0' : String(Math.round(Number(payRate))),
      };
      if (isEdit) await updateDriver(driver!.pkId, body);
      else await createDriver({ vendor_id: vendorId, ...body });
      onSaved();
    } catch (e) {
      setErr(extractErrorMessage(e, "Impossible d'enregistrer le livreur."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }} onClick={onClose}
        className="fixed inset-0 z-[80] bg-black/40 backdrop-blur-[2px]"
      />
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="fixed left-1/2 top-1/2 z-[81] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-cockpit-surface-lowest p-5 shadow-xl"
        role="dialog" aria-modal="true"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-cockpit-on-surface">
            {isEdit ? 'Modifier le livreur' : 'Nouveau livreur'}
          </h3>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="rounded-full p-1.5 text-cockpit-on-surface-variant hover:bg-cockpit-surface-container hover:text-cockpit-on-surface">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <Field label="Nom d'affichage" error={fieldErr.name}>
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)}
              className="h-9 w-full rounded-md border border-cockpit-outline-variant/40 px-3 text-sm outline-none focus:border-cockpit-primary-container" />
          </Field>
          <Field label="Nom complet" hint="facultatif">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)}
              className="h-9 w-full rounded-md border border-cockpit-outline-variant/40 px-3 text-sm outline-none focus:border-cockpit-primary-container" />
          </Field>
          <Field label="Téléphone" error={fieldErr.phone}>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="77 123 45 67"
              className="h-9 w-full rounded-md border border-cockpit-outline-variant/40 px-3 text-sm outline-none focus:border-cockpit-primary-container" />
          </Field>
          <Field label="Type de véhicule">
            <Select value={vehicle} onChange={(e) => setVehicle(e.target.value as VehicleType)} className={cockpitSelectClass}>
              {VEHICLE_TYPES.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
            </Select>
          </Field>
          <Field label="Paie" hint="pour les comptes de la boutique">
            <Select value={payMode} onChange={(e) => setPayMode(e.target.value as PayMode)} className={cockpitSelectClass}>
              {PAY_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Select>
          </Field>
          {payMode !== 'NONE' && (
            <Field label={`${PAY_MODES.find((m) => m.value === payMode)?.rateLabel} (F)`} error={fieldErr.payRate}>
              <input inputMode="numeric" value={payRate} onChange={(e) => setPayRate(e.target.value.replace(/\D/g, ''))}
                className="h-9 w-full rounded-md border border-cockpit-outline-variant/40 px-3 text-sm outline-none focus:border-cockpit-primary-container" />
            </Field>
          )}
          <Field label="Notes" hint="facultatif">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
              className="w-full resize-none rounded-md border border-cockpit-outline-variant/40 px-3 py-2 text-sm outline-none focus:border-cockpit-primary-container" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-cockpit-on-surface">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-cockpit-primary-container" />
            Livreur actif (disponible pour les assignations)
          </label>
          {err && <p className="text-xs text-cockpit-error">{err}</p>}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-full px-4 py-2 text-sm font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface">
            Annuler
          </button>
          <button type="button" onClick={submit} disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-full bg-cockpit-primary-container px-5 py-2 text-sm font-semibold text-white hover:bg-cockpit-primary disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {isEdit ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>
      </motion.div>
    </>
  );
}

function Field({ label, hint, error, children }: {
  label: string; hint?: string; error?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-cockpit-on-surface-variant">
        {label}{hint && <span className="ml-1 font-normal text-cockpit-on-surface-variant/70">({hint})</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-xs text-cockpit-error">{error}</p>}
    </div>
  );
}

/** Donne ou retire l'accès à l'espace livreur ; le mot de passe temporaire n'est montré qu'une fois. */
async function toggleAccess(d: Driver) {
  if (d.has_access) {
    if (confirm(`Retirer l'accès de ${d.name} à son espace livreur ?`)) await setDriverAccess(d.pkId, false);
    return;
  }
  const r = await setDriverAccess(d.pkId, true);
  const sent = r.whatsapp_sent ? 'Ces informations lui ont été envoyées par WhatsApp.' : 'Le message WhatsApp n’est pas parti : donnez-les-lui vous-même.';
  alert(r.temporary_password
    ? `Accès donné à ${d.name}.\n\nConnexion : zayan-sn.com/connexion-employe\nNuméro : ${d.phone}\nMot de passe temporaire : ${r.temporary_password}\n\n${sent}`
    : `Accès donné à ${d.name} : il se connecte avec son compte Zayan habituel.`);
}

function DriverRow({ d, stat, onChanged, onEdit }: {
  d: Driver;
  stat: import('@/src/hooks/useDelivery').DriverStat | undefined;
  onChanged: () => void;
  onEdit: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); onChanged(); } finally { setBusy(false); }
  };
  const num = (v: number | null | undefined) => (v == null ? '—' : v);
  return (
    <tr className={`hover:bg-cockpit-surface-low ${!d.is_active ? 'opacity-55' : ''}`}>
      <td className={td}>
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cockpit-surface-container">
            <UserRound className="h-4 w-4 text-cockpit-on-surface-variant" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-cockpit-on-surface">{d.name}</p>
            <p className="truncate text-xs text-cockpit-on-surface-variant">{d.full_name || d.phone}</p>
          </div>
        </div>
      </td>
      <td className={td}><VehicleBadge type={d.vehicle_type} label={d.vehicle_type_display} /></td>
      <td className={`${td} text-right font-bold text-cockpit-on-surface`}>{stat?.active_load ?? 0}</td>
      <td className={`${td} text-right`}>{num(stat?.delivered_7d)}</td>
      <td className={`${td} text-right`}>{num(stat?.delivered_30d)}</td>
      <td className={`${td} text-right ${stat?.failed_7d ? 'text-cockpit-error' : ''}`}>{num(stat?.failed_7d)}</td>
      <td className={`${td} text-right`}>{stat?.success_rate == null ? '—' : `${stat.success_rate}%`}</td>
      <td className={`${td} text-right`}>{stat?.avg_hours_to_deliver == null ? '—' : `${stat.avg_hours_to_deliver} h`}</td>
      <td className={`${td} text-right`}>{stat ? `${F(stat.cod_collected_7d)} F` : '—'}</td>
      <td className={td}>
        <button type="button" onClick={() => run(() => updateDriver(d.pkId, { is_active: !d.is_active }))}
          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${d.is_active ? 'bg-cockpit-success-container text-cockpit-success' : 'bg-cockpit-surface-container text-cockpit-on-surface-variant'}`}>
          {d.is_active ? 'Actif' : 'Inactif'}
        </button>
      </td>
      <td className={`${td} text-right whitespace-nowrap`}>
        {busy && <Loader2 className="mr-1 inline h-4 w-4 animate-spin text-cockpit-on-surface-variant" />}
        <button type="button" onClick={() => run(() => toggleAccess(d))}
          title={d.has_access ? "Retirer l'accès à l'espace livreur" : "Donner l'accès à l'espace livreur"}
          aria-label={d.has_access ? `Retirer l'accès de ${d.name}` : `Donner l'accès à ${d.name}`}
          className={`rounded p-1.5 hover:text-cockpit-on-surface ${d.has_access ? 'text-cockpit-success' : 'text-cockpit-on-surface-variant'}`}><KeyRound className="h-4 w-4" /></button>
        <button type="button" onClick={onEdit} title="Modifier"
          className="rounded p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-on-surface"><Pencil className="h-4 w-4" /></button>
        <button type="button" onClick={() => { if (confirm(`Supprimer ${d.name} ?`)) run(() => deleteDriver(d.pkId)); }}
          className="rounded p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-error"><Trash2 className="h-4 w-4" /></button>
      </td>
    </tr>
  );
}

/* ============================ LIVRAISONS ============================ */

const STATUS_ORDER: Record<string, number> = {
  UNASSIGNED: 0, PREPARING: 1, ASSIGNED: 2, PICKED_UP: 3, OUT_FOR_DELIVERY: 4, FAILED: 5, DELIVERED: 6, CANCELLED: 7,
};

function LivraisonsTab({ vendorId }: { vendorId: string }) {
  const [filter, setFilter] = useState('open');
  const [quartier, setQuartier] = useState('');
  const [driver, setDriver] = useState('');
  const [search, setSearch] = useState('');
  const [bulkDriver, setBulkDriver] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { vendor } = useVendor();
  const { deliveries, isLoading, refresh } = useDeliveries({
    vendor: vendorId, status: filter === 'open' ? 'open' : filter, driver,
  });
  const { drivers } = useDrivers({ vendor: vendorId });
  const activeDrivers = useMemo(() => drivers.filter((d) => d.is_active), [drivers]);
  const selected = deliveries.find((d) => d.pkId === selectedId) ?? null;

  const allQuartiers = useMemo(
    () => [...new Set(deliveries.map((d) => d.quartier || d.order.shipping_quartier).filter(Boolean))].sort(),
    [deliveries],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deliveries
      .filter((d) => {
        const key = d.quartier || d.order.shipping_quartier || '';
        if (quartier && key !== quartier) return false;
        if (q && !(`${d.order.order_number} ${d.order.customer_name} ${d.order.customer_phone}`.toLowerCase().includes(q))) return false;
        return true;
      })
      .sort((a, b) => {
        const qa = a.quartier || a.order.shipping_quartier || '';
        const qb = b.quartier || b.order.shipping_quartier || '';
        if (qa !== qb) return qa.localeCompare(qb);
        const sa = STATUS_ORDER[a.status] ?? 9;
        const sb = STATUS_ORDER[b.status] ?? 9;
        if (sa !== sb) return sa - sb;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [deliveries, quartier, search]);

  const assignable = rows.filter((d) => d.status !== 'DELIVERED' && d.status !== 'FAILED' && d.status !== 'CANCELLED');
  const bulkAssign = async () => {
    if (!bulkDriver || assignable.length === 0) return;
    setBulkBusy(true);
    try { await bulkAssignDeliveries(assignable.map((d) => d.pkId), bulkDriver); refresh(); }
    finally { setBulkBusy(false); setBulkDriver(''); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {[['open', 'À traiter'], ['UNASSIGNED', 'À assigner'], ['OUT_FOR_DELIVERY', 'En livraison'],
          ['DELIVERED', 'Livrées'], ['', 'Toutes']].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === k ? 'bg-cockpit-primary-container text-white' : 'bg-cockpit-surface-container text-cockpit-on-surface-variant hover:bg-cockpit-surface-high'}`}>
            {label}
          </button>
        ))}
        <Select value={quartier} onChange={(e) => setQuartier(e.target.value)}
          wrapperClassName="w-[160px]" className={`${cockpitSelectClass} h-8 rounded-full text-xs`}>
          <option value="">Tous les quartiers</option>
          {allQuartiers.map((q) => <option key={q} value={q}>{q}</option>)}
        </Select>
        <Select value={driver} onChange={(e) => setDriver(e.target.value)}
          wrapperClassName="w-[160px]" className={`${cockpitSelectClass} h-8 rounded-full text-xs`}>
          <option value="">Tous les livreurs</option>
          {drivers.map((d) => (
            <option key={d.pkId} value={d.pkId}>{d.name}{d.is_active ? '' : ' (inactif)'}</option>
          ))}
        </Select>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="N° / client / téléphone"
          className="ml-auto h-8 w-52 rounded-full border border-cockpit-outline-variant/40 px-3 text-xs outline-none focus:border-cockpit-primary-container" />
      </div>

      {/* bulk-assign the current view (after filtering by quartier / statut) */}
      {assignable.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-low px-3 py-2">
          <span className="text-xs text-cockpit-on-surface-variant">
            {assignable.length} livraison(s) à assigner{quartier ? ` · ${quartier}` : ''}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <Select value={bulkDriver} onChange={(e) => setBulkDriver(e.target.value)}
              wrapperClassName="w-[190px]" className={`${cockpitSelectClass} h-8 text-xs`}>
              <option value="">Assigner à…</option>
              {activeDrivers.map((d) => <option key={d.pkId} value={d.pkId}>{d.name}</option>)}
            </Select>
            <button type="button" onClick={bulkAssign} disabled={!bulkDriver || bulkBusy}
              className="rounded-full bg-cockpit-primary-container px-3.5 py-2 text-xs font-semibold text-white hover:bg-cockpit-primary disabled:opacity-50">
              {bulkBusy ? '…' : `Assigner ${assignable.length}`}
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest py-12 text-center text-sm text-cockpit-on-surface-variant">Aucune livraison.</p>
      ) : (
        <>
          {/* Mobile — card list */}
          <div className="sm:hidden space-y-2">
            {rows.map((d) => (
              <DeliveryCard key={d.pkId} d={d} drivers={activeDrivers}
                onChanged={refresh} onOpen={setSelectedId} />
            ))}
          </div>

          {/* Desktop — data table */}
          <div className="hidden sm:block overflow-x-auto rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest">
            <table className="w-full min-w-[880px] border-collapse">
              <thead className="border-b border-cockpit-outline-variant/30 bg-cockpit-surface-low">
                <tr>
                  <th className={th}>Client</th>
                  <th className={th}>Quartier</th>
                  <th className={`${th} text-right`}>Articles</th>
                  <th className={`${th} text-right`}>À encaisser</th>
                  <th className={th}>Livreur</th>
                  <th className={th}>Statut</th>
                  <th className={`${th} text-right`}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {rows.map((d) => (
                  <DeliveryTr key={d.pkId} d={d} drivers={activeDrivers}
                    onChanged={refresh} onOpen={setSelectedId} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AnimatePresence>
        {selected && (
          <DeliveryDrawer
            key={selected.pkId}
            delivery={selected}
            shop={vendor}
            drivers={activeDrivers}
            onClose={() => setSelectedId(null)}
            onChanged={refresh}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function DeliveryTr({ d, drivers, onChanged, onOpen }: {
  d: Delivery; drivers: Driver[]; onChanged: () => void; onOpen: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); onChanged(); } finally { setBusy(false); }
  };
  const ns = nextDeliveryStatus(d.status);
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <tr className="cursor-pointer hover:bg-cockpit-surface-low" onClick={() => onOpen(d.pkId)}>
      <td className={td}>
        <span className="font-semibold text-cockpit-on-surface">{d.order.customer_name}</span>
        <span className="block font-mono text-xs text-cockpit-on-surface-variant">{d.order.order_number}</span>
      </td>
      <td className={td}>
        <QuartierTag name={d.quartier || d.order.shipping_quartier} />
      </td>
      <td className={`${td} text-right whitespace-nowrap`}>
        {d.vendor_item_count}
        <span className="block text-xs text-cockpit-on-surface-variant">
          {d.order.payment_status === 'PAID'
            ? <span className="font-semibold text-cockpit-success">payé</span>
            : `${F(d.vendor_total)} F`}
        </span>
      </td>
      <td className={`${td} text-right whitespace-nowrap`}>{F(d.cod_amount)} F</td>
      <td className={td} onClick={stop}>
        <Select value={d.driver?.pkId ?? ''} disabled={busy || d.status === 'DELIVERED'}
          onChange={(e) => e.target.value && run(() => assignDelivery(d.pkId, e.target.value))}
          wrapperClassName="w-[150px]" className={`${cockpitSelectClass} h-8 text-xs`}>
          <option value="">Livreur…</option>
          {drivers.map((dr) => <option key={dr.pkId} value={dr.pkId}>{dr.name}</option>)}
        </Select>
      </td>
      <td className={td}><StatusPill status={d.status} /></td>
      <td className={`${td} text-right whitespace-nowrap`} onClick={stop}>
        {d.status !== 'DELIVERED' && ns ? (
          <button type="button"
            onClick={() => (ns === 'DELIVERED' ? onOpen(d.pkId) : run(() => setDeliveryStatus(d.pkId, ns)))}
            disabled={busy || (d.status === 'UNASSIGNED' && !d.driver)}
            className="inline-flex items-center gap-1 rounded-full bg-cockpit-primary-container px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-cockpit-primary disabled:opacity-50">
            {busy && <Loader2 className="h-3 w-3 animate-spin" />}
            {ns === 'DELIVERED' ? 'Livrer' : STATUS_LABEL[ns]}
          </button>
        ) : d.status === 'DELIVERED' ? (
          <span className="text-[11px] font-medium text-cockpit-success">Livrée</span>
        ) : null}
        <ChevronRight className="ml-1 inline h-4 w-4 align-middle text-cockpit-on-surface-variant" />
      </td>
    </tr>
  );
}

function DeliveryCard({ d, drivers, onChanged, onOpen }: {
  d: Delivery; drivers: Driver[]; onChanged: () => void; onOpen: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); onChanged(); } finally { setBusy(false); }
  };
  const ns = nextDeliveryStatus(d.status);
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      className="rounded-2xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4 cursor-pointer"
      onClick={() => onOpen(d.pkId)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-cockpit-on-surface truncate">{d.order.customer_name}</p>
          <p className="font-mono text-xs text-cockpit-on-surface-variant">{d.order.order_number}</p>
        </div>
        <StatusPill status={d.status} />
      </div>
      <div className="flex items-center justify-between mt-2">
        <QuartierTag name={d.quartier || d.order.shipping_quartier} />
        <div className="text-right text-xs text-cockpit-on-surface-variant">
          {d.vendor_item_count} article{d.vendor_item_count > 1 ? 's' : ''} ·{' '}
          {d.order.payment_status === 'PAID' ? (
            <span className="font-semibold text-cockpit-success">payé</span>
          ) : (
            <span>{F(d.cod_amount)} F à encaisser</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 pt-3 mt-3 border-t border-cockpit-outline-variant/20" onClick={stop}>
        <Select value={d.driver?.pkId ?? ''} disabled={busy || d.status === 'DELIVERED'}
          onChange={(e) => e.target.value && run(() => assignDelivery(d.pkId, e.target.value))}
          wrapperClassName="flex-1" className={`${cockpitSelectClass} h-9 text-xs`}>
          <option value="">Livreur…</option>
          {drivers.map((dr) => <option key={dr.pkId} value={dr.pkId}>{dr.name}</option>)}
        </Select>
        {d.status !== 'DELIVERED' && ns ? (
          <button type="button"
            onClick={() => (ns === 'DELIVERED' ? onOpen(d.pkId) : run(() => setDeliveryStatus(d.pkId, ns)))}
            disabled={busy || (d.status === 'UNASSIGNED' && !d.driver)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full bg-cockpit-primary-container px-3 py-2 text-[11px] font-semibold text-white hover:bg-cockpit-primary disabled:opacity-50">
            {busy && <Loader2 className="h-3 w-3 animate-spin" />}
            {ns === 'DELIVERED' ? 'Livrer' : STATUS_LABEL[ns]}
          </button>
        ) : d.status === 'DELIVERED' ? (
          <span className="shrink-0 text-[11px] font-medium text-cockpit-success">Livrée</span>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- order drawer ---------- */

const TIMELINE: { key: keyof Delivery; label: string }[] = [
  { key: 'assigned_at', label: 'Assignée' },
  { key: 'preparing_at', label: 'En préparation' },
  { key: 'picked_up_at', label: 'Colis récupéré' },
  { key: 'out_at', label: 'En livraison' },
  { key: 'delivered_at', label: 'Livrée' },
  { key: 'failed_at', label: 'Échec' },
];

function DeliveryDrawer({ delivery: d, shop, drivers, onClose, onChanged }: {
  delivery: Delivery; shop: ReceiptShop | null; drivers: Driver[];
  onClose: () => void; onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [recipient, setRecipient] = useState(d.recipient_name ?? '');
  const [proof, setProof] = useState<File | null>(null);
  const [codDone, setCodDone] = useState(d.cod_collected ?? false);
  const [cod, setCod] = useState(String(Math.round(Number(d.cod_amount))));
  const [failReason, setFailReason] = useState('');
  const paid = d.order.payment_status === 'PAID';
  const codDirty = cod !== '' && Number(cod) !== Math.round(Number(d.cod_amount));

  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); onChanged(); }
    catch (e) { setErr(extractErrorMessage(e, 'Action impossible.')); }
    finally { setBusy(false); }
  };

  const ns = nextDeliveryStatus(d.status);
  const canPrepare = ['UNASSIGNED', 'ASSIGNED'].includes(d.status);

  return (
    <>
      <motion.div
        className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px]"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <motion.aside
        className="fixed inset-y-0 right-0 z-[71] flex w-full max-w-[640px] flex-col bg-cockpit-surface-lowest shadow-2xl"
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        role="dialog" aria-modal="true"
      >
        <header className="flex items-start justify-between border-b border-cockpit-outline-variant/30 p-5">
          <div>
            <h3 className="text-lg font-bold text-cockpit-on-surface">{d.order.customer_name}</h3>
            <p className="font-mono text-xs text-cockpit-on-surface-variant">{d.order.order_number}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer"
            className="rounded-full p-1.5 text-cockpit-on-surface-variant transition-colors hover:bg-cockpit-surface-container hover:text-cockpit-on-surface">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
              {/* client */}
              <section className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant">Client</h4>
                <a href={`tel:${d.order.customer_phone}`} className="flex items-center gap-2 text-cockpit-on-surface hover:text-cockpit-primary-container">
                  <Phone className="h-4 w-4" />{d.order.customer_phone}
                </a>
                <p className="flex items-start gap-2 text-cockpit-on-surface-variant">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                  {d.order.shipping_address}, {d.order.shipping_city}
                </p>
                <p className="flex items-center gap-2 text-cockpit-on-surface-variant">
                  <QuartierDot name={d.quartier || d.order.shipping_quartier} />
                  {d.quartier || d.order.shipping_quartier || '—'}
                </p>
              </section>

              {/* livreur */}
              <section className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant">Livreur</h4>
                <Select value={d.driver?.pkId ?? ''} disabled={busy || d.status === 'DELIVERED'}
                  onChange={(e) => e.target.value && run(() => assignDelivery(d.pkId, e.target.value))}
                  className={cockpitSelectClass}>
                  <option value="">— aucun —</option>
                  {drivers.map((dr) => <option key={dr.pkId} value={dr.pkId}>{dr.name} · {dr.vehicle_type_display}</option>)}
                </Select>
                {d.driver && (
                  <p className="text-xs text-cockpit-on-surface-variant">
                    {d.driver.phone} · ID <span className="font-mono">#{d.driver.pkId.slice(0, 8).toUpperCase()}</span>
                  </p>
                )}
              </section>

              {/* articles */}
              <section className="space-y-1">
                <h4 className="text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant">Articles</h4>
                {d.vendor_items.map((it, i) => (
                  <div key={i} className="flex justify-between gap-3 border-b border-cockpit-outline-variant/20 py-1.5">
                    <span>{it.quantity} × {it.name}{it.variant ? ` (${it.variant})` : ''}</span>
                    <span className="font-semibold text-cockpit-on-surface">{F(it.line_total)} F</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1.5 font-bold text-cockpit-on-surface">
                  <span>Produits</span>
                  {paid ? (
                    <span className="inline-flex items-center gap-1.5 text-cockpit-success">
                      Payé ✓ <span className="font-normal text-cockpit-on-surface-variant">({F(d.vendor_total)} F)</span>
                    </span>
                  ) : (
                    <span>{F(d.vendor_total)} F</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 text-cockpit-on-surface-variant">
                  <span>À encaisser (livraison)</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number" min="0" step="100" value={cod}
                      onChange={(e) => setCod(e.target.value)}
                      className="h-8 w-24 rounded-md border border-cockpit-outline-variant/40 px-2 text-right text-sm outline-none focus:border-cockpit-primary-container"
                    />
                    <span className="text-xs">F</span>
                    {codDirty && (
                      <button type="button" disabled={busy}
                        onClick={() => run(async () => { await setDeliveryCod(d.pkId, Number(cod)); })}
                        className="rounded-full bg-cockpit-primary-container px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-50">
                        OK
                      </button>
                    )}
                  </div>
                </div>
                {paid && (
                  <p className="pt-0.5 text-[11px] text-cockpit-success">
                    Produits déjà réglés par Wave — le livreur ne collecte que la livraison.
                  </p>
                )}
              </section>

              {/* statut / timeline */}
              <section className="space-y-1.5">
                <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-cockpit-on-surface-variant">
                  Statut <StatusPill status={d.status} />
                </h4>
                {TIMELINE.filter((t) => d[t.key]).map((t) => (
                  <p key={t.key} className="text-xs text-cockpit-on-surface-variant">
                    {t.label} — {new Date(d[t.key] as string).toLocaleString('fr-FR')}
                  </p>
                ))}
                {d.recipient_name && <p className="text-xs text-cockpit-on-surface-variant">Reçu par : {d.recipient_name}</p>}
                {d.failure_reason && <p className="text-xs text-cockpit-error">Échec : {d.failure_reason}</p>}
                {d.proof_photo && (
                  <a href={d.proof_photo} target="_blank" rel="noreferrer" className="text-xs font-medium text-cockpit-primary-container hover:underline">
                    Voir la preuve de livraison
                  </a>
                )}
              </section>

              {/* proof form when out for delivery */}
              {d.status === 'OUT_FOR_DELIVERY' && (
                <section className="space-y-2 rounded-lg bg-cockpit-surface-low p-3">
                  <input value={recipient} onChange={(e) => setRecipient(e.target.value)} placeholder="Reçu par (nom)"
                    className="h-8 w-full rounded-md border border-cockpit-outline-variant/40 px-2.5 text-sm outline-none focus:border-cockpit-primary-container" />
                  <label className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md border border-cockpit-outline-variant/40 px-2.5 text-xs text-cockpit-on-surface-variant">
                    {proof ? '1 photo sélectionnée' : 'Photo de preuve'}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-cockpit-on-surface-variant">
                    <input type="checkbox" checked={codDone} onChange={(e) => setCodDone(e.target.checked)} className="h-4 w-4 accent-cockpit-primary-container" />
                    Frais de livraison encaissés ({F(d.cod_amount)} F)
                  </label>
                </section>
              )}

              {err && <p className="text-xs text-cockpit-error">{err}</p>}
            </div>

            {/* actions */}
            <div className="space-y-2 border-t border-cockpit-outline-variant/30 p-4">
              <div className="flex flex-wrap gap-2">
                {canPrepare && (
                  <button type="button" disabled={busy}
                    onClick={() => run(() => setDeliveryStatus(d.pkId, 'PREPARING'))}
                    className="rounded-full border border-orange-300 bg-orange-50 px-4 py-2 text-xs font-semibold text-orange-700 disabled:opacity-50">
                    Marquer « en préparation »
                  </button>
                )}
                {d.status !== 'DELIVERED' && ns && (
                  <button type="button" disabled={busy || (d.status === 'UNASSIGNED' && !d.driver)}
                    onClick={() => run(() => (
                      ns === 'DELIVERED'
                        ? setDeliveryStatus(d.pkId, 'DELIVERED', { recipient_name: recipient, proof_photo: proof, cod_collected: codDone })
                        : setDeliveryStatus(d.pkId, ns)
                    ))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-cockpit-primary-container px-5 py-2 text-xs font-semibold text-white hover:bg-cockpit-primary disabled:opacity-50">
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {ns === 'DELIVERED' ? 'Marquer livrée' : `→ ${STATUS_LABEL[ns]}`}
                  </button>
                )}
                {d.status === 'OUT_FOR_DELIVERY' && (
                  <button type="button" disabled={busy || !failReason.trim()}
                    onClick={() => run(() => setDeliveryStatus(d.pkId, 'FAILED', { failure_reason: failReason }))}
                    className="rounded-full border border-cockpit-error/40 px-3 py-2 text-xs font-semibold text-cockpit-error disabled:opacity-50">
                    Échec
                  </button>
                )}
              </div>
              {d.status === 'OUT_FOR_DELIVERY' && (
                <input value={failReason} onChange={(e) => setFailReason(e.target.value)} placeholder="Motif de l'échec (si échec)"
                  className="h-8 w-full rounded-md border border-cockpit-outline-variant/40 px-2.5 text-xs outline-none" />
              )}
              <button type="button" onClick={() => shop && printReceipt(deliveryReceipt(d, shop))}
                disabled={!shop}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-cockpit-outline-variant/40 px-4 py-2 text-xs font-semibold text-cockpit-on-surface hover:bg-cockpit-surface-low">
                <Printer className="h-4 w-4" /> Imprimer le reçu
              </button>
        </div>
      </motion.aside>
    </>
  );
}

/* ============================ QUARTIERS ============================ */

function QuartiersTab({ vendorId }: { vendorId: string }) {
  const { drivers } = useDrivers({ vendor: vendorId, activeOnly: true });
  const { defaults, isLoading, refresh } = useQuartierDefaults(vendorId);
  const { vendor } = useVendor();
  const byQuartier = useMemo(
    () => Object.fromEntries(defaults.map((d) => [d.quartier, d])),
    [defaults],
  );
  // Prefer the quartiers the vendor actually serves; fall back to the full list.
  const zones = vendor?.delivery_zones?.map((z) => z.zone_name) ?? [];
  const quartiers = zones.length ? zones : ALL_DELIVERY_PLACES;

  const [busy, setBusy] = useState<string | null>(null);
  const set = async (quartier: string, driver: string) => {
    setBusy(quartier);
    try {
      if (driver) await setQuartierDefault(quartier, driver);
      else if (byQuartier[quartier]) await removeQuartierDefault(byQuartier[quartier].pkId);
      refresh();
    } finally { setBusy(null); }
  };

  return (
    <div className="max-w-2xl space-y-2">
      <p className="text-sm text-cockpit-on-surface-variant">
        Un nouveau commande dans un quartier est automatiquement assignée à son livreur par défaut (modifiable ensuite).
      </p>
      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : (
        <div className="divide-y divide-cockpit-outline-variant/20 rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest">
          {quartiers.map((q) => (
            <div key={q} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex flex-1 items-center gap-2 text-sm text-cockpit-on-surface">
                <QuartierDot name={q} />{q}
              </span>
              {busy === q && <Loader2 className="h-4 w-4 animate-spin text-cockpit-on-surface-variant" />}
              <Select
                value={byQuartier[q]?.driver ?? ''}
                onChange={(e) => set(q, e.target.value)}
                wrapperClassName="w-48"
                className={cockpitSelectClass}
              >
                <option value="">— aucun —</option>
                {drivers.map((d) => <option key={d.pkId} value={d.pkId}>{d.name}</option>)}
              </Select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================ PAGE ============================ */

const VendeurLivraisonsPage = () => {
  const { vendor, isLoading } = useVendor();
  const [tab, setTab] = useState<Tab>('livraisons');

  if (isLoading) return <div className="max-w-6xl space-y-3"><Skeleton className="h-8 w-48" /><Skeleton className="h-64" /></div>;
  if (!vendor) return null;
  if (!vendor.my_permissions?.orders && !vendor.my_permissions?.is_owner) return <NoSectionAccess />;

  return (
    <div className="max-w-6xl space-y-5 font-cockpit-body">
      <div>
        <h1 className="flex items-center gap-2 font-cockpit-display text-2xl font-bold text-cockpit-on-surface">
          <Truck className="h-5 w-5" /> Livraisons
        </h1>
        <p className="mt-1 text-sm text-cockpit-on-surface-variant">
          Vos livreurs, vos commandes à livrer groupées par quartier, et la charge de chaque livreur.
        </p>
      </div>

      <div className="flex gap-2 border-b border-cockpit-outline-variant/30">
        {TABS.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold capitalize transition-colors ${
              tab === t ? 'border-cockpit-primary-container text-cockpit-primary-container' : 'border-transparent text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
            }`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'livraisons' && <LivraisonsTab vendorId={vendor.id} />}
      {tab === 'livreurs' && <LivreursTab vendorId={vendor.id} />}
      {tab === 'quartiers' && <QuartiersTab vendorId={vendor.id} />}
      {tab === 'comptes' && (vendor.my_permissions?.expenses || vendor.my_permissions?.is_owner
        ? <ComptesTab vendorId={vendor.id} />
        : <p className="text-sm text-cockpit-on-surface-variant">Les comptes des livreurs demandent le droit Dépenses de la boutique.</p>)}
    </div>
  );
};

export default VendeurLivraisonsPage;
