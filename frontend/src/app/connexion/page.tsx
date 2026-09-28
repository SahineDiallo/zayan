'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence } from 'framer-motion';
import GoogleSignInButton from '@/src/components/auth/GoogleSignInButton';
import AuthLoadingScreen from '@/src/components/auth/AuthLoadingScreen';
import { useSession } from '@/src/hooks/useSession';
import { extractErrorMessage } from '@/src/lib/errors';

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
      <section className="min-h-screen flex items-center justify-center bg-[#fafafa] px-4">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-2xl font-bold text-foreground">Connexion à Zayan</h1>
          <p className="mt-2 text-sm text-body">
            Connectez-vous avec votre compte Google pour continuer.
          </p>

          <div className="mt-8 flex justify-center">
            <GoogleSignInButton onCredential={handleCredential} text="signin_with" width={280} />
          </div>

          {error && <p className="mt-4 text-sm text-discount">{error}</p>}

          <p className="mt-6 text-xs text-body">
            En continuant, vous acceptez les conditions d&apos;utilisation de Zayan.
          </p>
        </div>
      </section>
      <AnimatePresence>{authenticating && <AuthLoadingScreen key="auth-splash" />}</AnimatePresence>
    </>
  );
};

export default ConnexionPage;
