'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import AccountFormFields from '@/src/components/auth/AccountFormFields';
import { useSession } from '@/src/hooks/useSession';
import { useAccountRegistration } from '@/src/hooks/useAccountRegistration';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';

type Tab = 'login' | 'register';

const ConnexionPage = () => {
  const router = useRouter();
  const { login } = useSession();
  const [tab, setTab] = useState<Tab>('login');

  // Login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const register = useAccountRegistration(() => router.push('/vendeur'));

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      await login(loginIdentifier, loginPassword);
      router.push('/vendeur');
    } catch (err) {
      setLoginError(extractErrorMessage(err, 'Identifiants invalides.'));
    } finally {
      setLoginLoading(false);
    }
  };

  return (
    <>
      <PageHeader title="Mon compte" />

      <section className="py-10 md:py-14">
        <div className="container mx-auto px-4 max-w-md">
          <div className="flex border-b border-[#e0e0e0] mb-6">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-colors ${
                tab === 'login' ? 'border-primary text-primary' : 'border-transparent text-body hover:text-foreground'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-colors ${
                tab === 'register' ? 'border-primary text-primary' : 'border-transparent text-body hover:text-foreground'
              }`}
            >
              Inscription
            </button>
          </div>

          {tab === 'login' ? (
            <form onSubmit={handleLogin} className="border border-[#e0e0e0] rounded-[5px] p-5">
              {loginError && (
                <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                  {loginError}
                </p>
              )}

              <label htmlFor="login-identifier" className={labelClass}>
                Numéro de téléphone <span className="text-discount">*</span>
              </label>
              <input
                id="login-identifier"
                type="text"
                required
                placeholder="77 123 45 67"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                className={`${inputClass} mb-4`}
              />

              <label htmlFor="login-password" className={labelClass}>
                Mot de passe <span className="text-discount">*</span>
              </label>
              <div className="relative mb-3">
                <input
                  id="login-password"
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((v) => !v)}
                  aria-label={showLoginPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-body"
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center justify-between mb-4">
                <button
                  type="submit"
                  disabled={loginLoading}
                  className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
                >
                  {loginLoading ? 'Connexion...' : 'Se connecter'}
                </button>
                <label className="flex items-center gap-2 text-sm text-body">
                  <input type="checkbox" className="w-4 h-4" />
                  Se souvenir de moi
                </label>
              </div>

              <a href="#" className="text-sm text-primary hover:underline">
                Mot de passe oublié ?
              </a>
            </form>
          ) : (
            <form onSubmit={register.submit} className="border border-[#e0e0e0] rounded-[5px] p-5">
              {register.error && (
                <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                  {register.error}
                </p>
              )}

              <AccountFormFields
                firstName={register.firstName}
                setFirstName={register.setFirstName}
                lastName={register.lastName}
                setLastName={register.setLastName}
                phone={register.phone}
                setPhone={register.setPhone}
                password={register.password}
                setPassword={register.setPassword}
                showPassword={showPassword}
                setShowPassword={setShowPassword}
              />

              <p className="text-xs text-body mb-4">
                Vos données personnelles seront utilisées pour améliorer votre expérience sur ce site, gérer
                l&apos;accès à votre compte et à d&apos;autres fins décrites dans notre{' '}
                <a href="#" className="text-primary hover:underline">politique de confidentialité</a>.
              </p>

              <button
                type="submit"
                disabled={register.loading}
                className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
              >
                {register.loading ? 'Inscription...' : "S'inscrire"}
              </button>
            </form>
          )}
        </div>
      </section>
    </>
  );
};

export default ConnexionPage;
