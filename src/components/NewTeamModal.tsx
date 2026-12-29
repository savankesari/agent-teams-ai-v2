import { useState } from 'react';
import { X, Loader2, AlertCircle } from 'lucide-react';
import type { AgentMember, PermissionScope, RepoAnalysis, TaskItem, Team } from '../types/domain';

interface NewTeamModalProps {
  open: boolean;
  activeProjectId: string;
  activeRepo: RepoAnalysis;
  defaultOrgUnitId: string;
  onClose: () => void;
  onCreate: (team: Team, agents: AgentMember[], tasks: TaskItem[]) => void;
}

export function NewTeamModal({
  open,
  activeProjectId,
  activeRepo,
  defaultOrgUnitId,
  onClose,
  onCreate,
}: NewTeamModalProps) {
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleGenerateWithAI(e: React.FormEvent) {
    e.preventDefault();
    if (!goal.trim()) {
      setError('Describe the outcome you want your new team to deliver.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/team/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: goal.trim(),
          repoName: activeRepo.fullName,
          repoSummary: `${activeRepo.description} | Languages: ${activeRepo.languages.join(', ')} | Top dirs: ${activeRepo.topDirs.join(', ')}`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Could not generate team from goal.');
        return;
      }

      const gen = data.generated;
      const teamId = `team-${Date.now()}`;
      const createdAgents: AgentMember[] = (gen.agents || []).map((a: Record<string, unknown>, idx: number) => ({
        id: `agent-${Date.now()}-${idx}`,
        name: String(a.name || `Agent ${idx + 1}`),
        role: String(a.role || 'Specialist'),
        specialty: String(a.specialty || 'Delivery'),
        teamId,
        isLead: Boolean(a.isLead) || idx === 0,
        runtime: 'Gemini Interactions API',
        modelTier: (a.modelTier === 'fast' || a.modelTier === 'deep' ? a.modelTier : 'balanced'),
        modelLabel:
          a.modelTier === 'deep'
            ? 'Gemini Deep Tier'
            : a.modelTier === 'fast'
              ? 'Gemini Fast Tier'
              : 'Gemini Balanced Tier',
        systemPrompt: String(a.systemPrompt || 'Deliver verified, clean work.'),
        permissions: Array.isArray(a.permissions)
          ? (a.permissions as PermissionScope['id'][])
          : ['read_repo'],
        contextLimitTokens: 1000000,
        monthlyTokenCap: 1000000,
        tokensUsed: 0,
        handoffTargets: [],
        escalationRule: String(a.escalationRule || 'Escalate blockers to the Team Lead.'),
      }));

      const leadId = createdAgents.find((a) => a.isLead)?.id || createdAgents[0]?.id || '';
      const team: Team = {
        id: teamId,
        orgUnitId: defaultOrgUnitId,
        name: String(gen.teamName || 'Custom Squad'),
        mission: String(gen.mission || goal.trim()),
        soloMode: createdAgents.length <= 1,
        autonomy: 'approve_high_risk',
        separateProjectContext: true,
        communicationRules: Array.isArray(gen.communicationRules)
          ? gen.communicationRules.map(String)
          : ['Attach a Memory Checkpoint before moving tasks to review.'],
        leadAgentId: leadId,
        maxParallelWorkers: Math.max(2, createdAgents.length),
      };

      const taskIds = (gen.tasks || []).map((_: unknown, idx: number) => `task-${Date.now()}-${idx}`);
      const createdTasks: TaskItem[] = (gen.tasks || []).map((t: Record<string, unknown>, idx: number) => {
        const ownerIdx = Number(t.ownerIndex ?? 0);
        const owner = createdAgents[Math.min(createdAgents.length - 1, Math.max(0, ownerIdx))] || createdAgents[0];
        const deps = Array.isArray(t.dependsOnIndices)
          ? (t.dependsOnIndices as number[])
              .filter((d) => Number.isInteger(d) && d >= 0 && d < idx)
              .map((d) => taskIds[d])
          : [];
        return {
          id: taskIds[idx],
          projectId: activeProjectId,
          teamId,
          title: String(t.title || `Task ${idx + 1}`),
          description: String(t.description || ''),
          status: deps.length > 0 ? 'backlog' : 'ready',
          priority:
            t.priority === 'critical' || t.priority === 'high' || t.priority === 'low'
              ? t.priority
              : 'medium',
          assigneeId: owner?.id || leadId,
          reviewerId: leadId,
          dependsOn: deps,
          acceptanceCriteria: Array.isArray(t.acceptanceCriteria)
            ? t.acceptanceCriteria.map(String)
            : ['Passes review'],
          estimatedInputTokens: 25000,
          estimatedOutputTokens: 12000,
          actualTokens: 0,
          costUsd: 0,
          contextUtilizationPct: 10,
          comments: [],
          checkpoints: [],
          updatedAt: new Date().toISOString(),
        };
      });

      onCreate(team, createdAgents, createdTasks);
      setGoal('');
      onClose();
    } catch {
      setError('Network error while generating team.');
    } finally {
      setLoading(false);
    }
  }

  function handleStarterTemplate() {
    const teamId = `team-${Date.now()}`;
    const leadId = `agent-${Date.now()}-lead`;
    const qaId = `agent-${Date.now()}-qa`;
    const topic = goal.trim() || `${activeRepo.repo} reliability upgrade`;
    const team: Team = {
      id: teamId,
      orgUnitId: defaultOrgUnitId,
      name: `Delivery Squad: ${topic.slice(0, 26)}`,
      mission: topic,
      soloMode: false,
      autonomy: 'approve_high_risk',
      separateProjectContext: true,
      communicationRules: [
        'Write a concise Memory Checkpoint after every build step.',
        'Route verification and regression checks to the QA Specialist.',
      ],
      leadAgentId: leadId,
      maxParallelWorkers: 2,
    };
    const agents: AgentMember[] = [
      {
        id: leadId,
        name: 'Jordan Patel',
        role: 'Lead Engineer',
        specialty: 'Architecture & delivery',
        teamId,
        isLead: true,
        runtime: 'Gemini Interactions API',
        modelTier: 'balanced',
        modelLabel: 'Gemini Balanced Tier',
        systemPrompt: `Lead the effort for: ${topic}.`,
        permissions: ['read_repo', 'edit_code', 'open_pr'],
        contextLimitTokens: 1000000,
        monthlyTokenCap: 1000000,
        tokensUsed: 0,
        handoffTargets: [qaId],
        escalationRule: 'Ask the user before changing public interfaces.',
      },
      {
        id: qaId,
        name: 'Samira Haddad',
        role: 'QA Specialist',
        specialty: 'Test coverage & security checks',
        teamId,
        isLead: false,
        runtime: 'Gemini Interactions API',
        modelTier: 'fast',
        modelLabel: 'Gemini Fast Tier',
        systemPrompt: `Verify deliverables for: ${topic}.`,
        permissions: ['read_repo', 'run_tests', 'comment_issue'],
        contextLimitTokens: 1000000,
        monthlyTokenCap: 800000,
        tokensUsed: 0,
        handoffTargets: [leadId],
        escalationRule: 'Block merge if acceptance checks fail.',
      },
    ];
    const t1 = `task-${Date.now()}-1`;
    const t2 = `task-${Date.now()}-2`;
    const tasks: TaskItem[] = [
      {
        id: t1,
        projectId: activeProjectId,
        teamId,
        title: `Plan & implement: ${topic.slice(0, 40)}`,
        description: `Scoped deliverable targeting ${activeRepo.fullName}.`,
        status: 'ready',
        priority: 'high',
        assigneeId: leadId,
        reviewerId: qaId,
        dependsOn: [],
        acceptanceCriteria: ['Matches repository conventions', 'Checkpoint recorded'],
        estimatedInputTokens: 30000,
        estimatedOutputTokens: 15000,
        actualTokens: 0,
        costUsd: 0,
        contextUtilizationPct: 10,
        comments: [],
        checkpoints: [],
        updatedAt: new Date().toISOString(),
      },
      {
        id: t2,
        projectId: activeProjectId,
        teamId,
        title: 'Run verification & scope audit',
        description: 'Validate acceptance criteria and least-privilege scopes.',
        status: 'backlog',
        priority: 'medium',
        assigneeId: qaId,
        reviewerId: leadId,
        dependsOn: [t1],
        acceptanceCriteria: ['All unit tests pass'],
        estimatedInputTokens: 18000,
        estimatedOutputTokens: 8000,
        actualTokens: 0,
        costUsd: 0,
        contextUtilizationPct: 5,
        comments: [],
        checkpoints: [],
        updatedAt: new Date().toISOString(),
      },
    ];
    onCreate(team, agents, tasks);
    setGoal('');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4" role="dialog" aria-modal="true" aria-label="New Team from Goal">
      <div className="w-full max-w-lg rounded-xl border border-border-hairline bg-surface p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-border-hairline pb-3">
          <h2 className="text-base font-semibold text-ink">Assemble New Team from Goal</h2>
          <button
            type="button"
            aria-label="Close New Team dialog"
            onClick={onClose}
            className="rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleGenerateWithAI} className="mt-4 space-y-4">
          <p className="text-xs leading-relaxed text-ink-secondary">
            Target repository: <span className="font-mono text-ink">{activeRepo.fullName}</span>.
            Describe what you want accomplished and the Lead Architect will assemble specialist roles, permissions, and wave-ordered tasks.
          </p>

          <div>
            <label htmlFor="team-goal-input" className="block text-xs font-medium text-ink-secondary">
              Goal or Project Brief
            </label>
            <textarea
              id="team-goal-input"
              rows={4}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="e.g. Add automated PR security checks, reduce CI build time by 30%, and generate AGENTS.md docs for contributors."
              className="mt-1.5 w-full rounded-lg border border-border-hairline bg-canvas/40 px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-critical/25 bg-red-50/70 p-3 text-xs text-critical">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleStarterTemplate}
              className="rounded-lg border border-border-hairline px-3.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
            >
              Use Starter Template
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-border-hairline px-3.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {loading ? 'Assembling…' : 'Generate with Gemini'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
