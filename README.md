# Squadron Forge

**Web-native multi-agent engineering workspace, parallel task scheduler, command console, and GitHub repository kit builder.**

Plan your goal once, assemble specialist AI squads (or run in solo mode), connect any public GitHub repository, schedule tasks into dependency-aware parallel waves, enforce budgets and least-privilege tool scopes, and export ready-to-commit repository instructions in one click.

![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?style=flat-square&logo=express&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![License: MIT](https://img.shields.io/badge/License-MIT-15803D?style=flat-square)

---

## Table of Contents

- [What is Squadron Forge?](#what-is-squadron-forge)
- [Core Capabilities](#core-capabilities)
- [Workflow Comparison](#workflow-comparison)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Exported Repository Kit](#exported-repository-kit)
- [Security & Safeguards](#security--safeguards)
- [Testing & Verification](#testing--verification)
- [Roadmap](#roadmap)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License](#license)

---

## What is Squadron Forge?

Squadron Forge turns a plain-English engineering goal into an organized, auditable multi-agent workflow that runs directly in the browser — no desktop installers, local CLI wrappers, or complex runtime stitching required.

Give your Lead Architect a brief such as:

> Prepare our repository for automated pull request reviews. Have the Core Systems squad add a strict test harness and DAG wave config, let the Security Verifier audit MCP tool permissions, attach compact handoff checkpoints between tasks, and pause for my approval before opening any draft PR.

From there, Squadron Forge tracks every role, dependency, approval gate, context checkpoint, token budget, and exportable repository file inside one cohesive workspace.

---

## Core Capabilities

### 1. Team Assembly & Organization Hierarchy
- **Prompt-to-Team Generation**: Describe any outcome in **New Team** and generate a lean team of 3–5 specialist agents (exactly one Lead), initial Kanban tasks with dependency ordering, and communication rules via the server-side Gemini Interactions API. A built-in starter template is also available for instant setup without waiting on an API call.
- **Nested Departments & Squads**: Organize teams under hierarchical departments (for example, `Product Engineering` -> `Verification & Security`, plus `Repository Readiness`).
- **Solo Mode & Full Squad Mode**: Toggle any team between a single-agent streamlined setup and a full multi-specialist squad at any time.
- **Flexible Autonomy Policies**: Set per-team execution boundaries: `autonomous`, `approve_high_risk`, or `approve_every_action`.
- **Configurable Parallelism**: Cap concurrent workers per team (`1–30`) to keep load predictable and costs bounded.

### 2. Isolated Project Contexts
- Switch between repositories using the **Project Context** selector in the sidebar footer.
- Tasks and conversations stay strictly scoped to the active project ID so reusable teams never bleed context between different repositories.

### 3. DAG Execution Waves & Cycle Detection
- Unlike flat Kanban boards where dependencies are tracked manually, Squadron Forge computes a live **topological execution plan** using Kahn's algorithm.
- Independent tasks are automatically grouped into runnable **Wave 1, Wave 2, ...** lanes sorted by priority (`critical` -> `high` -> `medium` -> `low`).
- **Explicit Cycle Detection**: Circular task dependencies are isolated and surfaced as visible warnings rather than silently hanging or dropping tasks.
- Completed tasks (`done`) are automatically excluded from active waves and unblock downstream dependents immediately.

### 4. Task Board, Memory Checkpoints & Live Agent Runner
- Five-column Kanban board (`Backlog`, `Ready`, `In Progress`, `In Review`, `Done`) with live search, priority filter, one-click status advancement, and an accessible task creation modal supporting dependency links.
- **Task Inspector Drawer**: Inspect descriptions, acceptance criteria, comments, latest deliverables, and structured handoff history.
- **Structured Memory Checkpoints**: Every agent run records a compact checkpoint containing a **summary**, **key decisions**, **open risks**, and **estimated context tokens saved** so reviewers stay focused without re-reading bloated threads.
- **Run Assigned Agent**: Execute the task's specialist directly via `POST /api/team/run-task`; results transition active work to `In Review` and update token and cost totals in real time.

### 5. Interactive Handoff Graph
- SVG topology map organizing squads inside distinct frames with curved, color-coded Bézier arrows:
  - **Blue**: Delegation
  - **Green**: Review
  - **Teal**: Cross-team coordination
  - **Amber**: Escalation
- Filter edges by channel type, inspect the full chronological handoff log, and jump straight to any task inside the Dependency Waves panel.

### 6. Integrated Command Console
- Project-scoped terminal workspace with persistent command history, dark high-contrast output panel, and one-click shortcut buttons:
  - `help` — list supported workspace commands
  - `status` — summarize active repository, teams, tasks, waves, and budget state
  - `waves` — print the topological execution wave plan and any circular dependency warnings
  - `teams` — list squads, solo/squad mode, autonomy policies, and parallel worker limits
  - `budget` — inspect token burn, smart routing savings, and circuit-breaker configuration
  - `readiness` — audit presence of `AGENTS.md`, `CLAUDE.md`, `.mcp.json`, CI workflows, tests, and `SECURITY.md`
  - `clear` — clear console output

### 7. Unified Attention Queue
- Consolidates every **high-risk approval**, **context ceiling warning**, **blocker**, and **budget alert** across all teams into one prioritized queue.
- Sorted deterministically by status (`open` first), severity (`critical` -> `high` -> `medium`), and recency.
- Take direct actions (`Approve Scope`, `Acknowledge`, `Review Budget`, `Dismiss`) or jump straight to the linked task or analytics panel.

### 8. Direct & Team Room Conversations
- Message any specialist directly inside team channels backed by `POST /api/team/chat` (Gemini Interactions API).
- Replies include role context, recent channel history, active repository awareness, and token tracking.

### 9. Token Analytics, 3-Tier Smart Routing & Budget Circuit Breaker
- **3-Tier Model Routing**: Assign each specialist to the right-sized tier:
  - **Fast Tier** (`$0.0004 / 1k tokens`) — docs, summaries, triage, CI scaffolding
  - **Balanced Tier** (`$0.0022 / 1k tokens`) — core implementation and code review
  - **Deep Tier** (`$0.0085 / 1k tokens`) — architecture design, root-cause debugging, and security auditing
- **Real Savings Comparison**: Contrasts estimated spend directly against running every agent on the Deep tier.
- **7-Day Usage Distribution Chart**: Visualizes recent token activity alongside spend breakdowns by model tier and team.
- **Enforceable Budget Controls**: Edit monthly token budget, USD cap, warning threshold (default `80%`), and toggle the automated circuit breaker (hard cap default `100%`).

> Note: Cost figures are planning estimates based on configured tier rates, not provider billing invoices.

### 10. Universal MCP Plugin Registry & Least-Privilege Scopes
- Manage tool integrations (GitHub Repository Reader, Unit Test & Lint Gate, Pull Request Publisher, Issue & Blocker Sync, Preview Environment Deployer).
- Each plugin declares explicit permission scopes (`read_repo`, `comment_issue`, `run_tests`, `edit_code`, `open_pr`, `deploy_preview`) and verification status.
- Enabled plugins automatically populate the exported `.mcp.json` manifest.

### 11. Scheduled Automation
- Configure recurring cron rules with timezones (`UTC`, team zones), linked task titles, next-run status, and one-click Active/Paused toggles.

### 12. Live GitHub Repository Diagnostics
- Paste **any** public GitHub repository URL or `owner/repo` slug under **Repository** to inspect real live metadata via GitHub's REST API:
  - Stars, forks, open issues, license, primary language, topics, and top directories
  - Detected `.github/workflows/*.yml` CI pipelines
  - Readiness checklist (`AGENTS.md`, `CLAUDE.md`, `.mcp.json`, CI workflows, automated tests, `SECURITY.md`)
- **Actionable Recommendations**: Generates tailored improvement items for your repository with one-click **Add as Task** buttons to send them directly to the Task Board.

### 13. Ready-to-Commit Export Kit
- Preview, copy, individually save, or download a complete 6-file repository configuration bundle customized to your active repo, selected team, MCP plugins, and budgets.

---

## Workflow Comparison

| Capability | Manual Single-Agent CLI | Desktop-Only Orchestrators | Squadron Forge |
| :--- | :--- | :--- | :--- |
| **Access & Setup** | Terminal setup & env flags | Local OS binary & CLI harnesses | Browser-native full-stack web app |
| **Dependency Scheduling** | Manual sequencing | Flat Kanban lists | Automated DAG Execution Waves + cycle detection |
| **Long-Task Context Health** | Re-reading full threads | Unstructured comments | Structured Memory Checkpoints with token savings |
| **Cost Control** | Post-hoc invoices | Advisory alerts only | 3-tier Smart Model Routing + budget circuit breaker |
| **Tool Governance** | Broad local shell access | Scattered per-runtime config | Centralized MCP Registry with explicit scope checks |
| **Repository Onboarding** | Hand-written markdown docs | Local folder scanning | Live GitHub diagnostics + 6-file export kit |
| **Integrated Command View** | Separate terminal windows | Native PTY required | Built-in project-scoped Command Console |

---

## Architecture

Squadron Forge uses a clean, decoupled full-stack TypeScript layout:

```text
├── server.ts                       # Express backend, GitHub proxy, Gemini Interactions API routes
├── index.html                      # Entry HTML, OpenGraph metadata & Google Fonts
├── src/
│   ├── App.tsx                     # Shell layout, sidebar nav, project switcher, localStorage sync
│   ├── index.css                   # Tailwind CSS v4 tokens, typography & reduced-motion rules
│   ├── types/
│   │   └── domain.ts               # Core TypeScript domain models
│   ├── data/
│   │   └── seedData.ts             # Clean starter workspace state
│   ├── lib/
│   │   ├── orchestration.ts        # Pure DAG waves, token math, diagnostics, console & export engine
│   │   └── orchestration.test.ts   # Deterministic node:test unit tests
│   └── components/
│       ├── OverviewView.tsx        # Executive summary, KPIs, wave preview & readiness snapshot
│       ├── RepoAuditView.tsx       # Live GitHub analyzer & upgrade recommendations
│       ├── TeamsView.tsx           # Org hierarchy, roster, MCP plugin registry & schedules
│       ├── TaskBoardView.tsx       # 5-column Kanban, task modal & live agent runner drawer
│       ├── HandoffGraphView.tsx    # Interactive SVG delegation & review topology graph
│       ├── ConsoleView.tsx         # Project-scoped Command Console with persistent history
│       ├── AttentionView.tsx       # Prioritized approvals, escalations & budget queue
│       ├── ChatView.tsx            # Direct & squad conversations via Gemini API
│       ├── AnalyticsView.tsx       # Usage chart, tier spend table & circuit-breaker settings
│       ├── ExportView.tsx          # Live file preview, copy & bundle download for repo kit
│       └── NewTeamModal.tsx        # AI goal-to-team generator + starter template modal
└── .github/
    ├── workflows/ci.yml            # Typecheck, unit tests & production build pipeline
    ├── pull_request_template.md    # Review checklist
    └── ISSUE_TEMPLATE/             # Bug report & feature request forms
```

### Runtime Request Flow

```text
Browser UI (React 19 + Tailwind v4)
   │
   ├── localStorage (`squadron-forge-workspace-v2`)  ──▶ Instant client persistence
   ├── POST /api/github/analyze                      ──▶ Express SSRF-safe proxy ──▶ GitHub REST API
   ├── POST /api/team/generate                       ──▶ Express server          ──▶ Gemini Interactions API (`gemini-helium`)
   ├── POST /api/team/run-task                       ──▶ Express server          ──▶ Gemini Interactions API (`gemini-helium`)
   └── POST /api/team/chat                           ──▶ Express server          ──▶ Gemini Interactions API (`gemini-helium`)
```

---

## Quick Start

### Prerequisites
- **Node.js** `>= 22.0.0` (tested on Node `22.24.0`)
- **npm** `>= 10`
- A **Gemini API key** for live AI team generation, task runs, and agent chat (all browsing, DAG waves, console commands, analytics, MCP registry, and kit exports also work seamlessly offline).

### Install & Run

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY inside .env
npm run dev
```

Open `http://localhost:3000`.

### Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm start` | Start production Express server serving `dist/` and `/api/*` |
| `npm run lint` | Run strict TypeScript checking (`tsc --noEmit`) |
| `npx tsx --test src/lib/orchestration.test.ts` | Run pure orchestration logic unit tests |

---

## Environment Variables

Defined in `.env.example` (never commit `.env` or secret keys):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | For live AI routes | Server-side key used exclusively inside `server.ts` via `@google/genai` |
| `APP_URL` | Optional | Public origin URL of the hosted application |
| `GITHUB_TOKEN` | Optional | Optional GitHub token to raise REST API rate limits when inspecting repositories |
| `PORT` | Optional | Server port (defaults to `3000`) |

---

## API Reference

| Method & Endpoint | Body | Description |
| :--- | :--- | :--- |
| `GET /api/health` | — | Health probe returning `{ ok: true, geminiConfigured: boolean }` |
| `POST /api/github/analyze` | `{ repoUrl }` | Validates `github.com/owner/repo`, fetches metadata, languages, root tree, workflows, and README excerpt |
| `POST /api/team/generate` | `{ goal, repoName, repoSummary }` | Generates a structured multi-agent squad, wave-ordered tasks, and communication rules |
| `POST /api/team/run-task` | `{ agentName, agentRole, systemPrompt, taskTitle, taskDescription, acceptanceCriteria, repoName }` | Runs a specialist agent and returns a deliverable, verification notes, and Memory Checkpoint |
| `POST /api/team/chat` | `{ message, agentName, agentRole, systemPrompt, repoName, history }` | Returns a role-scoped teammate reply using recent channel context |

All Gemini endpoints use `store: false` by default and propagate upstream `400`, `403`, `429`, `502`, and `503` errors transparently to the UI without substituting fabricated output.

---

## Exported Repository Kit

From **Export Kit**, generate and download six tailored files for your active repository:

| Path | Purpose |
| :--- | :--- |
| `AGENTS.md` | Canonical squad roster, wave schedule, autonomy policy, and repo map |
| `CLAUDE.md` | Engineering standards, checkpoint expectations, and escalation rules |
| `.agent-teams/team.config.json` | Machine-readable team config, smart routing rates, budget caps, and handoffs |
| `.mcp.json` | Universal MCP manifest mapping enabled plugins to least-privilege scopes |
| `.github/workflows/agent-team-review.yml` | Low-privilege GitHub Actions workflow validating team config on every PR |
| `.agent-teams/role-prompts.md` | Full system instructions for every specialist in the selected team |

---

## Security & Safeguards

- **Server-Side Key Isolation**: `GEMINI_API_KEY` is read exclusively inside `server.ts` and is never exposed to client bundles. No UI collects API keys.
- **SSRF Protection on GitHub Analysis**: `/api/github/analyze` accepts only `github.com` URLs or strict `owner/repo` slugs validated by regex (`^[a-zA-Z0-9_.-]{1,100}$`), with request timeouts and bounded response slicing.
- **Stateless AI Calls**: Interactions default to `store: false` so user prompts and repository excerpts are not retained server-side.
- **Least-Privilege Permissions**: Every specialist agent and MCP plugin explicitly lists granted scopes (`read_repo`, `comment_issue`, `run_tests`, `edit_code`, `open_pr`, `deploy_preview`).
- **Safe Rendering**: All generated text and code previews render through standard React JSX bindings without raw HTML injection.

See [`SECURITY.md`](SECURITY.md) for reporting vulnerabilities.

---

## Testing & Verification

Core scheduling, cost forecasting, readiness diagnostics, console commands, and export bundle generation live in pure TypeScript modules under `src/lib/` and are verified using Node's built-in test runner:

```bash
npx tsx --test src/lib/orchestration.test.ts
npm run lint
npm run build
```

Test coverage includes:
- Parallel DAG wave grouping and exclusion of completed tasks
- Explicit circular dependency detection
- Smart model routing savings and `80%` / `100%` budget alert thresholds
- Valid JSON/YAML/Markdown export kit synthesis
- Attention queue sorting, readiness checks, recommendations, and console command execution

---

## Roadmap

- [ ] Multi-user persistent cloud database sync and role-based access control
- [ ] Direct GitHub OAuth PR creation from the **Export Kit** view
- [ ] Interactive drag-and-drop reordering across Kanban columns
- [ ] Configurable webhook notifications for `critical` Attention escalations
- [ ] Streaming Server-Sent Events (SSE) token output in **Conversations** and **Run Assigned Agent**
- [ ] Automated load scheduling for 50–100+ concurrent worker waves

---

## FAQ

**Does the app work without a Gemini API key?**  
Yes. All workspace planning, DAG waves, Task Board management, Handoff Graph, Command Console, Attention Queue, Token Analytics, MCP Registry, Live GitHub Diagnostics, and Export Kit generation work fully without a key. Only the three AI generation actions (**Generate with Gemini**, **Run Assigned Agent**, and **Conversations** replies) require `GEMINI_API_KEY`.

**Can I inspect private GitHub repositories?**  
By default, `/api/github/analyze` reads public repositories. Supplying an optional server-side `GITHUB_TOKEN` increases API rate limits and supports repositories authorized for that token.

**Where is my workspace data stored?**  
Workspace state persists automatically in browser `localStorage` under `squadron-forge-workspace-v2`. Use **Reset Sample Data** in the sidebar footer to restore the clean starter template anytime.

**Are token dollar amounts exact invoices?**  
No. They are calculated planning estimates based on the configured tier rates (`Fast`, `Balanced`, `Deep`) to help guide routing and budget caps.

---

## Contributing

Contributions are welcome. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`AGENTS.md`](AGENTS.md) for architecture conventions, test requirements, and pull request guidelines.

---

## License

Released under the [MIT License](LICENSE).
