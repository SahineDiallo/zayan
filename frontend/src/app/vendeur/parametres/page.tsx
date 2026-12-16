'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useSession } from '@/src/hooks/useSession';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import ProductFamiliesSettings from '@/src/components/vendeur/ProductFamiliesSettings';
import { ALL_DELIVERY_PLACES } from '@/src/data/dakarQuartiers';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import QuartierMultiSelect from '@/src/components/vendeur/QuartierMultiSelect';
import { ZAYAN_HOME_URL } from '@/src/lib/shopUrl';
import RevealPasswordInput from '@/src/components/ui/RevealPasswordInput';
import WhatsAppLinkCard from '@/src/components/vendeur/WhatsAppLinkCard';

const VendeurParametresPage = () => {
  const { vendor, refresh } = useVendor();
  const { logout } = useSession();
  const router = useRouter();

  const [closeConfirmText, setCloseConfirmText] = useState('');
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [waveNumber, setWaveNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [ninea, setNinea] = useState('');
  const [rccm, setRccm] = useState('');
  const [legalAddress, setLegalAddress] = useState('');
  const [defaultTvaRate, setDefaultTvaRate] = useState('18');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [selectedQuartiers, setSelectedQuartiers] = useState<string[]>([]);
  const [zoneFee, setZoneFee] = useState('');
  const [zoneError, setZoneError] = useState<string | null>(null);
  const [addingZone, setAddingZone] = useState(false);

  useEffect(() => {
    if (!vendor) return;
    setName(vendor.name);
    setDescription(vendor.description);
    setPhone(vendor.phone);
    setEmail(vendor.email);
    setWaveNumber(vendor.wave_number);
    setWhatsappNumber(vendor.whatsapp_number);
    setIsActive(vendor.is_active);
    setNinea(vendor.ninea);
    setRccm(vendor.rccm);
    setLegalAddress(vendor.legal_address);
    setDefaultTvaRate(vendor.default_tva_rate);
  }, [vendor]);

  if (!vendor) return null;
  if (!vendor.my_permissions?.settings) return <NoSectionAccess />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);
    try {
      await apiClient.patch(`/vendors/${vendor.slug}/`, {
        name,
        description,
        phone,
        email,
        wave_number: waveNumber,
        whatsapp_number: whatsappNumber,
        is_active: isActive,
        ninea,
        rccm,
        legal_address: legalAddress,
        default_tva_rate: defaultTvaRate,
      });
      await refresh();
      setSaved(true);
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'enregistrement."));
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (field: 'logo' | 'banner', file: File) => {
    const setUploading = field === 'logo' ? setUploadingLogo : setUploadingBanner;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append(field, file);
      await apiClient.patch(`/vendors/${vendor.slug}/`, formData);
      await refresh();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'envoi de l'image."));
    } finally {
      setUploading(false);
    }
  };

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setZoneError(null);
    if (selectedQuartiers.length === 0) {
      setZoneError('Choisissez au moins une zone.');
      return;
    }
    setAddingZone(true);
    try {
      await Promise.all(
        selectedQuartiers.map((zoneName) =>
          apiClient.post('/vendors/delivery-zones/', { vendor: vendor.id, zone_name: zoneName, fee: zoneFee })
        )
      );
      setSelectedQuartiers([]);
      setZoneFee('');
      await refresh();
    } catch (err) {
      setZoneError(extractErrorMessage(err, "Une erreur est survenue lors de l'ajout des zones."));
    } finally {
      setAddingZone(false);
    }
  };

  const handleDeleteZone = async (zoneId: string) => {
    try {
      await apiClient.delete(`/vendors/delivery-zones/${zoneId}/`);
      await refresh();
    } catch {
      setZoneError('Impossible de supprimer cette zone pour le moment.');
    }
  };

  const handleCloseAccount = async () => {
    if (!vendor || closeConfirmText.trim() !== vendor.name) return;
    setClosing(true);
    setCloseError(null);
    try {
      await apiClient.post(`/vendors/${vendor.slug}/close/`);
      await logout();
      // Accueil du site principal (hors de app.zayan-sn.com, le cas échéant).
      router.push(ZAYAN_HOME_URL);
    } catch (err) {
      setCloseError(extractErrorMessage(err, 'Impossible de fermer la boutique pour le moment.'));
      setClosing(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);
    if (newPassword !== confirmPassword) {
      setPasswordError('Les nouveaux mots de passe ne correspondent pas.');
      return;
    }
    setChangingPassword(true);
    try {
      await apiClient.post('/accounts/change-password/', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
    } catch (err) {
      setPasswordError(extractErrorMessage(err, 'Impossible de modifier le mot de passe.'));
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="space-y-8 font-cockpit-body">
      <h1 className="font-cockpit-display text-2xl font-bold text-cockpit-on-surface">Paramètres</h1>
      <div>
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-4">Logo et bannière</h2>
        <div className="flex flex-col sm:flex-row gap-6">
          <div>
            <p className="text-sm font-medium text-cockpit-on-surface mb-2">Logo</p>
            <div className="relative w-24 h-24 rounded-full overflow-hidden bg-cockpit-surface-low border border-cockpit-outline-variant/40 mb-2">
              {vendor.logo && <Image src={vendor.logo} alt={vendor.name} fill className="object-cover" />}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload('logo', f); }}
            />
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploadingLogo}
              className="text-xs font-semibold text-cockpit-primary-container hover:underline disabled:opacity-60"
            >
              {uploadingLogo ? 'Envoi...' : 'Changer le logo'}
            </button>
          </div>

          <div className="flex-1">
            <p className="text-sm font-medium text-cockpit-on-surface mb-2">Bannière</p>
            <div className="relative w-full h-24 rounded-xl overflow-hidden bg-cockpit-surface-low border border-cockpit-outline-variant/40 mb-2">
              {vendor.banner && <Image src={vendor.banner} alt={vendor.name} fill className="object-cover" />}
            </div>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageUpload('banner', f); }}
            />
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              disabled={uploadingBanner}
              className="text-xs font-semibold text-cockpit-primary-container hover:underline disabled:opacity-60"
            >
              {uploadingBanner ? 'Envoi...' : 'Changer la bannière'}
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-4">Informations de la boutique</h2>

        {error && (
          <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">{error}</p>
        )}
        {saved && (
          <p className="mb-4 text-sm text-cockpit-success bg-cockpit-success/10 border border-cockpit-success/30 rounded-lg px-3 py-2">
            Modifications enregistrées.
          </p>
        )}

        <label htmlFor="settings-name" className={cockpitLabelClass}>Nom de la boutique</label>
        <input id="settings-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={`${cockpitInputClass} mb-4`} />

        <label htmlFor="settings-description" className={cockpitLabelClass}>Description</label>
        <textarea id="settings-description" required value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={`${cockpitInputClass} h-auto py-2 mb-4 resize-none`} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label htmlFor="settings-phone" className={cockpitLabelClass}>Téléphone</label>
            <input id="settings-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className={cockpitInputClass} />
          </div>
          <div>
            <label htmlFor="settings-email" className={cockpitLabelClass}>E-mail <span className="text-cockpit-on-surface-variant font-normal">(optionnel)</span></label>
            <input id="settings-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={cockpitInputClass} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label htmlFor="settings-wave" className={cockpitLabelClass}>Numéro Wave</label>
            <input id="settings-wave" type="tel" required value={waveNumber} onChange={(e) => setWaveNumber(e.target.value)} className={cockpitInputClass} />
          </div>
          <div>
            <label htmlFor="settings-whatsapp" className={cockpitLabelClass}>Numéro WhatsApp</label>
            <input id="settings-whatsapp" type="tel" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} className={cockpitInputClass} />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-cockpit-on-surface mb-5">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4 accent-cockpit-primary-container" />
          Boutique active (visible par les acheteurs si approuvée)
        </label>

        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mt-6 mb-1">Identité légale &amp; facturation</h2>
        <p className="text-sm text-cockpit-on-surface-variant mb-4">
          Affichées sur vos factures et devis proforma. Optionnelles, mais recommandées pour des documents conformes.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label htmlFor="settings-ninea" className={cockpitLabelClass}>NINEA <span className="text-cockpit-on-surface-variant font-normal">(optionnel)</span></label>
            <input id="settings-ninea" type="text" value={ninea} onChange={(e) => setNinea(e.target.value)} className={cockpitInputClass} />
          </div>
          <div>
            <label htmlFor="settings-rccm" className={cockpitLabelClass}>RCCM <span className="text-cockpit-on-surface-variant font-normal">(optionnel)</span></label>
            <input id="settings-rccm" type="text" value={rccm} onChange={(e) => setRccm(e.target.value)} className={cockpitInputClass} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <div>
            <label htmlFor="settings-legal-address" className={cockpitLabelClass}>Adresse légale <span className="text-cockpit-on-surface-variant font-normal">(optionnel)</span></label>
            <input id="settings-legal-address" type="text" value={legalAddress} onChange={(e) => setLegalAddress(e.target.value)} className={cockpitInputClass} />
          </div>
          <div>
            <label htmlFor="settings-tva" className={cockpitLabelClass}>TVA par défaut (%)</label>
            <input id="settings-tva" type="number" min="0" max="100" step="0.5" value={defaultTvaRate} onChange={(e) => setDefaultTvaRate(e.target.value)} className={cockpitInputClass} />
            <p className="mt-1 text-xs text-cockpit-on-surface-variant">Pré-remplit le taux de TVA sur chaque nouvelle facture — modifiable au cas par cas.</p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-60"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
      </form>

      <ProductFamiliesSettings />

      {vendor.my_permissions?.is_owner && (
        <WhatsAppLinkCard vendorId={vendor.id} shopNumber={vendor.whatsapp_number || vendor.phone} />
      )}

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-1">Zones de livraison</h2>
        <p className="text-sm text-cockpit-on-surface-variant mb-4">Choisissez les zones où vous livrez, à Dakar ou ailleurs au Sénégal, avec le prix pour chacune. Dès qu&apos;une zone est ajoutée, vos clients ne peuvent commander que vers vos zones. Sans aucune zone, toutes les zones sont proposées et le tarif par défaut s&apos;applique.</p>

        {zoneError && (
          <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">{zoneError}</p>
        )}

        {vendor.delivery_zones.length > 0 && (
          <ul className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8">
            {vendor.delivery_zones.map((zone) => (
              <li key={zone.id} className="flex items-center justify-between py-2.5 border-b border-cockpit-outline-variant/30">
                <span className="text-sm text-cockpit-on-surface">{zone.zone_name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-cockpit-on-surface-variant">{Number(zone.fee).toLocaleString('fr-FR')} FCFA</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteZone(zone.id)}
                    aria-label={`Supprimer la zone ${zone.zone_name}`}
                    className="text-cockpit-on-surface-variant hover:text-cockpit-error transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddZone} className="flex flex-col sm:flex-row gap-3">
          <div className="sm:flex-1">
            <QuartierMultiSelect
              options={ALL_DELIVERY_PLACES.filter((q) => !vendor.delivery_zones.some((z) => z.zone_name === q))}
              selected={selectedQuartiers}
              onChange={setSelectedQuartiers}
            />
          </div>
          <input
            type="number"
            required
            min="0"
            step="1"
            placeholder="Frais (FCFA)"
            value={zoneFee}
            onChange={(e) => setZoneFee(e.target.value)}
            className={`${cockpitInputClass} sm:w-40`}
          />
          <button
            type="submit"
            disabled={addingZone}
            className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-5 py-2.5 rounded-xl disabled:opacity-60 whitespace-nowrap"
          >
            {addingZone ? 'Ajout...' : 'Ajouter'}
          </button>
        </form>
      </div>

      <form onSubmit={handleChangePassword} className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-4">Sécurité</h2>

        {passwordError && (
          <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">{passwordError}</p>
        )}
        {passwordSaved && (
          <p className="mb-4 text-sm text-cockpit-success bg-cockpit-success/10 border border-cockpit-success/30 rounded-lg px-3 py-2">
            Mot de passe modifié.
          </p>
        )}

        <label htmlFor="current-password" className={cockpitLabelClass}>Mot de passe actuel</label>
        <RevealPasswordInput
          id="current-password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={cockpitInputClass} wrapperClassName="mb-4"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <div>
            <label htmlFor="new-password" className={cockpitLabelClass}>Nouveau mot de passe</label>
            <RevealPasswordInput
              id="new-password"
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={cockpitInputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className={cockpitLabelClass}>Confirmer le mot de passe</label>
            <RevealPasswordInput
              id="confirm-password"
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={cockpitInputClass}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={changingPassword}
          className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-60"
        >
          {changingPassword ? 'Enregistrement...' : 'Modifier le mot de passe'}
        </button>
      </form>

      {vendor.my_permissions?.is_owner && (
        <div className="border border-cockpit-error/40 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-5 h-5 text-cockpit-error" />
            <h2 className="font-cockpit-display text-lg font-bold text-cockpit-error">Zone de danger</h2>
          </div>
          <p className="text-sm text-cockpit-on-surface-variant mb-5">
            Fermer votre boutique la rend invisible sur Zayan et désactive votre accès au tableau de bord.
            Vos commandes, factures et données ne sont pas supprimées — contactez le support si vous avez besoin de les récupérer plus tard.
          </p>

          {closeError && (
            <p className="mb-4 text-sm text-cockpit-error bg-cockpit-error-container border border-cockpit-error/30 rounded-lg px-3 py-2">{closeError}</p>
          )}

          <label htmlFor="close-confirm" className={cockpitLabelClass}>
            Tapez <span className="font-bold text-cockpit-on-surface">{vendor.name}</span> pour confirmer
          </label>
          <input
            id="close-confirm"
            type="text"
            value={closeConfirmText}
            onChange={(e) => setCloseConfirmText(e.target.value)}
            className={`${cockpitInputClass} mb-4 max-w-sm`}
            autoComplete="off"
          />

          <button
            type="button"
            onClick={handleCloseAccount}
            disabled={closing || closeConfirmText.trim() !== vendor.name}
            className="bg-cockpit-error hover:opacity-90 transition-opacity text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {closing ? 'Fermeture...' : 'Fermer ma boutique définitivement'}
          </button>
        </div>
      )}
    </div>
  );
};

export default VendeurParametresPage;
