'use client';

import { useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import type { Vendor } from '@/src/hooks/useVendor';

/**
 * Full-screen, undismissable paywall shown instead of the dashboard once
 * vendor.subscription_status === 'PAST_DUE' — the backend already locks
 * every dashboard read/write for this state (see vendors/access.py
 * is_dashboard_locked), so this is purely the frontend's reflection of
 * that: no close button, no click-outside, no dashboard content rendered
 * behind it. The vendor's only way out is paying, which this triggers via
 * the same /subscription/pay/ + Wave redirect flow as the Abonnement page.
 */
export default function SubscriptionLockModal({ vendor }: { vendor: Vendor }) {
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startPayment = async () => {
    setPaying(true);
    setError(null);
    try {
      const { wave_launch_url, payment_id } = await apiClient.post<{ wave_launch_url: string; payment_id: string }>(
        '/subscription/pay/',
        { billing_period: vendor.plan_billing_period },
      );
      window.sessionStorage.setItem('zayan_sub_payment_id', payment_id);
      window.location.href = wave_launch_url;
    } catch (err) {
      setError(extractErrorMessage(err, 'Impossible de démarrer le paiement. Réessayez.'));
      setPaying(false);
    }
  };

  return (
    <div className="cockpit fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="w-full max-w-md rounded-2xl bg-cockpit-surface-lowest border border-cockpit-outline-variant/30 p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-cockpit-error-container">
          <ShieldAlert className="h-6 w-6 text-cockpit-error" />
        </div>
        <h1 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">
          Abonnement expiré
        </h1>
        <p className="mt-2 text-sm text-cockpit-on-surface-variant font-cockpit-body">
          L&apos;accès à votre tableau de bord <strong>{vendor.name}</strong> est suspendu suite à
          l&apos;expiration de votre abonnement {vendor.plan_info.name}. Réglez votre renouvellement pour
          retrouver immédiatement l&apos;accès à toutes vos fonctionnalités.
        </p>

        {error && (
          <p className="mt-4 rounded-lg bg-cockpit-error-container px-3 py-2 text-xs text-cockpit-error">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={startPayment}
          disabled={paying}
          className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cockpit-primary-container px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cockpit-primary disabled:opacity-60"
        >
          {paying && <Loader2 className="h-4 w-4 animate-spin" />}
          Payer et réactiver mon abonnement
        </button>

        <p className="mt-3 text-xs text-cockpit-on-surface-variant/70 font-cockpit-body">
          Besoin d&apos;aide ? Contactez le support Zayan.
        </p>
      </div>
    </div>
  );
}
