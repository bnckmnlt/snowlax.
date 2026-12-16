---
name: retro
description: >-
  Post-session engineering retrospective inspired by mattpocock/skills. Reviews
  friction, bugs, security findings, or repeated mistakes from a session and
  hardens the repository via mechanical tests, CODING_STANDARDS.md updates, and
  lean AGENTS.md pointers.
---

# `/retro` — Repository Hardening Retrospective

Adapted from [`mattpocock/skills`](https://github.com/mattpocock/skills) (`skills/engineering/retro`). Run `/retro` at the end of a feature or bug-fix session to prevent any class of failure from happening twice.

## Core Hierarchy (Always Prefer Top of Pyramid)

1. **Mechanical Enforcement First (`npm test` / `npm run check`)**:
   - Never write a prose warning in docs if a 15-line assertion in `src/utils/repoSecurity.test.ts` or a unit test in `src/utils/*.test.ts` can block the regression automatically in milliseconds.
   - Examples already enforced mechanically in `snowlax.`:
     - Scanning tracked files for accidental `AIza...`, `GOCSPX-...`, or `ghp_...` token literals (`repoSecurity.test.ts`).
     - Scanning `src/` for forbidden `dangerouslySetInnerHTML` or `.innerHTML =` sinks (`repoSecurity.test.ts`).
     - Verifying `.gitignore` excludes `firebase-applet-config.json` and `.env` (`repoSecurity.test.ts`).
     - Verifying partial role updates preserve sibling fields and whole job descriptions (`careerStudio.test.ts`).
2. **Judgment & Architecture Rules Second (`docs/CODING_STANDARDS.md`)**:
   - When a rule requires design judgment that regexes or unit tests cannot fully judge (e.g., visual hierarchy, OAuth UX recovery, state merge patterns), document a concise invariant with rationale in `docs/CODING_STANDARDS.md`.
3. **Minimal Pointer Updates Last (`AGENTS.md`)**:
   - Keep `AGENTS.md` under ~90 lines as a pure map of commands, directories, and doc links so agent context windows stay clean.

## Step-by-Step `/retro` Procedure

1. **Audit the Session**:
   - List every build error, failed test, security alert, UI layout defect, or misassumption encountered during the session.
2. **Classify Each Finding**:
   - *Can a static or unit test catch this?* -> Add a test in `src/utils/*.test.ts` or `src/utils/repoSecurity.test.ts`.
   - *Does this require architectural judgment?* -> Add a numbered invariant to `docs/CODING_STANDARDS.md`.
   - *Did the agent struggle to locate a command or module?* -> Update the pointer in `AGENTS.md`.
3. **Verify Fast Feedback**:
   - Run `npm run check` (`tsc --noEmit` + `tsx --test` + `vite build`) and confirm the entire verification suite finishes cleanly in seconds.
