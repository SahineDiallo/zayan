'use client';

import { useState } from 'react';
import { ChevronUp, ChevronDown, Loader2, Trash2, Plus, Music2 } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import type { ProductVideo } from '@/src/lib/api';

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
      await apiClient.post('/product-videos/', {
        product_pkId: productId,
        tiktok_url: trimmed,
        position: videos.length,
      });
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
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= videos.length) return;
    setError(null);
    const a = videos[index];
    const b = videos[targetIndex];
    try {
      await Promise.all([
        apiClient.patch(`/product-videos/${a.pkId}/`, { position: b.position }),
        apiClient.patch(`/product-videos/${b.pkId}/`, { position: a.position }),
      ]);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors du réordonnancement.'));
    }
  };

  const atLimit = videos.length >= MAX_VIDEOS;

  return (
    <div>
      <label className={labelClass}>Vidéos TikTok ({videos.length}/{MAX_VIDEOS})</label>
      {error && (
        <p className="mb-3 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
          {error}
        </p>
      )}

      {videos.length > 0 && (
        <ul className="mb-3 divide-y divide-[#f0f0f0] border border-[#e0e0e0] rounded-[5px]">
          {videos.map((v, index) => (
            <li key={v.pkId} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-8 h-8 rounded-[3px] bg-[#f8f8f8] flex items-center justify-center shrink-0 text-body">
                <Music2 className="w-4 h-4" />
              </span>
              <a
                href={v.tiktok_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-0 text-sm text-foreground hover:text-primary transition-colors truncate"
              >
                {v.tiktok_url}
              </a>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleReorder(index, -1)}
                  disabled={index === 0}
                  aria-label="Déplacer vers le haut"
                  className="p-1.5 text-body hover:text-primary transition-colors disabled:opacity-30"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleReorder(index, 1)}
                  disabled={index === videos.length - 1}
                  aria-label="Déplacer vers le bas"
                  className="p-1.5 text-body hover:text-primary transition-colors disabled:opacity-30"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(v.pkId)}
                  aria-label="Supprimer"
                  className="p-1.5 text-body hover:text-discount transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!atLimit ? (
        <div className="flex gap-2">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://www.tiktok.com/@boutique/video/..."
            className={`${inputClass} flex-1`}
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={adding || !url.trim()}
            className="shrink-0 px-3 h-9 text-xs font-semibold border border-[#e0e0e0] rounded-[3px] hover:border-primary hover:text-primary transition-colors disabled:opacity-60 flex items-center gap-1.5"
          >
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Ajouter
          </button>
        </div>
      ) : (
        <p className="text-xs text-body">Maximum {MAX_VIDEOS} vidéos atteint.</p>
      )}
    </div>
  );
};

export default VideoGallery;
