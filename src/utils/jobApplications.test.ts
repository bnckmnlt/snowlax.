import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeBase64Url } from './gmailFormat';
import { classifyThread } from './triage';
import {
  classifyJobApplication,
  extractInterviewSchedule,
  extractJobApplications,
  findConflictingCalendarEvents,
  sortAndFilterJobApplications,
} from './jobApplications';
import type { CalendarEventItem, RawGmailThread, TriagedThread } from '../types/inbox';

const NOW = Date.parse('2026-12-15T16:00:00Z');
const USER_EMAIL = 'alex@studio.io';

function buildTriagedThread(
  id: string,
  from: string,
  subject: string,
  body: string,
  hoursAgo = 4
): TriagedThread {
  const raw: RawGmailThread = {
    id,
    snippet: body.slice(0, 120),
    messages: [
      {
        id: `${id}-m1`,
        threadId: id,
        internalDate: String(NOW - hoursAgo * 3_600_000),
        snippet: body.slice(0, 120),
        labelIds: ['INBOX', 'UNREAD'],
        payload: {
          mimeType: 'text/plain',
          headers: [
            { name: 'From', value: from },
            { name: 'To', value: USER_EMAIL },
            { name: 'Subject', value: subject },
          ],
          body: { data: encodeBase64Url(body) },
        },
      },
    ],
  };
  const triaged = classifyThread(raw, USER_EMAIL, { nowMs: NOW });
  assert.ok(triaged);
  return triaged;
}

test('classifies Indeed application confirmation as Submitted and extracts role + company', () => {
  const thread = buildTriagedThread(
    'job-indeed',
    'Indeed Apply <indeedapply@indeed.com>',
    'Indeed Application: Senior Frontend Engineer - Stripe',
    'Your application has been submitted to Stripe. Good luck!'
  );

  const item = classifyJobApplication(thread, { nowMs: NOW });
  assert.ok(item);
  assert.equal(item.portal, 'Indeed');
  assert.equal(item.status, 'submitted');
  assert.equal(item.roleTitle, 'Senior Frontend Engineer');
  assert.equal(item.companyName, 'Stripe');
});

test('classifies JobStreet viewed notification as Viewed and extracts role + company from body', () => {
  const thread = buildTriagedThread(
    'job-jobstreet',
    'JobStreet <no-reply@jobstreet.com.sg>',
    'Your application was viewed by the employer',
    'Good news! Your application for Product Manager at Grab Holdings has been viewed by the hiring team.'
  );

  const item = classifyJobApplication(thread, { nowMs: NOW });
  assert.ok(item);
  assert.equal(item.portal, 'JobStreet');
  assert.equal(item.status, 'viewed');
  assert.equal(item.roleTitle, 'Product Manager');
  assert.equal(item.companyName, 'Grab Holdings');
});

test('classifies LinkedIn rejection accurately without false interview detection', () => {
  const thread = buildTriagedThread(
    'job-linkedin-rej',
    'LinkedIn <jobs-noreply@linkedin.com>',
    'Your application to Staff Design Engineer at Linear',
    'Thank you for your interest in Linear. Unfortunately, we will not be moving forward with your candidacy at this time.'
  );

  const item = classifyJobApplication(thread, { nowMs: NOW });
  assert.ok(item);
  assert.equal(item.portal, 'LinkedIn');
  assert.equal(item.status, 'rejected');
  assert.equal(item.roleTitle, 'Staff Design Engineer');
  assert.equal(item.companyName, 'Linear');
  assert.equal(item.interview, null);
});

test('detects interview email and extracts proposed date, 24h start time, duration, and Meet link', () => {
  const thread = buildTriagedThread(
    'job-interview',
    'Sarah Chen <sarah@vercel.com>',
    'Interview Invitation: Staff Systems Engineer at Vercel',
    'Hi Alex, we would love to invite you to an interview! Let us schedule a 45-minute technical interview on Dec 18, 2026 at 2:30 PM. You can join via https://meet.google.com/abc-defg-hij.'
  );

  const item = classifyJobApplication(thread, { nowMs: NOW });
  assert.ok(item);
  assert.equal(item.status, 'interview');
  assert.equal(item.companyName, 'Vercel');
  assert.ok(item.interview);
  assert.equal(item.interview.dateIso, '2026-12-18');
  assert.equal(item.interview.startTime24, '14:30');
  assert.equal(item.interview.durationMinutes, 45);
  assert.equal(item.interview.meetingLink, 'https://meet.google.com/abc-defg-hij');
  assert.equal(item.interview.hasExplicitDateTime, true);

  // Direct standalone schedule extraction also works on regular inbox threads
  const directSlot = extractInterviewSchedule(thread, 'Staff Systems Engineer', 'Vercel', NOW);
  assert.ok(directSlot);
  assert.equal(directSlot.startTime24, '14:30');
});

test('excludes generic job alert digests from job applications tracker', () => {
  const alertThread = buildTriagedThread(
    'job-alert-digest',
    'LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>',
    '18 new jobs for you matching Frontend Engineer',
    'View recommended jobs matching your job alert preferences. Unsubscribe anytime.'
  );

  const item = classifyJobApplication(alertThread, { nowMs: NOW });
  assert.equal(item, null);
});

