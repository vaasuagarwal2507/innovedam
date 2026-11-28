import React, { useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { ArrowRight, GitBranch, Layers, Maximize2, X } from 'lucide-react';
import type { Decision, ImpactAnalysisPayload, ImpactRecord } from '../types';
import type { ThemeMode } from './Layout';

interface DecisionNodeData {
  kind: 'decision';
  decision: Decision;
  directCount: number;
  indirectCount: number;
  [key: string]: unknown;
}

interface ImpactNodeData {
  kind: 'impact';
  impact: ImpactRecord;
  selected: boolean;
  [key: string]: unknown;
}

function DecisionNode({ data }: NodeProps<Node<DecisionNodeData>>) {
  const { decision, directCount, indirectCount } = data;
  const shiftLabel =
    decision.schedule_shift_days > 0
      ? `+${decision.schedule_shift_days}d delay`
      : decision.schedule_shift_days < 0
        ? `${decision.schedule_shift_days}d earlier`
        : 'Scope change';

  return (
    <div className="w-[272px] rounded-[16px] neu-btn-primary border border-[#7C6CF2]/60 p-4">
      <div className="flex items-center justify-between text-[11px] opacity-75 font-mono mb-1.5">
        <span>
          {decision.id} · v{decision.version}
        </span>
        <span>{decision.status}</span>
      </div>
      <div className="font-display text-sm font-medium leading-snug mb-2">{decision.title}</div>
      <div className="flex items-center gap-2 text-xs opacity-80 tabular-nums">
        <span>{decision.department}</span>
        <span aria-hidden="true">·</span>
        <span>{shiftLabel}</span>
      </div>
      <div className="mt-3 pt-2.5 border-t border-white/15 dark:border-black/15 flex items-center justify-between text-[11px] opacity-80 font-mono tabular-nums">
        <span>Direct: {directCount}</span>
        <span>Indirect: {indirectCount}</span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !bg-[#7C6CF2] !border-2 !border-[#F4F0E9] dark:!border-[#1A1916]"
      />
    </div>
  );
}

function ImpactNode({ data }: NodeProps<Node<ImpactNodeData>>) {
  const { impact, selected } = data;
  const isDirect = impact.impact_type === 'Direct';
  const dateChanged = impact.old_due_date !== impact.new_due_date;

  return (
    <div
      className={`w-[262px] rounded-[16px] p-3.5 transition-all cursor-pointer neu-glass ${
        isDirect
          ? selected
            ? '!border-2 !border-[#F59E0B] ring-4 ring-[#F59E0B]/20'
            : '!border-2 !border-[#F59E0B]/75 hover:!border-[#F59E0B]'
          : selected
            ? '!border-2 !border-[#7C6CF2] ring-4 ring-[#7C6CF2]/20'
            : 'hover:!border-[#7C6CF2]/70'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className={`!w-2 !h-2 !border-2 !border-[#F4F0E9] dark:!border-[#1A1916] ${
          isDirect ? '!bg-[#F59E0B]' : '!bg-[#7C6CF2]'
        }`}
      />
      <div className="flex items-center justify-between text-[11px] font-mono mb-1 tabular-nums">
        <span
          className={
            isDirect
              ? 'text-[#B45309] dark:text-[#FBD06A] font-semibold'
              : 'text-[#5B4CE0] dark:text-[#A598FF] font-medium'
          }
        >
          {impact.impact_type} · Hop {impact.hop_distance}
        </span>
        <span className="opacity-60">{impact.work_item_id}</span>
      </div>

      <div className="font-display text-[13px] font-medium text-[#22211E] dark:text-[#F3F0E9] leading-snug line-clamp-2 mb-1.5">
        {impact.work_item_title}
      </div>

      <div className="flex items-center gap-1.5 text-xs opacity-75 truncate">
        <span className="font-medium">{impact.team}</span>
        <span aria-hidden="true">·</span>
        <span className="truncate">{impact.employee_name}</span>
      </div>

      <div className="mt-2.5 pt-2 border-t border-black/10 dark:border-white/10 flex items-center justify-between text-[11px] font-mono tabular-nums">
        <span
          className={
            impact.risk_level === 'Critical'
              ? 'text-red-700 dark:text-red-400 font-semibold'
              : impact.risk_level === 'High'
                ? 'text-amber-700 dark:text-amber-400 font-medium'
                : 'opacity-65'
          }
        >
          {impact.risk_level} risk
        </span>
        <span className="opacity-80">
          {dateChanged
            ? `${impact.old_due_date.slice(5)} → ${impact.new_due_date.slice(5)}`
            : impact.new_due_date}
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className={`!w-2 !h-2 !border-2 !border-[#F4F0E9] dark:!border-[#1A1916] ${
          isDirect ? '!bg-[#F59E0B]' : '!bg-[#8E897E]'
        }`}
      />
    </div>
  );
}

const nodeTypes = {
  decisionNode: DecisionNode,
  impactNode: ImpactNode,
};

interface RippleGraphProps {
  data: ImpactAnalysisPayload;
  theme: ThemeMode;
  onSelectImpact?: (impact: ImpactRecord | null) => void;
}

export function RippleGraph({ data, theme, onSelectImpact }: RippleGraphProps) {
  const [layoutMode, setLayoutMode] = useState<'layered' | 'radial'>('layered');
  const [selectedImpactId, setSelectedImpactId] = useState<string | null>(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    setSelectedImpactId(null);
  }, [data.decision.id, data.decision.version]);

  const selectedImpact = useMemo(
    () => data.impacts.find((i) => i.work_item_id === selectedImpactId) ?? null,
    [data.impacts, selectedImpactId]
  );

  const { nodes, edges } = useMemo(() => {
    const builtNodes: Node[] = [];
    const byHop = new Map<number, ImpactRecord[]>();

    for (const imp of data.impacts) {
      const list = byHop.get(imp.hop_distance) ?? [];
      list.push(imp);
      byHop.set(imp.hop_distance, list);
    }

    const hops = Array.from(byHop.keys()).sort((a, b) => a - b);

    if (layoutMode === 'layered') {
      const maxRows = Math.max(1, ...Array.from(byHop.values()).map((arr) => arr.length));
      const totalHeight = Math.max(420, maxRows * 168);

      builtNodes.push({
        id: data.decision.id,
        type: 'decisionNode',
        position: { x: 24, y: totalHeight / 2 - 75 },
        data: {
          kind: 'decision',
          decision: data.decision,
          directCount: data.summary.directCount,
          indirectCount: data.summary.indirectCount,
        },
      });

      hops.forEach((hop) => {
        const list = byHop.get(hop) ?? [];
        const colX = 340 * hop;
        const colHeight = list.length * 168;
        const startY = (totalHeight - colHeight) / 2 + 20;

        list.forEach((imp, idx) => {
          builtNodes.push({
            id: imp.work_item_id,
            type: 'impactNode',
            position: { x: colX, y: startY + idx * 168 },
            data: {
              kind: 'impact',
              impact: imp,
              selected: selectedImpactId === imp.work_item_id,
            },
          });
        });
      });
    } else {
      const centerX = 520;
      const centerY = 380;

      builtNodes.push({
        id: data.decision.id,
        type: 'decisionNode',
        position: { x: centerX - 134, y: centerY - 70 },
        data: {
          kind: 'decision',
          decision: data.decision,
          directCount: data.summary.directCount,
          indirectCount: data.summary.indirectCount,
        },
      });

      hops.forEach((hop) => {
        const list = byHop.get(hop) ?? [];
        const radius = hop === 1 ? 330 : 330 + (hop - 1) * 280;
        list.forEach((imp, idx) => {
          const angle = (2 * Math.PI * idx) / Math.max(1, list.length) - Math.PI / 2;
          builtNodes.push({
            id: imp.work_item_id,
            type: 'impactNode',
            position: {
              x: centerX + radius * Math.cos(angle) - 129,
              y: centerY + radius * Math.sin(angle) - 65,
            },
            data: {
              kind: 'impact',
              impact: imp,
              selected: selectedImpactId === imp.work_item_id,
            },
          });
        });
      });
    }

    const builtEdges: Edge[] = data.graphEdges.map((e) => {
      const isDirectFromDecision = e.source === data.decision.id;
      const strokeColor = e.isCycleBackEdge
        ? '#7C6CF2'
        : isDirectFromDecision
          ? '#F59E0B'
          : isDark
            ? '#7F8492'
            : '#8E897E';

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: e.isCycleBackEdge ? `${e.dependencyType} (cycle)` : e.dependencyType,
        animated: false,
        style: {
          stroke: strokeColor,
          strokeWidth: isDirectFromDecision ? 2.2 : 1.5,
          strokeDasharray: e.isCycleBackEdge ? '5 4' : undefined,
        },
        labelStyle: {
          fontSize: 11,
          fill: isDark ? '#DDD9D0' : '#4E4B44',
          fontFamily: 'JetBrains Mono, monospace',
        },
        labelBgStyle: {
          fill: isDark ? '#1A1C21' : '#F4F0E9',
          fillOpacity: 0.92,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: strokeColor,
        },
      };
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [data, layoutMode, selectedImpactId, isDark]);

  return (
    <div className="neu-glass rounded-[20px] overflow-hidden">
      {/* Graph Toolbar */}
      <div className="px-5 py-3.5 border-b border-black/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs opacity-85 flex-wrap">
          <span className="mono-label text-[11px] opacity-100">::DEPENDENCY GRAPH</span>
          <span className="opacity-30" aria-hidden="true">
            |
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#7C6CF2] inline-block" />
            Decision
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] inline-block" />
            Direct (Hop 1)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full border border-[#7C6CF2] inline-block" />
            Indirect (Hop 2+)
          </span>
          {data.summary.cyclesHandled > 0 && (
            <span className="inline-flex items-center gap-1 opacity-70 font-mono">
              <GitBranch className="w-3 h-3" />
              {data.summary.cyclesHandled} cycle guarded
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 neu-inset rounded-[11px]">
          <button
            type="button"
            onClick={() => setLayoutMode('layered')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
              layoutMode === 'layered' ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Cascade
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('radial')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] transition-all whitespace-nowrap cursor-pointer ${
              layoutMode === 'radial' ? 'neu-btn-amber' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Radial
          </button>
        </div>
      </div>

      {/* Canvas + Inspector Split */}
      <div className="relative h-[540px] w-full flex">
        <div className="flex-1 h-full neu-inset">
          <ReactFlow
            key={`${data.decision.id}-${data.decision.version}-${layoutMode}`}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.35}
            maxZoom={1.6}
            onNodeClick={(_evt, node) => {
              if (node.type === 'impactNode') {
                setSelectedImpactId(node.id);
                const found = data.impacts.find((i) => i.work_item_id === node.id) ?? null;
                onSelectImpact?.(found);
              } else {
                setSelectedImpactId(null);
                onSelectImpact?.(null);
              }
            }}
            onPaneClick={() => {
              setSelectedImpactId(null);
              onSelectImpact?.(null);
            }}
          >
            <Background color={isDark ? '#2E313A' : '#C7C1B5'} gap={24} size={1} />
            <Controls showInteractive={false} />
            <MiniMap
              nodeColor={(n) => {
                if (n.type === 'decisionNode') return '#7C6CF2';
                const d = n.data as ImpactNodeData;
                return d?.impact?.impact_type === 'Direct' ? '#F59E0B' : '#8E897E';
              }}
              maskColor={isDark ? 'rgba(15, 16, 20, 0.72)' : 'rgba(233, 229, 221, 0.72)'}
            />
          </ReactFlow>
        </div>

        {/* Node Detail Inspector Panel */}
        {selectedImpact && (
          <aside className="w-full sm:w-96 neu-glass-popover border-l border-black/10 dark:border-white/10 h-full overflow-y-auto p-5 shrink-0 absolute sm:static right-0 top-0 z-20">
            <div className="flex items-start justify-between gap-2 pb-4 border-b border-black/10 dark:border-white/10">
              <div>
                <div className="text-xs font-mono opacity-65 tabular-nums">
                  {selectedImpact.work_item_id} · {selectedImpact.impact_type} · Hop{' '}
                  {selectedImpact.hop_distance}
                </div>
                <h3 className="font-display text-base font-medium mt-1">
                  {selectedImpact.work_item_title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedImpactId(null);
                  onSelectImpact?.(null);
                }}
                className="neu-btn w-7 h-7 rounded-[8px] inline-flex items-center justify-center cursor-pointer"
                aria-label="Close node details"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="py-4 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="neu-inset rounded-[11px] p-2.5">
                  <div className="mono-label text-[9.5px] opacity-60">OWNER</div>
                  <div className="font-medium mt-0.5">{selectedImpact.employee_name}</div>
                  <div className="opacity-65">{selectedImpact.employee_role}</div>
                </div>
                <div className="neu-inset rounded-[11px] p-2.5">
                  <div className="mono-label text-[9.5px] opacity-60">TEAM & RISK</div>
                  <div className="font-medium mt-0.5">{selectedImpact.team}</div>
                  <div
                    className={`font-medium ${
                      selectedImpact.risk_level === 'Critical'
                        ? 'text-red-700 dark:text-red-400'
                        : selectedImpact.risk_level === 'High'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'opacity-70'
                    }`}
                  >
                    {selectedImpact.risk_level} risk
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-black/10 dark:border-white/10">
                <div className="mono-label text-[10px] opacity-60 mb-1">SCHEDULE & PRIORITY</div>
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                  <span>{selectedImpact.old_due_date}</span>
                  <ArrowRight className="w-3.5 h-3.5 opacity-50" />
                  <span className="font-semibold text-[#B45309] dark:text-[#FBD06A]">
                    {selectedImpact.new_due_date}
                  </span>
                  <span className="opacity-30">|</span>
                  <span>
                    {selectedImpact.old_priority} → {selectedImpact.new_priority}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-black/10 dark:border-white/10">
                <div className="mono-label text-[10px] opacity-60 mb-1.5">DEPENDENCY PATH</div>
                <ol className="space-y-1.5">
                  {selectedImpact.dependency_chain_labels.map((step, i) => (
                    <li
                      key={i}
                      className="text-xs font-mono neu-inset px-3 py-1.5 rounded-[9px]"
                    >
                      {i + 1}. {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-3 border-t border-black/10 dark:border-white/10">
                <div className="mono-label text-[10px] opacity-60 mb-1">IMPACT REASON</div>
                <p className="text-xs leading-relaxed opacity-85">{selectedImpact.reason}</p>
              </div>

              <div className="pt-3 border-t border-black/10 dark:border-white/10">
                <div className="mono-label text-[10px] opacity-60 mb-1">RECOMMENDED ACTION</div>
                <p className="text-xs leading-relaxed opacity-90">
                  {selectedImpact.recommended_action}
                </p>
              </div>
            </div>
          </aside>
        )}
      </div>

      <div className="px-5 py-2.5 neu-inset border-t border-black/8 dark:border-white/8 text-xs opacity-75 flex items-center justify-between">
        <span>
          Select any node to inspect dependency path, assignee, schedule shift, and required action.
        </span>
        <span className="font-mono tabular-nums">
          {data.summary.totalImpacts} nodes · {data.graphEdges.length} edges
        </span>
      </div>
    </div>
  );
}
