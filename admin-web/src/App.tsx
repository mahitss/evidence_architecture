import { useState, type ReactElement } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { AuthProvider, type AdminSession } from './lib/auth';
import { createAdminQueryClient } from './lib/queries';
import { AuthGuard } from './components/AuthGuard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ui';
import { AdminLayout } from './layouts/AdminLayout';
import { Login } from './routes/Login';
import { Dashboard } from './routes/Dashboard';
import { CaseList } from './routes/CaseList';
import { CaseCreate } from './routes/CaseCreate';
import { CaseEdit } from './routes/CaseEdit';
import { CorrectionsList } from './routes/CorrectionsList';

export function AdminRoutes(): ReactElement {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <AuthGuard>
            <AdminLayout />
          </AuthGuard>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/cases" element={<CaseList />} />
        <Route path="/cases/new" element={<CaseCreate />} />
        <Route path="/cases/:id/edit" element={<CaseEdit />} />
        <Route path="/corrections" element={<CorrectionsList />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export interface AppProps {
  queryClient?: QueryClient;
  initialSession?: AdminSession | null;
}

export function App({ queryClient: injectedClient, initialSession }: AppProps = {}): ReactElement {
  const [defaultClient] = useState(() => createAdminQueryClient());
  const client = injectedClient ?? defaultClient;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={client}>
        <AuthProvider initialSession={initialSession}>
          <ToastProvider>
            <BrowserRouter>
              <AdminRoutes />
            </BrowserRouter>
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
