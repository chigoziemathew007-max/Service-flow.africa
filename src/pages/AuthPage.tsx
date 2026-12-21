import React, { useState } from 'react';
import { ArrowLeft, Loader2, CheckCircle2 } from 'lucide-react';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from '../lib/firebase';
import { friendlyFirestoreMessage } from '../lib/format';
import { useApp } from '../contexts/AppContext';
import { btnPrimary, btnSecondary, FieldLabel, inputClass } from '../components/UiPrimitives';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage() {
  const { navigate, notify, referralCode } = useApp();
  const params = new URLSearchParams(window.location.search);
  const initialMode: AuthMode = params.get('mode') === 'register' ? 'register' : params.get('mode') === 'reset' ? 'reset' : 'login';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(friendlyFirestoreMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSent(false);
    setSubmitting(true);

    try {
      if (mode === 'reset') {
        if (!email.trim()) throw new Error('Enter your email address to receive a reset link.');
        await sendPasswordResetEmail(auth, email.trim());
        setResetSent(true);
        notify('Password reset email sent. Check your inbox.', 'success');
      } else if (mode === 'register') {
        if (!name.trim()) throw new Error('Please enter your full name.');
        if (password.length < 6) throw new Error('Password must be at least 6 characters.');
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: name.trim() });
        await sendEmailVerification(cred.user).catch(() => {});
        notify('Account created! Let us set up your business workspace.', 'success');
        navigate('/onboarding');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        notify('Welcome back.', 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      setError(friendlyFirestoreMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f9f8] flex flex-col justify-between">
      <header className="px-4 sm:px-8 h-16 flex items-center justify-between bg-white border-b border-[#dfe5e2]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#52605b] hover:text-[#0f1f1b] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </button>
        <span className="font-display font-extrabold text-base text-[#0f1f1b]">ServiceFlow Africa</span>
        <span className="w-20" />
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white border border-[#dfe5e2] rounded-xl p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-[#0f1f1b]">
            {mode === 'register' ? 'Create your business account' : mode === 'reset' ? 'Reset your password' : 'Sign in to ServiceFlow'}
          </h1>
          <p className="text-sm text-[#52605b] mt-1.5">
            {mode === 'register'
              ? 'Start managing customers, quotes, invoices, and jobs from one dashboard.'
              : mode === 'reset'
                ? 'We will send a secure password reset link to your email.'
                : 'Access your private business workspace.'}
          </p>

          {referralCode && mode === 'register' && (
            <p className="mt-4 text-xs text-[#047857] bg-[#ecfdf5] border border-emerald-200 rounded-lg px-3 py-2">
              Referral code applied: <strong className="font-mono">{referralCode}</strong>
            </p>
          )}

          {mode !== 'reset' && (
            <div className="mt-6">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting}
                className={`${btnSecondary} w-full`}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                  <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z" />
                  <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z" />
                  <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 my-5">
                <div className="flex-1 h-px bg-[#dfe5e2]" />
                <span className="text-xs text-[#52605b]">or use email</span>
                <div className="flex-1 h-px bg-[#dfe5e2]" />
              </div>
            </div>
          )}

          {error && (
            <div className="mb-4 px-3.5 py-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg leading-relaxed">
              {error}
            </div>
          )}

          {resetSent && (
            <div className="mb-4 px-3.5 py-2.5 text-xs text-emerald-900 bg-[#ecfdf5] border border-emerald-200 rounded-lg flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Check your email inbox for the password reset link.</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <FieldLabel htmlFor="auth-name" label="Full name" required />
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                  placeholder="Chinedu Okafor"
                  required
                  maxLength={120}
                />
              </div>
            )}

            <div>
              <FieldLabel htmlFor="auth-email" label="Email address" required />
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                placeholder="you@yourbusiness.com"
                required
                maxLength={160}
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-password" className="text-xs font-semibold text-[#111c18]">
                    Password <span className="text-red-600">*</span>
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError('');
                      }}
                      className="text-xs text-[#047857] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                  placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
                  required
                  minLength={mode === 'register' ? 6 : 1}
                />
              </div>
            )}

            <button type="submit" disabled={submitting} className={`${btnPrimary} w-full py-3`}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'register'
                ? 'Create Account'
                : mode === 'reset'
                  ? 'Send Reset Link'
                  : 'Sign In'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#dfe5e2] text-center text-xs text-[#52605b]">
            {mode === 'login' ? (
              <>
                New to ServiceFlow Africa?{' '}
                <button type="button" onClick={() => { setMode('register'); setError(''); }} className="font-semibold text-[#047857] hover:underline cursor-pointer">
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button type="button" onClick={() => { setMode('login'); setError(''); }} className="font-semibold text-[#047857] hover:underline cursor-pointer">
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
