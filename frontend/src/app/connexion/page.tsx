'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, ChevronRight, Loader2, Lock, MessageCircle, ShieldCheck, Sparkles, Store, Users } from 'lucide-react';
import GoogleSignInButton from '@/src/components/auth/GoogleSignInButton';
import AuthLoadingScreen from '@/src/components/auth/AuthLoadingScreen';
import PageLoading from '@/src/components/PageLoading';
import {
  useSession, requestVendorReactivation, confirmVendorReactivation, type ClosedVendorInfo,
} from '@/src/hooks/useSession';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { CockpitButton } from '@/src/components/cockpit/Button';
import { extractErrorMessage } from '@/src/lib/errors';
import { APP_SUBDOMAIN_ENABLED, appUrl, mainSiteUrl, pageUrl } from '@/src/lib/shopUrl';
import { safeNextPath } from '@/src/lib/safeNextPath';

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/* ---------- Closed-shop reactivation flow ---------- */

function ReactivationFlow({ vendor, onReactivated }: { vendor: ClosedVendorInfo; onReactivated: () => void }) {
  const [step, setStep] = useState<'intro' | 'number' | 'code'>('intro');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await requestVendorReactivation(vendor.slug, whatsappNumber);
      setStep('code');
    } catch (err) {
      setError(extractErrorMessage(err, "Impossible d'envoyer le code. Vérifiez le numéro."));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await confirmVendorReactivation(vendor.slug, code);
      onReactivated();
    } catch (err) {
      setError(extractErrorMessage(err, 'Code incorrect. Réessayez.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-sm">
      <div className="w-12 h-12 rounded-full bg-cockpit-error-container flex items-center justify-center mb-6">
        <AlertTriangle className="w-6 h-6 text-cockpit-error" />
      </div>

      <h2 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">
        Boutique désactivée
      </h2>
      <p className="mt-2 text-sm text-cockpit-on-surface-variant">
        La boutique <strong>{vendor.name}</strong> a été désactivée le <strong>{formatDate(vendor.closed_at)}</strong>.
      </p>

      {!vendor.has_whatsapp ? (
        <p className="mt-6 text-sm text-cockpit-on-surface-variant bg-cockpit-surface-container rounded-lg px-3 py-2.5">
          Aucun numéro WhatsApp n&apos;est enregistré pour cette boutique. Contactez le support Zayan pour la réactiver.
        </p>
      ) : step === 'intro' ? (
        <div className="mt-6">
          <p className="text-sm text-cockpit-on-surface-variant mb-4">
            Pour la réactiver, confirmez le numéro WhatsApp associé à cette boutique. Un code de vérification vous sera envoyé.
          </p>
          <CockpitButton type="button" onClick={() => setStep('number')} className="w-full">
            Réactiver ma boutique
          </CockpitButton>
        </div>
      ) : step === 'number' ? (
        <form onSubmit={handleSendCode} className="mt-6 space-y-4">
          {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}
          <div>
            <label className={cockpitLabelClass}>Numéro WhatsApp de la boutique</label>
            <input
              type="tel" required autoFocus placeholder="77 123 45 67" className={cockpitInputClass}
              value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)}
            />
          </div>
          <CockpitButton type="submit" disabled={loading} className="w-full">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
            {loading ? 'Envoi...' : 'Recevoir le code par WhatsApp'}
          </CockpitButton>
        </form>
      ) : (
        <form onSubmit={handleConfirmCode} className="mt-6 space-y-4">
          <p className="text-sm text-cockpit-on-surface-variant">
            Un code à 6 chiffres a été envoyé par WhatsApp au numéro enregistré.
          </p>
          {error && <p className="text-sm text-cockpit-error bg-cockpit-error-container rounded-lg px-3 py-2">{error}</p>}
          <div>
            <label className={cockpitLabelClass}>Code de vérification</label>
            <input
              type="text" inputMode="numeric" maxLength={6} required autoFocus
              placeholder="123456" className={`${cockpitInputClass} tracking-[0.3em] text-center font-semibold`}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <CockpitButton type="submit" disabled={loading || code.length !== 6} className="w-full">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {loading ? 'Vérification...' : 'Confirmer et réactiver'}
          </CockpitButton>
          <button
            type="button"
            onClick={() => { setStep('number'); setCode(''); setError(null); }}
            className="w-full text-xs font-semibold text-cockpit-on-surface-variant hover:text-cockpit-on-surface"
          >
            Changer de numéro
          </button>
        </form>
      )}
    </div>
  );
}

