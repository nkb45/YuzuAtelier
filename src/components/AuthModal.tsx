import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Mail, RefreshCw, User as UserIcon, X } from 'lucide-react';
import { AuthModalMode, useAuth } from '../contexts/AuthContext';

export function AuthModal() {
  const {
    user,
    authModalOpen,
    authModalMode,
    openAuthModal,
    closeAuthModal,
    isSigningIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    resetPassword,
  } = useAuth();

  const [mode, setMode] = useState<AuthModalMode>(authModalMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setLocalError('');
      setInfoMessage('');
      clearAuthError();
    }
  }, [authModalOpen, authModalMode, clearAuthError]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setLocalError('');
    setInfoMessage('');
    clearAuthError();
    openAuthModal(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setInfoMessage('');

    if (mode === 'reset') {
      if (!email.trim()) {
        setLocalError('Please enter your email address.');
        return;
      }
      setBusy(true);
      try {
        await resetPassword(email);
        setInfoMessage('Password reset link sent. Check your inbox (and spam folder).');
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Failed to send reset email.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      setLocalError('Email and password are required.');
      return;
    }

    if (mode === 'signup') {
      if (!displayName.trim()) {
        setLocalError('Display name is required for publishing themes.');
        return;
      }
      if (password.length < 6) {
        setLocalError('Password must be at least 6 characters.');
        return;
      }
      setBusy(true);
      try {
        await signUpWithEmail(email, password, displayName);
        setInfoMessage('Account created! Please check your inbox and click the verification link.');
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : 'Sign-up failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setLocalError('');
    setInfoMessage('');
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleCheckVerification = async () => {
    setBusy(true);
    setLocalError('');
    setInfoMessage('');
    try {
      const verified = await refreshAuthUser();
      if (!verified) {
        setLocalError('Email is not verified yet. Click the link in your inbox, then try again.');
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setLocalError('');
    setInfoMessage('');
    try {
      await resendVerificationEmail();
      setInfoMessage('Verification email resent! Check your inbox (and spam folder).');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Failed to resend verification email.');
    } finally {
      setBusy(false);
    }
  };

  const activeError = localError || authError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={closeAuthModal}
        aria-hidden="true"
      />

      <div
        className="relative z-10 w-full max-w-md border shadow-2xl overflow-hidden yuzu-modal text-xs"
        style={{
          backgroundColor: 'var(--yuzu-surface)',
          borderColor: 'var(--yuzu-hairline)',
          color: 'var(--yuzu-text)',
          boxShadow: 'var(--yuzu-shadow-elevated)',
        }}
      >
        <header
          className="px-5 py-3.5 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--yuzu-header-bg)',
            borderColor: 'var(--yuzu-hairline)',
          }}
        >
          <div>
            <h2 id="auth-modal-title" className="font-display font-bold text-sm">
              {mode === 'verify'
                ? 'Verify Your Email'
                : mode === 'signup'
                ? 'Create YuzuCode Account'
                : mode === 'reset'
                ? 'Reset Password'
                : 'Sign in to YuzuCode'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--yuzu-text-muted)' }}>
              Publish themes and like community creations
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign-in dialog"
            className="p-1.5 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] rounded-[var(--yuzu-control-radius)]"
            style={{ color: 'var(--yuzu-text-muted)' }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="p-5 space-y-4">
          {activeError && (
            <div
              role="alert"
              className="px-3 py-2 border text-[11px] leading-relaxed rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: 'var(--yuzu-red-soft)',
                borderColor: 'var(--yuzu-red)',
                color: 'var(--yuzu-red)',
              }}
            >
              {activeError}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="px-3 py-2 border text-[11px] leading-relaxed flex items-start gap-2 rounded-[var(--yuzu-control-radius)]"
              style={{
                backgroundColor: 'var(--yuzu-green-soft)',
                borderColor: 'var(--yuzu-green)',
                color: 'var(--yuzu-text)',
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--yuzu-green)' }} aria-hidden="true" />
              <span>{infoMessage}</span>
            </div>
          )}

          {mode === 'verify' ? (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed" style={{ color: 'var(--yuzu-text-muted)' }}>
                We sent a verification link to{' '}
                <strong style={{ color: 'var(--yuzu-text)' }}>{user?.email || email}</strong>.
                Verify your email address to publish themes and like creations in the Theme Store.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCheckVerification()}
                  className="flex-1 px-3 py-2 font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-accent)',
                    color: 'var(--yuzu-accent-text)',
                  }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>I've Verified — Refresh</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleResend()}
                  className="px-3 py-2 border font-medium cursor-pointer hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                >
                  Resend Email
                </button>
              </div>
            </div>
          ) : (
            <>
              {(mode === 'signin' || mode === 'signup') && (
                <div
                  className="grid grid-cols-2 p-0.5 border rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-bg)',
                    borderColor: 'var(--yuzu-hairline)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: mode === 'signin' ? 'var(--yuzu-surface)' : 'transparent',
                      color: mode === 'signin' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="py-1.5 font-semibold cursor-pointer rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: mode === 'signup' ? 'var(--yuzu-surface)' : 'transparent',
                      color: mode === 'signup' ? 'var(--yuzu-text)' : 'var(--yuzu-text-muted)',
                    }}
                  >
                    Create Account
                  </button>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="auth-display-name" className="block font-semibold mb-1">
                      Author Display Name
                    </label>
                    <div className="relative">
                      <UserIcon
                        className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--yuzu-text-subtle)' }}
                        aria-hidden="true"
                      />
                      <input
                        id="auth-display-name"
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. YuzuDev"
                        maxLength={48}
                        className="w-full pl-8 pr-3 py-2 border outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                        }}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block font-semibold mb-1">
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: 'var(--yuzu-text-subtle)' }}
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-8 pr-3 py-2 border outline-none rounded-[var(--yuzu-control-radius)]"
                      style={{
                        backgroundColor: 'var(--yuzu-bg)',
                        borderColor: 'var(--yuzu-hairline)',
                      }}
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="auth-password" className="font-semibold">
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-[11px] hover:underline cursor-pointer"
                          style={{ color: 'var(--yuzu-accent)' }}
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <KeyRound
                        className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--yuzu-text-subtle)' }}
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type="password"
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'At least 6 characters' : 'Your password'}
                        className="w-full pl-8 pr-3 py-2 border outline-none rounded-[var(--yuzu-control-radius)]"
                        style={{
                          backgroundColor: 'var(--yuzu-bg)',
                          borderColor: 'var(--yuzu-hairline)',
                        }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || isSigningIn}
                  className="w-full py-2 font-semibold cursor-pointer disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
                  style={{
                    backgroundColor: 'var(--yuzu-accent)',
                    color: 'var(--yuzu-accent-text)',
                  }}
                >
                  {busy
                    ? 'Please wait...'
                    : mode === 'signup'
                    ? 'Create Account & Send Verification'
                    : mode === 'reset'
                    ? 'Send Password Reset Email'
                    : 'Sign In with Email'}
                </button>
              </form>

              {mode === 'reset' ? (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full py-1.5 text-center font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--yuzu-text-muted)' }}
                >
                  Back to Sign In
                </button>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--yuzu-text-subtle)' }}>
                    <span className="flex-1 h-px" style={{ backgroundColor: 'var(--yuzu-hairline)' }} />
                    <span>or</span>
                    <span className="flex-1 h-px" style={{ backgroundColor: 'var(--yuzu-hairline)' }} />
                  </div>

                  <button
                    type="button"
                    disabled={busy || isSigningIn}
                    onClick={() => void handleGoogle()}
                    className="w-full py-2 border font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-[var(--yuzu-hover-tint)] disabled:opacity-60 rounded-[var(--yuzu-control-radius)]"
                    style={{
                      backgroundColor: 'var(--yuzu-bg)',
                      borderColor: 'var(--yuzu-hairline)',
                      color: 'var(--yuzu-text)',
                    }}
                  >
                    <span>{isSigningIn ? 'Opening Google...' : 'Continue with Google'}</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
