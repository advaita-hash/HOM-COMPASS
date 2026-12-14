import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { probeStorage, requestPersistentStorage } from './lib/safeStorage';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Surface blocked storage immediately, and ask the browser not to evict data.
if (probeStorage()) void requestPersistentStorage();

// After a deploy, a tab opened earlier asks for screens whose files are gone:
// reload once to get the new ones (at most every 10 s, so a real outage can't loop).
window.addEventListener('vite:preloadError', (event) => {
  if (!navigator.onLine) return; // offline, a reload would show the browser's offline page: leave it to the error screen
  try {
    const last = Number(sessionStorage.getItem('hom-compass.reloaded-at') ?? 0);
    if (Date.now() - last < 10_000) return;
    sessionStorage.setItem('hom-compass.reloaded-at', String(Date.now()));
  } catch {
    return; // storage blocked: no loop guard, so leave it to the error screen
  }
  event.preventDefault();
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* Last resort: anything the per-screen boundaries in App miss. */}
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        {/* v6 behaviour: inputs bound to the URL (Textbooks search) need synchronous updates */}
        <BrowserRouter useTransitions={false}>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
