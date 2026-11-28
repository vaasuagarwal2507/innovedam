import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import type { ThemeMode } from '../components/Layout';
import type { AnalyticsPayload } from '../types';

interface AnalyticsPageProps {
  theme: ThemeMode;
  refreshTrigger: number;
}

const ACTION_PIE_COLORS = ['#F6B733', '#7C6CF2', '#22211E', '#B91C1C'];
const ACTION_PIE_COLORS_DARK = ['#FBD06A', '#9A8CF7', '#D6D1C7', '#EF4444'];
const RISK_COLORS: Record<string, string> = {
  Critical: '#B91C1C',
  High: '#F59E0B',
  Medium: '#7C6CF2',
  Low: '#A8A297',
};
const RISK_COLORS_DARK: Record<string, string> = {
  Critical: '#EF4444',
  High: '#FBD06A',
  Medium: '#9A8CF7',
  Low: '#767166',
};

export function AnalyticsPage({ theme, refreshTrigger }: AnalyticsPageProps) {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(245,242,235,0.1)' : 'rgba(34,33,30,0.1)';
  const tickColor = isDark ? '#A9A49A' : '#5F5B53';
  const tooltipStyle = {
    backgroundColor: isDark ? 'rgba(22, 24, 29, 0.94)' : 'rgba(250, 247, 242, 0.96)',
    borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(34,33,30,0.12)',
    color: isDark ? '#F3F0E9' : '#22211E',
    borderRadius: '12px',
    fontSize: '12px',
    backdropFilter: 'blur(14px)',
  };
  const tooltipItemStyle = { color: isDark ? '#F3F0E9' : '#22211E' };
  const tooltipLabelStyle = { color: isDark ? '#FBD06A' : '#22211E', fontWeight: 600 };

  const pieColors = isDark ? ACTION_PIE_COLORS_DARK : ACTION_PIE_COLORS;
  const riskPalette = isDark ? RISK_COLORS_DARK : RISK_COLORS;

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAnalytics()
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  if (loading || !data) {
    return (
      <div className="space-y-6">
        <div className="h-24 neu-glass rounded-[20px] animate-pulse" />
        <div className="h-80 neu-glass rounded-[20px] animate-pulse" />
      </div>
    );
  }

  const { summary, impactsByDepartment, bottlenecks, riskBreakdown, actionStatusBreakdown } = data;

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="pb-4 border-b border-black/10 dark:border-white/10">
        <div className="mono-label text-[11px] opacity-65">::ORGANIZATIONAL ANALYTICS</div>
        <h2 className="font-display text-2xl font-light tracking-[-0.02em] mt-1">
          Ripple Exposure & Bottlenecks
        </h2>
        <p className="text-xs opacity-70 mt-0.5">
          Department ripple exposure, response rates, and structural dependency bottlenecks.
        </p>
      </div>

      {/* Unified KPI Ledger */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="neu-glass rounded-[18px] p-4.5">
          <div className="mono-label text-[10px] opacity-65">ACKNOWLEDGEMENT RATE</div>
          <div className="font-display text-3xl font-light tabular-nums mt-1.5">
            {summary.ackRate}%
          </div>
          <div className="text-xs opacity-65 mt-1">Across active stakeholder alerts</div>
        </div>

        <div className="neu-glass rounded-[18px] p-4.5">
          <div className="mono-label text-[10px] opacity-65">ACTION COMPLETION</div>
          <div className="font-display text-3xl font-light text-emerald-800 dark:text-emerald-400 tabular-nums mt-1.5">
            {summary.completionRate}%
          </div>
          <div className="text-xs opacity-65 mt-1 tabular-nums">
            {summary.overdueCount} overdue action(s)
          </div>
        </div>

        <div className="neu-glass rounded-[18px] p-4.5">
          <div className="mono-label text-[10px] opacity-65">INDIRECT RIPPLE RATIO</div>
          <div className="font-display text-3xl font-light text-[#B45309] dark:text-[#FBD06A] tabular-nums mt-1.5">
            {summary.indirectRatio}%
          </div>
          <div className="text-xs opacity-65 mt-1 tabular-nums">
            {summary.directRatio}% direct · {summary.indirectRatio}% downstream
          </div>
        </div>

        <div className="neu-glass rounded-[18px] p-4.5">
          <div className="mono-label text-[10px] opacity-65">AVG. SCHEDULE SHIFT</div>
          <div className="font-display text-3xl font-light tabular-nums mt-1.5">
            {summary.avgScheduleShiftDays}d
          </div>
          <div className="text-xs opacity-65 mt-1 tabular-nums">
            {summary.totalWorkItems} tasks · {summary.totalDependencies} edges
          </div>
        </div>
      </section>

      {/* Row 1 */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="neu-glass rounded-[20px] p-5">
          <div className="mb-4">
            <div className="mono-label text-[11px]">::IMPACTS PER DEPARTMENT</div>
            <p className="text-xs opacity-65 mt-0.5">
              Compares direct decision changes against downstream dependency cascades
            </p>
          </div>
          <div className="h-72 w-full neu-inset rounded-[14px] p-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={impactsByDepartment}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: tickColor }} />
                <Bar dataKey="direct" name="Direct" stackId="a" fill="#F59E0B" />
                <Bar
                  dataKey="indirect"
                  name="Indirect"
                  stackId="a"
                  fill={isDark ? '#9A8CF7' : '#7C6CF2'}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="neu-glass rounded-[20px] p-5">
          <div className="mb-4">
            <div className="mono-label text-[11px]">::ACK & COMPLETION RATES (%)</div>
            <p className="text-xs opacity-65 mt-0.5">
              Compares notification acknowledgement speed against task execution completion
            </p>
          </div>
          <div className="h-72 w-full neu-inset rounded-[14px] p-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={impactsByDepartment}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="department"
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: tickColor }} />
                <Bar
                  dataKey="ackRate"
                  name="Acknowledged %"
                  fill={isDark ? '#7F8492' : '#8E897E'}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="completionRate"
                  name="Completed %"
                  fill="#F6B733"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 2 */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="neu-glass rounded-[20px] p-5">
          <div className="mb-4">
            <div className="mono-label text-[11px]">::ACTION EXECUTION STATUS</div>
            <p className="text-xs opacity-65 mt-0.5">
              Live status distribution across all active (non-superseded) stakeholder notifications
            </p>
          </div>
          <div className="h-64 w-full neu-inset rounded-[14px] p-2 flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={actionStatusBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                  stroke={isDark ? '#141519' : '#EAE6DE'}
                >
                  {actionStatusBreakdown.map((_entry, idx) => (
                    <Cell key={idx} fill={pieColors[idx % pieColors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: tickColor }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="neu-glass rounded-[20px] p-5">
          <div className="mb-4">
            <div className="mono-label text-[11px]">::IMPACT RISK SEVERITY</div>
            <p className="text-xs opacity-65 mt-0.5">
              Active impacts grouped by computed dependency risk level
            </p>
          </div>
          <div className="h-64 w-full neu-inset rounded-[14px] p-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={riskBreakdown}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="risk"
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  itemStyle={tooltipItemStyle}
                  labelStyle={tooltipLabelStyle}
                />
                <Bar dataKey="count" name="Active Impacts" radius={[4, 4, 0, 0]}>
                  {riskBreakdown.map((entry) => (
                    <Cell key={entry.risk} fill={riskPalette[entry.risk] ?? '#8E897E'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Dependency Bottleneck Work Items Table */}
      <section className="neu-glass rounded-[20px] overflow-hidden">
        <div className="px-5 py-4 border-b border-black/8 dark:border-white/8 neu-inset">
          <div className="mono-label text-[11px]">::STRUCTURAL DEPENDENCY BOTTLENECKS</div>
          <p className="text-xs opacity-65 mt-0.5">
            Work items with the highest downstream dependency fan-out and active ripple frequency across decisions
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-black/8 dark:border-white/8 neu-inset mono-label text-[10px] opacity-65">
                <th className="py-3 px-5">Work Item</th>
                <th className="py-3 px-4">Team & Owner</th>
                <th className="py-3 px-4">Program</th>
                <th className="py-3 px-4 text-right">Downstream Edges</th>
                <th className="py-3 px-4 text-right">Active Ripple Hits</th>
                <th className="py-3 px-5 text-right">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/8 dark:divide-white/8 text-xs">
              {bottlenecks.map((b) => (
                <tr key={b.id} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03]">
                  <td className="py-3 px-5">
                    <div className="font-medium">{b.title}</div>
                    <div className="font-mono text-[11px] opacity-60">
                      {b.id} · {b.priority} Priority
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-medium">{b.team}</div>
                    <div className="opacity-65">{b.owner}</div>
                  </td>
                  <td className="py-3 px-4 opacity-80 whitespace-nowrap">{b.program}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                    {b.downstreamDependencies}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-[#B45309] dark:text-[#FBD06A] tabular-nums">
                    {b.activeImpactHits}
                  </td>
                  <td className="py-3 px-5 text-right font-mono opacity-65 tabular-nums whitespace-nowrap">
                    {b.dueDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
