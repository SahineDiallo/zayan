'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Trash2 } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { cockpitInputClass, cockpitLabelClass } from '@/src/components/cockpit/Input';
import { DAKAR_QUARTIERS } from '@/src/data/dakarQuartiers';
import NoSectionAccess from '@/src/components/vendeur/NoSectionAccess';
import QuartierMultiSelect from '@/src/components/vendeur/QuartierMultiSelect';

const VendeurParametresPage = () => {
  const { vendor, refresh } = useVendor();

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
      setZoneError('Sélectionnez au moins un quartier.');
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

        <button
          type="submit"
          disabled={saving}
          className="bg-cockpit-primary-container hover:bg-cockpit-primary transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-xl disabled:opacity-60"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
      </form>

      <div className="border border-cockpit-outline-variant/40 rounded-xl p-5">
        <h2 className="font-cockpit-display text-lg font-bold text-cockpit-on-surface mb-1">Zones de livraison</h2>
        <p className="text-sm text-cockpit-on-surface-variant mb-4">Définissez vos frais de livraison par zone. Sans zone spécifique, le tarif par défaut s&apos;applique.</p>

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
              options={DAKAR_QUARTIERS.filter((q) => !vendor.delivery_zones.some((z) => z.zone_name === q))}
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
        <input
          id="current-password"
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={`${cockpitInputClass} mb-4`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <div>
            <label htmlFor="new-password" className={cockpitLabelClass}>Nouveau mot de passe</label>
            <input
              id="new-password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={cockpitInputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className={cockpitLabelClass}>Confirmer le mot de passe</label>
            <input
              id="confirm-password"
              type="password"
              required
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
    </div>
  );
};

export default VendeurParametresPage;
