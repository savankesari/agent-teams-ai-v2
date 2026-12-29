import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRepoUpgradeRecommendations,
  calculateTokenForecast,
  computeExecutionWaves,
  computeRepoReadinessFindings,
  executeWorkspaceCommand,
  generateExportBundle,
  sortAttentionQueue,
} from './orchestration';
import type { AgentMember, AttentionItem, BudgetConfig, McpPlugin, RepoAnalysis, TaskItem, Team } from '../types/domain';

const sampleRepo: RepoAnalysis = {
  owner: 'acme',
  repo: 'widget-engine',
  fullName: 'acme/widget-engine',
  url: 'https://github.com/acme/widget-engine',
  description: 'Fast widget runtime',
  defaultBranch: 'main',
  stars: 120,
  forks: 14,
  openIssues: 5,
  license: 'MIT',
  primaryLanguage: 'TypeScript',
  languages: ['TypeScript'],
  topics: ['widgets'],
  pushedAt: '2026-12-20T00:00:00Z',
  keyFiles: ['package.json', 'README.md'],
  topDirs: ['src', 'tests'],
  workflows: [{ name: 'ci.yml', path: '.github/workflows/ci.yml' }],
  hasAgentsMd: false,
  hasClaudeMd: false,
  hasMcpConfig: false,
  hasTests: true,
  hasCi: true,
  hasSecurityPolicy: false,
  readmeExcerpt: 'Widget engine',
  analyzedAt: '2026-12-29T00:00:00Z',
  source: 'live_github',
};

const sampleTeam: Team = {
  id: 't1',
  orgUnitId: 'org1',
  name: 'Core Build Team',
  mission: 'Ship reliable releases.',
  soloMode: false,
  autonomy: 'approve_high_risk',
  separateProjectContext: true,
  communicationRules: ['Attach checkpoint before handoff.'],
  leadAgentId: 'a1',
  maxParallelWorkers: 3,
};

const sampleAgents: AgentMember[] = [
  {
    id: 'a1',
    name: 'Lead',
    role: 'Architect',
    specialty: 'Systems',
    teamId: 't1',
    isLead: true,
    runtime: 'Gemini Interactions API',
    modelTier: 'deep',
    modelLabel: 'Gemini Deep Tier',
    systemPrompt: 'Plan carefully.',
    permissions: ['read_repo', 'open_pr'],
    contextLimitTokens: 1000000,
    monthlyTokenCap: 500000,
    tokensUsed: 100000,
    handoffTargets: ['a2'],
    escalationRule: 'Ask human on breaking changes.',
  },
  {
    id: 'a2',
    name: 'Builder',
    role: 'Engineer',
    specialty: 'TypeScript',
    teamId: 't1',
    isLead: false,
    runtime: 'Gemini Interactions API',
    modelTier: 'fast',
    modelLabel: 'Gemini Fast Tier',
    systemPrompt: 'Implement cleanly.',
    permissions: ['read_repo', 'edit_code', 'run_tests'],
    contextLimitTokens: 1000000,
    monthlyTokenCap: 500000,
    tokensUsed: 200000,
    handoffTargets: [],
    escalationRule: 'Escalate failed tests.',
  },
];

function makeTask(id: string, dependsOn: string[], status: TaskItem['status'] = 'ready', priority: TaskItem['priority'] = 'medium'): TaskItem {
  return {
    id,
    projectId: 'proj-1',
    teamId: 't1',
    title: `Task ${id}`,
    description: 'desc',
    status,
    priority,
    assigneeId: 'a1',
    reviewerId: 'a2',
    dependsOn,
    acceptanceCriteria: ['Pass tests'],
    estimatedInputTokens: 1000,
    estimatedOutputTokens: 500,
    actualTokens: 1200,
    costUsd: 0.01,
    contextUtilizationPct: 12,
    comments: [],
    checkpoints: [],
    updatedAt: '2026-12-29T00:00:00Z',
  };
}

test('computeExecutionWaves groups tasks into parallel DAG waves and excludes done tasks', () => {
  const tasks = [
    makeTask('done0', [], 'done'),
    makeTask('rootA', ['done0'], 'ready', 'high'),
    makeTask('rootB', [], 'in_progress', 'critical'),
    makeTask('midC', ['rootA', 'rootB'], 'backlog'),
    makeTask('leafD', ['midC'], 'backlog'),
  ];

  const plan = computeExecutionWaves(tasks);
  assert.equal(plan.cycleTaskIds.length, 0);
  assert.equal(plan.waves.length, 3);
  assert.deepEqual(plan.waves[0].tasks.map((t) => t.id), ['rootB', 'rootA']);
  assert.deepEqual(plan.waves[1].tasks.map((t) => t.id), ['midC']);
  assert.deepEqual(plan.waves[2].tasks.map((t) => t.id), ['leafD']);
});

