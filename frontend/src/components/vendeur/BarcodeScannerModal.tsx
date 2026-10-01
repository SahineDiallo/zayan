'use client';

import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library';
import { Loader2, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  onDetected: (code: string) => void;
  onClose: () => void;
}

// Opens the phone/laptop camera and decodes a barcode (EAN-13, UPC, Code128...)
// live from the video feed — used anywhere a vendor should be able to scan
// instead of typing (product form, POS). Pure client-side decode via
// @zxing/library; nothing is uploaded anywhere.
const BarcodeScannerModal = ({ onDetected, onClose }: BarcodeScannerModalProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    readerRef.current = reader;
    let cancelled = false;

    reader
      .decodeFromVideoDevice(null, videoRef.current, (result, err) => {
        if (cancelled) return;
        if (result) {
          onDetected(result.getText());
        } else if (err && !(err instanceof NotFoundException)) {
          // NotFoundException fires continuously while no code is in frame —
          // that's the normal "still looking" state, not a real error.
          setError("Erreur de lecture de la caméra.");
        }
      })
      .catch(() => {
        if (!cancelled) setError("Impossible d'accéder à la caméra. Vérifiez les autorisations du navigateur.");
      });

    return () => {
      cancelled = true;
      reader.reset();
    };
  }, [onDetected]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-cockpit-surface-lowest rounded-2xl shadow-xl w-full max-w-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-cockpit-outline-variant/20">
          <h2 className="font-cockpit-display text-sm font-bold text-cockpit-on-surface">Scanner un code-barres</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="p-1.5 rounded-full hover:bg-cockpit-surface-container text-cockpit-on-surface-variant">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="relative bg-black aspect-square flex items-center justify-center">
          {!error && (
            <Loader2 className="absolute w-6 h-6 text-white/60 animate-spin pointer-events-none" />
          )}
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
          {!error && (
            <div className="absolute inset-8 border-2 border-white/70 rounded-xl pointer-events-none" />
          )}
        </div>
        <div className="p-4">
          {error ? (
            <p className="text-sm text-cockpit-error">{error}</p>
          ) : (
            <p className="text-xs text-cockpit-on-surface-variant text-center">
              Visez le code-barres avec la caméra.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default BarcodeScannerModal;
