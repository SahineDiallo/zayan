'use client';

import { useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, MessageCircle, Package, Search, Send, Trash2, Trophy, Upload, X } from 'lucide-react';
import { useVendorClients, type VendorClient } from '@/src/hooks/useVendorClients';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorProducts } from '@/src/hooks/useVendorProducts';
import {
  uploadMarketingImage, deleteMarketingImage, sendMarketingMessage,
  type MarketingImage,
} from '@/src/hooks/useMarketingMessage';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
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
}: { vendorId: string; recipients: VendorClient[]; onClose: () => void }) {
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
        customer_phones: recipients.map((r) => r.customer_phone),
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
                  <span key={r.customer_phone} className="text-xs bg-cockpit-surface-container text-cockpit-on-surface-variant px-2 py-1 rounded-full">
                    {r.customer_name || r.customer_phone}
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

/* ---------- Page ---------- */

const VendeurClientsPage = () => {
  const { vendor } = useVendor();
  const { clients, isLoading } = useVendorClients();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showSendModal, setShowSendModal] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) => c.customer_name.toLowerCase().includes(q) || c.customer_phone.includes(q)
    );
  }, [clients, search]);

  const toggle = (phone: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(phone)) next.delete(phone);
      else next.add(phone);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((c) => c.customer_phone)));
    }
  };

  const selectedClients = filtered.filter((c) => selected.has(c.customer_phone));

  return (
    <div className="font-cockpit-body">
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Clients</h1>
        {selected.size > 0 && (
          <CockpitButton type="button" onClick={() => setShowSendModal(true)}>
            <MessageCircle className="w-4 h-4" />
            Envoyer un message ({selected.size})
          </CockpitButton>
        )}
      </div>

      <p className="text-sm text-cockpit-on-surface-variant mb-6">
        Vos clientes classées par montant dépensé — sélectionnez-en une ou plusieurs pour leur envoyer une offre par WhatsApp.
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
      ) : filtered.length === 0 ? (
        <p className="text-sm text-cockpit-on-surface-variant">
          {clients.length === 0 ? 'Aucune vente enregistrée pour le moment.' : 'Aucun client ne correspond à cette recherche.'}
        </p>
      ) : (
        <div className="border border-cockpit-outline-variant/40 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-cockpit-outline-variant/40 bg-cockpit-surface-low text-left text-xs font-semibold text-cockpit-on-surface-variant uppercase tracking-wide">
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selected.size === filtered.length}
                    onChange={toggleAll}
                    className="w-3.5 h-3.5 accent-cockpit-primary-container"
                    aria-label="Tout sélectionner"
                  />
                </th>
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3 text-center">Commandes</th>
                <th className="px-4 py-3">Dernière commande</th>
                <th className="px-4 py-3 text-right">Total dépensé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cockpit-outline-variant/20">
              {filtered.map((client, i) => (
                <tr
                  key={client.customer_phone}
                  className={`hover:bg-cockpit-surface-low cursor-pointer ${selected.has(client.customer_phone) ? 'bg-cockpit-primary-fixed/10' : ''}`}
                  onClick={() => toggle(client.customer_phone)}
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selected.has(client.customer_phone)}
                      onChange={() => toggle(client.customer_phone)}
                      className="w-3.5 h-3.5 accent-cockpit-primary-container"
                    />
                  </td>
                  <td className="px-4 py-3 font-medium text-cockpit-on-surface">
                    <div className="flex items-center gap-2">
                      {i === 0 && <Trophy className="w-4 h-4 text-cockpit-primary-container shrink-0" />}
                      {client.customer_name || 'Client'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-cockpit-on-surface-variant">{client.customer_phone}</td>
                  <td className="px-4 py-3 text-center text-cockpit-on-surface-variant">{client.order_count}</td>
                  <td className="px-4 py-3 text-cockpit-on-surface-variant">{formatDate(client.last_order_at)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-cockpit-on-surface">
                    {formatFCFA(client.total_spent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showSendModal && vendor && selectedClients.length > 0 && (
        <SendMarketingMessageModal
          vendorId={vendor.id}
          recipients={selectedClients}
          onClose={() => { setShowSendModal(false); setSelected(new Set()); }}
        />
      )}
    </div>
  );
};

export default VendeurClientsPage;
