import { useState } from 'react';
import { Plus, X, Play, Loader2, AlertCircle } from 'lucide-react';
import { computeExecutionWaves } from '../lib/orchestration';
import type {
  MemoryCheckpoint,
  TaskItem,
  TaskPriority,
  TaskStatus,
  WorkspaceState,
} from '../types/domain';

interface TaskBoardViewProps {
  state: WorkspaceState;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string | null) => void;
  onAddTask: (task: TaskItem) => void;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => void;
  onAddComment: (taskId: string, body: string) => void;
  onRecordAgentRun: (
    taskId: string,
    deliverable: string,
    checkpoint: MemoryCheckpoint,
    tokensUsed: number
  ) => void;
}

const COLUMNS: Array<{ id: TaskStatus; label: string }> = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'ready', label: 'Ready' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'in_review', label: 'In Review' },
  { id: 'done', label: 'Done' },
];

export function TaskBoardView({
  state,
  selectedTaskId,
  onSelectTask,
  onAddTask,
  onUpdateTaskStatus,
  onAddComment,
  onRecordAgentRun,
}: TaskBoardViewProps) {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTeamId, setNewTeamId] = useState(state.teams[0]?.id || '');
  const [newAssigneeId, setNewAssigneeId] = useState(state.agents[0]?.id || '');
  const [newPriority, setNewPriority] = useState<TaskPriority>('medium');
  const [newDeps, setNewDeps] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const [commentText, setCommentText] = useState('');
  const [runningTask, setRunningTask] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  const wavePlan = computeExecutionWaves(state.tasks);
  const waveByTaskId = new Map<string, number>();
  for (const w of wavePlan.waves) {
    for (const t of w.tasks) {
      waveByTaskId.set(t.id, w.waveIndex);
    }
  }

  const projectTasks = state.tasks.filter((t) => t.projectId === state.activeProjectId);
  const filteredTasks = projectTasks.filter((task) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      task.title.toLowerCase().includes(q) ||
      task.description.toLowerCase().includes(q);
    const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;
    return matchesSearch && matchesPriority;
  });

  const inspectedTask = selectedTaskId
    ? state.tasks.find((t) => t.id === selectedTaskId) || null
    : null;

  function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('Enter a task title.');
      return;
    }
    const task: TaskItem = {
      id: `task-${Date.now()}`,
      projectId: state.activeProjectId,
      teamId: newTeamId || state.teams[0]?.id || 'team-platform',
      title: newTitle.trim(),
      description: newDesc.trim() || 'Scoped task added to the execution board.',
      status: newDeps.length > 0 ? 'backlog' : 'ready',
      priority: newPriority,
      assigneeId: newAssigneeId || state.agents[0]?.id || 'agent-lead',
      reviewerId: state.agents.find((a) => a.isLead)?.id || null,
      dependsOn: newDeps,
      acceptanceCriteria: ['Meets team review criteria', 'Includes Memory Checkpoint summary'],
      estimatedInputTokens: 28000,
      estimatedOutputTokens: 12000,
      actualTokens: 0,
      costUsd: 0,
      contextUtilizationPct: 10,
      comments: [],
      checkpoints: [],
      updatedAt: new Date().toISOString(),
    };
    onAddTask(task);
    setNewTitle('');
    setNewDesc('');
    setNewDeps([]);
    setFormError(null);
    setShowAddModal(false);
  }

  async function handleRunAgent(task: TaskItem) {
    const agent = state.agents.find((a) => a.id === task.assigneeId) || state.agents[0];
    if (!agent) return;
    setRunningTask(true);
    setRunError(null);
    try {
      const resp = await fetch('/api/team/run-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentName: agent.name,
          agentRole: agent.role,
          systemPrompt: agent.systemPrompt,
          taskTitle: task.title,
          taskDescription: task.description,
          acceptanceCriteria: task.acceptanceCriteria,
          repoName: state.activeRepo.fullName,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setRunError(data?.error || 'Agent run failed.');
        return;
      }
      const checkpoint: MemoryCheckpoint = {
        id: `cp-${Date.now()}`,
        taskId: task.id,
        authorAgentId: agent.id,
        createdAt: new Date().toISOString(),
        summary: data.result.checkpointSummary || 'Deliverable generated via Gemini.',
        decisions: Array.isArray(data.result.decisions) ? data.result.decisions : [],
        openRisks: Array.isArray(data.result.openRisks) ? data.result.openRisks : [],
        tokensSaved: Math.round((data.tokensUsed || 900) * 0.45),
      };
      onRecordAgentRun(task.id, data.result.deliverable || '', checkpoint, data.tokensUsed || 900);
    } catch {
      setRunError('Could not reach the server to run this agent.');
    } finally {
      setRunningTask(false);
    }
  }

  function submitComment(e: React.FormEvent) {
    e.preventDefault();
    if (!inspectedTask || !commentText.trim()) return;
    onAddComment(inspectedTask.id, commentText.trim());
    setCommentText('');
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-ink-muted tabular-nums">
            {state.tasks.length} total tasks · {wavePlan.waves.length} parallel execution waves
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Task Board</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            aria-label="Search tasks"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks…"
            className="w-48 rounded-lg border border-border-hairline bg-surface px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            className="rounded-lg border border-border-hairline bg-surface px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
          >
            <option value="all">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Task
          </button>
        </div>
      </section>

      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[1040px] grid-cols-5 gap-4">
          {COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col.id);
            return (
              <section key={col.id} className="flex flex-col rounded-xl border border-border-hairline bg-surface-muted/55 p-3">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="text-xs font-semibold text-ink">{col.label}</h2>
                  <span className="font-mono text-xs text-ink-muted tabular-nums">{colTasks.length}</span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border-hairline px-3 py-6 text-center text-xs text-ink-muted">
                      No tasks
                    </p>
                  ) : (
                    colTasks.map((task) => {
                      const assignee = state.agents.find((a) => a.id === task.assigneeId);
                      const waveNum = waveByTaskId.get(task.id);
                      const nextStatus: TaskStatus | null =
                        task.status === 'backlog'
                          ? 'ready'
                          : task.status === 'ready'
                            ? 'in_progress'
                            : task.status === 'in_progress'
                              ? 'in_review'
                              : task.status === 'in_review'
                                ? 'done'
                                : null;

                      return (
                        <article
                          key={task.id}
                          className="rounded-lg border border-border-hairline bg-surface p-3.5 transition-colors hover:border-ink/25"
                        >
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            {task.priority} · {waveNum ? `Wave ${waveNum}` : 'Completed'}
                          </p>
                          <button
                            type="button"
                            onClick={() => onSelectTask(task.id)}
                            className="mt-1 block text-left text-sm font-medium leading-snug text-ink hover:text-accent cursor-pointer"
                          >
                            {task.title}
                          </button>
                          <p className="mt-2 text-xs text-ink-secondary">
                            {assignee?.name || 'Unassigned'}
                          </p>
                          <div className="mt-3 flex items-center justify-between border-t border-border-hairline pt-2.5 text-[11px] text-ink-muted">
                            <span className="font-mono tabular-nums">{task.contextUtilizationPct}% ctx</span>
                            {nextStatus && (
                              <button
                                type="button"
                                aria-label={`Move ${task.title} to ${nextStatus.replace('_', ' ')}`}
                                onClick={() => onUpdateTaskStatus(task.id, nextStatus)}
                                className="font-medium text-accent hover:text-accent-hover cursor-pointer"
                              >
                                Advance →
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {inspectedTask && (
        <div className="fixed inset-0 z-50 flex justify-end bg-ink/30" role="dialog" aria-modal="true" aria-label={`Task details: ${inspectedTask.title}`}>
          <div className="flex h-full w-full max-w-xl flex-col border-l border-border-hairline bg-surface shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-border-hairline px-6 py-4">
              <div>
                <p className="text-xs text-ink-muted">
                  {inspectedTask.priority} priority · {inspectedTask.status.replace('_', ' ')} · {inspectedTask.contextUtilizationPct}% context
                </p>
                <h2 className="mt-1 text-lg font-semibold text-ink">{inspectedTask.title}</h2>
              </div>
              <button
                type="button"
                aria-label="Close task inspector"
                onClick={() => {
                  onSelectTask(null);
                  setRunError(null);
                }}
                className="rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              <div>
                <p className="text-sm leading-relaxed text-ink-secondary">{inspectedTask.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Change task status"
                    value={inspectedTask.status}
                    onChange={(e) => onUpdateTaskStatus(inspectedTask.id, e.target.value as TaskStatus)}
                    className="rounded-lg border border-border-hairline bg-canvas/50 px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                  >
                    {COLUMNS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={runningTask}
                    onClick={() => handleRunAgent(inspectedTask)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {runningTask ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                    {runningTask ? 'Running Agent…' : 'Run Assigned Agent'}
                  </button>
                </div>
                {runError && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-critical/25 bg-red-50/70 p-3 text-xs text-critical">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{runError}</span>
                  </div>
                )}
              </div>

              {inspectedTask.lastRunOutput && (
                <section className="rounded-lg border border-border-hairline bg-canvas/50 p-4">
                  <h3 className="text-xs font-semibold text-ink">Latest Deliverable</h3>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-secondary">
                    {inspectedTask.lastRunOutput}
                  </p>
                </section>
              )}

              <section>
                <h3 className="text-xs font-semibold text-ink">Acceptance Criteria</h3>
                <ul className="mt-2 space-y-1 text-xs text-ink-secondary">
                  {inspectedTask.acceptanceCriteria.map((c) => (
                    <li key={c}>• {c}</li>
                  ))}
                </ul>
              </section>

              <section>
                <h3 className="text-xs font-semibold text-ink">
                  Memory Checkpoints ({inspectedTask.checkpoints.length})
                </h3>
                {inspectedTask.checkpoints.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-muted">
                    Run the assigned agent to generate a structured handoff checkpoint.
                  </p>
                ) : (
                  <div className="mt-2 space-y-2.5">
                    {inspectedTask.checkpoints.map((cp) => (
                      <div key={cp.id} className="rounded-lg border border-border-hairline bg-canvas/50 p-3.5 text-xs">
                        <p className="font-medium text-ink">{cp.summary}</p>
                        <p className="mt-1 font-mono text-[11px] text-nominal tabular-nums">
                          Estimated {cp.tokensSaved.toLocaleString()} context tokens saved on handoff
                        </p>
                        {cp.decisions.length > 0 && (
                          <p className="mt-2 text-ink-secondary">
                            Decisions: {cp.decisions.join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section>
                <h3 className="text-xs font-semibold text-ink">Task Comments ({inspectedTask.comments.length})</h3>
                <div className="mt-2 space-y-2.5">
                  {inspectedTask.comments.map((c) => (
                    <div key={c.id} className="rounded-lg border border-border-hairline px-3.5 py-2.5 text-xs">
                      <p className="font-medium text-ink">
                        {c.authorName} <span className="font-normal text-ink-muted">· {c.authorRole}</span>
                      </p>
                      <p className="mt-1 text-ink-secondary">{c.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={submitComment} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    aria-label="Add task comment"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add a note or review clarification…"
                    className="flex-1 rounded-lg border border-border-hairline px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-ink px-3.5 py-2 text-xs font-medium text-white hover:bg-ink/90 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Post
                  </button>
                </form>
              </section>
            </div>
          </div>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4" role="dialog" aria-modal="true" aria-label="Add Task">
          <div className="w-full max-w-lg rounded-xl border border-border-hairline bg-surface p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-border-hairline pb-3">
              <h2 className="text-base font-semibold text-ink">Add Task</h2>
              <button
                type="button"
                aria-label="Close Add Task dialog"
                onClick={() => setShowAddModal(false)}
                className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="mt-4 space-y-4">
              <div>
                <label htmlFor="task-title" className="block text-xs font-medium text-ink-secondary">Title</label>
                <input
                  id="task-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Add webhook retry queue"
                  className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="task-desc" className="block text-xs font-medium text-ink-secondary">Description</label>
                <textarea
                  id="task-desc"
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Outline scope and expected outcome…"
                  className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="task-team" className="block text-xs font-medium text-ink-secondary">Team</label>
                  <select
                    id="task-team"
                    value={newTeamId}
                    onChange={(e) => setNewTeamId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-hairline px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {state.teams.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="task-assignee" className="block text-xs font-medium text-ink-secondary">Assignee</label>
                  <select
                    id="task-assignee"
                    value={newAssigneeId}
                    onChange={(e) => setNewAssigneeId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-hairline px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    {state.agents.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="task-priority" className="block text-xs font-medium text-ink-secondary">Priority</label>
                  <select
                    id="task-priority"
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="mt-1 w-full rounded-lg border border-border-hairline px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-ink-secondary">Depends on (optional)</p>
                <div className="mt-2 max-h-28 space-y-1.5 overflow-y-auto rounded-lg border border-border-hairline p-2.5">
                  {state.tasks.filter((t) => t.status !== 'done').map((t) => (
                    <label key={t.id} className="flex items-center gap-2 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={newDeps.includes(t.id)}
                        onChange={() =>
                          setNewDeps((prev) =>
                            prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                          )
                        }
                      />
                      <span className="truncate">{t.title}</span>
                    </label>
                  ))}
                </div>
              </div>
              {formError && <p className="text-xs text-critical">{formError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-border-hairline px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover cursor-pointer"
                >
                  Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
