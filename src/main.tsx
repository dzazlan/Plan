import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import ErrorBoundary, { clearReloadFlag, reloadForUpdate } from './ui/ErrorBoundary';
import './index.css';

// A lazily loaded chunk from an older deploy is gone: reload once to get the new version.
window.addEventListener('vite:preloadError', (e) => {
  if (reloadForUpdate()) e.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary full label="app">
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// Started fine: allow a future update reload.
setTimeout(clearReloadFlag, 10000);
