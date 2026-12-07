import { apiClient } from './apiClient';

// Abonnement push de cet appareil (navigateur), s'il existe.
async function deviceSubscription(): Promise<PushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
}

/**
 * Appareil partagé : l'abonnement suit le compte qui ouvre l'espace, sans quoi
 * les notifications d'une boutique arriveraient chez l'ancien utilisateur.
 */
export async function syncPushDevice(): Promise<boolean> {
  try {
    const subscription = await deviceSubscription();
    if (!subscription) return false;
    await apiClient.post('/vendors/push/subscriptions/', subscription.toJSON());
    return true;
  } catch {
    return false;
  }
}

/** À la déconnexion : l'appareil ne reçoit plus rien de ce compte. */
export async function forgetPushDevice(): Promise<void> {
  try {
    const subscription = await deviceSubscription();
    if (!subscription) return;
    try {
      await apiClient.post('/vendors/push/subscriptions/delete/', { endpoint: subscription.endpoint });
    } finally {
      // Même si le serveur n'a pas répondu : l'adresse désabonnée lui répondra « disparue » (410).
      await subscription.unsubscribe().catch(() => false);
    }
  } catch {
    // Déconnexion quand même.
  }
}
