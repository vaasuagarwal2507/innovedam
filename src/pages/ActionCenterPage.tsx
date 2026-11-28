import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  ActionTrackingStats,
  Decision,
  Employee,
  NotificationItem,
} from '../types';

interface ActionCenterPageProps {
  decisions: Decision[];
  viewer: Employee | null;
  refreshTrigger: number;
  onActionMutated: () => void;
}

const TEAMS = [
  'All',
  'Engineering',
  'QA',
  'Marketing',
  'Sales',
  'Support',
  'Security',
  'Finance',
  'Product',
];

function actionStatusColor(status: string): string {
  switch (status) {
    case 'Completed':
      return 'text-emerald-800 dark:text-emerald-400 font-medium';
    case 'In Progress':
      return 'text-[#5B4CE0] dark:text-[#A598FF] font-medium';
    case 'Overdue':
      return 'text-red-700 dark:text-red-400 font-semibold';
    default:
      return 'text-amber-700 dark:text-[#FBD06A] font-medium';
  }
}

export function ActionCenterPage({
  decisions,
  viewer,
  refreshTrigger,
  onActionMutated,
}: ActionCenterPageProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tracking, setTracking] = useState<ActionTrackingStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [decisionFilter, setDecisionFilter] = useState('All');
  const [teamFilter, setTeamFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [includeSuperseded, setIncludeSuperseded] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);

  // Debounce search so rapid typing doesn't spam API requests
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 180);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchNotifications = useCallback(async () => {
    return api.getNotifications({
      decisionId: decisionFilter,
      team: teamFilter,
      status: statusFilter,
      includeSuperseded,
      mineOnly: scope === 'mine',
      search: debouncedSearch,
    });
  }, [decisionFilter, teamFilter, statusFilter, includeSuperseded, scope, debouncedSearch]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchNotifications()
      .then((res) => {
        if (!active) return;
        setNotifications(res.notifications);
        setTracking(res.tracking);
        setSelectedNotif((prev) =>
          prev ? res.notifications.find((n) => n.id === prev.id) ?? null : null
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchNotifications, viewer?.id, refreshTrigger]);

  const handleUpdate = async (
    id: string,
    payload: {
      ack_status?: 'Unread' | 'Acknowledged';
      action_status?: 'Pending' | 'In Progress' | 'Completed' | 'Overdue';
    }
  ) => {
    setBusyId(id);
    try {
      await api.updateNotification(id, payload);
      const res = await fetchNotifications();
      setNotifications(res.notifications);
      setTracking(res.tracking);
      setSelectedNotif((prev) =>
        prev ? res.notifications.find((n) => n.id === prev.id) ?? null : null
      );
      onActionMutated();
    } finally {
      setBusyId(null);
    }
  };

  const ackPct =
    tracking && tracking.notificationsSent > 0
      ? Math.round((tracking.acknowledged / tracking.notificationsSent) * 100)
      : 0;
  const completedPct =
    tracking && tracking.notificationsSent > 0
      ? Math.round((tracking.completed / tracking.notificationsSent) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="pb-4 border-b border-black/10 dark:border-white/10">
        <div className="mono-label text-[11px] opacity-65">::ACTION CENTER</div>
        <h2 className="font-display text-2xl font-light tracking-[-0.02em] mt-1">
          Targeted Notifications & Readiness
        </h2>
        <p className="text-xs opacity-70 mt-0.5">
          Targeted team notifications, acknowledgement tracking, and role-scoped context delivery.
        </p>
      </div>

      {/* Unified Acknowledgement & Action Tracking Ledger */}
      {tracking && (
        <section className="neu-glass rounded-[20px] overflow-hidden">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y lg:divide-y-0 lg:divide-x divide-black/8 dark:divide-white/8">
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">PEOPLE</div>
              <div className="font-display text-2xl font-normal tabular-nums mt-1">
                {tracking.affectedEmployees}
              </div>
            </div>
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">ACTIVE SENT</div>
              <div className="font-display text-2xl font-normal tabular-nums mt-1">
                {tracking.notificationsSent}
              </div>
            </div>
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">ACKED</div>
              <div className="font-display text-2xl font-normal text-emerald-800 dark:text-emerald-400 tabular-nums mt-1">
                {tracking.acknowledged}
              </div>
            </div>
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">PENDING ACK</div>
              <div className="font-display text-2xl font-normal text-amber-700 dark:text-[#FBD06A] tabular-nums mt-1">
                {tracking.pendingAck}
              </div>
            </div>
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">COMPLETED</div>
              <div className="font-display text-2xl font-normal text-emerald-800 dark:text-emerald-400 tabular-nums mt-1">
                {tracking.completed}
              </div>
            </div>
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">OVERDUE</div>
              <div className="font-display text-2xl font-normal text-red-700 dark:text-red-400 tabular-nums mt-1">
                {tracking.overdue}
              </div>
            </div>
            <div className="p-4">
              <div className="mono-label text-[10px] opacity-65">SUPERSEDED</div>
              <div className="font-display text-2xl font-normal opacity-60 tabular-nums mt-1">
                {tracking.superseded}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 px-5 py-4 border-t border-black/8 dark:border-white/8 neu-inset">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs tabular-nums">
                <span className="mono-label text-[10.5px] opacity-80">
                  ACKNOWLEDGEMENT PROGRESS
                </span>
                <span className="font-mono opacity-75">
                  {ackPct}% ({tracking.acknowledged}/{tracking.notificationsSent})
                </span>
              </div>
              <div className="h-2.5 w-full neu-inset rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#22211E] dark:bg-[#F3F0E9] rounded-full transition-all duration-300"
                  style={{ width: `${ackPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs tabular-nums">
                <span className="mono-label text-[10.5px] opacity-80">ACTION COMPLETION RATE</span>
                <span className="font-mono opacity-75">
                  {completedPct}% ({tracking.completed}/{tracking.notificationsSent})
                </span>
              </div>
              <div className="h-2.5 w-full neu-inset rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#F59E0B] to-[#FBD06A] rounded-full transition-all duration-300"
                  style={{ width: `${completedPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Filter Controls */}
      <section className="neu-glass rounded-[20px] p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 neu-inset rounded-[12px]">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-[9px] transition-all whitespace-nowrap cursor-pointer ${
                  scope === 'all' ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                }`}
              >
                All Organization
              </button>
              <button
                type="button"
                onClick={() => setScope('mine')}
                className={`px-3 py-1.5 text-xs font-medium rounded-[9px] transition-all whitespace-nowrap cursor-pointer ${
                  scope === 'mine' ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                }`}
              >
                Assigned to {viewer?.name.split(' ')[0] ?? 'Me'}
              </button>
            </div>

            <div className="relative min-w-[220px] flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 opacity-55 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search recipient, task, or message..."
                className="w-full pl-9 pr-3 py-2 text-xs neu-input rounded-[11px] placeholder:opacity-55"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by decision"
              value={decisionFilter}
              onChange={(e) => setDecisionFilter(e.target.value)}
              className="text-xs rounded-[11px] px-3 py-2 neu-input"
            >
              <option value="All">All Decisions</option>
              {decisions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id}: {d.title.slice(0, 36)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by department"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="text-xs rounded-[11px] px-3 py-2 neu-input"
            >
              {TEAMS.map((t) => (
                <option key={t} value={t}>
                  Team: {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by action status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs rounded-[11px] px-3 py-2 neu-input"
            >
              {[
                'All',
                'Pending',
                'In Progress',
                'Completed',
                'Overdue',
                'Unread',
                'Acknowledged',
                'Corrective',
                'Superseded',
              ].map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs opacity-75 pl-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSuperseded}
                onChange={(e) => setIncludeSuperseded(e.target.checked)}
                className="rounded-sm accent-[#22211E] dark:accent-[#FBD06A]"
              />
              Show superseded
            </label>
          </div>
        </div>
      </section>

      {/* Notifications List + Detail Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 neu-glass rounded-[20px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-black/8 dark:border-white/8 neu-inset flex items-center justify-between">
            <span className="mono-label text-[11px]">
              ::TARGETED NOTIFICATIONS ({notifications.length})
            </span>
            <span className="text-xs opacity-65">
              Role-filtered context · Deduplicated per work item
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm opacity-65">Loading targeted actions...</div>
          ) : notifications.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <div className="text-sm font-medium">No matching notifications</div>
              <p className="text-xs opacity-65">
                {scope === 'mine'
                  ? `${viewer?.name ?? 'This employee'} has no matching notifications under current filters. Switch to "All Organization" to view all targeted team actions.`
                  : 'Try adjusting your department, decision, or status filters.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-black/8 dark:divide-white/8">
              {notifications.map((n) => {
                const isSuperseded = n.is_superseded === 1;
                const isSelected = selectedNotif?.id === n.id;

                return (
                  <div
                    key={n.id}
                    onClick={() => setSelectedNotif(n)}
                    className={`p-4 sm:px-5 transition-all cursor-pointer ${
                      isSuperseded
                        ? 'opacity-60'
                        : isSelected
                          ? 'neu-inset'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono opacity-75 tabular-nums">
                          <span className="font-semibold opacity-100">{n.employee_name}</span>
                          <span>·</span>
                          <span>{n.team}</span>
                          <span>·</span>
                          <span
                            className={
                              n.impact_type === 'Direct'
                                ? 'text-[#B45309] dark:text-[#FBD06A] font-medium'
                                : 'text-[#5B4CE0] dark:text-[#A598FF] font-medium'
                            }
                          >
                            {n.impact_type}
                          </span>
                          <span>·</span>
                          <span>Due {n.deadline}</span>
                          <span>·</span>
                          <span className={actionStatusColor(n.action_status)}>
                            {isSuperseded ? 'Superseded' : n.action_status}
                          </span>
                          {n.is_corrective === 1 && !isSuperseded && (
                            <>
                              <span>·</span>
                              <span className="text-red-700 dark:text-red-400 font-semibold">
                                Corrective Action
                              </span>
                            </>
                          )}
                        </div>

                        <div
                          className={`font-display text-sm font-medium ${
                            isSuperseded ? 'line-through opacity-65' : ''
                          }`}
                        >
                          {n.work_item_title}
                        </div>

                        <p className="text-xs opacity-80 leading-relaxed">{n.message}</p>

                        {isSuperseded && n.superseded_reason && (
                          <p className="text-[11px] opacity-65 italic">{n.superseded_reason}</p>
                        )}
                      </div>

                      {!isSuperseded && (
                        <div
                          className="flex flex-wrap sm:flex-col items-end gap-2 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {n.ack_status === 'Unread' && (
                            <button
                              type="button"
                              disabled={busyId === n.id}
                              onClick={() => handleUpdate(n.id, { ack_status: 'Acknowledged' })}
                              className="neu-btn px-3 py-1.5 rounded-[9px] text-xs font-medium whitespace-nowrap disabled:opacity-50 cursor-pointer"
                            >
                              Acknowledge
                            </button>
                          )}
                          {n.action_status !== 'Completed' ? (
                            <button
                              type="button"
                              disabled={busyId === n.id}
                              onClick={() =>
                                handleUpdate(n.id, {
                                  ack_status: 'Acknowledged',
                                  action_status: 'Completed',
                                })
                              }
                              className="neu-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] text-xs font-medium whitespace-nowrap disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Complete
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === n.id}
                              onClick={() => handleUpdate(n.id, { action_status: 'Pending' })}
                              className="neu-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-[9px] text-xs font-medium whitespace-nowrap disabled:opacity-50 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Mark Pending
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Notification Context Inspector */}
        <aside className="neu-glass rounded-[20px] p-5 space-y-4">
          {!selectedNotif ? (
            <div className="py-12 text-center text-xs opacity-65 leading-relaxed">
              Select a notification to inspect recipient details, required action, and role-redacted decision context.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
                <div>
                  <div className="text-xs font-mono opacity-65 tabular-nums">
                    {selectedNotif.id} · {selectedNotif.decision_id} v
                    {selectedNotif.decision_version}
                  </div>
                  <h3 className="font-display text-base font-medium mt-1">
                    {selectedNotif.employee_name}
                  </h3>
                  <div className="text-xs opacity-65">
                    {selectedNotif.employee_role} · {selectedNotif.team}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNotif(null)}
                  className="neu-btn w-7 h-7 rounded-[8px] inline-flex items-center justify-center cursor-pointer"
                  aria-label="Close detail"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="mono-label text-[10px] opacity-60 mb-0.5">RELATED WORK ITEM</div>
                  <div className="font-medium">
                    {selectedNotif.work_item_id} — {selectedNotif.work_item_title}
                  </div>
                </div>

                <div>
                  <div className="mono-label text-[10px] opacity-60 mb-0.5">REQUIRED ACTION</div>
                  <p className="opacity-85 leading-relaxed">{selectedNotif.required_action}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-black/8 dark:border-white/8">
                  <div className="neu-inset rounded-[11px] p-2.5">
                    <div className="mono-label text-[9.5px] opacity-60">DEADLINE</div>
                    <div className="font-mono font-medium tabular-nums mt-0.5">
                      {selectedNotif.deadline}
                    </div>
                  </div>
                  <div className="neu-inset rounded-[11px] p-2.5">
                    <div className="mono-label text-[9.5px] opacity-60">PRIORITY & ACK</div>
                    <div className="font-medium mt-0.5">
                      {selectedNotif.priority} · {selectedNotif.ack_status}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/8 dark:border-white/8 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium flex items-center gap-1.5">
                      {selectedNotif.is_redacted ? (
                        <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBD06A]" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      )}
                      Decision Context ({viewer?.access_level})
                    </span>
                    <span className="mono-label text-[9.5px] opacity-65">
                      {selectedNotif.is_redacted ? 'REDACTED' : 'FULL ACCESS'}
                    </span>
                  </div>
                  <p
                    className={`p-3 rounded-[12px] leading-relaxed whitespace-pre-line ${
                      selectedNotif.is_redacted ? 'neu-chip' : 'neu-inset opacity-85'
                    }`}
                  >
                    {selectedNotif.visible_context}
                  </p>
                  {selectedNotif.is_redacted && (
                    <p className="text-[11px] text-amber-800 dark:text-[#FBD06A]">
                      Confidential budget and board notes from {selectedNotif.decision_id} are hidden for {viewer?.name}. Switch "Viewing as" in the sidebar to an Admin to compare.
                    </p>
                  )}
                </div>

                {selectedNotif.is_superseded === 0 && (
                  <div className="pt-3 border-t border-black/8 dark:border-white/8 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === selectedNotif.id}
                      onClick={() =>
                        handleUpdate(selectedNotif.id, {
                          ack_status: 'Acknowledged',
                          action_status: 'In Progress',
                        })
                      }
                      className="neu-btn flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] font-medium cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      In Progress
                    </button>
                    <button
                      type="button"
                      disabled={busyId === selectedNotif.id}
                      onClick={() =>
                        handleUpdate(selectedNotif.id, {
                          ack_status: 'Acknowledged',
                          action_status: 'Completed',
                        })
                      }
                      className="neu-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[10px] font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Complete
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
