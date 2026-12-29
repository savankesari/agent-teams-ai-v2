import type {
  AgentMember,
  AttentionItem,
  BudgetConfig,
  ExecutionWave,
  ExecutionWavePlan,
  ExportArtifact,
  McpPlugin,
  ModelTier,
  RepoAnalysis,
  RepoUpgradeRecommendation,
  TaskItem,
  Team,
  TokenAnalyticsSummary,
} from '../types/domain';

export const TIER_RATE_PER_1K: Record<ModelTier, number> = {
  fast: 0.0004,
  balanced: 0.0022,
  deep: 0.0085,
};

export const TIER_LABELS: Record<ModelTier, string> = {
  fast: 'Fast Tier (Triage & Docs)',
  balanced: 'Balanced Tier (Build & Review)',
  deep: 'Deep Tier (Architecture & Security)',
};

/**
 * Groups active tasks into parallel execution waves using Kahn's algorithm.
 * Circular dependencies are surfaced explicitly instead of hanging or dropping nodes.
 */
export function computeExecutionWaves(tasks: TaskItem[]): ExecutionWavePlan {
  const activeTasks = tasks.filter((t) => t.status !== 'done');
  const idSet = new Set(activeTasks.map((t) => t.id));
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const task of activeTasks) {
    inDegree.set(task.id, 0);
    dependents.set(task.id, []);
  }

  for (const task of activeTasks) {
    const validDeps = task.dependsOn.filter((depId) => idSet.has(depId) && depId !== task.id);
    const uniqueDeps = Array.from(new Set(validDeps));
    inDegree.set(task.id, uniqueDeps.length);
    for (const depId of uniqueDeps) {
      dependents.get(depId)?.push(task.id);
    }
  }

  const waves: ExecutionWave[] = [];
  const remaining = new Map(activeTasks.map((t) => [t.id, t]));
  let waveIndex = 1;

  while (remaining.size > 0) {
    const ready: TaskItem[] = [];
    for (const [id, task] of remaining.entries()) {
      if ((inDegree.get(id) ?? 0) === 0) {
        ready.push(task);
      }
    }

    if (ready.length === 0) {
      break;
    }

    ready.sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority));
    waves.push({ waveIndex, tasks: ready });

    for (const task of ready) {
      remaining.delete(task.id);
      for (const nextId of dependents.get(task.id) ?? []) {
        inDegree.set(nextId, Math.max(0, (inDegree.get(nextId) ?? 0) - 1));
      }
    }
    waveIndex += 1;
  }

  return {
    waves,
    cycleTaskIds: Array.from(remaining.keys()),
    criticalPathLength: waves.length,
  };
}

function priorityRank(priority: TaskItem['priority']): number {
  switch (priority) {
    case 'critical':
      return 0;
    case 'high':
      return 1;
    case 'medium':
      return 2;
    case 'low':
      return 3;
  }
}

