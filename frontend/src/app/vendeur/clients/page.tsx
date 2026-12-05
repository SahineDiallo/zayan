'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download, FileSpreadsheet, Image as ImageIcon, Loader2, MessageCircle, Package, Pencil, Phone, Plus, Search,
  Send, Trash2, Upload, User, X,
} from 'lucide-react';
import {
  useInvoiceClients, useClientHistory, createClient, updateClient, deleteClient, backfillClientsFromOrders,
  previewClientImport, importClients,
  DOCUMENT_TYPE_LABELS, DOCUMENT_STATUS_LABELS,
  type InvoiceClient, type InvoiceClientInput, type ImportPreview, type ImportSummary,
} from '@/src/hooks/useInvoicing';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorProducts } from '@/src/hooks/useVendorProducts';
import {
  uploadMarketingImage, deleteMarketingImage, sendMarketingMessage,
  type MarketingImage,
} from '@/src/hooks/useMarketingMessage';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
import PlanLockedBanner from '@/src/components/vendeur/PlanLockedBanner';
import { usePlanGate } from '@/src/hooks/usePlanGate';
import { Skeleton } from '@/src/components/ui/skeleton';
import type { Product } from '@/src/lib/api';

const formatFCFA = (n: string | number) => `${Math.round(Number(n)).toLocaleString('fr-FR')} FCFA`;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/* ---------- Product picker (for the marketing message) ---------- */

