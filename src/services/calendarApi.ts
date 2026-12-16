import type { CalendarEventItem } from '../types/inbox';
import { classifyGoogleApi403Error } from '../utils/authScopes';
import { buildSlotDateRange } from '../utils/jobApplications';

const CALENDAR_BASE = 'https://www.googleapis.com/calendar/v3';

export class CalendarApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CalendarApiError';
    this.status = status;
  }
}

interface RawGoogleCalendarEvent {
  id: string;
  summary?: string;
  htmlLink?: string;
  hangoutLink?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

async function calendarFetch<T>(
  accessToken: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${CALENDAR_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new CalendarApiError('Your Google session expired. Please sign in again.', 401);
  }

  if (res.status === 403) {
    let errJson: unknown = null;
    try {
      errJson = await res.json();
    } catch {
      // non-JSON 403
    }
    const classified = classifyGoogleApi403Error(errJson, 'Google Calendar');
    throw new CalendarApiError(classified.userMessage, 403);
  }

  if (!res.ok) {
    let detail = `Google Calendar request failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        detail = errJson.error.message;
      }
    } catch {
      // keep default detail
    }
    throw new CalendarApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export async function fetchCalendarEventsForDay(
  accessToken: string,
  dateIso: string
): Promise<CalendarEventItem[]> {
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return [];

  const dayStart = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 0, 0, 0, 0);
  const dayEnd = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59, 59, 999);

  const params = new URLSearchParams({
    timeMin: dayStart.toISOString(),
    timeMax: dayEnd.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
  });

  const data = await calendarFetch<{ items?: RawGoogleCalendarEvent[] }>(
    accessToken,
    `/calendars/primary/events?${params.toString()}`
  );

  return (data.items ?? []).map((item) => {
    const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);
    return {
      id: item.id,
      summary: item.summary?.trim() || '(Busy)',
      startIso: item.start?.dateTime ?? item.start?.date ?? '',
      endIso: item.end?.dateTime ?? item.end?.date ?? '',
      htmlLink: item.htmlLink,
      hangoutLink: item.hangoutLink,
      location: item.location,
      isAllDay,
    };
  });
}

export interface CreateInterviewEventInput {
  summary: string;
  dateIso: string;
  startTime24: string;
  durationMinutes: number;
  locationOrLink?: string;
  description?: string;
}

export async function createInterviewCalendarEvent(
  accessToken: string,
  input: CreateInterviewEventInput
): Promise<CalendarEventItem> {
  const range = buildSlotDateRange(input.dateIso, input.startTime24, input.durationMinutes);
  if (!range) {
    throw new Error('Please enter a valid interview date and start time.');
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const created = await calendarFetch<RawGoogleCalendarEvent>(
    accessToken,
    '/calendars/primary/events',
    {
      method: 'POST',
      body: JSON.stringify({
        summary: input.summary.trim(),
        location: input.locationOrLink?.trim() || undefined,
        description: input.description?.trim() || undefined,
        start: {
          dateTime: range.start.toISOString(),
          timeZone,
        },
        end: {
          dateTime: range.end.toISOString(),
          timeZone,
        },
      }),
    }
  );

  return {
    id: created.id,
    summary: created.summary?.trim() || input.summary.trim(),
    startIso: created.start?.dateTime ?? range.start.toISOString(),
    endIso: created.end?.dateTime ?? range.end.toISOString(),
    htmlLink: created.htmlLink,
    hangoutLink: created.hangoutLink,
    location: created.location,
    isAllDay: false,
  };
}
