import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

/**
 * Dismissible notice banner thanking users and reminding them to report bugs
 * during active development. Preserved here for reuse on dashboards or pages
 * after being removed from the login screen.
 */
export default function BetaNoticeBanner({ className = '', onDismiss }) {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const handleDismiss = () => {
    setVisible(false);
    onDismiss?.();
  };

  return (
    <div
      className={`bg-blue-50/80 border border-blue-200 rounded-2xl p-4 flex items-start text-blue-800 animate-in fade-in slide-in-from-top-4 duration-500 shadow-sm backdrop-blur-sm relative ${className}`}
    >
      <AlertCircle className="w-5 h-5 mr-3 flex-shrink-0 mt-0.5 text-blue-600" />
      <div className="text-sm leading-relaxed pr-6">
        <span className="font-semibold block mb-1">Thank You for using SchoolChakra!</span>
        This application is currently in active development. If you encounter any bugs or issues, we highly encourage you to report them using the &quot;Report an Issue&quot; button in your dashboard navigation tab after logging in.
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss notice"
        className="absolute top-4 right-4 text-blue-400 hover:text-blue-600 transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
