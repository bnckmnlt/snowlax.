# Coding & Security Standards (`snowlax.`)

This document captures non-negotiable engineering, security, and UI invariants distilled via `/retro` sessions. Mechanical rules are enforced automatically in `src/utils/repoSecurity.test.ts` (`npm test`); judgment rules live here.

---

## 1. Secrets, Keys & Clean-Clone Portability

1. **Zero Literal Key Shapes Anywhere in Git — Including `.test.ts` Fixtures**:
   - Never commit literal strings matching Google API keys (`AIza...`), Google OAuth Client Secrets (`GOCSPX-...`), or Personal Access Tokens—even as negative unit-test fixtures. GitHub Secret Scanning flags matching patterns inside test files.
   - When testing validators against secret prefixes (e.g. `src/utils/oauthConfig.test.ts`), construct clearly synthetic fixtures dynamically (`['AIza', 'SyntheticUnitTestFixtureNotRealKey00'].join('')`).
2. **Optional Provisioned Configs (`firebase-applet-config.json`)**:
   - `firebase-applet-config.json` is gitignored so provisioned Firebase keys are never pushed to GitHub.
   - Never write a hard static `import cfg from '../../firebase-applet-config.json'` that breaks `npm run build` on fresh GitHub clones. Always resolve optional local config via `import.meta.glob(..., { eager: true })` with `VITE_FIREBASE_*` and `VITE_GOOGLE_CLIENT_ID` fallbacks (`src/services/auth.ts`).
3. **Private Keys Stay Strictly Server-Side**:
   - `GEMINI_API_KEY` is read exclusively in `server.ts` via `process.env.GEMINI_API_KEY`. Never expose private keys with a `VITE_` prefix or add UI inputs asking users for Gemini API keys.

---

## 2. OAuth, Permissions & Confirmation Gates

1. **In-Memory-Only OAuth Access Tokens**:
   - Google Workspace OAuth tokens (`gmail.modify`, `calendar.events`) must remain strictly in module memory (`cachedAccessToken` in `src/services/auth.ts`). Never write OAuth access tokens to `localStorage`, `sessionStorage`, IndexedDB, or cookies, and never forward them to the Express server.
2. **Honest Scope Verification**:
   - When inspecting `https://oauth2.googleapis.com/tokeninfo`, never fall back to "all scopes granted" if `data.scope` is empty on an HTTP `200` response—an omitted `scope` field means the user left the Gmail/Calendar checkboxes unticked on Google's consent screen.
3. **Confirmation Gate Before Any External Mutation**:
   - Every action that modifies the user's real Gmail inbox (removing `INBOX` label to archive, batch sweeping newsletters) or creates a Google Calendar event (`events.insert`) must open `<ConfirmationModal />` naming the exact affected thread/event before executing.

---

## 3. Untrusted HTML, URLs & Backend Hardening

1. **Zero `dangerouslySetInnerHTML` / `innerHTML`**:
   - Email HTML from Gmail (`text/html` MIME parts) is untrusted input. Always parse HTML through the zero-DOM-execution tokenizer in `src/utils/emailHtmlSanitizer.ts` (`parseEmailHtmlToDocument`) and render via typed React AST nodes in `<FormattedEmailBody />`.
   - Automatically strip `<script>`, `<style>`, `<iframe>`, `<object>`, `<form>`, `<svg>`, event attributes (`on*`), hidden preheaders, and `1x1` tracking pixels.
2. **Strict URL Protocol Validation (`sanitizeSafeUrl`)**:
   - Every dynamic URL from an email body, attachment, or external API response (such as `scheduledEvent.htmlLink`) must pass `sanitizeSafeUrl()` (`http:` / `https:`, plus `mailto:` for email text links only) and render with `target="_blank" rel="noopener noreferrer"`.
3. **Same-Origin, Rate-Limited, Size-Scoped `/api/*` Routes**:
   - All `POST /api/career/*` endpoints enforce `verifySameOriginRequest` (`Origin` vs `X-Forwarded-Host`/`Host` or Tauri webview origin), `Content-Type: application/json`, per-IP sliding-window rate limiting (`30 req/min`), bounded `clampString` inputs, and route-scoped JSON limits (`256kb` for text routes; `10mb` only on `/api/career/scan-resume`).
   - Unexpected 500 errors must pass through `sanitizeGeminiError()` so raw stack traces or internal paths never leak to clients.

---

## 4. State Persistence & UI Craft

1. **Partial-Record Merge Rule (`undefined`, Never `''`, for Unset Optional Fields)**:
   - When initializing or patching a `CareerRoleRecord` (`useCareerStudioStorage.ts`), initialize unset optional fields (`salaryRange`, `workModeLocation`, `recruiterName`, `recruiterEmail`, `interviewStageFocus`, `jobUrl`, `jobDescriptionSnippet`) to `undefined` rather than `''`. Initializing missing fields to `''` overwrites detected or previously saved values when editing a single sibling field.
2. **Pure Logic + `node:test` First**:
   - Keep classification, parsing, sanitization, and security rules in `src/utils/*.ts` with co-located `*.test.ts` suites runnable in <1 second via `npm test`.
3. **Zero-Pill, Calm Editorial Bento Hierarchy**:
   - Use quiet unboxed typography (`Action Needed · 2h ago`) instead of rounded pill badges (`rounded-full`), keep surfaces to a two-layer elevation budget (`#F8F9FB` canvas + `#FFFFFF` `1px solid #E2E8F0` cards), and verify responsive reflow at both `1440x900` and `390x844` without horizontal overflow.
