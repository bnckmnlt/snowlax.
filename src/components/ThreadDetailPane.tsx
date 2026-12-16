import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Mail,
  MailOpen,
  RotateCcw,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  CalendarEventItem,
  DetectedInterviewSlot,
  JobApplicationItem,
  JobApplicationStatus,
  TriageBucket,
  TriagedThread,
} from '../types/inbox';
import type { CreateInterviewEventInput } from '../services/calendarApi';
import { formatFullTimestamp } from '../utils/gmailFormat';
import { getQuickReplyTemplates } from '../utils/triage';
import { FormattedEmailBody } from './FormattedEmailBody';
import { InterviewSchedulerCard } from './InterviewSchedulerCard';
import { JOB_STATUS_META } from './JobApplicationsPane';

interface ThreadDetailPaneProps {
  thread: TriagedThread | null;
  token: string;
  isClearedView: boolean;
  isJobsView: boolean;
  jobApplication: JobApplicationItem | null;
  detectedInterview: DetectedInterviewSlot | null;
  scheduledEvent: CalendarEventItem | null;
  replyDraft: string;
  onChangeReplyDraft: (val: string) => void;
  focusReplyNonce: number;
  onBackMobile: () => void;
  onArchiveThread: (thread: TriagedThread) => void;
  onToggleRead: (thread: TriagedThread) => void;
  onToggleStar: (thread: TriagedThread) => void;
  onTrashThread: (thread: TriagedThread) => void;
  onMoveBucket: (threadId: string, target: TriageBucket | 'auto') => void;
  onChangeJobStatus: (threadId: string, status: JobApplicationStatus | 'auto') => void;
  onTrackInCareerStudio?: (thread: TriagedThread) => void;
  onOpenInCareerStudio?: (threadId: string) => void;
  onRequestScheduleInterview: (threadId: string, input: CreateInterviewEventInput) => void;
  onEnableCalendarPermission: () => void;
  onAuthExpired: (reason: string) => void;
  onRequestSendReply: (thread: TriagedThread, body: string, archiveAfter: boolean) => void;
}

const BUCKET_META: Record<TriageBucket, { label: string; colorClass: string }> = {
  action: { label: 'Action Needed', colorClass: 'text-red-700' },
  waiting: { label: 'Waiting on Reply', colorClass: 'text-amber-700' },
  fyi: { label: 'FYI Newsletters', colorClass: 'text-slate-600' },
};

function buildDefaultManualInterviewSlot(job: JobApplicationItem): DetectedInterviewSlot {
  const nextBizDay = new Date();
  nextBizDay.setDate(nextBizDay.getDate() + 1);
  if (nextBizDay.getDay() === 6) nextBizDay.setDate(nextBizDay.getDate() + 2);
  if (nextBizDay.getDay() === 0) nextBizDay.setDate(nextBizDay.getDate() + 1);
  const y = nextBizDay.getFullYear();
  const m = String(nextBizDay.getMonth() + 1).padStart(2, '0');
  const d = String(nextBizDay.getDate()).padStart(2, '0');

  return {
    hasInterviewCue: true,
    confidence: 'medium',
    suggestedTitle: `Interview: ${job.roleTitle} — ${job.companyName}`,
    dateIso: `${y}-${m}-${d}`,
    startTime24: '10:00',
    durationMinutes: 45,
    meetingLink: '',
    matchedText: 'Application marked as Interview — select date & time to add to Google Calendar',
    hasExplicitDateTime: false,
  };
}