test('sorts and filters job applications by status, portal, and lifecycle stage', () => {
  const t1 = buildTriagedThread(
    'j1',
    'Indeed <indeedapply@indeed.com>',
    'Indeed Application: Frontend Engineer - Acme',
    'Your application was submitted.',
    2
  );
  const t2 = buildTriagedThread(
    'j2',
    'JobStreet <noreply@jobstreet.com>',
    'Application for Data Analyst at Shopee',
    'Your application was viewed by the employer.',
    6
  );
  const t3 = buildTriagedThread(
    'j3',
    'Recruiting <talent@figma.com>',
    'Interview Invitation: Design Engineer at Figma',
    'Can we schedule a 30-minute phone screen on Dec 19, 2026 at 11:00 AM?',
    12
  );

  const apps = extractJobApplications([t1, t2, t3], { nowMs: NOW });
  assert.equal(apps.length, 3);

  const byStage = sortAndFilterJobApplications(apps, {
    status: 'all',
    portal: 'all',
    searchQuery: '',
    sortBy: 'stage',
  });
  assert.deepEqual(
    byStage.map((a) => a.status),
    ['interview', 'viewed', 'submitted']
  );

  const onlyJobStreet = sortAndFilterJobApplications(apps, {
    status: 'all',
    portal: 'JobStreet',
    searchQuery: '',
    sortBy: 'recent',
  });
  assert.equal(onlyJobStreet.length, 1);
  assert.equal(onlyJobStreet[0].portal, 'JobStreet');
});

test('findConflictingCalendarEvents flags overlapping timed events and ignores non-overlapping or all-day events', () => {
  const slotStart = new Date(2026, 11, 18, 14, 30, 0); // local 14:30
  const overlapStart = new Date(slotStart.getTime() + 15 * 60_000).toISOString();
  const overlapEnd = new Date(slotStart.getTime() + 60 * 60_000).toISOString();
  const earlierStart = new Date(slotStart.getTime() - 120 * 60_000).toISOString();
  const earlierEnd = new Date(slotStart.getTime() - 60 * 60_000).toISOString();

  const events: CalendarEventItem[] = [
    {
      id: 'ev-overlap',
      summary: 'Design Sync',
      startIso: overlapStart,
      endIso: overlapEnd,
      isAllDay: false,
    },
    {
      id: 'ev-earlier',
      summary: 'Morning Standup',
      startIso: earlierStart,
      endIso: earlierEnd,
      isAllDay: false,
    },
    {
      id: 'ev-allday',
      summary: 'Focus Friday',
      startIso: '2026-12-18',
      endIso: '2026-12-19',
      isAllDay: true,
    },
  ];

  const conflicts = findConflictingCalendarEvents('2026-12-18', '14:30', 45, events);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].id, 'ev-overlap');
});

test('detects direct company interview email sent without any job portal, extracts recruiter contact and 24h numeric date/time', () => {
  const directThread = buildTriagedThread(
    'direct-company-interview',
    'Elena Rostova <elena@acmecorp.io>',
    'Next steps — Product Engineer',
    'Hi Alex, we reviewed your resume and would like to invite you for a 45-minute technical interview on 12/18/2026 at 14:00. Join via https://meet.google.com/xyz-abcd-efg.'
  );

  const item = classifyJobApplication(directThread, { nowMs: NOW });
  assert.ok(item, 'Direct company interview email must be detected without job portal headers');
  assert.equal(item.portal, 'Direct');
  assert.equal(item.status, 'interview');
  assert.equal(item.companyName, 'Acmecorp');
  assert.equal(item.roleTitle, 'Product Engineer');
  assert.equal(item.detectedRecruiterName, 'Elena Rostova');
  assert.equal(item.detectedRecruiterEmail, 'elena@acmecorp.io');
  assert.ok(item.interview);
  assert.equal(item.interview.dateIso, '2026-12-18');
  assert.equal(item.interview.startTime24, '14:00');
  assert.equal(item.interview.meetingLink, 'https://meet.google.com/xyz-abcd-efg');
});

test('detects direct company HR submission confirmation from careers@ domain and excludes newsletters or internal standups', () => {
  const hrConfirm = buildTriagedThread(
    'direct-hr-confirm',
    'NovaLabs Careers <careers@novalabs.com>',
    'Thank you for applying',
    'Hi Alex, we received your resume for our Backend Engineer position and our hiring team is reviewing your candidacy.'
  );

  const classifiedHr = classifyJobApplication(hrConfirm, { nowMs: NOW });
  assert.ok(classifiedHr);
  assert.equal(classifiedHr.portal, 'Direct');
  assert.equal(classifiedHr.status, 'submitted');
  assert.equal(classifiedHr.companyName, 'NovaLabs');
  assert.equal(classifiedHr.roleTitle, 'Backend Engineer');

  // Internal standup must NOT be misclassified as a job interview
  const standup = buildTriagedThread(
    'internal-standup',
    'Teammate <teammate@studio.io>',
    'Weekly Standup & Sprint Sync',
    'Join our weekly standup at 10:00 AM via https://meet.google.com/aaa-bbbb-ccc.'
  );
  assert.equal(classifyJobApplication(standup, { nowMs: NOW }), null);

  // Informal founder ping promoted via 1-click Track in Career Studio override
  const founderPing = buildTriagedThread(
    'founder-ping',
    'Marcus Vance <marcus@raycast.com>',
    'Loved your open-source work — quick chat?',
    'Hey Alex, saw your Tauri v2 repo on GitHub. Free to talk Thursday afternoon?'
  );
  const promoted = extractJobApplications([founderPing], {
    nowMs: NOW,
    statusOverrides: { 'founder-ping': 'interview' },
  });
  assert.equal(promoted.length, 1);
  assert.equal(promoted[0].status, 'interview');
  assert.equal(promoted[0].companyName, 'Raycast');
  assert.equal(promoted[0].detectedRecruiterEmail, 'marcus@raycast.com');
});

