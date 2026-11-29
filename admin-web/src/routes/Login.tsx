import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ApiError, AuthError, RateLimitError, loginAdmin } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Button, Callout, Card, Input } from '../components/ui';

interface LocationState {
  from?: string;
}

export function Login(): ReactElement {
  const { isAuthenticated, setSession, sessionExpiredNotice, clearExpiredNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = (location.state as LocationState | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isInsecureHttp =
    typeof window !== 'undefined' && window.location.protocol !== 'https:';

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTarget]);

  useEffect(() => {
    if (rateLimitSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRateLimitSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitSeconds]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (rateLimitSeconds > 0 || isSubmitting) return;

    setErrorMessage(null);
    clearExpiredNotice();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Email and password are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginAdmin({
        email: trimmedEmail,
        password,
      });
      setSession({
        token: response.token,
        email: trimmedEmail.toLowerCase(),
        expiresAt: response.expires_at,
      });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      if (err instanceof RateLimitError) {
        setRateLimitSeconds(err.retryAfterSeconds);
        setErrorMessage(`Too many login attempts. Try again in ${err.retryAfterSeconds} seconds.`);
      } else if (err instanceof AuthError || (err instanceof ApiError && err.status === 401)) {
        // Generic message — never leak whether the email exists.
        setErrorMessage('invalid credentials');
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to sign in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-bg-page px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-text-muted">
            Internal Editorial Console
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-bold text-text-primary">
            Case Files Admin
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Sign in with your administrator credentials to author and review dossiers.
          </p>
        </div>

        {isInsecureHttp ? (
          <Callout variant="warning" title="Non-HTTPS connection" headingLevel={2}>
            This is a development environment — do not enter real credentials.
          </Callout>
        ) : null}

        {sessionExpiredNotice ? (
          <Callout variant="info" title="Session ended" headingLevel={2}>
            {sessionExpiredNotice}
          </Callout>
        ) : null}

        <Card padding="lg">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Email"
              type="email"
              required
              autoComplete="username"
              placeholder="admin@casefiles.local"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-text"
              >
                {rateLimitSeconds > 0
                  ? `Too many login attempts. Retry available in ${rateLimitSeconds}s.`
                  : errorMessage}
              </div>
            ) : null}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={isSubmitting}
              disabled={rateLimitSeconds > 0}
            >
              {rateLimitSeconds > 0 ? `Locked (${rateLimitSeconds}s)` : 'Sign in'}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
