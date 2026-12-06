'use client';

// Menu du téléphone : un <details>, qui s'ouvre donc sans JavaScript. Avec
// JavaScript, il se referme quand on choisit un lien, quand on touche à côté
// et avec Échap ; sinon il resterait ouvert par-dessus la page.

import { useEffect, useRef, type ReactNode } from 'react';

export default function MobileMenu({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = ref.current;
    if (!details) return;
    const onPointerDown = (event: PointerEvent) => {
      if (details.open && !details.contains(event.target as Node)) details.open = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !details.open) return;
      details.open = false;
      details.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <details
      ref={ref}
      className={className}
      onClick={(event) => {
        if (ref.current && (event.target as HTMLElement).closest('a')) ref.current.open = false;
      }}
    >
      {children}
    </details>
  );
}
