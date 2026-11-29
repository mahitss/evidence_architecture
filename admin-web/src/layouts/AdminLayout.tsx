import { useState, type FormEvent, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, loginAdmin } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Callout, Dialog, Input } from '../components/ui';

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function buildBreadcrumbs(pathname: string): Array<{ label: string; to?: string }> {
  if (pathname === '/' || pathname === '/dashboard') {
    return [{ label: 'Dashboard' }];
  }
  if (pathname === '/cases') {
    return [{ label: 'Dashboard', to: '/' }, { label: 'Cases' }];
  }
  if (pathname === '/cases/new') {
    return [
      { label: 'Dashboard', to: '/' },
      { label: 'Cases', to: '/cases' },
      { label: 'New Case' },
    ];
  }
  if (/^\/cases\/[^/]+\/edit$/.test(pathname)) {
    return [
      { label: 'Dashboard', to: '/' },
      { label: 'Cases', to: '/cases' },
      { label: 'Edit Case' },
    ];
  }
  if (pathname === '/corrections') {
    return [{ label: 'Dashboard', to: '/' }, { label: 'Corrections' }];
  }
  return [{ label: 'Dashboard', to: '/' }];
}

export function AdminLayout(): ReactElement {
  const { session, isExpiringSoon, secondsRemaining, setSession, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [refreshModalOpen, setRefreshModalOpen] = useState(false);
  const [refreshPassword, setRefreshPassword] = useState('');
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [refreshPending, setRefreshPending] = useState(false);

  const breadcrumbs = buildBreadcrumbs(location.pathname);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleExplicitRefresh = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!session) return;
    setRefreshError(null);
    setRefreshPending(true);
    try {
      const res = await loginAdmin({
        email: session.email,
        password: refreshPassword,
      });
      setSession({
        token: res.token,
        email: session.email,
        expiresAt: res.expires_at,
      });
      setRefreshPassword('');
      setRefreshModalOpen(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setRefreshError('invalid credentials');
      } else if (err instanceof Error) {
        setRefreshError(err.message);
      } else {
        setRefreshError('Could not refresh session.');
      }
    } finally {
      setRefreshPending(false);
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-accent-soft text-accent'
        : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
    }`;

  return (
    <div className="min-h-screen bg-bg-page text-text-primary">
      <a
        href="#admin-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen">
        {/* Left Sidebar */}
        <aside
          aria-label="Admin navigation"
          className="flex w-60 shrink-0 flex-col border-r border-border bg-bg-surface"
        >
          <div className="border-b border-border px-5 py-4">
            <Link to="/" className="block">
              <span className="block font-serif text-lg font-bold tracking-tight text-text-primary">
                Case Files Admin
              </span>
              <span className="mt-0.5 block font-mono text-[11px] uppercase tracking-wider text-text-muted">
                Editorial Console
              </span>
            </Link>
          </div>

          <nav className="flex-1 space-y-1 p-3" aria-label="Primary">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                navLinkClass({ isActive: isActive || location.pathname === '/dashboard' })
              }
            >
              Dashboard
            </NavLink>
            <NavLink to="/cases" className={navLinkClass}>
              Cases
            </NavLink>
            <NavLink to="/corrections" className={navLinkClass}>
              Corrections
            </NavLink>
            <div className="pt-3">
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="flex w-full cursor-not-allowed items-center justify-between rounded-md px-3 py-2 text-left text-sm font-medium text-text-muted opacity-60"
              >
                <span>Settings</span>
                <span className="font-mono text-[10px] uppercase">MVP Off</span>
              </button>
            </div>
          </nav>

          <div className="border-t border-border-subtle px-4 py-3 text-xs text-text-muted">
            <p className="font-medium text-text-secondary">Legal Gate Active</p>
            <p className="mt-0.5">
              All publishes require APPROVED counsel review and Q5 verification.
            </p>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-bg-surface px-6">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb.label} className="flex items-center gap-2">
                  {idx > 0 ? (
                    <span aria-hidden="true" className="text-text-muted">
                      /
                    </span>
                  ) : null}
                  {crumb.to ? (
                    <Link
                      to={crumb.to}
                      className="text-text-secondary hover:text-text-primary hover:underline"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-text-primary">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>

            <div className="flex items-center gap-3">
              {session ? (
                <span className="font-mono text-xs text-text-secondary">{session.email}</span>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={handleLogout}>
                Log out
              </Button>
            </div>
          </header>

          {isExpiringSoon && secondsRemaining !== null ? (
            <div className="border-b border-warning-border bg-warning-bg px-6 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-warning-text">
                <p role="status">
                  Your admin session expires in{' '}
                  <strong className="font-mono">{formatCountdown(secondsRemaining)}</strong>. Save
                  in-progress work or refresh your session explicitly.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setRefreshModalOpen(true)}
                >
                  Refresh session
                </Button>
              </div>
            </div>
          ) : null}

          <main id="admin-main-content" className="flex-1 px-6 py-6">
            <div className="mx-auto max-w-6xl">
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <Dialog
        open={refreshModalOpen}
        onClose={() => {
          setRefreshModalOpen(false);
          setRefreshPassword('');
          setRefreshError(null);
        }}
        title="Refresh Admin Session"
        description="Re-enter your password to issue a fresh admin token. Sessions never refresh silently."
        maxWidth="sm"
      >
        <form onSubmit={handleExplicitRefresh} className="space-y-4">
          <Input
            label="Admin Email"
            value={session?.email ?? ''}
            disabled
            readOnly
          />
          <Input
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            value={refreshPassword}
            onChange={(e) => setRefreshPassword(e.target.value)}
          />
          {refreshError ? (
            <Callout variant="danger" title="Refresh failed" headingLevel={3}>
              {refreshError}
            </Callout>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRefreshModalOpen(false)}
              disabled={refreshPending}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={refreshPending}>
              Confirm &amp; Refresh
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
