<div align="center">
  <img src="public/brand/snowlax-abstract-dawn-vertical.svg" alt="snowlax. — Abstract Zen Dawn Logo" width="136" />

  <h1>snowlax.</h1>
  <p><strong>Calm Morning Gmail Triage, Cleanly Separated from an AI Career &amp; Interview Studio.</strong></p>

  <p>
    <a href="#features">Features</a> ·
    <a href="#quickstart">Quickstart</a> ·
    <a href="#self-serve-google-oauth-setup-byo-client-id">Google OAuth Setup</a> ·
    <a href="#security--privacy-architecture">Security</a> ·
    <a href="#tauri-v2-desktop-readiness">Tauri v2 Desktop</a> ·
    <a href="docs/ARCHITECTURE.md">Architecture</a>
  </p>
</div>

---

## What is `snowlax.`?

**snowlax.** is a local-first web and desktop-ready productivity workspace designed around two distinct workflows that usually collide inside a messy inbox:

1. **Calm Morning Inbox Triage (72-Hour Window)** — Connects directly to Gmail to sort daily human conversations and digests into three high-signal queues (**Action Needed**, **Waiting on Reply**, and **FYI Newsletters**) while automatically filtering out job-portal noise.
2. **Dedicated Career & AI Interview Studio (45-Day Window + Standalone Mode)** — Automatically detects and tracks job applications across **Indeed, JobStreet, LinkedIn, Greenhouse, Lever, Workday, Glassdoor**, and **Direct Company / Recruiter emails**, pairing structured role tracking and Google Calendar interview conflict checks with a server-side Gemini **PDF Resume Scanner**, **Role Assessment**, and **Voice-Matched Spoken Interview Coach**.

Built to run locally on your own machine, deploy as a self-hosted web app, or package as a standalone **Tauri v2** desktop application—with **Bring-Your-Own Google OAuth Web Client ID** onboarding so any user can connect their own Google account in under 60 seconds without waiting for developer allowlists.

---

## Features

### 1. Morning Inbox Triage
- **Three Focused Queues**:
  - **Action Needed**: Direct threads where someone else replied last, ranked by explicit questions (`?`) and deadline cues.
  - **Waiting on Reply**: Threads where you sent the last message, showing elapsed wait duration and `48h+` follow-up indicators.
  - **FYI Newsletters**: Mailing lists (`List-Unsubscribe`), automated updates, and digests isolated for one-click batch archiving.
- **Delightful, XSS-Safe Formatted Email Reader**:
  - Custom zero-`innerHTML` HTML & plain-text AST renderer (`src/utils/emailHtmlSanitizer.ts` + `<FormattedEmailBody />`) that preserves headings, lists, callout cards, multi-column schedule tables, and clickable CTA buttons (`Join Google Meet`, `View Application`) while unwrapping legacy layout tables, blocking tracking pixels, collapsing quoted thread history, and offering a 1-click **Formatted / Plain text** toggle.
- **1-Click "Track in Career" Promotion**: Promote any non-standard email thread from Morning Triage directly into Career Studio.
- **Confirmation-Gated Inbox Actions**: Every single-thread archive or batch newsletter sweep previews exact changes in an accessible confirmation dialog before removing the `INBOX` label.

### 2. Career & Interview Studio (Gmail-Synced or Standalone Offline/Local Mode)
- **Broad Portal & Direct-Company Detection**: Recognizes applications and interview emails from **Indeed, JobStreet, LinkedIn, Greenhouse, Lever, Workday, Glassdoor**, **Direct Company** hiring domains (`careers@`, `talent@`, `hr@`, interview invitations, offer letters, coding assessments), and manual entries.
- **Pipeline Stage & Discipline Sorting**: Filter and sort applications across `Submitted`, `Viewed`, `Interview`, `Offer`, and `Rejected`, or group by role discipline (`Frontend`, `Backend`, `Full-Stack`, `Mobile`, `AI / Data`, `Product & Design`, `DevOps & Cloud`).
- **Focused Role Details + Whole Job Description**:
  - Dedicated structured fields for **Salary / Compensation**, **Work Mode & Location**, **Recruiter / Contact Name**, **Recruiter Email**, **Current Stage Focus**, **Posting URL**, and **Quick Notes**—cleanly separated from the full-length **Whole Job Description** workspace.
- **Google Calendar Interview Scheduler & Conflict Guard**:
  - Automatically extracts proposed interview dates, start times, durations, and Google Meet / Zoom / Teams links from emails, checks your primary Google Calendar for overlapping busy events on that day, and schedules confirmed events in one click.

