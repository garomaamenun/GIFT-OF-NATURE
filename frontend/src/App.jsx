import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { subscribeContentUpdates } from './utils/sync';
import { ToastProvider } from './components/common/UI';

const PublicApp = lazy(() => import('./apps/PublicApp'));
const AdminApp = lazy(() => import('./apps/AdminApp'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      refetchOnMount: true,
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
    },
  },
});

function AppLoadingFallback() {
  const isAdmin =
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/admin');

  return (
    <div
      className={`min-h-screen flex items-center justify-center ${
        isAdmin ? 'bg-zinc-950 text-zinc-300' : 'bg-slate-50 text-slate-600'
      }`}
    >
      <div className="flex flex-col items-center gap-3">
        <div
          className={`w-7 h-7 rounded-full border-2 border-t-transparent animate-spin ${
            isAdmin ? 'border-indigo-500' : 'border-teal-600'
          }`}
        />
        <p className="text-xs font-medium tracking-wide">
          {isAdmin ? 'Loading Admin Console...' : 'Loading...'}
        </p>
      </div>
    </div>
  );
}

export function App() {
  useEffect(() => subscribeContentUpdates(queryClient), []);

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <Suspense fallback={<AppLoadingFallback />}>
            <Routes>
              {/* Isolated Administrator Console */}
              <Route path="/admin/*" element={<AdminApp />} />

              {/* Isolated Public Website for Visitors & Learners */}
              <Route path="/*" element={<PublicApp />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
