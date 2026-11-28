import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Mountain,
  Pencil,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Snowflake,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { GoogleMark } from '../components/AuthModal';
import { DashboardScrollDeck } from '../components/DashboardScrollDeck';
import { InlineEditableText } from '../components/InlineEditableText';
import type { ThemeMode } from '../components/Layout';
import type { AuthUser, DashboardPayload, Decision, Employee, PageKey } from '../types';

const ALPINE_PLATE_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/4e84f7cd-8250-48e6-8dfa-746b13b73bfb.jpg';
const ALPINE_VIDEO_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/48d4c209-86b6-4b1c-b972-4f57e3dafe89.mp4';
const SPOTLIGHT_PHOTO_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/8097efdf-745f-4a23-8b33-0bed6ee16bc7.jpg';

const CONTOUR_PATHS = [
  'M -10 18 Q 75 6, 155 24 T 370 16',
  'M -10 30 Q 82 18, 165 36 T 370 28',
  'M -10 42 Q 90 29, 174 47 T 370 40',
  'M -10 54 Q 95 42, 184 58 T 370 51',
  'M -10 66 Q 100 54, 194 69 T 370 62',
  'M -10 78 Q 106 66, 204 80 T 370 73',
  'M -10 90 Q 112 78, 212 91 T 370 84',
  'M -10 102 Q 116 90, 218 103 T 370 96',
  'M -10 114 Q 110 104, 215 115 T 370 108',
  'M -10 126 Q 104 116, 210 127 T 370 120',
  'M -10 138 Q 98 128, 205 139 T 370 132',
  'M -10 150 Q 92 140, 200 151 T 370 144',
  'M -10 162 Q 86 152, 195 163 T 370 156',
  'M -10 174 Q 80 164, 188 175 T 370 168',
  'M -10 186 Q 74 176, 182 187 T 370 180',
  'M -10 198 Q 68 188, 176 199 T 370 192',
];

type ChartTabKey = 'teams' | 'cascade' | 'risks' | 'status';

interface DashboardPageProps {
  data: DashboardPayload | null;
  decisions: Decision[];
  selectedDecisionId: string;
  onSelectDecisionId: (decisionId: string) => void;
  employees: Employee[];
  viewer: Employee | null;
  onSelectViewer: (employeeId: string) => void;
  authUser: AuthUser | null;
  onOpenSignIn: () => void;
  onGoogleSignIn: () => void;
  googleBusy: boolean;
  onSignOut: () => void;
  loading: boolean;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  onNavigate: (page: PageKey, decisionId?: string) => void;
  onRunDemo: () => void;
  onResetDemo: () => void;
  onQuickAcknowledge: (notificationId: string) => void;
  onQuickComplete: (notificationId: string) => void;
  refreshTrigger: number;
  demoBusy: boolean;
  heroOverrides: Record<string, string>;
  onSaveHeroOverride: (key: string, value: string) => Promise<void>;
  onResetHeroOverrides: () => Promise<void>;
  onInlineUpdateDecision: (
    id: string,
    payload: {
      title?: string;
      department?: string;
      category?: string;
      priority?: string;
      schedule_shift_days?: number;
    }
  ) => Promise<void>;
}

const GAUGE_ARC_LENGTH = Math.PI * 82; // semicircle radius 82

