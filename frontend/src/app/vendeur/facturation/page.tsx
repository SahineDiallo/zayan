'use client';

import { useMemo, useState } from 'react';
import {
  Ban, CheckCircle2, Clock, Download, FileText, Landmark, Loader2, Package, Percent, Plus, Search, ShieldCheck, Trash2, User, X, Zap,
} from 'lucide-react';
import { useVendor, type Vendor } from '@/src/hooks/useVendor';
import { useVendorProducts } from '@/src/hooks/useVendorProducts';
import {
  useInvoiceDocuments, useInvoiceSummary, useInvoiceClients, createInvoiceDocument, createClient,
  markDocumentSent, markDocumentPaid, convertProformaToInvoice, deleteInvoiceDocument,
  DOCUMENT_TYPE_LABELS, DOCUMENT_STATUS_LABELS,
  type DocumentType, type DiscountType, type InvoiceClient, type InvoiceDocument, type InvoiceItemInput,
} from '@/src/hooks/useInvoicing';
import { extractErrorMessage } from '@/src/lib/errors';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import PlanLockedBanner from '@/src/components/vendeur/PlanLockedBanner';
import { usePlanGate } from '@/src/hooks/usePlanGate';
import { Skeleton } from '@/src/components/ui/skeleton';
import { CockpitCard, CockpitStat } from '@/src/components/cockpit/Card';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { cockpitInputClass, cockpitLabelClass, cockpitSelectClass } from '@/src/components/cockpit/Input';
import Select from '@/src/components/ui/select';
import type { Product, ProductVariant } from '@/src/lib/api';

const fmtFCFA = (n: string | number) => `${Math.round(Number(n)).toLocaleString('fr-FR')} FCFA`;
const todayISO = () => new Date().toISOString().slice(0, 10);

const STATUS_STYLE: Record<string, string> = {
  DRAFT: 'bg-cockpit-surface-container text-cockpit-on-surface-variant',
  SENT: 'bg-cockpit-warning-container text-cockpit-warning',
  PAID: 'bg-cockpit-success-container text-[#27ae60]',
  OVERDUE: 'bg-cockpit-error-container text-cockpit-error',
  CANCELLED: 'bg-cockpit-surface-container text-cockpit-on-surface-variant',
  ACCEPTED: 'bg-cockpit-primary-fixed/40 text-cockpit-primary-container',
  CONVERTED: 'bg-cockpit-surface-container text-cockpit-on-surface-variant',
};

const TYPE_STYLE: Record<DocumentType, string> = {
  INVOICE: 'bg-cockpit-secondary-container text-cockpit-secondary',
  PROFORMA: 'bg-cockpit-primary-fixed/40 text-cockpit-primary-container',
  CREDIT_NOTE: 'bg-cockpit-error-container text-cockpit-error',
};

const variantLabelOf = (v: ProductVariant) => [v.size, v.color].filter(Boolean).join(' - ');

/* ---------- Product picker (per line) ---------- */
//
// One field, not two: typing directly edits the line's description (for
// free-text lines like "Livraison" that aren't in the catalog), and the
// product icon inside the field opens a search dropdown that replaces the
// text with a real product/variant once picked. Replaces the old design
// of a separate "Choisir un produit" button sitting next to its own
// description input — redundant once a product can be searched inline.

