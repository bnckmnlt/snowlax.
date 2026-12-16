import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReplyMimeMessage,
  decodeBase64Url,
  encodeBase64Url,
  extractMessageBody,
  formatRelativeTime,
  formatWaitingDuration,
  parseAddressList,
  parseEmailAddress,
  stripHtmlToText,
} from './gmailFormat';
import {
  classifyThread,
  computeTriageSummary,
  filterThreads,
  triageThreads,
} from './triage';
import type { RawGmailThread } from '../types/inbox';

const NOW = Date.parse('2026-12-15T16:00:00Z');
const USER_EMAIL = 'alex@studio.io';

function makeRawThread(
  id: string,
  messages: Array<{
    from: string;
    to: string;
    cc?: string;
    subject: string;
    body?: string;
    snippet?: string;
    hoursAgo: number;
    labelIds?: string[];
    extraHeaders?: Array<{ name: string; value: string }>;
  }>
): RawGmailThread {
  return {
    id,
    snippet: messages[messages.length - 1]?.snippet ?? '',
    messages: messages.map((m, idx) => ({
      id: `${id}-m${idx + 1}`,
      threadId: id,
      internalDate: String(NOW - m.hoursAgo * 3_600_000),
      snippet: m.snippet ?? m.body ?? '',
      labelIds: m.labelIds ?? ['INBOX'],
      payload: {
        mimeType: 'text/plain',
        headers: [
          { name: 'From', value: m.from },
          { name: 'To', value: m.to },
          ...(m.cc ? [{ name: 'Cc', value: m.cc }] : []),
          { name: 'Subject', value: m.subject },
          { name: 'Message-ID', value: `<msg-${id}-${idx + 1}@example.com>` },
          ...(m.extraHeaders ?? []),
        ],
        body: m.body ? { data: encodeBase64Url(m.body) } : undefined,
      },
    })),
  };
}

test('parseEmailAddress extracts display name and normalized email', () => {
  const a = parseEmailAddress('"Maya Lin" <Maya.Lin@Company.com>');
  assert.equal(a.name, 'Maya Lin');
  assert.equal(a.email, 'maya.lin@company.com');

  const b = parseEmailAddress('ops@vendor.org');
  assert.equal(b.name, 'ops');
  assert.equal(b.email, 'ops@vendor.org');
});

test('parseAddressList handles commas inside quoted names', () => {
  const list = parseAddressList('"Lin, Maya" <maya@co.com>, Jordan <jordan@co.com>');
  assert.equal(list.length, 2);
  assert.equal(list[0].email, 'maya@co.com');
  assert.equal(list[1].email, 'jordan@co.com');
});

test('base64url encode/decode roundtrips UTF-8 text accurately', () => {
  const original = 'Morning briefing — review Q4 budget €12,500 ✓';
  const encoded = encodeBase64Url(original);
  assert.equal(decodeBase64Url(encoded), original);
});

test('extractMessageBody prefers text/plain and strips HTML fallback safely', () => {
  const htmlOnly = extractMessageBody({
    mimeType: 'text/html',
    body: {
      data: encodeBase64Url(
        '<style>body{color:red}</style><p>Hello <b>Alex</b>,<br/>Please review &amp; approve.</p><script>alert(1)</script>'
      ),
    },
  });
  assert.equal(htmlOnly, 'Hello Alex,\nPlease review & approve.');
  assert.equal(stripHtmlToText('<div>Line 1</div><div>Line 2</div>'), 'Line 1\nLine 2');
});

test('buildReplyMimeMessage prefixes Re: once and includes threading headers', () => {
  const encoded = buildReplyMimeMessage({
    to: 'maya@co.com',
    subject: 'Q4 Launch Plan',
    body: 'Approved — moving ahead today.',
    inReplyTo: '<abc@co.com>',
    references: '<root@co.com>',
  });
  const decoded = decodeBase64Url(encoded);
  assert.match(decoded, /^To: maya@co\.com\r\n/m);
  assert.match(decoded, /^Subject: Re: Q4 Launch Plan\r\n/m);
  assert.match(decoded, /^In-Reply-To: <abc@co\.com>\r\n/m);
  assert.match(decoded, /^References: <root@co\.com> <abc@co\.com>\r\n/m);
  assert.match(decoded, /Approved — moving ahead today\.$/);

  const alreadyRe = decodeBase64Url(
    buildReplyMimeMessage({
      to: 'maya@co.com',
      subject: 'Re: Q4 Launch Plan',
      body: 'Thanks!',
    })
  );
  assert.match(alreadyRe, /^Subject: Re: Q4 Launch Plan\r\n/m);
});

test('classifyThread groups direct question from colleague into Action Needed', () => {
  const raw = makeRawThread('t-action', [
    {
      from: 'Priya Nair <priya@partner.com>',
      to: USER_EMAIL,
      subject: 'Contract signature needed by EOD',
      body: 'Hi Alex, can you please review and approve the revised MSA before 5pm?',
      hoursAgo: 3,
      labelIds: ['INBOX', 'UNREAD', 'IMPORTANT'],
    },
  ]);

  const result = classifyThread(raw, USER_EMAIL, { nowMs: NOW });
  assert.ok(result);
  assert.equal(result.bucket, 'action');
  assert.equal(result.isUnread, true);
  assert.ok(result.urgencyScore >= 80);
  assert.match(result.triageReason, /Direct to you/);
});

