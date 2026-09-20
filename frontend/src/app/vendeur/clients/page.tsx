'use client';

import { useMemo, useState } from 'react';
import { Search, Trophy } from 'lucide-react';
import { useVendorClients } from '@/src/hooks/useVendorClients';
import { inputClass } from '@/src/lib/formStyles';
import { Skeleton } from '@/src/components/ui/skeleton';

const formatFCFA = (n: string | number) => `${Math.round(Number(n)).toLocaleString('fr-FR')} FCFA`;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

const VendeurClientsPage = () => {
  const { clients, isLoading } = useVendorClients();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) => c.customer_name.toLowerCase().includes(q) || c.customer_phone.includes(q)
    );
  }, [clients, search]);

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h2 className="text-lg font-bold text-foreground">Clients</h2>
      </div>

      <p className="text-sm text-body mb-6">
        Vos clientes classées par montant dépensé — pour repérer facilement vos plus fidèles et leur faire plaisir.
      </p>

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-body" />
        <input
          type="text"
          placeholder="Rechercher par nom ou téléphone..."
          className={`${inputClass} pl-9`}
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
        <p className="text-sm text-body">
          {clients.length === 0 ? 'Aucune vente enregistrée pour le moment.' : 'Aucun client ne correspond à cette recherche.'}
        </p>
      ) : (
        <div className="border border-[#e0e0e0] rounded-[5px] overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#e0e0e0] bg-[#f8f8f8] text-left text-xs font-semibold text-body uppercase tracking-wide">
                <th className="px-4 py-3">Client</th>
                <th className="px-4 py-3">Téléphone</th>
                <th className="px-4 py-3 text-center">Commandes</th>
                <th className="px-4 py-3">Dernière commande</th>
                <th className="px-4 py-3 text-right">Total dépensé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f0f0]">
              {filtered.map((client, i) => (
                <tr key={client.customer_phone} className="hover:bg-[#fafafa]">
                  <td className="px-4 py-3 font-medium text-foreground">
                    <div className="flex items-center gap-2">
                      {i === 0 && <Trophy className="w-4 h-4 text-primary shrink-0" />}
                      {client.customer_name || 'Client'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-body">{client.customer_phone}</td>
                  <td className="px-4 py-3 text-center text-body">{client.order_count}</td>
                  <td className="px-4 py-3 text-body">{formatDate(client.last_order_at)}</td>
                  <td className="px-4 py-3 text-right font-semibold text-foreground">
                    {formatFCFA(client.total_spent)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default VendeurClientsPage;
