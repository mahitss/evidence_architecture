import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

const SESSION_STORAGE_KEY = 'casefiles_admin_session_v1';
export const EXPIRY_WARNING_THRESHOLD_SECONDS = 300; // 5 minutes

export interface AdminSession {
  token: string;
  email: string;
  expiresAt: string;
}

interface AuthContextValue {
  session: AdminSession | null;
  isAuthenticated: boolean;
  secondsRemaining: number | null;
  isExpiringSoon: boolean;
  sessionExpiredNotice: string | null;
  setSession: (next: AdminSession) => void;
  logout: (notice?: string) => void;
  clearExpiredNotice: () => void;
}

// Module-level bridge so api.ts reads the current in-memory token cleanly
// without ever touching localStorage.
let memoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string | null {
  return memoryToken;
}

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized(): void {
  memoryToken = null;
  clearStoredSession();
  if (unauthorizedHandler) {
    unauthorizedHandler();
  }
}

export function parseSessionExpiryMs(expiresAt: string): number | null {
  const ms = Date.parse(expiresAt);
  return Number.isFinite(ms) ? ms : null;
}

export function isSessionExpired(session: AdminSession | null, nowMs = Date.now()): boolean {
  if (!session) return true;
  const expMs = parseSessionExpiryMs(session.expiresAt);
  if (expMs === null) return true;
  return expMs <= nowMs;
}

export function loadStoredSession(): AdminSession | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as Partial<AdminSession>;
    if (
      typeof candidate.token !== 'string' ||
      candidate.token.length === 0 ||
      typeof candidate.email !== 'string' ||
      candidate.email.length === 0 ||
      typeof candidate.expiresAt !== 'string' ||
      candidate.expiresAt.length === 0
    ) {
      return null;
    }
    const valid: AdminSession = {
      token: candidate.token,
      email: candidate.email,
      expiresAt: candidate.expiresAt,
    };
    if (isSessionExpired(valid)) {
      clearStoredSession();
      return null;
    }
    return valid;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AdminSession): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      // Security requirement: store JWT in memory + sessionStorage ONLY. Never localStorage.
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / privacy mode failures; memory state still holds the session.
  }
}

export function clearStoredSession(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: React.ReactNode;
  initialSession?: AdminSession | null;
}

export function AuthProvider({ children, initialSession }: AuthProviderProps): React.ReactElement {
  const [session, setSessionState] = useState<AdminSession | null>(() => {
    const boot = initialSession !== undefined ? initialSession : loadStoredSession();
    if (boot && !isSessionExpired(boot)) {
      memoryToken = boot.token;
      return boot;
    }
    memoryToken = null;
    return null;
  });

  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const setSession = useCallback((next: AdminSession) => {
    memoryToken = next.token;
    saveStoredSession(next);
    setSessionState(next);
    setSessionExpiredNotice(null);
    setNowMs(Date.now());
  }, []);

  const logout = useCallback((notice?: string) => {
    memoryToken = null;
    clearStoredSession();
    setSessionState(null);
    if (notice) {
      setSessionExpiredNotice(notice);
    } else {
      setSessionExpiredNotice(null);
    }
  }, []);

  const clearExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setSessionState(null);
      setSessionExpiredNotice('Your session expired. Sign in again to continue.');
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (isSessionExpired(session, current)) {
        memoryToken = null;
        clearStoredSession();
        setSessionState(null);
        setSessionExpiredNotice('Your session expired. Sign in again to continue.');
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [session]);

  const secondsRemaining = useMemo(() => {
    if (!session) return null;
    const expMs = parseSessionExpiryMs(session.expiresAt);
    if (expMs === null) return null;
    return Math.max(0, Math.floor((expMs - nowMs) / 1000));
  }, [session, nowMs]);

  const isExpiringSoon = useMemo(() => {
    if (secondsRemaining === null) return false;
    return secondsRemaining > 0 && secondsRemaining <= EXPIRY_WARNING_THRESHOLD_SECONDS;
  }, [secondsRemaining]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: Boolean(session && !isSessionExpired(session, nowMs)),
      secondsRemaining,
      isExpiringSoon,
      sessionExpiredNotice,
      setSession,
      logout,
      clearExpiredNotice,
    }),
    [
      session,
      nowMs,
      secondsRemaining,
      isExpiringSoon,
      sessionExpiredNotice,
      setSession,
      logout,
      clearExpiredNotice,
    ],
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
