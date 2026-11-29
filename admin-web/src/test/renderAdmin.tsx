import type { ReactElement } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, type AdminSession } from '../lib/auth';
import { ToastProvider } from '../components/ui';
import { AdminRoutes } from '../App';

export function makeValidSession(expiresInSeconds = 3600): AdminSession {
  return {
    token: 'jwt-test-token-valid',
    email: 'admin@casefiles.local',
    expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString(),
  };
}

export interface RenderAdminOptions {
  initialEntries?: string[];
  session?: AdminSession | null;
}

export function renderAdmin({
  initialEntries = ['/'],
  session = makeValidSession(),
}: RenderAdminOptions = {}): RenderResult {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });

  const ui: ReactElement = (
    <QueryClientProvider client={queryClient}>
      <AuthProvider initialSession={session}>
        <ToastProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AdminRoutes />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );

  return render(ui);
}
