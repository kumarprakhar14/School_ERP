import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-campus-paper flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
            <AlertTriangle className="w-8 h-8" />
          </div>
        </div>

        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-muted mb-2">
          404 — Route Unavailable
        </p>
        <h1 className="font-heading text-3xl font-bold text-ink tracking-tight sm:text-4xl">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm sm:text-base text-ink-muted leading-relaxed">
          We couldn't find the page you're looking for. It might have been moved or doesn't exist.
        </p>

        <div className="mt-8 flex justify-center">
          <Link
            to="/"
            className="inline-flex items-center justify-center py-2.5 px-5 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
