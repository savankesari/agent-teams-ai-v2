# CLAUDE.md — Engineering Standards

## Core Conventions

- **Framework**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Express (`server.ts`).
- **Styling**: Use Tailwind utility classes and theme tokens defined in `src/index.css`. Avoid separate CSS files and unnecessary decorative clutter.
- **Data Integrity**: Always use `tabular-nums` for counts, costs, percentages, and timestamps. Never convey semantic state (`nominal`, `warning`, `critical`) by color alone — always pair color with clear text.
- **Modularity**: Keep each screen in its own component file under `src/components/`. Avoid monolithic single-file edits.
- **State & Persistence**: Scope tasks and conversations by `projectId` so switching **Project Context** keeps repository histories cleanly isolated.

## Security Guardrails

- Never hardcode secrets or add UI fields for API keys. Read `GEMINI_API_KEY` and optional `GITHUB_TOKEN` solely from `process.env` in `server.ts`.
- Keep `/api/github/analyze` locked to `github.com` and strict `owner/repo` regex validation to prevent SSRF.
- Render all user input, repository content, and AI outputs through safe React text bindings.

## Before Completing Changes

1. Run unit tests: `npx tsx --test src/lib/orchestration.test.ts`
2. Run typecheck: `npm run lint`
3. Verify production bundle: `npm run build`
4. Record a concise summary of decisions, touched files, and any remaining risks.
