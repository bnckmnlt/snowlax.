import React from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Inbox,
  Layers,
  LogOut,
  Mic,
  Newspaper,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import type { RoleDiscipline, WorkspaceSection } from '../types/career';
import type { QueueFilter, TimeWindowDays, TriageSummary } from '../types/inbox';
import type { IntegrationScopeStatus } from '../utils/authScopes';
import { SnowluxLogo } from './SnowluxLogo';

interface SidebarProps {
  userEmail: string;
  userDisplayName: string;
  scopeStatus: IntegrationScopeStatus;
  isUpdatingAuth: boolean;
  workspaceSection: WorkspaceSection;
  onChangeWorkspaceSection: (section: WorkspaceSection) => void;
  activeQueue: QueueFilter;
  onSelectQueue: (queue: QueueFilter) => void;
  isolateCareerEmails: boolean;
  onToggleIsolateCareerEmails: (next: boolean) => void;
  summary: TriageSummary;
  careerTotalCount: number;
  careerInterviewCount: number;
  careerSubView: 'pipeline' | 'profile';
  onChangeCareerSubView: (sub: 'pipeline' | 'profile') => void;
  careerDisciplineCounts: Array<{ discipline: RoleDiscipline; count: number }>;
  selectedDiscipline: RoleDiscipline | 'all';
  onSelectDiscipline: (discipline: RoleDiscipline | 'all') => void;
  timeWindowDays: TimeWindowDays;
  onChangeTimeWindow: (days: TimeWindowDays) => void;
  onOpenIntegrations: () => void;
  onSwitchAccount: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const TIME_WINDOWS: Array<{ days: TimeWindowDays; label: string }> = [
  { days: 1, label: '24h' },
  { days: 3, label: '3d' },
  { days: 7, label: '7d' },
  { days: 14, label: '14d' },
  { days: 30, label: '30d' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  userEmail,
  userDisplayName,
  scopeStatus,
  isUpdatingAuth,
  workspaceSection,
  onChangeWorkspaceSection,
  activeQueue,
  onSelectQueue,
  isolateCareerEmails,
  onToggleIsolateCareerEmails,
  summary,
  careerTotalCount,
  careerInterviewCount,
  careerSubView,
  onChangeCareerSubView,
  careerDisciplineCounts,
  selectedDiscipline,
  onSelectDiscipline,
  timeWindowDays,
  onChangeTimeWindow,
  onOpenIntegrations,
  onSwitchAccount,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const todayLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date());

  // Morning Triage queues ONLY (Career Studio is cleanly separated into its own dedicated workspace)
  const triageNavItems: Array<{
    id: QueueFilter;
    label: string;
    count: number;
    subNote?: string;
    accentClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'action',
      label: 'Action Needed',
      count: summary.actionCount,
      subNote: summary.actionUnreadCount > 0 ? `${summary.actionUnreadCount} unread` : undefined,
      accentClass: 'text-red-600',
      icon: Inbox,
    },
    {
      id: 'waiting',
      label: 'Waiting on Reply',
      count: summary.waitingCount,
      subNote:
        summary.waitingOverdueCount > 0 ? `${summary.waitingOverdueCount} overdue` : undefined,
      accentClass: 'text-amber-600',
      icon: Clock,
    },
    {
      id: 'fyi',
      label: 'FYI Newsletters',
      count: summary.fyiCount,
      subNote: summary.fyiUnreadCount > 0 ? `${summary.fyiUnreadCount} unread` : undefined,
      accentClass: 'text-slate-500',
      icon: Newspaper,
    },
    {
      id: 'all',
      label: 'All Active',
      count: summary.totalActiveCount,
      accentClass: 'text-slate-600',
      icon: Layers,
    },
    {
      id: 'cleared',
      label: 'Cleared Today',
      count: summary.clearedTodayCount,
      accentClass: 'text-emerald-600',
      icon: CheckCircle2,
    },
  ];

