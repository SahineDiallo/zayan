'use client';

import { useState } from 'react';
import { apiClient } from '@/src/lib/apiClient';
import { extractErrorMessage } from '@/src/lib/errors';
import { useSession } from '@/src/hooks/useSession';

export function useAccountRegistration(onSuccess: () => void) {
  const { refresh } = useSession();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiClient.post('/accounts/register/', {
        first_name: firstName,
        last_name: lastName,
        phone,
        password,
      });
      await refresh();
      onSuccess();
    } catch (err) {
      setError(extractErrorMessage(err, "Une erreur est survenue lors de l'inscription."));
    } finally {
      setLoading(false);
    }
  };

  return {
    firstName, setFirstName,
    lastName, setLastName,
    phone, setPhone,
    password, setPassword,
    error, loading, submit,
  };
}
