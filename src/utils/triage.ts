import type {
  EmailAddress,
  ParsedMessage,
  QueueFilter,
  RawGmailMessage,
  RawGmailThread,
  TriageBucket,
  TriagedThread,
  TriageSummary,
} from '../types/inbox';
import {
  decodeHtmlEntities,
  extractMessageBodies,
  formatWaitingDuration,
  getHeader,
  parseAddressList,
  parseEmailAddress,
} from './gmailFormat';

const AUTOMATED_LOCAL_PART_RE =
  /^(no[-_.]?reply|donotreply|do[-_.]?not[-_.]?reply|newsletter|news|digest|updates?|notifications?|alerts?|mailer[-_.]?daemon|postmaster|automated|billing|receipts|marketing|promotions|announce|info|support-noreply|calendar-notification)$/i;

const NEWSLETTER_DOMAIN_RE =
  /(substack\.com|mailchimp\.com|beehiiv\.com|convertkit\.com|buttondown\.email|ghost\.io|sendgrid\.net|hubspotemail\.net|mktomail\.com|constantcontact\.com|medium\.com|linkedin\.com)$/i;

const FYI_CATEGORY_LABELS = new Set([
  'CATEGORY_PROMOTIONS',
  'CATEGORY_UPDATES',
  'CATEGORY_FORUMS',
  'CATEGORY_SOCIAL',
]);

const ACTION_CUE_PATTERNS: Array<{ re: RegExp; label: string; weight: number }> = [
  { re: /\b(asap|urgent|time[- ]sensitive|blocking|blocker)\b/i, label: 'Urgent cue', weight: 30 },
  { re: /\b(deadline|due today|by eod|end of day|by tomorrow|by friday|eow)\b/i, label: 'Deadline mentioned', weight: 25 },
  { re: /\b(please review|please approve|approval needed|sign off|can you confirm|please confirm)\b/i, label: 'Approval or review requested', weight: 22 },
  { re: /\b(can you|could you|would you|let me know|thoughts\?|feedback|rsvp|action required|next steps|follow up)\b/i, label: 'Follow-up requested', weight: 18 },
  { re: /\b(invoice|contract|agreement|proposal|schedule|meeting)\b/i, label: 'Decision or scheduling', weight: 10 },
];

const UNSUBSCRIBE_BODY_RE =
  /(unsubscribe|manage (your )?(email )?preferences|update (your )?subscription|view (this email )?in (your )?browser|opt[- ]?out)/i;

export const OVERDUE_WAITING_HOURS = 48;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isMessageFromUser(message: ParsedMessage, userEmail: string): boolean {
  const normalizedUser = normalizeEmail(userEmail);
  if (normalizedUser && normalizeEmail(message.from.email) === normalizedUser) {
    return true;
  }
  return message.isSent;
}

export function parseRawMessage(raw: RawGmailMessage): ParsedMessage {
  const headers = raw.payload?.headers ?? [];
  const from = parseEmailAddress(getHeader(headers, 'From'));
  const to = parseAddressList(getHeader(headers, 'To'));
  const cc = parseAddressList(getHeader(headers, 'Cc'));
  const replyToRaw = getHeader(headers, 'Reply-To');
  const replyTo = replyToRaw ? parseEmailAddress(replyToRaw) : null;
  const subject = getHeader(headers, 'Subject') || '(No subject)';
  const messageIdHeader = getHeader(headers, 'Message-ID');
  const referencesHeader = getHeader(headers, 'References');
  const dateHeader = getHeader(headers, 'Date');

  let dateMs = Number(raw.internalDate);
  if (!Number.isFinite(dateMs) || dateMs <= 0) {
    const parsed = Date.parse(dateHeader);
    dateMs = Number.isFinite(parsed) ? parsed : 0;
  }

  const labelIds = raw.labelIds ?? [];
  const { bodyText, bodyHtml, attachments } = extractMessageBodies(raw.payload);
  const snippet = decodeHtmlEntities(raw.snippet ?? '').trim() || bodyText.slice(0, 180);

  return {
    id: raw.id,
    threadId: raw.threadId,
    from,
    to,
    cc,
    replyTo,
    subject,
    messageIdHeader,
    referencesHeader,
    dateMs,
    snippet,
    bodyText,
    bodyHtml,
    attachments,
    labelIds,
    isUnread: labelIds.includes('UNREAD'),
    isSent: labelIds.includes('SENT'),
    isDraft: labelIds.includes('DRAFT'),
    hasListUnsubscribe: Boolean(getHeader(headers, 'List-Unsubscribe')),
    hasListId: Boolean(getHeader(headers, 'List-Id')),
    precedence: getHeader(headers, 'Precedence').toLowerCase(),
    autoSubmitted: getHeader(headers, 'Auto-Submitted').toLowerCase(),
  };
}