const HIGHLIGHTS = [
  { icon: Store, text: 'Gérez votre boutique, vos commandes et votre caisse en un seul endroit' },
  { icon: Sparkles, text: 'Paiements Wave et Orange Money directement sur votre numéro' },
  { icon: ShieldCheck, text: 'Vos données restent les vôtres, à tout moment' },
];

// Dedicated, standalone sign-in entry point — the one link every "Se
// connecter" / "Devenir vendeur" CTA across the marketplace and
// marchands.zayan-sn.com should point to, rather than each surface bundling
// its own auth UI. A vendor who hasn't onboarded yet is sent on to
// /devenir-vendeur to finish creating their shop; anyone already registered
// goes straight to their landing spot.
const ConnexionContent = () => {
  const router = useRouter();
  const params = useSearchParams();
  // Page demandée, seulement si elle est sur ce site (voir safeNextPath).
  const nextPath = safeNextPath(params.get('next'));
  // Une fois connecté : la page demandée, sinon le tableau de bord quand
  // l'espace est sur app., l'accueil du site sinon (comme avant).
  const destination = pageUrl(nextPath ?? (APP_SUBDOMAIN_ENABLED ? '/vendeur' : '/'));
  // Garde la page demandée en passant à l'autre page de connexion.
  const withNext = (path: string) => (nextPath ? `${path}?next=${encodeURIComponent(nextPath)}` : path);
  // The only two things that land here unauthenticated: a returning user
  // logging back in, and a brand-new merchant sent here from
  // /devenir-vendeur before they even have an account — those are different
  // intents and must read differently, even though both end up on the same
  // Google button.
  const isSignup = nextPath === '/devenir-vendeur';
  const { isLoading, isAuthenticated, loginWithGoogle, refresh } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const [closedVendor, setClosedVendor] = useState<ClosedVendorInfo | null>(null);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !closedVendor) {
      router.replace(destination);
    }
  }, [isLoading, isAuthenticated, closedVendor, destination, router]);

  const handleCredential = async (credential: string) => {
    setError(null);
    setAuthenticating(true);
    try {
      const { needsOnboarding, closedVendor: closed } = await loginWithGoogle(credential);
      if (closed) {
        setClosedVendor(closed);
        setAuthenticating(false);
        return;
      }
      router.replace(needsOnboarding ? '/devenir-vendeur' : destination);
    } catch (err) {
      setAuthenticating(false);
      setError(extractErrorMessage(err, 'La connexion Google a échoué. Réessayez.'));
    }
  };

  const handleReactivated = async () => {
    // The session cache was never updated after login (see loginWithGoogle's
    // closed_vendor branch) — the server-side session cookie has been valid
    // the whole time, but the client's isAuthenticated was deliberately kept
    // stale until now. Sync it before navigating, or the vendeur layout's
    // own auth check would bounce straight back to /connexion.
    await refresh();
    router.replace(appUrl('/vendeur'));
  };

  // Plain login is its own simple centered card — no marketing panel, this
  // isn't a conversion moment, it's someone who already has an account
  // coming back. Signup (isSignup) and shop-reactivation (closedVendor) both
  // keep the fuller two-panel layout below, since those are/need to
  // communicate more.
  if (!closedVendor && !isSignup) {
    return (
      <>
        <div className="min-h-screen flex items-center justify-center px-6 py-16 font-cockpit-body bg-cockpit-surface">
          <div className="w-full max-w-sm">
            <Link href={mainSiteUrl('/')} className="flex items-center gap-1.5 mb-10 justify-center">
              <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-7 w-auto" priority />
            </Link>

            <h2 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface text-center">
              Content de vous revoir
            </h2>
            <p className="mt-2 text-sm text-cockpit-on-surface-variant text-center">
              Connectez-vous avec votre compte Google pour accéder à votre boutique.
            </p>

            <div className="mt-8 flex justify-center">
              <GoogleSignInButton onCredential={handleCredential} text="signin_with" width={320} />
            </div>

            {error && (
              <p className="mt-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2 text-center">
                {error}
              </p>
            )}

            <div className="mt-8 flex items-center gap-3">
              <span className="h-px flex-1 bg-cockpit-outline-variant/40" />
              <span className="text-[11px] font-semibold uppercase tracking-wide text-cockpit-on-surface-variant">ou</span>
              <span className="h-px flex-1 bg-cockpit-outline-variant/40" />
            </div>

            <Link
              href={withNext('/connexion-employe')}
              className="mt-6 flex items-center gap-3 rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest px-4 py-3.5 transition-colors hover:border-cockpit-primary-container hover:bg-cockpit-primary-fixed/10"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cockpit-primary-fixed/40">
                <Users className="h-4 w-4 text-cockpit-primary-container" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-cockpit-on-surface">Vous êtes un membre d&apos;équipe ?</span>
                <span className="block text-xs text-cockpit-on-surface-variant">Connectez-vous avec le numéro fourni par votre responsable</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-cockpit-on-surface-variant" />
            </Link>

            <p className="mt-6 text-xs text-cockpit-on-surface-variant text-center">
              Pas encore de boutique sur Zayan ?{' '}
              <Link href="/devenir-vendeur" className="font-semibold text-cockpit-primary-container hover:underline">
                Créer ma boutique
              </Link>
            </p>
          </div>
        </div>
        <AnimatePresence>{authenticating && <AuthLoadingScreen key="auth-splash" />}</AnimatePresence>
      </>
    );
  }

  return (
    <>
      <div className="min-h-screen grid lg:grid-cols-2 font-cockpit-body bg-cockpit-surface">
        {/* Brand panel — hidden on mobile, sets the tone on desktop */}
        <div className="hidden lg:flex flex-col justify-between bg-[#2e3132] text-white p-12 relative overflow-hidden">
          <div className="absolute -top-32 -left-32 w-96 h-96 bg-cockpit-primary-container/30 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-cockpit-tertiary-container/20 rounded-full blur-3xl pointer-events-none" />

          <Link href={mainSiteUrl('/')} className="relative z-10 inline-flex items-center bg-white px-3 py-1.5 rounded w-fit">
            <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-6 w-auto" priority />
          </Link>

          <div className="relative z-10 max-w-md">
            <h1 className="font-cockpit-display text-3xl font-semibold leading-tight mb-8">
              La plateforme de commerce pensée pour les marques de beauté au Sénégal.
            </h1>
            <ul className="space-y-5">
              {HIGHLIGHTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <p className="text-sm text-white/80 pt-1.5">{text}</p>
                </li>
              ))}
            </ul>
          </div>

          <p className="relative z-10 text-xs text-white/50">© {new Date().getFullYear()} Zayan. Tous droits réservés.</p>
        </div>

        {/* Form panel */}
        <div className="flex items-center justify-center px-6 py-16">
          {closedVendor ? (
            <ReactivationFlow vendor={closedVendor} onReactivated={handleReactivated} />
          ) : (
            <div className="w-full max-w-sm">
              <Link href={mainSiteUrl('/')} className="lg:hidden flex items-center gap-1.5 mb-10 justify-center">
                <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-7 w-auto" priority />
              </Link>

              <h2 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface text-center lg:text-left">
                Créer votre boutique
              </h2>
              <p className="mt-2 text-sm text-cockpit-on-surface-variant text-center lg:text-left">
                Inscrivez-vous avec votre compte Google pour commencer à vendre sur Zayan.
              </p>

              <div className="mt-10 flex justify-center lg:justify-start">
                <GoogleSignInButton onCredential={handleCredential} text="signup_with" width={320} />
              </div>

              {error && (
                <p className="mt-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2 text-center lg:text-left">
                  {error}
                </p>
              )}

              <p className="mt-8 text-xs text-cockpit-on-surface-variant text-center lg:text-left">
                En continuant, vous acceptez les conditions d&apos;utilisation de Zayan.
              </p>

              <p className="mt-4 text-xs text-cockpit-on-surface-variant text-center lg:text-left">
                Déjà une boutique ?{' '}
                <Link href="/connexion" className="font-semibold text-cockpit-primary-container hover:underline">
                  Se connecter
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
      <AnimatePresence>{authenticating && <AuthLoadingScreen key="auth-splash" />}</AnimatePresence>
    </>
  );
};

// useSearchParams lit l'adresse, que le serveur ne connaît pas quand il prépare
// la page à l'avance : ce contenu s'affiche dans le navigateur, et le serveur
// envoie l'écran de chargement à sa place (exigé par `next build`).
const ConnexionPage = () => (
  <Suspense fallback={<PageLoading />}>
    <ConnexionContent />
  </Suspense>
);

export default ConnexionPage;