### 3. AI Resume Profile & Voice-Matched Interview Coach (Gemini Interactions API)
- **PDF & Text Resume Scanner**: Upload a `.pdf` (up to 6 MB) or `.txt`/`.md` resume to extract verified skills, headline, summary, and metric-backed experience highlights.
- **Pragmatic Role Assessment**: Evaluates target role context + focused notes against your resume profile to surface matching strengths, preparation gaps, talking points, and questions to ask the interviewer.
- **Mock Interview Question Generator**: Generates 4 tailored questions across *Behavioral*, *Role & Domain*, *Problem Solving*, and *Culture & Ownership*.
- **Spoken Voice & Grammar Coach**: Provide a short sample of how you naturally construct sentences aloud; the coach fixes grammatical errors, tense slips, and subject-verb agreement **while preserving your authentic spoken rhythm and pronunciation comfort**—never rewriting your voice into stiff corporate clichés.

---

## Directory Structure

```text
snowlax/
├── .agents/skills/retro/SKILL.md     # Post-session /retro hardening skill (mattpocock/skills pattern)
├── .github/
│   ├── dependabot.yml                # Weekly automated dependency security checks
│   ├── PULL_REQUEST_TEMPLATE.md      # PR verification checklist
│   └── workflows/ci.yml              # GitHub Actions CI (typecheck + unit/security tests + clean build)
├── docs/
│   ├── ARCHITECTURE.md               # Trust boundaries, zero-innerHTML AST & Tauri v2 architecture
│   └── CODING_STANDARDS.md           # Engineering, OAuth, security & persistence invariants
├── public/
│   ├── brand/                        # Transparent SVG brand marks (Abstract Zen Dawn, S-Monogram, SL-Ligature)
│   ├── robots.txt                    # Search crawler rules (disallows /api/)
│   └── site.webmanifest              # Web application manifest
├── src/
│   ├── components/                   # Modular React 19 UI views & accessible modals
│   │   ├── AuthenticatedWorkspace.tsx
│   │   ├── CareerStudioView.tsx
│   │   ├── FormattedEmailBody.tsx
│   │   ├── InterviewSchedulerCard.tsx
│   │   ├── OAuthOnboardingPanel.tsx
│   │   ├── ResumeVoiceProfilePanel.tsx
│   │   ├── SignedOutLanding.tsx
│   │   └── StandaloneCareerStudioShell.tsx
│   ├── hooks/                        # Local-first Career Studio & brand state hooks
│   ├── services/                     # Auth (GIS + optional Firebase), Gmail, Calendar & Career AI clients
│   ├── types/                        # Inbox & Career Studio TypeScript contracts
│   └── utils/                        # Pure domain & security modules + node:test suites (*.test.ts)
│       ├── authScopes.ts
│       ├── brandAssets.ts            # (+ brandAssets.test.ts)
│       ├── careerStudio.ts           # (+ careerStudio.test.ts)
│       ├── emailHtmlSanitizer.ts     # (+ emailHtmlSanitizer.test.ts)
│       ├── gmailFormat.ts
│       ├── jobApplications.ts        # (+ jobApplications.test.ts)
│       ├── oauthConfig.ts            # (+ oauthConfig.test.ts)
│       ├── serverSecurity.ts         # (+ repoSecurity.test.ts)
│       └── triage.ts                 # (+ triage.test.ts)
├── AGENTS.md                         # Lean navigation pointer for AI coding agents
├── CONTRIBUTING.md                   # Local workflow & verification gate
├── SECURITY.md                       # Security model & secret rotation guide
├── .env.example                      # Environment variable template (no secrets)
├── firebase-applet-config.example.json
├── index.html                        # SEO, OpenGraph, Twitter Cards & Schema.org JSON-LD entry
├── package.json
├── server.ts                         # Hardened Node 22 Express + Gemini proxy + static/Vite server
└── vite.config.ts                    # Tailwind v4 + React + vendor chunking & build hygiene
```

---

## Quickstart

### Prerequisites
- **Node.js 22+** (or Bun 1.2+)
- A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey) *(required only for AI Resume Scan, Role Assessment & Voice Coach)*
- A public **Google Cloud OAuth 2.0 Web Client ID** *(optional if testing Standalone Career Studio at `http://localhost:3000/?studio=career`)*

### 1. Clone & Install

```bash
git clone <your-repo-url> snowlax
cd snowlax
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` and add your server-side Gemini key:

```dotenv
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
APP_URL=http://localhost:3000
# Optional: set a default public Google OAuth Web Client ID, or paste it in the UI
VITE_GOOGLE_CLIENT_ID=
```

