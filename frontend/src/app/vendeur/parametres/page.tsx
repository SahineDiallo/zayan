'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Trash2 } from 'lucide-react';
import { useVendor } from '@/src/hooks/useVendor';
import { useVendorStaff } from '@/src/hooks/useVendorStaff';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { inputClass, labelClass } from '@/src/lib/formStyles';
import Select from '@/src/components/ui/select';
import { DAKAR_QUARTIERS } from '@/src/data/dakarQuartiers';
import VendorTeamManager from '@/src/components/vendeur/VendorTeamManager';

const VendeurParametresPage = () => {
  const { vendor, refresh } = useVendor();
  const { staff, refresh: refreshStaff } = useVendorStaff();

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

  const [zoneName, setZoneName] = useState('');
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
    setAddingZone(true);
    try {
      await apiClient.post('/vendors/delivery-zones/', {
        vendor: vendor.id,
        zone_name: zoneName,
        fee: zoneFee,
      });
      setZoneName('');
      setZoneFee('');
      await refresh();
    } catch (err) {
      setZoneError(extractErrorMessage(err, "Une erreur est survenue lors de l'ajout de la zone."));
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
    <div className="space-y-8">
      <div>
        <h2 className="text-lg font-bold text-foreground mb-4">Logo et bannière</h2>
        <div className="flex flex-col sm:flex-row gap-6">
          <div>
            <p className="text-sm font-medium text-foreground mb-2">Logo</p>
            <div className="relative w-24 h-24 rounded-full overflow-hidden bg-[#f8f8f8] border border-[#e0e0e0] mb-2">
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
              className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
            >
              {uploadingLogo ? 'Envoi...' : 'Changer le logo'}
            </button>
          </div>

          <div className="flex-1">
            <p className="text-sm font-medium text-foreground mb-2">Bannière</p>
            <div className="relative w-full h-24 rounded-[5px] overflow-hidden bg-[#f8f8f8] border border-[#e0e0e0] mb-2">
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
              className="text-xs font-semibold text-primary hover:underline disabled:opacity-60"
            >
              {uploadingBanner ? 'Envoi...' : 'Changer la bannière'}
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="border border-[#e0e0e0] rounded-[5px] p-5">
        <h2 className="text-lg font-bold text-foreground mb-4">Informations de la boutique</h2>

        {error && (
          <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">{error}</p>
        )}
        {saved && (
          <p className="mb-4 text-sm text-[#27ae60] bg-[#27ae60]/10 border border-[#27ae60]/30 rounded-[3px] px-3 py-2">
            Modifications enregistrées.
          </p>
        )}

        <label htmlFor="settings-name" className={labelClass}>Nom de la boutique</label>
        <input id="settings-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} mb-4`} />

        <label htmlFor="settings-description" className={labelClass}>Description</label>
        <textarea id="settings-description" required value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={`${inputClass} h-auto py-2 mb-4 resize-none`} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label htmlFor="settings-phone" className={labelClass}>Téléphone</label>
            <input id="settings-phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="settings-email" className={labelClass}>E-mail <span className="text-body font-normal">(optionnel)</span></label>
            <input id="settings-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label htmlFor="settings-wave" className={labelClass}>Numéro Wave</label>
            <input id="settings-wave" type="tel" required value={waveNumber} onChange={(e) => setWaveNumber(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="settings-whatsapp" className={labelClass}>Numéro WhatsApp</label>
            <input id="settings-whatsapp" type="tel" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} className={inputClass} />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground mb-5">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="w-4 h-4" />
          Boutique active (visible par les acheteurs si approuvée)
        </label>

        <button
          type="submit"
          disabled={saving}
          className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
        >
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
      </form>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5">
        <h2 className="text-lg font-bold text-foreground mb-1">Zones de livraison</h2>
        <p className="text-sm text-body mb-4">Définissez vos frais de livraison par zone. Sans zone spécifique, le tarif par défaut s&apos;applique.</p>

        {zoneError && (
          <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">{zoneError}</p>
        )}

        {vendor.delivery_zones.length > 0 && (
          <ul className="mb-4 divide-y divide-[#eee]">
            {vendor.delivery_zones.map((zone) => (
              <li key={zone.id} className="flex items-center justify-between py-2.5">
                <span className="text-sm text-foreground">{zone.zone_name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-body">{Number(zone.fee).toLocaleString('fr-FR')} FCFA</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteZone(zone.id)}
                    aria-label={`Supprimer la zone ${zone.zone_name}`}
                    className="text-body hover:text-discount transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleAddZone} className="flex flex-col sm:flex-row gap-3">
          <Select
            required
            value={zoneName}
            onChange={(e) => setZoneName(e.target.value)}
            wrapperClassName="sm:flex-1"
          >
            <option value="">Sélectionner un quartier...</option>
            {DAKAR_QUARTIERS.filter((q) => !vendor.delivery_zones.some((z) => z.zone_name === q)).map((q) => (
              <option key={q} value={q}>{q}</option>
            ))}
          </Select>
          <input
            type="number"
            required
            min="0"
            step="1"
            placeholder="Frais (FCFA)"
            value={zoneFee}
            onChange={(e) => setZoneFee(e.target.value)}
            className={`${inputClass} sm:w-40`}
          />
          <button
            type="submit"
            disabled={addingZone}
            className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-5 py-2.5 rounded-[5px] disabled:opacity-60 whitespace-nowrap"
          >
            {addingZone ? 'Ajout...' : 'Ajouter'}
          </button>
        </form>
      </div>

      <div className="border border-[#e0e0e0] rounded-[5px] p-5">
        <h2 className="text-lg font-bold text-foreground mb-1">Équipe</h2>
        <p className="text-sm text-body mb-4">
          Ajoutez des personnes pour gérer votre boutique avec vous — jusqu&apos;à 3 membres au total.
        </p>
        <VendorTeamManager vendorId={vendor.id} staff={staff} onChange={refreshStaff} />
      </div>

      <form onSubmit={handleChangePassword} className="border border-[#e0e0e0] rounded-[5px] p-5">
        <h2 className="text-lg font-bold text-foreground mb-4">Sécurité</h2>

        {passwordError && (
          <p className="mb-4 text-sm text-discount bg-discount/10 border border-discount/30 rounded-[3px] px-3 py-2">{passwordError}</p>
        )}
        {passwordSaved && (
          <p className="mb-4 text-sm text-[#27ae60] bg-[#27ae60]/10 border border-[#27ae60]/30 rounded-[3px] px-3 py-2">
            Mot de passe modifié.
          </p>
        )}

        <label htmlFor="current-password" className={labelClass}>Mot de passe actuel</label>
        <input
          id="current-password"
          type="password"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={`${inputClass} mb-4`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
          <div>
            <label htmlFor="new-password" className={labelClass}>Nouveau mot de passe</label>
            <input
              id="new-password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className={labelClass}>Confirmer le mot de passe</label>
            <input
              id="confirm-password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={changingPassword}
          className="bg-primary hover:bg-primary-dark transition-colors text-white text-sm font-semibold px-7 py-2.5 rounded-[5px] disabled:opacity-60"
        >
          {changingPassword ? 'Enregistrement...' : 'Modifier le mot de passe'}
        </button>
      </form>
    </div>
  );
};

export default VendeurParametresPage;