export function calculateTokenForecast(
  tasks: TaskItem[],
  agents: AgentMember[],
  teams: Team[],
  budget: BudgetConfig
): TokenAnalyticsSummary {
  const totalTokens = agents.reduce((sum, a) => sum + a.tokensUsed, 0);

  const tierTotals: Record<ModelTier, { tokens: number; usd: number; agentCount: number }> = {
    fast: { tokens: 0, usd: 0, agentCount: 0 },
    balanced: { tokens: 0, usd: 0, agentCount: 0 },
    deep: { tokens: 0, usd: 0, agentCount: 0 },
  };

  for (const agent of agents) {
    const rate = TIER_RATE_PER_1K[agent.modelTier];
    tierTotals[agent.modelTier].tokens += agent.tokensUsed;
    tierTotals[agent.modelTier].usd += (agent.tokensUsed / 1000) * rate;
    tierTotals[agent.modelTier].agentCount += 1;
  }

  const estimatedUsd = tierTotals.fast.usd + tierTotals.balanced.usd + tierTotals.deep.usd;
  const allDeepCostUsd = (totalTokens / 1000) * TIER_RATE_PER_1K.deep;
  const smartRoutingSavingsUsd = Math.max(0, allDeepCostUsd - estimatedUsd);
  const smartRoutingSavingsPct =
    allDeepCostUsd > 0 ? (smartRoutingSavingsUsd / allDeepCostUsd) * 100 : 0;

  const tokenBurnPct =
    budget.monthlyTokenBudget > 0 ? (totalTokens / budget.monthlyTokenBudget) * 100 : 0;
  const usdBurnPct =
    budget.monthlyUsdBudget > 0 ? (estimatedUsd / budget.monthlyUsdBudget) * 100 : 0;

  const peakBurnPct = Math.max(tokenBurnPct, usdBurnPct);
  const budgetState: TokenAnalyticsSummary['budgetState'] =
    peakBurnPct >= budget.hardCapThresholdPct
      ? 'exceeded'
      : peakBurnPct >= budget.warningThresholdPct
        ? 'warning'
        : 'nominal';

  const byTeam = teams.map((team) => {
    const teamAgents = agents.filter((a) => a.teamId === team.id);
    const tokens = teamAgents.reduce((s, a) => s + a.tokensUsed, 0);
    const usd = teamAgents.reduce(
      (s, a) => s + (a.tokensUsed / 1000) * TIER_RATE_PER_1K[a.modelTier],
      0
    );
    const taskCount = tasks.filter((t) => t.teamId === team.id).length;
    return {
      teamId: team.id,
      teamName: team.name,
      tokens,
      usd: roundCurrency(usd),
      taskCount,
    };
  });

  const byTier = (['fast', 'balanced', 'deep'] as ModelTier[]).map((tier) => ({
    tier,
    label: TIER_LABELS[tier],
    tokens: tierTotals[tier].tokens,
    usd: roundCurrency(tierTotals[tier].usd),
    agentCount: tierTotals[tier].agentCount,
  }));

  const weights = [0.09, 0.12, 0.11, 0.17, 0.19, 0.14, 0.18];
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const avgRate = totalTokens > 0 ? estimatedUsd / (totalTokens / 1000) : TIER_RATE_PER_1K.balanced;
  const dailyUsage = days.map((day, i) => {
    const tokens = Math.round(totalTokens * weights[i]);
    return {
      day,
      tokens,
      usd: roundCurrency((tokens / 1000) * avgRate),
    };
  });

  return {
    totalTokens,
    estimatedUsd: roundCurrency(estimatedUsd),
    allDeepCostUsd: roundCurrency(allDeepCostUsd),
    smartRoutingSavingsUsd: roundCurrency(smartRoutingSavingsUsd),
    smartRoutingSavingsPct: Math.round(smartRoutingSavingsPct),
    tokenBurnPct: Math.round(tokenBurnPct * 10) / 10,
    usdBurnPct: Math.round(usdBurnPct * 10) / 10,
    budgetState,
    byTier,
    byTeam,
    dailyUsage,
  };
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function sortAttentionQueue(items: AttentionItem[]): AttentionItem[] {
  const severityWeight: Record<AttentionItem['severity'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
  };
  const statusWeight: Record<AttentionItem['status'], number> = {
    open: 0,
    approved: 1,
    resolved: 2,
    dismissed: 3,
  };

  return [...items].sort((a, b) => {
    const sDiff = statusWeight[a.status] - statusWeight[b.status];
    if (sDiff !== 0) return sDiff;
    const sevDiff = severityWeight[a.severity] - severityWeight[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function buildRepoUpgradeRecommendations(
  repo: RepoAnalysis
): RepoUpgradeRecommendation[] {
  const recs: RepoUpgradeRecommendation[] = [];

  if (!repo.hasAgentsMd) {
    recs.push({
      id: 'rec-agents-md',
      title: `Add AGENTS.md orchestration guide to ${repo.repo}`,
      category: 'Orchestration',
      priority: 'high',
      rationale: 'No root AGENTS.md was detected. Coding agents navigate faster and avoid conflicting edits when team ownership, autonomy rules, and directory boundaries live at the root.',
      deliverable: 'Commit AGENTS.md with squad roster, communication protocol, and execution wave rules.',
      targetFile: 'AGENTS.md',
      recommendedRole: 'Lead Architect',
    });
  }

  if (!repo.hasClaudeMd) {
    recs.push({
      id: 'rec-claude-md',
      title: 'Standardize coding rules & escalation protocol (CLAUDE.md)',
      category: 'Context',
      priority: 'medium',
      rationale: 'Missing CLAUDE.md means agents lack explicit checkpointing, formatting, and escalation guardrails across long-running tasks.',
      deliverable: 'Add CLAUDE.md defining handoff checkpoints and test-first review gates.',
      targetFile: 'CLAUDE.md',
      recommendedRole: 'Context & Memory Specialist',
    });
  }

  if (!repo.hasMcpConfig) {
    recs.push({
      id: 'rec-mcp-config',
      title: 'Configure least-privilege .mcp.json tool scopes',
      category: 'Security',
      priority: 'high',
      rationale: 'No .mcp.json manifest was detected. Explicitly scoping tool servers prevents over-privileged write or deploy access.',
      deliverable: 'Add .mcp.json generated from your enabled MCP plugins and verified scopes.',
      targetFile: '.mcp.json',
      recommendedRole: 'QA & Security Verifier',
    });
  }

  if (!repo.hasCi) {
    recs.push({
      id: 'rec-ci-workflow',
      title: 'Add automated PR review & config validation workflow',
      category: 'Operations',
      priority: 'high',
      rationale: 'No GitHub Actions workflows were found. Automated pull request checks ensure team configs and builds stay green.',
      deliverable: 'Add .github/workflows/agent-team-review.yml with read-only default permissions.',
      targetFile: '.github/workflows/agent-team-review.yml',
      recommendedRole: 'CI & Workflow Engineer',
    });
  }

  if (!repo.hasTests) {
    recs.push({
      id: 'rec-tests',
      title: 'Introduce fast unit test harness for agent verification',
      category: 'Operations',
      priority: 'high',
      rationale: 'No standard test directory was detected. Reviewer agents verify deliverables reliably when deterministic unit tests run in milliseconds.',
      deliverable: 'Create tests/ directory with core smoke tests runnable via CI and local tooling.',
      targetFile: 'tests/',
      recommendedRole: 'QA & Security Verifier',
    });
  }

  if (!repo.hasSecurityPolicy) {
    recs.push({
      id: 'rec-security-md',
      title: 'Publish SECURITY.md disclosure & scope policy',
      category: 'Security',
      priority: 'medium',
      rationale: 'Adding a clear SECURITY.md documents secret handling, approval gates, and vulnerability reporting for human and AI contributors.',
      deliverable: 'Add SECURITY.md aligned with your team autonomy policy.',
      targetFile: 'SECURITY.md',
      recommendedRole: 'QA & Security Verifier',
    });
  }

  // Always offer high-value multi-agent architecture upgrades tailored to the repo.
  recs.push({
    id: 'rec-wave-dag',
    title: 'Adopt DAG execution waves for parallel agent PRs',
    category: 'Architecture',
    priority: 'high',
    rationale: `Parallelize independent changes across ${repo.topDirs.slice(0, 3).join(', ') || 'your modules'} while automatically surfacing circular task dependencies.`,
    deliverable: 'Commit .agent-teams/team.config.json with dependency-aware concurrency limits.',
    targetFile: '.agent-teams/team.config.json',
    recommendedRole: 'Lead Architect',
  });

  recs.push({
    id: 'rec-checkpoints',
    title: 'Enable structured Memory Checkpoints on task handoffs',
    category: 'Context',
    priority: 'medium',
    rationale: 'Compress completed implementation threads into decisions, open risks, and touched files so reviewers stay well under context limits.',
    deliverable: 'Include role-prompts.md checkpoint instructions for every specialist agent.',
    targetFile: '.agent-teams/role-prompts.md',
    recommendedRole: 'Context & Memory Specialist',
  });

  return recs;
}

export function computeRepoReadinessFindings(repo: RepoAnalysis): {
  present: string[];
  missing: string[];
} {
  const present: string[] = [];
  const missing: string[] = [];

  if (repo.hasAgentsMd) present.push('AGENTS.md navigation guide');
  else missing.push('AGENTS.md navigation guide');

  if (repo.hasClaudeMd) present.push('CLAUDE.md coding instructions');
  else missing.push('CLAUDE.md coding instructions');

  if (repo.hasMcpConfig) present.push('.mcp.json tool configuration');
  else missing.push('.mcp.json tool configuration');

  if (repo.hasCi) present.push('GitHub Actions CI workflows');
  else missing.push('GitHub Actions CI workflows');

  if (repo.hasTests) present.push('Automated test directory');
  else missing.push('Automated test directory');

  if (repo.hasSecurityPolicy) present.push('SECURITY.md policy');
  else missing.push('SECURITY.md policy');

  return { present, missing };
}

export function executeWorkspaceCommand(
  rawInput: string,
  context: {
    repo: RepoAnalysis;
    teams: Team[];
    tasks: TaskItem[];
    budget: BudgetConfig;
    analytics: TokenAnalyticsSummary;
    wavePlan: ExecutionWavePlan;
  }
): { output: string; status: 'ok' | 'info' | 'error' } {
  const cmd = rawInput.trim().toLowerCase();
  if (!cmd) {
    return { output: 'Type "help" to see available workspace commands.', status: 'info' };
  }

  if (cmd === 'help') {
    return {
      status: 'info',
      output: [
        'Available commands:',
        '  status     Show active repository, tasks, and budget state',
        '  waves      Print topological parallel execution wave plan',
        '  teams      List teams, autonomy modes, and worker limits',
        '  budget     Inspect token usage, smart routing savings, and cap status',
        '  readiness  Check AGENTS.md, CLAUDE.md, .mcp.json, CI, tests & security',
        '  clear      Clear command history',
      ].join('\n'),
    };
  }

  if (cmd === 'status') {
    const openTasks = context.tasks.filter((t) => t.status !== 'done').length;
    const doneTasks = context.tasks.filter((t) => t.status === 'done').length;
    return {
      status: 'ok',
      output: [
        `Repository: ${context.repo.fullName} (${context.repo.defaultBranch})`,
        `Teams: ${context.teams.length} | Active tasks: ${openTasks} | Completed: ${doneTasks}`,
        `Execution waves: ${context.wavePlan.waves.length} | Cycles: ${context.wavePlan.cycleTaskIds.length}`,
        `Budget state: ${context.analytics.budgetState.toUpperCase()} (${context.analytics.tokenBurnPct}% tokens used)`,
      ].join('\n'),
    };
  }

  if (cmd === 'waves') {
    if (context.wavePlan.waves.length === 0) {
      return { status: 'info', output: 'No active tasks queued. Add a task on the Task Board.' };
    }
    const lines = context.wavePlan.waves.map(
      (w) => `Wave ${w.waveIndex}: ${w.tasks.map((t) => `[${t.priority}] ${t.title}`).join(' | ')}`
    );
    if (context.wavePlan.cycleTaskIds.length > 0) {
      lines.push(`WARNING — Circular dependency IDs: ${context.wavePlan.cycleTaskIds.join(', ')}`);
    }
    return { status: context.wavePlan.cycleTaskIds.length ? 'error' : 'ok', output: lines.join('\n') };
  }

  if (cmd === 'teams') {
    return {
      status: 'ok',
      output: context.teams
        .map(
          (t) =>
            `${t.name} — mode=${t.soloMode ? 'solo' : 'squad'} | autonomy=${t.autonomy} | maxParallel=${t.maxParallelWorkers}`
        )
        .join('\n'),
    };
  }

  if (cmd === 'budget') {
    return {
      status: context.analytics.budgetState === 'exceeded' ? 'error' : 'ok',
      output: [
        `Tokens used: ${context.analytics.totalTokens.toLocaleString()} / ${context.budget.monthlyTokenBudget.toLocaleString()} (${context.analytics.tokenBurnPct}%)`,
        `Estimated spend: $${context.analytics.estimatedUsd.toFixed(2)} / $${context.budget.monthlyUsdBudget.toFixed(2)}`,
        `Smart routing savings: $${context.analytics.smartRoutingSavingsUsd.toFixed(2)} (${context.analytics.smartRoutingSavingsPct}% saved vs all-deep tier)`,
        `Circuit breaker: ${context.budget.circuitBreakerEnabled ? 'ENABLED' : 'OFF'} (warning ${context.budget.warningThresholdPct}%, hard cap ${context.budget.hardCapThresholdPct}%)`,
      ].join('\n'),
    };
  }

  if (cmd === 'readiness') {
    const r = computeRepoReadinessFindings(context.repo);
    return {
      status: r.missing.length === 0 ? 'ok' : 'info',
      output: [
        `Readiness for ${context.repo.fullName}: ${r.present.length}/6 files present`,
        ...r.present.map((p) => `  [OK]      ${p}`),
        ...r.missing.map((m) => `  [MISSING] ${m}`),
      ].join('\n'),
    };
  }

  return {
    status: 'error',
    output: `Unknown command "${rawInput}". Type "help" for supported workspace commands.`,
  };
}

export function generateExportBundle(
  repo: RepoAnalysis,
  team: Team,
  agents: AgentMember[],
  tasks: TaskItem[],
  plugins: McpPlugin[],
  budget: BudgetConfig
): ExportArtifact[] {
  const teamAgents = agents.filter((a) => a.teamId === team.id);
  const teamTasks = tasks.filter((t) => t.teamId === team.id);
  const enabledPlugins = plugins.filter((p) => p.enabled);
  const wavePlan = computeExecutionWaves(teamTasks);

  const agentsMd = [
    `# AGENTS.md — ${repo.fullName}`,
    '',
    `> Generated by Squadron Forge for **${team.name}** (${team.soloMode ? 'Solo Mode' : `${teamAgents.length} Specialist Agents`}).`,
    '',
    '## Repository Context',
    `- Repository: ${repo.url}`,
    `- Primary Language: ${repo.primaryLanguage || 'TypeScript'}`,
    `- Default Branch: ${repo.defaultBranch}`,
    `- Detected Directories: ${repo.topDirs.slice(0, 8).join(', ') || 'src'}`,
    '',
    '## Team Mission',
    team.mission,
    '',
    '## Autonomy & Approval Policy',
    `- Mode: \`${team.autonomy}\``,
    `- Max Parallel Workers: ${team.maxParallelWorkers}`,
    `- Separate Project Context: ${team.separateProjectContext ? 'Enabled' : 'Shared'}`,
    `- Monthly Budget Cap: ${budget.monthlyTokenBudget.toLocaleString()} tokens ($${budget.monthlyUsdBudget.toFixed(2)}) · Warning at ${budget.warningThresholdPct}% · Circuit breaker ${budget.circuitBreakerEnabled ? 'ON' : 'OFF'}`,
    '',
    '## Roster & Ownership',
    ...teamAgents.map(
      (a) =>
        `- **${a.name}** (${a.role}${a.isLead ? ' · Lead' : ''}) — Tier: \`${a.modelTier}\` (${a.modelLabel}) · Runtime: ${a.runtime} · Scopes: \`${a.permissions.join(', ')}\``
    ),
    '',
    '## Communication Rules',
    ...team.communicationRules.map((rule) => `- ${rule}`),
    '',
    '## Active Execution Waves',
    ...(wavePlan.waves.length > 0
      ? wavePlan.waves.map(
          (w) => `- Wave ${w.waveIndex}: ${w.tasks.map((t) => `${t.title} (${t.priority})`).join('; ')}`
        )
      : ['- No active queued tasks. Add tasks to populate execution waves.']),
  ].join('\n');

  const claudeMd = [
    `# CLAUDE.md — ${repo.fullName}`,
    '',
    '## Engineering Standards',
    '- Preserve small, single-responsibility modules and strict TypeScript types.',
    '- Write a concise Memory Checkpoint after finishing any multi-step task so downstream reviewers do not lose context.',
    '- Never execute high-risk scopes (`open_pr`, `deploy_preview`) without checking the team approval gate.',
    '- Run repository lint and unit tests before handing work from Builder to Reviewer.',
    '',
    '## Escalation Protocol',
    ...teamAgents.map((a) => `- **${a.role}**: ${a.escalationRule}`),
    '',
    '## Enabled Tool Scopes',
    ...enabledPlugins.map(
      (p) => `- **${p.name}** (\`${p.requiredScopes.join(', ')}\`) — ${p.description}`
    ),
  ].join('\n');

  const teamConfigJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      repository: repo.fullName,
      defaultBranch: repo.defaultBranch,
      team: {
        id: team.id,
        name: team.name,
        mission: team.mission,
        soloMode: team.soloMode,
        autonomy: team.autonomy,
        maxParallelWorkers: team.maxParallelWorkers,
        separateProjectContext: team.separateProjectContext,
        leadAgentId: team.leadAgentId,
        communicationRules: team.communicationRules,
      },
      budget,
      smartRouting: {
        enabled: true,
        ratesPer1kUsd: TIER_RATE_PER_1K,
      },
      agents: teamAgents.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        isLead: a.isLead,
        runtime: a.runtime,
        modelTier: a.modelTier,
        modelLabel: a.modelLabel,
        permissions: a.permissions,
        contextLimitTokens: a.contextLimitTokens,
        monthlyTokenCap: a.monthlyTokenCap,
        handoffTargets: a.handoffTargets,
      })),
    },
    null,
    2
  );

  const mcpServers: Record<string, { command: string; args: string[]; scopes: string[] }> = {};
  for (const plugin of enabledPlugins) {
    mcpServers[plugin.id] = {
      command: 'npx',
      args: ['-y', `@squadron-forge/mcp-${plugin.id}`],
      scopes: plugin.requiredScopes,
    };
  }
  const mcpJson = JSON.stringify({ mcpServers }, null, 2);

  const workflowYaml = [
    `name: Agent Team Review — ${team.name}`,
    '',
    'on:',
    '  pull_request:',
    `    branches: [${repo.defaultBranch}]`,
    '  workflow_dispatch:',
    '',
    'permissions:',
    '  contents: read',
    '  pull-requests: write',
    '',
    'jobs:',
    '  verify-and-review:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - uses: actions/setup-node@v4',
    '        with:',
    '          node-version: 22',
    '      - name: Verify AGENTS.md & team config',
    '        run: |',
    '          test -f AGENTS.md',
    '          test -f .agent-teams/team.config.json',
    '          node -e "JSON.parse(require(\'fs\').readFileSync(\'.agent-teams/team.config.json\',\'utf8\'))"',
    '      - name: Summarize wave plan for reviewers',
    '        run: echo "Team autonomy mode: ' + team.autonomy + ' | Max parallel: ' + team.maxParallelWorkers + '"',
  ].join('\n');

  const promptsDoc = teamAgents
    .map(
      (a) =>
        `## ${a.name} — ${a.role}\n\n- Model Tier: \`${a.modelTier}\` (${a.modelLabel})\n- Permissions: \`${a.permissions.join(', ')}\`\n- Handoff To: ${a.handoffTargets.length ? a.handoffTargets.join(', ') : 'Team Lead'}\n\n### System Prompt\n\n${a.systemPrompt}\n`
    )
    .join('\n---\n\n');

  return [
    {
      path: 'AGENTS.md',
      title: 'Agent Navigation Guide',
      language: 'markdown',
      description: 'Canonical team roster, wave plan, autonomy rules, and repo map.',
      content: agentsMd,
    },
    {
      path: 'CLAUDE.md',
      title: 'Coding & Escalation Standards',
      language: 'markdown',
      description: 'Memory checkpoint rules, escalation triggers, and scoped tool policies.',
      content: claudeMd,
    },
    {
      path: '.agent-teams/team.config.json',
      title: 'Team Orchestration Config',
      language: 'json',
      description: 'Machine-readable roster, smart routing rates, budget caps, and handoffs.',
      content: teamConfigJson,
    },
    {
      path: '.mcp.json',
      title: 'Universal MCP Plugin Manifest',
      language: 'json',
      description: 'Enabled MCP integrations mapped to explicit least-privilege scopes.',
      content: mcpJson,
    },
    {
      path: '.github/workflows/agent-team-review.yml',
      title: 'GitHub Actions Guardrail',
      language: 'yaml',
      description: 'Validates team config and posts structured checks on every pull request.',
      content: workflowYaml,
    },
    {
      path: '.agent-teams/role-prompts.md',
      title: 'Specialist Role Prompts',
      language: 'markdown',
      description: 'Full system instructions for every agent in the active team.',
      content: promptsDoc,
    },
  ];
}
