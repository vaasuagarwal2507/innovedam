import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import type { ThemeMode } from '../components/Layout';
import { RippleGraph } from '../components/RippleGraph';
import type {
  Decision,
  ImpactAnalysisPayload,
  PageKey,
  RippleIntelligenceBrief,
} from '../types';

interface ImpactAnalysisPageProps {
  decisions: Decision[];
  selectedDecisionId: string;
  onSelectDecisionId: (id: string) => void;
  onApproveDecision: (id: string) => Promise<void>;
  onNavigate: (page: PageKey) => void;
  viewerId: string;
  theme: ThemeMode;
  refreshTrigger: number;
}

export function ImpactAnalysisPage({
  decisions,
  selectedDecisionId,
  onSelectDecisionId,
  onApproveDecision,
  onNavigate,
  viewerId,
  theme,
  refreshTrigger,
}: ImpactAnalysisPageProps) {
  const [data, setData] = useState<ImpactAnalysisPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [brief, setBrief] = useState<RippleIntelligenceBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [approving, setApproving] = useState(false);
  const [impactTab, setImpactTab] = useState<'all' | 'direct' | 'indirect'>('all');

  useEffect(() => {
    let active = true;
    if (!selectedDecisionId) return;

    setLoading(true);
    setError(null);
    setBrief(null);

    api
      .getImpactAnalysis(selectedDecisionId)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Failed to load impact analysis.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDecisionId, viewerId, refreshTrigger]);

  const handleGenerateBrief = async () => {
    if (!selectedDecisionId) return;
    setBriefLoading(true);
    try {
      const res = await api.explainImpact(selectedDecisionId);
      setBrief(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate summary brief.');
    } finally {
      setBriefLoading(false);
    }
  };

  const handleApproveNow = async () => {
    if (!selectedDecisionId) return;
    setApproving(true);
    try {
      await onApproveDecision(selectedDecisionId);
    } finally {
      setApproving(false);
    }
  };

  const filteredImpacts =
    data?.impacts.filter((i) => {
      if (impactTab === 'direct') return i.impact_type === 'Direct';
      if (impactTab === 'indirect') return i.impact_type === 'Indirect';
      return true;
    }) ?? [];

  return (
    <div className="space-y-6">
      {/* Decision Selector Bar */}
      <div className="neu-glass rounded-[20px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0 space-y-1">
          <label className="block mono-label text-[10px] opacity-65">::ACTIVE DECISION</label>
          <select
            value={selectedDecisionId}
            onChange={(e) => onSelectDecisionId(e.target.value)}
            className="w-full max-w-xl px-3.5 py-2.5 text-sm font-medium rounded-[11px] neu-input"
          >
            {decisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.id} (v{d.version}) — {d.title} [{d.status}]
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleGenerateBrief}
            disabled={briefLoading || !data || data.impacts.length === 0}
            className="neu-btn-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[11px] text-xs font-medium whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            {briefLoading ? 'Preparing Brief...' : 'Generate Executive Brief'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('actions')}
            className="neu-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[11px] text-xs font-medium whitespace-nowrap cursor-pointer"
          >
            Action Center
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-[14px] bg-red-500/10 border border-red-400/50 text-sm text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="space-y-4">
          <div className="h-28 neu-glass rounded-[20px] animate-pulse" />
          <div className="h-[500px] neu-glass rounded-[20px] animate-pulse" />
        </div>
      ) : (
        <>
          {/* Decision Summary & Confidentiality Notice */}
          <section className="neu-glass rounded-[20px] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono opacity-75 tabular-nums">
                  <span>{data.decision.id}</span>
                  <span>·</span>
                  <span>v{data.decision.version}</span>
                  <span>·</span>
                  <span
                    className={
                      data.decision.status === 'Approved'
                        ? 'text-emerald-800 dark:text-emerald-400 font-semibold'
                        : data.decision.status === 'Reversed'
                          ? 'text-red-700 dark:text-red-400 font-semibold'
                          : 'text-amber-700 dark:text-[#FBD06A] font-semibold'
                    }
                  >
                    {data.decision.status}
                  </span>
                  <span>·</span>
                  <span>{data.decision.category}</span>
                  <span>·</span>
                  <span>Owner: {data.decision.owner_name}</span>
                </div>
                <h2 className="font-display text-xl font-medium">{data.decision.title}</h2>
                <p className="text-sm opacity-75 leading-relaxed">{data.decision.description}</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 text-center">
                <div className="neu-inset rounded-[13px] px-4 py-3">
                  <div className="font-mono text-base font-semibold text-[#B45309] dark:text-[#FBD06A] tabular-nums">
                    {data.summary.directCount}
                  </div>
                  <div className="mono-label text-[9.5px] opacity-65">DIRECT</div>
                </div>
                <div className="neu-inset rounded-[13px] px-4 py-3">
                  <div className="font-mono text-base font-semibold text-[#5B4CE0] dark:text-[#A598FF] tabular-nums">
                    {data.summary.indirectCount}
                  </div>
                  <div className="mono-label text-[9.5px] opacity-65">INDIRECT</div>
                </div>
                <div className="neu-inset rounded-[13px] px-4 py-3">
                  <div className="font-mono text-base font-semibold tabular-nums">
                    {data.summary.directTeams.length + data.summary.indirectTeams.length}
                  </div>
                  <div className="mono-label text-[9.5px] opacity-65">TEAMS</div>
                </div>
                <div className="neu-inset rounded-[13px] px-4 py-3">
                  <div className="font-mono text-base font-semibold tabular-nums">
                    {data.summary.affectedEmployeeCount}
                  </div>
                  <div className="mono-label text-[9.5px] opacity-65">PEOPLE</div>
                </div>
              </div>
            </div>

            <div
              className={`p-3.5 rounded-[14px] text-xs flex items-start gap-2.5 ${
                data.decision.is_redacted ? 'neu-chip' : 'neu-inset'
              }`}
            >
              {data.decision.is_redacted ? (
                <Lock className="w-4 h-4 text-[#D97706] dark:text-[#FBD06A] shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div className="font-medium">
                  {data.decision.is_redacted
                    ? `Confidential notes redacted for ${data.viewer.name} (${data.viewer.role})`
                    : `${data.decision.confidentiality_level} executive context`}
                </div>
                <p className="leading-relaxed opacity-85">
                  {data.decision.confidential_notes || 'No restricted notes.'}
                </p>
              </div>
            </div>

            {data.decision.status === 'Draft' && data.impacts.length === 0 && (
              <div className="p-4 rounded-[14px] neu-inset flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">
                    Draft decision — impact traversal not yet run
                  </div>
                  <p className="text-xs opacity-65 mt-0.5">
                    Approve to calculate direct and downstream impacts and dispatch stakeholder notifications.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleApproveNow}
                  disabled={approving}
                  className="neu-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-[11px] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {approving ? 'Analyzing...' : 'Approve & Calculate'}
                </button>
              </div>
            )}
          </section>

          {/* Executive Brief */}
          {brief && (
            <section className="neu-glass rounded-[20px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
                <div>
                  <div className="mono-label text-[11px]">::EXECUTIVE IMPACT BRIEF</div>
                  <p className="text-xs opacity-65 mt-0.5">
                    Synthesized strictly from verified dependency graph records
                    {brief.redactedForViewer ? ' · Confidential figures omitted' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateBrief}
                  disabled={briefLoading}
                  className="neu-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-xs font-medium cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-sm">
                <div className="space-y-3">
                  <div>
                    <div className="mono-label text-[10px] opacity-60 mb-1">SUMMARY</div>
                    <p className="text-xs opacity-90 leading-relaxed">{brief.executiveSummary}</p>
                  </div>
                  <div>
                    <div className="mono-label text-[10px] opacity-60 mb-1">
                      DEPENDENCY PROPAGATION
                    </div>
                    <p className="text-xs opacity-90 leading-relaxed">
                      {brief.cascadeExplanation}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mono-label text-[10px] opacity-60 mb-1">KEY BOTTLENECKS</div>
                    <ul className="space-y-1 text-xs opacity-85 list-disc pl-4">
                      {brief.criticalBottlenecks.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="mono-label text-[10px] opacity-60 mb-1">NEXT STEPS</div>
                    <ul className="space-y-1 text-xs opacity-85 list-disc pl-4">
                      {brief.recommendedNextSteps.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {brief.teamBriefs.length > 0 && (
                <div className="pt-4 border-t border-black/8 dark:border-white/8">
                  <div className="mono-label text-[10px] opacity-60 mb-2.5">IMPACT BY TEAM</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {brief.teamBriefs.map((tb) => (
                      <div key={tb.team} className="p-3.5 rounded-[14px] neu-inset">
                        <div className="text-xs font-semibold">{tb.team}</div>
                        <p className="text-xs opacity-75 mt-1 leading-relaxed">{tb.whyAffected}</p>
                        <p className="text-[11px] text-[#9A6500] dark:text-[#FBD06A] mt-1.5 font-medium">
                          {tb.priorityFocus}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Interactive Ripple Graph */}
          {data.impacts.length > 0 && <RippleGraph data={data} theme={theme} />}

          {/* Affected Work Items Breakdown Table */}
          {data.impacts.length > 0 && (
            <section className="neu-glass rounded-[20px] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-black/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="mono-label text-[11px]">::AFFECTED WORK ITEMS</div>
                  <p className="text-xs opacity-65 mt-0.5">
                    Direct teams: {data.summary.directTeams.join(', ') || 'None'} · Indirect teams:{' '}
                    {data.summary.indirectTeams.join(', ') || 'None'}
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 neu-inset rounded-[11px]">
                  {[
                    { key: 'all', label: `All (${data.impacts.length})` },
                    { key: 'direct', label: `Direct (${data.summary.directCount})` },
                    { key: 'indirect', label: `Indirect (${data.summary.indirectCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setImpactTab(tab.key as 'all' | 'direct' | 'indirect')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
                        impactTab === tab.key ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-black/8 dark:border-white/8 neu-inset mono-label text-[10px] opacity-65">
                      <th className="py-3 px-4">Work Item</th>
                      <th className="py-3 px-4">Tier</th>
                      <th className="py-3 px-4">Team & Owner</th>
                      <th className="py-3 px-4">Date Shift</th>
                      <th className="py-3 px-4">Risk</th>
                      <th className="py-3 px-4">Required Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/8 dark:divide-white/8 text-xs">
                    {filteredImpacts.map((imp) => (
                      <tr
                        key={imp.id}
                        className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium">{imp.work_item_title}</div>
                          <div className="font-mono text-[11px] opacity-60 mt-0.5">
                            {imp.work_item_id} · {imp.impact_path.join(' → ')}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums">
                          <span
                            className={
                              imp.impact_type === 'Direct'
                                ? 'text-[#B45309] dark:text-[#FBD06A] font-semibold'
                                : 'text-[#5B4CE0] dark:text-[#A598FF] font-medium'
                            }
                          >
                            {imp.impact_type} (Hop {imp.hop_distance})
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium">{imp.team}</div>
                          <div className="opacity-65">{imp.employee_name}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums opacity-85">
                          {imp.old_due_date} →{' '}
                          <span className="font-semibold text-[#B45309] dark:text-[#FBD06A]">
                            {imp.new_due_date}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium">
                          <span
                            className={
                              imp.risk_level === 'Critical'
                                ? 'text-red-700 dark:text-red-400'
                                : imp.risk_level === 'High'
                                  ? 'text-amber-700 dark:text-[#FBD06A]'
                                  : 'opacity-70'
                            }
                          >
                            {imp.risk_level}
                          </span>
                        </td>
                        <td className="py-3 px-4 opacity-85 max-w-md leading-relaxed">
                          {imp.recommended_action}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Affected Stakeholders & Generated Notifications */}
          {data.affectedEmployees.length > 0 && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="neu-glass rounded-[20px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-black/8 dark:border-white/8 neu-inset">
                  <div className="mono-label text-[11px]">
                    ::STAKEHOLDERS ({data.affectedEmployees.length})
                  </div>
                  <p className="text-xs opacity-65 mt-0.5">Targeted via work-item ownership</p>
                </div>
                <div className="divide-y divide-black/8 dark:divide-white/8">
                  {data.affectedEmployees.map((emp) => (
                    <div key={emp.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{emp.name}</div>
                        <div className="text-xs opacity-65">
                          {emp.team} · {emp.role}
                        </div>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums shrink-0">
                        <div
                          className={
                            emp.highestImpactType === 'Direct'
                              ? 'text-[#B45309] dark:text-[#FBD06A] font-semibold'
                              : 'text-[#5B4CE0] dark:text-[#A598FF] font-medium'
                          }
                        >
                          {emp.highestImpactType}
                        </div>
                        <div className="opacity-65">{emp.impactCount} task(s)</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="neu-glass rounded-[20px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-black/8 dark:border-white/8 neu-inset flex items-center justify-between">
                  <div>
                    <div className="mono-label text-[11px]">
                      ::TARGETED NOTIFICATIONS ({data.notifications.length})
                    </div>
                    <p className="text-xs opacity-65 mt-0.5">Role-scoped operational guidance</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('actions')}
                    className="mono-label text-[10.5px] text-[#9A6500] dark:text-[#FBD06A] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    MANAGE ALL
                  </button>
                </div>
                <div className="divide-y divide-black/8 dark:divide-white/8 max-h-96 overflow-y-auto">
                  {data.notifications.map((n) => (
                    <div key={n.id} className="px-5 py-3 space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono opacity-65 tabular-nums">
                        <span>
                          {n.employee_name} ({n.team})
                        </span>
                        <span>Due {n.deadline}</span>
                      </div>
                      <p className="text-xs opacity-90 leading-relaxed">{n.message}</p>
                      <div className="text-[11px] opacity-65 flex items-center gap-2">
                        <span>Ack: {n.ack_status}</span>
                        <span>·</span>
                        <span>{n.action_status}</span>
                        {n.is_redacted && (
                          <>
                            <span>·</span>
                            <span className="text-amber-700 dark:text-[#FBD06A]">
                              Confidential redacted
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
