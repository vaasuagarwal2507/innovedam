import React, { useEffect, useState } from 'react';
import { Edit3, GitBranch, RotateCcw, X } from 'lucide-react';
import { api } from '../api/client';
import type { HistoryDecision, PageKey } from '../types';

interface DecisionHistoryPageProps {
  viewerId: string;
  refreshTrigger: number;
  onDecisionMutated: () => void;
  onNavigate: (page: PageKey, decisionId?: string) => void;
}

export function DecisionHistoryPage({
  viewerId,
  refreshTrigger,
  onDecisionMutated,
  onNavigate,
}: DecisionHistoryPageProps) {
  const [decisions, setDecisions] = useState<HistoryDecision[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeAction, setActiveAction] = useState<{
    decisionId: string;
    mode: 'reverse' | 'modify';
  } | null>(null);

  const [reverseReason, setReverseReason] = useState('');
  const [modifyShiftText, setModifyShiftText] = useState<string>('7');
  const [modifyReason, setModifyReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await api.getHistory();
      setDecisions(res.decisions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [viewerId, refreshTrigger]);

  const handleReverse = async (dec: HistoryDecision) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await api.reverseDecision(
        dec.id,
        reverseReason.trim() ||
          `Reversed "${dec.title}" — returning impacted tasks to original baseline dates.`
      );
      setBanner(
        `Reversed ${dec.id} to v${res.decision.version}: marked ${res.supersededCount} outdated notifications as superseded and issued corrective actions.`
      );
      setActiveAction(null);
      setReverseReason('');
      await loadHistory();
      onDecisionMutated();
    } finally {
      setBusy(false);
    }
  };

  const handleModify = async (dec: HistoryDecision) => {
    const parsedShift = Number(modifyShiftText);
    const nextShift = Number.isFinite(parsedShift)
      ? Math.max(-90, Math.min(180, Math.round(parsedShift)))
      : dec.schedule_shift_days;

    setBusy(true);
    setBanner(null);
    try {
      const res = await api.modifyDecision(dec.id, {
        schedule_shift_days: nextShift,
        change_reason:
          modifyReason.trim() ||
          `Revised schedule shift from ${dec.schedule_shift_days}d to ${nextShift}d.`,
      });
      setBanner(
        `Updated ${dec.id} to v${res.decision.version}: superseded outdated notifications and re-propagated updated schedules.`
      );
      setActiveAction(null);
      setModifyReason('');
      await loadHistory();
      onDecisionMutated();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-black/10 dark:border-white/10">
        <div className="mono-label text-[11px] opacity-65">::VERSIONING & REVERSALS</div>
        <h2 className="font-display text-2xl font-light tracking-[-0.02em] mt-1">
          Decision History & Reversals
        </h2>
        <p className="text-xs opacity-70 mt-0.5 max-w-3xl leading-relaxed">
          Modify schedule shifts or reverse approved decisions. Outdated team notifications are marked as superseded, baseline dates are restored, and corrective actions are issued automatically.
        </p>
      </div>

      {banner && (
        <div className="px-4 py-3 rounded-[14px] neu-glass border !border-[#F59E0B]/50 text-xs flex items-center justify-between gap-3">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="opacity-65 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="p-8 neu-glass rounded-[20px] text-center text-sm opacity-65">
          Loading decision history...
        </div>
      ) : (
        <div className="space-y-5">
          {decisions.map((dec) => {
            const isActionOpen = activeAction?.decisionId === dec.id;

            return (
              <article key={dec.id} className="neu-glass rounded-[20px] overflow-hidden">
                <div className="p-5 border-b border-black/8 dark:border-white/8 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono opacity-75 tabular-nums">
                      <span>{dec.id}</span>
                      <span>·</span>
                      <span>v{dec.version}</span>
                      <span>·</span>
                      <span
                        className={
                          dec.status === 'Approved'
                            ? 'text-emerald-800 dark:text-emerald-400 font-semibold'
                            : dec.status === 'Reversed'
                              ? 'text-red-700 dark:text-red-400 font-semibold'
                              : 'text-amber-700 dark:text-[#FBD06A] font-semibold'
                        }
                      >
                        {dec.status}
                      </span>
                      <span>·</span>
                      <span>
                        Shift:{' '}
                        {dec.schedule_shift_days > 0
                          ? `+${dec.schedule_shift_days}d`
                          : `${dec.schedule_shift_days}d`}
                      </span>
                      <span>·</span>
                      <span>Owner: {dec.owner_name}</span>
                    </div>
                    <h3 className="font-display text-lg font-medium">{dec.title}</h3>
                    <div className="text-xs opacity-65 font-mono tabular-nums">
                      {dec.stats.totalVersions} version(s) · {dec.stats.activeNotifications} active
                      actions · {dec.stats.supersededNotifications} superseded ·{' '}
                      {dec.stats.correctiveNotifications} corrective
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onNavigate('impact', dec.id)}
                      className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      <GitBranch className="w-3.5 h-3.5" />
                      Ripple Map
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setModifyShiftText(String(dec.schedule_shift_days === 14 ? 7 : 14));
                        setModifyReason('');
                        setActiveAction({ decisionId: dec.id, mode: 'modify' });
                      }}
                      className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Modify Shift
                    </button>

                    {dec.status === 'Approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReverseReason('');
                          setActiveAction({ decisionId: dec.id, mode: 'reverse' });
                        }}
                        className="neu-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[11px] !border-red-400/50 text-xs font-medium text-red-700 dark:text-red-400 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reverse Decision
                      </button>
                    )}
                  </div>
                </div>

                {isActionOpen && activeAction?.mode === 'reverse' && (
                  <div className="p-5 neu-inset border-b border-red-400/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="mono-label text-[11px] text-red-700 dark:text-red-400">
                        ::REVERSE {dec.id} (V{dec.version} → V{dec.version + 1})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="text-red-600 dark:text-red-400 opacity-75 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs opacity-85">
                      This marks all {dec.stats.activeNotifications} active notifications for{' '}
                      {dec.id} as superseded, reverts work item deadlines back to their original baseline, and notifies affected teams with corrective actions.
                    </p>
                    <input
                      type="text"
                      value={reverseReason}
                      onChange={(e) => setReverseReason(e.target.value)}
                      placeholder="e.g. Launch returns to original date after early security sign-off"
                      className="w-full px-3.5 py-2 text-xs neu-input rounded-[10px]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="neu-btn px-3.5 py-1.5 rounded-[9px] text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReverse(dec)}
                        className="px-4 py-1.5 rounded-[9px] bg-red-700 hover:bg-red-800 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Processing Reversal...' : 'Confirm Reversal & Notify Teams'}
                      </button>
                    </div>
                  </div>
                )}

                {isActionOpen && activeAction?.mode === 'modify' && (
                  <div className="p-5 neu-inset border-b border-black/8 dark:border-white/8 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="mono-label text-[11px]">
                        ::MODIFY SCHEDULE ({dec.id} V{dec.version} → V{dec.version + 1})
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block mono-label text-[10px] opacity-65 mb-1">
                          NEW SCHEDULE SHIFT (DAYS)
                        </label>
                        <input
                          type="number"
                          min={-90}
                          max={180}
                          value={modifyShiftText}
                          onChange={(e) => setModifyShiftText(e.target.value)}
                          className="w-full px-3.5 py-2 text-xs font-mono tabular-nums neu-input rounded-[10px]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block mono-label text-[10px] opacity-65 mb-1">
                          REVISION NOTE
                        </label>
                        <input
                          type="text"
                          value={modifyReason}
                          onChange={(e) => setModifyReason(e.target.value)}
                          placeholder="e.g. Reduced postponement from 14 days to 7 days after staging acceleration"
                          className="w-full px-3.5 py-2 text-xs neu-input rounded-[10px]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveAction(null)}
                        className="neu-btn px-3.5 py-1.5 rounded-[9px] text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleModify(dec)}
                        className="neu-btn-primary px-4 py-1.5 rounded-[9px] text-xs font-medium disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Re-propagating...' : 'Apply Modification & Supersede Prior Actions'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-black/8 dark:divide-white/8">
                  {dec.versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          <span className="font-semibold">v{ver.version}</span>
                          <span
                            className={
                              ver.change_type === 'Reversed'
                                ? 'text-red-700 dark:text-red-400 font-semibold'
                                : ver.change_type === 'Modified'
                                  ? 'text-amber-700 dark:text-[#FBD06A] font-semibold'
                                  : ver.change_type === 'Approved'
                                    ? 'text-emerald-800 dark:text-emerald-400 font-semibold'
                                    : 'opacity-65'
                            }
                          >
                            {ver.change_type}
                          </span>
                          <span className="opacity-35">·</span>
                          <span className="opacity-65">
                            Shift:{' '}
                            {ver.schedule_shift_days > 0
                              ? `+${ver.schedule_shift_days}d`
                              : `${ver.schedule_shift_days}d`}
                          </span>
                          <span className="opacity-35">·</span>
                          <span className="opacity-65">{ver.impact_count} impact record(s)</span>
                        </div>
                        <p className="opacity-85 leading-relaxed">{ver.change_summary}</p>
                      </div>
                      <div className="text-right text-[11px] font-mono opacity-60 whitespace-nowrap shrink-0 tabular-nums">
                        <div>{ver.changed_by}</div>
                        <div>{new Date(ver.created_at).toLocaleString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
