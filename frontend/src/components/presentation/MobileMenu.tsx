'use client';

// Menu du téléphone : un <details>, qui s'ouvre donc sans JavaScript. Avec
// JavaScript, il se referme dès qu'on choisit un lien ; sinon il resterait
// ouvert par-dessus la section atteinte.

import { useRef, type ReactNode } from 'react';

export default function MobileMenu({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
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
