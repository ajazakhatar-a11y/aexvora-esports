import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Loader2, Tag, XCircle } from 'lucide-react';
import { ClutchZoneLogo } from '../components/common/Logo';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  checkUsernameAvailability,
  registerWithUsernamePassword,
  validatePromoCode,
} from '../services/authService';
import { VALIDATION_LIMITS } from '../types';
import { getErrorMessage } from '../utils/format';

export const SignUpPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const { showToast } = useToast();

  // Exact field order: 1. First Name, 2. Last Name, 3. Username, 4. Phone Number, 5. Password, 6. Promo Code (Optional)
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [promoCode, setPromoCode] = useState('');

  // Username availability check state
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');

  // Promo code verification state
  const [checkingPromo, setCheckingPromo] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{
    valid: boolean;
    message: string;
    code?: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const clean = username.trim();
    if (!clean) {
      setUsernameStatus('idle');
      return;
    }
    if (
      clean.length < VALIDATION_LIMITS.USERNAME_MIN ||
      clean.length > VALIDATION_LIMITS.USERNAME_MAX ||
      !VALIDATION_LIMITS.USERNAME_PATTERN.test(clean)
    ) {
      setUsernameStatus('invalid');
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(async () => {
      try {
        const available = await checkUsernameAvailability(clean);
        if (!cancelled) {
          setUsernameStatus(available ? 'available' : 'taken');
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus('idle');
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const handleApplyPromo = async () => {
    const clean = promoCode.trim();
    if (!clean) {
      setPromoFeedback({ valid: false, message: 'Enter a promo code first.' });
      return;
    }
    setCheckingPromo(true);
    setPromoFeedback(null);
    try {
      const result = await validatePromoCode(clean);
      setPromoFeedback(result);
      if (result.valid) {
        setPromoCode(result.code || clean.toUpperCase());
        showToast(result.message, 'success');
      } else {
        showToast(result.message, 'error');
      }
    } finally {
      setCheckingPromo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanUser = username.trim();
    const cleanPhone = phone.trim();
    const cleanPromo = promoCode.trim();

    if (!cleanFirst) {
      setFormError('Please enter your first name.');
      return;
    }
    if (!cleanLast) {
      setFormError('Please enter your last name.');
      return;
    }
    if (
      cleanUser.length < VALIDATION_LIMITS.USERNAME_MIN ||
      cleanUser.length > VALIDATION_LIMITS.USERNAME_MAX ||
      !VALIDATION_LIMITS.USERNAME_PATTERN.test(cleanUser)
    ) {
      setFormError('Username must be 3-32 characters (letters, numbers, or underscores only).');
      return;
    }
    if (usernameStatus === 'taken') {
      setFormError('That username is already taken. Please pick another one.');
      return;
    }
    const digits = cleanPhone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      setFormError('Enter a valid phone number (10-15 digits).');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await registerWithUsernamePassword({
        firstName: cleanFirst,
        lastName: cleanLast,
        username: cleanUser,
        phone: cleanPhone,
        password,
        promoCode: cleanPromo || undefined,
      });
      await refreshSession();
      showToast('Account created successfully. Welcome to CLUTCHZONE!', 'success');
      navigate('/');
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        setFormError('That username is already registered. Please choose another.');
      } else if (code === 'auth/operation-not-allowed') {
        setFormError(
          'Email/Password sign-up is currently disabled in Firebase Console. Please enable it in Authentication settings.'
        );
      } else if (code === 'auth/weak-password') {
        setFormError('Password is too weak. Use at least 6 characters.');
      } else if (code === 'auth/network-request-failed') {
        setFormError('Network error. Please check your internet connection and try again.');
      } else {
        setFormError(getErrorMessage(err, 'Could not create your account right now.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto">
      <div className="bg-white/94 backdrop-blur-2xl border border-white/80 rounded-3xl overflow-hidden shadow-[0_24px_60px_-14px_rgba(16,42,67,0.45)]">
        <div className="h-1.5 w-full cz-rainbow-bar" />
        <div className="p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <ClutchZoneLogo size="md" />
          <div>
            <p className="text-sm font-medium text-[#4A607A]">Welcome to,</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold cz-text-gradient-brand leading-tight">
              Sign Up
            </h1>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 1. First Name */}
          <div>
            <label
              htmlFor="signup-first-name"
              className="block text-xs font-semibold text-[#172B4D] mb-1.5"
            >
              First Name
            </label>
            <input
              id="signup-first-name"
              type="text"
              required
              maxLength={50}
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Enter first name"
              className="w-full min-h-[46px] bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-4 py-2.5 text-sm text-[#172B4D] placeholder:text-[#5A7184] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition"
            />
          </div>

          {/* 2. Last Name */}
          <div>
            <label
              htmlFor="signup-last-name"
              className="block text-xs font-semibold text-[#172B4D] mb-1.5"
            >
              Last Name
            </label>
            <input
              id="signup-last-name"
              type="text"
              required
              maxLength={50}
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Enter last name"
              className="w-full min-h-[46px] bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-4 py-2.5 text-sm text-[#172B4D] placeholder:text-[#5A7184] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition"
            />
          </div>

          {/* 3. Username */}
          <div>
            <label
              htmlFor="signup-username"
              className="block text-xs font-semibold text-[#172B4D] mb-1.5"
            >
              Username
            </label>
            <input
              id="signup-username"
              type="text"
              required
              minLength={VALIDATION_LIMITS.USERNAME_MIN}
              maxLength={VALIDATION_LIMITS.USERNAME_MAX}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
              placeholder="Choose a unique username"
              className="w-full min-h-[46px] bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-4 py-2.5 text-sm text-[#172B4D] placeholder:text-[#5A7184] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition"
            />
            {usernameStatus === 'checking' && (
              <p className="text-[11px] text-[#5A7184] mt-1 inline-flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Checking availability...
              </p>
            )}
            {usernameStatus === 'available' && (
              <p className="text-[11px] text-emerald-700 mt-1 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Username is available
              </p>
            )}
            {usernameStatus === 'taken' && (
              <p className="text-[11px] text-rose-600 mt-1 inline-flex items-center gap-1">
                <XCircle className="w-3 h-3" />
                Username is already taken
              </p>
            )}
            {usernameStatus === 'invalid' && (
              <p className="text-[11px] text-amber-700 mt-1">
                Use 3-32 characters: letters, numbers, or underscores only.
              </p>
            )}
          </div>

          {/* 4. Phone Number */}
          <div>
            <label
              htmlFor="signup-phone"
              className="block text-xs font-semibold text-[#172B4D] mb-1.5"
            >
              Phone Number
            </label>
            <input
              id="signup-phone"
              type="tel"
              required
              maxLength={20}
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Enter phone number"
              className="w-full min-h-[46px] bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl px-4 py-2.5 text-sm text-[#172B4D] placeholder:text-[#5A7184] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition"
            />
          </div>

          {/* 5. Password */}
          <div>
            <label
              htmlFor="signup-password"
              className="block text-xs font-semibold text-[#172B4D] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full min-h-[46px] bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl pl-4 pr-11 py-2.5 text-sm text-[#172B4D] placeholder:text-[#5A7184] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#5A7184] hover:text-[#102A43] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* 6. Promo Code (Optional) with APPLY button */}
          <div>
            <label
              htmlFor="signup-promo"
              className="block text-xs font-semibold text-[#172B4D] mb-1.5"
            >
              Promo Code (Optional)
            </label>
            <div className="flex items-stretch gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-[#5A7184] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="signup-promo"
                  type="text"
                  maxLength={40}
                  value={promoCode}
                  onChange={(e) => {
                    setPromoCode(e.target.value.toUpperCase());
                    setPromoFeedback(null);
                  }}
                  placeholder="Enter code"
                  className="w-full min-h-[46px] bg-[#F4F9FF] border border-[#CFE2F7] rounded-xl pl-10 pr-3 py-2.5 text-sm font-mono text-[#172B4D] placeholder:text-[#5A7184] focus:outline-none focus:border-[#4F46E5] focus:ring-2 focus:ring-[#4F46E5]/15 transition"
                />
              </div>
              <button
                type="button"
                disabled={checkingPromo}
                onClick={handleApplyPromo}
                className="px-4 min-h-[46px] rounded-xl bg-[#0F1D35] hover:bg-[#172B52] text-white text-xs font-extrabold tracking-wide disabled:opacity-50 shrink-0 cursor-pointer transition-all shadow-sm"
              >
                {checkingPromo ? 'WAIT...' : 'APPLY'}
              </button>
            </div>
            {promoFeedback && (
              <p
                className={`text-[11px] mt-1 inline-flex items-center gap-1 ${
                  promoFeedback.valid ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                {promoFeedback.valid ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : (
                  <XCircle className="w-3 h-3 shrink-0" />
                )}
                <span>{promoFeedback.message}</span>
              </p>
            )}
          </div>

          {formError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-xl cz-grad-brand hover:opacity-95 text-white font-extrabold text-sm tracking-wide shadow-[0_10px_24px_-6px_rgba(79,70,229,0.5)] transition-all disabled:opacity-50 cursor-pointer mt-2"
          >
            {submitting ? 'CREATING ACCOUNT...' : 'SIGN UP'}
          </button>
        </form>

        <div className="space-y-3 text-center pt-1">
          <p className="text-[11px] leading-relaxed text-[#4A607A]">
            By Registering, I agree to CLUTCHZONE&apos;s{' '}
            <Link to="/terms" className="font-semibold text-[#2563EB] hover:underline">
              Terms and Conditions
            </Link>{' '}
            and{' '}
            <Link to="/privacy" className="font-semibold text-[#4F46E5] hover:underline">
              Privacy Policy
            </Link>
            .
          </p>

          <p className="text-xs text-[#475569]">
            Already have an account?{' '}
            <Link to="/auth" className="font-bold text-[#4F46E5] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
        </div>
      </div>
    </div>
  );
};
