export type ViewId =
  | 'overview'
  | 'repository'
  | 'teams'
  | 'tasks'
  | 'graph'
  | 'console'
  | 'attention'
  | 'chat'
  | 'analytics'
  | 'export';

export type TaskStatus = 'backlog' | 'ready' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'critical' | 'high' | 'medium' | 'low';
export type ModelTier = 'fast' | 'balanced' | 'deep';
export type RuntimeTarget =
  | 'Gemini Interactions API'
  | 'Claude Code'
  | 'Codex CLI'
  | 'OpenCode'
  | 'Cursor'
  | 'GitHub Copilot'
  | 'Local Ollama';
export type AutonomyMode = 'autonomous' | 'approve_high_risk' | 'approve_every_action';

export interface PermissionScope {
  id: 'read_repo' | 'edit_code' | 'run_tests' | 'open_pr' | 'comment_issue' | 'deploy_preview';
  label: string;
  risk: 'low' | 'medium' | 'high';
}

export interface AgentMember {
  id: string;
  name: string;
  role: string;
  specialty: string;
  teamId: string;
  isLead: boolean;
  runtime: RuntimeTarget;
  modelTier: ModelTier;
  modelLabel: string;
  systemPrompt: string;
  permissions: PermissionScope['id'][];
  contextLimitTokens: number;
  monthlyTokenCap: number;
  tokensUsed: number;
  handoffTargets: string[];
  escalationRule: string;
}

export interface OrgUnit {
  id: string;
  name: string;
  description: string;
  parentId: string | null;
}

export interface ProjectContext {
  id: string;
  name: string;
  repoFullName: string;
  branch: string;
  description: string;
}

export interface ScheduleRule {
  id: string;
  teamId: string;
  label: string;
  cron: string;
  timezone: string;
  enabled: boolean;
  lastRunLabel: string;
  nextRunLabel: string;
  linkedTaskTitle: string;
}

export interface McpPlugin {
  id: string;
  name: string;
  category: string;
  description: string;
  enabled: boolean;
  requiredScopes: PermissionScope['id'][];
  verified: boolean;
}

export interface Team {
  id: string;
  orgUnitId: string;
  name: string;
  mission: string;
  soloMode: boolean;
  autonomy: AutonomyMode;
  separateProjectContext: boolean;
  communicationRules: string[];
  leadAgentId: string;
  maxParallelWorkers: number;
}

export interface MemoryCheckpoint {
  id: string;
  taskId: string;
  authorAgentId: string;
  createdAt: string;
  summary: string;
  decisions: string[];
  openRisks: string[];
  tokensSaved: number;
}

export interface TaskComment {
  id: string;
  authorName: string;
  authorRole: string;
  body: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  projectId: string;
  teamId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  reviewerId: string | null;
  dependsOn: string[];
  acceptanceCriteria: string[];
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  actualTokens: number;
  costUsd: number;
  contextUtilizationPct: number;
  lastRunOutput?: string;
  lastRunAt?: string;
  comments: TaskComment[];
  checkpoints: MemoryCheckpoint[];
  updatedAt: string;
}

export interface HandoffMessage {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  taskId: string;
  channel: 'delegation' | 'review' | 'cross_team' | 'escalation';
  summary: string;
  createdAt: string;
}

export interface AttentionItem {
  id: string;
  kind: 'approval' | 'blocker' | 'escalation' | 'budget';
  severity: 'critical' | 'high' | 'medium';
  title: string;
  detail: string;
  teamId: string;
  taskId?: string;
  agentId?: string;
  actionLabel: string;
  status: 'open' | 'approved' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  projectId: string;
  channelId: string;
  senderName: string;
  senderRole: string;
  isUser: boolean;
  agentId?: string;
  body: string;
  createdAt: string;
  tokenCount?: number;
}

export interface ConsoleEntry {
  id: string;
  command: string;
  output: string;
  timestamp: string;
  status: 'ok' | 'info' | 'error';
}

export interface BudgetConfig {
  monthlyTokenBudget: number;
  monthlyUsdBudget: number;
  warningThresholdPct: number;
  hardCapThresholdPct: number;
  circuitBreakerEnabled: boolean;
}

export interface RepoWorkflowInfo {
  name: string;
  path: string;
}

export interface RepoAnalysis {
  owner: string;
  repo: string;
  fullName: string;
  url: string;
  description: string;
  defaultBranch: string;
  stars: number;
  forks: number;
  openIssues: number;
  license: string;
  primaryLanguage: string;
  languages: string[];
  topics: string[];
  pushedAt: string;
  keyFiles: string[];
  topDirs: string[];
  workflows: RepoWorkflowInfo[];
  hasAgentsMd: boolean;
  hasClaudeMd: boolean;
  hasMcpConfig: boolean;
  hasTests: boolean;
  hasCi: boolean;
  hasSecurityPolicy: boolean;
  readmeExcerpt: string;
  analyzedAt: string;
  source: 'local_template' | 'live_github';
}

export interface RepoUpgradeRecommendation {
  id: string;
  title: string;
  category: 'Architecture' | 'Orchestration' | 'Context' | 'Security' | 'Operations';
  priority: 'high' | 'medium';
  rationale: string;
  deliverable: string;
  targetFile: string;
  recommendedRole: string;
}

export interface ExecutionWave {
  waveIndex: number;
  tasks: TaskItem[];
}

export interface ExecutionWavePlan {
  waves: ExecutionWave[];
  cycleTaskIds: string[];
  criticalPathLength: number;
}

export interface TokenAnalyticsSummary {
  totalTokens: number;
  estimatedUsd: number;
  allDeepCostUsd: number;
  smartRoutingSavingsUsd: number;
  smartRoutingSavingsPct: number;
  tokenBurnPct: number;
  usdBurnPct: number;
  budgetState: 'nominal' | 'warning' | 'exceeded';
  byTier: Array<{ tier: ModelTier; label: string; tokens: number; usd: number; agentCount: number }>;
  byTeam: Array<{ teamId: string; teamName: string; tokens: number; usd: number; taskCount: number }>;
  dailyUsage: Array<{ day: string; tokens: number; usd: number }>;
}

export interface ExportArtifact {
  path: string;
  title: string;
  language: 'markdown' | 'json' | 'yaml';
  description: string;
  content: string;
}

export interface WorkspaceState {
  activeProjectId: string;
  projects: ProjectContext[];
  activeRepo: RepoAnalysis;
  orgUnits: OrgUnit[];
  teams: Team[];
  agents: AgentMember[];
  tasks: TaskItem[];
  handoffs: HandoffMessage[];
  attention: AttentionItem[];
  messages: ConversationMessage[];
  consoleHistory: ConsoleEntry[];
  schedules: ScheduleRule[];
  plugins: McpPlugin[];
  budget: BudgetConfig;
}
