'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Download, Share } from 'lucide-react';

// Événement de Chrome et d'Edge (Android, ordinateur) : absent des types du DOM.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const noSubscription = () => () => {};

/** Ouverte depuis l'icône de l'écran d'accueil : rien à installer. */
function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Safari sur iPhone ou iPad (l'iPad se présente comme un Mac tactile). */
function isAppleMobile(): boolean {
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * « Installer l'application » quand le navigateur le propose ; sur iPhone,
 * qui n'a pas ce bouton, la marche à suivre dans Safari.
 */
export default function InstallAppButton({ className, hintClassName }: { className: string; hintClassName: string }) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const standalone = useSyncExternalStore(noSubscription, isStandalone, () => true);
  const appleMobile = useSyncExternalStore(noSubscription, isAppleMobile, () => false);

  useEffect(() => {
    const offer = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const installed = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  if (standalone) return null;

  if (installPrompt) {
    const install = async () => {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      // Le navigateur ne propose l'installation qu'une fois par événement.
      setInstallPrompt(null);
    };
    return (
      <button type="button" onClick={install} className={className}>
        <Download className="w-4 h-4 shrink-0" aria-hidden />
        Installer l’application
      </button>
    );
  }

  if (appleMobile) {
    return (
      <p className={hintClassName}>
        <Share className="w-4 h-4 shrink-0" aria-hidden />
        <span>
          Installer l’application : touchez Partager, puis «&nbsp;Sur l’écran d’accueil&nbsp;».
        </span>
      </p>
    );
  }

  return null;
}