### 3. Run in Development

```bash
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** (or jump directly into Standalone Career Studio without signing in at **[http://localhost:3000/?studio=career](http://localhost:3000/?studio=career)**).

### 4. Run Verification & Production Build

```bash
# Runs TypeScript check + all unit & /retro security tests + production Vite build
npm run check

# Start production server on port 3000
NODE_ENV=production npm start
```

---

## Self-Serve Google OAuth Setup (BYO Client ID)

To avoid `Error 403: access_denied` ("app has not completed the Google verification process") when running **snowlax.** on your own device or distributing it as standalone local software, each user can create their own free public **OAuth 2.0 Web Client ID** in ~2 minutes:

1. **Enable APIs**: In [Google Cloud Console -> APIs & Services -> Library](https://console.cloud.google.com/apis/library), enable **Gmail API** and **Google Calendar API**.
2. **Configure Google Auth Platform**:
   - Under **Audience**, set User Type to **External** and add your Gmail address under **Test users** (or set to Internal for Google Workspace orgs).
   - Under **Data Access -> Add or remove scopes**, add:
     - `https://www.googleapis.com/auth/gmail.modify`
     - `https://www.googleapis.com/auth/calendar.events`
3. **Create Web Client ID**:
   - Go to **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID**.
   - Choose **Web application**.
   - Under **Authorized JavaScript origins**, add your active origin (displayed with a 1-click copy button inside **snowlax.**):
     - `http://localhost:3000` (local web)
     - `http://localhost:1420` (Tauri v2 dev)
4. **Paste & Connect**:
   - Copy ONLY the public **Client ID** (`1234567890-abc...apps.googleusercontent.com`)—**never** the Client Secret (`GOCSPX-...`, which **snowlax.** automatically blocks if pasted by mistake).
   - Paste it into the **Device & Client ID Setup** card on the landing page (or **Workspace & Integrations** modal), click **Connect**, and **tick both the Gmail and Google Calendar checkboxes** on Google's consent screen.

---

## Security & Privacy Architecture

- **Zero Server-Side Inbox Storage**: Gmail and Google Calendar API calls execute directly in your browser over HTTPS. OAuth access tokens exist strictly in volatile JS memory (`cachedAccessToken`) and are never written to `localStorage`, `sessionStorage`, or cookies.
- **Hardened Express Proxy (`server.ts`)**:
  - Enforces `Content-Security-Policy`, `Permissions-Policy` (disabling camera, microphone, geolocation, USB, payment), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
  - Validates same-origin `Origin` / `Host` headers on `POST /api/career/*` to prevent cross-site request abuse, enforces a `30 req/min` per-IP sliding-window rate limit, scopes JSON payload limits (`256 KB` text / `10 MB` PDF resume route), and sanitizes error responses.
- **Zero-`innerHTML` Email Sanitizer**: Untrusted HTML emails are parsed into a safe React AST (`src/utils/emailHtmlSanitizer.ts`) with strict `http:`/`https:`/`mailto:` URL validation (`sanitizeSafeUrl`).
- **Mechanical `/retro` Guards**: Adapted from [`mattpocock/skills`](https://github.com/mattpocock/skills), `src/utils/repoSecurity.test.ts` runs on every `npm test` and GitHub Actions CI run to guarantee zero hardcoded keys/secrets, zero `dangerouslySetInnerHTML` sinks, and intact `.gitignore` exclusions.

> **Upgrading from an earlier Git commit that triggered a GitHub Secret Scanning alert?**
> `firebase-applet-config.json` is now gitignored and decoupled from builds, and all test fixtures use synthetic non-secret strings. Follow the 2-step rotation and `git rm --cached` cleanup in [`SECURITY.md`](SECURITY.md#resolving-a-github-secret-scanning-alert-firebase-applet-configjson--google-api-key).

---

## Tauri v2 Desktop Readiness

**snowlax.** is pre-hardened for wrapping in a **Tauri v2** native desktop shell:
- Automatic detection of `__TAURI_INTERNALS__` in `src/utils/oauthConfig.ts` to surface `http://localhost:1420` and `http://localhost:3000` in the OAuth setup wizard.
- `tauri://localhost` and `http://tauri.localhost` origin allowlisting in `src/utils/serverSecurity.ts`.
- Zero `window.alert`, `window.confirm`, or `window.open` dependencies—all confirmations and onboarding flows use accessible React `<dialog>`/modal components.
- `src-tauri/target/` and `src-tauri/gen/` pre-configured in `.gitignore`.

---

## License

Released under the [MIT License](LICENSE).
