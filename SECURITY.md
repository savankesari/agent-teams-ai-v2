# Security Policy

## Supported Versions

Security fixes are applied to the latest `main` branch.

## Built-In Safeguards

- **Server-Side Secrets**: `GEMINI_API_KEY` and optional `GITHUB_TOKEN` are accessed strictly inside `server.ts` and never sent to browser bundles.
- **Input Validation & SSRF Protection**: `/api/github/analyze` enforces `github.com` host matching and strict `owner/repo` regex checks with request timeouts.
- **Least-Privilege Tool Scopes**: Agents and MCP plugins declare explicit scopes (`read_repo`, `comment_issue`, `run_tests`, `edit_code`, `open_pr`, `deploy_preview`).
- **Stateless Model Interactions**: Server-side Gemini calls default to `store: false`.

## Reporting a Vulnerability

Please do **not** open a public issue for security vulnerabilities. Report suspected issues privately to the repository maintainer with:

1. A clear description of the issue and affected file or endpoint.
2. Minimal reproduction steps or proof of concept.
3. Expected vs. actual behavior and potential impact.

We aim to acknowledge reports within 48 hours and coordinate a fix before public disclosure.
