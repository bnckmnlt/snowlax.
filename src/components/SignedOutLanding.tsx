import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Inbox,
  KeyRound,
  MailCheck,
  Mic,
  Newspaper,
  ShieldCheck,
} from 'lucide-react';
import { maskClientId } from '../utils/oauthConfig';
import { GoogleSignInButton } from './GoogleSignInButton';
import { OAuthOnboardingPanel } from './OAuthOnboardingPanel';
import { SnowluxLogo } from './SnowluxLogo';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onOpenStandaloneCareerStudio: () => void;
  savedCustomClientId: string;
  onSaveCustomClientId: (clientId: string) => void;
  onClearCustomClientId: () => void;
  onConnectWithCustomClientId: (clientId?: string) => void;
  isSigningIn: boolean;
  notice: string | null;
  isAccessDeniedNotice?: boolean;
}

const QUEUE_SPEC = [
  {
    name: 'Action Needed',
    accentClass: 'text-red-700',
    icon: Inbox,
    summary:
      'Direct threads where someone else sent the last message, ranked by questions and deadlines—kept free of job-portal noise.',
  },
  {
    name: 'Waiting on Reply',
    accentClass: 'text-amber-700',
    icon: Clock,
    summary:
      'Sent threads awaiting an external response, with elapsed wait timers and 48-hour follow-up alerts.',
  },
  {
    name: 'FYI Newsletters',
    accentClass: 'text-slate-700',
    icon: Newspaper,
    summary:
      'Digests, updates, and mailing lists isolated into a single sweep lane for one-click batch archiving.',
  },
];

