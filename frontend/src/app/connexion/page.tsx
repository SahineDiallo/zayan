'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, ChevronRight, Loader2, Lock, MessageCircle, Users } from 'lucide-react';
import GoogleSignInButton from '@/src/components/auth/GoogleSignInButton';
import EmailAuthForm from '@/src/components/auth/EmailAuthForm';
import ThemeFan from '@/src/components/onboarding/ThemeFan';
import WaveDivider from '@/src/components/onboarding/WaveDivider';
import Spiral from '@/src/components/onboarding/Spiral';
import AuthLoadingScreen from '@/src/components/auth/AuthLoadingScreen';
import PageLoading from '@/src/components/PageLoading';
import {
  useSession, requestVendorReactivation, confirmVendorReactivation, type ClosedVendorInfo, type GoogleAuthResult,
} from '@/src/hooks/useSession';
import { useAuthMethods } from '@/src/hooks/useAuthMethods';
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

      <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">
        Boutique désactivée
      </h1>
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

// Ce que le panneau prune promet : seulement ce que Zayan fait déjà.
const HIGHLIGHTS = [
  'Votre site est en ligne dès la création de la boutique',
  'Paiements Wave directement sur votre numéro',
  'Commandes, stock et caisse au même endroit',
];

// Le bouton Google exige une largeur fixe en pixels : on lui donne celle de
// la colonne, entre les bornes de Google (200 à 400 px).
function FittedGoogleButton({ onCredential, text }: { onCredential: (credential: string) => void; text: 'signin_with' | 'signup_with' }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(200, Math.min(400, Math.floor(entry.contentRect.width))));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} className="min-h-[44px] w-full">
      {width !== null && <GoogleSignInButton onCredential={onCredential} text={text} width={width} />}
    </div>
  );
}

