import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  AgentMember,
  AutonomyMode,
  ModelTier,
  PermissionScope,
  RuntimeTarget,
  WorkspaceState,
} from '../types/domain';

interface TeamsViewProps {
  state: WorkspaceState;
  onUpdateTeam: (teamId: string, patch: Partial<{ soloMode: boolean; autonomy: AutonomyMode; maxParallelWorkers: number }>) => void;
  onUpdateAgentTier: (agentId: string, tier: ModelTier) => void;
  onAddAgent: (agent: AgentMember) => void;
  onTogglePlugin: (pluginId: string) => void;
  onToggleSchedule: (scheduleId: string) => void;
}

const ALL_SCOPES: PermissionScope[] = [
  { id: 'read_repo', label: 'Read Repo', risk: 'low' },
  { id: 'comment_issue', label: 'Comment Issues', risk: 'low' },
  { id: 'run_tests', label: 'Run Tests', risk: 'medium' },
  { id: 'edit_code', label: 'Edit Code', risk: 'medium' },
  { id: 'open_pr', label: 'Open PR', risk: 'high' },
  { id: 'deploy_preview', label: 'Deploy Preview', risk: 'high' },
];

const MODEL_LABEL_BY_TIER: Record<ModelTier, string> = {
  fast: 'Gemini Fast Tier',
  balanced: 'Gemini Balanced Tier',
  deep: 'Gemini Deep Tier',
};