test('classifyThread groups thread where user sent last message into Waiting on Reply', () => {
  const raw = makeRawThread('t-waiting', [
    {
      from: 'Samira <samira@vendor.io>',
      to: USER_EMAIL,
      subject: 'Updated hardware quote',
      body: 'Sending the revised pricing sheet.',
      hoursAgo: 72,
      labelIds: ['INBOX'],
    },
    {
      from: `Alex <${USER_EMAIL}>`,
      to: 'Samira <samira@vendor.io>',
      subject: 'Re: Updated hardware quote',
      body: 'Thanks Samira — can you confirm lead time on 50 units?',
      hoursAgo: 54,
      labelIds: ['SENT'],
    },
  ]);

  const result = classifyThread(raw, USER_EMAIL, { nowMs: NOW });
  assert.ok(result);
  assert.equal(result.bucket, 'waiting');
  assert.equal(result.isOverdueFollowUp, true);
  assert.equal(result.primaryContact.email, 'samira@vendor.io');
  assert.match(result.triageReason, /Follow-up overdue/);
});

test('classifyThread groups newsletter with List-Unsubscribe into FYI Newsletters', () => {
  const raw = makeRawThread('t-fyi', [
    {
      from: 'Stratechery <digest@stratechery.com>',
      to: USER_EMAIL,
      subject: 'Weekly Systems Briefing',
      body: 'This week in semiconductor supply chains. Unsubscribe anytime.',
      hoursAgo: 2,
      labelIds: ['INBOX', 'UNREAD', 'CATEGORY_UPDATES'],
      extraHeaders: [{ name: 'List-Unsubscribe', value: '<mailto:unsub@stratechery.com>' }],
    },
  ]);

  const result = classifyThread(raw, USER_EMAIL, { nowMs: NOW });
  assert.ok(result);
  assert.equal(result.bucket, 'fyi');
  assert.equal(result.triageReason, 'Mailing list header detected');
});

test('classifyThread respects manual bucket overrides and preserves user replies', () => {
  const raw = makeRawThread('t-override', [
    {
      from: 'Weekly Digest <newsletter@industry.org>',
      to: USER_EMAIL,
      subject: 'Q4 Benchmark Report',
      body: 'View in browser or unsubscribe.',
      hoursAgo: 5,
      labelIds: ['INBOX'],
      extraHeaders: [{ name: 'List-Unsubscribe', value: '<https://industry.org/unsub>' }],
    },
  ]);

  const overridden = classifyThread(raw, USER_EMAIL, {
    nowMs: NOW,
    overrides: { 't-override': 'action' },
  });
  assert.ok(overridden);
  assert.equal(overridden.bucket, 'action');
  assert.equal(overridden.autoBucket, 'fyi');
  assert.equal(overridden.isManuallyMoved, true);
  assert.match(overridden.triageReason, /Moved manually/);
});

test('triageThreads with onlyActive excludes already-archived non-waiting threads but keeps sent Waiting threads', () => {
  const archivedHuman = makeRawThread('t-archived', [
    {
      from: 'Devon <devon@co.com>',
      to: USER_EMAIL,
      subject: 'Old resolved note',
      body: 'All set!',
      hoursAgo: 10,
      labelIds: ['CATEGORY_PERSONAL'], // No INBOX label
    },
  ]);

  const sentWaiting = makeRawThread('t-sent-only', [
    {
      from: USER_EMAIL,
      to: 'Jordan <jordan@client.com>',
      subject: 'Proposal follow-up',
      body: 'Checking in on the revised scope.',
      hoursAgo: 26,
      labelIds: ['SENT'], // Sent only, not in INBOX
    },
  ]);

  const inboxAction = makeRawThread('t-inbox', [
    {
      from: 'Elena <elena@co.com>',
      to: USER_EMAIL,
      subject: 'Need feedback on launch deck',
      body: 'Could you review slides 4-8?',
      hoursAgo: 1,
      labelIds: ['INBOX', 'UNREAD'],
    },
  ]);

  const active = triageThreads([archivedHuman, sentWaiting, inboxAction], USER_EMAIL, {
    nowMs: NOW,
    onlyActive: true,
  });

  assert.equal(active.length, 2);
  assert.deepEqual(
    active.map((t) => t.id).sort(),
    ['t-inbox', 't-sent-only']
  );

  const summary = computeTriageSummary(active, 3);
  assert.equal(summary.actionCount, 1);
  assert.equal(summary.waitingCount, 1);
  assert.equal(summary.fyiCount, 0);
  assert.equal(summary.clearedTodayCount, 3);

  const searchResults = filterThreads(active, [], 'all', 'proposal', false);
  assert.equal(searchResults.length, 1);
  assert.equal(searchResults[0].id, 't-sent-only');
});

test('relative time and waiting duration formatters produce crisp tabular strings', () => {
  assert.equal(formatRelativeTime(NOW - 15 * 60_000, NOW), '15m ago');
  assert.equal(formatRelativeTime(NOW - 4 * 3_600_000, NOW), '4h ago');
  assert.equal(formatRelativeTime(NOW - 30 * 3_600_000, NOW), 'Yesterday');
  assert.equal(formatWaitingDuration(0.5), 'under 1h');
  assert.equal(formatWaitingDuration(14), '14h');
  assert.equal(formatWaitingDuration(52), '2d 4h');
});
