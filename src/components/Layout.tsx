import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  FilePlus2,
  GitBranch,
  History,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Play,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { GoogleMark } from './AuthModal';
import type { AuthUser, Employee, PageKey } from '../types';

export type ThemeMode = 'light' | 'dark';

const ALPINE_PLATE_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/4e84f7cd-8250-48e6-8dfa-746b13b73bfb.jpg';

interface LayoutProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  employees: Employee[];
  viewer: Employee | null;
  onSelectViewer: (employeeId: string) => void;
  authUser: AuthUser | null;
  onOpenSignIn: () => void;
  onGoogleSignIn: () => void;
  googleBusy: boolean;
  onSignOut: () => void;
  onRunDemo: () => void;
  onResetDemo: () => void;
  demoBusy: boolean;
  pendingActionCount: number;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  key: PageKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { key: 'decisions', label: 'Decisions', icon: ListChecks },
  { key: 'create', label: 'New Decision', icon: FilePlus2 },
  { key: 'impact', label: 'Ripple Map', icon: GitBranch },
  { key: 'actions', label: 'Action Center', icon: Bell },
  { key: 'history', label: 'History', icon: History },
  { key: 'analytics', label: 'Analytics', icon: BarChart3 },
];

const PAGE_TITLES: Record<PageKey, string> = {
  dashboard: 'Overview',
  decisions: 'Decisions',
  create: 'New Decision',
  impact: 'Impact & Ripple Map',
  actions: 'Action Center',
  history: 'Decision History',
  analytics: 'Analytics',
};

