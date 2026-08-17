'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import { useSession } from '@/src/hooks/useSession';
import { apiClient, ApiError } from '@/src/lib/apiClient';

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.body && typeof err.body === 'object') {
    const body = err.body as Record<string, string[] | string>;
    const messages = Object.values(body).flatMap((v) => (Array.isArray(v) ? v : [v]));
    if (messages.length > 0) return messages.join(' ');
  }
  return fallback;
}

const ConnexionPage = () => {
  const router = useRouter();
  const { login, refresh } = useSession();

  // Login form
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Register form
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [registerLoading, setRegisterLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      await login(loginUsername, loginPassword);
      router.push('/');
    } catch (err) {
      setLoginError(extractErrorMessage(err, 'Identifiants invalides.'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegisterError(null);
    setRegisterLoading(true);
    try {
      await apiClient.post('/accounts/register/', {
        username,
        email,
        password,
        first_name: firstName,
        last_name: lastName,
        phone,
      });
      await refresh();
      router.push('/');
    } catch (err) {
      setRegisterError(extractErrorMessage(err, "Une erreur est survenue lors de l'inscription."));
    } finally {
      setRegisterLoading(false);
    }
  };

  const inputClass =
    'w-full h-9 px-3.5 py-1.5 text-sm border border-[#e0e0e0] rounded-[3px] outline-none focus:border-primary transition-colors';
  const labelClass = 'block text-sm font-medium text-foreground mb-1.5';

  return (
    <>
      <PageHeader title="Mon compte" />

      <section className="py-10 md:py-14">
        <div className="container mx-auto px-4 grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-4xl">
          {/* Login */}
          <div>
            <h2 className="text-[28px] font-bold text-foreground mb-3.5">Connexion</h2>
            <form onSubmit={handleLogin} className="border border-[#e0e0e0] rounded-[5px] p-5">
              {loginError && (
                <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                  {loginError}
                </p>
              )}

              <label htmlFor="login-username" className={labelClass}>
                Nom d&apos;utilisateur ou adresse e-mail <span className="text-discount">*</span>
              </label>
              <input
                id="login-username"
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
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
          </div>

          {/* Register */}
          <div>
            <h2 className="text-[28px] font-bold text-foreground mb-3.5">Inscription</h2>
            <form onSubmit={handleRegister} className="border border-[#e0e0e0] rounded-[5px] p-5">
              {registerError && (
                <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                  {registerError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label htmlFor="first-name" className={labelClass}>
                    Prénom <span className="text-discount">*</span>
                  </label>
                  <input
                    id="first-name"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="last-name" className={labelClass}>
                    Nom <span className="text-discount">*</span>
                  </label>
                  <input
                    id="last-name"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <label htmlFor="username" className={labelClass}>
                Nom d&apos;utilisateur <span className="text-discount">*</span>
              </label>
              <input
                id="username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={`${inputClass} mb-4`}
              />

              <label htmlFor="email" className={labelClass}>
                Adresse e-mail <span className="text-discount">*</span>
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`${inputClass} mb-4`}
              />

              <label htmlFor="phone" className={labelClass}>
                Téléphone <span className="text-discount">*</span>
              </label>
              <input
                id="phone"
                type="tel"
                required
                placeholder="77 123 45 67"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`${inputClass} mb-4`}
              />

              <label htmlFor="password" className={labelClass}>
                Mot de passe <span className="text-discount">*</span>
              </label>
              <div className="relative mb-4">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-body"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <p className="text-xs text-body mb-4">
                Vos données personnelles seront utilisées pour améliorer votre expérience sur ce site, gérer
                l&apos;accès à votre compte et à d&apos;autres fins décrites dans notre{' '}
                <a href="#" className="text-primary hover:underline">politique de confidentialité</a>.
              </p>

              <button
                type="submit"
                disabled={registerLoading}
                className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
              >
                {registerLoading ? 'Inscription...' : "S'inscrire"}
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  );
};

export default ConnexionPage;
