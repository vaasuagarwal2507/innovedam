import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  GitBranch,
  GripVertical,
  Layers,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  AnalyticsPayload,
  DashboardPayload,
  Decision,
  ImpactAnalysisPayload,
  ImpactRecord,
  NotificationItem,
  PageKey,
} from '../types';

type CardId =
  | 'impact-cascade'
  | 'team-exposure'
  | 'action-queue'
  | 'stakeholder-matrix'
  | 'decision-portfolio'
  | 'activity-stream';

type EntranceDir = 'left' | 'right' | 'bottom';

interface DeckCardConfig {
  id: CardId;
  span: string;
  dir: EntranceDir;
  delay: number;
}

type SideDrawerState =
  | { kind: 'impact'; item: ImpactRecord }
  | { kind: 'notification'; item: NotificationItem }
  | { kind: 'team'; team: string; direct: number; indirect: number; total: number }
  | { kind: 'decision'; item: Decision }
  | null;

interface DashboardScrollDeckProps {
  data: DashboardPayload | null;
  decisions: Decision[];
  activeDecision: Decision | null;
  viewerId: string;
  refreshTrigger: number;
  reducedMotion: boolean;
  onSelectDecisionId: (id: string) => void;
  onNavigate: (page: PageKey, decisionId?: string) => void;
  onQuickAcknowledge: (notificationId: string) => void;
  onQuickComplete: (notificationId: string) => void;
}

const ASYMMETRIC_SPANS: Array<[string, string]> = [
  ['lg:col-span-7', 'lg:col-span-5'],
  ['lg:col-span-5', 'lg:col-span-7'],
  ['lg:col-span-8', 'lg:col-span-4'],
  ['lg:col-span-4', 'lg:col-span-8'],
  ['lg:col-span-6', 'lg:col-span-6'],
];

const DIRECTIONS: EntranceDir[] = ['left', 'right', 'bottom'];

function buildRandomizedDeck(seedIds?: CardId[]): DeckCardConfig[] {
  const base: CardId[] = seedIds
    ? [...seedIds]
    : [
        'impact-cascade',
        'team-exposure',
        'action-queue',
        'stakeholder-matrix',
        'decision-portfolio',
        'activity-stream',
      ];

  // Fisher-Yates shuffle for organic randomized structure
  for (let i = base.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }

  const out: DeckCardConfig[] = [];
  for (let i = 0; i < base.length; i += 2) {
    const pair = ASYMMETRIC_SPANS[Math.floor(Math.random() * ASYMMETRIC_SPANS.length)];
    const dirA: EntranceDir = i % 4 === 0 ? 'left' : DIRECTIONS[Math.floor(Math.random() * 2)];
    const dirB: EntranceDir = dirA === 'left' ? 'right' : 'left';

    out.push({
      id: base[i],
      span: pair[0],
      dir: dirA,
      delay: 0.04 + (i % 3) * 0.05,
    });
    if (base[i + 1]) {
      out.push({
        id: base[i + 1],
        span: pair[1],
        dir: i === base.length - 2 ? 'bottom' : dirB,
        delay: 0.08 + ((i + 1) % 3) * 0.05,
      });
    }
  }
  return out;
}

function getInitialMotion(dir: EntranceDir, reduced: boolean) {
  if (reduced) return { opacity: 1, x: 0, y: 0, scale: 1 };
  if (dir === 'left') return { opacity: 0, x: -64, y: 12, scale: 0.96 };
  if (dir === 'right') return { opacity: 0, x: 64, y: 12, scale: 0.96 };
  return { opacity: 0, x: 0, y: 44, scale: 0.96 };
}