const VOICE_DEMO_SAMPLES = [
  {
    id: 'direct',
    label: 'Direct & Conversational',
    voiceRule:
      'Short first-person spoken sentences, everyday transitions ("Usually", "So what we did"), easy to pronounce aloud.',
    roughDraft:
      'So basically in my last team the analytics page were lagging super bad when user open 50 rows, me and backend engineer we batch the SQL query and it drop from 4 second down to 550ms.',
    tailoredOutput:
      'Basically, on my last team, our analytics page was lagging badly whenever a user opened 50 rows at once. A backend engineer and I paired up to batch the SQL queries, and it dropped load times from 4 seconds down to 550 milliseconds.',
    fixes: 'Fixed subject-verb agreement ("was lagging", "opened", "dropped") and pronoun order ("A backend engineer and I") while keeping your casual spoken rhythm.',
  },
  {
    id: 'structured',
    label: 'Structured Builder',
    voiceRule:
      'Cause-and-effect ownership phrasing ("The main bottleneck I noticed", "I partnered with"), crisp technical clarity.',
    roughDraft:
      'The main bottleneck I notice on checkout was too many re-render in React state. I refactor the form context into smaller hook which make completion rate go up 11%.',
    tailoredOutput:
      'The main bottleneck I noticed in checkout was excessive re-rendering in our React state. I refactored the form context into smaller hooks, which helped lift checkout completion by 11%.',
    fixes: 'Corrected past-tense consistency ("noticed", "refactored") and pluralization ("smaller hooks") without adding stiff corporate jargon.',
  },
  {
    id: 'thoughtful',
    label: 'Calm & Thoughtful',
    voiceRule:
      'Measured step-by-step phrasing ("The way I approach", "First I check"), natural pauses for breathing.',
    roughDraft:
      'The way I approach unclear requirement is writing a small prototype first, then I show design and PM so we catches edge case before building the whole thing.',
    tailoredOutput:
      'The way I approach unclear requirements is by building a small prototype first, then walking through it with design and product so we catch edge cases before building the whole feature.',
    fixes: 'Smoothed parallel verb structure ("by building... then walking") and singular/plural agreement ("requirements", "catch edge cases").',
  },
] as const;

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  onOpenStandaloneCareerStudio,
  savedCustomClientId,
  onSaveCustomClientId,
  onClearCustomClientId,
  onConnectWithCustomClientId,
  isSigningIn,
  notice,
  isAccessDeniedNotice = false,
}) => {
  const [selectedVoiceDemo, setSelectedVoiceDemo] = useState<
    (typeof VOICE_DEMO_SAMPLES)[number]['id']
  >('direct');

  const activeDemo =
    VOICE_DEMO_SAMPLES.find((d) => d.id === selectedVoiceDemo) ?? VOICE_DEMO_SAMPLES[0];

  const scrollToOnboarding = () => {
    document.getElementById('device-setup')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <a
        href="#top"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#0F2942] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>
      {/* Strict 3-Zone Top Bar Contract: [1-line Brand] — [4 single-line Nav Links] — [1 Primary CTA] */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942]"
          >
            <SnowluxLogo
              variant="horizontal"
              theme="brand"
              markClassName="h-7 w-7"
              wordmarkClassName="text-xl"
              decorative
            />
            <span className="sr-only">snowlax.</span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#morning-triage"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Morning Triage
            </a>
            <a
              href="#career-studio"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Career Studio
            </a>
            <a
              href="#voice-coach"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              AI Voice Coach
            </a>
            <a
              href="#device-setup"
              className="transition-colors hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Client ID Setup
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="min-h-[40px] rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#163B5C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isSigningIn ? 'Connecting...' : 'Open Workspace'}
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* =====================================================================
            STUDIO BENTO HERO
           ===================================================================== */}
        <section className="mx-auto max-w-[1200px] px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <SnowluxLogo
              variant="vertical"
              theme="brand"
              markClassName="h-16 w-16"
              wordmarkClassName="text-2xl"
            />

            <h1
              className="mt-6 font-display text-[clamp(2.25rem,4.2vw,3.6rem)] font-bold leading-[1.07] tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              Calm morning inbox triage, separated from an AI career &amp; interview studio.
            </h1>

            <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-slate-600">
              <strong className="font-semibold text-slate-900">snowlax.</strong> keeps daily
              newsletters and follow-ups cleanly separated from your job search—combining Gmail
              triage, role-sorted application tracking, PDF resume scanning, and an interview coach
              that fixes grammar while keeping your exact spoken sentence structure.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label="Sign in with Google"
              />
              <button
                type="button"
                onClick={onOpenStandaloneCareerStudio}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0F2942] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#163B5C] whitespace-nowrap shrink-0"
              >
                <Briefcase className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>Open Career &amp; AI Studio</span>
              </button>
              <button
                type="button"
                onClick={scrollToOnboarding}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-200 bg-[#F7F8FA] px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-4 w-4 shrink-0 text-[#0F2942]" aria-hidden="true" />
                <span>Bring Your Client ID</span>
              </button>
            </div>

            {/* Quiet unboxed metadata line */}
            <div className="mt-5 flex flex-col items-center gap-1 text-xs text-slate-500 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-2.5">
              {savedCustomClientId ? (
                <span className="font-mono font-medium text-emerald-700">
                  Your Device Client ID active ({maskClientId(savedCustomClientId)})
                </span>
              ) : (
                <span>Own on your device · Web &amp; Tauri v2 ready</span>
              )}
              <span className="hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span>Self-serve Client ID onboarding</span>
              <span className="hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span>No recurring subscription</span>
            </div>

            {notice && (
              <div
                role="alert"
                className="mt-5 flex w-full max-w-2xl flex-col gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3.5 text-left text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <span>{notice}</span>
                </div>
                <button
                  type="button"
                  onClick={scrollToOnboarding}
                  className="self-start rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C] sm:self-center whitespace-nowrap shrink-0"
                >
                  {isAccessDeniedNotice ? 'Paste Your Client ID Below' : 'Setup Client ID'}
                </button>
              </div>
            )}
          </div>

          {/* ===================================================================
              STUDIO BENTO ASYMMETRIC ARCHITECTURE (7 + 5 / 5 + 7)
             =================================================================== */}
          <div id="morning-triage" className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Span 7: Isolated Morning Inbox Triage */}
            <div className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-6 lg:col-span-7 lg:p-8">
              <div className="flex items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  01. Isolated Daily Morning Triage
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                  J / K · E · M · R
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                Job-portal receipts and employer status alerts automatically route out of your
                general morning queues so newsletters, updates, and work follow-ups never collide.
              </p>
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
                {QUEUE_SPEC.map((q) => {
                  const Icon = q.icon;
                  return (
                    <div key={q.name}>
                      <div className="flex items-center gap-2">
                        <Icon className={`h-4 w-4 shrink-0 ${q.accentClass}`} aria-hidden="true" />
                        <h3 className="font-display text-sm font-semibold text-slate-900">
                          {q.name}
                        </h3>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{q.summary}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Span 5: Google Calendar Conflict Guard */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#0F2942] p-6 text-white lg:col-span-5 lg:p-8">
              <div>
                <div className="flex items-center gap-2 text-amber-400">
                  <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold">Google Calendar Conflict Guard</span>
                </div>
                <h2 className="mt-2 font-display text-lg font-bold text-white">
                  02. Detected Interviews Book Without Overlaps
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">
                  Parses proposed dates, times, durations, and Meet or Zoom links from recruiter
                  threads, checks your day for conflicting events, and adds confirmed slots to
                  Google Calendar.
                </p>
              </div>
              <p className="mt-6 border-t border-slate-700/80 pt-3 font-mono text-xs text-slate-300">
                Meet · Zoom · Teams · Primary Calendar sync
              </p>
            </div>

            {/* Span 5: AI PDF Resume Scanner & Role Assessment */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 lg:p-8">
              <div>
                <div className="flex items-center gap-2 text-[#0F2942]">
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold">PDF Resume &amp; Role Fit AI</span>
                </div>
                <h2 className="mt-2 font-display text-lg font-bold text-slate-900">
                  03. Scan Your Resume, Assess Every Role
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Upload your PDF resume once to extract verified skills and achievements. Assess
                  any job role for matching strengths, preparation watchouts, and high-leverage
                  questions to ask the interviewer.
                </p>
              </div>
              <p className="mt-6 border-t border-slate-200 pt-3 text-xs text-slate-500">
                PDF &amp; text resume scanner · Persistent per-role notes · Stateless privacy
              </p>
            </div>

            {/* Span 7: Dedicated Career & Role-Sorted Pipeline */}
            <div
              id="career-studio"
              className="rounded-xl border border-slate-200 bg-[#F7F8FA] p-6 lg:col-span-7 lg:p-8"
            >
              <div className="flex items-baseline justify-between gap-4 border-b border-slate-200 pb-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  04. Dedicated Career Studio: Sort by Role, Track &amp; Stage
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                  8 disciplines · 7+ portals
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Separated from your general inbox so job hunting feels organized. Sort applications
                by Role Title (A–Z), Role Discipline, or Stage, keep rich salary and recruiter
                notes, and rehearse role-specific mock interview Q&amp;A.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 text-xs sm:grid-cols-5">
                {(
                  [
                    { stage: 'Role Sort', note: 'By title or track' },
                    { stage: 'Role Notes', note: 'Comp & reminders' },
                    { stage: 'Role Fit', note: 'Strengths & gaps' },
                    { stage: 'Mock Q&A', note: 'Tailored prompts' },
                    { stage: 'Voice Fix', note: 'Your cadence' },
                  ] as const
                ).map((item) => (
                  <div key={item.stage}>
                    <p className="font-semibold text-slate-900">{item.stage}</p>
                    <p className="mt-0.5 text-slate-500">{item.note}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 font-mono text-xs text-slate-500">
                Indeed · JobStreet &amp; SEEK · LinkedIn · Greenhouse · Lever · Workday · Manual JD
              </p>
            </div>
          </div>
        </section>

        {/* =====================================================================
            DELIGHTFUL INTERACTIVE FEATURE SHOWCASE:
            VOICE-MATCHED INTERVIEW ANSWER COACH (Replaces Brand Kit)
           ===================================================================== */}
        <section
          id="voice-coach"
          className="border-t border-slate-200 bg-[#F7F8FA] py-16 lg:py-20"
        >
          <div className="mx-auto max-w-[1200px] px-6">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold text-[#0F2942]">
                  Interactive Preview · AI Voice-Matched Interview Coach
                </p>
                <h2
                  className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
                  style={{ textWrap: 'balance' }}
                >
                  Fixes your grammar without erasing how you naturally talk.
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Generic AI rewrites sound stiff and unnatural when spoken aloud in a real
                  interview. Provide a short sample of your natural sentence construction—
                  <strong className="font-semibold text-slate-900">snowlax.</strong> mirrors your
                  personal rhythm and pronunciation flow while cleaning up tense and grammar slips.
                </p>
              </div>

              {/* Interactive Cadence Selector */}
              <div
                role="group"
                aria-label="Preview voice cadence styles"
                className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/80 p-1 self-start lg:self-auto"
              >
                {VOICE_DEMO_SAMPLES.map((sample) => {
                  const active = sample.id === selectedVoiceDemo;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => setSelectedVoiceDemo(sample.id)}
                      aria-pressed={active}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white font-semibold text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {sample.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Side-by-Side Comparison Surface */}
            <div className="mt-8 grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-12 lg:p-8">
              <div className="flex flex-col justify-between border-b border-slate-200 pb-6 lg:col-span-5 lg:border-r lg:border-b-0 lg:pr-8 lg:pb-0">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Mic className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                    <span>Your Raw Spoken Draft (Natural Phrasing + Grammar Slips)</span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">
                    &ldquo;{activeDemo.roughDraft}&rdquo;
                  </p>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-3.5 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Detected Sentence Cadence: </span>
                  <span>{activeDemo.voiceRule}</span>
                </div>
              </div>

              <div className="flex flex-col justify-between lg:col-span-7 lg:pl-2">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>Tailored Answer (Your Exact Cadence, Clean Spoken Grammar)</span>
                  </div>
                  <p className="mt-3 font-display text-base font-medium leading-relaxed text-slate-900">
                    &ldquo;{activeDemo.tailoredOutput}&rdquo;
                  </p>
                </div>

                <div className="mt-5 flex flex-col justify-between gap-4 border-t border-slate-100 pt-3.5 sm:flex-row sm:items-center">
                  <p className="text-xs text-slate-600">{activeDemo.fixes}</p>

                  <button
                    type="button"
                    onClick={onOpenStandaloneCareerStudio}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] whitespace-nowrap shrink-0 self-start sm:self-auto"
                  >
                    <span>Try Live in Career Studio</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================================
            SELF-SERVE DEVICE CREDENTIALS (BRING YOUR OWN GOOGLE CLIENT ID)
           ===================================================================== */}
        <section id="device-setup" className="border-t border-slate-200 bg-white py-16">
          <div className="mx-auto max-w-[1200px] px-6">
            <OAuthOnboardingPanel
              savedCustomClientId={savedCustomClientId}
              onSaveCustomClientId={onSaveCustomClientId}
              onClearCustomClientId={onClearCustomClientId}
              onConnectWithClientId={onConnectWithCustomClientId}
              isSigningIn={isSigningIn}
            />
          </div>
        </section>

        {/* =====================================================================
            PERMISSIONS & LOCAL PRIVACY SAFEGUARDS
           ===================================================================== */}
        <section id="permissions" className="border-t border-slate-200 bg-[#F7F8FA] py-14">
          <div className="mx-auto max-w-[1200px] px-6">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <div className="flex items-center gap-2 text-[#0F2942]">
                  <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold">
                    Direct Device-to-Google Safeguards
                  </span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900">
                  Local ownership with explicit confirmation previews
                </h2>
              </div>

              <div className="space-y-4 text-sm leading-relaxed text-slate-600 lg:col-span-7">
                <p>
                  Signing in with your Client ID connects your device directly to Google APIs to
                  read recent Gmail threads, update labels, send confirmed replies, and check
                  availability or book interview events on your primary Google Calendar.
                </p>
                <p className="flex items-start gap-2">
                  <MailCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                  <span>
                    OAuth access tokens stay strictly in memory for your active session, AI resume
                    and voice coaching calls run statelessly without storing your documents, and
                    every email or calendar change requires explicit confirmation first.
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-slate-500">
          <SnowluxLogo
            variant="horizontal"
            theme="brand"
            markClassName="h-6 w-6"
            wordmarkClassName="text-base"
          />
          <span>snowlax. · Morning Triage &amp; AI Career Studio · Web &amp; Tauri v2 Ready</span>
        </div>
      </footer>
    </div>
  );
};
