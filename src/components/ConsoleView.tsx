import { useState } from 'react';
import { CornerDownLeft, Trash2 } from 'lucide-react';
import {
  calculateTokenForecast,
  computeExecutionWaves,
  executeWorkspaceCommand,
} from '../lib/orchestration';
import type { ConsoleEntry, WorkspaceState } from '../types/domain';

interface ConsoleViewProps {
  state: WorkspaceState;
  onAddEntry: (entry: ConsoleEntry) => void;
  onClearHistory: () => void;
}

const QUICK_COMMANDS = ['help', 'status', 'waves', 'teams', 'budget', 'readiness'];

export function ConsoleView({ state, onAddEntry, onClearHistory }: ConsoleViewProps) {
  const [command, setCommand] = useState('');

  const projectTasks = state.tasks.filter((t) => t.projectId === state.activeProjectId);
  const analytics = calculateTokenForecast(projectTasks, state.agents, state.teams, state.budget);
  const wavePlan = computeExecutionWaves(projectTasks);

  function runCommand(raw: string) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'clear') {
      onClearHistory();
      setCommand('');
      return;
    }
    const result = executeWorkspaceCommand(trimmed, {
      repo: state.activeRepo,
      teams: state.teams,
      tasks: projectTasks,
      budget: state.budget,
      analytics,
      wavePlan,
    });
    onAddEntry({
      id: `con-${Date.now()}`,
      command: trimmed,
      output: result.output,
      timestamp: new Date().toISOString(),
      status: result.status,
    });
    setCommand('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runCommand(command);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            Scoped to {state.activeRepo.fullName} · Persistent Command History
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Command Console</h1>
        </div>
        <button
          type="button"
          onClick={onClearHistory}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-hairline bg-surface px-3.5 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Clear Output
        </button>
      </section>

      <section className="rounded-xl border border-border-hairline bg-surface p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-ink-muted">Quick commands:</span>
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => runCommand(cmd)}
              className="rounded-md border border-border-hairline bg-canvas/60 px-2.5 py-1 font-mono text-xs text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer"
            >
              {cmd}
            </button>
          ))}
        </div>

        <div className="min-h-[360px] max-h-[500px] space-y-4 overflow-y-auto rounded-lg bg-[#0f172a] p-5 font-mono text-xs text-slate-100">
          {state.consoleHistory.length === 0 ? (
            <p className="text-slate-400">Console cleared. Run a command or click a shortcut above.</p>
          ) : (
            state.consoleHistory.map((entry) => (
              <div key={entry.id} className="space-y-1.5">
                <p className="text-sky-300">
                  $ {entry.command}
                </p>
                <pre
                  className={`whitespace-pre-wrap break-words leading-relaxed ${
                    entry.status === 'error'
                      ? 'text-red-300'
                      : entry.status === 'ok'
                        ? 'text-emerald-300'
                        : 'text-slate-200'
                  }`}
                >
                  {entry.output}
                </pre>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex items-center gap-2">
          <label htmlFor="workspace-console-input" className="sr-only">
            Workspace command
          </label>
          <input
            id="workspace-console-input"
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Enter command (help, status, waves, teams, budget, readiness)…"
            className="flex-1 rounded-lg border border-border-hairline bg-canvas/40 px-3.5 py-2 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Run
          </button>
        </form>
      </section>
    </div>
  );
}
