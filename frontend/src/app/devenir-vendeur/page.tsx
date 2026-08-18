'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import AccountFormFields from '@/src/components/auth/AccountFormFields';
import { useSession } from '@/src/hooks/useSession';
import { useAccountRegistration } from '@/src/hooks/useAccountRegistration';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';

type Step = 'account' | 'shop' | 'success';

const DevenirVendeurPage = () => {
  const { user, isLoading, isAuthenticated } = useSession();
  const [step, setStep] = useState<Step>('account');
  const [showPassword, setShowPassword] = useState(false);

  const account = useAccountRegistration(() => setStep('shop'));

  useEffect(() => {
    if (!isLoading && isAuthenticated) setStep('shop');
  }, [isLoading, isAuthenticated]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [waveNumber, setWaveNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [sameAsPhone, setSameAsPhone] = useState(true);
  const [shopError, setShopError] = useState<string | null>(null);
  const [shopLoading, setShopLoading] = useState(false);
  const [submittedShopName, setSubmittedShopName] = useState<string | null>(null);

  // Prefill the shop's contact phone with the one just used to create the account.
  useEffect(() => {
    if (step === 'shop' && !phone && account.phone) setPhone(account.phone);
  }, [step, phone, account.phone]);

  const handleShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setShopError(null);
    setShopLoading(true);
    try {
      const vendor = await apiClient.post<{ name: string }>('/vendors/', {
        name,
        description,
        phone,
        email,
        wave_number: waveNumber,
        whatsapp_number: sameAsPhone ? phone : whatsappNumber,
      });
      setSubmittedShopName(vendor.name);
      setStep('success');
    } catch (err) {
      setShopError(extractErrorMessage(err, "Une erreur est survenue lors de l'envoi de votre demande."));
    } finally {
      setShopLoading(false);
    }
  };

  if (isLoading) {
    return (
      <>
        <PageHeader title="Devenir vendeur" />
        <div className="container mx-auto px-4 py-16 text-center text-body">Chargement...</div>
      </>
    );
  }

  if (step === 'success') {
    return (
      <>
        <PageHeader title="Devenir vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <CheckCircle2 className="w-12 h-12 text-primary mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-foreground mb-2">Demande envoyée !</h2>
          <p className="text-body mb-6">
            Votre boutique <span className="font-semibold text-foreground">{submittedShopName}</span> a bien été
            créée et est en attente de validation par notre équipe. Vous recevrez une notification dès qu&apos;elle
            sera approuvée et visible sur Zayan.
          </p>
          <Link href="/" className="text-primary hover:underline text-sm font-semibold">
            Retour à l&apos;accueil
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Devenir vendeur" />

      <section className="py-10 md:py-14">
        <div className="container mx-auto px-4 max-w-2xl">
          <p className="text-xs font-semibold text-primary mb-2">
            {step === 'account' ? 'Étape 1 sur 2 — Votre compte' : 'Étape 2 sur 2 — Votre boutique'}
          </p>

          {step === 'account' ? (
            <>
              <p className="text-body mb-6">
                Créez votre compte Zayan pour commencer. L&apos;étape suivante vous permettra de renseigner les
                informations de votre boutique.
              </p>

              <form onSubmit={account.submit} className="border border-[#e0e0e0] rounded-[5px] p-5">
                {account.error && (
                  <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                    {account.error}
                  </p>
                )}

                <AccountFormFields
                  firstName={account.firstName}
                  setFirstName={account.setFirstName}
                  lastName={account.lastName}
                  setLastName={account.setLastName}
                  phone={account.phone}
                  setPhone={account.setPhone}
                  password={account.password}
                  setPassword={account.setPassword}
                  showPassword={showPassword}
                  setShowPassword={setShowPassword}
                />

                <button
                  type="submit"
                  disabled={account.loading}
                  className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
                >
                  {account.loading ? 'Création...' : 'Continuer'}
                </button>

                <p className="text-xs text-body mt-4">
                  Déjà un compte ?{' '}
                  <Link href="/connexion" className="text-primary hover:underline">
                    Connectez-vous
                  </Link>
                  , puis revenez sur cette page.
                </p>
              </form>
            </>
          ) : (
            <>
              <p className="text-body mb-6">
                Bonjour {user?.first_name || account.firstName}, complétez les informations de votre boutique. Une
                fois validée par notre équipe, elle sera visible par les acheteurs sur Zayan.
              </p>

              <form onSubmit={handleShopSubmit} className="border border-[#e0e0e0] rounded-[5px] p-5">
                {shopError && (
                  <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                    {shopError}
                  </p>
                )}

                <label htmlFor="vendor-name" className={labelClass}>
                  Nom de la boutique <span className="text-discount">*</span>
                </label>
                <input
                  id="vendor-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex : Boutique Awa Cosmetics"
                  className={`${inputClass} mb-4`}
                />

                <label htmlFor="vendor-description" className={labelClass}>
                  Description de la boutique <span className="text-discount">*</span>
                </label>
                <textarea
                  id="vendor-description"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  placeholder="Présentez votre boutique et vos produits en quelques phrases..."
                  className={`${inputClass} h-auto py-2 mb-4 resize-none`}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <div>
                    <label htmlFor="vendor-phone" className={labelClass}>
                      Téléphone <span className="text-discount">*</span>
                    </label>
                    <input
                      id="vendor-phone"
                      type="tel"
                      required
                      placeholder="77 123 45 67"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="vendor-email" className={labelClass}>
                      E-mail de la boutique <span className="text-body font-normal">(optionnel)</span>
                    </label>
                    <input
                      id="vendor-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <label htmlFor="vendor-wave" className={labelClass}>
                  Numéro Wave (pour recevoir vos paiements) <span className="text-discount">*</span>
                </label>
                <input
                  id="vendor-wave"
                  type="tel"
                  required
                  placeholder="77 123 45 67"
                  value={waveNumber}
                  onChange={(e) => setWaveNumber(e.target.value)}
                  className={`${inputClass} mb-4`}
                />

                <label htmlFor="vendor-whatsapp" className={labelClass}>
                  Numéro WhatsApp (pour recevoir vos commandes)
                </label>
                <label className="flex items-center gap-2 text-sm text-body mb-2">
                  <input
                    type="checkbox"
                    checked={sameAsPhone}
                    onChange={(e) => setSameAsPhone(e.target.checked)}
                    className="w-4 h-4"
                  />
                  Identique au numéro de téléphone
                </label>
                {!sameAsPhone && (
                  <input
                    id="vendor-whatsapp"
                    type="tel"
                    placeholder="77 123 45 67"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className={`${inputClass} mb-4`}
                  />
                )}

                <p className="text-xs text-body mb-4 mt-4">
                  Votre boutique sera examinée par notre équipe avant d&apos;être publiée sur Zayan. Ce délai nous
                  permet de garantir la qualité et la fiabilité des vendeurs sur la plateforme.
                </p>

                <button
                  type="submit"
                  disabled={shopLoading}
                  className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
                >
                  {shopLoading ? 'Envoi...' : 'Envoyer ma demande'}
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    </>
  );
};

export default DevenirVendeurPage;
