'use client';

import { useEffect, useState } from 'react';
import { apiClient } from '@/src/lib/apiClient';

type PushState = 'hidden' | 'ios-install' | 'denied' | 'off' | 'on' | 'busy';

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** iPhone ou iPad hors de l'application installée : Safari n'y propose pas le push. */
function iosOutsideApp(): boolean {
  const apple = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return apple && !installed;
}

/**
 * « Notifications sur cet appareil » : abonne ce navigateur au push de l'espace
 * (service worker de la PWA, clé VAPID du serveur). Caché si le navigateur, le
 * service worker (production seulement) ou les clés du serveur manquent.
 */
export default function PushToggle() {
  const [state, setState] = useState<PushState>('hidden');
  const [key, setKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!('serviceWorker' in navigator)) return;
      if (iosOutsideApp()) {
        if (!cancelled) setState('ios-install');
        return;
      }
      if (!('PushManager' in window) || !('Notification' in window)) return;
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) return;
      const { public_key: publicKey } = await apiClient.get<{ public_key: string | null }>('/vendors/push/key/');
      if (!publicKey || cancelled) return;
      setKey(publicKey);
      if (Notification.permission === 'denied') {
        setState('denied');
        return;
      }
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        // L'appareil a pu changer de compte : l'abonnement suit le compte connecté.
        await apiClient.post('/vendors/push/subscriptions/', subscription.toJSON());
      }
      if (!cancelled) setState(subscription ? 'on' : 'off');
    })().catch(() => {
      // Service push ou serveur injoignable : l'interrupteur reste caché.
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const enable = async () => {
    if (!key) return;
    setState('busy');
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(key),
      });
      await apiClient.post('/vendors/push/subscriptions/', subscription.toJSON());
      setState('on');
    } catch {
      setState('off');
    }
  };

  const disable = async () => {
    setState('busy');
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await apiClient.post('/vendors/push/subscriptions/delete/', { endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      setState('off');
    } catch {
      setState('on');
    }
  };

  if (state === 'hidden') return null;

  if (state === 'ios-install') {
    return (
      <p className="py-2 text-xs leading-snug text-cockpit-on-surface-variant">
        Sur iPhone, installez d’abord l’application (Partager, puis «&nbsp;Sur l’écran d’accueil&nbsp;») pour recevoir
        les notifications même quand elle est fermée.
      </p>
    );
  }

  return (
    <div className="border-b border-cockpit-outline-variant/30 py-1">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm text-cockpit-on-surface">
        <span>Notifications sur cet appareil</span>
        <input
          type="checkbox"
          checked={state === 'on'}
          disabled={state === 'busy' || state === 'denied'}
          onChange={(event) => void (event.target.checked ? enable() : disable())}
          className="h-4 w-4 accent-cockpit-primary-container"
        />
      </label>
      {state === 'denied' && (
        <p className="pb-2 text-xs leading-snug text-cockpit-on-surface-variant">
          Les notifications sont bloquées pour Zayan dans les réglages du navigateur. Autorisez-les, puis rouvrez cette
          page.
        </p>
      )}
    </div>
  );
}