test('computeExecutionWaves detects circular dependencies explicitly', () => {
  const tasks = [
    makeTask('x', ['y']),
    makeTask('y', ['x']),
    makeTask('ok', []),
  ];

  const plan = computeExecutionWaves(tasks);
  assert.equal(plan.waves.length, 1);
  assert.deepEqual(plan.waves[0].tasks.map((t) => t.id), ['ok']);
  assert.deepEqual(plan.cycleTaskIds.sort(), ['x', 'y']);
});

test('calculateTokenForecast computes smart routing savings and budget thresholds', () => {
  const budget: BudgetConfig = {
    monthlyTokenBudget: 350000,
    monthlyUsdBudget: 5,
    warningThresholdPct: 80,
    hardCapThresholdPct: 100,
    circuitBreakerEnabled: true,
  };
  const summary = calculateTokenForecast(
    [makeTask('t1', [])],
    sampleAgents,
    [sampleTeam],
    budget
  );

  assert.equal(summary.totalTokens, 300000);
  assert.ok(summary.smartRoutingSavingsUsd > 0);
  assert.ok(summary.smartRoutingSavingsPct > 50);
  assert.equal(summary.budgetState, 'warning');
});

test('generateExportBundle produces valid JSON/YAML/Markdown kit files', () => {
  const plugins: McpPlugin[] = [
    {
      id: 'github',
      name: 'GitHub',
      category: 'Source Control',
      description: 'Read PRs and issues',
      enabled: true,
      requiredScopes: ['read_repo'],
      verified: true,
    },
  ];
  const budget: BudgetConfig = {
    monthlyTokenBudget: 1000000,
    monthlyUsdBudget: 20,
    warningThresholdPct: 80,
    hardCapThresholdPct: 100,
    circuitBreakerEnabled: true,
  };

  const artifacts = generateExportBundle(sampleRepo, sampleTeam, sampleAgents, [makeTask('a', [])], plugins, budget);
  assert.equal(artifacts.length, 6);
  const configArtifact = artifacts.find((a) => a.path === '.agent-teams/team.config.json');
  assert.ok(configArtifact);
  const parsed = JSON.parse(configArtifact.content);
  assert.equal(parsed.repository, 'acme/widget-engine');
  assert.equal(parsed.agents.length, 2);
});

test('sortAttentionQueue, readiness findings, recommendations, and console commands work cleanly', () => {
  const items: AttentionItem[] = [
    { id: '1', kind: 'escalation', severity: 'medium', title: 'm', detail: '', teamId: 't1', actionLabel: 'Resolve', status: 'open', createdAt: '2026-12-29T01:00:00Z' },
    { id: '2', kind: 'approval', severity: 'critical', title: 'c', detail: '', teamId: 't1', actionLabel: 'Approve', status: 'resolved', createdAt: '2026-12-29T03:00:00Z' },
    { id: '3', kind: 'blocker', severity: 'critical', title: 'oc', detail: '', teamId: 't1', actionLabel: 'Unblock', status: 'open', createdAt: '2026-12-29T02:00:00Z' },
  ];
  const sorted = sortAttentionQueue(items);
  assert.equal(sorted[0].id, '3');
  assert.equal(sorted[2].id, '2');

  const findings = computeRepoReadinessFindings(sampleRepo);
  assert.ok(findings.present.includes('Automated test directory'));
  assert.ok(findings.missing.includes('AGENTS.md navigation guide'));

  const recs = buildRepoUpgradeRecommendations(sampleRepo);
  assert.ok(recs.some((r) => r.targetFile === 'AGENTS.md'));

  const budget: BudgetConfig = {
    monthlyTokenBudget: 1000000,
    monthlyUsdBudget: 20,
    warningThresholdPct: 80,
    hardCapThresholdPct: 100,
    circuitBreakerEnabled: true,
  };
  const wavePlan = computeExecutionWaves([makeTask('t1', [])]);
  const analytics = calculateTokenForecast([makeTask('t1', [])], sampleAgents, [sampleTeam], budget);
  const res = executeWorkspaceCommand('readiness', {
    repo: sampleRepo,
    teams: [sampleTeam],
    tasks: [makeTask('t1', [])],
    budget,
    analytics,
    wavePlan,
  });
  assert.equal(res.status, 'info');
  assert.match(res.output, /acme\/widget-engine/);
});