function detectNewsletterOrFyi(messages: ParsedMessage[], userParticipated: boolean): string | null {
  if (userParticipated) return null;

  const latest = messages[messages.length - 1];
  if (!latest) return null;

  if (latest.hasListUnsubscribe || latest.hasListId) {
    return 'Mailing list header detected';
  }

  if (/^(bulk|list|junk)$/i.test(latest.precedence)) {
    return 'Bulk newsletter precedence';
  }

  if (latest.autoSubmitted && latest.autoSubmitted !== 'no') {
    return 'Automated notification';
  }

  const fyiCategory = latest.labelIds.find((label) => FYI_CATEGORY_LABELS.has(label));
  if (fyiCategory) {
    const friendlyMap: Record<string, string> = {
      CATEGORY_PROMOTIONS: 'Promotions category',
      CATEGORY_UPDATES: 'Updates notification',
      CATEGORY_FORUMS: 'Forum digest',
      CATEGORY_SOCIAL: 'Social notification',
    };
    return friendlyMap[fyiCategory] ?? 'Automated feed';
  }

  const [localPart = '', domain = ''] = latest.from.email.split('@');
  if (AUTOMATED_LOCAL_PART_RE.test(localPart)) {
    return 'Automated sender address';
  }
  if (NEWSLETTER_DOMAIN_RE.test(domain)) {
    return 'Newsletter publication';
  }

  const combinedText = `${latest.snippet}\n${latest.bodyText.slice(-1500)}`;
  if (UNSUBSCRIBE_BODY_RE.test(combinedText)) {
    return 'Contains newsletter unsubscribe link';
  }

  return null;
}

function scoreActionNeeded(
  latest: ParsedMessage,
  userEmail: string,
  allLabels: Set<string>,
  nowMs: number
): { score: number; reason: string } {
  let score = 40;
  const reasons: string[] = [];
  const normalizedUser = normalizeEmail(userEmail);

  const isDirectTo =
    normalizedUser !== '' &&
    latest.to.some((recipient) => normalizeEmail(recipient.email) === normalizedUser);
  const isOnlyCc =
    !isDirectTo &&
    normalizedUser !== '' &&
    latest.cc.some((recipient) => normalizeEmail(recipient.email) === normalizedUser);

  if (isDirectTo) {
    score += 18;
    reasons.push('Direct to you');
  } else if (isOnlyCc) {
    score -= 10;
    reasons.push('CC’d thread');
  }

  const inspectionText = `${latest.subject}\n${latest.snippet}\n${latest.bodyText.slice(0, 1200)}`;

  for (const cue of ACTION_CUE_PATTERNS) {
    if (cue.re.test(inspectionText)) {
      score += cue.weight;
      reasons.push(cue.label);
      break;
    }
  }

  if (inspectionText.includes('?')) {
    score += 14;
    if (!reasons.some((r) => r.toLowerCase().includes('question') || r.toLowerCase().includes('follow-up'))) {
      reasons.push('Question asked');
    }
  }

  if (allLabels.has('STARRED')) {
    score += 15;
    reasons.push('Starred');
  }
  if (allLabels.has('IMPORTANT')) {
    score += 8;
  }
  if (latest.isUnread) {
    score += 10;
  }

  const ageHours = Math.max(0, (nowMs - latest.dateMs) / 3_600_000);
  if (ageHours >= 24) {
    score += Math.min(18, Math.floor(ageHours / 12) * 3);
  }

  const topReasons = reasons.slice(0, 2);
  if (topReasons.length === 0) {
    topReasons.push(latest.isUnread ? 'Unread conversation' : 'Needs response or review');
  }

  return {
    score,
    reason: topReasons.join(' · '),
  };
}

function collectParticipants(messages: ParsedMessage[], userEmail: string): EmailAddress[] {
  const normalizedUser = normalizeEmail(userEmail);
  const byEmail = new Map<string, EmailAddress>();

  for (const msg of messages) {
    const candidates = [msg.from, ...msg.to, ...msg.cc];
    for (const addr of candidates) {
      const key = normalizeEmail(addr.email) || addr.name.toLowerCase();
      if (!key) continue;
      if (normalizedUser && normalizeEmail(addr.email) === normalizedUser) continue;
      if (!byEmail.has(key)) {
        byEmail.set(key, addr);
      }
    }
  }

  return Array.from(byEmail.values());
}