function ProductPicker({
  description, onPick, onDescriptionChange,
}: {
  description: string;
  onPick: (product: Product, variant: ProductVariant) => void;
  onDescriptionChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { products, isLoading } = useVendorProducts({ search, isActive: true });

  return (
    <div className="relative">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="Choisir un produit du catalogue"
          className="absolute left-2 top-1/2 -translate-y-1/2 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
        >
          <Package className="w-4 h-4" />
        </button>
        <input
          type="text" required placeholder="Désignation ou produit" className={`${cockpitInputClass} pl-8`}
          value={description} onChange={(e) => onDescriptionChange(e.target.value)}
        />
      </div>
      {open && (
        <div className="absolute z-20 top-full left-0 mt-1 w-80 max-h-80 overflow-y-auto bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 rounded-xl shadow-lg p-2">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cockpit-on-surface-variant" />
            <input
              type="text"
              autoFocus
              placeholder="Rechercher un produit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${cockpitInputClass} h-9 pl-8 text-sm`}
            />
          </div>
          {isLoading ? (
            <p className="text-xs text-cockpit-on-surface-variant text-center py-4">Recherche...</p>
          ) : products.length === 0 ? (
            <p className="text-xs text-cockpit-on-surface-variant text-center py-4">Aucun produit trouvé.</p>
          ) : (
            <div className="space-y-0.5">
              {products.map((product) =>
                (product.variants ?? []).map((variant) => (
                  <button
                    key={variant.pkId}
                    type="button"
                    onClick={() => { onPick(product, variant); setOpen(false); setSearch(''); }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container transition-colors text-left"
                  >
                    <span className="text-sm text-cockpit-on-surface truncate">
                      {product.name}
                      {variantLabelOf(variant) && <span className="text-cockpit-on-surface-variant"> ({variantLabelOf(variant)})</span>}
                    </span>
                    <span className="text-xs font-semibold text-cockpit-on-surface-variant shrink-0">
                      {Math.round(variant.promo_price ?? variant.price).toLocaleString('fr-FR')} F
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
      {open && <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />}
    </div>
  );
}

const DISCOUNT_TYPE_LABELS: Record<DiscountType, string> = {
  NONE: 'Aucune remise',
  PERCENT: '%',
  AMOUNT: 'FCFA',
};

/* ---------- Required-field marker + helper text ---------- */
// A single shared convention for the whole form: a red asterisk after any
// required label, nothing after an optional one, and a small line of grey
// helper text under any field worth explaining — so "is this required?"
// is never a guessing game.

function RequiredMark() {
  return <span className="text-cockpit-error">*</span>;
}

function FieldHint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-cockpit-on-surface-variant">{children}</p>;
}

/* ---------- Inline "create client" form (inside the picker) ---------- */

function CreateClientForm({
  vendorId, initialName, onCreated, onCancel,
}: { vendorId: string; initialName: string; onCreated: (client: InvoiceClient) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Le nom du client est requis.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const client = await createClient({
        vendor: vendorId,
        name: name.trim(),
        phone: phone || undefined,
        email: email || undefined,
        address: address || undefined,
      });
      onCreated(client);
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de créer ce client.'));
      setSaving(false);
    }
  };

  return (
    <div className="p-2.5 space-y-2.5">
      <p className="text-xs font-semibold text-cockpit-on-surface">Nouveau client</p>
      {error && <p className="text-xs text-cockpit-error bg-cockpit-error-container rounded-lg px-2.5 py-1.5">{error}</p>}
      <div>
        <label className="text-xs font-medium text-cockpit-on-surface">
          Nom du client / entreprise <RequiredMark />
        </label>
        <input
          type="text" autoFocus placeholder="Ex: Hôtel & Spa Terrou-Bi"
          className={`${cockpitInputClass} h-9 text-sm mt-1`}
          value={name} onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-cockpit-on-surface">Téléphone</label>
        <input
          type="tel" placeholder="Optionnel" className={`${cockpitInputClass} h-9 text-sm mt-1`}
          value={phone} onChange={(e) => setPhone(e.target.value)}
        />
        <FieldHint>Utile pour envoyer le document par WhatsApp plus tard.</FieldHint>
      </div>
      <div>
        <label className="text-xs font-medium text-cockpit-on-surface">Email</label>
        <input
          type="email" placeholder="Optionnel" className={`${cockpitInputClass} h-9 text-sm mt-1`}
          value={email} onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div>
        <label className="text-xs font-medium text-cockpit-on-surface">Adresse</label>
        <input
          type="text" placeholder="Optionnel" className={`${cockpitInputClass} h-9 text-sm mt-1`}
          value={address} onChange={(e) => setAddress(e.target.value)}
        />
        <FieldHint>Affichée sur la facture si renseignée.</FieldHint>
      </div>
      <div className="flex items-center gap-2 pt-1">
        <CockpitButton type="button" size="sm" disabled={saving} onClick={handleSave} className="flex-1">
          {saving ? 'Création...' : 'Créer le client'}
        </CockpitButton>
        <CockpitButton type="button" size="sm" variant="ghost" onClick={onCancel}>Annuler</CockpitButton>
      </div>
    </div>
  );
}

/* ---------- Client picker ---------- */

function ClientPicker({
  vendorId, onPick,
}: { vendorId: string; onPick: (client: InvoiceClient) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const { clients, isLoading, refresh } = useInvoiceClients(vendorId, search || undefined);

  const close = () => { setOpen(false); setSearch(''); setCreating(false); };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="h-9 px-3 rounded-lg border border-dashed border-cockpit-outline-variant/60 text-cockpit-on-surface-variant hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors flex items-center gap-1.5 text-xs whitespace-nowrap"
      >
        <User className="w-3.5 h-3.5" />
        Choisir un client existant
      </button>
      {open && (
        <div className="absolute z-20 top-full left-0 mt-1 w-72 max-h-96 overflow-y-auto bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 rounded-xl shadow-lg">
          {creating ? (
            <CreateClientForm
              vendorId={vendorId}
              initialName={search}
              onCreated={(client) => { onPick(client); refresh(); close(); }}
              onCancel={() => setCreating(false)}
            />
          ) : (
            <div className="p-2">
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cockpit-on-surface-variant" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Rechercher un client..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`${cockpitInputClass} h-9 pl-8 text-sm`}
                />
              </div>
              {isLoading ? (
                <p className="text-xs text-cockpit-on-surface-variant text-center py-4">Recherche...</p>
              ) : clients.length === 0 ? (
                <p className="text-xs text-cockpit-on-surface-variant text-center py-3">Aucun client trouvé.</p>
              ) : (
                <div className="space-y-0.5 mb-1">
                  {clients.map((client) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => { onPick(client); close(); }}
                      className="w-full flex flex-col gap-0.5 px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container transition-colors text-left"
                    >
                      <span className="text-sm text-cockpit-on-surface font-medium truncate">{client.name}</span>
                      {client.phone && <span className="text-xs text-cockpit-on-surface-variant">{client.phone}</span>}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="w-full flex items-center gap-1.5 px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container transition-colors text-left text-sm font-semibold text-cockpit-primary-container border-t border-cockpit-outline-variant/20 mt-1 pt-2"
              >
                <Plus className="w-3.5 h-3.5" />
                Créer {search.trim() ? `« ${search.trim()} »` : 'un nouveau client'}
              </button>
            </div>
          )}
        </div>
      )}
      {open && <div className="fixed inset-0 z-10" onClick={close} />}
    </div>
  );
}

/* ---------- Document header preview ---------- */
// Mirrors the PDF's own header layout (logo/identity left, document title +
// number + date right) so what the merchant sees while filling the form is
// the same design that comes out as the final PDF — no surprises later.

const DOCUMENT_TITLES: Record<DocumentType, string> = {
  INVOICE: 'FACTURE',
  PROFORMA: 'DEVIS PROFORMA',
  CREDIT_NOTE: 'AVOIR',
};

function DocumentHeaderPreview({
  vendor, documentType, issueDate, dueDate, validityDays,
}: { vendor: Vendor; documentType: DocumentType; issueDate: string; dueDate: string; validityDays: string }) {
  const formattedDate = issueDate ? new Date(issueDate + 'T00:00:00').toLocaleDateString('fr-FR') : '—';
  return (
    <div className="rounded-xl border border-cockpit-outline-variant/30 bg-cockpit-surface-lowest p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {vendor.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vendor.logo} alt={vendor.name} className="h-12 max-w-[120px] object-contain shrink-0" />
          ) : (
            <p className="font-cockpit-display font-bold text-cockpit-on-surface truncate">{vendor.name}</p>
          )}
          <div className="text-xs text-cockpit-on-surface-variant min-w-0 pt-1">
            {vendor.logo && <p className="font-semibold text-cockpit-on-surface truncate">{vendor.name}</p>}
            {vendor.legal_address && <p className="truncate">{vendor.legal_address}</p>}
            {vendor.phone && <p>Tél : {vendor.phone}</p>}
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="font-cockpit-display text-base font-bold text-cockpit-primary-container">{DOCUMENT_TITLES[documentType]}</p>
          <p className="text-xs text-cockpit-on-surface-variant mt-0.5">N° généré à l&apos;enregistrement</p>
          <p className="text-xs text-cockpit-on-surface-variant">Date d&apos;émission : {formattedDate}</p>
          {documentType === 'PROFORMA' && validityDays && (
            <p className="text-xs text-cockpit-on-surface-variant">Validité : {validityDays} jours</p>
          )}
          {documentType !== 'PROFORMA' && dueDate && (
            <p className="text-xs text-cockpit-on-surface-variant">
              Échéance : {new Date(dueDate + 'T00:00:00').toLocaleDateString('fr-FR')}
            </p>
          )}
        </div>
      </div>
      {!vendor.logo && (
        <p className="mt-2 text-[11px] text-cockpit-on-surface-variant/70">
          Ajoutez un logo dans Paramètres pour qu&apos;il apparaisse ici et sur vos factures.
        </p>
      )}
    </div>
  );
}

/* ---------- New document modal ---------- */

function NewDocumentModal({
  vendor, defaultTvaRate, onClose, onSaved,
}: { vendor: Vendor; defaultTvaRate: string; onClose: () => void; onSaved: () => void }) {
  const vendorId = vendor.id;
  const [documentType, setDocumentType] = useState<DocumentType>('INVOICE');
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [saveAsNewClient, setSaveAsNewClient] = useState(false);
  const [issueDate, setIssueDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState('');
  const [validityDays, setValidityDays] = useState('15');
  const [tvaRate, setTvaRate] = useState(defaultTvaRate);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceItemInput[]>([
    { description: '', quantity: '1', unit_price: '', discount_type: 'NONE', discount_value: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateItem = (index: number, patch: Partial<InvoiceItemInput>) => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  };
  const addItem = () => setItems((prev) => [...prev, { description: '', quantity: '1', unit_price: '', discount_type: 'NONE', discount_value: '' }]);
  const removeItem = (index: number) => setItems((prev) => prev.filter((_, i) => i !== index));
  const pickProduct = (index: number, product: Product, variant: ProductVariant) => {
    const label = variantLabelOf(variant);
    updateItem(index, {
      product: product.pkId,
      variant: variant.pkId,
      description: label ? `${product.name} (${label})` : product.name,
      unit_price: String(variant.promo_price ?? variant.price),
    });
  };
  const pickClient = (client: InvoiceClient) => {
    setClientId(client.id);
    setClientName(client.name);
    setClientPhone(client.phone);
    setClientEmail(client.email);
    setClientAddress(client.address);
    setSaveAsNewClient(false);
  };

  const lineTotal = (it: InvoiceItemInput) => {
    const gross = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
    const discountValue = Number(it.discount_value) || 0;
    if (it.discount_type === 'PERCENT') return gross - (gross * Math.min(discountValue, 100) / 100);
    if (it.discount_type === 'AMOUNT') return Math.max(0, gross - Math.min(discountValue, gross));
    return gross;
  };

  const subtotal = items.reduce((sum, it) => sum + lineTotal(it), 0);
  const tvaAmount = subtotal * (Number(tvaRate) || 0) / 100;
  const total = subtotal + tvaAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const validItems = items
      .filter((it) => it.description.trim() && Number(it.unit_price) > 0)
      .map((it) => ({
        ...it,
        discount_type: it.discount_type ?? 'NONE',
        discount_value: it.discount_type && it.discount_type !== 'NONE' ? (it.discount_value || '0') : '0',
      }));
    if (validItems.length === 0) {
      setError('Ajoutez au moins une ligne avec une désignation et un prix.');
      return;
    }
    setSaving(true);
    try {
      let resolvedClientId = clientId ?? undefined;
      if (!resolvedClientId && saveAsNewClient && clientName.trim()) {
        const saved = await createClient({
          vendor: vendorId,
          name: clientName.trim(),
          phone: clientPhone || undefined,
          email: clientEmail || undefined,
          address: clientAddress || undefined,
        });
        resolvedClientId = saved.id;
      }
      await createInvoiceDocument({
        vendor: vendorId,
        document_type: documentType,
        client: resolvedClientId,
        client_name: clientName,
        client_phone: clientPhone || undefined,
        client_email: clientEmail || undefined,
        client_address: clientAddress || undefined,
        issue_date: issueDate,
        due_date: documentType !== 'PROFORMA' ? (dueDate || undefined) : undefined,
        validity_days: documentType === 'PROFORMA' ? Number(validityDays) || undefined : undefined,
        tva_rate: tvaRate,
        notes: notes || undefined,
        items: validItems,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de créer ce document.'));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">Nouvelle facture / proforma</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-cockpit-on-surface-variant -mt-1">
            <RequiredMark /> Champ obligatoire — les autres sont optionnels.
          </p>
          {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}

          <div className="flex gap-2">
            {(['INVOICE', 'PROFORMA'] as DocumentType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setDocumentType(t)}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-colors ${
                  documentType === t ? 'bg-cockpit-primary-container text-white border-cockpit-primary-container' : 'border-cockpit-outline-variant/40 text-cockpit-on-surface hover:border-cockpit-primary-container'
                }`}
              >
                {DOCUMENT_TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          <DocumentHeaderPreview
            vendor={vendor}
            documentType={documentType}
            issueDate={issueDate}
            dueDate={dueDate}
            validityDays={validityDays}
          />

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className={`${cockpitLabelClass} mb-0`}>
                Client <RequiredMark />
              </label>
              {!clientId && <ClientPicker vendorId={vendorId} onPick={pickClient} />}
            </div>
            {clientId ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-cockpit-outline-variant/40 bg-cockpit-surface-container px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-cockpit-on-surface flex items-center gap-1.5 truncate">
                    <User className="w-3.5 h-3.5 text-cockpit-primary-container shrink-0" />
                    {clientName}
                  </p>
                  {(clientPhone || clientEmail || clientAddress) && (
                    <p className="text-xs text-cockpit-on-surface-variant truncate">
                      {[clientPhone, clientEmail, clientAddress].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => { setClientId(null); setClientName(''); setClientPhone(''); setClientEmail(''); setClientAddress(''); }}
                  className="text-xs font-semibold text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors shrink-0"
                >
                  Changer
                </button>
              </div>
            ) : (
              <>
                <input
                  type="text" required placeholder="Nom du client / entreprise, ex: Hôtel & Spa Terrou-Bi" className={cockpitInputClass}
                  value={clientName}
                  onChange={(e) => { setClientName(e.target.value); setClientId(null); }}
                />
                <FieldHint>Tapez un nom, ou choisissez un client déjà enregistré ci-dessus.</FieldHint>
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <div>
                    <label className={cockpitLabelClass}>Téléphone</label>
                    <input type="tel" placeholder="Optionnel" className={cockpitInputClass} value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} />
                  </div>
                  <div>
                    <label className={cockpitLabelClass}>Email</label>
                    <input type="email" placeholder="Optionnel" className={cockpitInputClass} value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
                  </div>
                </div>
                <div className="mt-2">
                  <label className={cockpitLabelClass}>Adresse</label>
                  <input type="text" placeholder="Optionnel" className={cockpitInputClass} value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} />
                </div>
              </>
            )}
          </div>
          {!clientId && clientName.trim() && (
            <label className="flex items-center gap-2 text-xs text-cockpit-on-surface-variant">
              <input
                type="checkbox" checked={saveAsNewClient}
                onChange={(e) => setSaveAsNewClient(e.target.checked)}
                className="w-3.5 h-3.5 accent-cockpit-primary-container"
              />
              Enregistrer ce client pour le retrouver sur une prochaine facture
            </label>
          )}

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={cockpitLabelClass}>
                Date d&apos;émission <RequiredMark />
              </label>
              <input type="date" required className={cockpitInputClass} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            {documentType === 'PROFORMA' ? (
              <div>
                <label className={cockpitLabelClass}>Validité (jours)</label>
                <input type="number" min="1" placeholder="Optionnel" className={cockpitInputClass} value={validityDays} onChange={(e) => setValidityDays(e.target.value)} />
                <FieldHint>Durée pendant laquelle ce devis reste valable.</FieldHint>
              </div>
            ) : (
              <div>
                <label className={cockpitLabelClass}>Échéance</label>
                <input type="date" placeholder="Optionnel" className={cockpitInputClass} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                <FieldHint>Date limite de paiement.</FieldHint>
              </div>
            )}
            <div>
              <label className={cockpitLabelClass}>TVA (%)</label>
              <input type="number" min="0" max="100" step="0.5" className={cockpitInputClass} value={tvaRate} onChange={(e) => setTvaRate(e.target.value)} />
              <FieldHint>Pré-rempli depuis vos paramètres, modifiable ici.</FieldHint>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className={`${cockpitLabelClass} mb-0`}>
                Lignes <RequiredMark />
              </label>
              <button type="button" onClick={addItem} className="text-xs font-semibold text-cockpit-primary-container hover:underline">
                + Ajouter une ligne
              </button>
            </div>
            <div className="space-y-3">
              {items.map((item, i) => (
                <div key={i} className="border border-cockpit-outline-variant/30 rounded-xl p-2.5 space-y-2">
                  <div className="grid grid-cols-[1fr_80px_120px_32px] gap-2 items-center">
                    <ProductPicker
                      description={item.description}
                      onPick={(product, variant) => pickProduct(i, product, variant)}
                      onDescriptionChange={(value) => updateItem(i, { description: value, product: undefined, variant: undefined })}
                    />
                    <input
                      type="number" min="0" step="1" placeholder="Qté" className={cockpitInputClass}
                      value={item.quantity} onChange={(e) => updateItem(i, { quantity: e.target.value })}
                    />
                    <input
                      type="number" min="0" step="1" placeholder="P.U." className={cockpitInputClass}
                      value={item.unit_price} onChange={(e) => updateItem(i, { unit_price: e.target.value })}
                    />
                    <button
                      type="button" onClick={() => removeItem(i)} disabled={items.length === 1}
                      aria-label="Retirer" className="p-2 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-30 justify-self-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 pl-1">
                    <Percent className="w-3.5 h-3.5 text-cockpit-on-surface-variant shrink-0" />
                    <Select
                      value={item.discount_type ?? 'NONE'}
                      onChange={(e) => updateItem(i, { discount_type: e.target.value as DiscountType, discount_value: e.target.value === 'NONE' ? '' : item.discount_value })}
                      className={`${cockpitSelectClass} h-8 text-xs`}
                      wrapperClassName="w-40"
                    >
                      {(Object.keys(DISCOUNT_TYPE_LABELS) as DiscountType[]).map((dt) => (
                        <option key={dt} value={dt}>{DISCOUNT_TYPE_LABELS[dt]}</option>
                      ))}
                    </Select>
                    {item.discount_type && item.discount_type !== 'NONE' && (
                      <input
                        type="number" min="0" step="1"
                        placeholder={item.discount_type === 'PERCENT' ? '%' : 'FCFA'}
                        className={`${cockpitInputClass} h-8 w-24 text-xs`}
                        value={item.discount_value ?? ''}
                        onChange={(e) => updateItem(i, { discount_value: e.target.value })}
                      />
                    )}
                    <span className="ml-auto text-xs font-semibold text-cockpit-on-surface-variant">
                      {fmtFCFA(lineTotal(item))}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className={cockpitLabelClass}>Notes (optionnel)</label>
            <textarea rows={2} className={`${cockpitInputClass} h-auto resize-none py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="rounded-lg bg-cockpit-surface-container p-3 space-y-1 text-sm">
            <div className="flex justify-between text-cockpit-on-surface-variant">
              <span>Sous-total HT</span><span>{fmtFCFA(subtotal)}</span>
            </div>
            <div className="flex justify-between text-cockpit-on-surface-variant">
              <span>TVA ({tvaRate || 0}%)</span><span>{fmtFCFA(tvaAmount)}</span>
            </div>
            <div className="flex justify-between font-bold text-cockpit-on-surface pt-1 border-t border-cockpit-outline-variant/30">
              <span>Total TTC</span><span>{fmtFCFA(total)}</span>
            </div>
          </div>

          <CockpitButton type="submit" disabled={saving} className="w-full">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? 'Création...' : `Créer ${documentType === 'PROFORMA' ? 'le devis' : 'la facture'}`}
          </CockpitButton>
        </form>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

const TABS: { key: string; label: string }[] = [
  { key: '', label: 'Toutes' },
  { key: 'INVOICE', label: 'Factures' },
  { key: 'PROFORMA', label: 'Proformas' },
  { key: 'CREDIT_NOTE', label: 'Avoirs' },
];

const VendeurFacturationPage = () => {
  const { vendor } = useVendor();
  const gate = usePlanGate();
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { documents, isLoading, refresh } = useInvoiceDocuments(vendor?.id, { type: typeFilter || undefined, status: statusFilter || undefined, search: search || undefined });
  const { summary, isLoading: summaryLoading, refresh: refreshSummary } = useInvoiceSummary(vendor?.id);

  const counts = useMemo(() => {
    const c: Record<string, number> = { '': documents.length };
    documents.forEach((d) => { c[d.document_type] = (c[d.document_type] ?? 0) + 1; });
    return c;
  }, [documents]);

  const handleChange = () => { refresh(); refreshSummary(); };

  const handleAction = async (fn: () => Promise<InvoiceDocument>, id: string) => {
    setActioningId(id);
    setError(null);
    try {
      await fn();
      handleChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'effectuer cette action."));
    } finally {
      setActioningId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce document ?')) return;
    setActioningId(id);
    try {
      await deleteInvoiceDocument(id);
      handleChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de supprimer ce document.'));
    } finally {
      setActioningId(null);
    }
  };

  if (!vendor) return null;
  if (!vendor.my_permissions?.orders) return <NoSectionAccess />;

  return (
    <div className="font-cockpit-body">
      <PlanLockedBanner feature="invoicing" />
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-1">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-cockpit-on-surface-variant/70 mb-1">
            Finances &amp; Documents <span className="mx-1 text-cockpit-outline-variant">/</span> Facturation &amp; Devis
          </p>
          <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Factures &amp; Devis Proforma</h1>
          <p className="text-sm text-cockpit-on-surface-variant mt-1 max-w-xl">
            Émettez des factures, créez des devis proforma pour vos clients et gérez vos avoirs.
          </p>
        </div>
        <CockpitButton type="button" onClick={gate.withFeature('invoicing', () => setShowNewModal(true))}>
          <Plus className="w-4 h-4" />
          Nouvelle facture / proforma
        </CockpitButton>
      </div>

      {error && (
        <p className="my-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 my-6">
        <CockpitStat
          label="Facturé ce mois"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : fmtFCFA(summary?.month_invoiced_total ?? 0)}
          icon={<Landmark className="w-4 h-4" />}
          iconBg="bg-cockpit-secondary-container/60"
          iconColor="text-cockpit-secondary"
        />
        <CockpitStat
          label="Proformas en attente"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : `${summary?.pending_proforma_count ?? 0} devis`}
          hint={summary ? `Valeur : ${fmtFCFA(summary.pending_proforma_value)}` : undefined}
          icon={<Clock className="w-4 h-4" />}
          iconBg="bg-cockpit-primary-fixed/40"
        />
        <CockpitStat
          label="Impayées / échéance"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : fmtFCFA(summary?.overdue_value ?? 0)}
          hint={summary ? `${summary.overdue_count} facture${summary.overdue_count > 1 ? 's' : ''}` : undefined}
          icon={<Ban className="w-4 h-4" />}
          iconBg="bg-cockpit-error-container"
          iconColor="text-cockpit-error"
        />
        <CockpitStat
          label="Identité légale"
          value={summaryLoading ? <Skeleton className="h-7 w-24" /> : (summary?.has_legal_identity ? 'Renseignée' : 'À compléter')}
          hint={summary?.has_legal_identity ? 'NINEA/RCCM affichés sur vos factures' : 'Ajoutez votre NINEA dans Paramètres'}
          icon={<ShieldCheck className="w-4 h-4" />}
          iconBg="bg-cockpit-primary-fixed/50"
        />
      </div>

      <CockpitCard>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-1 bg-cockpit-surface-container p-1 rounded-xl">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                  typeFilter === tab.key ? 'bg-cockpit-surface-lowest text-cockpit-primary-container shadow-sm' : 'text-cockpit-on-surface-variant hover:text-cockpit-on-surface'
                }`}
              >
                {tab.label} {counts[tab.key] !== undefined ? `(${counts[tab.key]})` : ''}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Rechercher client, n° doc..."
              className={`${cockpitInputClass} w-56`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={cockpitSelectClass}
              wrapperClassName="w-44"
            >
              <option value="">Tous les statuts</option>
              {Object.entries(DOCUMENT_STATUS_LABELS).map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : documents.length === 0 ? (
          <div className="py-12 text-center">
            <FileText className="w-10 h-10 text-cockpit-on-surface-variant/50 mx-auto mb-3" />
            <p className="text-sm text-cockpit-on-surface-variant">Aucun document pour l&apos;instant.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30 text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                  <th className="px-3 py-3">N° Document</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Client</th>
                  <th className="px-3 py-3">Émission</th>
                  <th className="px-3 py-3 text-right">Montant TTC</th>
                  <th className="px-3 py-3">Statut</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cockpit-outline-variant/20">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-cockpit-surface-low transition-colors">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <p className="font-semibold text-cockpit-on-surface">#{doc.number}</p>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full uppercase ${TYPE_STYLE[doc.document_type]}`}>
                        {DOCUMENT_TYPE_LABELS[doc.document_type]}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <p className="text-cockpit-on-surface truncate max-w-[180px]">{doc.client_name}</p>
                      {doc.client_phone && <p className="text-xs text-cockpit-on-surface-variant">{doc.client_phone}</p>}
                    </td>
                    <td className="px-3 py-3 text-cockpit-on-surface-variant whitespace-nowrap">
                      {new Date(doc.issue_date + 'T00:00:00').toLocaleDateString('fr-FR')}
                      {doc.due_date && (
                        <div className="text-xs">Échéance : {new Date(doc.due_date + 'T00:00:00').toLocaleDateString('fr-FR')}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-cockpit-on-surface whitespace-nowrap">
                      {fmtFCFA(doc.total_ttc)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${STATUS_STYLE[doc.status]}`}>
                        {DOCUMENT_STATUS_LABELS[doc.status]}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {doc.document_type === 'PROFORMA' && doc.status !== 'CONVERTED' && (
                          <button
                            type="button"
                            onClick={() => handleAction(() => convertProformaToInvoice(doc.id), doc.id)}
                            disabled={actioningId === doc.id}
                            title="Convertir en facture"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cockpit-primary-fixed/40 text-cockpit-primary-container text-xs font-semibold hover:bg-cockpit-primary-fixed/60 transition-colors disabled:opacity-50"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            Convertir
                          </button>
                        )}
                        {doc.status === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => handleAction(() => markDocumentSent(doc.id), doc.id)}
                            disabled={actioningId === doc.id}
                            title="Marquer envoyée"
                            className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {doc.document_type !== 'PROFORMA' && (doc.status === 'SENT' || doc.status === 'OVERDUE') && (
                          <button
                            type="button"
                            onClick={() => handleAction(() => markDocumentPaid(doc.id), doc.id)}
                            disabled={actioningId === doc.id}
                            title="Marquer payée"
                            className="p-1.5 rounded-lg text-cockpit-success hover:bg-cockpit-success-container transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        {doc.pdf_url && (
                          <a
                            href={doc.pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            title="Télécharger PDF"
                            className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        )}
                        {doc.status === 'DRAFT' && (
                          <button
                            type="button"
                            onClick={() => handleDelete(doc.id)}
                            disabled={actioningId === doc.id}
                            title="Supprimer"
                            className="p-1.5 rounded-lg text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CockpitCard>

      {showNewModal && vendor && (
        <NewDocumentModal
          vendor={vendor}
          defaultTvaRate={vendor.default_tva_rate}
          onClose={() => setShowNewModal(false)}
          onSaved={handleChange}
        />
      )}
    </div>
  );
};

export default VendeurFacturationPage;
