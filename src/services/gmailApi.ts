import type { RawGmailThread, TimeWindowDays } from '../types/inbox';
import {
  type GoogleApi403Kind,
  classifyGoogleApi403Error,
} from '../utils/authScopes';
import { buildReplyMimeMessage } from '../utils/gmailFormat';

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export class GmailApiError extends Error {
  status: number;
  code: GoogleApi403Kind | 'expired' | 'http_error';
  projectNumber?: string;

  constructor(
    message: string,
    status: number,
    code: GoogleApi403Kind | 'expired' | 'http_error' = 'http_error',
    projectNumber?: string
  ) {
    super(message);
    this.name = 'GmailApiError';
    this.status = status;
    this.code = code;
    this.projectNumber = projectNumber;
  }
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  init?: RequestInit,
  attempt = 0
): Promise<T> {
  const res = await fetch(`${GMAIL_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new GmailApiError('Your Gmail session expired. Please sign in again.', 401, 'expired');
  }

  if (res.status === 429 && attempt < 3) {
    const delay = 450 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
    await sleepMs(delay);
    return gmailFetch<T>(accessToken, path, init, attempt + 1);
  }

  if (res.status === 403) {
    let errJson: unknown = null;
    try {
      errJson = await res.json();
    } catch {
      // non-JSON 403 response
    }
    const classified = classifyGoogleApi403Error(errJson, 'Gmail');
    if (classified.retryable && attempt < 3) {
      const delay = 500 * Math.pow(2, attempt) + Math.floor(Math.random() * 180);
      await sleepMs(delay);
      return gmailFetch<T>(accessToken, path, init, attempt + 1);
    }
    throw new GmailApiError(
      classified.userMessage,
      403,
      classified.kind,
      classified.projectNumber
    );
  }

  if (!res.ok) {
    let detail = `Gmail request failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // keep default detail
    }
    throw new GmailApiError(detail, res.status, 'http_error');
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export interface GmailProfile {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

export async function fetchGmailProfile(accessToken: string): Promise<GmailProfile> {
  return gmailFetch<GmailProfile>(accessToken, '/profile');
}

async function fetchThreadPayloadsByIds(
  accessToken: string,
  ids: string[]
): Promise<RawGmailThread[]> {
  if (ids.length === 0) return [];
  const results: RawGmailThread[] = [];
  // Keep concurrency at 5 so parallel threads.get calls stay well below Gmail's 250-units/sec per-user burst cap
  const batchSize = 5;

  for (let i = 0; i < ids.length; i += batchSize) {
    const slice = ids.slice(i, i + batchSize);
    const settled = await Promise.all(
      slice.map((id) =>
        gmailFetch<RawGmailThread>(accessToken, `/threads/${encodeURIComponent(id)}?format=full`)
      )
    );
    results.push(...settled);
  }

  return results;
}

export async function fetchRecentThreads(
  accessToken: string,
  days: TimeWindowDays,
  maxResults = 40
): Promise<RawGmailThread[]> {
  const query = encodeURIComponent(`(in:inbox OR in:sent) newer_than:${days}d -in:trash -in:spam`);
  const listData = await gmailFetch<{ threads?: Array<{ id: string }> }>(
    accessToken,
    `/threads?q=${query}&maxResults=${maxResults}`
  );

  const ids = (listData.threads ?? []).map((ref) => ref.id);
  return fetchThreadPayloadsByIds(accessToken, ids);
}

export async function fetchJobRelatedThreads(
  accessToken: string,
  alreadyLoadedIds: ReadonlySet<string>,
  days = 45,
  maxResults = 40
): Promise<RawGmailThread[]> {
  // Captures job portals, modern ATS platforms, recruiting senders, AND direct company interview/application emails
  const rawQuery = [
    '(',
    'from:indeed OR from:jobstreet OR from:seek OR from:linkedin OR from:greenhouse OR from:lever OR from:myworkday OR from:glassdoor',
    'OR from:ashbyhq OR from:smartrecruiters OR from:workable OR from:bamboohr OR from:teamtailor OR from:breezy OR from:recruitee OR from:icims OR from:jobvite',
    'OR from:careers OR from:recruiting OR from:recruitment OR from:talent OR from:hiring OR from:hr@ OR from:jobs@',
    'OR interview OR "phone screen" OR "technical screen" OR "technical assessment" OR "coding challenge" OR "take-home"',
    'OR "your application" OR "thank you for applying" OR "thanks for applying" OR "application received" OR "offer letter" OR "talent acquisition" OR "hiring team" OR "hiring manager" OR candidacy',
    ')',
    `newer_than:${days}d -in:trash -in:spam`,
  ].join(' ');
  const query = encodeURIComponent(rawQuery);
  const listData = await gmailFetch<{ threads?: Array<{ id: string }> }>(
    accessToken,
    `/threads?q=${query}&maxResults=${maxResults}`
  );

  const missingIds = (listData.threads ?? [])
    .map((ref) => ref.id)
    .filter((id) => !alreadyLoadedIds.has(id));

  return fetchThreadPayloadsByIds(accessToken, missingIds);
}

export async function modifyThreadLabels(
  accessToken: string,
  threadId: string,
  addLabelIds: string[],
  removeLabelIds: string[]
): Promise<void> {
  await gmailFetch(accessToken, `/threads/${encodeURIComponent(threadId)}/modify`, {
    method: 'POST',
    body: JSON.stringify({
      addLabelIds,
      removeLabelIds,
    }),
  });
}

export async function archiveThreads(accessToken: string, threadIds: string[]): Promise<void> {
  for (const id of threadIds) {
    await modifyThreadLabels(accessToken, id, [], ['INBOX']);
  }
}

export async function setThreadsReadState(
  accessToken: string,
  threadIds: string[],
  markRead: boolean
): Promise<void> {
  for (const id of threadIds) {
    await modifyThreadLabels(
      accessToken,
      id,
      markRead ? [] : ['UNREAD'],
      markRead ? ['UNREAD'] : []
    );
  }
}

export async function setThreadStarred(
  accessToken: string,
  threadId: string,
  starred: boolean
): Promise<void> {
  await modifyThreadLabels(
    accessToken,
    threadId,
    starred ? ['STARRED'] : [],
    starred ? [] : ['STARRED']
  );
}

export async function trashThreads(accessToken: string, threadIds: string[]): Promise<void> {
  for (const id of threadIds) {
    await gmailFetch(accessToken, `/threads/${encodeURIComponent(id)}/trash`, {
      method: 'POST',
    });
  }
}

export async function sendThreadReply(
  accessToken: string,
  params: {
    threadId: string;
    to: string;
    subject: string;
    body: string;
    inReplyTo?: string;
    references?: string;
  }
): Promise<void> {
  const raw = buildReplyMimeMessage({
    to: params.to,
    subject: params.subject,
    body: params.body,
    inReplyTo: params.inReplyTo,
    references: params.references,
  });

  await gmailFetch(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify({
      raw,
      threadId: params.threadId,
    }),
  });
}
