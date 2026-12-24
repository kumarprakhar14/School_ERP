import api from './api';

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

/**
 * Push Notification Utilities
 * 
 * Standalone functions for managing browser push subscriptions.
 * Used by the usePushNotification hook and PushNotification component.
 * 
 * Subscription is only triggered by explicit user action ("Enable Notifications"),
 * NOT automatically on login. Subscriptions are unregistered on logout.
 */

/**
 * Convert a URL-safe base64 string to a Uint8Array (for applicationServerKey).
 */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Check if the browser supports push notifications.
 */
export function isPushSupported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/**
 * Get the current notification permission state.
 * @returns {'default' | 'granted' | 'denied'}
 */
export function getPermissionState() {
  if (!('Notification' in window)) return 'denied';
  return Notification.permission;
}

/**
 * Check if the authenticated user already has an active push subscription
 * bound to this browser endpoint.
 * @returns {Promise<boolean>}
 */
export async function checkExistingSubscription() {
  if (!isPushSupported()) return false;

  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) return false;

    const subscription = await registration.pushManager.getSubscription();
    if (!subscription?.endpoint) return false;

    const res = await api.post('/push/status', { endpoint: subscription.endpoint });
    return Boolean(res.data?.subscribed);
  } catch {
    return false;
  }
}

/**
 * Subscribe the user to push notifications.
 * 1. Registers the service worker
 * 2. Requests notification permission (browser native prompt)
 * 3. Subscribes to the browser push service
 * 4. Sends the subscription to the backend via authenticated API
 * 
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function subscribeToPush() {
  if (!isPushSupported()) {
    return { success: false, message: 'Push notifications are not supported in this browser.' };
  }

  if (!VAPID_PUBLIC_KEY) {
    return { success: false, message: 'Push notifications are not configured on this client.' };
  }

  try {
    // 1. Register Service Worker and await active registration
    await navigator.serviceWorker.register('/serviceWorker.js', { scope: '/' });
    const registration = await navigator.serviceWorker.ready;

    // 2. Request Permission
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, message: 'Notification permission was denied.' };
    }

    // 3. Check if already subscribed
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      // 4. Subscribe to Browser Push Service
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }

    // 5. Send Subscription to Backend.
    // On a shared browser where a prior user left a stale subscription bound to
    // their account, rotate the browser subscription once instead of failing 403.
    try {
      await api.post('/push/subscribe', subscription.toJSON());
    } catch (postError) {
      if (postError?.response?.status !== 403) {
        throw postError;
      }
      await subscription.unsubscribe();
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
      await api.post('/push/subscribe', subscription.toJSON());
    }

    return { success: true };
  } catch (error) {
    console.error('[Push] Subscription failed:', error);
    return { success: false, message: 'Failed to enable notifications. Please try again.' };
  }
}

/**
 * Unsubscribe the user from push notifications.
 * Removes the subscription from both the browser and the backend.
 * 
 * @returns {Promise<{success: boolean, message?: string}>}
 */
export async function unsubscribeFromPush(authTokenOverride = null) {
  try {
    if (!('serviceWorker' in navigator)) {
      return { success: true };
    }
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) {
      return { success: true };
    }

    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      return { success: true };
    }

    // Notify backend first while auth token is still valid, then unsubscribe locally.
    // Skip token refresh when using an explicit logout token override so a slow
    // logout request cannot race with a subsequent login in the same tab.
    const requestConfig = authTokenOverride
      ? {
          headers: { Authorization: `Bearer ${authTokenOverride}` },
          _skipAuthRefresh: true,
        }
      : undefined;
    try {
      await api.post('/push/unsubscribe', { endpoint: subscription.endpoint }, requestConfig);
    } finally {
      await subscription.unsubscribe();
    }

    return { success: true };
  } catch (error) {
    console.error('[Push] Unsubscribe failed:', error);
    return { success: false, message: 'Failed to disable notifications.' };
  }
}
