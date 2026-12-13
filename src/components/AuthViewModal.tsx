import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  validateSignInInput,
  validateSignUpInput,
} from '../lib/authValidation.ts';

export type AuthModalMode = 'signin' | 'signup';

interface AuthViewModalProps {
  open: boolean;
  initialMode: AuthModalMode;
  onClose: () => void;
}

export function AuthViewModal({
  open,
  initialMode,
  onClose,
}: AuthViewModalProps) {
  const {
    user,
    canSyncCloud,
    authBusy,
    authError,
    authNotice,
    clearAuthMessages,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAccountStatus,
    signOutAccount,
  } = useAuth();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setLocalError(null);
    clearAuthMessages();
  }, [open, initialMode, clearAuthMessages]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeError = localError ?? authError;

  const handleModeSwitch = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setLocalError(null);
    clearAuthMessages();
  };

  const handleGoogleContinue = async () => {
    setLocalError(null);
    const ok = await signInWithGoogle();
    if (ok) {
      onClose();
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (mode === 'signin') {
      const check = validateSignInInput(email, password);
      if (check.ok === false) {
        setLocalError(check.error);
        return;
      }
      const ok = await signInWithEmail(check.email, check.password);
      if (ok && authError === null) {
        setPassword('');
      }
      return;
    }

    const check = validateSignUpInput(displayName, email, password, confirmPassword);
    if (check.ok === false) {
      setLocalError(check.error);
      return;
    }
    const ok = await signUpWithEmail(check.displayName, check.email, check.password);
    if (ok) {
      setPassword('');
      setConfirmPassword('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-heading"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2
              id="auth-modal-heading"
              className="text-base font-semibold text-slate-900"
            >
              {user
                ? 'Account & Cloud Sync'
                : mode === 'signin'
                ? 'Sign in to FetchStream'
                : 'Create a FetchStream account'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {user
                ? 'Manage cross-device queue sync or continue using FetchStream as a guest.'
                : 'Optional: save and sync your download queue across devices.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {user ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  {user.displayName || user.email || 'Signed-in User'}
                </p>
                {user.email && (
                  <p className="text-xs text-slate-600">{user.email}</p>
                )}
                <p className="flex items-center gap-1.5 pt-1 text-xs font-medium text-slate-700">
                  {canSyncCloud ? (
                    <>
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span className="text-emerald-700">
                        Cloud queue sync active across devices
                      </span>
                    </>
                  ) : (
                    <>
                      <Mail
                        className="h-3.5 w-3.5 text-amber-600"
                        aria-hidden="true"
                      />
                      <span className="text-amber-700">
                        Email verification needed before cloud sync activates
                      </span>
                    </>
                  )}
                </p>
              </div>

              {activeError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <span>{activeError}</span>
                </div>
              )}

              {authNotice && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"
                    aria-hidden="true"
                  />
                  <span>{authNotice}</span>
                </div>
              )}

              {!canSyncCloud && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void resendVerificationEmail()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    Resend Verification Email
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void refreshAccountStatus()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Refresh Status
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Back to App
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void signOutAccount().then(() => onClose());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              <div
                role="tablist"
                aria-label="Choose sign in or sign up"
                className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => handleModeSwitch('signin')}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                    mode === 'signin'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => handleModeSwitch('signup')}
                  className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleContinue()}
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-70"
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.15 7.21 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.03 14.02A7.19 7.19 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.02A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.02 5.16l4.01-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.03 2.85 1.02 6.84l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="grow border-t border-slate-200" />
                <span className="shrink px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  or with email
                </span>
                <div className="grow border-t border-slate-200" />
              </div>

              <form onSubmit={(e) => void handleFormSubmit(e)} noValidate className="space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Display Name (optional)
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={
                      mode === 'signin' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (localError) setLocalError(null);
                    }}
                    placeholder={
                      mode === 'signin' ? 'Enter your password' : 'At least 6 characters'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Re-enter password"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                )}

                {activeError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                    <span>{activeError}</span>
                  </div>
                )}

                {authNotice && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-blue-600"
                      aria-hidden="true"
                    />
                    <span>{authNotice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70"
                >
                  {authBusy && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {mode === 'signin' ? 'Sign In' : 'Create Account'}
                </button>
              </form>

              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <span className="text-slate-500">
                  {mode === 'signin' ? 'No account yet?' : 'Already have an account?'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    handleModeSwitch(mode === 'signin' ? 'signup' : 'signin')
                  }
                  className="font-semibold text-blue-600 hover:underline underline-offset-4"
                >
                  {mode === 'signin' ? 'Create an account' : 'Sign in instead'}
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-white hover:text-slate-900"
              >
                Continue as Guest
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
