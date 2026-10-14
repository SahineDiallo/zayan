'use client';

import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import {
  previewProductImport, importProducts,
  type ProductImportPreview, type ProductImportSummary,
} from '@/src/hooks/useVendorProducts';
import { extractErrorMessage } from '@/src/lib/errors';
import { CockpitButton } from '@/src/components/cockpit/Button';

const REQUIRED_FIELD_LABELS: Record<string, string> = {
  name: 'Nom du produit',
  category: 'Catégorie',
  price: 'Prix',
};

function downloadExampleTemplate() {
  const headers = ['Nom', 'Description', 'Catégorie', 'Taille', 'Couleur', 'Prix', 'Prix promo', 'Stock', 'Image'];
  const rows = [
    ['T-shirt Essentiel', 'T-shirt en coton', 'Vêtements', 'S', 'Bleu', '5000', '', '10', 'https://exemple.com/photos/tshirt-bleu.jpg'],
    ['T-shirt Essentiel', 'T-shirt en coton', 'Vêtements', 'M', 'Bleu', '5000', '', '15', 'https://exemple.com/photos/tshirt-bleu.jpg'],
    ['T-shirt Essentiel', 'T-shirt en coton', 'Vêtements', 'L', 'Bleu', '5500', '', '8', 'https://exemple.com/photos/tshirt-bleu.jpg'],
    ['Sac à Main Cuir', 'Sac en cuir véritable', 'Accessoires', '', '', '25000', '19900', '3', ''],
  ];
  const csv = [headers, ...rows]
    .map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'exemple-produits.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export default function ImportProductsModal({
  vendorId, onClose, onImported,
}: { vendorId: string; onClose: () => void; onImported: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ProductImportPreview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ProductImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (selected: File | undefined) => {
    if (!selected) return;
    setFile(selected);
    setError(null);
    setLoadingPreview(true);
    try {
      const result = await previewProductImport(vendorId, selected);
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
      const result = await importProducts(vendorId, file, mapping);
      setSummary(result);
      onImported();
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'importer ce fichier."));
    } finally {
      setImporting(false);
    }
  };

  const mappedFields = new Set(Object.values(mapping).filter(Boolean));
  const missingRequired = Object.keys(REQUIRED_FIELD_LABELS).filter((f) => !mappedFields.has(f));
  const hasAllRequired = missingRequired.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-cockpit-primary-container" />
            Importer des produits
          </h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {summary ? (
            <div className="space-y-4">
              <p className="text-sm text-cockpit-on-surface">
                <strong>{summary.created_products}</strong> produit{summary.created_products > 1 ? 's' : ''} importé{summary.created_products > 1 ? 's' : ''}
                {' '}({summary.created_variants} variante{summary.created_variants > 1 ? 's' : ''}) — en brouillon, à activer depuis votre liste de produits.
              </p>
              {summary.warning_count > 0 && (
                <div className="rounded-lg bg-cockpit-warning-container px-3 py-2.5 space-y-1 max-h-48 overflow-y-auto">
                  <p className="text-sm font-semibold text-cockpit-warning">
                    {summary.warning_count} produit{summary.warning_count > 1 ? 's' : ''} créé{summary.warning_count > 1 ? 's' : ''} sans photo :
                  </p>
                  {summary.warnings.map((w, i) => (
                    <p key={i} className="text-xs text-cockpit-warning">Ligne {w.row} : {w.reason}</p>
                  ))}
                </div>
              )}
              {summary.error_count > 0 && (
                <div className="rounded-lg bg-cockpit-error-container px-3 py-2.5 space-y-1 max-h-48 overflow-y-auto">
                  <p className="text-sm font-semibold text-cockpit-error">
                    {summary.error_count} ligne{summary.error_count > 1 ? 's' : ''} ignorée{summary.error_count > 1 ? 's' : ''} :
                  </p>
                  {summary.errors.map((e, i) => (
                    <p key={i} className="text-xs text-cockpit-error">Ligne {e.row} : {e.reason}</p>
                  ))}
                </div>
              )}
              <CockpitButton type="button" onClick={onClose} className="w-full">Fermer</CockpitButton>
            </div>
          ) : !preview ? (
            <div className="space-y-4">
              <p className="text-sm text-cockpit-on-surface-variant">
                Importez vos produits depuis un fichier Excel (.xlsx) ou CSV. Pour un produit avec plusieurs
                tailles/couleurs, ajoutez une ligne par variante en répétant le même nom de produit.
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
                      {preview.headers.map((h, i) => (
                        <th key={`${h}-${i}`} className="px-3 py-2 text-left font-semibold text-cockpit-on-surface-variant whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                    <tr className="border-b border-cockpit-outline-variant/30">
                      {preview.headers.map((h, i) => (
                        <th key={`${h}-map-${i}`} className="px-2 py-2">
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

              {!hasAllRequired && (
                <p className="text-xs text-cockpit-error">
                  Associez au moins une colonne à chacun des champs requis : {missingRequired.map((f) => `« ${REQUIRED_FIELD_LABELS[f]} »`).join(', ')}.
                </p>
              )}

              <div className="flex items-center gap-2">
                <CockpitButton type="button" variant="secondary" onClick={() => { setPreview(null); setFile(null); }}>
                  Changer de fichier
                </CockpitButton>
                <CockpitButton type="button" onClick={handleImport} disabled={importing || !hasAllRequired} className="flex-1">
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
