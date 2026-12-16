import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type { CalendarEventItem, DetectedInterviewSlot } from '../types/inbox';
import {
  CalendarApiError,
  type CreateInterviewEventInput,
  fetchCalendarEventsForDay,
} from '../services/calendarApi';
import { findConflictingCalendarEvents } from '../utils/jobApplications';
import { sanitizeSafeUrl } from '../utils/emailHtmlSanitizer';

interface InterviewSchedulerCardProps {
  threadId: string;
  token: string;
  slot: DetectedInterviewSlot;
  scheduledEvent: CalendarEventItem | null;
  onAuthExpired: (reason: string) => void;
  onEnableCalendarPermission?: () => void;
  onRequestSchedule: (threadId: string, input: CreateInterviewEventInput) => void;
}

function formatEventWindow(ev: CalendarEventItem): string {
  if (ev.isAllDay) return 'All day';
  const start = new Date(ev.startIso);
  const end = new Date(ev.endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const fmt = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export const InterviewSchedulerCard: React.FC<InterviewSchedulerCardProps> = ({
  threadId,
  token,
  slot,
  scheduledEvent,
  onAuthExpired,
  onEnableCalendarPermission,
  onRequestSchedule,
}) => {
  const [summary, setSummary] = useState(slot.suggestedTitle);
  const [dateIso, setDateIso] = useState(slot.dateIso);
  const [startTime24, setStartTime24] = useState(slot.startTime24);
  const [durationMinutes, setDurationMinutes] = useState(slot.durationMinutes);
  const [locationOrLink, setLocationOrLink] = useState(slot.meetingLink);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [dayEvents, setDayEvents] = useState<CalendarEventItem[]>([]);
  const [isLoadingCalendar, setIsLoadingCalendar] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [needsCalendarConsent, setNeedsCalendarConsent] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Sync form defaults when switching threads
  useEffect(() => {
    setSummary(slot.suggestedTitle);
    setDateIso(slot.dateIso);
    setStartTime24(slot.startTime24);
    setDurationMinutes(slot.durationMinutes);
    setLocationOrLink(slot.meetingLink);
    setValidationError(null);
  }, [
    threadId,
    slot.suggestedTitle,
    slot.dateIso,
    slot.startTime24,
    slot.durationMinutes,
    slot.meetingLink,
  ]);

  // Fetch live Google Calendar availability for the selected date
  useEffect(() => {
    if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return;
    let cancelled = false;

    const loadDay = async () => {
      setIsLoadingCalendar(true);
      setCalendarError(null);
      setNeedsCalendarConsent(false);
      try {
        const events = await fetchCalendarEventsForDay(token, dateIso);
        if (!cancelled) {
          setDayEvents(events);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof CalendarApiError && err.status === 401) {
          onAuthExpired(err.message);
          return;
        }
        if (err instanceof CalendarApiError && err.status === 403) {
          setNeedsCalendarConsent(true);
        }
        setCalendarError(
          err instanceof Error
            ? err.message
            : 'Unable to check Google Calendar availability for this date.'
        );
      } finally {
        if (!cancelled) {
          setIsLoadingCalendar(false);
        }
      }
    };

    loadDay();
    return () => {
      cancelled = true;
    };
  }, [token, dateIso, reloadNonce, scheduledEvent?.id, onAuthExpired]);

  const conflicts = useMemo(
    () => findConflictingCalendarEvents(dateIso, startTime24, durationMinutes, dayEvents),
    [dateIso, startTime24, durationMinutes, dayEvents]
  );

  const handleScheduleClick = () => {
    if (!summary.trim()) {
      setValidationError('Enter a calendar event title before scheduling.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso) || !/^\d{2}:\d{2}$/.test(startTime24)) {
      setValidationError('Select a valid interview date and start time.');
      return;
    }
    setValidationError(null);
    onRequestSchedule(threadId, {
      summary: summary.trim(),
      dateIso,
      startTime24,
      durationMinutes,
      locationOrLink: locationOrLink.trim(),
      description: `Scheduled from Gmail thread via snowlax.${
        locationOrLink.trim() ? `\nMeeting link: ${locationOrLink.trim()}` : ''
      }`,
    });
  };

  return (
    <div className="mb-5 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-start gap-2.5">
          <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Possible Interview Schedule · Google Calendar
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{slot.matchedText}</p>
          </div>
        </div>

        {(() => {
          const safeCalendarLink = scheduledEvent?.htmlLink
            ? sanitizeSafeUrl(scheduledEvent.htmlLink, false)
            : null;
          if (!safeCalendarLink) return null;
          return (
            <a
              href={safeCalendarLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline whitespace-nowrap shrink-0"
            >
              <CalendarCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Added · Open in Calendar</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          );
        })()}
      </div>

      {/* Editable Schedule Fields */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="sm:col-span-7">
          <label
            htmlFor={`cal-title-${threadId}`}
            className="block text-xs font-medium text-slate-600"
          >
            Event Title
          </label>
          <input
            id={`cal-title-${threadId}`}
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="sm:col-span-5">
          <label
            htmlFor={`cal-link-${threadId}`}
            className="block text-xs font-medium text-slate-600"
          >
            Meeting Link or Location
          </label>
          <input
            id={`cal-link-${threadId}`}
            type="text"
            value={locationOrLink}
            onChange={(e) => setLocationOrLink(e.target.value)}
            placeholder="Google Meet, Zoom, or office address"
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor={`cal-date-${threadId}`}
            className="block text-xs font-medium text-slate-600"
          >
            Date
          </label>
          <input
            id={`cal-date-${threadId}`}
            type="date"
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor={`cal-time-${threadId}`}
            className="block text-xs font-medium text-slate-600"
          >
            Start Time
          </label>
          <input
            id={`cal-time-${threadId}`}
            type="time"
            value={startTime24}
            onChange={(e) => setStartTime24(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor={`cal-duration-${threadId}`}
            className="block text-xs font-medium text-slate-600"
          >
            Duration
          </label>
          <select
            id={`cal-duration-${threadId}`}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number(e.target.value))}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
          >
            <option value={30}>30 minutes</option>
            <option value={45}>45 minutes</option>
            <option value={60}>60 minutes</option>
            <option value={90}>90 minutes</option>
          </select>
        </div>
      </div>

      {/* Live Google Calendar Day Availability & Conflict Status */}
      <div className="mt-3.5 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {isLoadingCalendar ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Checking your Google Calendar for {dateIso}...</span>
            </div>
          ) : calendarError ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{calendarError}</span>
              {needsCalendarConsent && onEnableCalendarPermission && (
                <button
                  type="button"
                  onClick={onEnableCalendarPermission}
                  className="rounded-md bg-[#0F2942] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#163B5C] whitespace-nowrap shrink-0"
                >
                  Enable Google Calendar
                </button>
              )}
            </div>
          ) : conflicts.length > 0 ? (
            <div className="flex items-center gap-2 text-xs font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                Time conflict with {conflicts.map((c) => `"${c.summary}"`).join(', ')}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
              <span className="tabular-nums">
                Slot is free on your Google Calendar ({dayEvents.length}{' '}
                {dayEvents.length === 1 ? 'event' : 'events'} on {dateIso})
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={isLoadingCalendar}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            <span>Recheck day</span>
          </button>
        </div>

        {!isLoadingCalendar && !calendarError && dayEvents.length > 0 && (
          <ul className="mt-2 space-y-1 border-t border-slate-200/80 pt-2 text-xs text-slate-600">
            {dayEvents.slice(0, 4).map((ev) => (
              <li key={ev.id} className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium text-slate-700">{ev.summary}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                  {formatEventWindow(ev)}
                </span>
              </li>
            ))}
            {dayEvents.length > 4 && (
              <li className="text-[11px] text-slate-500 tabular-nums">
                +{dayEvents.length - 4} more on this date
              </li>
            )}
          </ul>
        )}
      </div>

      {validationError && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-600">
          {validationError}
        </p>
      )}

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500">
          Creates an event on your primary Google Calendar after confirmation
        </span>
        <button
          type="button"
          onClick={handleScheduleClick}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
        >
          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{scheduledEvent ? 'Schedule another slot' : 'Schedule in Google Calendar'}</span>
        </button>
      </div>
    </div>
  );
};