// Point d'entrée unique de la connexion et de l'inscription des marchands.
// Un marchand sans boutique part ensuite sur /devenir-vendeur ; les autres
// vont à la page demandée. « Site en direct » (spec D2 §3.2) : le formulaire
// à gauche, et à droite le panneau prune avec les trois thèmes en éventail.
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
  // Venir de /devenir-vendeur, c'est créer un compte ; sinon, revenir.
  const isSignup = nextPath === '/devenir-vendeur';
  const { isLoading, isAuthenticated, loginWithGoogle, refresh } = useSession();
  const methods = useAuthMethods();
  const [error, setError] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const [closedVendor, setClosedVendor] = useState<ClosedVendorInfo | null>(null);
  // Vrai dès qu'une connexion de cette page choisit elle-même où aller :
  // l'effet ci-dessous ne doit pas l'envoyer ailleurs.
  const navigating = useRef(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated && !closedVendor && !navigating.current) {
      router.replace(destination);
    }
  }, [isLoading, isAuthenticated, closedVendor, destination, router]);

  const afterSignIn = ({ needsOnboarding, closedVendor: closed }: GoogleAuthResult) => {
    if (closed) {
      setAuthenticating(false);
      setClosedVendor(closed);
      return;
    }
    navigating.current = true;
    setAuthenticating(true);
    router.replace(needsOnboarding ? '/devenir-vendeur' : destination);
  };

  const handleCredential = async (credential: string) => {
    setError(null);
    setAuthenticating(true);
    try {
      afterSignIn(await loginWithGoogle(credential));
    } catch (err) {
      setAuthenticating(false);
      setError(extractErrorMessage(err, 'La connexion Google a échoué. Réessayez.'));
    }
  };

  const handleReactivated = async () => {
    // The session cache was never updated after login (see signIn's
    // closed_vendor branch) — the server-side session cookie has been valid
    // the whole time, but the client's isAuthenticated was deliberately kept
    // stale until now. Sync it before navigating, or the vendeur layout's
    // own auth check would bounce straight back to /connexion.
    navigating.current = true;
    await refresh();
    router.replace(appUrl('/vendeur'));
  };

  const linkClass = 'font-semibold text-cockpit-primary-container underline-offset-2 hover:underline';

  return (
    <>
      <div className="min-h-screen bg-cockpit-surface font-cockpit-body text-cockpit-on-surface lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Bandeau prune des petits écrans : le panneau de droite, en court. */}
        <div aria-hidden className="relative overflow-hidden bg-[#9B0762] px-5 pb-9 pt-5 text-white lg:hidden">
          <Spiral animate={false} className="absolute -right-6 -top-8 h-32 w-32 text-white/20" />
          <p className="relative max-w-[16rem] font-cockpit-display text-lg font-semibold leading-snug">
            Votre site, prêt en quelques minutes
          </p>
          <WaveDivider orientation="horizontal" />
        </div>

        <div className="flex justify-center px-5 py-10 sm:px-8 lg:items-center lg:py-16">
          <div className="w-full max-w-[24rem]">
            <Link href={mainSiteUrl('/')} className="mb-10 inline-flex">
              <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="h-7 w-auto object-contain" priority />
            </Link>

            {closedVendor ? (
              <ReactivationFlow vendor={closedVendor} onReactivated={handleReactivated} />
            ) : (
              <>
                <h1 className="font-cockpit-display text-[1.75rem] font-bold leading-tight">
                  {isSignup ? 'Créer votre boutique' : 'Content de vous revoir'}
                </h1>
                <p className="mt-2 text-sm text-cockpit-on-surface-variant">
                  {isSignup
                    ? 'Créez votre compte : votre site sera en ligne dès la fin de l’inscription.'
                    : 'Connectez-vous pour retrouver votre boutique.'}
                </p>

                <div className="mt-8">
                  {methods.isLoading ? (
                    <div className="h-11 animate-pulse rounded-lg bg-cockpit-surface-container" />
                  ) : (
                    <>
                      {methods.google && (
                        <FittedGoogleButton onCredential={handleCredential} text={isSignup ? 'signup_with' : 'signin_with'} />
                      )}
                      {error && (
                        <p role="alert" className="mt-4 rounded-lg border border-cockpit-error/30 bg-cockpit-error-container px-3 py-2 text-sm text-cockpit-error">
                          {error}
                        </p>
                      )}
                      {methods.google && methods.email && (
                        <div className="my-6 flex items-center gap-3 text-xs text-cockpit-on-surface-variant">
                          <span className="h-px flex-1 bg-cockpit-outline-variant/50" />
                          ou avec votre e-mail
                          <span className="h-px flex-1 bg-cockpit-outline-variant/50" />
                        </div>
                      )}
                      {methods.email && (
                        <EmailAuthForm key={isSignup ? 'signup' : 'login'} initialMode={isSignup ? 'signup' : 'login'} onSignedIn={afterSignIn} />
                      )}
                    </>
                  )}
                </div>

                {isSignup ? (
                  <>
                    <p className="mt-8 text-sm text-cockpit-on-surface-variant">
                      Déjà une boutique ?{' '}
                      <Link href="/connexion" className={linkClass}>Se connecter</Link>
                    </p>
                    <p className="mt-3 text-xs text-cockpit-on-surface-variant">
                      En continuant, vous acceptez les conditions d’utilisation de Zayan.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-8 text-sm text-cockpit-on-surface-variant">
                      Pas encore de boutique ?{' '}
                      <Link href="/devenir-vendeur" className={linkClass}>Créer ma boutique</Link>
                    </p>
                    <Link
                      href={withNext('/connexion-employe')}
                      className="mt-6 flex items-center gap-3 rounded-xl border border-cockpit-outline-variant/40 bg-cockpit-surface-lowest px-4 py-3.5 transition-colors hover:border-cockpit-primary-container hover:bg-cockpit-primary-fixed/10"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cockpit-primary-fixed/40">
                        <Users className="h-4 w-4 text-cockpit-primary-container" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-cockpit-on-surface">Vous êtes un membre d’équipe ?</span>
                        <span className="block text-xs text-cockpit-on-surface-variant">Connectez-vous avec le numéro fourni par votre responsable</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-cockpit-on-surface-variant" />
                    </Link>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Panneau prune des grands écrans. */}
        <section
          aria-labelledby="connexion-panneau"
          className="relative hidden overflow-hidden bg-[linear-gradient(180deg,#9B0762_0%,#74054a_58%,#4b0230_100%)] text-white lg:flex lg:flex-col"
        >
          <WaveDivider orientation="vertical" />
          <Spiral animate className="absolute -right-16 -top-16 h-80 w-80 text-white/15" />
          <div className="relative flex flex-1 flex-col justify-center py-14 pl-20 pr-12 xl:pl-28 xl:pr-16">
            <h2 id="connexion-panneau" className="max-w-[13ch] font-cockpit-display text-[2.4rem] font-semibold leading-[1.08] xl:text-[2.75rem]">
              Votre site, prêt en quelques minutes
            </h2>
            <ul className="mt-6 space-y-2.5 text-[0.95rem] text-white/85">
              {HIGHLIGHTS.map((text) => (
                <li key={text} className="flex items-start gap-2.5">
                  <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-white/70" />
                  {text}
                </li>
              ))}
            </ul>
            <div className="mt-12">
              <ThemeFan />
            </div>
          </div>
          <svg aria-hidden focusable="false" viewBox="0 0 800 90" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-20 w-full">
            <path d="M0,90 V70 Q400,-20 800,60 V90 Z" fill="white" fillOpacity="0.06" />
          </svg>
        </section>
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
