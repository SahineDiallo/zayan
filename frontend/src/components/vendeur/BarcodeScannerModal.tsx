'use client';

import { useEffect, useRef, useState } from 'react';
import { BarcodeFormat, BrowserMultiFormatReader, DecodeHintType } from '@zxing/library';
import { Loader2, X } from 'lucide-react';
import { isStillSearching, normalizeBarcode } from '@/src/lib/barcode/scan';

interface BarcodeScannerModalProps {
  onDetected: (code: string) => void;
  onClose: () => void;
}

// Codes des produits en magasin : limiter les formats accélère la lecture.
const FORMATS = [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
];

// Pas de caméra hors connexion sécurisée (https) ni sur les vieux navigateurs.
const NO_CAMERA_API = "Ce navigateur ne permet pas d’utiliser la caméra ici. Ouvrez le site en https ou saisissez le code.";
const hasCameraApi = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function cameraErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError') return "Accès à la caméra refusé. Autorisez-le dans les réglages du navigateur, puis réessayez.";
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Aucune caméra trouvée sur cet appareil.';
  if (name === 'NotReadableError') return 'La caméra est déjà utilisée par une autre application. Fermez-la, puis réessayez.';
  return "Impossible d'accéder à la caméra. Vérifiez les autorisations du navigateur.";
}

// Opens the phone/laptop camera and decodes a barcode (EAN-13, UPC, Code128...)
// live from the video feed — used anywhere a vendor should be able to scan
// instead of typing (product form, POS). Pure client-side decode via
// @zxing/library; nothing is uploaded anywhere.
const BarcodeScannerModal = ({ onDetected, onClose }: BarcodeScannerModalProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onDetectedRef = useRef(onDetected);
  // La fenêtre ne s'affiche qu'après un clic : jamais rendue côté serveur.
  const [error, setError] = useState<string | null>(() => (hasCameraApi() ? null : NO_CAMERA_API));
  const [ready, setReady] = useState(false);

  // Le parent passe souvent une fonction recréée à chaque rendu : la garder
  // dans une ref évite de couper et rouvrir la caméra à chaque rendu.
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    const hints = new Map<DecodeHintType, unknown>([[DecodeHintType.POSSIBLE_FORMATS, FORMATS]]);
    const reader = new BrowserMultiFormatReader(hints);
    let cancelled = false;
    let detected = false;
    let stream: MediaStream | null = null;
    const stop = (s: MediaStream) => s.getTracks().forEach((t) => t.stop());

    if (!hasCameraApi()) return;

    // La caméra est ouverte ici et non par zxing : si la fenêtre se ferme
    // avant que le téléphone ait donné la caméra, on la referme aussitôt.
    // Sinon elle restait allumée et la suivante ne pouvait plus s'ouvrir.
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then((s) => {
        if (cancelled || !videoRef.current) {
          stop(s);
          return;
        }
        stream = s;
        return reader.decodeFromStream(s, videoRef.current, (result, err) => {
          if (cancelled || detected) return;
          if (result) {
            const code = normalizeBarcode(result.getText());
            if (!code) return;
            detected = true; // un seul résultat, même si le code reste devant la caméra
            onDetectedRef.current(code);
          } else if (err && !isStillSearching(err)) {
            // Code absent, flou ou coupé : zxing continue de chercher.
            // Seule une autre erreur arrête vraiment la lecture.
            setError('La lecture s’est arrêtée. Fermez cette fenêtre et réessayez.');
          }
        });
      })
      .catch((err) => {
        if (!cancelled) setError(cameraErrorMessage(err));
      });

    return () => {
      cancelled = true;
      reader.reset();
      if (stream) stop(stream);
    };
  }, []);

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
          {!error && !ready && (
            <Loader2 className="absolute w-6 h-6 text-white/60 animate-spin pointer-events-none" />
          )}
          <video ref={videoRef} className="w-full h-full object-cover" muted playsInline onPlaying={() => setReady(true)} />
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
