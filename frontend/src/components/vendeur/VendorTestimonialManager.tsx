'use client';

import { useState } from 'react';
import { Loader2, Star, Trash2 } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import type { VendorTestimonialMini } from '@/src/hooks/useVendor';

interface VendorTestimonialManagerProps {
  vendorId: string;
  testimonials: VendorTestimonialMini[];
  onChange: () => void;
}

const MAX_TESTIMONIALS = 3;

// Vendor-authored testimonial quotes for the Cosmika theme — not a real
// customer review system, just decorative copy the vendor types themselves.
const VendorTestimonialManager = ({ vendorId, testimonials, onChange }: VendorTestimonialManagerProps) => {
  const [authorName, setAuthorName] = useState('');
  const [quote, setQuote] = useState('');
  const [rating, setRating] = useState(5);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const atLimit = testimonials.length >= MAX_TESTIMONIALS;

  const handleAdd = async () => {
    if (!authorName.trim() || !quote.trim()) return;
    setError(null);
    setSaving(true);
    try {
      await apiClient.post('/vendors/testimonials/', {
        vendor: vendorId,
        author_name: authorName.trim(),
        quote: quote.trim(),
        rating,
        position: testimonials.length,
      });
      setAuthorName('');
      setQuote('');
      setRating(5);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'enregistrement."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await apiClient.delete(`/vendors/testimonials/${id}/`);
      onChange();
    } catch (err) {
      setError(extractErrorMessage(err, 'Une erreur est survenue lors de la suppression.'));
    }
  };

  return (
    <div className="font-cockpit-body">
      <label className={cockpitLabelClass}>
        Témoignages <span className="text-cockpit-on-surface-variant font-normal">({testimonials.length}/{MAX_TESTIMONIALS})</span>
      </label>
      <p className="mb-3 text-xs text-cockpit-on-surface-variant">
        Des avis que vous rédigez vous-même (nom, texte, note) — pas de vrais avis clients, juste une touche de
        confiance pour le thème Cosmika.
      </p>

      {error && (
        <p className="mb-3 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {testimonials.length > 0 && (
        <ul className="mb-4 space-y-2.5">
          {testimonials.map((t) => (
            <li key={t.id} className="flex items-start gap-3 border border-cockpit-outline-variant/40 rounded-xl p-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 mb-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3 h-3 ${i < t.rating ? 'fill-amber-400 text-amber-400' : 'text-cockpit-outline-variant'}`}
                    />
                  ))}
                </div>
                <p className="text-sm text-cockpit-on-surface line-clamp-2">&ldquo;{t.quote}&rdquo;</p>
                <p className="mt-1 text-xs font-semibold text-cockpit-on-surface-variant">{t.author_name}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(t.id)}
                aria-label="Supprimer"
                className="shrink-0 p-1.5 text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {!atLimit && (
        <div className="border border-dashed border-cockpit-outline-variant/40 rounded-xl p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="Nom (ex : Aïssatou)"
              maxLength={80}
              className={cockpitInputClass}
            />
            <div className="flex items-center gap-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setRating(i + 1)}
                  aria-label={`${i + 1} étoile${i > 0 ? 's' : ''}`}
                  className="p-0.5"
                >
                  <Star className={`w-4 h-4 ${i < rating ? 'fill-amber-400 text-amber-400' : 'text-cockpit-outline-variant'}`} />
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="Le témoignage (ex : « Livraison rapide, produits excellents ! »)"
            rows={2}
            maxLength={280}
            className={`${cockpitInputClass} h-auto py-2 resize-none`}
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={saving || !authorName.trim() || !quote.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cockpit-primary-container px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cockpit-primary disabled:opacity-60"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Ajouter
          </button>
        </div>
      )}
    </div>
  );
};

export default VendorTestimonialManager;
