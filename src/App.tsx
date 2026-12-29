import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  GitBranch,
  Users,
  KanbanSquare,
  Network,
  Terminal,
  Bell,
  MessageSquare,
  BarChart3,
  Package,
  Menu,
  X,
  RotateCcw,
} from 'lucide-react';
import { createInitialWorkspaceState } from './data/seedData';
import { OverviewView } from './components/OverviewView';
import { RepoAuditView } from './components/RepoAuditView';
import { TeamsView } from './components/TeamsView';
import { TaskBoardView } from './components/TaskBoardView';
import { HandoffGraphView } from './components/HandoffGraphView';
import { ConsoleView } from './components/ConsoleView';
import { AttentionView } from './components/AttentionView';
import { ChatView } from './components/ChatView';
import { AnalyticsView } from './components/AnalyticsView';
import { ExportView } from './components/ExportView';
import { NewTeamModal } from './components/NewTeamModal';
import { TIER_RATE_PER_1K } from './lib/orchestration';
import type {
  AgentMember,
  AttentionItem,
  AutonomyMode,
  BudgetConfig,
  ConsoleEntry,
  ConversationMessage,
  MemoryCheckpoint,
  ModelTier,
  RepoAnalysis,
  RepoUpgradeRecommendation,
  TaskItem,
  TaskStatus,
  Team,
  ViewId,
  WorkspaceState,
} from './types/domain';

const STORAGE_KEY = 'squadron-forge-workspace-v2';

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'repository', label: 'Repository', icon: GitBranch },
  { id: 'teams', label: 'Teams & Org', icon: Users },
  { id: 'tasks', label: 'Task Board', icon: KanbanSquare },
  { id: 'graph', label: 'Handoff Graph', icon: Network },
  { id: 'console', label: 'Command Console', icon: Terminal },
  { id: 'attention', label: 'Attention', icon: Bell },
  { id: 'chat', label: 'Conversations', icon: MessageSquare },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'export', label: 'Export Kit', icon: Package },
];

