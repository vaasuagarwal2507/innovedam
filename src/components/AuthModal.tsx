import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Lock, LogIn, Mail, User, UserPlus, X } from 'lucide-react';
import { api } from '../api/client';
import type { AuthUser } from '../types';

const TEAMS = [
  'Product',
  'Engineering',
  'Marketing',
  'Sales',
  'Support',
  'QA',
  'Finance',
  'Operations',
  'Security',
  'Legal',
];

export function GoogleMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.94H1.3v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.3a7.21 7.21 0 0 1 0-4.6V6.61H1.3a12 12 0 0 0 0 10.78l3.99-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l3.99 3.09c.94-2.83 3.59-4.94 6.71-4.94z"
      />
    </svg>
  );
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: AuthUser, mode: 'login' | 'register') => void;
  onGoogleSignIn: () => Promise<void>;
  googleBusy: boolean;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  onGoogleSignIn,
  googleBusy,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [team, setTeam] = useState('Product');
  const [role, setRole] = useState('Product Manager');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isWorking = busy || googleBusy;

  useEffect(() => {
    if (!open) return;
    setError(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isWorking) onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, isWorking, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ email: trimmedEmail, password });
        setPassword('');
        onAuthenticated(res.token, res.user, 'login');
      } else {
        const res = await api.register({
          name: name.trim(),
          email: trimmedEmail,
          password,
          team,
          role: role.trim() || 'Product Manager',
        });
        setPassword('');
        onAuthenticated(res.token, res.user, 'register');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (!isWorking) onClose();
            }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={mode === 'login' ? 'Sign in to RippleAI' : 'Create RippleAI account'}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="relative z-10 w-full max-w-md neu-glass-popover neu-glass-sheen rounded-[22px] p-6 space-y-4 text-[#22211E] dark:text-[#F3F0E9]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">
                  ::{mode === 'login' ? 'ACCOUNT SIGN IN' : 'NEW WORKSPACE ACCOUNT'}
                </div>
                <h2 className="font-display text-2xl font-normal tracking-[-0.02em] mt-1">
                  {mode === 'login' ? 'Sign in to RippleAI' : 'Create your account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isWorking) onClose();
                }}
                className="neu-btn w-8 h-8 rounded-[10px] inline-flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close sign in modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct Google Sign-In Button */}
            <button
              type="button"
              disabled={isWorking}
              onClick={() => {
                setError(null);
                void onGoogleSignIn().catch((err) => {
                  setError(
                    err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.'
                  );
                });
              }}
              className="neu-btn w-full h-11 rounded-[12px] text-sm font-medium inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-55"
            >
              <GoogleMark className="w-4 h-4 shrink-0" />
              <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
              <span className="mono-label text-[9.5px] opacity-55">OR WITH EMAIL</span>
              <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
            </div>

            {/* Mode Switcher */}
            <div className="neu-inset grid grid-cols-2 gap-1 p-1 rounded-[12px]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`h-9 rounded-[9px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'login' ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`h-9 rounded-[9px] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'register' ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Create Account
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="neu-inset rounded-[12px] px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 border border-red-400/40"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="mono-label text-[10px] opacity-70 block">
                    FULL NAME
                  </label>
                  <div className="neu-input h-10 rounded-[11px] px-3 flex items-center gap-2">
                    <User className="w-4 h-4 opacity-55 shrink-0" />
                    <input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jordan Taylor"
                      autoComplete="name"
                      required
                      className="bg-transparent w-full text-sm outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="mono-label text-[10px] opacity-70 block">
                  WORK EMAIL
                </label>
                <div className="neu-input h-10 rounded-[11px] px-3 flex items-center gap-2">
                  <Mail className="w-4 h-4 opacity-55 shrink-0" />
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    autoComplete="email"
                    required
                    className="bg-transparent w-full text-sm outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="mono-label text-[10px] opacity-70 block">
                  PASSWORD
                </label>
                <div className="neu-input h-10 rounded-[11px] px-3 flex items-center gap-2">
                  <Lock className="w-4 h-4 opacity-55 shrink-0" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    className="bg-transparent w-full text-sm outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="opacity-60 hover:opacity-100 cursor-pointer p-0.5"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="auth-team" className="mono-label text-[10px] opacity-70 block">
                      DEPARTMENT
                    </label>
                    <select
                      id="auth-team"
                      value={team}
                      onChange={(e) => setTeam(e.target.value)}
                      className="neu-input h-10 w-full rounded-[11px] px-3 text-sm"
                    >
                      {TEAMS.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-role" className="mono-label text-[10px] opacity-70 block">
                      ROLE TITLE
                    </label>
                    <input
                      id="auth-role"
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="Product Manager"
                      className="neu-input h-10 w-full rounded-[11px] px-3 text-sm"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isWorking}
                className="neu-btn-amber w-full h-11 rounded-[12px] mono-label text-[11px] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 mt-1"
              >
                {mode === 'login' ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    {busy ? 'Signing In...' : 'Sign In'}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {busy ? 'Creating Account...' : 'Create Account & Sign In'}
                  </>
                )}
              </button>
            </form>

            <p className="text-[11px] opacity-65 text-center leading-relaxed">
              Sign in directly with Google or use your work email and password.
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
