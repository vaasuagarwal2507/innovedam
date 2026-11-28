import React, { useState } from 'react';
import { Check, Wand2 } from 'lucide-react';
import { api } from '../api/client';
import type { ConfidentialityLevel, Employee, PriorityLevel, WorkItem } from '../types';

interface CreateDecisionPageProps {
  employees: Employee[];
  workItems: WorkItem[];
  viewer: Employee | null;
  onCreated: (decisionId: string, approved: boolean) => void;
}

const EXAMPLE_DECISIONS = [
  {
    label: 'Product launch postponed by two weeks',
    title: 'Product launch postponed by 14 days',
    description:
      'Delay Platform v2.4 General Availability by 14 days to complete SSO security audit remediation and full failover verification.',
    confidential_notes:
      'CONFIDENTIAL: Shifts $185K of Q4 ARR recognition across 3 enterprise contracts and requires media agency rebooking approval.',
    category: 'Launch & Release',
    department: 'Product',
    priority: 'Critical' as PriorityLevel,
    confidentiality_level: 'Confidential' as ConfidentialityLevel,
    schedule_shift_days: 14,
    target_work_item_ids: ['WI-101', 'WI-103'],
  },
  {
    label: 'New payment gateway implementation',
    title: 'Dual-rail payment gateway rollout (Adyen + Stripe)',
    description:
      'Introduce Adyen as secondary payment rail for EU/APAC merchants with tokenized routing and dual-ledger reconciliation.',
    confidential_notes:
      'RESTRICTED: Negotiated 0.48% interchange-plus rate saving $610K/yr with $1.2M volume commitment.',
    category: 'Payments & Billing',
    department: 'Finance',
    priority: 'High' as PriorityLevel,
    confidentiality_level: 'Restricted' as ConfidentialityLevel,
    schedule_shift_days: 5,
    target_work_item_ids: ['WI-201'],
  },
  {
    label: 'Feature scope reduced',
    title: 'Feature scope reduced for Q1 analytics module',
    description:
      'Defer SQL formula builder and scheduled PDF exports from Q1 Cohort Analytics release to v2.1 to protect launch stability.',
    confidential_notes:
      'CONFIDENTIAL: Sales VP authorized up to 10% concession for 2 RFP accounts expecting PDF exports.',
    category: 'Scope & Roadmap',
    department: 'Product',
    priority: 'High' as PriorityLevel,
    confidentiality_level: 'Confidential' as ConfidentialityLevel,
    schedule_shift_days: 0,
    target_work_item_ids: ['WI-303'],
  },
  {
    label: 'Marketing campaign moved',
    title: 'Marketing campaign moved by 10 days for keynote sync',
    description:
      'Shift launch paid acquisition wave and co-marketing press embargo lift by +10 days to coincide with the industry summit.',
    confidential_notes:
      'INTERNAL: Partner co-op funding covers $65,000 of event spend if aligned with keynote window.',
    category: 'Marketing & GTM',
    department: 'Marketing',
    priority: 'Medium' as PriorityLevel,
    confidentiality_level: 'Internal' as ConfidentialityLevel,
    schedule_shift_days: 10,
    target_work_item_ids: ['WI-105', 'WI-104'],
  },
  {
    label: 'API change approved',
    title: 'Core Public API v3 breaking schema change approved',
    description:
      'Enforce strict ISO-8601 UTC timestamps and cursor pagination across v3 endpoints with a 90-day v2 deprecation window.',
    confidential_notes:
      'INTERNAL: Cuts p99 read load 38% and avoids a $90K/yr read-replica upgrade.',
    category: 'Architecture & API',
    department: 'Engineering',
    priority: 'Critical' as PriorityLevel,
    confidentiality_level: 'Internal' as ConfidentialityLevel,
    schedule_shift_days: 4,
    target_work_item_ids: ['WI-301'],
  },
  {
    label: 'Delivery deadline changed',
    title: 'Enterprise onboarding delivery deadline moved up 7 days',
    description:
      'Accelerate Redwood Logistics & Beacon Health dedicated tenant provisioning and live onboarding workshops by 7 days ahead of client fiscal freeze.',
    confidential_notes:
      'CONFIDENTIAL: Unlocks $420K multi-year upfront prepayment and eliminates late SLA penalty.',
    category: 'Delivery & Operations',
    department: 'Sales',
    priority: 'Critical' as PriorityLevel,
    confidentiality_level: 'Confidential' as ConfidentialityLevel,
    schedule_shift_days: -7,
    target_work_item_ids: ['WI-305', 'WI-304'],
  },
];

const INPUT_CLASS = 'w-full px-3.5 py-2.5 text-sm neu-input rounded-[11px] placeholder:opacity-55';

