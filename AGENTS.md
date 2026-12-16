# AGENTS.md

Lean navigation pointer for AI coding agents (Claude Code, Codex, Cursor, Gemini) following the [`mattpocock/skills`](https://github.com/mattpocock/skills) `/retro` convention. Keep this file brief and token-efficient; put detailed guidelines in `docs/` and enforce rules mechanically via `npm run check`.

## Fast Feedback Commands

- `npm run dev` — Start full-stack Express + Vite dev server on `http://localhost:3000`
- `npm test` — Run all unit & `/retro` security-invariant tests (`node:test` via `tsx`)
- `npm run lint` — Run TypeScript strict typecheck (`tsc --noEmit`)
- `npm run build` — Build production Vite client bundle (`dist/`)
- `npm run check` — **Pre-PR gate**: runs `lint` + `test` + `build` sequentially

## Directory Map

- `server.ts` — Express server: HTTP security headers, same-origin CSRF guard, per-IP rate limiter, and server-side `@google/genai` (`ai.interactions.create`) routes (`/api/career/*`, `/api/health`)
- `src/services/` — Boundary adapters:
  - `auth.ts` — In-memory Google OAuth (`gmail.modify`, `calendar.events`) via BYO Google Identity Services Web Client ID or optional Firebase Web Auth
  - `gmailApi.ts` & `calendarApi.ts` — Direct browser-to-Google REST calls with exponential backoff and granular `403` diagnostics
  - `careerAiApi.ts` — Client wrapper for `/api/career/*`
- `src/utils/` — Pure, deterministic business logic & unit tests (`*.test.ts`):
  - `triage.ts` — Morning inbox classification (`Action Needed`, `Waiting on Reply`, `FYI Newsletters`) excluding career threads
  - `jobApplications.ts` — Career thread detection (Indeed, JobStreet, LinkedIn, Greenhouse, Lever, Workday, Glassdoor, plus Direct Company & Recruiter threads) and interview time-slot parser
  - `careerStudio.ts` — Focused role fields (`salaryRange`, `workModeLocation`, `recruiterName`, `recruiterEmail`, `interviewStageFocus`, `jobUrl`, `notes`) + whole `jobDescriptionSnippet`
  - `emailHtmlSanitizer.ts` — Zero-`innerHTML` HTML/plain-text tokenizer -> typed AST + `sanitizeSafeUrl`
  - `serverSecurity.ts` & `repoSecurity.test.ts` — Server security helpers and mechanical `/retro` repository guards
- `src/components/` — Modular React 19 + Tailwind CSS v4 UI views
- `public/brand/` — Transparent SVG brand marks (`snowlax.` Abstract Zen Dawn, S-Monogram, SL-Ligature)

## Detailed Documentation & Skills

- **Engineering & Security Invariants**: [`docs/CODING_STANDARDS.md`](docs/CODING_STANDARDS.md)
- **System & Data-Flow Architecture**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Security Policy & Key Rotation**: [`SECURITY.md`](SECURITY.md)
- **Post-Session Retrospective Skill (`/retro`)**: [`.agents/skills/retro/SKILL.md`](.agents/skills/retro/SKILL.md)
