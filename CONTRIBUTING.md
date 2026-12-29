# Contributing to Squadron Forge

Thank you for contributing! Follow this workflow to keep changes clean, tested, and easy to review.

## Local Setup

```bash
npm install
cp .env.example .env
npm run dev
```

The development server runs on `http://localhost:3000`.

## Making Changes

1. Create a focused branch off `main`.
2. Keep pure calculations and orchestration logic inside `src/lib/`.
3. Add or update unit tests in `src/lib/orchestration.test.ts`.
4. Keep UI controls accessible (native `<button>`, labeled inputs, clear `aria-label` on icon-only buttons).
5. Avoid committing `.env` files, build outputs (`dist/`), or temporary browser captures.

## Verification Checklist

Run these commands before opening a pull request:

```bash
npx tsx --test src/lib/orchestration.test.ts
npm run lint
npm run build
```

## Pull Request Expectations

- Explain **what** changed and **why**.
- Include screenshots for UI layout or visual changes.
- Note any new environment variables, API endpoints, or permission scope additions.