function MessageProductPicker({ selected, onSelect }: { selected: Product | null; onSelect: (p: Product | null) => void }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { products, isLoading } = useVendorProducts({ search, isActive: true });

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${cockpitInputClass} flex items-center justify-between text-left`}
      >
        {selected ? (
          <span className="flex items-center gap-2 truncate">
            {selected.image && <img src={selected.image} alt="" className="w-5 h-5 rounded object-cover shrink-0" />}
            <span className="truncate">{selected.name}</span>
          </span>
        ) : (
          <span className="text-cockpit-on-surface-variant">Aucun produit (message libre)</span>
        )}
        <Package className="w-4 h-4 text-cockpit-on-surface-variant shrink-0" />
      </button>
      {open && (
        <div className="absolute z-20 top-full left-0 mt-1 w-full max-h-72 overflow-y-auto bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 rounded-xl shadow-lg p-2">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cockpit-on-surface-variant" />
            <input
              type="text" autoFocus placeholder="Rechercher un produit..." value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${cockpitInputClass} h-9 pl-8 text-sm`}
            />
          </div>
          {selected && (
            <button
              type="button"
              onClick={() => { onSelect(null); setOpen(false); }}
              className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container text-xs text-cockpit-on-surface-variant border-b border-cockpit-outline-variant/20 mb-1"
            >
              Retirer le produit (message libre)
            </button>
          )}
          {isLoading ? (
            <p className="text-xs text-cockpit-on-surface-variant text-center py-4">Recherche...</p>
          ) : products.length === 0 ? (
            <p className="text-xs text-cockpit-on-surface-variant text-center py-4">Aucun produit trouvé.</p>
          ) : (
            <div className="space-y-0.5">
              {products.map((product) => (
                <button
                  key={product.pkId}
                  type="button"
                  onClick={() => { onSelect(product); setOpen(false); setSearch(''); }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container transition-colors text-left"
                >
                  {product.image && <img src={product.image} alt="" className="w-8 h-8 rounded object-cover shrink-0" />}
                  <span className="text-sm text-cockpit-on-surface truncate flex-1">{product.name}</span>
                  <span className="text-xs font-semibold text-cockpit-on-surface-variant shrink-0">
                    {Math.round(Number(product.min_price)).toLocaleString('fr-FR')} F
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {open && <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />}
    </div>
  );
}

/* ---------- Send marketing message modal ---------- */

function SendMarketingMessageModal({
  vendorId, recipients, onClose,
}: { vendorId: string; recipients: InvoiceClient[]; onClose: () => void }) {
  const [product, setProduct] = useState<Product | null>(null);
  const [message, setMessage] = useState('');
  const [uploaded, setUploaded] = useState<MarketingImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: string[]; failed: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const img = await uploadMarketingImage(vendorId, file);
        setUploaded((prev) => [...prev, img]);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'envoyer cette image."));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveImage = async (id: string) => {
    setUploaded((prev) => prev.filter((i) => i.id !== id));
    try {
      await deleteMarketingImage(id);
    } catch {
      // best-effort cleanup — not worth blocking the UI over
    }
  };

  const handleSend = async () => {
    if (!message.trim()) {
      setError('Écrivez un message avant d’envoyer.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await sendMarketingMessage({
        customer_phones: recipients.map((r) => r.phone).filter(Boolean),
        message: message.trim(),
        product: product?.pkId,
        image_ids: uploaded.map((i) => i.id),
      });
      setResult(res);
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'envoyer le message."));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-cockpit-primary-container" />
            Message marketing WhatsApp
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>

        {result ? (
          <div className="p-6 space-y-4">
            <p className="text-sm text-cockpit-on-surface">
              Message envoyé à <strong>{result.sent.length}</strong> client{result.sent.length > 1 ? 's' : ''}
              {result.failed.length > 0 && <>, échec pour <strong>{result.failed.length}</strong></>}.
            </p>
            {result.failed.length > 0 && (
              <p className="text-xs text-cockpit-on-surface-variant">
                Numéros en échec : {result.failed.join(', ')}
              </p>
            )}
            <CockpitButton type="button" onClick={onClose} className="w-full">Fermer</CockpitButton>
          </div>
        ) : (
          <div className="p-6 space-y-4">
            <div>
              <p className={cockpitLabelClass}>Destinataires</p>
              <div className="flex flex-wrap gap-1.5">
                {recipients.map((r) => (
                  <span key={r.id} className="text-xs bg-cockpit-surface-container text-cockpit-on-surface-variant px-2 py-1 rounded-full">
                    {r.name || r.phone}
                  </span>
                ))}
              </div>
            </div>

            {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}

            <div>
              <label className={cockpitLabelClass}>Produit à partager (optionnel)</label>
              <MessageProductPicker selected={product} onSelect={setProduct} />
              {product && (
                <p className="mt-1 text-xs text-cockpit-on-surface-variant">
                  Le lien vers la fiche produit sera ajouté automatiquement au message.
                </p>
              )}
            </div>

            <div>
              <label className={cockpitLabelClass}>Message</label>
              <textarea
                rows={4}
                placeholder="Ex: Bonjour ! Notre nouvelle collection vient d'arriver, j'ai pensé à vous..."
                className={`${cockpitInputClass} h-auto resize-none py-2`}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>

            <div>
              <label className={cockpitLabelClass}>Images jointes</label>
              <div className="flex flex-wrap gap-2">
                {product?.image && (
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-cockpit-outline-variant/40">
                    <img src={product.image} alt="" className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-black/50 text-white text-[9px] text-center py-0.5">Produit</span>
                  </div>
                )}
                {uploaded.map((img) => (
                  <div key={img.id} className="relative w-16 h-16 rounded-lg overflow-hidden border border-cockpit-outline-variant/40 group">
                    <img src={img.image_url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img.id)}
                      className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                      aria-label="Retirer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-16 h-16 rounded-lg border border-dashed border-cockpit-outline-variant/60 flex flex-col items-center justify-center gap-1 text-cockpit-on-surface-variant hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors disabled:opacity-50"
                >
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  <span className="text-[9px]">Ajouter</span>
                </button>
                <input
                  ref={fileInputRef} type="file" accept="image/*" multiple className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
              </div>
              <p className="mt-1 text-xs text-cockpit-on-surface-variant flex items-center gap-1">
                <ImageIcon className="w-3 h-3" />
                La photo du produit est jointe automatiquement si vous en choisissez un.
              </p>
            </div>

            <CockpitButton type="button" onClick={handleSend} disabled={sending || uploading} className="w-full">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {sending ? 'Envoi...' : `Envoyer à ${recipients.length} client${recipients.length > 1 ? 's' : ''}`}
            </CockpitButton>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Create / edit client modal ---------- */

function ClientFormModal({
  vendorId, client, onClose, onSaved,
}: { vendorId: string; client: InvoiceClient | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(client?.name ?? '');
  const [phone, setPhone] = useState(client?.phone ?? '');
  const [email, setEmail] = useState(client?.email ?? '');
  const [address, setAddress] = useState(client?.address ?? '');
  const [notes, setNotes] = useState(client?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Le nom du client est requis.');
      return;
    }
    setSaving(true);
    setError(null);
    const input: InvoiceClientInput = {
      vendor: vendorId,
      name: name.trim(),
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    try {
      if (client) {
        await updateClient(client.id, input);
      } else {
        await createClient(input);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible d’enregistrer ce client.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">
            {client ? 'Modifier le client' : 'Nouveau client'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}
          <div>
            <label className={cockpitLabelClass}>
              Nom du client / entreprise <span className="text-cockpit-error">*</span>
            </label>
            <input type="text" required autoFocus className={cockpitInputClass} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={cockpitLabelClass}>Téléphone</label>
              <input type="tel" placeholder="Optionnel" className={cockpitInputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div>
              <label className={cockpitLabelClass}>Email</label>
              <input type="email" placeholder="Optionnel" className={cockpitInputClass} value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div>
            <label className={cockpitLabelClass}>Adresse</label>
            <input type="text" placeholder="Optionnel" className={cockpitInputClass} value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div>
            <label className={cockpitLabelClass}>Notes</label>
            <textarea rows={2} placeholder="Optionnel" className={`${cockpitInputClass} h-auto resize-none py-2`} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <CockpitButton type="submit" disabled={saving} className="w-full">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </CockpitButton>
        </form>
      </div>
    </div>
  );
}

/* ---------- Client detail drawer (order + invoice history) ---------- */

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: 'En attente', CONFIRMED: 'Confirmée', PROCESSING: 'En traitement',
  SHIPPED: 'Expédiée', DELIVERED: 'Livrée', CANCELLED: 'Annulée', REFUNDED: 'Remboursée',
};

function ClientDetailDrawer({
  client, onClose, onEdit, onDeleted,
}: { client: InvoiceClient; onClose: () => void; onEdit: () => void; onDeleted: () => void }) {
  const { history, isLoading } = useClientHistory(client.id);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!confirm(`Supprimer ${client.name} ?`)) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteClient(client.id);
      onDeleted();
      onClose();
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de supprimer ce client.'));
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest shadow-xl w-full max-w-lg h-full overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20 sticky top-0 bg-cockpit-surface-lowest z-10">
          <div className="min-w-0">
            <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface truncate">{client.name}</h2>
            <div className="flex items-center gap-3 mt-0.5 text-xs text-cockpit-on-surface-variant">
              {client.phone && <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{client.phone}</span>}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={onEdit} aria-label="Modifier" className="p-2 rounded-lg hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
              <Pencil className="w-4 h-4" />
            </button>
            <button type="button" onClick={handleDelete} disabled={deleting} aria-label="Supprimer" className="p-2 rounded-lg hover:bg-cockpit-error-container text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors disabled:opacity-50">
              {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            </button>
            <button type="button" onClick={onClose} aria-label="Fermer" className="p-2 rounded-lg hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}

          {(client.email || client.address || client.notes) && (
            <div className="rounded-xl border border-cockpit-outline-variant/30 p-4 space-y-1 text-sm">
              {client.email && <p className="text-cockpit-on-surface-variant">{client.email}</p>}
              {client.address && <p className="text-cockpit-on-surface-variant">{client.address}</p>}
              {client.notes && <p className="text-cockpit-on-surface-variant italic mt-2">{client.notes}</p>}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-cockpit-surface-container p-3">
                  <p className="text-xs text-cockpit-on-surface-variant">Commandes</p>
                  <p className="text-lg font-bold text-cockpit-on-surface">{history?.orders.length ?? 0}</p>
                </div>
                <div className="rounded-xl bg-cockpit-surface-container p-3">
                  <p className="text-xs text-cockpit-on-surface-variant">Total dépensé</p>
                  <p className="text-lg font-bold text-cockpit-on-surface">{formatFCFA(history?.orders_total_spent ?? 0)}</p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-bold text-cockpit-on-surface mb-2">Historique des commandes</h3>
                {!history || history.orders.length === 0 ? (
                  <p className="text-sm text-cockpit-on-surface-variant">Aucune commande pour ce client.</p>
                ) : (
                  <div className="space-y-2">
                    {history.orders.map((o) => (
                      <div key={o.order_number} className="flex items-center justify-between gap-3 border border-cockpit-outline-variant/30 rounded-lg px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-cockpit-on-surface truncate">#{o.order_number}</p>
                          <p className="text-xs text-cockpit-on-surface-variant">
                            {formatDate(o.created_at)} · {ORDER_STATUS_LABELS[o.status] ?? o.status} · {o.item_count} article{o.item_count > 1 ? 's' : ''}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-cockpit-on-surface shrink-0">{formatFCFA(o.total)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-bold text-cockpit-on-surface mb-2">Factures &amp; devis</h3>
                {!history || history.documents.length === 0 ? (
                  <p className="text-sm text-cockpit-on-surface-variant">Aucun document de facturation pour ce client.</p>
                ) : (
                  <div className="space-y-2">
                    {history.documents.map((d) => (
                      <div key={d.id} className="flex items-center justify-between gap-3 border border-cockpit-outline-variant/30 rounded-lg px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-cockpit-on-surface truncate">#{d.number}</p>
                          <p className="text-xs text-cockpit-on-surface-variant">
                            {DOCUMENT_TYPE_LABELS[d.document_type]} · {DOCUMENT_STATUS_LABELS[d.status]}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-semibold text-cockpit-on-surface">{formatFCFA(d.total_ttc)}</span>
                          {d.pdf_url && (
                            <a href={d.pdf_url} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Import flow (Odoo-style field mapping) ---------- */

function downloadExampleTemplate() {
  const headers = ['Nom', 'Téléphone', 'Email', 'Adresse', 'Notes'];
  const example = ['Awa Ba', '770001122', 'awa.ba@example.com', 'Sacré-Coeur, Dakar', 'Cliente fidèle'];
  const csv = [headers, example].map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'exemple-clients.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function ImportClientsModal({
  vendorId, onClose, onImported,
}: { vendorId: string; onClose: () => void; onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (selected: File | undefined) => {
    if (!selected) return;
    setFile(selected);
    setError(null);
    setLoadingPreview(true);
    try {
      const result = await previewClientImport(vendorId, selected);
      setPreview(result);
      setMapping(result.mapping);
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de lire ce fichier.'));
      setFile(null);
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const result = await importClients(vendorId, file, mapping);
      setSummary(result);
      onImported();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'importer ce fichier."));
    } finally {
      setImporting(false);
    }
  };

  const mappedFields = new Set(Object.values(mapping).filter(Boolean));
  const hasNameMapped = mappedFields.has('name');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-cockpit-primary-container" />
            Importer des clients
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {summary ? (
            <div className="space-y-4">
              <p className="text-sm text-cockpit-on-surface">
                <strong>{summary.created}</strong> client{summary.created > 1 ? 's' : ''} importé{summary.created > 1 ? 's' : ''}.
              </p>
              {summary.skipped_duplicate_count > 0 && (
                <p className="text-sm text-cockpit-on-surface-variant">
                  {summary.skipped_duplicate_count} ligne{summary.skipped_duplicate_count > 1 ? 's' : ''} ignorée{summary.skipped_duplicate_count > 1 ? 's' : ''} (numéro déjà existant) :{' '}
                  {summary.skipped_duplicate.map((s) => s.name).join(', ')}
                </p>
              )}
              {summary.skipped_no_name > 0 && (
                <p className="text-sm text-cockpit-on-surface-variant">
                  {summary.skipped_no_name} ligne{summary.skipped_no_name > 1 ? 's' : ''} ignorée{summary.skipped_no_name > 1 ? 's' : ''} (nom manquant).
                </p>
              )}
              <CockpitButton type="button" onClick={onClose} className="w-full">Fermer</CockpitButton>
            </div>
          ) : !preview ? (
            <div className="space-y-4">
              <p className="text-sm text-cockpit-on-surface-variant">
                Importez votre base de données clients existante depuis un fichier Excel (.xlsx) ou CSV.
                Vous pourrez ensuite indiquer quelle colonne correspond à quel champ.
              </p>
              <button
                type="button"
                onClick={downloadExampleTemplate}
                className="flex items-center gap-2 text-sm font-semibold text-cockpit-primary-container hover:underline"
              >
                <Download className="w-4 h-4" />
                Télécharger un exemple de fichier
              </button>
              {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loadingPreview}
                className="w-full border-2 border-dashed border-cockpit-outline-variant/50 rounded-xl p-8 flex flex-col items-center gap-2 text-cockpit-on-surface-variant hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors disabled:opacity-50"
              >
                {loadingPreview ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
                <span className="text-sm font-semibold">{loadingPreview ? 'Lecture du fichier...' : 'Choisir un fichier .xlsx ou .csv'}</span>
              </button>
              <input
                ref={fileInputRef} type="file" accept=".xlsx,.xlsm,.csv" className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-cockpit-on-surface-variant">
                {preview.total_rows} ligne{preview.total_rows > 1 ? 's' : ''} détectée{preview.total_rows > 1 ? 's' : ''}. Associez chaque colonne de votre fichier à un champ.
              </p>
              {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}

              <div className="border border-cockpit-outline-variant/40 rounded-xl overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-cockpit-surface-low border-b border-cockpit-outline-variant/30">
                      {preview.headers.map((h) => (
                        <th key={h} className="px-3 py-2 text-left font-semibold text-cockpit-on-surface-variant whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                    <tr className="border-b border-cockpit-outline-variant/30">
                      {preview.headers.map((h) => (
                        <th key={h} className="px-2 py-2">
                          <select
                            value={mapping[h] ?? ''}
                            onChange={(e) => setMapping((prev) => ({ ...prev, [h]: e.target.value || null }))}
                            className="w-full text-xs border border-cockpit-outline-variant/40 rounded-lg px-2 py-1.5 bg-cockpit-surface-lowest"
                          >
                            <option value="">Ignorer</option>
                            {preview.field_choices.map((f) => (
                              <option key={f.key} value={f.key}>{f.label}</option>
                            ))}
                          </select>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.preview_rows.map((row, i) => (
                      <tr key={i} className="border-b border-cockpit-outline-variant/20 last:border-0">
                        {row.map((cell, j) => (
                          <td key={j} className="px-3 py-2 text-cockpit-on-surface-variant whitespace-nowrap">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!hasNameMapped && (
                <p className="text-xs text-cockpit-error">Associez au moins une colonne au champ « Nom du client ».</p>
              )}

              <div className="flex items-center gap-2">
                <CockpitButton type="button" variant="secondary" onClick={() => { setPreview(null); setFile(null); }}>
                  Changer de fichier
                </CockpitButton>
                <CockpitButton type="button" onClick={handleImport} disabled={importing || !hasNameMapped} className="flex-1">
                  {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                  {importing ? 'Import...' : `Importer ${preview.total_rows} ligne${preview.total_rows > 1 ? 's' : ''}`}
                </CockpitButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

const VendeurClientsPage = () => {
  const { vendor } = useVendor();
  const gate = usePlanGate();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showSendModal, setShowSendModal] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [editingClient, setEditingClient] = useState<InvoiceClient | null>(null);
  const [detailClientId, setDetailClientId] = useState<string | null>(null);
  const [backfilled, setBackfilled] = useState(false);

  const { clients, isLoading, refresh } = useInvoiceClients(vendor?.id, search || undefined);
  const detailClient = useMemo(() => clients.find((c) => c.id === detailClientId) ?? null, [clients, detailClientId]);

  // One-time, idempotent: converts past marketplace buyers (order history by
  // phone) into real, editable Client rows the first time this page loads
  // for this vendor — backend already skips any phone it's seen before.
  useEffect(() => {
    if (!vendor?.id || backfilled) return;
    setBackfilled(true);
    backfillClientsFromOrders(vendor.id).then((res) => {
      if (res.created > 0) refresh();
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor?.id, backfilled]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === clients.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(clients.map((c) => c.id)));
    }
  };

  const selectedClients = useMemo(() => clients.filter((c) => selected.has(c.id)), [clients, selected]);

  const handleChange = () => {
    refresh();
    setSelected(new Set());
  };

  if (!vendor) return null;

  return (
    <div className="font-cockpit-body">
      <PlanLockedBanner feature="clients_page" />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Clients</h1>
        <div className="flex items-center gap-2">
          {selected.size > 0 && (
            <CockpitButton type="button" onClick={() => setShowSendModal(true)}>
              <MessageCircle className="w-4 h-4" />
              Message ({selected.size})
            </CockpitButton>
          )}
          <CockpitButton type="button" variant="secondary" onClick={gate.withFeature('clients_page', () => setShowImportModal(true))}>
            <FileSpreadsheet className="w-4 h-4" />
            Importer
          </CockpitButton>
          <CockpitButton type="button" onClick={gate.withFeature('clients_page', () => { setEditingClient(null); setShowFormModal(true); })}>
            <Plus className="w-4 h-4" />
            Nouveau client
          </CockpitButton>
        </div>
      </div>

      <p className="text-sm text-cockpit-on-surface-variant mb-6">
        Cliquez sur un client pour voir son historique complet de commandes et de factures.
      </p>

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant" />
        <input
          type="text"
          placeholder="Rechercher par nom ou téléphone..."
          className={`${cockpitInputClass} pl-9`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      ) : clients.length === 0 ? (
        <p className="text-sm text-cockpit-on-surface-variant">
          Aucun client pour l&apos;instant. Ajoutez-en un ou importez votre base existante.
        </p>
      ) : (
        <div className="border border-cockpit-outline-variant/40 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-cockpit-outline-variant/40 bg-cockpit-surface-low text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={clients.length > 0 && selected.size === clients.length}
                    onChange={toggleAll}
                    onClick={(e) => e.stopPropagation()}
                    className="w-3.5 h-3.5 accent-cockpit-primary-container"
                    aria-label="Tout sélectionner"
                  />
                </th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cockpit-outline-variant/20">
              {clients.map((c) => (
                <tr
                  key={c.id}
                  className={`hover:bg-cockpit-surface-low cursor-pointer ${selected.has(c.id) ? 'bg-cockpit-primary-fixed/10' : ''}`}
                  onClick={() => setDetailClientId(c.id)}
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.has(c.id)}
                      onChange={() => toggle(c.id)}
                      className="w-3.5 h-3.5 accent-cockpit-primary-container"
                    />
                  </td>
                  <td className="px-4 py-3 font-medium text-cockpit-on-surface">
                    <div className="flex items-center gap-2">
                      <User className="w-3.5 h-3.5 text-cockpit-on-surface-variant shrink-0" />
                      {c.name}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-cockpit-on-surface-variant">{c.phone || '—'}</td>
                  <td className="px-4 py-3 text-cockpit-on-surface-variant">{c.email || '—'}</td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => { setEditingClient(c); setShowFormModal(true); }}
                        aria-label="Modifier"
                        className="p-1.5 rounded-lg hover:bg-cockpit-surface-container text-cockpit-on-surface-variant"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showSendModal && selectedClients.length > 0 && (
        <SendMarketingMessageModal
          vendorId={vendor.id}
          recipients={selectedClients}
          onClose={() => { setShowSendModal(false); setSelected(new Set()); }}
        />
      )}

      {showFormModal && (
        <ClientFormModal
          vendorId={vendor.id}
          client={editingClient}
          onClose={() => setShowFormModal(false)}
          onSaved={handleChange}
        />
      )}

      {showImportModal && (
        <ImportClientsModal
          vendorId={vendor.id}
          onClose={() => setShowImportModal(false)}
          onImported={refresh}
        />
      )}

      {detailClient && (
        <ClientDetailDrawer
          client={detailClient}
          onClose={() => setDetailClientId(null)}
          onEdit={() => { setEditingClient(detailClient); setShowFormModal(true); }}
          onDeleted={handleChange}
        />
      )}
    </div>
  );
};

export default VendeurClientsPage;
