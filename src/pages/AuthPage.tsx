import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Mail, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  completePasswordReset,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  sendForgotPasswordEmail,
} from '../services/authService';
import { ClutchZoneLogo } from '../components/common/Logo';
import { PWAInstallButton } from '../components/common/PWAInstallButton';

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

export const AuthPage: React.FC = () => {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const oobCode = searchParams.get('oobCode');
  const urlMode = searchParams.get('mode');

  const [mode, setMode] = useState<AuthMode>(
    oobCode && urlMode === 'resetPassword' ? 'reset' : 'login'
  );
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    if (firebaseUser && mode !== 'reset') {
      navigate('/');
    }
  }, [firebaseUser, mode, navigate]);

  const formatAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Please use Google Sign-In or enable Email/Password in Firebase Console.';
    }
    if (
      msg.includes('auth/invalid-credential') ||
      msg.includes('auth/wrong-password') ||
      msg.includes('auth/user-not-found')
    ) {
      return 'Invalid email or password.';
    }
    if (msg.includes('auth/invalid-email')) {
      return 'Please enter a valid email address.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Password must be at least 6 characters.';
    }
    if (msg.includes('auth/too-many-requests')) {
      return 'Too many attempts. Please wait a moment before trying again.';
    }
    if (msg.includes('auth/network-request-failed')) {
      return 'Network connection error. Please check your internet and try again.';
    }
    if (msg.includes('auth/unauthorized-domain')) {
      return 'This domain is not authorized yet in Firebase Console (Authentication → Settings → Authorized domains).';
    }
    if (msg.includes('auth/popup-blocked')) {
      return 'Sign-in popup was blocked by your browser. Please allow popups or sign in with email.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in popup was closed before completion.';
    }
    if (msg.includes('auth/account-exists-with-different-credential')) {
      return 'An account with this email already exists using a different sign-in method. Please sign in with your Email & Password.';
    }
    if (msg.includes('auth/user-disabled')) {
      return 'This account has been suspended or disabled. Please contact support.';
    }
    if (msg.includes('auth/expired-action-code') || msg.includes('auth/invalid-action-code')) {
      return 'This password reset link has expired or is invalid. Please request a new one.';
    }
    if (msg.includes('native/google-signin-cancelled')) {
      return 'Google sign-in was cancelled.';
    }
    if (msg.includes('native/google-invalid-token')) {
      return 'Google sign-in returned an invalid or expired token. Please try again.';
    }
    if (msg.includes('native/google-signin-sha1')) {
      return 'Google Sign-In error (code 10): Add the exact APK SHA-1 fingerprint from GitHub Actions Build Summary to Android app com.clutchzone.app in Firebase Console → Project Settings, and make sure Google Sign-In is enabled.';
    }
    if (msg.includes('native/google-plugin-missing')) {
      return 'Please download and install the latest CLUTCHZONE APK update to enable Google Sign-In.';
    }
    if (msg.includes('native/google-missing-token') || msg.includes('native/google-signin-failed')) {
      return 'Could not complete Google Sign-In on this device. Please ensure Google Play Services is updated or use Email Sign-In.';
    }
    return msg;
  };

  const handleGoogleSignIn = async () => {
    setErrorText('');
    setBusy(true);
    try {
      await loginWithGoogle();
      showToast('Welcome to CLUTCHZONE.', 'success');
      navigate('/');
    } catch (err) {
      setErrorText(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        showToast('Signed in successfully.', 'success');
        navigate('/');
      } else if (mode === 'signup') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        await registerWithEmail({
          fullName,
          username,
          email,
          password,
          avatarFile,
        });
        showToast('Account created! Please check your email to verify your address.', 'success');
        navigate('/');
      } else if (mode === 'forgot') {
        await sendForgotPasswordEmail(email);
        showToast('Password reset link sent to your email.', 'success');
        setMode('login');
      } else if (mode === 'reset') {
        if (!oobCode) throw new Error('Missing password reset code.');
        if (password !== confirmPassword) throw new Error('Passwords do not match.');
        await completePasswordReset(oobCode, password);
        showToast('Password updated. You can now sign in.', 'success');
        setMode('login');
      }
    } catch (err) {
      setErrorText(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto py-4 sm:py-8">
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <ClutchZoneLogo size="md" showTagline />
          <h2 className="font-display text-2xl font-bold text-slate-900 pt-3">
            {mode === 'login' && 'Sign In to Your Account'}
            {mode === 'signup' && 'Create Competitor Account'}
            {mode === 'forgot' && 'Reset Password'}
            {mode === 'reset' && 'Set New Password'}
          </h2>
          <p className="text-xs text-slate-500">
            Free community tournaments · Never share your game password
          </p>
        </div>

        {(mode === 'login' || mode === 'signup') && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[44px] flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-white border border-slate-300 text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.24 1.26-.96 2.33-2.05 3.04l3.31 2.57c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.18-2.01H12z"
                />
                <path
                  fill="#34A853"
                  d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.31-2.57c-.92.62-2.09.99-3.46.99-2.66 0-4.91-1.8-5.72-4.22H2.86v2.65A10 10 0 0 0 12 22z"
                />
                <path
                  fill="#FBBC05"
                  d="M6.28 13.73A6 6 0 0 1 5.97 12c0-.6.11-1.18.31-1.73V7.62H2.86A10 10 0 0 0 2 12c0 1.61.39 3.14 1.08 4.38l3.2-2.65z"
                />
                <path
                  fill="#4285F4"
                  d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2a10 10 0 0 0-9.14 5.62l3.42 2.65C7.09 7.85 9.34 6.05 12 6.05z"
                />
              </svg>
              {busy ? 'Connecting...' : 'Continue with Google'}
            </button>

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-slate-200" />
              <span className="bg-white px-3 text-xs text-slate-500 shrink-0">
                or with email
              </span>
            </div>
          </>
        )}

        {errorText && (
          <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-700 leading-relaxed">
            {errorText}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Username (letters, numbers, underscores)
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="^[a-zA-Z0-9_]+$"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Vortex_FF"
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Profile Picture (Optional, max 2MB)
                </label>
                <label className="flex items-center gap-2.5 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-600 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 transition-colors cursor-pointer">
                  <Upload className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span className="truncate">
                    {avatarFile ? avatarFile.name : 'Upload PNG, JPEG, or WebP'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </>
          )}

          {mode !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="player@clutchzone.gg"
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
              </div>
            </div>
          )}

          {(mode === 'login' || mode === 'signup' || mode === 'reset') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                {mode === 'reset' ? 'New Password' : 'Password'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {(mode === 'signup' || mode === 'reset') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Confirm Password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-[44px] bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] py-3 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'Processing...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'signup'
                  ? 'Create Account'
                  : mode === 'forgot'
                    ? 'Send Reset Link'
                    : 'Update Password'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 text-xs text-slate-500">
          {mode === 'login' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setErrorText('');
                  setMode('forgot');
                }}
                className="hover:text-slate-900 cursor-pointer"
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorText('');
                  navigate('/signup');
                }}
                className="text-[#2563EB] font-semibold hover:text-[#1D4ED8] cursor-pointer"
              >
                Create account
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setErrorText('');
                setMode('login');
              }}
              className="text-slate-900 font-semibold hover:text-[#2563EB] cursor-pointer"
            >
              Back to sign in
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200">
          <PWAInstallButton variant="inline" />
        </div>
        </div>
      </div>
    </div>
  );
};
