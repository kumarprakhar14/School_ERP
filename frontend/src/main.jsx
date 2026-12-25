import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

async function bootstrap() {
  const rootElement = document.getElementById('root');
  const isPrerendered = rootElement?.dataset?.prerendered === 'true';
  const pathname = window.location.pathname;

  const hasStoredToken = (() => {
    try {
      return Boolean(window.localStorage.getItem('token'));
    } catch {
      return false;
    }
  })();

  let preloadedUserGuide;
  if (pathname === '/user-guide' || pathname.startsWith('/user-guide/')) {
    const mod = await import('./pages/UserGuide.jsx');
    preloadedUserGuide = mod.default;
  }

  const appTree = (
    <StrictMode>
      <App preloadedUserGuide={preloadedUserGuide} />
    </StrictMode>
  );

  if (isPrerendered && rootElement.hasChildNodes() && !hasStoredToken) {
    hydrateRoot(rootElement, appTree);
  } else {
    createRoot(rootElement).render(appTree);
  }
}

bootstrap();