function loadWorkspace(): WorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed && Array.isArray(parsed.teams) && parsed.activeRepo && Array.isArray(parsed.projects)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to starter workspace if storage is unavailable or corrupted.
  }
  return createInitialWorkspaceState();
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>(loadWorkspace);
  const [activeView, setActiveView] = useState<ViewId>('overview');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newTeamOpen, setNewTeamOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully.
    }
  }, [state]);

  const openAttentionCount = state.attention.filter((a) => a.status === 'open').length;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeView) || NAV_ITEMS[0];

  function handleNavigate(view: ViewId) {
    setActiveView(view);
    setMobileMenuOpen(false);
  }

  function handleOpenTask(taskId: string) {
    setSelectedTaskId(taskId);
    setActiveView('tasks');
    setMobileMenuOpen(false);
  }

  function handleSwitchProject(projectId: string) {
    setState((prev) => ({
      ...prev,
      activeProjectId: projectId,
    }));
    setSelectedTaskId(null);
  }

  function handleRepoAnalyzed(repo: RepoAnalysis) {
    setState((prev) => ({
      ...prev,
      activeRepo: repo,
      projects: prev.projects.map((p) =>
        p.id === prev.activeProjectId
          ? { ...p, repoFullName: repo.fullName, branch: repo.defaultBranch }
          : p
      ),
    }));
  }

  function handleAddRecommendationAsTask(rec: RepoUpgradeRecommendation) {
    setState((prev) => {
      const matchedAgent =
        prev.agents.find((a) => a.role.toLowerCase().includes(rec.recommendedRole.toLowerCase().split(' ')[0])) ||
        prev.agents[0];
      const newTask: TaskItem = {
        id: `task-rec-${Date.now()}`,
        projectId: prev.activeProjectId,
        teamId: matchedAgent?.teamId || prev.teams[0]?.id || 'team-platform',
        title: rec.title,
        description: `${rec.rationale}\n\nTarget file: ${rec.targetFile}`,
        status: 'ready',
        priority: rec.priority === 'high' ? 'high' : 'medium',
        assigneeId: matchedAgent?.id || 'agent-lead',
        reviewerId: prev.agents.find((a) => a.isLead)?.id || null,
        dependsOn: [],
        acceptanceCriteria: [rec.deliverable, `Verified for ${prev.activeRepo.fullName}`],
        estimatedInputTokens: 24000,
        estimatedOutputTokens: 12000,
        actualTokens: 0,
        costUsd: 0,
        contextUtilizationPct: 8,
        comments: [],
        checkpoints: [],
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        tasks: [newTask, ...prev.tasks],
      };
    });
  }

  function handleUpdateTeam(
    teamId: string,
    patch: Partial<{ soloMode: boolean; autonomy: AutonomyMode; maxParallelWorkers: number }>
  ) {
    setState((prev) => ({
      ...prev,
      teams: prev.teams.map((t) => (t.id === teamId ? { ...t, ...patch } : t)),
    }));
  }

  function handleUpdateAgentTier(agentId: string, tier: ModelTier) {
    const labelMap: Record<ModelTier, string> = {
      fast: 'Gemini Fast Tier',
      balanced: 'Gemini Balanced Tier',
      deep: 'Gemini Deep Tier',
    };
    setState((prev) => ({
      ...prev,
      agents: prev.agents.map((a) =>
        a.id === agentId ? { ...a, modelTier: tier, modelLabel: labelMap[tier] } : a
      ),
    }));
  }

  function handleAddAgent(agent: AgentMember) {
    setState((prev) => ({
      ...prev,
      agents: [...prev.agents, agent],
    }));
  }

  function handleTogglePlugin(pluginId: string) {
    setState((prev) => ({
      ...prev,
      plugins: prev.plugins.map((p) => (p.id === pluginId ? { ...p, enabled: !p.enabled } : p)),
    }));
  }

  function handleToggleSchedule(scheduleId: string) {
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.map((s) =>
        s.id === scheduleId
          ? {
              ...s,
              enabled: !s.enabled,
              nextRunLabel: !s.enabled ? 'Scheduled' : 'Paused',
            }
          : s
      ),
    }));
  }

  function handleAddTask(task: TaskItem) {
    setState((prev) => ({
      ...prev,
      tasks: [task, ...prev.tasks],
    }));
  }

  function handleUpdateTaskStatus(taskId: string, status: TaskStatus) {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId ? { ...t, status, updatedAt: new Date().toISOString() } : t
      ),
    }));
  }

  function handleAddComment(taskId: string, body: string) {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              comments: [
                ...t.comments,
                {
                  id: `c-${Date.now()}`,
                  authorName: 'You',
                  authorRole: 'Team Owner',
                  body,
                  createdAt: new Date().toISOString(),
                },
              ],
              updatedAt: new Date().toISOString(),
            }
          : t
      ),
    }));
  }

  function handleRecordAgentRun(
    taskId: string,
    deliverable: string,
    checkpoint: MemoryCheckpoint,
    tokensUsed: number
  ) {
    setState((prev) => {
      const targetTask = prev.tasks.find((t) => t.id === taskId);
      const assignee = prev.agents.find((a) => a.id === targetTask?.assigneeId);
      const rate = assignee ? TIER_RATE_PER_1K[assignee.modelTier] : TIER_RATE_PER_1K.balanced;
      const runCost = Math.round((tokensUsed / 1000) * rate * 100) / 100;

      return {
        ...prev,
        agents: prev.agents.map((a) =>
          a.id === assignee?.id ? { ...a, tokensUsed: a.tokensUsed + tokensUsed } : a
        ),
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: t.status === 'done' ? 'done' : 'in_review',
                actualTokens: t.actualTokens + tokensUsed,
                costUsd: Math.round((t.costUsd + runCost) * 100) / 100,
                contextUtilizationPct: Math.min(92, Math.max(18, t.contextUtilizationPct + 8)),
                lastRunOutput: deliverable,
                lastRunAt: new Date().toISOString(),
                checkpoints: [checkpoint, ...t.checkpoints],
                updatedAt: new Date().toISOString(),
              }
            : t
        ),
      };
    });
  }

  function handleUpdateAttentionStatus(id: string, status: AttentionItem['status']) {
    setState((prev) => ({
      ...prev,
      attention: prev.attention.map((a) => (a.id === id ? { ...a, status } : a)),
    }));
  }

  function handleAddMessage(msg: ConversationMessage) {
    setState((prev) => ({
      ...prev,
      messages: [...prev.messages, msg],
      agents:
        msg.agentId && msg.tokenCount
          ? prev.agents.map((a) =>
              a.id === msg.agentId ? { ...a, tokensUsed: a.tokensUsed + (msg.tokenCount || 0) } : a
            )
          : prev.agents,
    }));
  }

  function handleAddConsoleEntry(entry: ConsoleEntry) {
    setState((prev) => ({
      ...prev,
      consoleHistory: [...prev.consoleHistory, entry],
    }));
  }

  function handleClearConsole() {
    setState((prev) => ({
      ...prev,
      consoleHistory: [],
    }));
  }

  function handleUpdateBudget(patch: Partial<BudgetConfig>) {
    setState((prev) => ({
      ...prev,
      budget: { ...prev.budget, ...patch },
    }));
  }

  function handleCreateTeam(team: Team, agents: AgentMember[], tasks: TaskItem[]) {
    setState((prev) => ({
      ...prev,
      teams: [...prev.teams, team],
      agents: [...prev.agents, ...agents],
      tasks: [...tasks, ...prev.tasks],
    }));
    setActiveView('tasks');
  }

  function handleResetWorkspace() {
    const fresh = createInitialWorkspaceState();
    setState(fresh);
    setSelectedTaskId(null);
    setActiveView('overview');
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="border-b border-border-hairline px-5 py-4">
        <span className="font-display text-base font-bold tracking-tight text-ink whitespace-nowrap">
          Squadron Forge
        </span>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {item.id === 'attention' && openAttentionCount > 0 && (
                <span className="font-mono text-xs font-semibold text-warning tabular-nums">
                  {openAttentionCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-border-hairline p-4 space-y-3">
        <div>
          <label htmlFor="project-context-select" className="text-[11px] text-ink-muted">
            Project Context
          </label>
          <select
            id="project-context-select"
            value={state.activeProjectId}
            onChange={(e) => handleSwitchProject(e.target.value)}
            className="mt-1 w-full rounded-lg border border-border-hairline bg-canvas/50 px-2.5 py-1.5 font-mono text-xs text-ink focus:border-accent focus:outline-none"
          >
            {state.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.repoFullName}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={handleResetWorkspace}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-border-hairline px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-muted hover:text-ink cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Sample Data
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-border-hairline bg-surface lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-ink/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-64 border-r border-border-hairline bg-surface shadow-xl">
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3.5 rounded-md p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-border-hairline bg-surface/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <p className="truncate text-sm text-ink-muted">
              <span className="font-medium text-ink lg:hidden">Squadron Forge</span>
              <span className="hidden lg:inline">Workspace</span>
              <span className="mx-2 text-border-hairline">/</span>
              <span className="font-medium text-ink">{activeNav.label}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setNewTeamOpen(true)}
            className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Team
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {activeView === 'overview' && (
            <OverviewView
              state={state}
              onNavigate={handleNavigate}
              onOpenNewTeam={() => setNewTeamOpen(true)}
              onSelectTask={handleOpenTask}
            />
          )}
          {activeView === 'repository' && (
            <RepoAuditView
              activeRepo={state.activeRepo}
              onRepoAnalyzed={handleRepoAnalyzed}
              onAddRecommendationAsTask={handleAddRecommendationAsTask}
              onGoToExport={() => handleNavigate('export')}
            />
          )}
          {activeView === 'teams' && (
            <TeamsView
              state={state}
              onUpdateTeam={handleUpdateTeam}
              onUpdateAgentTier={handleUpdateAgentTier}
              onAddAgent={handleAddAgent}
              onTogglePlugin={handleTogglePlugin}
              onToggleSchedule={handleToggleSchedule}
            />
          )}
          {activeView === 'tasks' && (
            <TaskBoardView
              state={state}
              selectedTaskId={selectedTaskId}
              onSelectTask={setSelectedTaskId}
              onAddTask={handleAddTask}
              onUpdateTaskStatus={handleUpdateTaskStatus}
              onAddComment={handleAddComment}
              onRecordAgentRun={handleRecordAgentRun}
            />
          )}
          {activeView === 'graph' && (
            <HandoffGraphView state={state} onSelectTask={handleOpenTask} />
          )}
          {activeView === 'console' && (
            <ConsoleView
              state={state}
              onAddEntry={handleAddConsoleEntry}
              onClearHistory={handleClearConsole}
            />
          )}
          {activeView === 'attention' && (
            <AttentionView
              state={state}
              onUpdateStatus={handleUpdateAttentionStatus}
              onOpenTask={handleOpenTask}
              onNavigate={handleNavigate}
            />
          )}
          {activeView === 'chat' && (
            <ChatView state={state} onAddMessage={handleAddMessage} />
          )}
          {activeView === 'analytics' && (
            <AnalyticsView state={state} onUpdateBudget={handleUpdateBudget} />
          )}
          {activeView === 'export' && <ExportView state={state} />}
        </main>
      </div>

      <NewTeamModal
        open={newTeamOpen}
        activeProjectId={state.activeProjectId}
        activeRepo={state.activeRepo}
        defaultOrgUnitId={state.orgUnits[0]?.id || 'org-eng'}
        onClose={() => setNewTeamOpen(false)}
        onCreate={handleCreateTeam}
      />
    </div>
  );
}