export function TeamsView({
  state,
  onUpdateTeam,
  onUpdateAgentTier,
  onAddAgent,
  onTogglePlugin,
  onToggleSchedule,
}: TeamsViewProps) {
  const [selectedTeamId, setSelectedTeamId] = useState(state.teams[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'roster' | 'plugins' | 'schedules'>('roster');
  const [showAddAgent, setShowAddAgent] = useState(false);

  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newSpecialty, setNewSpecialty] = useState('');
  const [newTier, setNewTier] = useState<ModelTier>('balanced');
  const [newRuntime, setNewRuntime] = useState<RuntimeTarget>('Gemini Interactions API');
  const [newScopes, setNewScopes] = useState<PermissionScope['id'][]>(['read_repo', 'run_tests']);
  const [formError, setFormError] = useState<string | null>(null);

  const activeTeam = state.teams.find((t) => t.id === selectedTeamId) || state.teams[0];
  const teamAgents = state.agents.filter((a) => a.teamId === activeTeam?.id);

  function toggleScope(id: PermissionScope['id']) {
    setNewScopes((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  }

  function handleCreateAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTeam) return;
    if (!newName.trim() || !newRole.trim()) {
      setFormError('Enter both agent name and role.');
      return;
    }
    const agent: AgentMember = {
      id: `agent-${Date.now()}`,
      name: newName.trim(),
      role: newRole.trim(),
      specialty: newSpecialty.trim() || 'General delivery and review support',
      teamId: activeTeam.id,
      isLead: false,
      runtime: newRuntime,
      modelTier: newTier,
      modelLabel: MODEL_LABEL_BY_TIER[newTier],
      systemPrompt: `You are ${newName.trim()}, a ${newRole.trim()} specializing in ${newSpecialty.trim() || 'engineering delivery'}. Attach a concise Memory Checkpoint before handing off tasks.`,
      permissions: newScopes.length ? newScopes : ['read_repo'],
      contextLimitTokens: 1000000,
      monthlyTokenCap: newTier === 'deep' ? 800000 : newTier === 'balanced' ? 1200000 : 1500000,
      tokensUsed: 0,
      handoffTargets: activeTeam.leadAgentId ? [activeTeam.leadAgentId] : [],
      escalationRule: 'Escalate blockers or breaking changes directly to the Team Lead.',
    };
    onAddAgent(agent);
    setNewName('');
    setNewRole('');
    setNewSpecialty('');
    setNewScopes(['read_repo', 'run_tests']);
    setFormError(null);
    setShowAddAgent(false);
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-ink-muted">Organization Hierarchy · Model Routing · Least-Privilege Scopes</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">Teams &amp; Organization</h1>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-surface-muted p-1 shrink-0">
          {(['roster', 'plugins', 'schedules'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {tab === 'roster' ? 'Team Roster' : tab === 'plugins' ? 'MCP Plugins' : 'Schedules'}
            </button>
          ))}
        </div>
      </section>

      {activeTab === 'roster' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <aside className="rounded-xl border border-border-hairline bg-surface p-5 xl:col-span-4">
            <h2 className="text-sm font-semibold text-ink">Departments &amp; Teams</h2>
            <div className="mt-3 space-y-4">
              {state.orgUnits.map((unit) => {
                const unitTeams = state.teams.filter((t) => t.orgUnitId === unit.id);
                return (
                  <div key={unit.id}>
                    <p className="text-xs font-medium text-ink-muted">
                      {unit.parentId ? '↳ ' : ''}{unit.name}
                    </p>
                    {unitTeams.length === 0 ? (
                      <p className="mt-1 text-xs text-ink-secondary">Shared review unit</p>
                    ) : (
                      <div className="mt-1.5 space-y-1.5">
                        {unitTeams.map((team) => {
                          const count = state.agents.filter((a) => a.teamId === team.id).length;
                          const isSelected = activeTeam?.id === team.id;
                          return (
                            <button
                              key={team.id}
                              type="button"
                              onClick={() => setSelectedTeamId(team.id)}
                              className={`w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-accent bg-accent-soft text-ink'
                                  : 'border-border-hairline bg-canvas/40 text-ink-secondary hover:bg-surface-muted'
                              }`}
                            >
                              <p className="text-sm font-medium text-ink">{team.name}</p>
                              <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                                {count} agents · max {team.maxParallelWorkers} parallel · {team.soloMode ? 'Solo mode' : 'Squad mode'}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {activeTeam && (
            <section className="space-y-6 xl:col-span-8">
              <div className="rounded-xl border border-border-hairline bg-surface p-6">
                <div className="flex flex-col gap-4 border-b border-border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-ink">{activeTeam.name}</h2>
                    <p className="mt-1 text-sm text-ink-secondary">{activeTeam.mission}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddAgent(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-medium text-white hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Specialist
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="team-autonomy" className="block text-xs font-medium text-ink-secondary">
                      Autonomy Policy
                    </label>
                    <select
                      id="team-autonomy"
                      value={activeTeam.autonomy}
                      onChange={(e) =>
                        onUpdateTeam(activeTeam.id, { autonomy: e.target.value as AutonomyMode })
                      }
                      className="mt-1 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                    >
                      <option value="autonomous">Autonomous</option>
                      <option value="approve_high_risk">Approve high-risk scopes</option>
                      <option value="approve_every_action">Approve every action</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="team-parallel" className="block text-xs font-medium text-ink-secondary">
                      Max Parallel Workers
                    </label>
                    <input
                      id="team-parallel"
                      type="number"
                      min={1}
                      max={30}
                      value={activeTeam.maxParallelWorkers}
                      onChange={(e) =>
                        onUpdateTeam(activeTeam.id, {
                          maxParallelWorkers: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 font-mono text-xs text-ink tabular-nums focus:border-accent focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      onClick={() => onUpdateTeam(activeTeam.id, { soloMode: !activeTeam.soloMode })}
                      className="rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-surface-muted whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {activeTeam.soloMode ? 'Switch to Full Squad' : 'Enable Solo Mode'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {teamAgents.map((agent) => (
                  <article key={agent.id} className="rounded-xl border border-border-hairline bg-surface p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-ink-muted">
                          {agent.role}{agent.isLead ? ' · Lead' : ''}
                        </p>
                        <h3 className="mt-0.5 text-base font-semibold text-ink">{agent.name}</h3>
                      </div>
                      <span className="font-mono text-xs text-ink-secondary tabular-nums shrink-0">
                        {Math.round(agent.tokensUsed / 1000)}k tok
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">{agent.specialty}</p>
                    <p className="mt-1.5 text-[11px] text-ink-muted">Runtime: {agent.runtime}</p>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-border-hairline pt-3">
                      <label htmlFor={`tier-${agent.id}`} className="text-xs text-ink-muted">
                        Model Tier
                      </label>
                      <select
                        id={`tier-${agent.id}`}
                        value={agent.modelTier}
                        onChange={(e) => onUpdateAgentTier(agent.id, e.target.value as ModelTier)}
                        className="rounded-md border border-border-hairline bg-canvas/50 px-2.5 py-1 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                      >
                        <option value="fast">Fast Tier</option>
                        <option value="balanced">Balanced Tier</option>
                        <option value="deep">Deep Tier</option>
                      </select>
                    </div>
                    <p className="mt-2 font-mono text-[11px] text-ink-muted">
                      Scopes: {agent.permissions.join(', ')}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === 'plugins' && (
        <section className="rounded-xl border border-border-hairline bg-surface">
          <div className="border-b border-border-hairline px-6 py-4">
            <h2 className="text-base font-semibold text-ink">Universal MCP Plugin Registry</h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Toggle tools included in the exported .mcp.json manifest. Each plugin declares least-privilege scopes.
            </p>
          </div>
          <div className="divide-y divide-border-hairline">
            {state.plugins.map((plugin) => (
              <div key={plugin.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs text-ink-muted">
                    {plugin.category} · {plugin.verified ? 'Verified policy' : 'Unverified'}
                  </p>
                  <h3 className="mt-0.5 text-sm font-semibold text-ink">{plugin.name}</h3>
                  <p className="mt-0.5 text-xs text-ink-secondary">{plugin.description}</p>
                  <p className="mt-1 font-mono text-[11px] text-ink-muted">
                    Required scopes: {plugin.requiredScopes.join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePlugin(plugin.id)}
                  className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    plugin.enabled
                      ? 'border-nominal/30 bg-emerald-50 text-nominal'
                      : 'border-border-hairline bg-canvas text-ink-secondary hover:text-ink'
                  }`}
                >
                  {plugin.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'schedules' && (
        <section className="rounded-xl border border-border-hairline bg-surface">
          <div className="border-b border-border-hairline px-6 py-4">
            <h2 className="text-base font-semibold text-ink">Scheduled Automation</h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Recurring agent runs linked to Kanban tasks across UTC and team timezones.
            </p>
          </div>
          <div className="divide-y divide-border-hairline">
            {state.schedules.map((sch) => {
              const team = state.teams.find((t) => t.id === sch.teamId);
              return (
                <div key={sch.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs text-ink-muted">
                      {team?.name || 'All teams'} · Cron <span className="font-mono text-ink">{sch.cron}</span> ({sch.timezone})
                    </p>
                    <h3 className="mt-0.5 text-sm font-semibold text-ink">{sch.label}</h3>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      Linked task: {sch.linkedTaskTitle} · Next run: {sch.nextRunLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSchedule(sch.id)}
                    className={`rounded-lg border px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      sch.enabled
                        ? 'border-accent/30 bg-accent-soft text-accent'
                        : 'border-border-hairline bg-canvas text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {sch.enabled ? 'Active' : 'Paused'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {showAddAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4" role="dialog" aria-modal="true" aria-label="Add Specialist Agent">
          <div className="w-full max-w-lg rounded-xl border border-border-hairline bg-surface p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-border-hairline pb-3">
              <h2 className="text-base font-semibold text-ink">Add Specialist Agent</h2>
              <button
                type="button"
                aria-label="Close Add Specialist dialog"
                onClick={() => setShowAddAgent(false)}
                className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateAgent} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="agent-name" className="block text-xs font-medium text-ink-secondary">Name</label>
                  <input
                    id="agent-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Nadia Kim"
                    className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="agent-role" className="block text-xs font-medium text-ink-secondary">Role</label>
                  <input
                    id="agent-role"
                    type="text"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    placeholder="e.g. Performance Auditor"
                    className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="agent-specialty" className="block text-xs font-medium text-ink-secondary">Specialty</label>
                <input
                  id="agent-specialty"
                  type="text"
                  value={newSpecialty}
                  onChange={(e) => setNewSpecialty(e.target.value)}
                  placeholder="e.g. Bundle profiling, latency budgets, caching"
                  className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="agent-tier" className="block text-xs font-medium text-ink-secondary">Model Tier</label>
                  <select
                    id="agent-tier"
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value as ModelTier)}
                    className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="fast">Fast Tier</option>
                    <option value="balanced">Balanced Tier</option>
                    <option value="deep">Deep Tier</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="agent-runtime" className="block text-xs font-medium text-ink-secondary">Runtime Target</label>
                  <select
                    id="agent-runtime"
                    value={newRuntime}
                    onChange={(e) => setNewRuntime(e.target.value as RuntimeTarget)}
                    className="mt-1 w-full rounded-lg border border-border-hairline px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                  >
                    <option>Gemini Interactions API</option>
                    <option>Claude Code</option>
                    <option>Codex CLI</option>
                    <option>OpenCode</option>
                    <option>Cursor</option>
                    <option>GitHub Copilot</option>
                    <option>Local Ollama</option>
                  </select>
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-ink-secondary">Least-Privilege Scopes</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ALL_SCOPES.map((scope) => (
                    <label key={scope.id} className="flex items-center gap-2 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={newScopes.includes(scope.id)}
                        onChange={() => toggleScope(scope.id)}
                        className="rounded border-border-hairline text-accent focus:ring-accent"
                      />
                      <span>{scope.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              {formError && <p className="text-xs text-critical">{formError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddAgent(false)}
                  className="rounded-lg border border-border-hairline px-4 py-2 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover cursor-pointer"
                >
                  Save Specialist
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
