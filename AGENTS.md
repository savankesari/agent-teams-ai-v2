# AGENTS.md — Squadron Forge

Navigation guide for human and AI contributors working in this repository.

## Repository Map

- `server.ts` — Express server serving Vite middleware in dev (`dist/` in production) and `/api/*` routes.
- `src/App.tsx` — Root workspace shell, sidebar navigation, responsive mobile drawer, project context switcher, and `localStorage` persistence (`squadron-forge-workspace-v2`).
- `src/types/domain.ts` — Canonical TypeScript interfaces for repositories, teams, agents, tasks, handoffs, console entries, budgets, and export artifacts.
- `src/lib/orchestration.ts` — Pure, side-effect-free logic for DAG execution waves, cycle detection, token forecasting, repo diagnostics, upgrade recommendations, workspace command execution, and export kit synthesis.
- `src/lib/orchestration.test.ts` — Unit tests using `node:test` and `node:assert/strict`.
- `src/data/seedData.ts` — Clean starter workspace template with no third-party repo dependencies.
- `src/components/` — Focused feature views (`OverviewView`, `RepoAuditView`, `TeamsView`, `TaskBoardView`, `HandoffGraphView`, `ConsoleView`, `AttentionView`, `ChatView`, `AnalyticsView`, `ExportView`, `NewTeamModal`).

## Working Rules

1. Keep pure rules, math, parsers, and schedulers inside `src/lib/` rather than inside React components.
2. Add or update unit tests in `src/lib/orchestration.test.ts` whenever modifying orchestration logic.
3. Keep all `@google/genai` SDK calls strictly server-side inside `server.ts` using `ai.interactions.create` with `store: false` by default. Never import `@google/genai` inside `src/`.
4. Never mask upstream API errors (missing key, 403, 429, GitHub rate limits) with mock or hardcoded outputs — propagate transparent error messages to the UI.
5. Maintain strict TypeScript compatibility and accessible native HTML controls (`<button>`, `<label>`, `aria-label`, `<dialog>` semantics).

## Verification Commands

```bash
npx tsx --test src/lib/orchestration.test.ts
npm run lint
npm run build
```

## Escalation Rules

- Pause for human review before changing `/api/*` response contracts, adding new permission scopes, or altering server security validation.
- Keep `AGENTS.md`, `CLAUDE.md`, and `README.md` synchronized when adding new views, endpoints, or environment variables.
