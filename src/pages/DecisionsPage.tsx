import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Decision, PageKey } from '../types';

interface DecisionsPageProps {
  decisions: Decision[];
  loading: boolean;
  onApprove: (id: string) => Promise<void>;
  onReverse: (id: string, reason: string) => Promise<void>;
  onNavigate: (page: PageKey, decisionId?: string) => void;
}

const CATEGORIES = [
  'All',
  'Launch & Release',
  'Architecture & API',
  'Payments & Billing',
  'Scope & Roadmap',
  'Marketing & GTM',
  'Delivery & Operations',
];

function statusStyle(status: string): string {
  if (status === 'Approved') return 'text-emerald-800 dark:text-emerald-400 font-semibold';
  if (status === 'Reversed') return 'text-red-700 dark:text-red-400 font-semibold';
  return 'text-amber-700 dark:text-[#FBD06A] font-semibold';
}

function priorityStyle(priority: string): string {
  if (priority === 'Critical') return 'text-red-700 dark:text-red-400 font-semibold';
  if (priority === 'High') return 'text-amber-700 dark:text-[#FBD06A] font-medium';
  return 'opacity-70';
}

export function DecisionsPage({
  decisions,
  loading,
  onApprove,
  onReverse,
  onNavigate,
}: DecisionsPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [showReverseForm, setShowReverseForm] = useState(false);

  const filtered = useMemo(() => {
    return decisions.filter((d) => {
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && d.category !== categoryFilter) return false;
      if (priorityFilter !== 'All' && d.priority !== priorityFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay =
          `${d.id} ${d.title} ${d.description} ${d.department} ${d.category} ${d.owner_name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [decisions, search, statusFilter, categoryFilter, priorityFilter]);

  const selectedDecision = useMemo(
    () => decisions.find((d) => d.id === selectedId) ?? filtered[0] ?? null,
    [decisions, filtered, selectedId]
  );

  const handleApprove = async (id: string) => {
    setBusyId(id);
    try {
      await onApprove(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReverse = async (id: string) => {
    setBusyId(id);
    try {
      await onReverse(
        id,
        reverseReason.trim() ||
          'Decision reversed; restoring baseline milestones and superseding outdated team actions.'
      );
      setReverseReason('');
      setShowReverseForm(false);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Neumorphic Liquid-Glass Filter Toolbar */}
      <div className="neu-glass rounded-[20px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 opacity-55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter decisions by title, ID, owner, or team..."
            className="w-full pl-10 pr-3 py-2 text-sm neu-input rounded-[11px] placeholder:opacity-55"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 neu-inset rounded-[12px]">
            {['All', 'Approved', 'Draft', 'Reversed'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-[9px] transition-all whitespace-nowrap cursor-pointer ${
                  statusFilter === st ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs rounded-[11px] px-3 py-2 neu-input"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                Category: {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="text-xs rounded-[11px] px-3 py-2 neu-input"
          >
            {['All', 'Critical', 'High', 'Medium', 'Low'].map((p) => (
              <option key={p} value={p}>
                Priority: {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 neu-glass rounded-[20px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-black/8 dark:border-white/8 neu-inset flex items-center justify-between">
            <span className="mono-label text-[11px]">::DECISION LOG ({filtered.length})</span>
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="mono-label text-[11px] text-[#9A6500] dark:text-[#FBD06A] hover:underline cursor-pointer"
            >
              + ADD DECISION
            </button>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm opacity-65">Loading decisions...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-1.5">
              <p className="text-sm font-medium">No decisions match your filters</p>
              <p className="text-xs opacity-65">Clear active filters or create a new decision.</p>
            </div>
          ) : (
            <div className="divide-y divide-black/8 dark:divide-white/8">
              {filtered.map((d) => {
                const isSelected = selectedDecision?.id === d.id;
                const shiftText =
                  d.schedule_shift_days > 0
                    ? `+${d.schedule_shift_days}d`
                    : d.schedule_shift_days < 0
                      ? `${d.schedule_shift_days}d`
                      : '0d';
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(d.id);
                      setShowReverseForm(false);
                    }}
                    className={`w-full text-left px-5 py-4 transition-all block cursor-pointer ${
                      isSelected
                        ? 'neu-inset'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs opacity-75 font-mono tabular-nums">
                          <span>{d.id}</span>
                          <span>·</span>
                          <span>v{d.version}</span>
                          <span>·</span>
                          <span className={statusStyle(d.status)}>{d.status}</span>
                          <span>·</span>
                          <span className={priorityStyle(d.priority)}>{d.priority}</span>
                        </div>
                        <div className="font-display text-base font-medium mt-1 flex items-center gap-2">
                          <span>{d.title}</span>
                          {d.is_redacted && (
                            <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBD06A] shrink-0" />
                          )}
                        </div>
                        <div className="text-xs opacity-65 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{d.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{d.department}</span>
                          <span aria-hidden="true">·</span>
                          <span>{d.owner_name}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Shift {shiftText}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0 font-mono text-xs tabular-nums">
                        <div className="font-semibold">{d.impact_summary?.total ?? 0} impacts</div>
                        <div className="opacity-65 mt-0.5">
                          {d.impact_summary?.stakeholders ?? 0} people
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Decision Detail Panel */}
        <div className="neu-glass rounded-[20px] p-5 space-y-5">
          {!selectedDecision ? (
            <div className="py-12 text-center text-sm opacity-65">
              Select a decision to view details.
            </div>
          ) : (
            <>
              <div className="pb-4 border-b border-black/8 dark:border-white/8">
                <div className="flex items-center justify-between text-xs font-mono opacity-75 tabular-nums">
                  <span>
                    {selectedDecision.id} · v{selectedDecision.version}
                  </span>
                  <span className={statusStyle(selectedDecision.status)}>
                    {selectedDecision.status}
                  </span>
                </div>
                <h2 className="font-display text-lg font-medium mt-1.5 leading-snug">
                  {selectedDecision.title}
                </h2>
                <div className="mt-2 text-xs opacity-65 flex flex-wrap gap-x-2 gap-y-1">
                  <span>{selectedDecision.category}</span>
                  <span>·</span>
                  <span>{selectedDecision.department}</span>
                  <span>·</span>
                  <span className={priorityStyle(selectedDecision.priority)}>
                    {selectedDecision.priority}
                  </span>
                  <span>·</span>
                  <span className="font-mono tabular-nums">{selectedDecision.effective_date}</span>
                </div>
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <div className="mono-label text-[10px] opacity-60 mb-1">::CONTEXT</div>
                  <p className="text-xs opacity-85 leading-relaxed">
                    {selectedDecision.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-black/8 dark:border-white/8">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium flex items-center gap-1.5">
                      {selectedDecision.is_redacted ? (
                        <Lock className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBD06A]" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      )}
                      {selectedDecision.confidentiality_level} Notes
                    </span>
                    <span className="mono-label text-[10px] opacity-65">
                      {selectedDecision.viewer_authorized_for_confidential
                        ? 'AUTHORIZED'
                        : 'REDACTED'}
                    </span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed p-3 rounded-[12px] ${
                      selectedDecision.is_redacted
                        ? 'neu-chip italic'
                        : 'neu-inset opacity-85'
                    }`}
                  >
                    {selectedDecision.confidential_notes || 'No restricted notes attached.'}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="neu-inset rounded-[13px] py-3">
                    <div className="font-mono text-base font-semibold text-[#B45309] dark:text-[#FBD06A] tabular-nums">
                      {selectedDecision.impact_summary?.direct ?? 0}
                    </div>
                    <div className="mono-label text-[9.5px] opacity-65 mt-0.5">DIRECT</div>
                  </div>
                  <div className="neu-inset rounded-[13px] py-3">
                    <div className="font-mono text-base font-semibold text-[#5B4CE0] dark:text-[#A598FF] tabular-nums">
                      {selectedDecision.impact_summary?.indirect ?? 0}
                    </div>
                    <div className="mono-label text-[9.5px] opacity-65 mt-0.5">INDIRECT</div>
                  </div>
                  <div className="neu-inset rounded-[13px] py-3">
                    <div className="font-mono text-base font-semibold tabular-nums">
                      {selectedDecision.impact_summary?.stakeholders ?? 0}
                    </div>
                    <div className="mono-label text-[9.5px] opacity-65 mt-0.5">PEOPLE</div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-black/8 dark:border-white/8 space-y-2.5">
                {selectedDecision.status === 'Draft' ? (
                  <button
                    type="button"
                    onClick={() => handleApprove(selectedDecision.id)}
                    disabled={busyId === selectedDecision.id}
                    className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[12px] text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {busyId === selectedDecision.id
                      ? 'Calculating Dependencies...'
                      : 'Approve & Calculate Ripple'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('impact', selectedDecision.id)}
                    className="neu-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[12px] text-xs font-medium cursor-pointer"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    Open Ripple Map
                  </button>
                )}

                {selectedDecision.status === 'Approved' && !showReverseForm && (
                  <button
                    type="button"
                    onClick={() => setShowReverseForm(true)}
                    className="neu-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-[12px] !border-red-400/50 text-red-700 dark:text-red-400 text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reverse Decision
                  </button>
                )}

                {showReverseForm && (
                  <div className="p-3.5 rounded-[14px] neu-inset border !border-red-400/40 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="mono-label text-[10px] text-red-700 dark:text-red-400">
                        ::REVERSE DECISION
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowReverseForm(false)}
                        className="text-red-600 dark:text-red-400 opacity-75 hover:opacity-100 cursor-pointer"
                        aria-label="Cancel reversal"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] opacity-80 leading-relaxed">
                      Prior notifications will be marked superseded, dates reverted to baseline, and corrective notices sent.
                    </p>
                    <textarea
                      rows={2}
                      value={reverseReason}
                      onChange={(e) => setReverseReason(e.target.value)}
                      placeholder="Reason for reversal..."
                      className="w-full text-xs p-2.5 rounded-[10px] neu-input"
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmReverse(selectedDecision.id)}
                      disabled={busyId === selectedDecision.id}
                      className="w-full py-2 rounded-[10px] bg-red-700 hover:bg-red-800 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {busyId === selectedDecision.id ? 'Reversing...' : 'Confirm Reversal'}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
