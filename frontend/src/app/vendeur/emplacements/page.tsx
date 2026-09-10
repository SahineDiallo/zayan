'use client';

import { useState } from 'react';
import { ChevronRight, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useLocationTree } from '@/src/hooks/useVendorLocations';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass } from '@/src/lib/formStyles';
import { Skeleton } from '@/src/components/ui/skeleton';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import type { Location } from '@/src/lib/api';

const EmplacementsPage = () => {
  const { vendor } = useVendor();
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
    <div className="max-w-2xl">
      <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
        <h2 className="text-lg font-bold text-foreground">Emplacements</h2>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-4 py-2 rounded-[5px]"
        >
          <Plus className="w-4 h-4" />
          Nouvel emplacement
        </button>
      </div>

      <div className="flex items-center flex-wrap gap-1 text-sm text-body mb-4">
        <button type="button" onClick={jumpToRoot} className="hover:text-primary hover:underline font-medium">
          Tous les emplacements
        </button>
        {path.map((loc, i) => (
          <span key={loc.pkId} className="flex items-center gap-1">
            <ChevronRight className="w-3.5 h-3.5" />
            <button type="button" onClick={() => jumpTo(i)} className="hover:text-primary hover:underline font-medium">
              {loc.name}
            </button>
          </span>
        ))}
      </div>

      {error && (
        <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      {showCreate && (
        <div className="flex items-center gap-2 mb-4 border border-[#e0e0e0] rounded-[5px] p-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && createLocation()}
            placeholder={path.length ? `Nouveau sous-emplacement de « ${path[path.length - 1].name} »` : 'Nom de l’emplacement'}
            autoFocus
            className={`${inputClass} flex-1`}
          />
          <button
            type="button"
            onClick={createLocation}
            disabled={creating || !newName.trim()}
            className="shrink-0 bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-4 py-2 rounded-[5px] disabled:opacity-50"
          >
            {creating ? 'Création...' : 'Créer'}
          </button>
          <button
            type="button"
            onClick={() => { setShowCreate(false); setNewName(''); }}
            aria-label="Annuler"
            className="shrink-0 p-2 text-body hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="border border-[#e0e0e0] rounded-[5px] p-4 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-5 w-2/3" />
          ))}
        </div>
      ) : children.length === 0 ? (
        <div className="border border-dashed border-[#e0e0e0] rounded-[5px] py-16 text-center">
          <MapPin className="w-10 h-10 text-body mx-auto mb-3" />
          <p className="text-body">
            {path.length ? 'Aucun sous-emplacement ici.' : "Vous n'avez pas encore créé d'emplacement."}
          </p>
        </div>
      ) : (
        <ul className="border border-[#e0e0e0] rounded-[5px] divide-y divide-[#f0f0f0]">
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
                    className={`${inputClass} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => renameLocation(loc.pkId)}
                    className="shrink-0 text-sm font-semibold text-primary hover:underline"
                  >
                    Valider
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingId(null)}
                    aria-label="Annuler"
                    className="shrink-0 p-1 text-body hover:text-foreground"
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
                    <span className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                      {loc.name}
                    </span>
                    <span className="flex items-center gap-3 text-xs text-body shrink-0">
                      {loc.variant_count > 0 && (
                        <span>{loc.variant_count} article{loc.variant_count > 1 ? 's' : ''}</span>
                      )}
                      <ChevronRight className="w-4 h-4 text-body group-hover:text-primary transition-colors" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRenamingId(loc.pkId); setRenameValue(loc.name); }}
                    aria-label={`Renommer ${loc.name}`}
                    className="shrink-0 p-1 text-body hover:text-primary transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteLocation(loc)}
                    aria-label={`Supprimer ${loc.name}`}
                    className="shrink-0 p-1 text-body hover:text-discount transition-colors"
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
