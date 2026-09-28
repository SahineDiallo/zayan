'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence } from 'framer-motion';
import { ShieldCheck, Sparkles, Store } from 'lucide-react';
import GoogleSignInButton from '@/src/components/auth/GoogleSignInButton';
import AuthLoadingScreen from '@/src/components/auth/AuthLoadingScreen';
import { useSession } from '@/src/hooks/useSession';
import { extractErrorMessage } from '@/src/lib/errors';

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
const ConnexionPage = () => {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = params.get('next');
  const { isLoading, isAuthenticated, loginWithGoogle } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(nextPath || '/');
    }
  }, [isLoading, isAuthenticated, nextPath, router]);

  const handleCredential = async (credential: string) => {
    setError(null);
    setAuthenticating(true);
    try {
      const { needsOnboarding } = await loginWithGoogle(credential);
      router.replace(needsOnboarding ? '/devenir-vendeur' : nextPath || '/');
    } catch (err) {
      setAuthenticating(false);
      setError(extractErrorMessage(err, 'La connexion Google a échoué. Réessayez.'));
    }
  };

  return (
    <>
      <div className="min-h-screen grid lg:grid-cols-2 font-cockpit-body bg-cockpit-surface">
        {/* Brand panel — hidden on mobile, sets the tone on desktop */}
        <div className="hidden lg:flex flex-col justify-between bg-[#2e3132] text-white p-12 relative overflow-hidden">
          <div className="absolute -top-32 -left-32 w-96 h-96 bg-cockpit-primary-container/30 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-cockpit-tertiary-container/20 rounded-full blur-3xl pointer-events-none" />

          <Link href="/" className="relative z-10 flex items-center gap-1.5">
            <span className="font-cockpit-display text-2xl font-bold">Zayan</span>
            <span className="h-2 w-2 rounded-full bg-cockpit-primary-container" />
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
          <div className="w-full max-w-sm">
            <Link href="/" className="lg:hidden flex items-center gap-1.5 mb-10 justify-center">
              <Image src="/zayan_logo.png" alt="Zayan" width={120} height={32} className="object-contain h-7 w-auto" priority />
            </Link>

            <h2 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface text-center lg:text-left">
              Connexion
            </h2>
            <p className="mt-2 text-sm text-cockpit-on-surface-variant text-center lg:text-left">
              Connectez-vous avec votre compte Google pour continuer.
            </p>

            <div className="mt-10 flex justify-center lg:justify-start">
              <GoogleSignInButton onCredential={handleCredential} text="signin_with" width={320} />
            </div>

            {error && (
              <p className="mt-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2 text-center lg:text-left">
                {error}
              </p>
            )}

            <p className="mt-8 text-xs text-cockpit-on-surface-variant text-center lg:text-left">
              En continuant, vous acceptez les conditions d&apos;utilisation de Zayan.
            </p>
          </div>
        </div>
      </div>
      <AnimatePresence>{authenticating && <AuthLoadingScreen key="auth-splash" />}</AnimatePresence>
    </>
  );
};

export default ConnexionPage;