export const ThreadDetailPane: React.FC<ThreadDetailPaneProps> = ({
  thread,
  token,
  isClearedView,
  isJobsView,
  jobApplication,
  detectedInterview,
  scheduledEvent,
  replyDraft,
  onChangeReplyDraft,
  focusReplyNonce,
  onBackMobile,
  onArchiveThread,
  onToggleRead,
  onToggleStar,
  onTrashThread,
  onMoveBucket,
  onChangeJobStatus,
  onTrackInCareerStudio,
  onOpenInCareerStudio,
  onRequestScheduleInterview,
  onEnableCalendarPermission,
  onAuthExpired,
  onRequestSendReply,
}) => {
  const [showEarlier, setShowEarlier] = useState(false);
  const [replyValidationError, setReplyValidationError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setShowEarlier(false);
    setReplyValidationError(null);
  }, [thread?.id]);

  useEffect(() => {
    if (focusReplyNonce > 0 && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [focusReplyNonce]);

  const effectiveInterviewSlot = useMemo(() => {
    if (detectedInterview) return detectedInterview;
    if (jobApplication?.interview) return jobApplication.interview;
    if (jobApplication?.status === 'interview') {
      return buildDefaultManualInterviewSlot(jobApplication);
    }
    return null;
  }, [detectedInterview, jobApplication]);

  if (!thread) {
    return (
      <section
        aria-label="Thread detail"
        className="hidden h-full flex-col items-center justify-center bg-[#F8F9FB] px-8 text-center lg:flex"
      >
        <p className="font-display text-base font-semibold text-slate-800">
          {isJobsView
            ? 'Select a job application to inspect updates or schedule an interview'
            : 'Select a thread to review or reply'}
        </p>
        <p className="mt-1.5 max-w-sm text-sm text-slate-500">
          {isJobsView
            ? 'Sort applications by Submitted, Viewed, Interview, Offer, or Rejected and add detected interviews directly to Google Calendar.'
            : 'Use J and K to step through your queue, E to archive, M to toggle read status, or R to compose a quick follow-up.'}
        </p>
      </section>
    );
  }

  const bucketInfo = BUCKET_META[thread.bucket];
  const templates = getQuickReplyTemplates(thread.bucket);
  const earlierMessages = thread.messages.length > 2 ? thread.messages.slice(0, -2) : [];
  const visibleMessages = showEarlier ? thread.messages : thread.messages.slice(-2);

  const handleSubmitReply = (archiveAfter: boolean) => {
    const trimmed = replyDraft.trim();
    if (!trimmed) {
      setReplyValidationError('Write a brief reply or insert a follow-up phrase before sending.');
      textareaRef.current?.focus();
      return;
    }
    setReplyValidationError(null);
    onRequestSendReply(thread, trimmed, archiveAfter);
  };

  return (
    <section
      aria-label="Selected thread conversation"
      className="flex h-full min-h-0 flex-col bg-[#F8F9FB]"
    >
      {/* Top Action Bar */}
      <div className="border-b border-slate-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackMobile}
              aria-label="Back to thread list"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 lg:hidden whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isJobsView ? 'Jobs' : 'Queue'}</span>
            </button>

            {!isClearedView && thread.inInbox && (
              <button
                type="button"
                onClick={() => onArchiveThread(thread)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Archive</span>
              </button>
            )}

            {!isClearedView && !thread.inInbox && !isJobsView && (
              <button
                type="button"
                onClick={() => onArchiveThread(thread)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Clear follow-up</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleRead(thread)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              {thread.isUnread ? (
                <>
                  <MailOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mark read</span>
                </>
              ) : (
                <>
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mark unread</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleStar(thread)}
              aria-label={thread.isStarred ? 'Remove star from thread' : 'Star thread'}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              <Star
                className={`h-3.5 w-3.5 shrink-0 ${
                  thread.isStarred ? 'fill-amber-400 text-amber-500' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>{thread.isStarred ? 'Starred' : 'Star'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {jobApplication ? (
              <div className="flex items-center gap-1.5">
                {onOpenInCareerStudio && (
                  <button
                    type="button"
                    onClick={() => onOpenInCareerStudio(thread.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2942] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Open in Career</span>
                  </button>
                )}

                <label htmlFor="job-stage-select" className="sr-only">
                  Application stage
                </label>
                <select
                  id="job-stage-select"
                  value={jobApplication.status}
                  onChange={(e) =>
                    onChangeJobStatus(thread.id, e.target.value as JobApplicationStatus)
                  }
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="submitted">Stage: Submitted</option>
                  <option value="viewed">Stage: Viewed</option>
                  <option value="interview">Stage: Interview</option>
                  <option value="offer">Stage: Offer</option>
                  <option value="rejected">Stage: Rejected</option>
                </select>

                {jobApplication.isManuallyUpdated && (
                  <button
                    type="button"
                    onClick={() => onChangeJobStatus(thread.id, 'auto')}
                    title="Restore detected application stage"
                    aria-label="Restore detected application stage"
                    className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : !isClearedView ? (
              <div className="flex items-center gap-1.5">
                {onTrackInCareerStudio && (
                  <button
                    type="button"
                    onClick={() => onTrackInCareerStudio(thread)}
                    title="Promote this direct company or recruiter email into Career Studio"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F2942] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Briefcase className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                    <span>Track in Career</span>
                  </button>
                )}

                <label htmlFor="move-queue-select" className="sr-only">
                  Move thread to queue
                </label>
                <select
                  id="move-queue-select"
                  value={thread.bucket}
                  onChange={(e) => onMoveBucket(thread.id, e.target.value as TriageBucket)}
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                >
                  <option value="action">Action Needed</option>
                  <option value="waiting">Waiting on Reply</option>
                  <option value="fyi">FYI Newsletters</option>
                </select>

                {thread.isManuallyMoved && (
                  <button
                    type="button"
                    onClick={() => onMoveBucket(thread.id, 'auto')}
                    title="Restore automatic grouping"
                    aria-label="Restore automatic grouping"
                    className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => onTrashThread(thread)}
              aria-label={`Move "${thread.subject}" to Trash`}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 transition-colors hover:border-red-200 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Trash</span>
            </button>
          </div>
        </div>

        {/* Thread Subject & Unboxed Triage / Job Application Metadata */}
        <div className="mt-4">
          {jobApplication ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                <span className="font-semibold text-slate-900">{jobApplication.companyName}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {jobApplication.portal === 'Direct' ? 'Direct Company' : jobApplication.portal}
                </span>
                {jobApplication.detectedRecruiterName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{jobApplication.detectedRecruiterName}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${JOB_STATUS_META[jobApplication.status].colorClass}`}>
                  {JOB_STATUS_META[jobApplication.status].label}
                </span>
              </div>
              <h2 className="mt-1 font-display text-xl font-bold leading-snug text-slate-900">
                {jobApplication.roleTitle}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span>Subject: {thread.subject}</span>
                <span aria-hidden="true">·</span>
                <span>{jobApplication.statusReason}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {thread.messageCount} {thread.messageCount === 1 ? 'message' : 'messages'}
                </span>
              </div>
            </>
          ) : (
            <>
              <h2 className="font-display text-xl font-bold leading-snug text-slate-900">
                {thread.subject}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className={`font-semibold ${bucketInfo.colorClass}`}>{bucketInfo.label}</span>
                <span aria-hidden="true">·</span>
                <span>{thread.triageReason}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {thread.messageCount} {thread.messageCount === 1 ? 'message' : 'messages'}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Scrollable Conversation Messages + Optional Interview Google Calendar Scheduler */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        {effectiveInterviewSlot && (
          <InterviewSchedulerCard
            threadId={thread.id}
            token={token}
            slot={effectiveInterviewSlot}
            scheduledEvent={scheduledEvent}
            onAuthExpired={onAuthExpired}
            onEnableCalendarPermission={onEnableCalendarPermission}
            onRequestSchedule={onRequestScheduleInterview}
          />
        )}

        {earlierMessages.length > 0 && !showEarlier && (
          <button
            type="button"
            onClick={() => setShowEarlier(true)}
            className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              Show {earlierMessages.length} earlier{' '}
              {earlierMessages.length === 1 ? 'message' : 'messages'}
            </span>
          </button>
        )}

        {earlierMessages.length > 0 && showEarlier && (
          <button
            type="button"
            onClick={() => setShowEarlier(false)}
            className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Collapse earlier messages</span>
          </button>
        )}

        <div className="space-y-4">
          {visibleMessages.map((msg) => {
            const toSummary = msg.to.map((r) => r.name || r.email).join(', ');
            return (
              <article
                key={msg.id}
                className="rounded-xl border border-slate-200 bg-white px-5 py-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {msg.from.name}
                      </span>
                      {msg.from.email && (
                        <span className="text-xs text-slate-500">{msg.from.email}</span>
                      )}
                    </div>
                    {toSummary && (
                      <p className="mt-0.5 truncate text-xs text-slate-500">To: {toSummary}</p>
                    )}
                  </div>
                  <time className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {formatFullTimestamp(msg.dateMs)}
                  </time>
                </div>

                <FormattedEmailBody message={msg} />
              </article>
            );
          })}
        </div>
      </div>

      {/* Quick Reply / Follow-Up Composer */}
      {!isClearedView && (
        <div className="border-t border-slate-200 bg-white px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="truncate text-xs text-slate-600">
              {thread.bucket === 'waiting' ? 'Follow-up nudge to ' : 'Quick reply to '}
              <span className="font-semibold text-slate-900">
                {thread.replyTarget.name}
              </span>
              {thread.replyTarget.email && (
                <span className="text-slate-500"> ({thread.replyTarget.email})</span>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-1.5">
              {templates.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    onChangeReplyDraft(tpl.body);
                    setReplyValidationError(null);
                    textareaRef.current?.focus();
                  }}
                  className="rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2.5">
            <label htmlFor="quick-reply-body" className="sr-only">
              Reply message
            </label>
            <textarea
              ref={textareaRef}
              id="quick-reply-body"
              rows={3}
              value={replyDraft}
              onChange={(e) => {
                onChangeReplyDraft(e.target.value);
                if (replyValidationError) setReplyValidationError(null);
              }}
              placeholder={
                thread.bucket === 'waiting'
                  ? 'Write a brief follow-up nudge...'
                  : 'Write a quick reply to clear this thread...'
              }
              className="w-full resize-none rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
            {replyValidationError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                {replyValidationError}
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-500">
              Previewed for confirmation before sending via Gmail
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSubmitReply(false)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Send reply</span>
              </button>
              <button
                type="button"
                onClick={() => handleSubmitReply(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Send &amp; Archive</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
