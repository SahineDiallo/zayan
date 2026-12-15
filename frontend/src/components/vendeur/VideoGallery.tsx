'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronUp, ChevronDown, ExternalLink, Loader2, Trash2, Plus, Music2 } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { ProductVideo } from '@/src/lib/api';
import { reorderPatches, tiktokAccount, tiktokVideoId } from '@/src/lib/video/tiktok';

interface VideoGalleryProps {
  productId: string;
  videos: ProductVideo[];
  onChange: () => void;
}

const MAX_VIDEOS = 5;

const VideoGallery = ({ productId, videos, onChange }: VideoGalleryProps) => {
  const [url, setUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setError(null);
    setAdding(true);
    try {
      // Le serveur accepte aussi un lien court ou le texte de partage de
      // l'application, et place la vidéo en dernier.
      await apiClient.post('/product-videos/', { product_pkId: productId, tiktok_url: trimmed });
      setUrl('');
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'ajout de la vidéo."));
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (videoId: string) => {
    setError(null);
    try {
      await apiClient.delete(`/product-videos/${videoId}/`);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors de la suppression.'));
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const patches = reorderPatches(videos, index, direction);
    if (patches.length === 0) return;
    setError(null);
    try {
      await Promise.all(
        patches.map(({ pkId, position }) => apiClient.patch(`/product-videos/${pkId}/`, { position })),
      );
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors du réordonnancement.'));
    }
  };

  const atLimit = videos.length >= MAX_VIDEOS;

  return (
    <div className="font-cockpit-body">
      <label className={cockpitLabelClass} htmlFor="tiktok-url">Vidéos TikTok ({videos.length}/{MAX_VIDEOS})</label>
      <p className="mb-3 text-xs text-cockpit-on-surface-variant">
        Dans TikTok, ouvrez la vidéo, touchez Partager puis Copier le lien, et collez-le ici. Elles s’affichent sur la fiche produit, dans cet ordre.
      </p>
      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {videos.length > 0 && (
        <ul className="mb-3 divide-y divide-cockpit-outline-variant/20 border border-cockpit-outline-variant/40 rounded-xl">
          {videos.map((v, index) => {
            const playable = Boolean(tiktokVideoId(v.tiktok_url));
            return (
            <li key={v.pkId} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-8 h-8 rounded-lg bg-cockpit-surface-low flex items-center justify-center shrink-0 text-cockpit-on-surface-variant">
                {playable ? <Music2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4 text-cockpit-error" />}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-cockpit-on-surface truncate">
                  Vidéo {index + 1}
                  {tiktokAccount(v.tiktok_url) && (
                    <span className="font-normal text-cockpit-on-surface-variant"> · {tiktokAccount(v.tiktok_url)}</span>
                  )}
                </p>
                {playable ? (
                  <a
                    href={v.tiktok_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors"
                  >
                    Voir sur TikTok <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                ) : (
                  <p className="text-xs text-cockpit-error">Lien incomplet : non affiché sur la fiche. Supprimez-le puis ajoutez-le de nouveau.</p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleReorder(index, -1)}
                  disabled={index === 0}
                  aria-label="Déplacer vers le haut"
                  className="p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors disabled:opacity-30"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleReorder(index, 1)}
                  disabled={index === videos.length - 1}
                  aria-label="Déplacer vers le bas"
                  className="p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-primary-container transition-colors disabled:opacity-30"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(v.pkId)}
                  aria-label="Supprimer"
                  className="p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
            );
          })}
        </ul>
      )}

      {!atLimit ? (
        <div className="flex gap-2">
          <input
            id="tiktok-url"
            type="text"
            inputMode="url"
            autoComplete="off"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            // Le formulaire du produit est autour : Entrée ajoute la vidéo
            // au lieu d'enregistrer tout le produit.
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAdd(); } }}
            placeholder="Lien de la vidéo TikTok"
            className={`${cockpitInputClass} flex-1`}
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={adding || !url.trim()}
            className="shrink-0 px-3 h-9 text-xs font-semibold border border-cockpit-outline-variant/40 rounded-lg hover:border-cockpit-primary-container hover:text-cockpit-primary-container transition-colors disabled:opacity-60 flex items-center gap-1.5"
          >
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Ajouter
          </button>
        </div>
      ) : (
        <p className="text-xs text-cockpit-on-surface-variant">Maximum {MAX_VIDEOS} vidéos atteint.</p>
      )}
    </div>
  );
};

export default VideoGallery;
