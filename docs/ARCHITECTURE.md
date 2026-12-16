# System Architecture (`snowlax.`)

**snowlax.** is a local-first web and Tauri v2–compatible desktop workspace that separates calm **Morning Inbox Triage** from a dedicated **Career & AI Interview Studio**.

---

## 1. Trust & Data-Flow Boundaries

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Browser / Tauri v2 Webview (React 19 + TypeScript + Tailwind CSS v4)       │
│                                                                            │
│  ┌──────────────────────────┐      Direct HTTPS (Bearer Token in RAM only) │
│  │ Auth & OAuth Adapter     │ ───────────────────────────────────────────► │ Google APIs
│  │ (BYO GIS Client ID or    │      • Gmail REST API (gmail.modify)         │ • gmail.googleapis.com
│  │  optional Firebase Auth) │      • Calendar REST API (calendar.events)   │ • www.googleapis.com/calendar
│  └────────────┬─────────────┘                                              │
│               │                                                            │
│  ┌────────────▼─────────────┐      ┌─────────────────────────────────────┐ │
│  │ Pure Domain Engines      │      │ Local Device Storage (localStorage) │ │
│  │ • triage.ts              │      │ • Career role notes & focused fields│ │
│  │ • jobApplications.ts     │      │ • Resume & spoken voice profile     │ │
│  │ • careerStudio.ts        │      │ • Public OAuth Web Client ID        │ │
│  │ • emailHtmlSanitizer.ts  │      │ (NEVER stores OAuth access tokens)  │ │
│  └────────────┬─────────────┘      └─────────────────────────────────────┘ │
└───────────────┼────────────────────────────────────────────────────────────┘
                │ Same-Origin JSON POST (/api/career/*)
                │ • Origin/Host CSRF check
                │ • 30 req/min/IP sliding-window rate limit
                │ • 256 KB text limit / 10 MB PDF scan limit
┌───────────────▼────────────────────────────────────────────────────────────┐
│ Local / Hosted Node 22 Express Server (server.ts, Port 3000)               │
│                                                                            │
│  • Security Headers (CSP, Permissions-Policy, nosniff, COOP allow-popups)  │
│  • Input Clamping + Structured JSON Schema Enforcement                     │
│  • Server-Side GEMINI_API_KEY (never exposed to client bundle)             │
└───────────────┬────────────────────────────────────────────────────────────┘
                │ @google/genai SDK (ai.interactions.create, store: false)
                ▼
       Google Gemini API
```

---

## 2. Key Architectural Decisions

### A. Why Gmail & Calendar Traffic Never Touches Our Server
All Gmail thread reads/archives and Google Calendar conflict checks/inserts execute **directly between the user's browser and Google's REST endpoints** using an OAuth 2.0 Bearer token stored strictly in JavaScript memory (`cachedAccessToken`).
- **Privacy**: Raw inbox threads and calendar schedules are never stored on a multi-tenant backend database.
- **Standalone & Tauri v2 Distribution**: Buyers or open-source users running `snowlax.` locally can paste their own public Google Cloud OAuth 2.0 Web Client ID (`*.apps.googleusercontent.com`) without waiting for centralized OAuth app verification or sharing quotas.

### B. Why Email HTML Uses a Custom AST Instead of `dangerouslySetInnerHTML`
HTML emails routinely include arbitrary `<style>` sheets that bleed into app CSS, tracking beacons, hidden preheader spam, nested 1990s `<table role="presentation">` wrappers, and potential XSS vectors.
- `src/utils/emailHtmlSanitizer.ts` runs a zero-DOM-execution tokenizer (`tokenizeHtmlToTree`) that works identically in Node unit tests and browser runtimes.
- Presentation layout tables are unwrapped into clean reading blocks, genuine multi-column tables (e.g., interview schedules) render as responsive tables, CTA buttons (`Join Google Meet`, `View Application`) become first-class controls, `1x1` tracking pixels are dropped, and quoted reply chains collapse behind a toggle.

### C. Separating Morning Triage from Career Studio
Job-search emails (application confirmations, ATS status updates, recruiter outreach, interview invitations) follow a multi-week lifecycle (`Submitted` -> `Viewed` -> `Interview` -> `Offer` / `Rejected`), whereas daily inbox triage (`Action Needed`, `Waiting on Reply`, `FYI Newsletters`) is a 24-to-72-hour clearing workflow.
- `src/utils/triage.ts` automatically routes detected career threads out of the daily triage queues into the 45-day **Career & Interview Studio**, while allowing 1-click **"Track in Career"** promotion for any custom thread.

### D. Tauri v2 Desktop Compatibility
- `src/utils/oauthConfig.ts` automatically detects `__TAURI_INTERNALS__` / `__TAURI__` and pre-populates recommended Authorized JavaScript Origins (`http://localhost:1420`, `http://localhost:3000`, `tauri://localhost`).
- `src/utils/serverSecurity.ts` explicitly permits `tauri://localhost` and `http://tauri.localhost` in `verifySameOriginRequest` while blocking external web origins.
- All dialogs use in-app accessible React modals (`<ConfirmationModal />`, `<AccountIntegrationsModal />`) rather than `window.alert` or `window.confirm`.
