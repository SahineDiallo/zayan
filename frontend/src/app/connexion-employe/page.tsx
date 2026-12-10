'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight, Loader2, Lock, Phone, Store } from 'lucide-react';
import { useSession } from '@/src/hooks/useSession';
import { ApiError, apiClient } from '@/src/lib/apiClient';
import { isStaffSuspendedBody } from '@/src/lib/planLimits';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
import PageLoading from '@/src/components/PageLoading';
import { staffLandingPath } from '@/src/lib/vendorNav';
import type { Vendor } from '@/src/hooks/useVendor';
import { appUrl, isVendorPath } from '@/src/lib/shopUrl';
import { safeNextPath } from '@/src/lib/safeNextPath';
import RevealPasswordInput from '@/src/components/ui/RevealPasswordInput';

/** Vrai si ce compte a une fiche livreur (son espace répond). */
function isDriverAccount(): Promise<boolean> {
  return apiClient.get('/livreur/livraisons/').then(() => true, () => false);
}

// Separate from /connexion (Google-only, for shop owners) — an invited team
// member (cashier, inventory clerk...) doesn't necessarily have a Google
// account the owner wants tied to the business. They get a phone number +
// one-time temporary password from their owner (shown once in Équipe when
// invited — see VendorTeamManager) and log in here instead. The backend
// endpoint and auth backend for this already existed (legacy phone+password
// login, PhoneOrUsernameBackend) — this page is what was missing.
const ConnexionEmployeContent = () => {
  const router = useRouter();
  // Page de l'espace demandée avant la connexion (lien « Se connecter » de
  // l'espace, transmis par /connexion) ; une autre page n'est pas suivie.
  const next = safeNextPath(useSearchParams().get('next'));
  const wanted = next && isVendorPath(next) ? next : null;
  const { isLoading, isAuthenticated, login, user } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(appUrl(user?.role === 'DRIVER' ? '/livreur' : wanted ?? '/vendeur'));
    }
  }, [isLoading, isAuthenticated, wanted, router, user?.role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const me = await login(phone.trim(), password);
      if (me.role === 'DRIVER') {
        router.replace(appUrl('/livreur'));
        return;
      }
      // La page demandée si ce compte y a accès, sinon la première section
      // de son menu (voir staffLandingPath).
      try {
        const vendors = await apiClient.get<Vendor[]>('/vendors/mine/');
        const vendor = vendors[0];
        // Compte déjà existant relié à une fiche livreur, sans boutique.
        if (!vendor && (await isDriverAccount())) {
          router.replace(appUrl('/livreur'));
          return;
        }
        router.replace(appUrl(vendor ? staffLandingPath(vendor, wanted) : '/vendeur'));
      } catch (mineError) {
        // Place suspendue : l'employé lit pourquoi ici, sans entrer dans l'espace.
        if (mineError instanceof ApiError && isStaffSuspendedBody(mineError.body)) {
          setSubmitting(false);
          setError(mineError.body.detail);
          return;
        }
        router.replace(appUrl('/vendeur'));
      }
    } catch (err) {
      setSubmitting(false);
      setError(extractErrorMessage(err, 'Numéro ou mot de passe incorrect.'));
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-16 font-cockpit-body bg-cockpit-surface">
      <div className="w-full max-w-sm">
        <div className="flex justify-center mb-8">
          <Image src="/ZAYAAN.png" alt="Zayan" width={120} height={31} className="object-contain h-7 w-auto" priority />
        </div>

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
              <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-cockpit-on-surface-variant z-10" />
              <RevealPasswordInput
                required
                autoComplete="current-password"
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

        <div className="mt-8 flex items-center gap-3">
          <span className="h-px flex-1 bg-cockpit-outline-variant/40" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-cockpit-on-surface-variant">ou</span>
          <span className="h-px flex-1 bg-cockpit-outline-variant/40" />
        </div>

        <Link
          href={next ? `/connexion?next=${encodeURIComponent(next)}` : '/connexion'}
          className="mt-6 flex items-center gap-3 rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest px-4 py-3.5 transition-colors hover:border-cockpit-primary-container hover:bg-cockpit-primary-fixed/10"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cockpit-primary-fixed/40">
            <Store className="h-4 w-4 text-cockpit-primary-container" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-cockpit-on-surface">Vous êtes propriétaire de boutique ?</span>
            <span className="block text-xs text-cockpit-on-surface-variant">Connectez-vous avec votre compte Google</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-cockpit-on-surface-variant" />
        </Link>
      </div>
    </div>
  );
};

// useSearchParams lit l'adresse, que le serveur ne connaît pas quand il prépare
// la page à l'avance : ce contenu s'affiche dans le navigateur, et le serveur
// envoie l'écran de chargement à sa place (exigé par `next build`).
const ConnexionEmployePage = () => (
  <Suspense fallback={<PageLoading />}>
    <ConnexionEmployeContent />
  </Suspense>
);

export default ConnexionEmployePage;