  const sidebarContent = (
    <div className="flex h-full w-[272px] flex-col border-r border-slate-200 bg-white">
      {/* snowlux. Transparent Horizontal Lockup + Date */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div>
          <SnowluxLogo
            variant="horizontal"
            markClassName="h-7 w-7"
            wordmarkClassName="text-lg"
          />
          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">{todayLabel}</p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Top-Level Workspace Switcher: Morning Triage vs. Career Studio */}
      <div className="border-b border-slate-200 px-3 py-3">
        <div
          role="group"
          aria-label="Switch workspace module"
          className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
        >
          <button
            type="button"
            onClick={() => onChangeWorkspaceSection('triage')}
            aria-pressed={workspaceSection === 'triage'}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              workspaceSection === 'triage'
                ? 'bg-white font-semibold text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Inbox className="h-3.5 w-3.5 shrink-0 text-[#0F2942]" aria-hidden="true" />
            <span>Morning Triage</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeWorkspaceSection('career')}
            aria-pressed={workspaceSection === 'career'}
            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              workspaceSection === 'career'
                ? 'bg-white font-semibold text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>Career Studio</span>
          </button>
        </div>
      </div>

      {/* Contextual Navigation Body */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        {workspaceSection === 'triage' ? (
          <>
            <p className="px-2.5 text-xs font-medium text-slate-500">Daily Morning Lanes</p>
            <nav aria-label="Morning triage queues" className="mt-2 space-y-1">
              {triageNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeQueue === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectQueue(item.id);
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] ${
                      isActive
                        ? 'bg-[#0F2942] text-white'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : item.accentClass}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{item.label}</div>
                        {item.subNote && (
                          <div
                            className={`truncate text-[11px] ${
                              isActive ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {item.subNote}
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs font-medium tabular-nums shrink-0 ${
                        isActive ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Isolate Career Emails Toggle */}
            <div className="mt-5 border-t border-slate-200 pt-4 px-2">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={isolateCareerEmails}
                  onChange={(e) => onToggleIsolateCareerEmails(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 accent-[#0F2942]"
                />
                <span>
                  <span className="font-semibold text-slate-900">Keep job emails in Career Studio</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                    Prevents Indeed, JobStreet, and LinkedIn updates from mixing with daily triage.
                  </span>
                </span>
              </label>
            </div>

            {/* Time Window Filter */}
            <div className="mt-5 border-t border-slate-200 pt-4 px-1">
              <p className="px-1.5 text-xs font-medium text-slate-500">Recent Window</p>
              <div
                className="mt-2 grid grid-cols-5 gap-1 rounded-lg bg-slate-100 p-1"
                role="group"
                aria-label="Recent email time window"
              >
                {TIME_WINDOWS.map((win) => {
                  const active = timeWindowDays === win.days;
                  return (
                    <button
                      key={win.days}
                      type="button"
                      onClick={() => onChangeTimeWindow(win.days)}
                      aria-pressed={active}
                      className={`rounded-md py-1.5 font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {win.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Keyboard Shortcuts Legend */}
            <div className="mt-5 border-t border-slate-200 pt-4 px-2.5">
              <p className="text-xs font-medium text-slate-500">Shortcuts</p>
              <dl className="mt-2 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <dt>Next / Previous</dt>
                  <dd className="font-mono text-slate-500">J / K</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>Archive thread</dt>
                  <dd className="font-mono text-slate-500">E</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>Toggle read</dt>
                  <dd className="font-mono text-slate-500">M</dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt>Focus quick reply</dt>
                  <dd className="font-mono text-slate-500">R</dd>
                </div>
              </dl>
            </div>
          </>
        ) : (
          <>
            <p className="px-2.5 text-xs font-medium text-slate-500">Career &amp; Interview Studio</p>
            <nav aria-label="Career studio views" className="mt-2 space-y-1">
              <button
                type="button"
                onClick={() => {
                  onChangeCareerSubView('pipeline');
                  onSelectDiscipline('all');
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-left transition-colors ${
                  careerSubView === 'pipeline' && selectedDiscipline === 'all'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Briefcase className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-medium">All Tracked Roles</span>
                </div>
                <span className="font-mono text-xs tabular-nums">{careerTotalCount}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeCareerSubView('profile');
                  onCloseMobile();
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2.5 text-left transition-colors ${
                  careerSubView === 'profile'
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Mic
                    className={`h-4 w-4 shrink-0 ${
                      careerSubView === 'profile' ? 'text-amber-300' : 'text-amber-600'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-medium">Resume &amp; Voice AI</div>
                    <div
                      className={`text-[11px] ${
                        careerSubView === 'profile' ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      PDF scanner &amp; sentence cadence
                    </div>
                  </div>
                </div>
              </button>
            </nav>

            {/* Role Discipline Breakdown */}
            <div className="mt-5 border-t border-slate-200 pt-4">
              <p className="px-2.5 text-xs font-medium text-slate-500">By Role Discipline</p>
              {careerDisciplineCounts.length === 0 ? (
                <p className="mt-2 px-2.5 text-xs text-slate-400">
                  Roles appear grouped by discipline once synced or added.
                </p>
              ) : (
                <div className="mt-2 space-y-0.5">
                  {careerDisciplineCounts.map(({ discipline, count }) => {
                    const active =
                      careerSubView === 'pipeline' && selectedDiscipline === discipline;
                    return (
                      <button
                        key={discipline}
                        type="button"
                        onClick={() => {
                          onChangeCareerSubView('pipeline');
                          onSelectDiscipline(discipline);
                          onCloseMobile();
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'bg-slate-100 font-semibold text-slate-900'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <span className="truncate">{discipline}</span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {careerInterviewCount > 0 && (
              <div className="mt-5 border-t border-slate-200 pt-4 px-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-1.5 font-semibold text-blue-700">
                  <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {careerInterviewCount}{' '}
                    {careerInterviewCount === 1 ? 'interview ready' : 'interviews ready'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Check primary Google Calendar conflicts and rehearse voice-matched mock Q&amp;A.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Signed-in Multi-Account & Integrations Footer */}
      <div className="border-t border-slate-200 px-4 py-3.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">
            {userDisplayName || 'Google Account'}
          </p>
          <p className="truncate text-xs text-slate-500">{userEmail}</p>
          <p className="mt-1 text-[11px] text-slate-500">
            {scopeStatus.allGranted ? (
              <span>Gmail · Calendar active</span>
            ) : (
              <span className="font-medium text-amber-700">
                {!scopeStatus.gmailGranted && !scopeStatus.calendarGranted
                  ? 'Gmail & Calendar need permission'
                  : !scopeStatus.calendarGranted
                  ? 'Calendar permission pending'
                  : 'Gmail permission pending'}
              </span>
            )}
          </p>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={isUpdatingAuth}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F7F8FA] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5 shrink-0 text-[#0F2942]" aria-hidden="true" />
            <span>Switch</span>
          </button>

          <button
            type="button"
            onClick={onOpenIntegrations}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-[#F7F8FA] px-2.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
            <span>Credentials</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="mt-1.5 flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
};
