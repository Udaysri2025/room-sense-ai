import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Lock, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { OfficialLogoCard } from './PWAInstallButton';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'signup' | 'reset';
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, initialMode = 'login' }) => {
  const {
    user,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    requestPasswordReset,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console Authentication > Sign-in method. You can sign in immediately with Google below, or enable Email/Password in your Firebase Console.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Incorrect email or password. Please check your credentials or reset your password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Please choose a password of at least 6 characters.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in window was closed before completion.';
    }
    return err instanceof Error ? err.message : 'Authentication could not be completed.';
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onClose();
      } else if (mode === 'signup') {
        await signUpWithEmail(name, email, password);
        setNotice('Account created. A verification email has been sent—please verify your address before entering your workspace.');
      } else {
        await requestPasswordReset(email);
        setNotice('Password reset instructions have been sent to your email address.');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const needsVerification = Boolean(user && !user.emailVerified);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070B14]/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-[#1E293B] shadow-2xl">
        <div className="h-1 w-full roomsense-arc-line" />
        <div className="p-5 sm:p-7">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="absolute top-6 right-5 p-2 rounded-lg text-slate-500 hover:text-[#080E20] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#161F33] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5 mb-5">
            <OfficialLogoCard className="w-14 h-14" />
            <div>
              <h2 className="text-lg font-bold text-[#080E20] dark:text-white">
                {needsVerification
                  ? 'Verify your email'
                  : mode === 'login'
                    ? 'Welcome back'
                    : mode === 'signup'
                      ? 'Create your account'
                      : 'Reset password'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Private workspace · Encrypted user isolation
              </p>
            </div>
          </div>

          {needsVerification ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#2563EB]/8 dark:bg-[#2563EB]/15 border border-[#2563EB]/20 p-4 text-sm text-[#080E20] dark:text-white">
                <div className="flex items-start gap-3">
                  <Mail className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium">Verification link sent to {user?.email}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Click the link in your inbox, then refresh below to unlock your rooms and scans.
                    </p>
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-xs text-red-600 dark:text-red-400 bg-red-500/10 rounded-lg p-3">
                  {error}
                </p>
              )}
              {notice && (
                <p className="text-xs text-emerald-700 dark:text-[#10B981] bg-[#10B981]/10 rounded-lg p-3">
                  {notice}
                </p>
              )}

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    await refreshAuthUser();
                    setBusy(false);
                  }}
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  I have verified my email
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    await resendVerificationEmail();
                    setNotice('Verification email resent.');
                    setBusy(false);
                  }}
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-[#1E293B] text-sm font-medium text-[#080E20] dark:text-white hover:bg-slate-50 dark:hover:bg-[#161F33] transition-colors cursor-pointer"
                >
                  Resend verification link
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs text-slate-500 hover:text-[#080E20] dark:hover:text-white pt-1 cursor-pointer"
                >
                  Use another account
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={busy}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#161F33] text-sm font-medium text-[#080E20] dark:text-white hover:bg-slate-50 dark:hover:bg-[#1D283E] transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#1E293B]" />
                <span className="text-xs text-slate-400">or email</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-[#1E293B]" />
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F5F7FB] dark:bg-[#070B14]">
                {(['login', 'signup', 'reset'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setMode(tab);
                      setError(null);
                      setNotice(null);
                    }}
                    className={`py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      mode === tab
                        ? 'bg-white dark:bg-[#161F33] text-[#080E20] dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-[#080E20] dark:hover:text-white'
                    }`}
                  >
                    {tab === 'login' ? 'Sign In' : tab === 'signup' ? 'Sign Up' : 'Reset'}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                {mode === 'signup' && (
                  <div>
                    <label className="block text-xs font-medium text-[#080E20] dark:text-slate-200 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#070B14] text-sm text-[#080E20] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#080E20] dark:text-slate-200 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#070B14] text-sm text-[#080E20] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <label className="block text-xs font-medium text-[#080E20] dark:text-slate-200 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E293B] bg-white dark:bg-[#070B14] text-sm text-[#080E20] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                )}

                {error && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-600 dark:text-red-400">
                    {error}
                  </div>
                )}

                {notice && (
                  <div className="rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 p-3 text-xs text-emerald-700 dark:text-[#10B981] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{notice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl roomsense-gradient-bg text-white text-sm font-semibold shadow-sm shadow-[#2563EB]/20 transition-all cursor-pointer disabled:opacity-60"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {busy
                      ? 'Please wait...'
                      : mode === 'login'
                        ? 'Sign In'
                        : mode === 'signup'
                          ? 'Create Account'
                          : 'Send Reset Link'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="flex items-center gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-[#06B6D4] shrink-0" />
                <span>Your room photos and preferences are private to your account.</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
