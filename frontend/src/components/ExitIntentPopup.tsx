'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { X } from 'lucide-react';

const STORAGE_KEY = 'zayan-newsletter-popup-dismissed';

const ExitIntentPopup = () => {
  const [visible, setVisible] = useState(false);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY)) return;

    const handleMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0) {
        setVisible(true);
        document.removeEventListener('mouseleave', handleMouseLeave);
      }
    };

    document.addEventListener('mouseleave', handleMouseLeave);
    return () => document.removeEventListener('mouseleave', handleMouseLeave);
  }, []);

  const close = () => {
    if (dontShowAgain) localStorage.setItem(STORAGE_KEY, '1');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={close}>
      <div
        className="relative bg-white rounded-lg overflow-hidden max-w-lg w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={close} aria-label="Fermer" className="absolute top-3 right-3 z-10 bg-white rounded-full p-1.5 shadow">
          <X className="w-4 h-4" />
        </button>
        <div className="relative h-48">
          <Image src="/template/popups/WelcomePopupNewsletterVertical.jpg" alt="" fill className="object-cover" />
        </div>
        <div className="p-6 text-center">
          <h2 className="text-xl font-bold text-foreground mb-2">Abonnez-vous et obtenez 20% de réduction sur votre première commande</h2>
          <p className="text-sm text-body mb-4">Recevez nos dernières tendances et nos offres exclusives par e-mail.</p>
          <form onSubmit={(e) => { e.preventDefault(); close(); }} className="flex gap-2 mb-3">
            <input
              type="email"
              required
              placeholder="Votre adresse e-mail"
              className="flex-1 px-4 py-2.5 text-sm border border-[#ddd] rounded-md outline-none focus:border-primary"
            />
            <button type="submit" className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-5 py-2.5 rounded-md whitespace-nowrap">
              S&apos;abonner
            </button>
          </form>
          <label className="flex items-center justify-center gap-2 text-xs text-body">
            <input type="checkbox" checked={dontShowAgain} onChange={(e) => setDontShowAgain(e.target.checked)} />
            Ne plus afficher cette fenêtre
          </label>
        </div>
      </div>
    </div>
  );
};

export default ExitIntentPopup;
