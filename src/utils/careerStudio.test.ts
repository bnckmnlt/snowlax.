import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedCareerRoles,
  classifyRoleDiscipline,
  filterAndSortCareerRoles,
  isolateMorningTriageThreads,
} from './careerStudio';
import type { ManualCareerRole, PerRoleWorkspaceRecord } from '../types/career';
import type { TriagedThread } from '../types/inbox';

function makeStubThread(id: string, subject: string): TriagedThread {
  return {
    id,
    subject,
    snippet: subject,
    bucket: 'action',
    autoBucket: 'action',
    isManuallyMoved: false,
    triageReason: 'Direct email',
    urgencyScore: 5,
    isOverdueFollowUp: false,
    waitingHours: null,
    latestDateMs: 1700000000000,
    messageCount: 1,
    participants: [],
    primaryContact: { name: 'Sender', email: 'sender@example.com', raw: 'sender@example.com' },
    replyTarget: { name: 'Sender', email: 'sender@example.com', raw: 'sender@example.com' },
    isUnread: true,
    isStarred: false,
    isImportant: false,
    inInbox: true,
    labelIds: ['INBOX', 'UNREAD'],
    messages: [],
  };
}

test('classifyRoleDiscipline maps job titles accurately into specialized role tracks', () => {
  assert.equal(classifyRoleDiscipline('Senior Frontend Engineer (React)'), 'Frontend Engineering');
  assert.equal(classifyRoleDiscipline('Staff Product Designer, Core UX'), 'Product & Design');
  assert.equal(classifyRoleDiscipline('Applied AI / LLM Engineer'), 'Data, AI & ML');
  assert.equal(classifyRoleDiscipline('Tauri Desktop & Rust Engineer'), 'Mobile & Desktop');
  assert.equal(classifyRoleDiscipline('Distributed Systems Backend Developer'), 'Backend & Platform');
});

test('filterAndSortCareerRoles sorts by Role A-Z, Role Track, and searches custom notes', () => {
  const manualRoles: ManualCareerRole[] = [
    {
      id: 'manual:1',
      roleTitle: 'Staff Product Designer',
      companyName: 'Linear',
      portal: 'Manual',
      status: 'interview',
      jobDescriptionText: 'Design systems and desktop craft',
      createdAtMs: 1000,
      updatedAtMs: 2000,
    },
    {
      id: 'manual:2',
      roleTitle: 'AI Engineer',
      companyName: 'Vercel',
      portal: 'LinkedIn',
      status: 'submitted',
      jobDescriptionText: 'TypeScript SDK and streaming agents',
      createdAtMs: 1500,
      updatedAtMs: 3000,
    },
    {
      id: 'manual:3',
      roleTitle: 'Frontend Architect',
      companyName: 'Stripe',
      portal: 'Direct',
      status: 'viewed',
      jobDescriptionText: 'Checkout latency and accessibility',
      createdAtMs: 1200,
      updatedAtMs: 2500,
    },
  ];

  const recordsById: Record<string, PerRoleWorkspaceRecord> = {
    'manual:3': {
      notes: 'Recruiter mentioned compensation band $195k and system design round next Tuesday.',
      jobDescriptionSnippet: 'Checkout latency and accessibility',
      assessment: null,
      mockQuestions: [],
      updatedAtMs: 2600,
    },
  };

  const unified = buildUnifiedCareerRoles({
    gmailJobs: [],
    manualRoles,
    recordsById,
  });

  // 1. Sort by Role A-Z
  const byRoleAz = filterAndSortCareerRoles(unified, {
    status: 'all',
    portal: 'all',
    discipline: 'all',
    searchQuery: '',
    sortBy: 'role_az',
  });
  assert.deepEqual(
    byRoleAz.map((r) => r.roleTitle),
    ['AI Engineer', 'Frontend Architect', 'Staff Product Designer']
  );

  // 2. Sort by Role Discipline / Track
  const byTrack = filterAndSortCareerRoles(unified, {
    status: 'all',
    portal: 'all',
    discipline: 'all',
    searchQuery: '',
    sortBy: 'role_track',
  });
  assert.deepEqual(
    byTrack.map((r) => r.roleDiscipline),
    ['Data, AI & ML', 'Frontend Engineering', 'Product & Design']
  );

  // 3. Search inside user's custom application notes
  const byNoteSearch = filterAndSortCareerRoles(unified, {
    status: 'all',
    portal: 'all',
    discipline: 'all',
    searchQuery: '$195k',
    sortBy: 'recent',
  });
  assert.equal(byNoteSearch.length, 1);
  assert.equal(byNoteSearch[0].companyName, 'Stripe');
});

