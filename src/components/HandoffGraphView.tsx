import { useState } from 'react';
import { computeExecutionWaves } from '../lib/orchestration';
import type { WorkspaceState } from '../types/domain';

interface HandoffGraphViewProps {
  state: WorkspaceState;
  onSelectTask: (taskId: string) => void;
}

export function HandoffGraphView({ state, onSelectTask }: HandoffGraphViewProps) {
  const [channelFilter, setChannelFilter] = useState<'all' | 'delegation' | 'review' | 'cross_team' | 'escalation'>('all');
  const wavePlan = computeExecutionWaves(state.tasks);

  // Lay out agents cleanly inside balanced team frames so edges avoid passing behind cards.
  const nodePositions = new Map<string, { x: number; y: number }>();
  const teamIds = state.teams.map((t) => t.id);

  teamIds.forEach((teamId, tIdx) => {
    const teamAgents = state.agents.filter((a) => a.teamId === teamId);
    const frameX = teamIds.length === 1 ? 250 : 40 + tIdx * 430;
    const frameCenter = frameX + 195;

    if (teamAgents.length === 1) {
      nodePositions.set(teamAgents[0].id, { x: frameCenter, y: 230 });
    } else if (teamAgents.length === 2) {
      nodePositions.set(teamAgents[0].id, { x: frameCenter, y: 145 });
      nodePositions.set(teamAgents[1].id, { x: frameCenter, y: 315 });
    } else if (teamAgents.length === 3) {
      nodePositions.set(teamAgents[0].id, { x: frameCenter, y: 120 });
      nodePositions.set(teamAgents[1].id, { x: frameX + 100, y: 295 });
      nodePositions.set(teamAgents[2].id, { x: frameX + 290, y: 295 });
    } else {
      const startY = 120;
      const rows = Math.ceil(teamAgents.length / 2);
      const rowGap = Math.max(96, Math.min(135, 290 / Math.max(1, rows - 1)));
      teamAgents.forEach((agent, aIdx) => {
        const col = aIdx % 2;
        const row = Math.floor(aIdx / 2);
        nodePositions.set(agent.id, {
          x: col === 0 ? frameX + 102 : frameX + 288,
          y: startY + row * rowGap,
        });
      });
    }
  });

  const visibleHandoffs = state.handoffs.filter(
    (h) => channelFilter === 'all' || h.channel === channelFilter
  );

  const edgeColor = (channel: string) => {
    switch (channel) {
      case 'delegation':
        return '#1d4ed8';
      case 'review':
        return '#15803d';
      case 'cross_team':
        return '#0f766e';
      case 'escalation':
        return '#b45309';
      default:
        return '#64748b';
    }
  };

  function buildEdgePath(from: { x: number; y: number }, to: { x: number; y: number }, idx: number): string {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Start and end slightly outside card centers so arrowheads are always visible.
    const startOffset = Math.min(34, dist * 0.25);
    const endOffset = Math.min(38, dist * 0.28);
    const sx = from.x + (dx / dist) * startOffset;
    const sy = from.y + (dy / dist) * startOffset;
    const ex = to.x - (dx / dist) * endOffset;
    const ey = to.y - (dy / dist) * endOffset;

    const curve = (idx % 2 === 0 ? 1 : -1) * 28;
    const nx = -dy / dist;
    const ny = dx / dist;
    const cx = (sx + ex) / 2 + nx * curve;
    const cy = (sy + ey) / 2 + ny * curve;
    return `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-ink-muted">Live Topology · Cross-Team Coordination</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Handoff Graph</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-surface-muted p-1">
          {(['all', 'delegation', 'review', 'cross_team', 'escalation'] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                channelFilter === ch
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {ch === 'all' ? 'All Edges' : ch.replace('_', ' ')}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border-hairline bg-surface p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-ink">Agent Delegation &amp; Review Map</h2>
          <p className="text-xs text-ink-muted">
            Showing {visibleHandoffs.length} handoffs across {state.agents.length} specialists
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border-hairline bg-canvas/50">
          <svg
            viewBox="0 0 900 450"
            className="h-[410px] w-full min-w-[680px]"
            role="img"
            aria-label="Multi-agent handoff topology graph"
          >
            <defs>
              <marker id="arrow-delegation" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#1d4ed8" />
              </marker>
              <marker id="arrow-review" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#15803d" />
              </marker>
              <marker id="arrow-cross_team" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#0f766e" />
              </marker>
              <marker id="arrow-escalation" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#b45309" />
              </marker>
            </defs>

            {state.teams.map((team, idx) => {
              const x = state.teams.length === 1 ? 250 : 40 + idx * 430;
              return (
                <g key={team.id}>
                  <rect
                    x={x}
                    y={24}
                    width={390}
                    height={398}
                    rx={12}
                    fill="#ffffff"
                    stroke="#e2e5eb"
                    strokeWidth={1}
                  />
                  <text x={x + 20} y={54} fill="#0f172a" fontSize={13} fontWeight={600}>
                    {team.name}
                  </text>
                </g>
              );
            })}

            {visibleHandoffs.map((h, idx) => {
              const from = nodePositions.get(h.fromAgentId);
              const to = nodePositions.get(h.toAgentId);
              if (!from || !to) return null;
              return (
                <path
                  key={h.id}
                  d={buildEdgePath(from, to, idx)}
                  fill="none"
                  stroke={edgeColor(h.channel)}
                  strokeWidth={1.75}
                  strokeOpacity={0.82}
                  markerEnd={`url(#arrow-${h.channel})`}
                />
              );
            })}

            {state.agents.map((agent) => {
              const pos = nodePositions.get(agent.id);
              if (!pos) return null;
              return (
                <g key={agent.id} transform={`translate(${pos.x - 82}, ${pos.y - 28})`}>
                  <rect
                    width={164}
                    height={56}
                    rx={8}
                    fill={agent.isLead ? '#eff6ff' : '#f8fafc'}
                    stroke={agent.isLead ? '#1d4ed8' : '#cbd5e1'}
                    strokeWidth={agent.isLead ? 1.5 : 1}
                  />
                  <text x={12} y={24} fill="#0f172a" fontSize={12} fontWeight={600}>
                    {agent.name}
                  </text>
                  <text x={12} y={41} fill="#475569" fontSize={10.5}>
                    {agent.role}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-secondary">
          <span className="text-accent font-medium">Blue · Delegation</span>
          <span className="text-nominal font-medium">Green · Review</span>
          <span className="text-teal-700 font-medium">Teal · Cross-team</span>
          <span className="text-warning font-medium">Amber · Escalation</span>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border-hairline bg-surface p-6">
          <h2 className="text-sm font-semibold text-ink">Handoff Activity Log</h2>
          <div className="mt-3 divide-y divide-border-hairline">
            {visibleHandoffs.map((h) => {
              const from = state.agents.find((a) => a.id === h.fromAgentId);
              const to = state.agents.find((a) => a.id === h.toAgentId);
              return (
                <div key={h.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-xs text-ink-muted">
                    {from?.name || 'Unknown'} → {to?.name || 'Unknown'} · {h.channel.replace('_', ' ')}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink">{h.summary}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-border-hairline bg-surface p-6">
          <h2 className="text-sm font-semibold text-ink">Dependency Waves ({wavePlan.criticalPathLength} steps)</h2>
          <div className="mt-3 space-y-3">
            {wavePlan.waves.map((wave) => (
              <div key={wave.waveIndex} className="rounded-lg border border-border-hairline bg-canvas/40 p-3">
                <p className="text-xs font-semibold text-ink">Wave {wave.waveIndex}</p>
                <div className="mt-2 space-y-1.5">
                  {wave.tasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onSelectTask(task.id)}
                      className="block w-full text-left text-xs text-accent hover:underline cursor-pointer"
                    >
                      {task.title}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {wavePlan.cycleTaskIds.length > 0 && (
              <p className="text-xs font-medium text-critical">
                Cycle detected involving: {wavePlan.cycleTaskIds.join(', ')}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
