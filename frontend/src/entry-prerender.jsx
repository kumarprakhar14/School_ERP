import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { AppRoutes, ClientOnlyToaster } from './App';
import UserGuide from './pages/UserGuide';

export function render(url) {
  return renderToString(
    <StrictMode>
      <ErrorBoundary>
        <ClientOnlyToaster />
        <StaticRouter location={url}>
          <AppRoutes UserGuideComponent={UserGuide} />
        </StaticRouter>
      </ErrorBoundary>
    </StrictMode>
  );
}