export function Layout({
  activePage,
  onNavigate,
  employees,
  viewer,
  onSelectViewer,
  authUser,
  onOpenSignIn,
  onGoogleSignIn,
  googleBusy,
  onSignOut,
  onRunDemo,
  onResetDemo,
  demoBusy,
  pendingActionCount,
  theme,
  onSetTheme,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileOpen && !accountMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setAccountMenuOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (
        accountMenuOpen &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(e.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [mobileOpen, accountMenuOpen]);

  const featuredPersonas = employees.filter((e) =>
    ['EMP-001', 'EMP-002', 'EMP-005', 'EMP-007', 'EMP-008', 'EMP-004', 'EMP-010'].includes(e.id)
  );
  const personaOptions = featuredPersonas.length > 0 ? featuredPersonas : employees;
  const isPrivileged = viewer?.access_level === 'admin';

  const SidebarContent = (
    <div className="flex flex-col h-full neu-glass text-[#22211E] dark:text-[#F3F0E9] lg:rounded-[22px] select-none overflow-hidden">
      {/* Brand Wordmark */}
      <div className="px-5 h-16 flex items-center justify-between border-b border-black/8 dark:border-white/8 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F6B733] rounded cursor-pointer"
        >
          <span className="w-9 h-9 rounded-[11px] neu-btn flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              className="w-4 h-4"
              aria-hidden="true"
            >
              <line x1="12" y1="3" x2="12" y2="21" />
              <line x1="4.2" y1="7.5" x2="19.8" y2="16.5" />
              <line x1="19.8" y1="7.5" x2="4.2" y2="16.5" />
            </svg>
          </span>
          <span className="font-display text-[18px] font-medium tracking-[-0.02em] whitespace-nowrap">
            RippleAI
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden neu-btn w-8 h-8 rounded-[9px] flex items-center justify-center cursor-pointer"
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onNavigate(item.key);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[12px] text-[13px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'neu-btn-amber'
                  : 'text-[#22211E]/80 dark:text-[#F3F0E9]/80 hover:bg-black/5 dark:hover:bg-white/6 hover:text-[#22211E] dark:hover:text-[#F3F0E9]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#22211E]' : 'opacity-65'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.key === 'actions' && pendingActionCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-[#22211E]/85 font-semibold' : 'opacity-65'
                  }`}
                >
                  {pendingActionCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Controls: Theme + Role Perspective + Reset */}
      <div className="p-4 border-t border-black/8 dark:border-white/8 space-y-3.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="mono-label text-[10px] opacity-65">::THEME</span>
          <div className="inline-flex items-center p-1 neu-inset rounded-[11px] gap-0.5">
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              aria-pressed={theme === 'light'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                theme === 'light' ? 'neu-btn-amber' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Sun className="w-3 h-3" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              aria-pressed={theme === 'dark'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                theme === 'dark' ? 'neu-btn-amber' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Moon className="w-3 h-3" />
              Dark
            </button>
          </div>
        </div>

        {/* Role & Confidentiality Perspective */}
        <div className="pt-3 border-t border-black/8 dark:border-white/8 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="mono-label text-[10px] opacity-65">::VIEWING AS</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium">
              {isPrivileged ? (
                <>
                  <ShieldCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                  <span className="text-emerald-800 dark:text-emerald-400">Full Access</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                  <span className="text-amber-800 dark:text-amber-400">Redacted</span>
                </>
              )}
            </span>
          </div>

          <select
            aria-label="Switch active user role to test confidentiality redaction"
            value={viewer?.id ?? 'EMP-001'}
            onChange={(e) => onSelectViewer(e.target.value)}
            className="w-full neu-input text-xs rounded-[10px] px-2.5 py-2"
          >
            {personaOptions.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} · {emp.team} ({emp.access_level})
              </option>
            ))}
          </select>

          {viewer && (
            <p className="text-[11px] leading-relaxed opacity-65">
              {viewer.role}.{' '}
              {isPrivileged
                ? 'Sensitive notes visible.'
                : 'Confidential budget details hidden.'}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onResetDemo}
          disabled={demoBusy}
          className="neu-btn w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-[11px] text-xs font-medium disabled:opacity-50 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Sample Data
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex relative bg-[#E9E5DD] dark:bg-[#111215] text-[#22211E] dark:text-[#F3F0E9] transition-colors duration-200">
      {/* Subtle Blurred Alpine Liquid-Glass Ambient Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <img
          src={ALPINE_PLATE_URL}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover scale-110 blur-3xl opacity-[0.28] dark:opacity-[0.22]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#F1ECE2]/78 via-[#EAE5DC]/72 to-[#E0D9CC]/82 dark:from-[#121418]/86 dark:via-[#111215]/84 dark:to-[#0C0D10]/90" />
      </div>

      {/* Desktop Floating Neumorphic Liquid-Glass Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 sticky top-0 h-screen p-3.5 z-20">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full p-2.5">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/45 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Floating Neumorphic Liquid-Glass Top Bar */}
        <div className="sticky top-0 z-30 px-4 sm:px-6 lg:px-8 pt-3.5 pb-1">
          <header className="h-15 neu-glass rounded-[18px] px-4 sm:px-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden neu-btn w-9 h-9 rounded-[10px] inline-flex items-center justify-center cursor-pointer"
                aria-label="Open navigation menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="mono-label text-[11px] opacity-65 hover:opacity-100 whitespace-nowrap shrink-0 hidden sm:inline cursor-pointer"
                >
                  ::OVERVIEW
                </button>
                <span className="opacity-35 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <h1 className="font-display text-base font-medium tracking-[-0.01em] truncate">
                  {PAGE_TITLES[activePage]}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onRunDemo}
                disabled={demoBusy}
                className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3 h-3 text-[#D97706] fill-[#F59E0B]" />
                <span className="hidden sm:inline">Run Launch Scenario</span>
                <span className="sm:hidden">Demo</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('create')}
                className="neu-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Decision
              </button>

              {/* Top-Right Corner Direct Google Sign-In & Account Control */}
              {authUser ? (
                <div className="relative" ref={accountMenuRef}>
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((o) => !o)}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    className="neu-btn-amber inline-flex items-center gap-1.5 px-3 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {authUser.photoURL ? (
                      <img
                        src={authUser.photoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-4 h-4 rounded-full bg-black/15 inline-flex items-center justify-center text-[10px] font-semibold">
                        {authUser.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden sm:inline">{authUser.name.split(' ')[0]}</span>
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="neu-glass-popover absolute right-0 top-full mt-2 p-3.5 w-64 max-w-[85vw] rounded-[16px] z-50 space-y-3"
                    >
                      <div className="space-y-0.5 pb-2.5 border-b border-black/10 dark:border-white/10">
                        <div className="mono-label text-[9.5px] opacity-60">
                          ::{authUser.authProvider === 'google' ? 'GOOGLE ACCOUNT' : 'SIGNED IN'}
                        </div>
                        <div className="text-sm font-semibold truncate">{authUser.name}</div>
                        <div className="text-xs opacity-75 truncate">{authUser.email}</div>
                        <div className="mono-label text-[10px] opacity-65 pt-0.5">
                          {authUser.team} · {authUser.access_level}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          onSignOut();
                        }}
                        className="neu-btn w-full h-9 rounded-[10px] mono-label text-[10.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        Sign Out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    disabled={googleBusy}
                    className="neu-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55"
                    title="Direct Google Sign-In"
                  >
                    <GoogleMark className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">{googleBusy ? 'Signing In...' : 'Google'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenSignIn}
                    className="neu-btn-amber inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </button>
                </div>
              )}
            </div>
          </header>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1380px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