test('isolateMorningTriageThreads keeps career emails out of daily inbox triage when enabled', () => {
  const threads = [
    makeStubThread('t1', 'Q4 architecture sign-off needed?'),
    makeStubThread('t2', 'Indeed Application: Frontend Engineer - Acme'),
    makeStubThread('t3', 'Morning Brew Daily Digest'),
  ];
  const jobIds = new Set(['t2']);

  const isolated = isolateMorningTriageThreads(threads, jobIds, true);
  assert.deepEqual(
    isolated.map((t) => t.id),
    ['t1', 't3']
  );

  const combined = isolateMorningTriageThreads(threads, jobIds, false);
  assert.equal(combined.length, 3);
});

test('focused role fields (salaryRange, recruiterName, workModeLocation) index in search and feed structured AI context', async () => {
  const { formatStructuredRoleContext } = await import('./careerStudio');
  const manualRoles: ManualCareerRole[] = [
    {
      id: 'manual:focused-1',
      roleTitle: 'Staff Systems Engineer',
      companyName: 'Cloudflare',
      portal: 'Direct',
      status: 'interview',
      salaryRange: '$185k–$215k + RSU',
      recruiterName: 'Elena Rostova',
      recruiterEmail: 'elena@cloudflare.com',
      workModeLocation: 'Remote · Global',
      interviewStageFocus: 'Round 2: Distributed Systems',
      jobUrl: 'https://cloudflare.com/careers/systems',
      jobDescriptionText: 'Full job description covering Rust, Workers runtime, and edge networking.',
      createdAtMs: 2000,
      updatedAtMs: 3000,
    },
  ];

  const unified = buildUnifiedCareerRoles({
    gmailJobs: [],
    manualRoles,
    recordsById: {},
  });
  assert.equal(unified.length, 1);
  assert.equal(unified[0].salaryRange, '$185k–$215k + RSU');
  assert.equal(unified[0].recruiterName, 'Elena Rostova');
  assert.equal(unified[0].workModeLocation, 'Remote · Global');
  assert.match(unified[0].jobDescriptionSnippet, /Workers runtime/);

  // Search by recruiter name
  const byRecruiter = filterAndSortCareerRoles(unified, {
    status: 'all',
    portal: 'Direct',
    discipline: 'all',
    searchQuery: 'rostova',
    sortBy: 'interview_first',
  });
  assert.equal(byRecruiter.length, 1);

  // Structured AI context includes all focused fields cleanly separated from full JD
  const formatted = formatStructuredRoleContext(unified[0]);
  assert.match(formatted, /Compensation \/ Salary Band: \$185k–\$215k \+ RSU/);
  assert.match(formatted, /Recruiter \/ Hiring Contact: Elena Rostova · elena@cloudflare\.com/);
  assert.match(formatted, /Work Mode & Location: Remote · Global/);
  assert.match(formatted, /Current Interview Stage \/ Focus: Round 2: Distributed Systems/);

  // Editing one field in recordsById must preserve all other initial fields & whole JD
  const afterPartialEdit = buildUnifiedCareerRoles({
    gmailJobs: [],
    manualRoles,
    recordsById: {
      'manual:focused-1': {
        notes: 'Bring edge latency benchmarks.',
        interviewStageFocus: 'Final Architecture Review',
        assessment: null,
        mockQuestions: [],
        updatedAtMs: 4000,
      },
    },
  });
  assert.equal(afterPartialEdit[0].salaryRange, '$185k–$215k + RSU');
  assert.equal(afterPartialEdit[0].recruiterName, 'Elena Rostova');
  assert.equal(afterPartialEdit[0].workModeLocation, 'Remote · Global');
  assert.equal(afterPartialEdit[0].interviewStageFocus, 'Final Architecture Review');
  assert.match(afterPartialEdit[0].jobDescriptionSnippet, /Workers runtime/);
});

