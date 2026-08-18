'use client';

import { Eye, EyeOff } from 'lucide-react';
import { inputClass, labelClass } from '@/src/lib/formStyles';

interface AccountFormFieldsProps {
  firstName: string;
  setFirstName: (v: string) => void;
  lastName: string;
  setLastName: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  showPassword: boolean;
  setShowPassword: (v: boolean) => void;
}

const AccountFormFields = ({
  firstName, setFirstName,
  lastName, setLastName,
  phone, setPhone,
  password, setPassword,
  showPassword, setShowPassword,
}: AccountFormFieldsProps) => {
  return (
    <>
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
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-body"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </>
  );
};

export default AccountFormFields;
