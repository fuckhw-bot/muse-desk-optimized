import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

// Tell the index.html boot watchdog the renderer mounted (createRoot
// replaces the boot shell inside #root), so it never shows the
// startup-failure fallback over a healthy UI.
(window as any).__aiproMounted = true;
