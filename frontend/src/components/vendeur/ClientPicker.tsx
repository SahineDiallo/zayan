'use client';

import { useState } from 'react';
import { Loader2, Plus, Search, User, X } from 'lucide-react';
import { useInvoiceClients, createClient, type InvoiceClient } from '@/src/hooks/useInvoicing';
import { cockpitInputClass } from '@/src/components/cockpit/Input';
import { extractErrorMessage } from '@/src/lib/errors';

interface ClientPickerProps {
  vendorId: string;
  selected: InvoiceClient | null;
  onSelect: (client: InvoiceClient | null) => void;
}

// Odoo-style: search the vendor's own client book, pick one, or create a
// new one inline (right from the "no results" state) without leaving the
// POS flow. Selecting a client only fills the order's plain customer_name/
// customer_phone fields (same as typing them by hand) — client history on
// the Clients page already matches by phone, so no separate Order->Client
// FK is needed for this to work.
const ClientPicker = ({ vendorId, selected, onSelect }: ClientPickerProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const { clients, isLoading, refresh } = useInvoiceClients(vendorId, search);

  const handleCreate = async () => {
    const name = search.trim();
    if (!name) return;
    setCreating(true);
    setCreateError(null);
    try {
      const client = await createClient({ vendor: vendorId, name });
      onSelect(client);
      refresh();
      setOpen(false);
      setSearch('');
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'Impossible de créer ce client.'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${cockpitInputClass} flex items-center justify-between text-left`}
      >
        {selected ? (
          <span className="flex items-center gap-2 truncate">
            <User className="w-4 h-4 text-cockpit-on-surface-variant shrink-0" />
            <span className="truncate">{selected.name}</span>
            {selected.phone && <span className="text-cockpit-on-surface-variant text-xs">· {selected.phone}</span>}
          </span>
        ) : (
          <span className="text-cockpit-on-surface-variant">Aucun client (vente au comptoir)</span>
        )}
        <Search className="w-4 h-4 text-cockpit-on-surface-variant shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 top-full left-0 mt-1 w-full max-h-80 overflow-y-auto bg-cockpit-surface-lowest border border-cockpit-outline-variant/40 rounded-xl shadow-lg p-2">
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cockpit-on-surface-variant" />
              <input
                type="text" autoFocus placeholder="Rechercher un client (nom, téléphone)..." value={search}
                onChange={(e) => { setSearch(e.target.value); setCreateError(null); }}
                className={`${cockpitInputClass} h-9 pl-8 text-sm`}
              />
            </div>

            {selected && (
              <button
                type="button"
                onClick={() => { onSelect(null); setOpen(false); setSearch(''); }}
                className="w-full flex items-center gap-2 text-left px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container text-xs text-cockpit-on-surface-variant border-b border-cockpit-outline-variant/20 mb-1"
              >
                <X className="w-3.5 h-3.5" />
                Retirer le client sélectionné
              </button>
            )}

            {isLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-4 h-4 animate-spin text-cockpit-on-surface-variant" />
              </div>
            ) : clients.length > 0 ? (
              <div className="space-y-0.5">
                {clients.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { onSelect(c); setOpen(false); setSearch(''); }}
                    className="w-full flex items-center justify-between gap-2 text-left px-2.5 py-2 rounded-lg hover:bg-cockpit-surface-container transition-colors"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm text-cockpit-on-surface truncate">{c.name}</span>
                      {c.phone && <span className="block text-xs text-cockpit-on-surface-variant">{c.phone}</span>}
                    </span>
                  </button>
                ))}
              </div>
            ) : search.trim() ? (
              <div className="px-2.5 py-3 space-y-2">
                <p className="text-xs text-cockpit-on-surface-variant">Aucun client trouvé pour « {search.trim()} ».</p>
                {createError && <p className="text-xs text-cockpit-error">{createError}</p>}
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={creating}
                  className="w-full flex items-center justify-center gap-1.5 text-sm font-semibold text-cockpit-primary-container hover:underline disabled:opacity-60"
                >
                  {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Créer « {search.trim()} » comme nouveau client
                </button>
              </div>
            ) : (
              <p className="px-2.5 py-3 text-xs text-cockpit-on-surface-variant">Commencez à taper pour rechercher un client.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ClientPicker;
