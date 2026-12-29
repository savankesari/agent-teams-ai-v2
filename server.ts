import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const OWNER_REPO_REGEX = /^[a-zA-Z0-9_.-]{1,100}$/;

function parseGitHubRepoInput(raw: string): { owner: string; repo: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    try {
      const parsed = new URL(candidate);
      if (parsed.hostname !== 'github.com' && parsed.hostname !== 'www.github.com') {
        return null;
      }
      candidate = parsed.pathname.replace(/^\/+/, '');
    } catch {
      return null;
    }
  } else if (candidate.startsWith('github.com/')) {
    candidate = candidate.slice('github.com/'.length);
  }

  candidate = candidate.replace(/\.git$/i, '').replace(/\/+$/, '');
  const parts = candidate.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0];
  const repo = parts[1];
  if (!OWNER_REPO_REGEX.test(owner) || !OWNER_REPO_REGEX.test(repo)) {
    return null;
  }
  return { owner, repo };
}

function getGeminiErrorPayload(err: unknown): { status: number; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      error:
        'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key, then retry.',
    };
  }
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
    return {
      status: 403,
      error: 'The configured Gemini API key was rejected. Check Settings > Secrets and retry.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      error: 'Gemini API rate limit or quota reached. Wait briefly or review your quota in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    error: `Gemini request failed: ${message.slice(0, 260)}`,
  };
}

