import React from 'react';
import { Briefcase, Calendar, RefreshCw, Star } from 'lucide-react';
import type {
  JobApplicationItem,
  JobApplicationStatus,
  JobPortalSource,
  JobSortBy,
} from '../types/inbox';
import { formatRelativeTime } from '../utils/gmailFormat';

interface JobApplicationsPaneProps {
  allJobItems: JobApplicationItem[];
  filteredJobItems: JobApplicationItem[];
  selectedThreadId: string | null;
  statusFilter: JobApplicationStatus | 'all';
  portalFilter: JobPortalSource | 'all';
  sortBy: JobSortBy;
  searchQuery: string;
  isLoading: boolean;
  onChangeStatusFilter: (status: JobApplicationStatus | 'all') => void;
  onChangePortalFilter: (portal: JobPortalSource | 'all') => void;
  onChangeSortBy: (sort: JobSortBy) => void;
  onSelectThread: (threadId: string) => void;
  onRefresh: () => void;
}

export const JOB_STATUS_META: Record<
  JobApplicationStatus,
  { label: string; colorClass: string }
> = {
  interview: { label: 'Interview', colorClass: 'text-blue-700' },
  offer: { label: 'Offer', colorClass: 'text-emerald-700' },
  viewed: { label: 'Viewed', colorClass: 'text-amber-700' },
  submitted: { label: 'Submitted', colorClass: 'text-slate-700' },
  rejected: { label: 'Rejected', colorClass: 'text-red-700' },
};

const PORTAL_OPTIONS: Array<{ value: JobPortalSource | 'all'; label: string }> = [
  { value: 'all', label: 'All Portals' },
  { value: 'Indeed', label: 'Indeed' },
  { value: 'JobStreet', label: 'JobStreet / SEEK' },
  { value: 'LinkedIn', label: 'LinkedIn' },
  { value: 'Greenhouse', label: 'Greenhouse' },
  { value: 'Lever', label: 'Lever' },
  { value: 'Workday', label: 'Workday' },
  { value: 'Glassdoor', label: 'Glassdoor' },
  { value: 'Direct', label: 'Direct / Recruiter' },
];

export const JobApplicationsPane: React.FC<JobApplicationsPaneProps> = ({
  allJobItems,
  filteredJobItems,
  selectedThreadId,
  statusFilter,
  portalFilter,
  sortBy,
  searchQuery,
  isLoading,
  onChangeStatusFilter,
  onChangePortalFilter,
  onChangeSortBy,
  onSelectThread,
  onRefresh,
}) => {
  const counts = {
    all: allJobItems.length,
    interview: allJobItems.filter((i) => i.status === 'interview').length,
    viewed: allJobItems.filter((i) => i.status === 'viewed').length,
    submitted: allJobItems.filter((i) => i.status === 'submitted').length,
    offer: allJobItems.filter((i) => i.status === 'offer').length,
    rejected: allJobItems.filter((i) => i.status === 'rejected').length,
  };

  const statusTabs: Array<{ id: JobApplicationStatus | 'all'; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'interview', label: 'Interview', count: counts.interview },
    { id: 'viewed', label: 'Viewed', count: counts.viewed },
    { id: 'submitted', label: 'Submitted', count: counts.submitted },
    { id: 'offer', label: 'Offer', count: counts.offer },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
  ];

  return (
    <section
      aria-label="Job applications tracker"
      className="flex h-full min-h-0 flex-col border-r border-slate-200 bg-white"
    >
      {/* Status Segmented Filter Tabs */}
      <div className="border-b border-slate-200 bg-[#F8F9FB] px-4 py-2.5 space-y-2.5">
        <div
          className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1"
          role="group"
          aria-label="Filter job applications by stage"
        >
          {statusTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeStatusFilter(tab.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Portal Source & Sort Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <label htmlFor="job-portal-filter" className="sr-only">
              Filter by job portal
            </label>
            <select
              id="job-portal-filter"
              value={portalFilter}
              onChange={(e) => onChangePortalFilter(e.target.value as JobPortalSource | 'all')}
              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              {PORTAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <label htmlFor="job-sort-select" className="sr-only">
              Sort job applications
            </label>
            <select
              id="job-sort-select"
              value={sortBy}
              onChange={(e) => onChangeSortBy(e.target.value as JobSortBy)}
              className="h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="recent">Sort: Latest activity</option>
              <option value="interview_first">Sort: Interviews first</option>
              <option value="stage">Sort: Pipeline stage</option>
              <option value="company">Sort: Company A–Z</option>
            </select>
          </div>

          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
            {filteredJobItems.length}{' '}
            {filteredJobItems.length === 1 ? 'application' : 'applications'}
          </span>
        </div>
      </div>

      {/* Application Rows */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div
            className="divide-y divide-slate-200"
            aria-busy="true"
            aria-label="Scanning Gmail for job applications"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-12 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="mt-2 h-3.5 w-32 animate-pulse rounded bg-slate-200" />
                <div className="mt-2 h-3 w-52 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredJobItems.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-500">
              <Briefcase className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
              {allJobItems.length === 0
                ? 'No job application emails found'
                : 'No applications match these filters'}
            </h3>
            <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-slate-500">
              {allJobItems.length === 0
                ? 'Updates from Indeed, JobStreet, LinkedIn, Greenhouse, Lever, Workday, and recruiter interview threads in the last 45 days appear here automatically.'
                : searchQuery
                ? 'Clear your search query or switch stage/portal filters to view all tracked roles.'
                : 'Switch the stage or portal filter above to inspect your other applications.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {allJobItems.length > 0 && (statusFilter !== 'all' || portalFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeStatusFilter('all');
                    onChangePortalFilter('all');
                  }}
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  Reset stage &amp; portal filters
                </button>
              )}
              <button
                type="button"
                onClick={onRefresh}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Rescan Gmail (45d)</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200" role="list">
            {filteredJobItems.map((item) => {
              const isSelected = item.threadId === selectedThreadId;
              const statusMeta = JOB_STATUS_META[item.status];

              return (
                <li
                  key={item.threadId}
                  className={`transition-colors ${
                    isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectThread(item.threadId)}
                    aria-current={isSelected ? 'true' : undefined}
                    className="w-full px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {item.thread.isStarred && (
                          <Star
                            className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
                            aria-label="Starred"
                          />
                        )}
                        <span
                          className={`truncate text-sm ${
                            item.thread.isUnread
                              ? 'font-semibold text-slate-900'
                              : 'font-medium text-slate-800'
                          }`}
                        >
                          {item.roleTitle}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                        {formatRelativeTime(item.latestDateMs)}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-xs font-medium text-slate-700">
                      {item.companyName}
                    </p>

                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {item.thread.snippet}
                    </p>

                    {/* Zero-pill unboxed metadata row */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                      <span className={`font-semibold ${statusMeta.colorClass}`}>
                        {statusMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700">{item.portal}</span>
                      <span aria-hidden="true">·</span>
                      {item.interview ? (
                        <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                          <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="font-mono tabular-nums">
                            {item.interview.dateIso} {item.interview.startTime24}
                          </span>
                        </span>
                      ) : (
                        <span>{item.statusReason}</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
