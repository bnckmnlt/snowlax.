# Security Policy & Architecture

## Security Posture Overview

**snowlax.** is architected as a privacy-preserving, local-first productivity application:

1. **In-Memory OAuth Tokens**: Google Workspace OAuth 2.0 access tokens (`gmail.modify`, `calendar.events`) are held exclusively in browser JavaScript memory (`src/services/auth.ts`) and are cleared immediately on tab close or sign-out (including explicit token revocation via `google.accounts.oauth2.revoke`). Tokens are never persisted to `localStorage`, `sessionStorage`, or cookies, and are never transmitted to the Express server.
2. **Server-Side Private AI Credentials**: `GEMINI_API_KEY` lives strictly on the backend (`server.ts` via `process.env.GEMINI_API_KEY`) and is never bundled into client assets. All Gemini Interactions API calls run with `store: false`.
3. **Zero-`innerHTML` Email Rendering**: HTML email bodies are tokenized into a strongly typed AST (`src/utils/emailHtmlSanitizer.ts`) and rendered via safe React elements (`src/components/FormattedEmailBody.tsx`). `<script>`, `<style>`, `<iframe>`, `<object>`, `<svg>`, `<form>`, inline `on*` handlers, `javascript:`/`data:` URIs, and tracking pixels are stripped at parse time.
4. **Hardened API Surface (`server.ts`)**:
   - Frame- and OAuth-popup-compatible HTTP security headers (`Content-Security-Policy`, `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`).
   - Same-origin `Origin` / `Host` (`X-Forwarded-Host`) CSRF validation on all mutating `/api/*` requests.
   - Per-IP sliding-window rate limiting (`30` requests / `60s`) with `Retry-After` headers.
   - Route-scoped JSON payload limits (`256kb` on text endpoints; `10mb` strictly on `/api/career/scan-resume` with base64 validation and a `6 MB` binary PDF cap).
   - Sanitized upstream error responses so internal stack traces never leak to clients.
5. **Automated `/retro` Security Guards (`src/utils/repoSecurity.test.ts`)**:
   - Every `npm test` / GitHub Actions CI run scans tracked files to block accidental Google API keys (`AIza...`), OAuth Client Secrets (`GOCSPX-...`), GitHub tokens, or `dangerouslySetInnerHTML` usages before merge.

---

## Least-Privilege Google OAuth Scopes

| Scope | Why It Is Requested | Safeguard |
|---|---|---|
| `https://www.googleapis.com/auth/gmail.modify` | Reads recent inbox threads for morning triage & career tracking, and archives threads (removes `INBOX` label) when requested. | Never deletes messages permanently; every archive or newsletter sweep requires explicit confirmation in `<ConfirmationModal />`. |
| `https://www.googleapis.com/auth/calendar.events` | Checks same-day busy slots for interview conflicts and adds detected interview invitations to the user's primary calendar. | Never modifies or deletes existing events; creating an event requires explicit confirmation in `<ConfirmationModal />`. |

---

## Resolving a GitHub Secret Scanning Alert (`firebase-applet-config.json` / `Google API Key`)

If you previously pushed an earlier snapshot of this workspace to GitHub before `firebase-applet-config.json` was added to `.gitignore`, GitHub Secret Scanning may have opened an alert for a Firebase/Google API key (`AIza...`). Follow these steps to remediate it completely:

### Step 1: Rotate / Restrict the Key in Google Cloud Console
1. Open **[Google Cloud Console -> APIs & Services -> Credentials](https://console.cloud.google.com/apis/credentials)** for your project.
2. Locate the flagged Browser / Firebase API Key:
   - Click **Regenerate key** (or create a replacement key and **Delete** the exposed key).
   - Under **Application restrictions**, select **Websites** and allowlist only your authorized domains (e.g., `http://localhost:3000/*`, your production domain, and `*.firebaseapp.com/*`).
   - Under **API restrictions**, select **Restrict key** and allow only Firebase Authentication (`Identity Toolkit API` / `Token Service API`) if used.

### Step 2: Untrack `firebase-applet-config.json` from Git
`firebase-applet-config.json` and `public/assets/aistudio/` are now ignored in `.gitignore`, and all unit tests use synthetic non-secret fixtures. Run:

```bash
git rm --cached --ignore-unmatch firebase-applet-config.json
git rm -r --cached --ignore-unmatch public/assets/aistudio
git add .
git commit -m "chore(security): untrack local firebase config and harden repo security"
git push
```

*(Optional — Full History Purge)*: If your repository is public and you want to purge the file from earlier commits as well, run `npx git-filter-repo --path firebase-applet-config.json --invert-paths` (or BFG Repo-Cleaner) and force-push `main`, then mark the GitHub Secret Scanning alert as **Revoked**.

---

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for sensitive security vulnerabilities. Use GitHub's **Report a vulnerability** button under the repository's **Security -> Advisories** tab (Private Vulnerability Reporting) with reproduction steps and affected file paths.
