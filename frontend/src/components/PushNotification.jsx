import { useState } from 'react';
import { Bell, BellOff, X } from 'lucide-react';
import { toast } from 'sonner';
import usePushNotification from '../hooks/usePushNotification';

function computeShouldShow({ isSupported, isSubscribed, permission, dismissed }) {
  if (!isSupported || isSubscribed || dismissed) return false;
  if (permission === 'denied') return true;
  if (permission !== 'default' && permission !== 'granted') return false;

  const dismissStateStr = localStorage.getItem('notificationBannerDismissState');
  if (!dismissStateStr) return true;

  try {
    const dismissState = JSON.parse(dismissStateStr);
    const { count, lastDismissedAt } = dismissState;
    const daysSinceDismiss = (Date.now() - lastDismissedAt) / (1000 * 60 * 60 * 24);
    if (count === 1 && daysSinceDismiss >= 7) return true;
    if (count === 2 && daysSinceDismiss >= 30) return true;
    return false;
  } catch {
    localStorage.removeItem('notificationBannerDismissState');
    return true;
  }
}

/**
 * Push Notification Permission UI
 * 
 * Full-width, dismissible banner rendered at the top of the dashboard.
 * Matches existing SchoolChakra design system.
 */
export default function PushNotification() {
  const { isSupported, isSubscribed, permission, isLoading, subscribe } = usePushNotification();
  const [dismissed, setDismissed] = useState(false);
  const shouldShow = computeShouldShow({ isSupported, isSubscribed, permission, dismissed });

  if (!shouldShow) return null;

  const handleDismiss = () => {
    setDismissed(true);
    
    if (permission === 'default') {
      const dismissStateStr = localStorage.getItem('notificationBannerDismissState');
      let count = 1;
      if (dismissStateStr) {
        try {
          const dismissState = JSON.parse(dismissStateStr);
          count = dismissState.count + 1;
        } catch {
          count = 1;
        }
      }
      localStorage.setItem('notificationBannerDismissState', JSON.stringify({
        count,
        lastDismissedAt: Date.now()
      }));
    }
  };

  const handleEnable = async () => {
    const result = await subscribe();
    if (result.success) {
      toast.success('Notifications enabled successfully!');
      setDismissed(true);
    } else {
      toast.error(result.message || 'Failed to enable notifications.');
    }
  };

  // State 3: Denied
  if (permission === 'denied') {
    return (
      <div className="w-full bg-red-50 border border-red-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2.5 text-red-900 flex-1">
          <BellOff className="w-4 h-4 shrink-0 text-red-600" />
          <p className="font-medium">
            <span className="font-semibold mr-1">Notifications are blocked in your browser.</span>
            <span className="text-red-800/85">Enable notifications from your browser settings to receive school updates.</span>
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
          <button
            onClick={() => window.open('https://support.google.com/chrome/answer/3220216', '_blank')}
            className="text-xs font-semibold text-red-700 hover:text-red-900 transition-colors bg-surface px-3 py-1.5 rounded-lg border border-red-200 hover:bg-red-100/60 cursor-pointer"
          >
            How to Enable
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="text-red-500 hover:text-red-800 transition-colors p-1 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // State 1: Default (Opt-In Banner)
  return (
    <div className="w-full bg-surface border border-hairline rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm">
      <div className="flex items-center gap-2.5 text-ink flex-1">
        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
          <Bell className="w-4 h-4" />
        </div>
        <p className="leading-snug">
          <span className="font-semibold mr-1.5">Browser Notifications</span>
          <span className="text-ink-muted">Get notices, assignments, attendance updates and fee reminders instantly.</span>
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
        <button
          onClick={handleEnable}
          disabled={isLoading}
          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors text-xs disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
        >
          {isLoading ? 'Enabling...' : 'Enable Notifications'}
        </button>
        <button
          onClick={handleDismiss}
          className="text-ink-subtle hover:text-ink-secondary transition-colors p-1"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
