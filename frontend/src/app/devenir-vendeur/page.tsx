'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import PageHeader from '@/src/components/PageHeader';
import { useSession } from '@/src/hooks/useSession';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';

const inputClass =
  'w-full h-9 px-3.5 py-1.5 text-sm border border-[#e0e0e0] rounded-[3px] outline-none focus:border-primary transition-colors';
const labelClass = 'block text-sm font-medium text-foreground mb-1.5';

const DevenirVendeurPage = () => {
  const { user, isLoading, isAuthenticated } = useSession();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [waveNumber, setWaveNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [sameAsPhone, setSameAsPhone] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const vendor = await apiClient.post<{ name: string }>('/vendors/', {
        name,
        description,
        phone,
        email,
        wave_number: waveNumber,
        whatsapp_number: sameAsPhone ? phone : whatsappNumber,
      });
      setSubmitted(vendor.name);
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'envoi de votre demande."));
    } finally {
      setLoading(false);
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

  if (!isAuthenticated) {
    return (
      <>
        <PageHeader title="Devenir vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <p className="text-foreground mb-6">
            Vous devez être connecté pour créer votre boutique sur Zayan.
          </p>
          <Link
            href="/connexion"
            className="inline-block bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px]"
          >
            Se connecter / S&apos;inscrire
          </Link>
        </div>
      </>
    );
  }

  if (submitted) {
    return (
      <>
        <PageHeader title="Devenir vendeur" />
        <div className="container mx-auto px-4 py-16 max-w-lg text-center">
          <CheckCircle2 className="w-12 h-12 text-primary mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-foreground mb-2">Demande envoyée !</h2>
          <p className="text-body mb-6">
            Votre boutique <span className="font-semibold text-foreground">{submitted}</span> a bien été créée
            et est en attente de validation par notre équipe. Vous recevrez une notification dès qu&apos;elle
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
          <p className="text-body mb-6">
            Bonjour {user?.first_name || user?.username}, complétez les informations de votre boutique. Une fois
            validée par notre équipe, elle sera visible par les acheteurs sur Zayan.
          </p>

          <form onSubmit={handleSubmit} className="border border-[#e0e0e0] rounded-[5px] p-5">
            {error && (
              <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">
                {error}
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
                  E-mail de la boutique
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
              disabled={loading}
              className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
            >
              {loading ? 'Envoi...' : 'Envoyer ma demande'}
            </button>
          </form>
        </div>
      </section>
    </>
  );
};

export default DevenirVendeurPage;
