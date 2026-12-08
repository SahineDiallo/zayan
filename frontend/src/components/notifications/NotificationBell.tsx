'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { AlertTriangle, Bell, Package, ShoppingBag, X, XCircle } from 'lucide-react';
import { useVendorNotifications, type VendorNotificationKind } from '@/src/hooks/useVendorNotifications';
import { syncPushDevice } from '@/src/lib/pushDevice';
import { vendorHref } from '@/src/lib/shopUrl';
import PushToggle from './PushToggle';
import { nextChime, playChime, setSoundEnabled, soundEnabled, type ChimeState } from '@/src/lib/notifications/sound';

const ICONS: Record<VendorNotificationKind, typeof Bell> = {
  ORDER_NEW: ShoppingBag,
  ORDER_CANCELLED: XCircle,
  CLAIM_OPENED: AlertTriangle,
  LOW_STOCK: Package,
};

const noSubscription = () => () => {};
const relative = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

function timeAgo(iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  if (seconds > -60) return 'à l’instant';
  if (seconds > -3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (seconds > -86400) return relative.format(Math.round(seconds / 3600), 'hour');
  return relative.format(Math.round(seconds / 86400), 'day');
}

// Pastille de l'icône de l'application installée (Android, ordinateur).
type BadgeNavigator = Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/**
 * Cloche de l'espace : nombre de non-lues (actualisé toutes les 45 s), carillon à
 * l'arrivée d'une nouvelle notification, même nombre sur l'icône de l'application.
 * Ouvrir la cloche marque tout comme vu.
 */
export default function NotificationBell({ vendorId }: { vendorId: string }) {
  const { items, unread, loaded, markSeen, refresh } = useVendorNotifications(vendorId);
  const [open, setOpen] = useState(false);
  // Racine .cockpit de l'espace : le panneau y est rendu (couleurs de l'espace),
  // hors de l'en-tête dont le flou d'arrière-plan enfermerait la feuille mobile.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const storedSound = useSyncExternalStore(noSubscription, soundEnabled, () => true);
  const [soundOverride, setSoundOverride] = useState<boolean | null>(null);
  const sound = soundOverride ?? storedSound;
  const previous = useRef<ChimeState>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loaded) return;
    const badge = navigator as BadgeNavigator;
    if (badge.setAppBadge && badge.clearAppBadge) {
      void (unread > 0 ? badge.setAppBadge(unread) : badge.clearAppBadge()).catch(() => {});
    }
    const next = nextChime(previous.current, vendorId, unread);
    if (next.ring && sound && document.visibilityState === 'visible') playChime();
    previous.current = next.state;
  }, [unread, loaded, sound, vendorId]);

  // Appareil abonné : rattaché au compte connecté dès l'ouverture de l'espace.
  useEffect(() => {
    void syncPushDevice();
  }, []);

  // Notification push reçue pendant que l'espace est ouvert : nombre à jour (et carillon) sans attendre.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'zayan:notification') void refresh();
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setHost(buttonRef.current?.closest<HTMLElement>('.cockpit') ?? document.body);
    setOpen(true);
    void markSeen();
  };

  const label = unread > 0 ? `Notifications (${unread} non lue${unread > 1 ? 's' : ''})` : 'Notifications';

  const panel = (
    <>
      <div className="fixed inset-0 z-40 bg-black/30 md:hidden" aria-hidden onClick={() => setOpen(false)} />
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Notifications"
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[80vh] flex-col rounded-t-2xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest shadow-xl font-cockpit-body md:inset-x-auto md:bottom-auto md:right-4 md:top-16 md:w-96 md:max-h-[70vh] md:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-cockpit-outline-variant/30 px-4 py-3">
          <h2 className="text-sm font-semibold text-cockpit-on-surface">Notifications</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fermer"
            className="grid h-8 w-8 place-items-center rounded-full text-cockpit-on-surface-variant hover:bg-cockpit-surface-container"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-cockpit-on-surface-variant">
              Rien de nouveau. Les commandes en ligne, annulations, réclamations et alertes de stock apparaîtront ici.
            </p>
          ) : (
            <ul className="divide-y divide-cockpit-outline-variant/30">
              {items.map((n) => {
                const Icon = ICONS[n.kind] ?? Bell;
                return (
                  <li key={n.id}>
                    <Link
                      href={vendorHref(n.url)}
                      onClick={() => setOpen(false)}
                      className={`flex gap-3 px-4 py-3 transition-colors hover:bg-cockpit-surface-container ${n.unread ? 'bg-cockpit-primary-container/5' : ''}`}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-cockpit-primary-container" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm text-cockpit-on-surface ${n.unread ? 'font-semibold' : ''}`}>
                          {n.title}
                          {n.unread && <span className="sr-only"> (nouvelle)</span>}
                        </span>
                        {n.body && <span className="mt-0.5 block text-sm text-cockpit-on-surface-variant">{n.body}</span>}
                        <time dateTime={n.created_at} className="mt-1 block text-xs text-cockpit-on-surface-variant">
                          {timeAgo(n.created_at)}
                        </time>
                      </span>
                      {n.unread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cockpit-primary-container" aria-hidden />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t border-cockpit-outline-variant/30 px-4 py-2">
          <PushToggle />
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm text-cockpit-on-surface">
            <span>Son à l’arrivée d’une notification</span>
            <input
              type="checkbox"
              checked={sound}
              onChange={(event) => {
                setSoundEnabled(event.target.checked);
                setSoundOverride(event.target.checked);
                if (event.target.checked) playChime(); // pour l'entendre une fois
              }}
              className="h-4 w-4 accent-cockpit-primary-container"
            />
          </label>
        </div>
      </div>
    </>
  );

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative w-9 h-9 rounded-full flex items-center justify-center text-cockpit-on-surface-variant hover:bg-cockpit-surface-container transition-colors"
      >
        <Bell className="w-[18px] h-[18px]" />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cockpit-error px-1 text-[10px] font-semibold tabular-nums text-white"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && host && createPortal(panel, host)}
    </>
  );
}
