'use client';

import { useState } from 'react';
import { ChevronRight, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useLocationTree } from '@/src/hooks/useVendorLocations';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass } from '@/src/components/cockpit/Input';
import { Skeleton } from '@/src/components/ui/skeleton';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import PlanLockedBanner from '@/src/components/vendeur/PlanLockedBanner';
import { usePlanGate } from '@/src/hooks/usePlanGate';
import type { Location } from '@/src/lib/api';

const EmplacementsPage = () => {
  const { vendor } = useVendor();
  const gate = usePlanGate();
  const [path, setPath] = useState<Location[]>([]);
  const currentParentId = path.length ? path[path.length - 1].pkId : null;
  const { children, isLoading, refresh } = useLocationTree(vendor?.id, currentParentId);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const drillInto = (loc: Location) => setPath((prev) => [...prev, loc]);
  const jumpTo = (index: number) => setPath((prev) => prev.slice(0, index + 1));
  const jumpToRoot = () => setPath([]);

  const createLocation = async () => {
    if (!vendor || !newName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiClient.post('/locations/', {
        name: newName.trim(),
        vendor: vendor.id,
        parent_pkId: currentParentId,
      });
      setNewName('');
      setShowCreate(false);
      refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible de créer l'emplacement."));
    } finally {
      setCreating(false);
    }
  };

  const renameLocation = async (locationId: string) => {
    if (!renameValue.trim()) return;
    setError(null);
    try {
      await apiClient.patch(`/locations/${locationId}/`, { name: renameValue.trim() });
      setRenamingId(null);
      refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible de renommer l'emplacement."));
    }
  };

  const deleteLocation = async (loc: Location) => {
    if (!window.confirm(`Supprimer « ${loc.name} » ?`)) return;
    setError(null);
    try {
      await apiClient.delete(`/locations/${loc.pkId}/`);
      refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible de supprimer cet emplacement."));
    }
  };

  if (!vendor?.my_permissions?.products) return <NoSectionAccess />;

  return (
    <div className="max-w-2xl font-cockpit-body">
      <PlanLockedBanner limitKey="stock_locations" />
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Entrepôt</h1>
        <button
          type="button"
          onClick={() => {
            // Un nouveau lieu compte dans l'offre ; une étagère rangée dedans, non.
            if (showCreate || path.length) setShowCreate((v) => !v);
            else void gate.withRoom('stock_locations', () => setShowCreate(true));
          }}
          className="inline-flex items-center gap-1.5 bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-4 py-2 rounded-xl"
        >
          <Plus className="w-4 h-4" />
          Nouvel emplacement
        </button>
      </div>

      <div className="flex items-center flex-wrap gap-1 text-sm text-cockpit-on-surface-variant mb-4">
        <button type="button" onClick={jumpToRoot} className="hover:text-cockpit-primary-container hover:underline font-medium">
          Entrepôt
        </button>
        {path.map((loc, i) => (
          <span key={loc.pkId} className="flex items-center gap-1">
            <ChevronRight className="w-3.5 h-3.5" />
            <button type="button" onClick={() => jumpTo(i)} className="hover:text-cockpit-primary-container hover:underline font-medium">
              {loc.name}
            </button>
          </span>
        ))}
      </div>

      {error && (
        <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {showCreate && (
        <div className="flex items-center gap-2 mb-4 border border-cockpit-outline-variant/40 rounded-xl p-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && createLocation()}
            placeholder={path.length ? `Nouveau sous-emplacement de « ${path[path.length - 1].name} »` : 'Nom de l’emplacement'}
            autoFocus
            className={`${cockpitInputClass} flex-1`}
          />
          <button
            type="button"
            onClick={createLocation}
            disabled={creating || !newName.trim()}
            className="shrink-0 bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-4 py-2 rounded-xl disabled:opacity-50"
          >
            {creating ? 'Création...' : 'Créer'}
          </button>
          <button
            type="button"
            onClick={() => { setShowCreate(false); setNewName(''); }}
            aria-label="Annuler"
            className="shrink-0 p-2 text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="border border-cockpit-outline-variant/40 rounded-xl p-4 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-5 w-2/3" />
          ))}
        </div>
      ) : children.length === 0 ? (
        <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl py-16 text-center">
          <MapPin className="w-10 h-10 text-cockpit-on-surface-variant mx-auto mb-3" />
          <p className="text-cockpit-on-surface-variant">
            {path.length ? 'Aucun sous-emplacement ici.' : "Vous n'avez pas encore créé d'emplacement."}
          </p>
        </div>
      ) : (
        <ul className="border border-cockpit-outline-variant/40 rounded-xl divide-y divide-[#f0f0f0]">
          {children.map((loc) => (
            <li key={loc.pkId} className="flex items-center gap-3 px-4 py-3">
              {renamingId === loc.pkId ? (
                <>
                  <input
                    type="text"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && renameLocation(loc.pkId)}
                    autoFocus
                    className={`${cockpitInputClass} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => renameLocation(loc.pkId)}
                    className="shrink-0 text-sm font-semibold text-cockpit-primary-container hover:underline"
                  >
                    Valider
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingId(null)}
                    aria-label="Annuler"
                    className="shrink-0 p-1 text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => drillInto(loc)}
                    className="flex-1 flex items-center justify-between gap-3 text-left group"
                  >
                    <span className="text-sm font-medium text-cockpit-on-surface group-hover:text-cockpit-primary-container transition-colors">
                      {loc.name}
                    </span>
                    <span className="flex items-center gap-3 text-xs text-cockpit-on-surface-variant shrink-0">
                      {loc.variant_count > 0 && (
                        <span>{loc.variant_count} article{loc.variant_count > 1 ? 's' : ''}</span>
                      )}
                      <ChevronRight className="w-4 h-4 text-cockpit-on-surface-variant group-hover:text-cockpit-primary-container transition-colors" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRenamingId(loc.pkId); setRenameValue(loc.name); }}
                    aria-label={`Renommer ${loc.name}`}
                    className="shrink-0 p-1 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteLocation(loc)}
                    aria-label={`Supprimer ${loc.name}`}
                    className="shrink-0 p-1 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default EmplacementsPage;
