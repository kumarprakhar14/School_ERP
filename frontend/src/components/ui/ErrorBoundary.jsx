import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError() {
    // Update state so the next render will show the fallback UI.
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    // You can also log the error to an error reporting service like Sentry
    console.error("ErrorBoundary caught an error", error, errorInfo);
    this.setState({ error, errorInfo });
  }

  handleReset = () => {
    // When testing or in some cases, the user might want to try again
    this.setState({ hasError: false, error: null, errorInfo: null });
    // It's often safer to just reload the window if it's a global crash
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-empty flex items-center justify-center p-6 bg-canvas rounded-2xl border border-red-200">
          <div className="max-w-md w-full bg-surface p-8 rounded-2xl border border-hairline text-center">
            <div className="w-14 h-14 bg-red-50 text-red-600 border border-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h2 className="font-heading text-xl font-bold text-ink mb-2">Something went wrong</h2>
            <p className="text-ink-muted text-sm mb-6 leading-relaxed">
              An unexpected error occurred while rendering this view. Please reload the page or report this issue if it persists.
            </p>
            
            {import.meta.env.DEV && this.state.error && (
              <div className="text-left bg-surface-subtle p-4 rounded-xl border border-hairline overflow-auto mb-6 max-h-48">
                <p className="text-xs font-mono text-red-600 font-bold mb-2">{this.state.error.toString()}</p>
                <p className="text-xs font-mono text-ink-muted whitespace-pre-wrap">{this.state.errorInfo?.componentStack}</p>
              </div>
            )}

            <button
              onClick={this.handleReset}
              className="inline-flex items-center px-4 py-2 bg-ink hover:bg-ink-secondary text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children; 
  }
}

export default ErrorBoundary;
