import { useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function FallbackDashboard({ onRetry }) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="min-h-panel flex items-center justify-center">
      <div className="bg-surface rounded-2xl border border-hairline p-8 md:p-10 max-w-md w-full text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-200">
          <AlertCircle className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h2 className="font-heading text-xl font-bold text-ink">Failed to load your dashboard</h2>
          <p className="text-sm text-ink-muted leading-relaxed">
            We couldn't fetch the data needed to display your dashboard. This is usually a temporary issue — please try again.
          </p>
        </div>

        {onRetry && (
          <button
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer border-0 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Retrying...' : 'Retry'}
          </button>
        )}
      </div>
    </div>
  );
}