function formatTimeAgo(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function DashboardScrollDeck({
  data,
  decisions,
  activeDecision,
  viewerId,
  refreshTrigger,
  reducedMotion,
  onSelectDecisionId,
  onNavigate,
  onQuickAcknowledge,
  onQuickComplete,
}: DashboardScrollDeckProps) {
  const [deck, setDeck] = useState<DeckCardConfig[]>(() => buildRandomizedDeck());
  const [draggedId, setDraggedId] = useState<CardId | null>(null);
  const [dragOverId, setDragOverId] = useState<CardId | null>(null);

  const [impactData, setImpactData] = useState<ImpactAnalysisPayload | null>(null);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [impactFilter, setImpactFilter] = useState<'all' | 'direct' | 'indirect'>('all');

  const [drawer, setDrawer] = useState<SideDrawerState>(null);
  const [popupEnabled, setPopupEnabled] = useState(true);
  const [popupVisible, setPopupVisible] = useState(false);
  const [popupIndex, setPopupIndex] = useState(0);

  // Fetch deep-dive impact & analytics data safely with stale-request cancellation
  const loadDeepData = useCallback(
    (decisionId: string | undefined) => {
      let active = true;
      setDetailLoading(true);
      setDetailError(null);

      const tasks: [Promise<ImpactAnalysisPayload | null>, Promise<AnalyticsPayload | null>] = [
        decisionId ? api.getImpactAnalysis(decisionId).catch(() => null) : Promise.resolve(null),
        api.getAnalytics().catch(() => null),
      ];

      Promise.all(tasks)
        .then(([impRes, anRes]) => {
          if (!active) return;
          setImpactData(impRes);
          setAnalyticsData(anRes);
          if (!impRes && !anRes) {
            setDetailError('Live ripple details could not be loaded. Click retry to refresh.');
          }
        })
        .finally(() => {
          if (active) setDetailLoading(false);
        });

      return () => {
        active = false;
      };
    },
    []
  );

  useEffect(() => {
    return loadDeepData(activeDecision?.id);
  }, [activeDecision?.id, viewerId, refreshTrigger, loadDeepData]);

  // Escape closes Side Drawer cleanly
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  // Show side-appearing floating Ripple Spotlight card once user scrolls past hero fold
  const spotlightPool = useMemo(() => {
    const items: Array<{
      id: string;
      badge: string;
      title: string;
      subtitle: string;
      meta: string;
      drawerPayload: SideDrawerState;
    }> = [];

    for (const imp of impactData?.impacts ?? []) {
      items.push({
        id: `imp-${imp.id}`,
        badge: `${imp.impact_type.toUpperCase()} · HOP ${imp.hop_distance}`,
        title: imp.work_item_title,
        subtitle: `${imp.team} · ${imp.employee_name}`,
        meta: `${imp.old_due_date} → ${imp.new_due_date} · ${imp.risk_level} risk`,
        drawerPayload: { kind: 'impact', item: imp },
      });
    }

    for (const notif of data?.pendingActionItems ?? []) {
      items.push({
        id: `not-${notif.id}`,
        badge: `PENDING ACTION · ${notif.team.toUpperCase()}`,
        title: notif.work_item_title,
        subtitle: `${notif.employee_name} (${notif.priority})`,
        meta: `Due ${notif.deadline} · ${notif.action_status}`,
        drawerPayload: { kind: 'notification', item: notif },
      });
    }

    return items;
  }, [impactData, data]);

  useEffect(() => {
    const onScroll = () => {
      if (!popupEnabled || spotlightPool.length === 0) return;
      if (window.scrollY > 260) {
        setPopupVisible(true);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [popupEnabled, spotlightPool.length]);

  useEffect(() => {
    if (!popupEnabled || !popupVisible || spotlightPool.length <= 1 || reducedMotion) return;
    const timer = window.setInterval(() => {
      setPopupIndex((prev) => {
        const next = Math.floor(Math.random() * spotlightPool.length);
        return next === prev ? (prev + 1) % spotlightPool.length : next;
      });
    }, 8500);
    return () => window.clearInterval(timer);
  }, [popupEnabled, popupVisible, spotlightPool.length, reducedMotion]);

  const activeSpotlight =
    spotlightPool.length > 0 ? spotlightPool[popupIndex % spotlightPool.length] : null;

  // Shuffle organic randomized asymmetric layout
  const handleShuffle = () => {
    setDeck((prev) => buildRandomizedDeck(prev.map((c) => c.id)));
  };

  // Drag-and-drop swap between movable cards
  const swapCards = (sourceId: CardId, targetId: CardId) => {
    if (sourceId === targetId) return;
    setDeck((prev) => {
      const next = [...prev];
      const srcIdx = next.findIndex((c) => c.id === sourceId);
      const tgtIdx = next.findIndex((c) => c.id === targetId);
      if (srcIdx === -1 || tgtIdx === -1) return prev;
      const srcCard = next[srcIdx];
      const tgtCard = next[tgtIdx];
      // Swap card contents while preserving each slot's balanced grid span
      next[srcIdx] = { ...tgtCard, span: srcCard.span };
      next[tgtIdx] = { ...srcCard, span: tgtCard.span };
      return next;
    });
  };

  const nudgeCard = (id: CardId, delta: -1 | 1) => {
    setDeck((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx === -1) return prev;
      const targetIdx = (idx + delta + prev.length) % prev.length;
      const next = [...prev];
      const a = next[idx];
      const b = next[targetIdx];
      next[idx] = { ...b, span: a.span };
      next[targetIdx] = { ...a, span: b.span };
      return next;
    });
  };

  const filteredImpacts = useMemo(() => {
    const list = impactData?.impacts ?? [];
    if (impactFilter === 'direct') return list.filter((i) => i.impact_type === 'Direct');
    if (impactFilter === 'indirect') return list.filter((i) => i.impact_type === 'Indirect');
    return list;
  }, [impactData, impactFilter]);

  const teamDistribution = data?.teamDistribution ?? [];
  const maxTeamHits = Math.max(1, ...teamDistribution.map((t) => t.total));
  const pendingActions = data?.pendingActionItems ?? [];
  const recentActivity = data?.recentActivity ?? [];
  const affectedEmployees = impactData?.affectedEmployees ?? [];
  const bottlenecks = analyticsData?.bottlenecks ?? [];

  const renderCardBody = (id: CardId) => {
    switch (id) {
      case 'impact-cascade':
        return (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">
                  ::ACTIVE RIPPLE BREAKDOWN · {activeDecision?.id ?? 'DEC-001'}
                </div>
                <h3 className="font-display text-lg font-medium mt-0.5">
                  Cascading Work Items ({filteredImpacts.length})
                </h3>
              </div>

              <div className="flex items-center gap-1 p-1 neu-inset rounded-[10px]">
                {(
                  [
                    ['all', `All (${impactData?.impacts.length ?? 0})`],
                    ['direct', `Direct (${impactData?.summary.directCount ?? 0})`],
                    ['indirect', `Indirect (${impactData?.summary.indirectCount ?? 0})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setImpactFilter(key)}
                    className={`px-2.5 py-1 rounded-[7px] text-[11px] font-medium transition-all cursor-pointer whitespace-nowrap ${
                      impactFilter === key ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {detailLoading && !impactData ? (
              <div className="space-y-2.5 py-4">
                {[1, 2, 3].map((k) => (
                  <div key={k} className="h-14 rounded-[12px] neu-inset animate-pulse" />
                ))}
              </div>
            ) : filteredImpacts.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-70">
                No active ripple records for this filter. Approve draft decisions or switch filter.
              </div>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {filteredImpacts.map((imp) => (
                  <button
                    key={imp.id}
                    type="button"
                    onClick={() => setDrawer({ kind: 'impact', item: imp })}
                    className="w-full text-left neu-inset rounded-[13px] p-3 hover:brightness-[0.98] dark:hover:brightness-110 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer group"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums">
                        <span
                          className={
                            imp.impact_type === 'Direct'
                              ? 'text-[#B45309] dark:text-[#FBD06A] font-semibold'
                              : 'text-[#5B4CE0] dark:text-[#A598FF] font-semibold'
                          }
                        >
                          {imp.impact_type} · Hop {imp.hop_distance}
                        </span>
                        <span className="opacity-35">·</span>
                        <span className="opacity-70">{imp.team}</span>
                        <span className="opacity-35">·</span>
                        <span className="opacity-70">{imp.employee_name}</span>
                      </div>
                      <div className="text-sm font-medium truncate group-hover:text-[#9A6500] dark:group-hover:text-[#FBD06A] transition-colors">
                        {imp.work_item_title}
                      </div>
                      <div className="text-xs opacity-70 line-clamp-1">{imp.recommended_action}</div>
                    </div>

                    <div className="text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between gap-1 font-mono text-[11px] tabular-nums">
                      <span
                        className={
                          imp.risk_level === 'Critical'
                            ? 'text-red-700 dark:text-red-400 font-semibold'
                            : imp.risk_level === 'High'
                              ? 'text-amber-700 dark:text-[#FBD06A] font-medium'
                              : 'opacity-70'
                        }
                      >
                        {imp.risk_level} risk
                      </span>
                      <span className="opacity-75">
                        {(imp.old_due_date ?? '—').slice(5)} → {(imp.new_due_date ?? '—').slice(5)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        );

      case 'team-exposure':
        return (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">::CROSS-TEAM EXPOSURE</div>
                <h3 className="font-display text-lg font-medium mt-0.5">
                  Department Ripple Intensity
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="neu-btn px-2.5 py-1 rounded-[9px] mono-label text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                Analytics <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2.5">
              {teamDistribution.length === 0 ? (
                <div className="py-6 text-center text-xs opacity-65">No department exposure yet.</div>
              ) : (
                teamDistribution.map((row) => {
                  const directPct = Math.round((row.direct / maxTeamHits) * 100);
                  const indirectPct = Math.round((row.indirect / maxTeamHits) * 100);
                  return (
                    <button
                      key={row.team}
                      type="button"
                      onClick={() =>
                        setDrawer({
                          kind: 'team',
                          team: row.team,
                          direct: row.direct,
                          indirect: row.indirect,
                          total: row.total,
                        })
                      }
                      className="w-full text-left neu-inset rounded-[12px] p-2.5 hover:brightness-[0.98] dark:hover:brightness-110 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium">{row.team}</span>
                        <span className="font-mono text-[11px] opacity-75 tabular-nums">
                          {row.direct} direct · {row.indirect} indirect ({row.total})
                        </span>
                      </div>
                      <div className="h-2.5 w-full bg-black/8 dark:bg-white/8 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-gradient-to-r from-[#F59E0B] to-[#FBD06A] transition-all duration-500"
                          style={{ width: `${directPct}%` }}
                        />
                        <div
                          className="h-full bg-gradient-to-r from-[#7C6CF2] to-[#A598FF] transition-all duration-500"
                          style={{ width: `${indirectPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {bottlenecks.length > 0 && (
              <div className="pt-3 border-t border-black/8 dark:border-white/8 space-y-1.5">
                <div className="mono-label text-[10px] opacity-65">::TOP BOTTLENECK NODES</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {bottlenecks.slice(0, 2).map((b) => (
                    <div key={b.id} className="neu-inset rounded-[11px] px-3 py-2 text-xs">
                      <div className="font-medium truncate">{b.title}</div>
                      <div className="font-mono text-[10.5px] opacity-70 tabular-nums mt-0.5">
                        {b.team} · {b.downstreamDependencies} edges · {b.activeImpactHits} hits
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        );

      case 'action-queue':
        return (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">::LIVE ACTION QUEUE</div>
                <h3 className="font-display text-lg font-medium mt-0.5">
                  Pending Stakeholder Actions ({pendingActions.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('actions')}
                className="neu-btn px-2.5 py-1 rounded-[9px] mono-label text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                All Actions <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            {pendingActions.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-70">
                All stakeholder notifications have been acknowledged and completed.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {pendingActions.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setDrawer({ kind: 'notification', item })}
                    className="neu-inset rounded-[13px] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer hover:brightness-[0.98] dark:hover:brightness-110 transition-all"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono opacity-75 tabular-nums">
                        <span className="font-semibold opacity-100">{item.employee_name}</span>
                        <span>·</span>
                        <span>{item.team}</span>
                        <span>·</span>
                        <span>Due {item.deadline}</span>
                        {item.is_redacted && (
                          <Lock className="w-3 h-3 text-[#D97706] dark:text-[#FBD06A]" />
                        )}
                      </div>
                      <div className="text-xs font-medium truncate">{item.work_item_title}</div>
                      <div className="text-[11.5px] opacity-75 line-clamp-1">{item.message}</div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.ack_status === 'Unread' && (
                        <button
                          type="button"
                          onClick={() => onQuickAcknowledge(item.id)}
                          className="neu-btn px-2.5 py-1.5 rounded-[8px] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                        >
                          Ack
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onQuickComplete(item.id)}
                        className="neu-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Done
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        );

      case 'stakeholder-matrix':
        return (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">
                  ::AFFECTED PEOPLE · {activeDecision?.id ?? 'ORG'}
                </div>
                <h3 className="font-display text-lg font-medium mt-0.5">
                  Stakeholder Roster ({affectedEmployees.length})
                </h3>
              </div>
              <Users className="w-4 h-4 opacity-55" />
            </div>

            {affectedEmployees.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-65">
                Select an approved decision to see impacted owners.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {affectedEmployees.map((emp) => (
                  <button
                    key={emp.id}
                    type="button"
                    onClick={() => {
                      const firstMatch = impactData?.impacts.find(
                        (i) => i.employee_id === emp.id
                      );
                      if (firstMatch) {
                        setDrawer({ kind: 'impact', item: firstMatch });
                      }
                    }}
                    className="neu-inset rounded-[13px] p-3 text-left hover:brightness-[0.98] dark:hover:brightness-110 transition-all cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{emp.name}</span>
                      <span
                        className={`mono-label text-[9.5px] shrink-0 ${
                          emp.highestImpactType === 'Direct'
                            ? 'text-[#B45309] dark:text-[#FBD06A]'
                            : 'text-[#5B4CE0] dark:text-[#A598FF]'
                        }`}
                      >
                        {emp.highestImpactType}
                      </span>
                    </div>
                    <div className="text-[11px] opacity-70 truncate">
                      {emp.team} · {emp.role}
                    </div>
                    <div className="font-mono text-[10.5px] opacity-65 tabular-nums">
                      {emp.impactCount} impacted task(s)
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        );

      case 'decision-portfolio':
        return (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">::DECISION REGISTRY</div>
                <h3 className="font-display text-lg font-medium mt-0.5">
                  Tracked Decisions ({decisions.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('decisions')}
                className="neu-btn px-2.5 py-1 rounded-[9px] mono-label text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                Manage <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {decisions.map((dec) => {
                const isSelected = dec.id === activeDecision?.id;
                const shiftStr =
                  dec.schedule_shift_days > 0
                    ? `+${dec.schedule_shift_days}d`
                    : `${dec.schedule_shift_days}d`;
                return (
                  <div
                    key={dec.id}
                    onClick={() => setDrawer({ kind: 'decision', item: dec })}
                    className={`rounded-[13px] p-3 transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'neu-chip !border-[#F59E0B]/70'
                        : 'neu-inset hover:brightness-[0.98] dark:hover:brightness-110'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono opacity-75 tabular-nums">
                        <span>{dec.id}</span>
                        <span>·</span>
                        <span>v{dec.version}</span>
                        <span>·</span>
                        <span>{dec.status}</span>
                        <span>·</span>
                        <span>Shift {shiftStr}</span>
                      </div>
                      <div className="text-xs font-medium truncate mt-0.5">{dec.title}</div>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!isSelected && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDecisionId(dec.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="neu-btn px-2.5 py-1 rounded-[8px] mono-label text-[9.5px] cursor-pointer"
                        >
                          Focus
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('impact', dec.id)}
                        className="neu-btn-primary px-2.5 py-1 rounded-[8px] mono-label text-[9.5px] cursor-pointer"
                      >
                        Map
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        );

      case 'activity-stream':
        return (
          <>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
              <div>
                <div className="mono-label text-[10.5px] opacity-65">::AUDIT & PROPAGATION LOG</div>
                <h3 className="font-display text-lg font-medium mt-0.5">
                  Live Organizational Feed
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="neu-btn px-2.5 py-1 rounded-[9px] mono-label text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                History <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>

            {recentActivity.length === 0 ? (
              <div className="py-8 text-center text-xs opacity-65">No activity recorded yet.</div>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {recentActivity.slice(0, 8).map((act) => (
                  <div
                    key={act.id}
                    className="neu-inset rounded-[12px] p-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 font-mono text-[10.5px] opacity-70">
                        <span className="font-semibold opacity-100">{act.actor_name}</span>
                        {act.decision_id && (
                          <button
                            type="button"
                            onClick={() => onNavigate('impact', act.decision_id ?? undefined)}
                            className="text-[#9A6500] dark:text-[#FBD06A] hover:underline cursor-pointer"
                          >
                            {act.decision_id}
                          </button>
                        )}
                      </div>
                      <p className="opacity-85 leading-relaxed">{act.summary}</p>
                    </div>
                    <span className="font-mono text-[10px] opacity-60 whitespace-nowrap shrink-0 tabular-nums">
                      {formatTimeAgo(act.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        );
    }
  };

  return (
    <section
      id="ripple-deep-dive"
      className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-4 pb-20 space-y-5"
    >
      {/* Floating Neumorphic Liquid-Glass Deck Control Ribbon */}
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ type: 'spring', stiffness: 240, damping: 26 }}
        className="neu-glass-hero neu-glass-sheen rounded-[20px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
      >
        <div className="space-y-0.5">
          <div className="mono-label text-[10.5px] opacity-70 flex items-center gap-2">
            <span>::LIVE INTELLIGENCE WORKSPACE</span>
            <span className="opacity-40">·</span>
            <span>DRAG CARDS TO REORDER OR SHUFFLE LAYOUT</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums pt-0.5">
            <span>
              <strong className="text-[#B45309] dark:text-[#FBD06A]">
                {impactData?.summary.directCount ?? data?.kpis.directImpacts ?? 0}
              </strong>{' '}
              direct ripples
            </span>
            <span>
              <strong className="text-[#5B4CE0] dark:text-[#A598FF]">
                {impactData?.summary.indirectCount ?? data?.kpis.indirectImpacts ?? 0}
              </strong>{' '}
              indirect cascades
            </span>
            <span>
              <strong>{impactData?.summary.maxHopDepth ?? 2}</strong> max hop depth
            </span>
            <span>
              <strong>{data?.kpis.pendingActions ?? 0}</strong> open actions
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleShuffle}
            className="neu-btn-amber px-3.5 py-2 rounded-[11px] mono-label text-[10.5px] inline-flex items-center gap-1.5 cursor-pointer"
            title="Randomize card arrangement and asymmetric column structure"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Shuffle Structure
          </button>

          <button
            type="button"
            onClick={() => {
              if (!popupEnabled) {
                setPopupEnabled(true);
                setPopupVisible(true);
              } else {
                setPopupVisible((v) => !v);
              }
            }}
            className="neu-btn px-3.5 py-2 rounded-[11px] mono-label text-[10.5px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
            {popupVisible ? 'Hide Side Pop-Up' : 'Side Pop-Up'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('impact', activeDecision?.id)}
            className="neu-btn-primary px-3.5 py-2 rounded-[11px] mono-label text-[10.5px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <GitBranch className="w-3.5 h-3.5" />
            Full Ripple Graph
          </button>
        </div>
      </motion.div>

      {detailError && (
        <div className="neu-glass rounded-[16px] p-4 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300 border !border-red-400/50">
          <span>{detailError}</span>
          <button
            type="button"
            onClick={() => loadDeepData(activeDecision?.id)}
            className="neu-btn px-3 py-1.5 rounded-[9px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Movable, Randomized Asymmetric Liquid-Glass Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {deck.map((card) => {
          const isBeingDragged = draggedId === card.id;
          const isDropTarget = dragOverId === card.id && draggedId !== card.id;

          return (
            <motion.article
              key={card.id}
              layout={!reducedMotion}
              initial={getInitialMotion(card.dir, reducedMotion)}
              whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{
                layout: { type: 'spring', stiffness: 230, damping: 26 },
                duration: 0.55,
                delay: reducedMotion ? 0 : card.delay,
                ease: [0.16, 1, 0.3, 1],
              }}
              whileHover={reducedMotion ? undefined : { y: -3 }}
              className={`${card.span} neu-glass-hero neu-glass-sheen rounded-[22px] relative ${
                isBeingDragged ? 'opacity-65 scale-[0.98]' : ''
              } ${isDropTarget ? 'neu-drag-over' : ''}`}
            >
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', card.id);
                  setDraggedId(card.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverId !== card.id) setDragOverId(card.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === card.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const src = (e.dataTransfer.getData('text/plain') as CardId) || draggedId;
                  if (src) swapCards(src, card.id);
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className="h-full p-5 flex flex-col justify-between gap-3.5"
              >
                {/* Tactile Drag & Reorder Handle Strip */}
                <div className="flex items-center justify-between gap-2 -mt-1 -mb-1">
                  <span
                    className="inline-flex items-center gap-1 text-[10px] mono-label opacity-50 cursor-grab active:cursor-grabbing select-none"
                    title="Drag this card onto another card to swap positions"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                    MOVABLE
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => nudgeCard(card.id, -1)}
                      className="neu-btn w-6 h-6 rounded-[7px] text-[10px] font-mono inline-flex items-center justify-center cursor-pointer"
                      aria-label="Move card earlier"
                      title="Move card earlier"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => nudgeCard(card.id, 1)}
                      className="neu-btn w-6 h-6 rounded-[7px] text-[10px] font-mono inline-flex items-center justify-center cursor-pointer"
                      aria-label="Move card later"
                      title="Move card later"
                    >
                      ↓
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex flex-col justify-between gap-3">
                  {renderCardBody(card.id)}
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>

      {/* Side-Appearing Floating Liquid-Glass Live Ripple Pop-Up Card */}
      <AnimatePresence>
        {popupVisible && activeSpotlight && !drawer && (
          <motion.aside
            key={activeSpotlight.id}
            initial={reducedMotion ? { opacity: 0 } : { x: 120, opacity: 0, scale: 0.94 }}
            animate={{ x: 0, opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { x: 120, opacity: 0, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="fixed right-4 bottom-5 z-40 w-[330px] max-w-[calc(100vw-2rem)] neu-glass-popover neu-glass-sheen rounded-[18px] p-4 space-y-2.5"
            aria-label="Live ripple spotlight"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="mono-label text-[10px] text-[#B45309] dark:text-[#FBD06A] truncate">
                ::{activeSpotlight.badge}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setPopupEnabled((p) => !p)}
                  className="neu-btn w-6 h-6 rounded-[7px] inline-flex items-center justify-center cursor-pointer"
                  aria-label={popupEnabled ? 'Pause cycling spotlight' : 'Resume cycling spotlight'}
                  title={popupEnabled ? 'Pause auto-cycle' : 'Resume auto-cycle'}
                >
                  {popupEnabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopupVisible(false);
                    setPopupEnabled(false);
                  }}
                  className="neu-btn w-6 h-6 rounded-[7px] inline-flex items-center justify-center cursor-pointer"
                  aria-label="Dismiss side spotlight"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="font-display text-sm font-medium leading-snug line-clamp-2">
                {activeSpotlight.title}
              </div>
              <div className="text-xs opacity-75">{activeSpotlight.subtitle}</div>
              <div className="font-mono text-[10.5px] opacity-65 tabular-nums pt-0.5">
                {activeSpotlight.meta}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPopupIndex((i) => (i + 1) % Math.max(1, spotlightPool.length))}
                className="neu-btn px-2.5 py-1.5 rounded-[9px] mono-label text-[10px] cursor-pointer"
              >
                Next Ripple
              </button>
              <button
                type="button"
                onClick={() => setDrawer(activeSpotlight.drawerPayload)}
                className="neu-btn-amber px-3 py-1.5 rounded-[9px] mono-label text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                Inspect Details
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Slide-In Liquid-Glass Side Detail Drawer */}
      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-50 flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDrawer(null)}
              className="fixed inset-0 bg-black/40 backdrop-blur-xs"
              aria-hidden="true"
            />

            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Ripple detail drawer"
              initial={reducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.6 }}
              animate={{ x: 0, opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.4 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="relative z-10 w-full max-w-md h-full p-3 sm:p-4"
            >
              <div className="neu-glass-popover neu-glass-sheen h-full rounded-[22px] p-5 overflow-y-auto flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-black/10 dark:border-white/10">
                    <div>
                      <div className="mono-label text-[10.5px] opacity-65">
                        {drawer.kind === 'impact' &&
                          `::IMPACT DETAIL · ${drawer.item.work_item_id}`}
                        {drawer.kind === 'notification' &&
                          `::STAKEHOLDER ACTION · ${drawer.item.id}`}
                        {drawer.kind === 'team' && `::TEAM EXPOSURE · ${drawer.team.toUpperCase()}`}
                        {drawer.kind === 'decision' && `::DECISION RECORD · ${drawer.item.id}`}
                      </div>
                      <h3 className="font-display text-xl font-medium mt-1 leading-snug">
                        {drawer.kind === 'impact' && drawer.item.work_item_title}
                        {drawer.kind === 'notification' && drawer.item.work_item_title}
                        {drawer.kind === 'team' && `${drawer.team} Department`}
                        {drawer.kind === 'decision' && drawer.item.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDrawer(null)}
                      className="neu-btn w-8 h-8 rounded-[10px] inline-flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Close detail drawer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Drawer Body by Kind */}
                  {drawer.kind === 'impact' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="neu-inset rounded-[12px] p-3">
                          <div className="mono-label text-[9.5px] opacity-60">OWNER</div>
                          <div className="font-medium mt-1">{drawer.item.employee_name}</div>
                          <div className="opacity-70">{drawer.item.employee_role}</div>
                        </div>
                        <div className="neu-inset rounded-[12px] p-3">
                          <div className="mono-label text-[9.5px] opacity-60">TIER & RISK</div>
                          <div className="font-medium mt-1">
                            {drawer.item.impact_type} (Hop {drawer.item.hop_distance})
                          </div>
                          <div className="text-[#B45309] dark:text-[#FBD06A] font-semibold">
                            {drawer.item.risk_level} Risk
                          </div>
                        </div>
                      </div>

                      <div className="neu-inset rounded-[12px] p-3 space-y-1">
                        <div className="mono-label text-[9.5px] opacity-60">SCHEDULE & PRIORITY</div>
                        <div className="font-mono tabular-nums">
                          {drawer.item.old_due_date} →{' '}
                          <span className="font-semibold text-[#B45309] dark:text-[#FBD06A]">
                            {drawer.item.new_due_date}
                          </span>
                        </div>
                        <div className="opacity-75">
                          Priority: {drawer.item.old_priority} → {drawer.item.new_priority}
                        </div>
                      </div>

                      <div>
                        <div className="mono-label text-[10px] opacity-60 mb-1.5">
                          ::DEPENDENCY CHAIN
                        </div>
                        <ol className="space-y-1.5">
                          {(drawer.item.dependency_chain_labels ?? []).map((step, i) => (
                            <li key={i} className="neu-inset rounded-[10px] px-3 py-2 font-mono">
                              {i + 1}. {step}
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div>
                        <div className="mono-label text-[10px] opacity-60 mb-1">::WHY AFFECTED</div>
                        <p className="opacity-85 leading-relaxed">{drawer.item.reason}</p>
                      </div>

                      <div>
                        <div className="mono-label text-[10px] opacity-60 mb-1">
                          ::RECOMMENDED ACTION
                        </div>
                        <p className="neu-chip rounded-[12px] p-3 leading-relaxed">
                          {drawer.item.recommended_action}
                        </p>
                      </div>
                    </div>
                  )}

                  {drawer.kind === 'notification' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="neu-inset rounded-[12px] p-3">
                          <div className="mono-label text-[9.5px] opacity-60">RECIPIENT</div>
                          <div className="font-medium mt-1">{drawer.item.employee_name}</div>
                          <div className="opacity-70">{drawer.item.team}</div>
                        </div>
                        <div className="neu-inset rounded-[12px] p-3">
                          <div className="mono-label text-[9.5px] opacity-60">DEADLINE</div>
                          <div className="font-mono font-medium mt-1 tabular-nums">
                            {drawer.item.deadline}
                          </div>
                          <div className="opacity-70">{drawer.item.action_status}</div>
                        </div>
                      </div>

                      <div>
                        <div className="mono-label text-[10px] opacity-60 mb-1">::ACTION BRIEF</div>
                        <p className="opacity-90 leading-relaxed">{drawer.item.message}</p>
                      </div>

                      <div>
                        <div className="mono-label text-[10px] opacity-60 mb-1 flex items-center gap-1.5">
                          {drawer.item.is_redacted ? (
                            <Lock className="w-3 h-3 text-[#D97706]" />
                          ) : (
                            <ShieldCheck className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                          )}
                          <span>::VISIBLE CONTEXT</span>
                        </div>
                        <p
                          className={`rounded-[12px] p-3 leading-relaxed whitespace-pre-line ${
                            drawer.item.is_redacted ? 'neu-chip' : 'neu-inset opacity-85'
                          }`}
                        >
                          {drawer.item.visible_context}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        {drawer.item.ack_status === 'Unread' && (
                          <button
                            type="button"
                            onClick={() => {
                              onQuickAcknowledge(drawer.item.id);
                              setDrawer(null);
                            }}
                            className="neu-btn flex-1 py-2.5 rounded-[11px] font-medium cursor-pointer"
                          >
                            Acknowledge
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onQuickComplete(drawer.item.id);
                            setDrawer(null);
                          }}
                          className="neu-btn-primary flex-1 py-2.5 rounded-[11px] font-medium cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      </div>
                    </div>
                  )}

                  {drawer.kind === 'team' && (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="neu-inset rounded-[12px] py-3">
                          <div className="font-mono text-base font-semibold text-[#B45309] dark:text-[#FBD06A]">
                            {drawer.direct}
                          </div>
                          <div className="mono-label text-[9px] opacity-65">DIRECT</div>
                        </div>
                        <div className="neu-inset rounded-[12px] py-3">
                          <div className="font-mono text-base font-semibold text-[#5B4CE0] dark:text-[#A598FF]">
                            {drawer.indirect}
                          </div>
                          <div className="mono-label text-[9px] opacity-65">INDIRECT</div>
                        </div>
                        <div className="neu-inset rounded-[12px] py-3">
                          <div className="font-mono text-base font-semibold">{drawer.total}</div>
                          <div className="mono-label text-[9px] opacity-65">TOTAL</div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="mono-label text-[10px] opacity-65">
                          ::ACTIVE DECISION ITEMS IN {drawer.team.toUpperCase()}
                        </div>
                        {(impactData?.impacts ?? []).filter((i) => i.team === drawer.team).length ===
                        0 ? (
                          <p className="opacity-70">
                            Switch active decision or open Action Center to inspect all {drawer.team}{' '}
                            ripples across decisions.
                          </p>
                        ) : (
                          (impactData?.impacts ?? [])
                            .filter((i) => i.team === drawer.team)
                            .map((imp) => (
                              <div key={imp.id} className="neu-inset rounded-[12px] p-3 space-y-1">
                                <div className="font-medium">{imp.work_item_title}</div>
                                <div className="font-mono text-[10.5px] opacity-70 tabular-nums">
                                  {imp.employee_name} · {imp.old_due_date} → {imp.new_due_date}
                                </div>
                                <div className="opacity-80">{imp.recommended_action}</div>
                              </div>
                            ))
                        )}
                      </div>
                    </div>
                  )}

                  {drawer.kind === 'decision' && (
                    <div className="space-y-4 text-xs">
                      <div className="flex flex-wrap items-center gap-2 font-mono opacity-75 tabular-nums">
                        <span>{drawer.item.status}</span>
                        <span>·</span>
                        <span>{drawer.item.priority} Priority</span>
                        <span>·</span>
                        <span>{drawer.item.department}</span>
                        <span>·</span>
                        <span>{drawer.item.effective_date}</span>
                      </div>

                      <p className="opacity-90 leading-relaxed">{drawer.item.description}</p>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="neu-inset rounded-[12px] py-3">
                          <div className="font-mono text-base font-semibold text-[#B45309] dark:text-[#FBD06A]">
                            {drawer.item.impact_summary?.direct ?? drawer.item.impact_counts?.direct ?? 0}
                          </div>
                          <div className="mono-label text-[9px] opacity-65">DIRECT</div>
                        </div>
                        <div className="neu-inset rounded-[12px] py-3">
                          <div className="font-mono text-base font-semibold text-[#5B4CE0] dark:text-[#A598FF]">
                            {drawer.item.impact_summary?.indirect ?? drawer.item.impact_counts?.indirect ?? 0}
                          </div>
                          <div className="mono-label text-[9px] opacity-65">INDIRECT</div>
                        </div>
                        <div className="neu-inset rounded-[12px] py-3">
                          <div className="font-mono text-base font-semibold">
                            {drawer.item.impact_summary?.stakeholders ?? 0}
                          </div>
                          <div className="mono-label text-[9px] opacity-65">PEOPLE</div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDecisionId(drawer.item.id);
                            setDrawer(null);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="neu-btn flex-1 py-2.5 rounded-[11px] font-medium cursor-pointer"
                        >
                          Focus on Hero
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDrawer(null);
                            onNavigate('impact', drawer.item.id);
                          }}
                          className="neu-btn-primary flex-1 py-2.5 rounded-[11px] font-medium cursor-pointer"
                        >
                          Open Ripple Map
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Drawer Footer Navigation */}
                <div className="pt-3 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawer(null);
                      onNavigate('actions');
                    }}
                    className="neu-btn px-3 py-2 rounded-[10px] mono-label text-[10px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    Action Center
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId =
                        drawer.kind === 'decision'
                          ? drawer.item.id
                          : drawer.kind === 'impact'
                            ? drawer.item.decision_id
                            : activeDecision?.id;
                      setDrawer(null);
                      onNavigate('impact', targetId);
                    }}
                    className="neu-btn-amber px-3.5 py-2 rounded-[10px] mono-label text-[10px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Open Ripple Map
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
