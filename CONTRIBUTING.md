# Contributing to `snowlax.`

Thank you for contributing to **snowlax.**! To keep the codebase fast, secure, and friendly for both human engineers and coding agents, please follow the workflow below.

## Local Development Setup

1. **Prerequisites**: Node.js `>= 22.0.0` (or Bun `>= 1.2`).
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Configure environment**:
   ```bash
   cp .env.example .env
   ```
   Add your `GEMINI_API_KEY` to `.env` if working on AI Career Studio routes. (Morning Triage, Email Formatting, and Standalone Career Studio UI work locally without any Firebase file—paste your own Google OAuth Web Client ID in the UI or use `?studio=career`.)
4. **Start the dev server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Pre-PR Verification Gate (`npm run check`)

Before opening a pull request, run the single unified check command:

```bash
npm run check
```

This runs:
1. `npm run lint` — Full TypeScript strict check (`tsc --noEmit`).
2. `npm test` — All unit tests + `/retro` repository security & invariant checks (`src/utils/*.test.ts`).
3. `npm run build` — Production Vite client build (`dist/`), automatically verifying clean-clone compilation and stripping temporary scratch assets.

## Coding Standards & `/retro` Loop

- Read [`docs/CODING_STANDARDS.md`](docs/CODING_STANDARDS.md) before modifying OAuth, HTML email parsing, server routes, or local persistence.
- Put pure parsing, classification, and validation logic in `src/utils/` with deterministic unit tests in `src/utils/*.test.ts`.
- After fixing any bug or encountering unexpected friction, apply the [`/retro`](.agents/skills/retro/SKILL.md) loop: encode the lesson as a mechanical test first, or a concise standard in `docs/CODING_STANDARDS.md` second.