export function DashboardPage({
  data,
  decisions,
  selectedDecisionId,
  onSelectDecisionId,
  employees,
  viewer,
  onSelectViewer,
  authUser,
  onOpenSignIn,
  onGoogleSignIn,
  googleBusy,
  onSignOut,
  loading,
  theme,
  onSetTheme,
  onNavigate,
  onRunDemo,
  onResetDemo,
  onQuickAcknowledge,
  onQuickComplete,
  refreshTrigger,
  demoBusy,
  heroOverrides,
  onSaveHeroOverride,
  onResetHeroOverrides,
  onInlineUpdateDecision,
}: DashboardPageProps) {
  const isDark = theme === 'dark';

  const [editMode, setEditMode] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [plateError, setPlateError] = useState(false);
  const [spotlightError, setSpotlightError] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [chartTab, setChartTab] = useState<ChartTabKey>('cascade');
  const [hoveredDot, setHoveredDot] = useState<number | null>(null);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [displayReadiness, setDisplayReadiness] = useState(0);

  const roleMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const displayReadinessRef = useRef(0);

  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    []
  );

  // Close popovers & modals cleanly on outside click or Escape
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (roleMenuOpen && roleMenuRef.current && !roleMenuRef.current.contains(target)) {
        setRoleMenuOpen(false);
      }
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (searchFocused && searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRoleMenuOpen(false);
        setAccountMenuOpen(false);
        setSearchFocused(false);
        setBriefModalOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [roleMenuOpen, accountMenuOpen, searchFocused]);

  const activeDecision = useMemo(() => {
    const matched = decisions.find((d) => d.id === selectedDecisionId);
    if (matched) return matched;
    if (decisions.length > 0) return decisions[0];
    return data?.recentDecisions?.[0] ?? null;
  }, [decisions, selectedDecisionId, data]);

  const activeDecisionIdx = useMemo(() => {
    if (!activeDecision || decisions.length === 0) return 0;
    const idx = decisions.findIndex((d) => d.id === activeDecision.id);
    return idx >= 0 ? idx : 0;
  }, [decisions, activeDecision]);

  const cycleDecision = (delta: number) => {
    if (decisions.length === 0) return;
    const nextIdx = (activeDecisionIdx + delta + decisions.length) % decisions.length;
    onSelectDecisionId(decisions[nextIdx].id);
  };

  // Real RippleAI computed metrics
  const kpis = data?.kpis;
  const liveReadinessPct = useMemo(() => {
    if (!kpis || kpis.notificationsSent === 0) return 0;
    return Math.round((kpis.acknowledgedNotifications / kpis.notificationsSent) * 100);
  }, [kpis]);

  const readinessTarget = useMemo(() => {
    const override = heroOverrides['gauge.value'];
    if (override) {
      const parsed = parseInt(override.replace(/[^0-9]/g, ''), 10);
      if (Number.isFinite(parsed)) return Math.max(0, Math.min(100, parsed));
    }
    return liveReadinessPct;
  }, [heroOverrides, liveReadinessPct]);

  // Smooth, non-cancelling readiness counter animation
  useEffect(() => {
    if (loading && !data) return;
    if (reducedMotion) {
      displayReadinessRef.current = readinessTarget;
      setDisplayReadiness(readinessTarget);
      return;
    }

    const from = displayReadinessRef.current;
    const to = readinessTarget;
    if (from === to) return;

    const duration = 700;
    const start = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(from + (to - from) * eased);
      displayReadinessRef.current = nextVal;
      setDisplayReadiness(nextVal);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [readinessTarget, loading, data, reducedMotion]);

  const ov = (key: string, fallback: string) => heroOverrides[key] ?? fallback;
  const hasOverrides = Object.keys(heroOverrides).length > 0;

  const viewerFirst = viewer?.name.split(' ')[0] ?? 'Claire';
  const activeImpactCount =
    activeDecision?.impact_summary?.total ??
    activeDecision?.impact_counts?.total ??
    kpis?.totalActiveImpacts ??
    0;
  const activeDirectCount =
    activeDecision?.impact_summary?.direct ??
    activeDecision?.impact_counts?.direct ??
    kpis?.directImpacts ??
    0;
  const activeIndirectCount =
    activeDecision?.impact_summary?.indirect ??
    activeDecision?.impact_counts?.indirect ??
    kpis?.indirectImpacts ??
    0;

  const shiftDays = activeDecision?.schedule_shift_days ?? 0;
  const shiftFormatted = shiftDays > 0 ? `+${shiftDays}d` : `${shiftDays}d`;
  const displayTitle = activeDecision?.title ?? 'Product launch postponed by 14 days';

  // Live search results across decisions & pending notifications
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchedDecisions: [], matchedActions: [] };
    const matchedDecisions = decisions
      .filter((d) =>
        `${d.id} ${d.title} ${d.department} ${d.category} ${d.status}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
    const matchedActions = (data?.pendingActionItems ?? [])
      .filter((n) =>
        `${n.employee_name} ${n.team} ${n.work_item_title} ${n.message}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
    return { matchedDecisions, matchedActions };
  }, [searchQuery, decisions, data]);

  // Dynamic chart paths & tooltips per tab based on live RippleAI numbers
  const chartSeries = useMemo(() => {
    const teams = data?.teamDistribution ?? [];
    const statusData = data?.notificationStatus ?? [];

    if (chartTab === 'teams') {
      const top = teams.slice(0, 4);
      const maxVal = Math.max(1, ...top.map((t) => t.total));
      return {
        primaryLabel: 'DIRECT',
        secondaryLabel: 'INDIRECT',
        axisLeft: top[0]?.team.slice(0, 5).toUpperCase() ?? 'ENG',
        axisMid: top[Math.min(1, Math.max(0, top.length - 1))]?.team.slice(0, 5).toUpperCase() ?? 'MKT',
        axisRight: `${maxVal} max`,
        solidPath: 'M 14 78 C 46 74, 72 22, 118 26 C 148 28, 174 36, 198 34',
        dottedPath: 'M 198 34 C 232 32, 266 56, 304 62 C 328 66, 344 58, 356 64',
        dots: [
          { cx: 118, cy: 26, tip: top[0] ? `${top[0].team}: ${top[0].total} impacts` : 'Engineering' },
          { cx: 198, cy: 34, tip: top[1] ? `${top[1].team}: ${top[1].total} impacts` : 'Marketing' },
          { cx: 266, cy: 52, tip: top[2] ? `${top[2].team}: ${top[2].total} impacts` : 'Sales' },
          { cx: 332, cy: 62, tip: top[3] ? `${top[3].team}: ${top[3].total} impacts` : 'Support' },
        ],
      };
    }

    if (chartTab === 'risks') {
      const high = kpis?.highPriorityImpacts ?? 0;
      const total = kpis?.totalActiveImpacts ?? 0;
      return {
        primaryLabel: 'HIGH RISK',
        secondaryLabel: 'STANDARD',
        axisLeft: 'Hop 1',
        axisMid: `${high} critical`,
        axisRight: `${total} total`,
        solidPath: 'M 14 80 C 52 72, 92 16, 146 22 C 176 26, 198 28, 212 30',
        dottedPath: 'M 212 30 C 248 36, 286 52, 356 72',
        dots: [
          { cx: 146, cy: 22, tip: `Direct priority wave (${activeDirectCount})` },
          { cx: 212, cy: 30, tip: `High-risk bottlenecks (${high})` },
          { cx: 282, cy: 50, tip: `Secondary dependencies (${activeIndirectCount})` },
          { cx: 344, cy: 68, tip: `Total active exposure (${total})` },
        ],
      };
    }

    if (chartTab === 'status') {
      const done = statusData.find((s) => s.status === 'Completed')?.count ?? kpis?.completedActions ?? 0;
      const pend = kpis?.pendingActions ?? 0;
      const acked = kpis?.acknowledgedNotifications ?? 0;
      return {
        primaryLabel: 'COMPLETED',
        secondaryLabel: 'PENDING',
        axisLeft: '0%',
        axisMid: `${done} done`,
        axisRight: `${pend} open`,
        solidPath: 'M 14 82 C 60 76, 108 42, 176 30 C 194 27, 210 26, 224 26',
        dottedPath: 'M 224 26 C 264 28, 308 44, 356 54',
        dots: [
          { cx: 176, cy: 30, tip: `Acknowledged (${acked})` },
          { cx: 224, cy: 26, tip: `Completed (${done})` },
          { cx: 292, cy: 40, tip: `Pending actions (${pend})` },
          { cx: 348, cy: 52, tip: `Overdue (${kpis?.overdueActions ?? 0})` },
        ],
      };
    }

    return {
      primaryLabel: 'DIRECT',
      secondaryLabel: 'INDIRECT',
      axisLeft: '0 hop',
      axisMid: `${activeDirectCount} direct`,
      axisRight: `${activeImpactCount} ripples`,
      solidPath: 'M 14 82 C 48 80, 74 26, 124 22 C 156 20, 184 24, 212 24',
      dottedPath: 'M 212 24 C 244 26, 274 44, 304 54 C 324 61, 342 66, 356 72',
      dots: [
        { cx: 212, cy: 24, tip: `Hop 1 Direct: ${activeDirectCount} items` },
        { cx: 262, cy: 40, tip: `Hop 2 Downstream cascade` },
        { cx: 308, cy: 56, tip: `Indirect ripples: ${activeIndirectCount} items` },
        { cx: 348, cy: 69, tip: `Total affected: ${activeImpactCount} items` },
      ],
    };
  }, [chartTab, data, kpis, activeDirectCount, activeIndirectCount, activeImpactCount]);

  const featuredPersonas = useMemo(() => {
    const pick = employees.filter((e) =>
      ['EMP-001', 'EMP-002', 'EMP-005', 'EMP-007', 'EMP-008', 'EMP-004', 'EMP-010'].includes(e.id)
    );
    return pick.length > 0 ? pick : employees;
  }, [employees]);

  const handleSaveShiftInline = async (raw: string) => {
    if (!activeDecision) {
      await onSaveHeroOverride('readiness.shift', raw);
      return;
    }
    const match = raw.match(/-?\d+/);
    if (match) {
      const parsed = Number(match[0]);
      if (Number.isFinite(parsed)) {
        await onInlineUpdateDecision(activeDecision.id, { schedule_shift_days: parsed });
        await onSaveHeroOverride('readiness.shift', '');
        return;
      }
    }
    await onSaveHeroOverride('readiness.shift', raw);
  };

  const gaugeRatio = Math.max(0.06, Math.min(1, displayReadiness / 100));
  const gaugeDashOffset = GAUGE_ARC_LENGTH * (1 - gaugeRatio);

  return (
    <div className="relative min-h-screen w-full text-[#22211E] dark:text-[#F3F0E9]">
      {/* Fixed Full-Bleed Alpine Scene Backdrop (Zero clipping on any aspect ratio) */}
      <div
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 20% 20%, #273746 0%, #15181E 55%, #0F1013 100%)'
            : 'linear-gradient(180deg, #5287B5 0%, #8CB5CD 34%, #C9973E 68%, #2E646E 100%)',
        }}
      >
        {!plateError && (
          <img
            src={ALPINE_PLATE_URL}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setPlateError(true)}
            className="absolute inset-0 w-full h-full object-cover select-none"
          />
        )}

        {!reducedMotion && !videoError && (
          <video
            src={ALPINE_VIDEO_URL}
            autoPlay
            muted
            loop
            playsInline
            onCanPlay={() => setVideoReady(true)}
            onLoadedData={() => setVideoReady(true)}
            onError={() => setVideoError(true)}
            className={`absolute top-0 h-full object-cover select-none transition-opacity duration-700 ${
              videoReady ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              width: '111.11%',
              left: '-5.556%',
            }}
          />
        )}

        {/* Measured contrast veil for WCAG legibility + liquid depth */}
        <div
          className={`absolute inset-0 transition-colors duration-300 ${
            isDark
              ? 'bg-gradient-to-b from-[#0E1014]/72 via-[#111216]/52 to-[#0E1014]/86'
              : 'bg-gradient-to-b from-black/28 via-black/8 to-black/20'
          }`}
        />
      </div>

      {/* Responsive Fluid Neumorphic Liquid-Glass Dashboard Grid */}
      <div className="relative z-10 min-h-screen w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col justify-between gap-4">
        {/* TOP ROW: Floating Liquid-Glass Navigation Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 relative z-40 neu-enter">
          {/* Left: Logo Tile + Role Perspective Pill */}
          <div className="flex items-center gap-2 relative" ref={roleMenuRef}>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="neu-btn w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="RippleAI Overview"
              title="RippleAI — One decision. See every ripple."
            >
              <SixSpokeAsterisk className="w-5 h-5" />
            </button>

            <div className="relative">
              <div
                onClick={() => {
                  if (!editMode) setRoleMenuOpen((o) => !o);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !editMode) {
                    e.preventDefault();
                    setRoleMenuOpen((o) => !o);
                  }
                }}
                aria-expanded={roleMenuOpen}
                aria-haspopup="menu"
                className="neu-btn h-10 px-3.5 rounded-[13px] inline-flex items-center gap-2 cursor-pointer select-none"
              >
                <span className="mono-label text-[11px] opacity-55">::</span>
                <InlineEditableText
                  value={ov('user.name', viewer?.name ?? 'Claire Callahan')}
                  editMode={editMode}
                  ariaLabel="Active user name"
                  onSave={(v) => onSaveHeroOverride('user.name', v)}
                  onClickWhenViewing={() => setRoleMenuOpen((o) => !o)}
                  className="text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap"
                />
                <span
                  className="w-2.5 h-2.5 rounded-full border-2 border-[#F59E0B] shrink-0"
                  title={
                    viewer?.access_level === 'admin'
                      ? 'Admin Clearance (Unredacted)'
                      : 'Role-Redacted Perspective'
                  }
                />
              </div>

              {/* Unified Role Perspective Popover (works on BOTH desktop & mobile) */}
              {roleMenuOpen && (
                <div
                  role="menu"
                  className="neu-glass-popover absolute left-0 top-full mt-2 p-3 w-72 max-w-[85vw] rounded-[16px] z-50"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-black/10 dark:border-white/10">
                    <span className="mono-label text-[10px] opacity-70">
                      ::VIEWING PERSPECTIVE
                    </span>
                    <button
                      type="button"
                      onClick={() => setRoleMenuOpen(false)}
                      className="opacity-65 hover:opacity-100 cursor-pointer p-0.5 rounded"
                      aria-label="Close role menu"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1 max-h-60 overflow-y-auto pr-0.5">
                    {featuredPersonas.map((emp) => {
                      const active = emp.id === viewer?.id;
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => {
                            onSelectViewer(emp.id);
                            setRoleMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-[10px] text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${
                            active
                              ? 'neu-btn-amber font-semibold'
                              : 'hover:bg-black/5 dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="truncate">
                            {emp.name}{' '}
                            <span className="opacity-70">· {emp.team}</span>
                          </span>
                          {emp.access_level === 'admin' ? (
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Liquid-Glass Navigation Rail + Edit Mode + Reset + Theme */}
          <div className="flex items-center gap-2 flex-wrap">
            <nav
              aria-label="RippleAI pages"
              className="neu-glass-hero h-10 px-1.5 rounded-[13px] inline-flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  ['decisions', 'Decisions'],
                  ['impact', 'Ripple Map'],
                  ['actions', 'Actions'],
                  ['history', 'History'],
                  ['analytics', 'Analytics'],
                  ['create', '+ Decision'],
                ] as Array<[PageKey, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onNavigate(key, key === 'impact' ? activeDecision?.id : undefined)}
                  className="mono-label text-[10.5px] px-2.5 h-7 rounded-[9px] hover:bg-black/6 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </nav>

            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`h-10 px-3.5 rounded-[13px] inline-flex items-center gap-1.5 mono-label text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer ${
                editMode ? 'neu-btn-amber' : 'neu-btn'
              }`}
              title="Toggle inline editing for all widget labels, metrics, and decision fields"
            >
              <Pencil className="w-3.5 h-3.5" />
              {editMode ? 'Done Editing' : 'Edit'}
            </button>

            {hasOverrides && (
              <button
                type="button"
                onClick={() => void onResetHeroOverrides()}
                className="neu-btn h-10 px-3 rounded-[13px] inline-flex items-center gap-1.5 mono-label text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer"
                title="Reset custom widget text back to live RippleAI values"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSetTheme(isDark ? 'light' : 'dark')}
              className="neu-btn w-10 h-10 rounded-[13px] inline-flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
              title={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
            >
              {isDark ? <Sun className="w-4 h-4 text-[#FBD06A]" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Top-Right Corner Direct Google Sign-In & Account Control */}
            {authUser ? (
              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  aria-expanded={accountMenuOpen}
                  aria-haspopup="menu"
                  className="neu-btn-amber h-10 px-3 rounded-[13px] inline-flex items-center gap-2 mono-label text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-5 h-5 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <span className="w-5 h-5 rounded-full bg-black/15 inline-flex items-center justify-center text-[10px] font-semibold">
                      {authUser.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span>{authUser.name.split(' ')[0]}</span>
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
                  className="neu-btn h-10 px-3.5 rounded-[13px] inline-flex items-center gap-2 mono-label text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55"
                  title="Direct Google Sign-In"
                >
                  <GoogleMark className="w-3.5 h-3.5 shrink-0" />
                  <span>{googleBusy ? 'Signing In...' : 'Google'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSignIn}
                  className="neu-btn-amber h-10 px-4 rounded-[13px] inline-flex items-center gap-1.5 mono-label text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </button>
              </div>
            )}
          </div>
        </header>

        {/* MAIN 12-COLUMN LIQUID-GLASS STAGE */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* LEFT 9 COLUMNS: Hero Title + Chips + Search + Bottom 3 Widgets */}
          <div className="lg:col-span-9 flex flex-col justify-between gap-5">
            {/* Hero Breadcrumb, Giant Decision Title, and Liquid Peach Chips */}
            <section className="pt-2 sm:pt-4 space-y-3 neu-enter" style={{ animationDelay: '60ms' }}>
              <div className="font-mono font-medium text-[12px] sm:text-[12.5px] text-white/95 hero-text-shadow flex flex-wrap items-center gap-x-3.5 gap-y-1">
                <button
                  type="button"
                  onClick={() => onNavigate('decisions')}
                  className="hover:underline underline-offset-4 cursor-pointer"
                >
                  {ov('hero.backLink', 'Back to Decisions')}
                </button>
                <InlineEditableText
                  value={ov(
                    'hero.breadcrumb',
                    `RippleAI / ${activeDecision?.department ?? 'Engineering'} / ${activeDecision?.category ?? 'Launch & Release'} /`
                  )}
                  editMode={editMode}
                  ariaLabel="Breadcrumb path"
                  onSave={(v) => onSaveHeroOverride('hero.breadcrumb', v)}
                  className="opacity-90"
                />
              </div>

              <h1
                className="font-display font-light text-white hero-text-shadow leading-[1.02] tracking-[-0.04em] max-w-4xl"
                style={{ fontSize: 'clamp(2.25rem, 4.4vw, 4.5rem)' }}
              >
                <InlineEditableText
                  value={displayTitle}
                  editMode={editMode}
                  allowWrap
                  ariaLabel="Active decision title"
                  onSave={async (next) => {
                    if (activeDecision && next.length >= 2) {
                      await onInlineUpdateDecision(activeDecision.id, { title: next });
                    }
                  }}
                  inputClassName="!text-[0.55em] !tracking-[-0.02em]"
                />
              </h1>

              {/* Context Chips + Active Decision Switcher */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div className="neu-chip h-9 px-3 rounded-[11px] inline-flex items-center gap-2 mono-label text-[12px] sm:text-[13px]">
                  <span className="w-[18px] h-[18px] rounded-full bg-[#F59E0B] text-white inline-flex items-center justify-center text-[10px] shrink-0">
                    ★
                  </span>
                  <InlineEditableText
                    value={ov(
                      'hero.chip1',
                      `${(activeDecision?.priority ?? 'Critical').toUpperCase()} (${activeImpactCount} IMPACTS)`
                    )}
                    editMode={editMode}
                    ariaLabel="Priority and impacts chip"
                    onSave={(v) => onSaveHeroOverride('hero.chip1', v)}
                    onClickWhenViewing={() => {
                      if (activeDecision) onNavigate('impact', activeDecision.id);
                    }}
                  />
                </div>

                <div className="neu-chip h-9 px-3 rounded-[11px] inline-flex items-center gap-2 mono-label text-[12px] sm:text-[13px]">
                  <Mountain className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <InlineEditableText
                    value={ov(
                      'hero.chip2',
                      `${(activeDecision?.department ?? 'Engineering').toUpperCase()} · ${(activeDecision?.status ?? 'Approved').toUpperCase()}`
                    )}
                    editMode={editMode}
                    ariaLabel="Department and status chip"
                    onSave={(v) => onSaveHeroOverride('hero.chip2', v)}
                    onClickWhenViewing={() => onNavigate('decisions')}
                  />
                </div>

                {decisions.length > 1 && (
                  <div className="neu-glass-hero h-9 px-1.5 rounded-[11px] inline-flex items-center gap-1 mono-label text-[11.5px]">
                    <button
                      type="button"
                      onClick={() => cycleDecision(-1)}
                      className="w-7 h-7 rounded-[8px] inline-flex items-center justify-center hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Previous decision"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="tabular-nums px-1.5 whitespace-nowrap">
                      {activeDecision?.id ?? 'DEC-001'} ({activeDecisionIdx + 1}/{decisions.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => cycleDecision(1)}
                      className="w-7 h-7 rounded-[8px] inline-flex items-center justify-center hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Next decision"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Bottom Widget Area: Search Card + 3-Column Bento Deck */}
            <div className="space-y-4">
              {/* Greeting & Live Search Card */}
              <motion.div
                ref={searchBoxRef}
                initial={reducedMotion ? false : { opacity: 0, x: -36, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 250, damping: 26, delay: 0.08 }}
                className="neu-glass-hero neu-glass-sheen rounded-[18px] p-4 max-w-sm w-full relative z-30"
              >
                <div className="font-display text-[23px] font-normal tracking-[-0.02em] leading-tight">
                  <InlineEditableText
                    value={ov('search.greeting', `Hey, ${viewerFirst}!`)}
                    editMode={editMode}
                    ariaLabel="Greeting heading"
                    onSave={(v) => onSaveHeroOverride('search.greeting', v)}
                  />
                </div>
                <div className="text-[13.5px] opacity-75 leading-snug mt-0.5">
                  <InlineEditableText
                    value={ov(
                      'search.subtitle',
                      `${viewer?.role ?? 'VP of Product Operations'}, ${viewer?.team ?? 'Product'} ˄`
                    )}
                    editMode={editMode}
                    ariaLabel="Role and department subtitle"
                    onSave={(v) => onSaveHeroOverride('search.subtitle', v)}
                    onClickWhenViewing={() => setRoleMenuOpen((o) => !o)}
                  />
                </div>

                <div className="neu-input mt-3 h-10 rounded-[11px] px-3 flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchFocused(true);
                    }}
                    placeholder={ov('search.placeholder', 'SEARCH DECISIONS OR TEAMS')}
                    aria-label="Search decisions, teams, or notifications"
                    className="bg-transparent w-full outline-none mono-label text-[11px] placeholder:opacity-55 text-current"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="opacity-65 hover:opacity-100 cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <Search className="w-4 h-4 opacity-60 shrink-0" />
                  )}
                </div>

                {/* Live Search Popover */}
                {searchFocused && searchQuery.trim().length > 0 && (
                  <div className="neu-glass-popover absolute left-0 right-0 bottom-full mb-2 p-2.5 rounded-[14px] max-h-64 overflow-y-auto z-50">
                    {searchResults.matchedDecisions.length === 0 &&
                    searchResults.matchedActions.length === 0 ? (
                      <div className="text-xs opacity-70 px-2 py-2">
                        No matching RippleAI decisions or pending actions.
                      </div>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {searchResults.matchedDecisions.length > 0 && (
                          <div>
                            <div className="mono-label text-[10px] opacity-60 px-2 pb-1">
                              ::DECISIONS
                            </div>
                            {searchResults.matchedDecisions.map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  onSelectDecisionId(d.id);
                                  setSearchQuery('');
                                  setSearchFocused(false);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-[9px] hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="truncate font-medium">{d.title}</span>
                                <span className="mono-label text-[10px] opacity-65 shrink-0">
                                  {d.id}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        {searchResults.matchedActions.length > 0 && (
                          <div>
                            <div className="mono-label text-[10px] opacity-60 px-2 pb-1">
                              ::PENDING ACTIONS
                            </div>
                            {searchResults.matchedActions.map((n) => (
                              <button
                                key={n.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  onNavigate('actions');
                                  setSearchQuery('');
                                  setSearchFocused(false);
                                }}
                                className="w-full text-left px-2.5 py-1.5 rounded-[9px] hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="truncate">
                                  {n.employee_name}: {n.work_item_title}
                                </span>
                                <span className="mono-label text-[10px] opacity-65 shrink-0">
                                  {n.team}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>

              {/* Bottom 3 Bento Cards: Topology | Spotlight Photo | Cascade Profile */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                {/* Card A: Ripple Topology Contours */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, x: -42, y: 12 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  whileHover={reducedMotion ? undefined : { y: -3 }}
                  transition={{ type: 'spring', stiffness: 240, damping: 25, delay: 0.14 }}
                  className="md:col-span-4 neu-glass-hero neu-glass-sheen rounded-[18px] p-4 min-h-[224px] relative overflow-hidden flex flex-col justify-between"
                >
                  <svg
                    viewBox="0 0 358 215"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    preserveAspectRatio="none"
                  >
                    {CONTOUR_PATHS.map((d, i) => (
                      <path
                        key={i}
                        d={d}
                        fill="none"
                        stroke={isDark ? '#3E414A' : '#BDB7AA'}
                        strokeWidth="1"
                        strokeOpacity={isDark ? '0.65' : '0.7'}
                      />
                    ))}
                    <path
                      d="M 52 162 C 88 156, 102 128, 144 126 C 186 124, 206 96, 238 92 C 266 88, 282 54, 304 58 C 318 60, 326 74, 336 78"
                      fill="none"
                      stroke={isDark ? '#F3F0E9' : '#22211E'}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <g transform="translate(52, 162)">
                      <circle r="13" fill="#7C6CF2" />
                      <path d="M -5 4 L 0 -5 L 5 4 Z" fill="#FFFFFF" />
                    </g>
                    <g transform="translate(304, 58)">
                      <circle r="13" fill="#F59E0B" />
                      <circle r="4.5" fill="#FFFFFF" />
                    </g>
                  </svg>

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <InlineEditableText
                      value={ov('topology.label', '::RIPPLE TOPOLOGY')}
                      editMode={editMode}
                      ariaLabel="Topology card title"
                      onSave={(v) => onSaveHeroOverride('topology.label', v)}
                      className="mono-label text-[11px]"
                    />
                    <InlineEditableText
                      value={ov(
                        'topology.meta',
                        `${activeDirectCount} DIRECT · ${activeIndirectCount} INDIRECT`
                      )}
                      editMode={editMode}
                      ariaLabel="Topology ripple breakdown"
                      onSave={(v) => onSaveHeroOverride('topology.meta', v)}
                      className="mono-label text-[9.5px] opacity-75"
                    />
                  </div>

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="neu-inset mono-label text-[10px] px-2.5 py-1 rounded-[8px]">
                      <InlineEditableText
                        value={ov('topology.origin', activeDecision?.id ?? 'DEC-001')}
                        editMode={editMode}
                        ariaLabel="Origin node caption"
                        onSave={(v) => onSaveHeroOverride('topology.origin', v)}
                      />
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeDecision) onNavigate('impact', activeDecision.id);
                        else onNavigate('impact');
                      }}
                      className="neu-btn mono-label text-[10px] px-2.5 py-1 rounded-[8px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <InlineEditableText
                        value={ov('topology.peak', 'OPEN GRAPH')}
                        editMode={editMode}
                        ariaLabel="Open graph label"
                        onSave={(v) => onSaveHeroOverride('topology.peak', v)}
                      />
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </motion.div>

                {/* Card B: Spotlight Photo & Scenario Brief Trigger */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, y: 36, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  whileHover={reducedMotion ? undefined : { y: -3 }}
                  transition={{ type: 'spring', stiffness: 240, damping: 25, delay: 0.2 }}
                  className="md:col-span-4 neu-glass-hero neu-glass-sheen rounded-[18px] min-h-[224px] relative overflow-hidden"
                  style={{
                    background: 'linear-gradient(135deg, #3D5B69 0%, #9E7B3A 100%)',
                  }}
                >
                  {!spotlightError && (
                    <img
                      src={SPOTLIGHT_PHOTO_URL}
                      alt="Executive decision vantage"
                      referrerPolicy="no-referrer"
                      onError={() => setSpotlightError(true)}
                      className="absolute inset-0 w-full h-full object-cover select-none"
                      style={{ objectPosition: '72% 50%' }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/20 pointer-events-none" />

                  <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-white">
                      <InlineEditableText
                        value={ov('spotlight.label', '::SCENARIO BRIEF')}
                        editMode={editMode}
                        ariaLabel="Spotlight card label"
                        onSave={(v) => onSaveHeroOverride('spotlight.label', v)}
                        className="mono-label text-[10.5px] hero-text-shadow"
                      />
                      <span className="mono-label text-[10px] text-white/85 hero-text-shadow">
                        {activeDecision?.status ?? 'Approved'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setBriefModalOpen(true)}
                        className="play-btn-hover w-10 h-10 rounded-full bg-white/95 text-[#22211E] inline-flex items-center justify-center shrink-0 cursor-pointer shadow-lg"
                        aria-label="Open decision scenario brief and quick actions"
                        title="Preview Decision Scenario & Actions"
                      >
                        <Play className="w-4 h-4 fill-[#22211E] ml-0.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!editMode && activeDecision) onNavigate('impact', activeDecision.id);
                        }}
                        className="neu-btn-amber h-9 px-3 rounded-[11px] inline-flex items-center gap-1.5 text-[13px] font-medium cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <InlineEditableText
                          value={ov(
                            'spotlight.chip',
                            `${kpis?.totalActiveImpacts ?? activeImpactCount} Ripples`
                          )}
                          editMode={editMode}
                          ariaLabel="Spotlight metric chip"
                          onSave={(v) => onSaveHeroOverride('spotlight.chip', v)}
                        />
                      </button>
                    </div>
                  </div>
                </motion.div>

                {/* Card C: Cascade Profile Interactive 4-Tab Chart */}
                <motion.div
                  initial={reducedMotion ? false : { opacity: 0, x: 42, y: 12 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  whileHover={reducedMotion ? undefined : { y: -3 }}
                  transition={{ type: 'spring', stiffness: 240, damping: 25, delay: 0.26 }}
                  className="md:col-span-4 neu-glass-hero neu-glass-sheen rounded-[18px] p-4 min-h-[224px] flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <InlineEditableText
                      value={ov('chart.label', '::CASCADE PROFILE')}
                      editMode={editMode}
                      ariaLabel="Cascade chart label"
                      onSave={(v) => onSaveHeroOverride('chart.label', v)}
                      className="mono-label text-[11px]"
                    />
                    <div className="text-right leading-tight">
                      <div className="mono-label text-[9.5px] opacity-65">
                        {hoveredDot !== null && chartSeries.dots[hoveredDot]
                          ? chartSeries.dots[hoveredDot].tip
                          : ov('chart.legendTitle', 'TOTAL RIPPLES')}
                      </div>
                      <div className="mono-label text-[9.5px] flex items-center justify-end gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F6B733]" />
                          {chartSeries.primaryLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 opacity-65">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#8E897E]" />
                          {chartSeries.secondaryLabel}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Curve SVG */}
                  <div className="flex-1 flex flex-col justify-center min-h-[92px]">
                    <svg viewBox="0 0 368 96" className="w-full h-[82px] overflow-visible">
                      <line
                        x1="10"
                        y1="84"
                        x2="358"
                        y2="84"
                        stroke={isDark ? 'rgba(245,242,235,0.16)' : 'rgba(34,33,30,0.16)'}
                        strokeWidth="1"
                      />
                      <path
                        d={chartSeries.dottedPath}
                        fill="none"
                        stroke={isDark ? '#8C867B' : '#948F84'}
                        strokeWidth="2.2"
                        strokeDasharray="3 5"
                        strokeLinecap="round"
                      />
                      <path
                        d={chartSeries.solidPath}
                        fill="none"
                        stroke={isDark ? '#F3F0E9' : '#22211E'}
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      {chartSeries.dots.map((pt, idx) => (
                        <g
                          key={idx}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredDot(idx)}
                          onMouseLeave={() => setHoveredDot(null)}
                        >
                          <circle cx={pt.cx} cy={pt.cy} r="11" fill="transparent" />
                          <circle
                            cx={pt.cx}
                            cy={pt.cy}
                            r={hoveredDot === idx ? 5.5 : 4}
                            fill="#F6B733"
                            stroke={isDark ? '#181A1F' : '#F4F0E9'}
                            strokeWidth="1.8"
                          />
                        </g>
                      ))}
                    </svg>

                    <div className="flex items-center justify-between mono-label text-[9.5px] opacity-70 tabular-nums">
                      <InlineEditableText
                        value={ov(`chart.${chartTab}.axisLeft`, chartSeries.axisLeft)}
                        editMode={editMode}
                        ariaLabel="Chart left axis label"
                        onSave={(v) => onSaveHeroOverride(`chart.${chartTab}.axisLeft`, v)}
                        showPencilInEditMode={false}
                      />
                      <InlineEditableText
                        value={ov(`chart.${chartTab}.axisMid`, chartSeries.axisMid)}
                        editMode={editMode}
                        ariaLabel="Chart middle axis label"
                        onSave={(v) => onSaveHeroOverride(`chart.${chartTab}.axisMid`, v)}
                        showPencilInEditMode={false}
                      />
                      <InlineEditableText
                        value={ov(`chart.${chartTab}.axisRight`, chartSeries.axisRight)}
                        editMode={editMode}
                        ariaLabel="Chart right axis label"
                        onSave={(v) => onSaveHeroOverride(`chart.${chartTab}.axisRight`, v)}
                        showPencilInEditMode={false}
                      />
                    </div>
                  </div>

                  {/* Recessed Neumorphic 4-Tab Segmented Track */}
                  <div className="neu-inset grid grid-cols-4 gap-1 p-1 rounded-[11px]">
                    {(
                      [
                        { key: 'teams', label: 'TEAMS', icon: null },
                        { key: 'cascade', label: 'CASCADE', icon: Mountain },
                        { key: 'risks', label: 'RISKS', icon: Snowflake },
                        { key: 'status', label: 'STATUS', icon: null },
                      ] as const
                    ).map((tab) => {
                      const active = chartTab === tab.key;
                      const Icon = tab.icon;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => {
                            setChartTab(tab.key);
                            setHoveredDot(null);
                          }}
                          className={`mono-label h-7 rounded-[8px] text-[9.5px] inline-flex items-center justify-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                            active
                              ? 'neu-btn-amber font-semibold'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {Icon && <Icon className="w-2.5 h-2.5 shrink-0" />}
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              </div>
            </div>
          </div>

          {/* RIGHT 3 COLUMNS: Readiness Gauge Card + Decision Info Card */}
          <aside className="lg:col-span-3 flex flex-col gap-4">
            {/* Readiness Gauge Card */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, x: 48, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              whileHover={reducedMotion ? undefined : { y: -3 }}
              transition={{ type: 'spring', stiffness: 240, damping: 25, delay: 0.12 }}
              className="neu-glass-hero neu-glass-sheen rounded-[18px] p-4 flex flex-col justify-between gap-3"
            >
              <InlineEditableText
                value={ov('readiness.label', '::READINESS')}
                editMode={editMode}
                ariaLabel="Readiness card label"
                onSave={(v) => onSaveHeroOverride('readiness.label', v)}
                className="mono-label text-[11px]"
              />

              {/* Recessed Neumorphic Gauge Well */}
              <div className="neu-inset rounded-[14px] p-3.5 flex flex-col items-center justify-between gap-2">
                <div className="neu-btn mono-label text-[10px] px-3 py-1 rounded-full">
                  <InlineEditableText
                    value={ov('readiness.scope', 'ENTIRE ORG')}
                    editMode={editMode}
                    ariaLabel="Readiness gauge scope"
                    onSave={(v) => onSaveHeroOverride('readiness.scope', v)}
                  />
                </div>

                <div className="relative w-full flex flex-col items-center justify-center pt-1">
                  <svg viewBox="0 0 240 132" className="w-full max-w-[232px] overflow-visible">
                    <defs>
                      <linearGradient id="rippleGaugeGrad" x1="0%" y1="50%" x2="100%" y2="50%">
                        <stop offset="0%" stopColor={isDark ? '#3A3D45' : '#DDD6C7'} />
                        <stop offset="52%" stopColor="#F8C44C" />
                        <stop offset="100%" stopColor="#F59E0B" />
                      </linearGradient>
                    </defs>

                    <path
                      d="M 24 114 A 96 96 0 0 1 216 114"
                      fill="none"
                      stroke="url(#rippleGaugeGrad)"
                      strokeWidth="22"
                      strokeLinecap="round"
                    />

                    <circle cx="24" cy="114" r="6" fill="#FFFFFF" />
                    <circle cx="216" cy="114" r="6" fill="#FFFFFF" />

                    <path
                      d="M 38 114 A 82 82 0 0 1 202 114"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeOpacity="0.95"
                      style={{
                        strokeDasharray: GAUGE_ARC_LENGTH,
                        strokeDashoffset: gaugeDashOffset,
                        transition: reducedMotion
                          ? 'none'
                          : 'stroke-dashoffset 700ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    />
                  </svg>

                  <div className="font-display font-light text-[56px] sm:text-[62px] tracking-[-0.04em] leading-none tabular-nums -mt-12">
                    <InlineEditableText
                      value={
                        editMode
                          ? ov('gauge.value', `${displayReadiness}%`)
                          : `${displayReadiness}%`
                      }
                      editMode={editMode}
                      ariaLabel="Readiness percentage"
                      onSave={(v) => onSaveHeroOverride('gauge.value', v)}
                    />
                  </div>
                </div>

                <div className="w-full flex items-center justify-between mono-label text-[10px] tabular-nums pt-1">
                  <span className="opacity-65">
                    <InlineEditableText
                      value={ov('readiness.left', `${kpis?.pendingActions ?? 0} open`)}
                      editMode={editMode}
                      ariaLabel="Pending actions summary"
                      onSave={(v) => onSaveHeroOverride('readiness.left', v)}
                      showPencilInEditMode={false}
                    />
                  </span>
                  <span className="font-sans normal-case tracking-normal text-[12.5px] font-medium">
                    <InlineEditableText
                      value={ov(
                        'readiness.status',
                        (kpis?.overdueActions ?? 0) > 0 ? 'Attention' : 'On Track'
                      )}
                      editMode={editMode}
                      ariaLabel="Readiness status label"
                      onSave={(v) => onSaveHeroOverride('readiness.status', v)}
                      showPencilInEditMode={false}
                    />
                  </span>
                  <span className="opacity-85">
                    <InlineEditableText
                      value={ov('readiness.right', `· ${kpis?.completedActions ?? 0} done`)}
                      editMode={editMode}
                      ariaLabel="Completed actions summary"
                      onSave={(v) => onSaveHeroOverride('readiness.right', v)}
                      showPencilInEditMode={false}
                    />
                  </span>
                </div>
              </div>

              {/* Two Recessed Bottom Tiles: SHIFT & OVERDUE */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="neu-inset rounded-[13px] p-3 flex flex-col justify-between">
                  <div className="mono-label text-[10px] opacity-70 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                    <InlineEditableText
                      value={ov('readiness.tile1Label', 'SHIFT')}
                      editMode={editMode}
                      ariaLabel="First readout label"
                      onSave={(v) => onSaveHeroOverride('readiness.tile1Label', v)}
                      showPencilInEditMode={false}
                    />
                  </div>
                  <div className="font-mono text-[18px] font-medium tabular-nums mt-1">
                    <InlineEditableText
                      value={ov('readiness.shift', shiftFormatted)}
                      editMode={editMode}
                      ariaLabel="Schedule shift days"
                      onSave={handleSaveShiftInline}
                      showPencilInEditMode={false}
                    />
                  </div>
                </div>

                <div className="neu-inset rounded-[13px] p-3 flex flex-col justify-between">
                  <div className="mono-label text-[10px] opacity-70 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#FBD06A] shrink-0" />
                    <InlineEditableText
                      value={ov('readiness.tile2Label', 'OVERDUE')}
                      editMode={editMode}
                      ariaLabel="Second readout label"
                      onSave={(v) => onSaveHeroOverride('readiness.tile2Label', v)}
                      showPencilInEditMode={false}
                    />
                  </div>
                  <div className="font-mono text-[18px] font-medium tabular-nums mt-1">
                    <InlineEditableText
                      value={ov('readiness.overdue', `${kpis?.overdueActions ?? 0} tasks`)}
                      editMode={editMode}
                      ariaLabel="Overdue count"
                      onSave={(v) => onSaveHeroOverride('readiness.overdue', v)}
                      showPencilInEditMode={false}
                    />
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Decision Info 3-Panel Card */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, x: 48, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              whileHover={reducedMotion ? undefined : { y: -3 }}
              transition={{ type: 'spring', stiffness: 240, damping: 25, delay: 0.22 }}
              className="neu-glass-hero neu-glass-sheen rounded-[18px] p-4 flex-1 flex flex-col justify-between gap-3"
            >
              <InlineEditableText
                value={ov('info.label', '::DECISION INFO')}
                editMode={editMode}
                ariaLabel="Decision info card label"
                onSave={(v) => onSaveHeroOverride('info.label', v)}
                className="mono-label text-[11px]"
              />

              <div className="flex-1 flex flex-col justify-between gap-2.5">
                {(
                  [
                    {
                      key: 'metric1',
                      icon: Users,
                      value: ov('info.m1Value', `${kpis?.totalImpactedStakeholders ?? 0} people`),
                      caption: ov('info.m1Caption', 'STAKEHOLDERS'),
                      target: 'actions' as PageKey,
                    },
                    {
                      key: 'metric2',
                      icon: Activity,
                      value: ov(
                        'info.m2Value',
                        `${kpis?.activeDecisions ?? 0} / ${kpis?.totalDecisions ?? decisions.length}`
                      ),
                      caption: ov('info.m2Caption', 'ACTIVE DECISIONS'),
                      target: 'decisions' as PageKey,
                    },
                    {
                      key: 'metric3',
                      icon: AlertTriangle,
                      value: ov('info.m3Value', `${kpis?.highPriorityImpacts ?? 0} critical`),
                      caption: ov('info.m3Caption', 'HIGH-RISK RIPPLES'),
                      target: 'analytics' as PageKey,
                    },
                  ] as const
                ).map((item, idx) => {
                  const Icon = item.icon;
                  const valKey = `info.m${idx + 1}Value`;
                  const capKey = `info.m${idx + 1}Caption`;
                  return (
                    <div
                      key={item.key}
                      onClick={() => {
                        if (!editMode) onNavigate(item.target);
                      }}
                      className={`neu-inset rounded-[14px] px-3.5 py-3.5 flex items-center gap-3.5 transition-all ${
                        editMode ? '' : 'cursor-pointer hover:brightness-[0.98] dark:hover:brightness-110'
                      }`}
                    >
                      <div className="neu-btn w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 text-[#B45309] dark:text-[#FBD06A]">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-display text-[26px] font-normal tracking-[-0.03em] leading-none tabular-nums">
                          <InlineEditableText
                            value={item.value}
                            editMode={editMode}
                            ariaLabel={item.caption}
                            onSave={(v) => onSaveHeroOverride(valKey, v)}
                          />
                        </div>
                        <div className="mono-label text-[10px] opacity-65 mt-1.5">
                          <InlineEditableText
                            value={item.caption}
                            editMode={editMode}
                            ariaLabel={`${item.caption} label`}
                            onSave={(v) => onSaveHeroOverride(capKey, v)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </aside>
        </div>

        {/* Smooth Scroll Cue into the Randomized Movable Live-Details Workspace */}
        <div className="flex items-center justify-center pt-1 pb-1">
          <button
            type="button"
            onClick={() => {
              const target = document.getElementById('ripple-deep-dive');
              target?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
            }}
            className="neu-btn neu-glass-sheen h-9 px-4 rounded-full inline-flex items-center gap-2 mono-label text-[10.5px] cursor-pointer"
          >
            <span>Scroll for Live Ripples, Movable Cards &amp; Side Pop-Ups</span>
            <motion.span
              animate={reducedMotion ? undefined : { y: [0, 3, 0] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              className="inline-flex"
            >
              <ChevronDown className="w-3.5 h-3.5 text-[#F59E0B]" />
            </motion.span>
          </button>
        </div>
      </div>

      {/* Scrollable Below-the-Fold Randomized Movable Liquid-Glass Intelligence Deck */}
      <DashboardScrollDeck
        data={data}
        decisions={decisions}
        activeDecision={activeDecision}
        viewerId={viewer?.id ?? 'EMP-001'}
        refreshTrigger={refreshTrigger}
        reducedMotion={reducedMotion}
        onSelectDecisionId={onSelectDecisionId}
        onNavigate={onNavigate}
        onQuickAcknowledge={onQuickAcknowledge}
        onQuickComplete={onQuickComplete}
      />

      {/* Spotlight Play Button Modal: Active Decision Scenario & Quick Actions */}
      {briefModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setBriefModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Decision scenario brief"
            className="neu-glass-popover w-full max-w-2xl rounded-[22px] p-6 space-y-5 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-black/10 dark:border-white/10">
              <div>
                <div className="mono-label text-[11px] opacity-65">
                  ::SCENARIO BRIEF · {activeDecision?.id ?? 'DEC-001'}
                </div>
                <h2 className="font-display text-2xl font-normal tracking-[-0.02em] mt-1">
                  {activeDecision?.title ?? 'Product launch postponed by 14 days'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBriefModalOpen(false)}
                className="neu-btn w-8 h-8 rounded-[10px] inline-flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Close scenario brief"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeDecision && (
              <p className="text-sm opacity-85 leading-relaxed">{activeDecision.description}</p>
            )}

            {data && data.pendingActionItems.length > 0 && (
              <div className="space-y-2.5">
                <div className="mono-label text-[11px] opacity-65">
                  ::PENDING STAKEHOLDER ACTIONS
                </div>
                <div className="space-y-2">
                  {data.pendingActionItems.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="neu-inset rounded-[13px] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate">
                          {item.employee_name} · {item.team}
                        </div>
                        <div className="text-xs opacity-70 truncate mt-0.5">
                          {item.work_item_title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onQuickAcknowledge(item.id)}
                        className="neu-btn-primary px-3 py-1.5 rounded-[9px] mono-label text-[10px] shrink-0 cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-black/10 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setBriefModalOpen(false);
                  onResetDemo();
                }}
                disabled={demoBusy}
                className="neu-btn px-3.5 py-2 rounded-[11px] mono-label text-[10.5px] cursor-pointer disabled:opacity-50"
              >
                Reset Sample Data
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBriefModalOpen(false);
                    onRunDemo();
                  }}
                  disabled={demoBusy}
                  className="neu-btn-amber px-4 py-2 rounded-[11px] mono-label text-[10.5px] cursor-pointer disabled:opacity-50"
                >
                  Run Launch Scenario
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBriefModalOpen(false);
                    onNavigate('impact', activeDecision?.id);
                  }}
                  className="neu-btn-primary px-4 py-2 rounded-[11px] mono-label text-[10.5px] cursor-pointer"
                >
                  Open Ripple Map
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SixSpokeAsterisk({
  className = '',
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <line x1="12" y1="3" x2="12" y2="21" />
      <line x1="4.2" y1="7.5" x2="19.8" y2="16.5" />
      <line x1="19.8" y1="7.5" x2="4.2" y2="16.5" />
    </svg>
  );
}