export function classifyThread(
  rawThread: RawGmailThread,
  userEmail: string,
  options?: {
    overrides?: Record<string, TriageBucket>;
    nowMs?: number;
  }
): TriagedThread | null {
  const rawMessages = rawThread.messages ?? [];
  if (rawMessages.length === 0) return null;

  const nowMs = options?.nowMs ?? Date.now();
  const parsedMessages = rawMessages
    .map(parseRawMessage)
    .sort((a, b) => a.dateMs - b.dateMs);

  const nonDraftMessages = parsedMessages.filter((m) => !m.isDraft);
  const effectiveMessages = nonDraftMessages.length > 0 ? nonDraftMessages : parsedMessages;
  const latest = effectiveMessages[effectiveMessages.length - 1];
  const first = effectiveMessages[0];

  const allLabels = new Set<string>();
  for (const msg of parsedMessages) {
    for (const label of msg.labelIds) {
      allLabels.add(label);
    }
  }

  const normalizedUser = normalizeEmail(userEmail);
  const userParticipated = effectiveMessages.some((m) => isMessageFromUser(m, normalizedUser));
  const latestIsFromUser = isMessageFromUser(latest, normalizedUser);
  const externalRecipientsOnLatest = [...latest.to, ...latest.cc].filter(
    (addr) => !normalizedUser || normalizeEmail(addr.email) !== normalizedUser
  );

  let autoBucket: TriageBucket;
  let triageReason: string;
  let urgencyScore = 0;
  let waitingHours: number | null = null;
  let isOverdueFollowUp = false;

  const fyiReason = detectNewsletterOrFyi(effectiveMessages, userParticipated);

  if (fyiReason) {
    autoBucket = 'fyi';
    triageReason = fyiReason;
    urgencyScore = latest.isUnread ? 15 : 5;
  } else if (latestIsFromUser && externalRecipientsOnLatest.length > 0) {
    autoBucket = 'waiting';
    waitingHours = Math.max(0, (nowMs - latest.dateMs) / 3_600_000);
    isOverdueFollowUp = waitingHours >= OVERDUE_WAITING_HOURS;
    urgencyScore = isOverdueFollowUp ? 75 + Math.min(25, Math.floor(waitingHours / 24) * 4) : 45 + Math.floor(waitingHours);
    triageReason = isOverdueFollowUp
      ? `No reply for ${formatWaitingDuration(waitingHours)} · Follow-up overdue`
      : `You replied ${formatWaitingDuration(waitingHours)} ago · Awaiting response`;
  } else {
    autoBucket = 'action';
    const scored = scoreActionNeeded(latest, normalizedUser, allLabels, nowMs);
    urgencyScore = scored.score;
    triageReason = scored.reason;
  }

  const manualOverride = options?.overrides?.[rawThread.id];
  const bucket = manualOverride ?? autoBucket;
  const isManuallyMoved = Boolean(manualOverride && manualOverride !== autoBucket);

  if (isManuallyMoved) {
    triageReason = `Moved manually · ${triageReason}`;
  }

  const participants = collectParticipants(effectiveMessages, normalizedUser);
  const primaryContact = latestIsFromUser
    ? externalRecipientsOnLatest[0] ?? participants[0] ?? latest.from
    : latest.from;

  const lastExternalMessage = [...effectiveMessages]
    .reverse()
    .find((m) => !isMessageFromUser(m, normalizedUser));

  const replyTarget =
    lastExternalMessage?.replyTo ??
    lastExternalMessage?.from ??
    externalRecipientsOnLatest[0] ??
    primaryContact;

  return {
    id: rawThread.id,
    subject: first.subject || latest.subject || '(No subject)',
    snippet: latest.snippet || decodeHtmlEntities(rawThread.snippet ?? '').trim(),
    bucket,
    autoBucket,
    isManuallyMoved,
    triageReason,
    urgencyScore,
    isOverdueFollowUp,
    waitingHours,
    latestDateMs: latest.dateMs,
    messageCount: effectiveMessages.length,
    participants,
    primaryContact,
    replyTarget,
    isUnread: allLabels.has('UNREAD'),
    isStarred: allLabels.has('STARRED'),
    isImportant: allLabels.has('IMPORTANT'),
    inInbox: allLabels.has('INBOX'),
    labelIds: Array.from(allLabels),
    messages: effectiveMessages,
  };
}

