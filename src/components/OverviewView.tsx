import { ArrowRight, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import {
  calculateTokenForecast,
  computeExecutionWaves,
  computeRepoReadinessFindings,
  sortAttentionQueue,
} from '../lib/orchestration';
import type { ViewId, WorkspaceState } from '../types/domain';

interface OverviewViewProps {
  state: WorkspaceState;
  onNavigate: (view: ViewId) => void;
  onOpenNewTeam: () => void;
  onSelectTask: (taskId: string) => void;
}

export function OverviewView({
  state,
  onNavigate,
  onOpenNewTeam,
  onSelectTask,
}: OverviewViewProps) {
  const wavePlan = computeExecutionWaves(state.tasks);
  const analytics = calculateTokenForecast(state.tasks, state.agents, state.teams, state.budget);
  const readiness = computeRepoReadinessFindings(state.activeRepo);
  const openAttention = sortAttentionQueue(state.attention).filter((i) => i.status === 'open');
  const activeCount = state.tasks.filter((t) => t.status !== 'done').length;
  const doneCount = state.tasks.filter((t) => t.status === 'done').length;
  const totalCheckpoints = state.tasks.reduce((s, t) => s + t.checkpoints.length, 0);

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-ink-muted">
            {state.activeRepo.fullName} · {state.activeRepo.primaryLanguage} · Default branch {state.activeRepo.defaultBranch}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Multi-agent engineering workspace
          </h1>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Coordinate specialist AI teams with parallel execution waves, structured memory checkpoints,
            3-tier model routing, least-privilege MCP scopes, an integrated command console, and ready-to-commit repository exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('repository')}
            className="inline-flex items-center gap-2 rounded-lg border border-border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
          >
            Connect Repository
          </button>
          <button
            type="button"
            onClick={onOpenNewTeam}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Team from Goal
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Active Tasks</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {doneCount} completed · {wavePlan.waves.length} parallel waves
          </p>
        </div>
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Specialists &amp; Teams</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {state.agents.length}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            Across {state.teams.length} teams · {totalCheckpoints} saved checkpoints
          </p>
        </div>
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Open Attention Items</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-ink tabular-nums">
            {openAttention.length}
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            {openAttention.length > 0 ? 'Decisions & scope checks waiting' : 'Queue is clear'}
          </p>
        </div>
        <div className="rounded-xl border border-border-hairline bg-surface p-5">
          <p className="text-xs font-medium text-ink-muted">Smart Routing Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-nominal tabular-nums">
            ${analytics.smartRoutingSavingsUsd.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-ink-secondary tabular-nums">
            {analytics.smartRoutingSavingsPct}% below all-deep baseline · {analytics.budgetState === 'exceeded' ? 'Cap reached' : analytics.budgetState === 'warning' ? 'Warning' : 'Nominal'}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-border-hairline bg-surface p-6 xl:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-border-hairline pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">Execution Wave Schedule</h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                Topological plan grouping unblocked work into parallel runnable waves.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Task Board <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {wavePlan.cycleTaskIds.length > 0 && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-critical/25 bg-red-50/60 p-3 text-xs text-critical">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Circular dependency detected across {wavePlan.cycleTaskIds.length} task(s). Resolve dependencies on the Task Board.
              </span>
            </div>
          )}

          <div className="mt-4 divide-y divide-border-hairline">
            {wavePlan.waves.length === 0 ? (
              <p className="py-6 text-sm text-ink-secondary">
                All tasks are complete. Add a task or generate a new team from a goal to schedule the next wave.
              </p>
            ) : (
              wavePlan.waves.map((wave) => (
                <div key={wave.waveIndex} className="py-4 first:pt-0 last:pb-0">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">Wave {wave.waveIndex}</span>
                    <span className="font-mono text-ink-muted tabular-nums">
                      {wave.tasks.length} {wave.tasks.length === 1 ? 'task' : 'tasks'}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {wave.tasks.map((task) => {
                      const assignee = state.agents.find((a) => a.id === task.assigneeId);
                      return (
                        <button
                          key={task.id}
                          type="button"
                          onClick={() => onSelectTask(task.id)}
                          className="flex w-full items-center justify-between gap-4 rounded-lg border border-border-hairline bg-canvas/50 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-muted cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{task.title}</p>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {assignee?.name || 'Unassigned'} · {task.status.replace('_', ' ')} · {task.priority} priority
                            </p>
                          </div>
                          <span className="font-mono text-xs text-ink-secondary tabular-nums shrink-0">
                            {task.contextUtilizationPct}% ctx
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="space-y-6 xl:col-span-5">
          <section className="rounded-xl border border-border-hairline bg-surface p-6">
            <div className="flex items-center justify-between gap-4 border-b border-border-hairline pb-4">
              <div>
                <h2 className="text-base font-semibold text-ink">Needs Attention</h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Approvals, context warnings, and budget signals.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('attention')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {openAttention.length === 0 ? (
              <div className="flex items-center gap-2.5 py-6 text-sm text-nominal">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>No open escalations or pending approvals.</span>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-border-hairline">
                {openAttention.slice(0, 3).map((item) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-xs font-medium text-ink-muted">
                      {item.severity.toUpperCase()} · {item.kind}
                    </p>
                    <p className="mt-1 text-sm font-medium text-ink">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary line-clamp-2">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border-hairline bg-surface p-6">
            <div className="flex items-center justify-between gap-4 border-b border-border-hairline pb-4">
              <div>
                <h2 className="text-base font-semibold text-ink">Active Repository Readiness</h2>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  <a
                    href={state.activeRepo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    {state.activeRepo.fullName}
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('export')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
              >
                Export Kit <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <p className="text-ink-secondary">
                Detected: <span className="font-medium text-ink">{readiness.present.length}</span> of 6 readiness files
              </p>
              <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2">
                {readiness.present.map((label) => (
                  <p key={label} className="text-nominal">
                    Present · {label}
                  </p>
                ))}
                {readiness.missing.map((label) => (
                  <p key={label} className="text-warning">
                    Missing · {label}
                  </p>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
