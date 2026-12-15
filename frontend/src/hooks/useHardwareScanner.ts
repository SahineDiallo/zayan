import { useEffect, useRef } from 'react';
import { scanCharFromKey } from '@/src/lib/barcode/scan';

// A USB/Bluetooth barcode scanner behaves like a keyboard that types very
// fast: every character of the code arrives as its own keydown event, each
// one 10-50ms after the previous (far faster than any human typing), ending
// with Enter. This hook listens globally — the cashier never has to click
// into a field first, same as a real pharmacy/supermarket till — and tells
// scanner bursts apart from ordinary typing purely by that timing, so typing
// in the customer name, cash received, or product search fields is
// completely unaffected even while this is active.
const MAX_INTERVAL_MS = 50; // max gap between two characters of a real scan
const MIN_CODE_LENGTH = 6; // shortest barcode worth acting on

export function useHardwareScanner(onScan: (code: string) => void, enabled: boolean) {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const now = Date.now();
      const elapsed = now - lastKeyTimeRef.current;
      lastKeyTimeRef.current = now;

      // A gap longer than a scanner's own inter-character delay means
      // whatever was buffered so far was just ordinary typing (or nothing) —
      // start fresh rather than let stray slow keystrokes accumulate into a
      // false match later.
      if (elapsed > MAX_INTERVAL_MS) {
        bufferRef.current = '';
      }

      if (e.key === 'Enter') {
        const code = bufferRef.current;
        bufferRef.current = '';
        if (code.length >= MIN_CODE_LENGTH) {
          // This keystroke burst was fast enough to be a scan, even if focus
          // happened to be inside a text field (e.g. the product search box)
          // — a real scan should still register instead of just inserting
          // text there. Prevent the Enter from doing anything else (like
          // submitting a form) once it's been claimed as a scan.
          e.preventDefault();
          onScanRef.current(code);
        }
        return;
      }

      // Single printable character, no modifier held — anything else
      // (Tab, Shift, arrow keys, Ctrl+C...) is never part of a barcode.
      // Les chiffres sont lus sur la position de la touche : sur un clavier
      // AZERTY, une douchette en QWERTY taperait « & » au lieu de « 1 ».
      const char = scanCharFromKey(e);
      if (char) {
        bufferRef.current += char;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
