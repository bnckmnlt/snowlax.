import React from 'react';
import { Archive, Check, MailOpen, RefreshCw, Star } from 'lucide-react';
import type { QueueFilter, TimeWindowDays, TriagedThread } from '../types/inbox';
import { formatRelativeTime } from '../utils/gmailFormat';

interface ThreadListPaneProps {
  threads: TriagedThread[];
  activeQueue: QueueFilter;
  selectedThreadId: string | null;
  checkedIds: Set<string>;
  isLoading: boolean;
  searchQuery: string;
  unreadOnly: boolean;
  timeWindowDays: TimeWindowDays;
  onSelectThread: (threadId: string) => void;
  onToggleCheck: (threadId: string) => void;
  onToggleCheckAll: () => void;
  onClearChecked: () => void;
  onBulkArchive: (threads: TriagedThread[]) => void;
  onBulkMarkRead: (threads: TriagedThread[]) => void;
  onSweepAllFyi: () => void;
  onExpandWindow: () => void;
  onRefresh: () => void;
}

const BUCKET_LABEL: Record<TriagedThread['bucket'], { text: string; colorClass: string }> = {
  action: { text: 'Action Needed', colorClass: 'text-red-700' },
  waiting: { text: 'Waiting on Reply', colorClass: 'text-amber-700' },
  fyi: { text: 'FYI Newsletter', colorClass: 'text-slate-500' },
};

const EMPTY_COPY: Record<QueueFilter, { title: string; body: string }> = {
  action: {
    title: 'Action Needed is clear',
    body: 'No recent threads currently require a reply or decision in this time window.',
  },
  waiting: {
    title: 'Nothing waiting on a reply',
    body: 'Recent threads where you sent the last message will appear here so you can nudge overdue follow-ups.',
  },
  fyi: {
    title: 'No newsletters or updates left',
    body: 'Mailing lists, automated notifications, and digests in your inbox will group here for quick sweeps.',
  },
  all: {
    title: 'No matching threads found',
    body: 'Try clearing your search filter or expanding the recent day window.',
  },
  cleared: {
    title: 'Nothing cleared yet today',
    body: 'Threads you archive or clear during this morning session will be tracked here.',
  },
  jobs: {
    title: 'No job application emails found',
    body: 'Application updates and interview emails from Indeed, JobStreet, LinkedIn, and recruiters appear in the Job Applications tracker.',
  },
};

export const ThreadListPane: React.FC<ThreadListPaneProps> = ({
  threads,
  activeQueue,
  selectedThreadId,
  checkedIds,
  isLoading,
  searchQuery,
  unreadOnly,
  timeWindowDays,
  onSelectThread,
  onToggleCheck,
  onToggleCheckAll,
  onClearChecked,
  onBulkArchive,
  onBulkMarkRead,
  onSweepAllFyi,
  onExpandWindow,
  onRefresh,
}) => {
  const checkedThreads = threads.filter((t) => checkedIds.has(t.id));
  const allVisibleChecked = threads.length > 0 && checkedThreads.length === threads.length;
  const fyiInboxCount =
    activeQueue === 'fyi' ? threads.filter((t) => t.inInbox).length : 0;

  return (
    <section
      aria-label="Thread queue"
      className="flex h-full min-h-0 flex-col border-r border-slate-200 bg-white"
    >
      {/* Queue Toolbar / Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#F8F9FB] px-4 py-2.5">
        <div className="flex items-center gap-3">
          {activeQueue !== 'cleared' && threads.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
              <input
                type="checkbox"
                checked={allVisibleChecked}
                onChange={onToggleCheckAll}
                aria-label="Select all visible threads"
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="tabular-nums whitespace-nowrap">
                {checkedThreads.length > 0
                  ? `${checkedThreads.length} selected`
                  : `${threads.length} ${threads.length === 1 ? 'thread' : 'threads'}`}
              </span>
            </label>
          )}
          {(activeQueue === 'cleared' || threads.length === 0) && (
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {threads.length} {threads.length === 1 ? 'thread' : 'threads'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {checkedThreads.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => onBulkMarkRead(checkedThreads)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <MailOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Mark read</span>
              </button>
              <button
                type="button"
                onClick={() => onBulkArchive(checkedThreads)}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
              >
                <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Archive ({checkedThreads.length})</span>
              </button>
              <button
                type="button"
                onClick={onClearChecked}
                className="min-h-[32px] px-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            </>
          ) : activeQueue === 'fyi' && fyiInboxCount > 0 ? (
            <button
              type="button"
              onClick={onSweepAllFyi}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              <Archive className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
              <span className="tabular-nums">Archive all FYI ({fyiInboxCount})</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Scrollable Thread List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="divide-y divide-slate-200" aria-busy="true" aria-label="Loading Gmail threads">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="h-3.5 w-32 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-12 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : threads.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-500">
              <Check className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
              {searchQuery || unreadOnly ? 'No threads match your filters' : EMPTY_COPY[activeQueue].title}
            </h3>
            <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">
              {searchQuery || unreadOnly
                ? 'Clear the search box or unread filter to inspect the rest of this queue.'
                : EMPTY_COPY[activeQueue].body}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {timeWindowDays < 14 && activeQueue !== 'cleared' && !searchQuery && (
                <button
                  type="button"
                  onClick={onExpandWindow}
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  Check last 14 days
                </button>
              )}
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sync Gmail</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200" role="list">
            {threads.map((thread) => {
              const isSelected = thread.id === selectedThreadId;
              const isChecked = checkedIds.has(thread.id);
              const bucketInfo = BUCKET_LABEL[thread.bucket];

              return (
                <li
                  key={thread.id}
                  className={`transition-colors ${
                    isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 px-4 py-3.5">
                    {activeQueue !== 'cleared' && (
                      <div className="pt-0.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onToggleCheck(thread.id)}
                          aria-label={`Select thread: ${thread.subject}`}
                          className="h-4 w-4 cursor-pointer rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectThread(thread.id)}
                      aria-current={isSelected ? 'true' : undefined}
                      className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {thread.isStarred && (
                            <Star
                              className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
                              aria-label="Starred"
                            />
                          )}
                          <span
                            className={`truncate text-sm ${
                              thread.isUnread
                                ? 'font-semibold text-slate-900'
                                : 'font-medium text-slate-700'
                            }`}
                          >
                            {thread.primaryContact.name}
                          </span>
                          {thread.messageCount > 1 && (
                            <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                              ({thread.messageCount})
                            </span>
                          )}
                        </div>

                        <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                          {formatRelativeTime(thread.latestDateMs)}
                        </span>
                      </div>

                      <p
                        className={`mt-0.5 truncate text-sm ${
                          thread.isUnread
                            ? 'font-semibold text-slate-900'
                            : 'font-normal text-slate-700'
                        }`}
                      >
                        {thread.subject}
                      </p>

                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {thread.snippet}
                      </p>

                      {/* Clean unboxed metadata row (zero pills) */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                        {activeQueue === 'all' && (
                          <>
                            <span className={`font-medium ${bucketInfo.colorClass}`}>
                              {bucketInfo.text}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span
                          className={
                            thread.isOverdueFollowUp
                              ? 'font-medium text-amber-700'
                              : thread.bucket === 'action' && thread.isUnread
                              ? 'text-slate-700'
                              : 'text-slate-500'
                          }
                        >
                          {thread.triageReason}
                        </span>
                      </div>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