async function fetchGitHubJson(url: string): Promise<{ ok: boolean; status: number; data: unknown; error?: string }> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'squadron-forge-app',
  };
  const ghToken = process.env.GITHUB_TOKEN;
  if (ghToken) {
    headers.Authorization = `Bearer ${ghToken}`;
  }
  const resp = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  if (!resp.ok) {
    return { ok: false, status: resp.status, data: null, error: `GitHub API returned ${resp.status}` };
  }
  const data = await resp.json();
  return { ok: true, status: resp.status, data };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/github/analyze', async (req: Request, res: Response) => {
    try {
      const repoUrl = typeof req.body?.repoUrl === 'string' ? req.body.repoUrl : '';
      const parsed = parseGitHubRepoInput(repoUrl);
      if (!parsed) {
        res.status(400).json({
          error: 'Enter a valid public GitHub repository URL or owner/repo slug (for example, acme/my-app).',
        });
        return;
      }

      const { owner, repo } = parsed;
      const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

      const [metaRes, contentsRes, langsRes, workflowsRes] = await Promise.all([
        fetchGitHubJson(base),
        fetchGitHubJson(`${base}/contents`),
        fetchGitHubJson(`${base}/languages`),
        fetchGitHubJson(`${base}/contents/.github/workflows`),
      ]);

      if (!metaRes.ok || !metaRes.data || typeof metaRes.data !== 'object') {
        if (metaRes.status === 404) {
          res.status(404).json({ error: `Repository "${owner}/${repo}" was not found or is private.` });
          return;
        }
        if (metaRes.status === 403 || metaRes.status === 429) {
          res.status(429).json({ error: 'GitHub API rate limit reached for unauthenticated requests. Please try again in a minute.' });
          return;
        }
        res.status(502).json({ error: metaRes.error || 'Could not inspect repository metadata.' });
        return;
      }

      const meta = metaRes.data as Record<string, unknown>;
      const contentsList = Array.isArray(contentsRes.data)
        ? (contentsRes.data as Array<{ name: string; type: string; path: string }>)
        : [];
      const workflowsList = Array.isArray(workflowsRes.data)
        ? (workflowsRes.data as Array<{ name: string; path: string; type: string }>)
        : [];
      const langsObj =
        langsRes.data && typeof langsRes.data === 'object'
          ? (langsRes.data as Record<string, number>)
          : {};

      const fileNames = contentsList.map((item) => item.name);
      const lowerNames = new Set(fileNames.map((n) => n.toLowerCase()));
      const topDirs = contentsList.filter((i) => i.type === 'dir').map((i) => i.name);
      const keyFiles = contentsList.filter((i) => i.type === 'file').map((i) => i.name).slice(0, 14);
      const workflows = workflowsList
        .filter((w) => w.type === 'file' && (w.name.endsWith('.yml') || w.name.endsWith('.yaml')))
        .map((w) => ({ name: w.name, path: w.path }));

      const licenseObj = meta.license && typeof meta.license === 'object'
        ? (meta.license as { spdx_id?: string })
        : null;

      let readmeExcerpt = '';
      const readmeEntry = contentsList.find((i) => i.type === 'file' && i.name.toLowerCase().startsWith('readme'));
      if (readmeEntry) {
        try {
          const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(String(meta.default_branch || 'main'))}/${encodeURIComponent(readmeEntry.name)}`;
          const rr = await fetch(rawUrl, { signal: AbortSignal.timeout(8000) });
          if (rr.ok) {
            const text = await rr.text();
            readmeExcerpt = text
              .replace(/<[^>]+>/g, ' ')
              .replace(/[#>*`]+/g, '')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 420);
          }
        } catch {
          readmeExcerpt = '';
        }
      }

      const hasTests =
        lowerNames.has('test') ||
        lowerNames.has('tests') ||
        lowerNames.has('__tests__') ||
        lowerNames.has('vitest.config.ts') ||
        lowerNames.has('jest.config.js') ||
        lowerNames.has('jest.config.ts');

      res.json({
        owner: String((meta.owner as { login?: string } | undefined)?.login || owner),
        repo: String(meta.name || repo),
        fullName: String(meta.full_name || `${owner}/${repo}`),
        url: String(meta.html_url || `https://github.com/${owner}/${repo}`),
        description: String(meta.description || 'No description provided on GitHub.'),
        defaultBranch: String(meta.default_branch || 'main'),
        stars: Number(meta.stargazers_count || 0),
        forks: Number(meta.forks_count || 0),
        openIssues: Number(meta.open_issues_count || 0),
        license: licenseObj?.spdx_id || 'Unspecified',
        primaryLanguage: String(meta.language || Object.keys(langsObj)[0] || 'Unknown'),
        languages: Object.keys(langsObj).slice(0, 6),
        topics: Array.isArray(meta.topics) ? (meta.topics as string[]).slice(0, 10) : [],
        pushedAt: String(meta.pushed_at || new Date().toISOString()),
        keyFiles,
        topDirs: topDirs.slice(0, 12),
        workflows,
        hasAgentsMd: lowerNames.has('agents.md'),
        hasClaudeMd: lowerNames.has('claude.md'),
        hasMcpConfig: lowerNames.has('.mcp.json') || lowerNames.has('mcp-server'),
        hasTests,
        hasCi: workflows.length > 0,
        hasSecurityPolicy: lowerNames.has('security.md'),
        readmeExcerpt,
        analyzedAt: new Date().toISOString(),
        source: 'live_github',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze repository.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/team/generate', async (req: Request, res: Response) => {
    try {
      const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : '';
      const repoName = typeof req.body?.repoName === 'string' ? req.body.repoName.trim() : 'target-repo';
      const repoSummary = typeof req.body?.repoSummary === 'string' ? req.body.repoSummary.trim() : '';

      if (!goal) {
        res.status(400).json({ error: 'Provide a clear goal so the Lead Architect can assemble a team.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key, then retry.',
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You design high-leverage, lean multi-agent software engineering teams. Assign right-sized model tiers (fast for docs/triage/CI, balanced for implementation, deep for architecture/security). Keep roles practical and least-privilege.',
        input: `Target GitHub repository: ${repoName}\nRepository context: ${repoSummary || 'Standard TypeScript/web repository.'}\nUser Goal: ${goal}\n\nGenerate a cohesive team of 3 to 5 specialist agents (exactly 1 lead), 3 to 5 initial Kanban tasks with dependency indices (0-based indices referring to earlier tasks), and 3 clear communication rules.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              teamName: { type: 'string' },
              mission: { type: 'string' },
              communicationRules: { type: 'array', items: { type: 'string' } },
              agents: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    role: { type: 'string' },
                    specialty: { type: 'string' },
                    isLead: { type: 'boolean' },
                    modelTier: { type: 'string', enum: ['fast', 'balanced', 'deep'] },
                    systemPrompt: { type: 'string' },
                    escalationRule: { type: 'string' },
                    permissions: {
                      type: 'array',
                      items: {
                        type: 'string',
                        enum: ['read_repo', 'edit_code', 'run_tests', 'open_pr', 'comment_issue'],
                      },
                    },
                  },
                  required: ['name', 'role', 'specialty', 'isLead', 'modelTier', 'systemPrompt', 'escalationRule', 'permissions'],
                },
              },
              tasks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    description: { type: 'string' },
                    priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                    ownerIndex: { type: 'integer' },
                    dependsOnIndices: { type: 'array', items: { type: 'integer' } },
                    acceptanceCriteria: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['title', 'description', 'priority', 'ownerIndex', 'dependsOnIndices', 'acceptanceCriteria'],
                },
              },
            },
            required: ['teamName', 'mission', 'communicationRules', 'agents', 'tasks'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response while generating the team.' });
        return;
      }

      const generated = JSON.parse(rawText);
      res.json({ generated });
    } catch (err) {
      const payload = getGeminiErrorPayload(err);
      res.status(payload.status).json({ error: payload.error });
    }
  });

  app.post('/api/team/run-task', async (req: Request, res: Response) => {
    try {
      const agentName = String(req.body?.agentName || 'Specialist Agent');
      const agentRole = String(req.body?.agentRole || 'Engineer');
      const systemPrompt = String(req.body?.systemPrompt || 'Complete the task cleanly.');
      const taskTitle = String(req.body?.taskTitle || '');
      const taskDescription = String(req.body?.taskDescription || '');
      const acceptanceCriteria = Array.isArray(req.body?.acceptanceCriteria)
        ? (req.body.acceptanceCriteria as string[])
        : [];
      const repoName = String(req.body?.repoName || '');

      if (!taskTitle.trim()) {
        res.status(400).json({ error: 'Task title is required to run an agent.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key, then retry.',
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `${systemPrompt}\nRespond with practical, concise engineering deliverables and a structured Memory Checkpoint for the next agent in the handoff chain.`,
        input: `Repository: ${repoName}\nTask: ${taskTitle}\nDescription: ${taskDescription}\nAcceptance Criteria:\n${acceptanceCriteria.map((c) => `- ${c}`).join('\n') || '- Clean verifiable output'}\n\nExecute your specialist contribution now.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              deliverable: { type: 'string' },
              checkpointSummary: { type: 'string' },
              decisions: { type: 'array', items: { type: 'string' } },
              openRisks: { type: 'array', items: { type: 'string' } },
              verificationNotes: { type: 'array', items: { type: 'string' } },
            },
            required: ['deliverable', 'checkpointSummary', 'decisions', 'openRisks', 'verificationNotes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Agent returned an empty deliverable.' });
        return;
      }

      const result = JSON.parse(rawText);
      const estimatedTokens = Math.max(
        600,
        Math.round((taskTitle.length + taskDescription.length + rawText.length) / 3.2)
      );

      res.json({
        agentName,
        agentRole,
        result,
        tokensUsed: estimatedTokens,
      });
    } catch (err) {
      const payload = getGeminiErrorPayload(err);
      res.status(payload.status).json({ error: payload.error });
    }
  });

  app.post('/api/team/chat', async (req: Request, res: Response) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const agentName = String(req.body?.agentName || 'Elena Park');
      const agentRole = String(req.body?.agentRole || 'Lead Architect');
      const systemPrompt = String(req.body?.systemPrompt || 'Respond helpfully as a teammate.');
      const repoName = String(req.body?.repoName || 'active repo');
      const history = Array.isArray(req.body?.history)
        ? (req.body.history as Array<{ sender: string; body: string }>).slice(-8)
        : [];

      if (!message) {
        res.status(400).json({ error: 'Type a message before sending.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key, then retry.',
        });
        return;
      }

      const contextBlock = history.length
        ? `Recent channel context:\n${history.map((h) => `${h.sender}: ${h.body}`).join('\n')}\n\n`
        : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are ${agentName} (${agentRole}) working on ${repoName}. ${systemPrompt} Reply in 2 to 4 crisp, practical sentences.`,
        input: `${contextBlock}User message: ${message}`,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'Agent returned an empty reply.' });
        return;
      }

      res.json({
        reply,
        tokensUsed: Math.max(180, Math.round((message.length + reply.length) / 3.5)),
      });
    } catch (err) {
      const payload = getGeminiErrorPayload(err);
      res.status(payload.status).json({ error: payload.error });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Squadron Forge server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