export function sortThreadsForMorningTriage(threads: TriagedThread[]): TriagedThread[] {
  return [...threads].sort((a, b) => {
    if (a.bucket === 'action' && b.bucket === 'action') {
      if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
      return b.latestDateMs - a.latestDateMs;
    }
    if (a.bucket === 'waiting' && b.bucket === 'waiting') {
      if (a.isOverdueFollowUp !== b.isOverdueFollowUp) {
        return a.isOverdueFollowUp ? -1 : 1;
      }
      // Longest waiting first among overdue, otherwise most recent first
      if (a.isOverdueFollowUp && b.isOverdueFollowUp) {
        return a.latestDateMs - b.latestDateMs;
      }
      return b.latestDateMs - a.latestDateMs;
    }
    return b.latestDateMs - a.latestDateMs;
  });
}

export function isActiveTriageThread(
  thread: TriagedThread,
  dismissedWaitingIds?: ReadonlySet<string>
): boolean {
  if (thread.inInbox) return true;
  if (thread.bucket === 'waiting' && !dismissedWaitingIds?.has(thread.id)) {
    return true;
  }
  return false;
}

export function triageThreads(
  rawThreads: RawGmailThread[],
  userEmail: string,
  options?: {
    overrides?: Record<string, TriageBucket>;
    dismissedWaitingIds?: ReadonlySet<string>;
    onlyActive?: boolean;
    nowMs?: number;
  }
): TriagedThread[] {
  const triaged: TriagedThread[] = [];
  for (const raw of rawThreads) {
    const item = classifyThread(raw, userEmail, options);
    if (!item) continue;
    if (options?.onlyActive && !isActiveTriageThread(item, options.dismissedWaitingIds)) {
      continue;
    }
    triaged.push(item);
  }
  return sortThreadsForMorningTriage(triaged);
}

export function computeTriageSummary(
  activeThreads: TriagedThread[],
  clearedTodayCount: number
): TriageSummary {
  let actionCount = 0;
  let actionUnreadCount = 0;
  let waitingCount = 0;
  let waitingOverdueCount = 0;
  let fyiCount = 0;
  let fyiUnreadCount = 0;

  for (const t of activeThreads) {
    if (t.bucket === 'action') {
      actionCount += 1;
      if (t.isUnread) actionUnreadCount += 1;
    } else if (t.bucket === 'waiting') {
      waitingCount += 1;
      if (t.isOverdueFollowUp) waitingOverdueCount += 1;
    } else {
      fyiCount += 1;
      if (t.isUnread) fyiUnreadCount += 1;
    }
  }

  return {
    actionCount,
    actionUnreadCount,
    waitingCount,
    waitingOverdueCount,
    fyiCount,
    fyiUnreadCount,
    totalActiveCount: activeThreads.length,
    clearedTodayCount,
  };
}

export function filterThreads(
  threads: TriagedThread[],
  clearedThreads: TriagedThread[],
  activeQueue: QueueFilter,
  searchQuery: string,
  unreadOnly: boolean
): TriagedThread[] {
  const source = activeQueue === 'cleared' ? clearedThreads : threads;
  const query = searchQuery.trim().toLowerCase();

  return source.filter((thread) => {
    if (activeQueue !== 'all' && activeQueue !== 'cleared' && thread.bucket !== activeQueue) {
      return false;
    }
    if (unreadOnly && !thread.isUnread) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      thread.subject,
      thread.snippet,
      thread.primaryContact.name,
      thread.primaryContact.email,
      thread.triageReason,
      ...thread.participants.map((p) => `${p.name} ${p.email}`),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function getQuickReplyTemplates(bucket: TriageBucket): Array<{ label: string; body: string }> {
  if (bucket === 'waiting') {
    return [
      {
        label: 'Gentle follow-up',
        body: 'Hi there — checking back in on this thread when you have a moment. Let me know if you need anything else from my side.',
      },
      {
        label: 'Confirm timeline',
        body: 'Following up briefly here to confirm whether this is still on track for this week.',
      },
      {
        label: 'Close loop',
        body: 'Circling back one last time on this — happy to close this out if priorities have shifted.',
      },
    ];
  }

  return [
    {
      label: 'Acknowledge & EOD',
      body: 'Thanks for sending this over. I am reviewing it now and will get back to you by end of day.',
    },
    {
      label: 'Approve',
      body: 'Looks good on my end — approved to move forward.',
    },
    {
      label: 'Quick call',
      body: 'Thanks for flagging this. Could we take 10 minutes tomorrow morning to align on next steps?',
    },
  ];
}