export function CreateDecisionPage({
  employees,
  workItems,
  viewer,
  onCreated,
}: CreateDecisionPageProps) {
  const [nlPrompt, setNlPrompt] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseMessage, setParseMessage] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [confidentialNotes, setConfidentialNotes] = useState('');
  const [category, setCategory] = useState('Launch & Release');
  const [department, setDepartment] = useState('Product');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [confidentiality, setConfidentiality] = useState<ConfidentialityLevel>('Confidential');
  const [effectiveDate, setEffectiveDate] = useState('2026-11-28');
  const [ownerId, setOwnerId] = useState(viewer?.id ?? 'EMP-001');
  const [shiftDaysText, setShiftDaysText] = useState<string>('14');
  const [selectedWorkItems, setSelectedWorkItems] = useState<string[]>(['WI-101']);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (preset: (typeof EXAMPLE_DECISIONS)[number]) => {
    setTitle(preset.title);
    setDescription(preset.description);
    setConfidentialNotes(preset.confidential_notes);
    setCategory(preset.category);
    setDepartment(preset.department);
    setPriority(preset.priority);
    setConfidentiality(preset.confidentiality_level);
    setShiftDaysText(String(preset.schedule_shift_days));
    setSelectedWorkItems(preset.target_work_item_ids);
    setParseMessage(null);
    setError(null);
  };

  const handleInterpret = async () => {
    if (nlPrompt.trim().length < 5) {
      setError('Enter a decision note of at least 5 characters first.');
      return;
    }
    setParsing(true);
    setError(null);
    setParseMessage(null);
    try {
      const parsed = await api.interpretDecision(nlPrompt.trim());
      setTitle(parsed.title);
      setDescription(parsed.description);
      setCategory(parsed.category);
      setDepartment(parsed.department);
      setPriority(parsed.priority);
      setConfidentiality(parsed.confidentiality_level);
      setShiftDaysText(String(parsed.schedule_shift_days));
      setSelectedWorkItems(parsed.suggested_work_item_ids);
      setParseMessage(parsed.reasoning);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse decision notes.');
    } finally {
      setParsing(false);
    }
  };

  const toggleWorkItem = (id: string) => {
    setSelectedWorkItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (status: 'Draft' | 'Approved') => {
    setError(null);
    if (title.trim().length < 3 || description.trim().length < 5) {
      setError('Please enter both a decision title and operational description.');
      return;
    }
    const parsedShift = Number(shiftDaysText);
    const shiftDays = Number.isFinite(parsedShift)
      ? Math.max(-90, Math.min(180, Math.round(parsedShift)))
      : 0;

    setSubmitting(true);
    try {
      const res = await api.createDecision({
        title: title.trim(),
        description: description.trim(),
        confidential_notes: confidentialNotes.trim(),
        category,
        department,
        status,
        priority,
        effective_date: effectiveDate,
        owner_id: ownerId,
        confidentiality_level: confidentiality,
        schedule_shift_days: shiftDays,
        target_work_item_ids: selectedWorkItems,
      });
      onCreated(res.decision.id, status === 'Approved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create decision.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-4 border-b border-black/10 dark:border-white/10">
        <div className="mono-label text-[11px] opacity-65">::DECISION INPUT CENTER</div>
        <h2 className="font-display text-2xl font-light tracking-[-0.02em] mt-1">
          Log a Business Decision
        </h2>
        <p className="text-sm opacity-70 mt-1">
          Select a template, parse meeting notes, or enter decision parameters directly to map downstream impacts.
        </p>
      </div>

      {/* Templates */}
      <section className="space-y-3">
        <div className="mono-label text-[11px] opacity-65">::COMMON SCENARIOS</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {EXAMPLE_DECISIONS.map((ex) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => applyPreset(ex)}
              className="neu-btn text-left px-4 py-3.5 rounded-[15px] cursor-pointer"
            >
              <div className="text-xs font-medium">{ex.label}</div>
              <div className="text-[11px] opacity-65 mt-1 font-mono tabular-nums">
                {ex.department} ·{' '}
                {ex.schedule_shift_days > 0
                  ? `+${ex.schedule_shift_days}d`
                  : `${ex.schedule_shift_days}d`}{' '}
                · {ex.priority}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Quick Draft from Notes */}
      <section className="neu-glass rounded-[20px] p-5 space-y-3">
        <div>
          <div className="mono-label text-[11px] opacity-65">::MEETING NOTES PARSER</div>
          <p className="text-xs opacity-70 mt-1">
            Paste a plain-text decision summary to pre-fill fields and match existing work items from the catalog.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={nlPrompt}
            onChange={(e) => setNlPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleInterpret();
              }
            }}
            placeholder='e.g. "Push the Platform v2.4 release back 3 weeks due to enterprise SSO load testing findings"'
            className={`flex-1 ${INPUT_CLASS}`}
          />
          <button
            type="button"
            onClick={handleInterpret}
            disabled={parsing}
            className="neu-btn-amber inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[11px] text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            {parsing ? 'Parsing...' : 'Parse Notes'}
          </button>
        </div>
        {parseMessage && <p className="text-xs opacity-80 pt-1">{parseMessage}</p>}
      </section>

      {/* Main Structured Form */}
      <section className="neu-glass rounded-[20px] p-6 space-y-5">
        {error && (
          <div className="p-3.5 rounded-[12px] bg-red-500/10 border border-red-400/50 text-xs text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              DECISION TITLE
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Product launch postponed by 14 days"
              className={INPUT_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              OPERATIONAL DESCRIPTION
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what changed and what teams need to adjust..."
              className={INPUT_CLASS}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              CONFIDENTIAL NOTES (ADMINS & OWNER ONLY)
            </label>
            <textarea
              rows={2}
              value={confidentialNotes}
              onChange={(e) => setConfidentialNotes(e.target.value)}
              placeholder="Optional budget, ARR, contract margin, or executive board context..."
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">CATEGORY</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="Launch & Release">Launch & Release</option>
              <option value="Architecture & API">Architecture & API</option>
              <option value="Payments & Billing">Payments & Billing</option>
              <option value="Scope & Roadmap">Scope & Roadmap</option>
              <option value="Marketing & GTM">Marketing & GTM</option>
              <option value="Delivery & Operations">Delivery & Operations</option>
            </select>
          </div>

          <div>
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">DEPARTMENT</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className={INPUT_CLASS}
            >
              {[
                'Product',
                'Engineering',
                'QA',
                'Marketing',
                'Sales',
                'Support',
                'Security',
                'Finance',
              ].map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">PRIORITY</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className={INPUT_CLASS}
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div>
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              CONFIDENTIALITY
            </label>
            <select
              value={confidentiality}
              onChange={(e) => setConfidentiality(e.target.value as ConfidentialityLevel)}
              className={INPUT_CLASS}
            >
              <option value="Public">Public</option>
              <option value="Internal">Internal</option>
              <option value="Confidential">Confidential (Redacted for Members)</option>
              <option value="Restricted">Restricted (Admin & Owner Only)</option>
            </select>
          </div>

          <div>
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              SCHEDULE SHIFT (DAYS)
            </label>
            <input
              type="number"
              min={-90}
              max={180}
              value={shiftDaysText}
              onChange={(e) => setShiftDaysText(e.target.value)}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>

          <div>
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              EFFECTIVE DATE
            </label>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>

          <div className="md:col-span-2">
            <label className="block mono-label text-[10.5px] opacity-70 mb-1.5">
              DECISION OWNER
            </label>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className={INPUT_CLASS}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} — {emp.role} ({emp.team})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Directly Affected Seed Work Items */}
        <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="mono-label text-[10.5px]">::DIRECTLY LINKED WORK ITEMS</div>
              <p className="text-xs opacity-65 mt-0.5">
                Choose the entry tasks for dependency traversal. Downstream ripples are calculated automatically.
              </p>
            </div>
            <span className="font-mono text-xs opacity-75 tabular-nums">
              {selectedWorkItems.length} selected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
            {workItems.map((wi) => {
              const checked = selectedWorkItems.includes(wi.id);
              return (
                <button
                  key={wi.id}
                  type="button"
                  onClick={() => toggleWorkItem(wi.id)}
                  className={`flex items-start gap-2.5 p-3 rounded-[12px] text-left transition-all cursor-pointer ${
                    checked ? 'neu-chip !border-[#F59E0B]' : 'neu-inset hover:brightness-[0.98]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 mt-0.5 rounded-[5px] flex items-center justify-center shrink-0 border ${
                      checked
                        ? 'bg-[#22211E] dark:bg-[#FBD06A] border-[#22211E] dark:border-[#FBD06A] text-[#F4F0E9] dark:text-[#22211E]'
                        : 'border-black/25 dark:border-white/25'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-medium leading-snug">{wi.title}</div>
                    <div className="text-[11px] opacity-65 font-mono mt-0.5 tabular-nums">
                      {wi.id} · {wi.team} · Due {wi.due_date}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Submission Row */}
        <div className="pt-4 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('Draft')}
            className="neu-btn px-4 py-2.5 rounded-[11px] text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit('Approved')}
            className="neu-btn-primary px-5 py-2.5 rounded-[11px] text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Analyzing Dependencies...' : 'Approve & Calculate Ripple'}
          </button>
        </div>
      </section>
    </div>
  );
}
