'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Loader2, Lock, Phone } from 'lucide-react';
import { useSession } from '@/src/hooks/useSession';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { firstPermittedPath } from '@/src/lib/vendorNav';
import type { Vendor } from '@/src/hooks/useVendor';

// Separate from /connexion (Google-only, for shop owners) — an invited team
// member (cashier, inventory clerk...) doesn't necessarily have a Google
// account the owner wants tied to the business. They get a phone number +
// one-time temporary password from their owner (shown once in Équipe when
// invited — see VendorTeamManager) and log in here instead. The backend
// endpoint and auth backend for this already existed (legacy phone+password
// login, PhoneOrUsernameBackend) — this page is what was missing.
const ConnexionEmployePage = () => {
  const router = useRouter();
  const { isLoading, isAuthenticated, login } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace('/vendeur');
    }
  }, [isLoading, isAuthenticated, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(phone.trim(), password);
      // Redirect straight to the first section this account actually has
      // access to (e.g. a POS-only cashier lands on /vendeur/caisse, not a
      // dashboard full of locked sections) rather than always /vendeur.
      try {
        const vendors = await apiClient.get<Vendor[]>('/vendors/mine/');
        const vendor = vendors[0];
        router.replace(vendor ? firstPermittedPath(vendor) : '/vendeur');
      } catch {
        router.replace('/vendeur');
      }
    } catch (err) {
      setSubmitting(false);
      setError(extractErrorMessage(err, 'Numéro ou mot de passe incorrect.'));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-16 font-cockpit-body bg-cockpit-surface">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center gap-1.5 mb-10 justify-center">
          <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-7 w-auto" priority />
        </Link>

        <h2 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface text-center">
          Espace employé
        </h2>
        <p className="mt-2 text-sm text-cockpit-on-surface-variant text-center">
          Connectez-vous avec le numéro et le mot de passe fournis par votre responsable.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          {error && (
            <p className="text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2 text-center">
              {error}
            </p>
          )}

          <div>
            <label className={cockpitLabelClass}>Numéro de téléphone</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant" />
              <input
                type="tel" inputMode="tel" required autoFocus
                placeholder="77 123 45 67"
                className={`${cockpitInputClass} pl-9`}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className={cockpitLabelClass}>Mot de passe</label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant" />
              <input
                type="password" required
                placeholder="••••••••"
                className={`${cockpitInputClass} pl-9`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <CockpitButton type="submit" disabled={submitting} className="w-full">
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {submitting ? 'Connexion...' : 'Se connecter'}
          </CockpitButton>
        </form>

        <p className="mt-8 text-xs text-cockpit-on-surface-variant text-center">
          Vous êtes propriétaire de boutique ?{' '}
          <Link href="/connexion" className="font-semibold text-cockpit-primary-container hover:underline">
            Connectez-vous avec Google
          </Link>
        </p>
      </div>
    </div>
  );
};

export default ConnexionEmployePage;
