import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { sortAttentionQueue } from '../lib/orchestration';
import type { AttentionItem, ViewId, WorkspaceState } from '../types/domain';

interface AttentionViewProps {
  state: WorkspaceState;
  onUpdateStatus: (id: string, status: AttentionItem['status']) => void;
  onOpenTask: (taskId: string) => void;
  onNavigate: (view: ViewId) => void;
}

export function AttentionView({
  state,
  onUpdateStatus,
  onOpenTask,
  onNavigate,
}: AttentionViewProps) {
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const sorted = sortAttentionQueue(state.attention);
  const visible = filter === 'open' ? sorted.filter((i) => i.status === 'open') : sorted;

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-ink-muted">Approvals · Context Escalations · Budget Signals</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Attention Queue</h1>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1 shrink-0">
          <button
            type="button"
            onClick={() => setFilter('open')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'open' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            Open ({sorted.filter((i) => i.status === 'open').length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === 'all' ? 'bg-surface text-ink shadow-xs' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            All ({sorted.length})
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-border-hairline bg-surface">
        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
            <CheckCircle2 className="h-6 w-6 text-nominal" aria-hidden="true" />
            <p className="text-sm font-medium text-ink">Every escalation is handled</p>
            <p className="text-xs text-ink-secondary">
              New tool approvals, circular dependency warnings, and budget alerts appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border-hairline">
            {visible.map((item) => {
              const team = state.teams.find((t) => t.id === item.teamId);
              return (
                <article key={item.id} className="flex flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
                  <div className="max-w-2xl space-y-1">
                    <p className="text-xs text-ink-muted">
                      {item.severity.toUpperCase()} · {item.kind} · {team?.name || 'All teams'} · Status: {item.status}
                    </p>
                    <h2 className="text-base font-semibold text-ink">{item.title}</h2>
                    <p className="text-xs leading-relaxed text-ink-secondary">{item.detail}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.taskId && (
                      <button
                        type="button"
                        onClick={() => onOpenTask(item.taskId!)}
                        className="rounded-lg border border-border-hairline px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Inspect Task
                      </button>
                    )}
                    {item.kind === 'budget' && (
                      <button
                        type="button"
                        onClick={() => onNavigate('analytics')}
                        className="rounded-lg border border-border-hairline px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open Analytics
                      </button>
                    )}
                    {item.status === 'open' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateStatus(item.id, item.kind === 'approval' ? 'approved' : 'resolved')
                          }
                          className="rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {item.actionLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(item.id, 'dismissed')}
                          className="rounded-lg border border-border-hairline px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
