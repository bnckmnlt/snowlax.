import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorkspaceUser } from '../services/auth';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Menu,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type {
  CareerSortBy,
  RoleDiscipline,
  WorkspaceSection,
} from '../types/career';
import type {
  CalendarEventItem,
  ConfirmationAction,
  JobApplicationStatus,
  JobPortalSource,
  QueueFilter,
  RawGmailThread,
  TimeWindowDays,
  TriageBucket,
  TriagedThread,
} from '../types/inbox';
import {
  CalendarApiError,
  type CreateInterviewEventInput,
  createInterviewCalendarEvent,
} from '../services/calendarApi';
import {
  GmailApiError,
  archiveThreads,
  fetchGmailProfile,
  fetchJobRelatedThreads,
  fetchRecentThreads,
  sendThreadReply,
  setThreadStarred,
  setThreadsReadState,
  trashThreads,
} from '../services/gmailApi';
import { useCareerStudioStorage } from '../hooks/useCareerStudioStorage';
import {
  ALL_ROLE_DISCIPLINES,
  buildUnifiedCareerRoles,
  filterAndSortCareerRoles,
  isolateMorningTriageThreads,
} from '../utils/careerStudio';
import {
  extractInterviewSchedule,
  extractJobApplications,
} from '../utils/jobApplications';
import {
  computeTriageSummary,
  filterThreads,
  triageThreads,
} from '../utils/triage';
import type { IntegrationScopeStatus } from '../utils/authScopes';
import { AccountIntegrationsModal } from './AccountIntegrationsModal';
import { CareerStudioView } from './CareerStudioView';
import { ConfirmationModal } from './ConfirmationModal';
import { JOB_STATUS_META } from './JobApplicationsPane';
import { Sidebar } from './Sidebar';
import { ThreadDetailPane } from './ThreadDetailPane';
import { ThreadListPane } from './ThreadListPane';

interface AuthenticatedWorkspaceProps {
  user: WorkspaceUser;
  token: string;
  scopeStatus: IntegrationScopeStatus;
  savedCustomClientId: string;
  onSaveCustomClientId: (clientId: string) => void;
  onClearCustomClientId: () => void;
  isUpdatingAuth: boolean;
  initialSection?: WorkspaceSection;
  onSwitchAccount: () => void;
  onEnableIntegrations: () => void;
  onMarkGmailScopeMissing?: () => void;
  onAuthExpired: (reason: string) => void;
  onSignOut: () => void;
}

const QUEUE_TITLES: Record<QueueFilter, string> = {
  action: 'Action Needed',
  waiting: 'Waiting on Reply',
  fyi: 'FYI Newsletters',
  jobs: 'Career Studio',
  all: 'All Active',
  cleared: 'Cleared Today',
};

function getOverrideStorageKey(email: string): string {
  return `snowlux:overrides:${email.toLowerCase()}`;
}

function getJobStatusStorageKey(email: string): string {
  return `snowlux:jobstatus:${email.toLowerCase()}`;
}

function getDismissedStorageKey(email: string): string {
  const day = new Date().toISOString().slice(0, 10);
  return `snowlux:dismissed:${email.toLowerCase()}:${day}`;
}

function loadJsonRecord<T>(key: string, fallback: T, legacyKey?: string): T {
  try {
    const raw =
      window.localStorage.getItem(key) ??
      (legacyKey ? window.localStorage.getItem(legacyKey) : null);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const AuthenticatedWorkspace: React.FC<AuthenticatedWorkspaceProps> = ({
  user,
  token,
  scopeStatus,
  savedCustomClientId,
  onSaveCustomClientId,
  onClearCustomClientId,
  isUpdatingAuth,
  initialSection = 'triage',
  onSwitchAccount,
  onEnableIntegrations,
  onMarkGmailScopeMissing,
  onAuthExpired,
  onSignOut,
}) => {
  const [gmailAddress, setGmailAddress] = useState<string>(user.email ?? '');
  const [workspaceSection, setWorkspaceSection] = useState<WorkspaceSection>(initialSection);

  // Morning Triage state (cleanly separated from Career Studio)
  const [rawThreads, setRawThreads] = useState<RawGmailThread[]>([]);
  const [extraJobRawThreads, setExtraJobRawThreads] = useState<RawGmailThread[]>([]);
  const [clearedThreads, setClearedThreads] = useState<TriagedThread[]>([]);
  const [timeWindowDays, setTimeWindowDays] = useState<TimeWindowDays>(7);
  const [activeQueue, setActiveQueue] = useState<QueueFilter>('action');
  const [isolateCareerEmails, setIsolateCareerEmails] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);

  // Dedicated Career & Interview Studio state
  const [careerSubView, setCareerSubView] = useState<'pipeline' | 'profile'>('pipeline');
  const [careerStatusFilter, setCareerStatusFilter] = useState<JobApplicationStatus | 'all'>('all');
  const [careerPortalFilter, setCareerPortalFilter] = useState<
    JobPortalSource | 'Manual' | 'all'
  >('all');
  const [careerDisciplineFilter, setCareerDisciplineFilter] = useState<RoleDiscipline | 'all'>(
    'all'
  );
  const [careerSortBy, setCareerSortBy] = useState<CareerSortBy>('interview_first');
  const [selectedCareerRoleId, setSelectedCareerRoleId] = useState<string | null>(null);
  const [scheduledEventsByThread, setScheduledEventsByThread] = useState<
    Record<string, CalendarEventItem>
  >({});

  const {
    manualRoles,
    roleRecords,
    resumeProfile,
    setResumeProfile,
    addManualRole,
    deleteManualRole,
    updateManualRoleStatus,
    updateRoleRecord,
  } = useCareerStudioStorage(gmailAddress || user.email);

  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [focusReplyNonce, setFocusReplyNonce] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<ConfirmationAction | null>(null);
  const [isApplyingAction, setIsApplyingAction] = useState(false);
  const [integrationsModalOpen, setIntegrationsModalOpen] = useState(false);

  const [overrides, setOverrides] = useState<Record<string, TriageBucket>>(() =>
    user.email
      ? loadJsonRecord(
          getOverrideStorageKey(user.email),
          {},
          `firstlight:overrides:${user.email.toLowerCase()}`
        )
      : {}
  );
  const [jobStatusOverrides, setJobStatusOverrides] = useState<
    Record<string, JobApplicationStatus>
  >(() =>
    user.email
      ? loadJsonRecord(
          getJobStatusStorageKey(user.email),
          {},
          `firstlight:jobstatus:${user.email.toLowerCase()}`
        )
      : {}
  );
  const [dismissedWaitingIds, setDismissedWaitingIds] = useState<string[]>(() =>
    user.email ? loadJsonRecord(getDismissedStorageKey(user.email), []) : []
  );

  useEffect(() => {
    if (!gmailAddress) return;
    try {
      window.localStorage.setItem(
        getOverrideStorageKey(gmailAddress),
        JSON.stringify(overrides)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [gmailAddress, overrides]);

  useEffect(() => {
    if (!gmailAddress) return;
    try {
      window.localStorage.setItem(
        getJobStatusStorageKey(gmailAddress),
        JSON.stringify(jobStatusOverrides)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [gmailAddress, jobStatusOverrides]);

  useEffect(() => {
    if (!gmailAddress) return;
    try {
      window.localStorage.setItem(
        getDismissedStorageKey(gmailAddress),
        JSON.stringify(dismissedWaitingIds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [gmailAddress, dismissedWaitingIds]);

  const showTransientStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const syncMailbox = useCallback(
    async (days: TimeWindowDays, silent = false, forceAttempt = false) => {
      if (!scopeStatus.gmailGranted && !forceAttempt) {
        setIsLoading(false);
        setIsSyncing(false);
        return;
      }

      if (silent) {
        setIsSyncing(true);
      } else {
        setIsLoading(true);
      }
      setErrorBanner(null);

      try {
        const [profile, threads] = await Promise.all([
          fetchGmailProfile(token),
          fetchRecentThreads(token, days, 40),
        ]);
        const resolvedEmail = profile.emailAddress || user.email || '';
        setGmailAddress(resolvedEmail);
        setRawThreads(threads);

        const loadedIds = new Set(threads.map((t) => t.id));
        const jobThreads = await fetchJobRelatedThreads(token, loadedIds, 45, 30);
        setExtraJobRawThreads(jobThreads);
      } catch (err) {
        if (err instanceof GmailApiError && err.status === 401) {
          onAuthExpired(err.message);
          return;
        }
        if (
          err instanceof GmailApiError &&
          (err.code === 'insufficient_scopes' || err.code === 'permission_denied')
        ) {
          onMarkGmailScopeMissing?.();
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to fetch recent threads from Gmail. Please try again.';
        setErrorBanner(message);
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [token, user.email, scopeStatus.gmailGranted, onAuthExpired, onMarkGmailScopeMissing]
  );

  useEffect(() => {
    syncMailbox(timeWindowDays, false);
  }, [syncMailbox, timeWindowDays]);

  const dismissedSet = useMemo(() => new Set(dismissedWaitingIds), [dismissedWaitingIds]);

  // Deduplicated 45-day pool for Career Studio tracking (includes archived portal confirmations)
  const allThreadsForJobs = useMemo(() => {
    const byId = new Map<string, RawGmailThread>();
    for (const t of rawThreads) byId.set(t.id, t);
    for (const t of extraJobRawThreads) {
      if (!byId.has(t.id)) byId.set(t.id, t);
    }
    return triageThreads(Array.from(byId.values()), gmailAddress, {
      overrides,
      onlyActive: false,
    });
  }, [rawThreads, extraJobRawThreads, gmailAddress, overrides]);

  const allGmailJobItems = useMemo(
    () =>
      extractJobApplications(allThreadsForJobs, {
        statusOverrides: jobStatusOverrides,
      }),
    [allThreadsForJobs, jobStatusOverrides]
  );

  const jobThreadIdSet = useMemo(
    () => new Set(allGmailJobItems.map((item) => item.threadId)),
    [allGmailJobItems]
  );

  const jobItemsByThreadId = useMemo(
    () => new Map(allGmailJobItems.map((item) => [item.threadId, item])),
    [allGmailJobItems]
  );

  // Unified Career Studio roles (45-day Gmail detections + manually added target roles)
  const allCareerRoles = useMemo(
    () =>
      buildUnifiedCareerRoles({
        gmailJobs: allGmailJobItems,
        manualRoles,
        recordsById: roleRecords,
      }),
    [allGmailJobItems, manualRoles, roleRecords]
  );

  const filteredCareerRoles = useMemo(() => {
    const sorted = filterAndSortCareerRoles(allCareerRoles, {
      status: careerStatusFilter,
      portal: careerPortalFilter,
      discipline: careerDisciplineFilter,
      searchQuery,
      sortBy: careerSortBy,
    });
    return unreadOnly
      ? sorted.filter((r) => (r.thread ? r.thread.isUnread : true))
      : sorted;
  }, [
    allCareerRoles,
    careerStatusFilter,
    careerPortalFilter,
    careerDisciplineFilter,
    searchQuery,
    careerSortBy,
    unreadOnly,
  ]);

  const careerInterviewCount = useMemo(
    () => allCareerRoles.filter((r) => r.status === 'interview').length,
    [allCareerRoles]
  );

  const careerDisciplineCounts = useMemo(() => {
    const countsByTrack = new Map<RoleDiscipline, number>();
    for (const role of allCareerRoles) {
      countsByTrack.set(role.roleDiscipline, (countsByTrack.get(role.roleDiscipline) ?? 0) + 1);
    }
    return ALL_ROLE_DISCIPLINES.filter((d) => (countsByTrack.get(d) ?? 0) > 0).map((d) => ({
      discipline: d,
      count: countsByTrack.get(d) ?? 0,
    }));
  }, [allCareerRoles]);

  // Keep selected Career Studio role aligned
  useEffect(() => {
    if (filteredCareerRoles.length === 0) {
      setSelectedCareerRoleId(null);
      return;
    }
    if (
      !selectedCareerRoleId ||
      !filteredCareerRoles.some((r) => r.id === selectedCareerRoleId)
    ) {
      setSelectedCareerRoleId(filteredCareerRoles[0].id);
    }
  }, [filteredCareerRoles, selectedCareerRoleId]);

  // Morning Triage threads (cleanly isolated from job portal updates when isolateCareerEmails is active)
  const rawActiveTriageThreads = useMemo(
    () =>
      triageThreads(rawThreads, gmailAddress, {
        overrides,
        dismissedWaitingIds: dismissedSet,
        onlyActive: true,
      }),
    [rawThreads, gmailAddress, overrides, dismissedSet]
  );

  const activeThreads = useMemo(
    () => isolateMorningTriageThreads(rawActiveTriageThreads, jobThreadIdSet, isolateCareerEmails),
    [rawActiveTriageThreads, jobThreadIdSet, isolateCareerEmails]
  );

  const summary = useMemo(
    () => computeTriageSummary(activeThreads, clearedThreads.length),
    [activeThreads, clearedThreads.length]
  );

  const visibleThreads = useMemo(
    () => filterThreads(activeThreads, clearedThreads, activeQueue, searchQuery, unreadOnly),
    [activeThreads, clearedThreads, activeQueue, searchQuery, unreadOnly]
  );

  useEffect(() => {
    if (visibleThreads.length === 0) {
      setSelectedThreadId(null);
      return;
    }
    if (!selectedThreadId || !visibleThreads.some((t) => t.id === selectedThreadId)) {
      setSelectedThreadId(visibleThreads[0].id);
    }
  }, [visibleThreads, selectedThreadId]);

  useEffect(() => {
    setCheckedIds(new Set());
    setMobileShowDetail(false);
  }, [activeQueue, workspaceSection]);

  const selectedThread = useMemo(
    () => visibleThreads.find((t) => t.id === selectedThreadId) ?? null,
    [visibleThreads, selectedThreadId]
  );

  const selectedJobApplication = useMemo(
    () => (selectedThread ? jobItemsByThreadId.get(selectedThread.id) ?? null : null),
    [selectedThread, jobItemsByThreadId]
  );

  const selectedDetectedInterview = useMemo(() => {
    if (!selectedThread) return null;
    if (selectedJobApplication?.interview) return selectedJobApplication.interview;
    return extractInterviewSchedule(
      selectedThread,
      selectedThread.subject,
      selectedThread.primaryContact.name
    );
  }, [selectedThread, selectedJobApplication]);

  const recordCleared = useCallback((threadsToAdd: TriagedThread[]) => {
    setClearedThreads((prev) => {
      const existing = new Set(prev.map((t) => t.id));
      const additions = threadsToAdd.filter((t) => !existing.has(t.id));
      return [...additions, ...prev];
    });
  }, []);

  const removeRawThreadsByIds = useCallback((ids: Set<string>) => {
    setRawThreads((prev) => prev.filter((t) => !ids.has(t.id)));
    setExtraJobRawThreads((prev) => prev.filter((t) => !ids.has(t.id)));
    setCheckedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  const updateRawThreadLabels = useCallback(
    (ids: Set<string>, addLabels: string[], removeLabels: string[]) => {
      const applyToList = (list: RawGmailThread[]) =>
        list.map((thread) => {
          if (!ids.has(thread.id)) return thread;
          return {
            ...thread,
            messages: thread.messages?.map((msg) => {
              const labelSet = new Set(msg.labelIds ?? []);
              for (const r of removeLabels) labelSet.delete(r);
              for (const a of addLabels) labelSet.add(a);
              return { ...msg, labelIds: Array.from(labelSet) };
            }),
          };
        });

      setRawThreads(applyToList);
      setExtraJobRawThreads(applyToList);
    },
    []
  );

  const handleConfirmPendingAction = async () => {
    if (!pendingAction) return;
    setIsApplyingAction(true);
    setErrorBanner(null);
    try {
      await pendingAction.onConfirm();
      setPendingAction(null);
    } catch (err) {
      setPendingAction(null);
      if (
        (err instanceof GmailApiError || err instanceof CalendarApiError) &&
        err.status === 401
      ) {
        onAuthExpired(err.message);
        return;
      }
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Google Workspace rejected that update. Please try again.'
      );
    } finally {
      setIsApplyingAction(false);
    }
  };

  // --- Mandatory Confirmation-Gated Gmail & Calendar Mutating Handlers ---

  const requestArchiveThreads = useCallback(
    (targets: TriagedThread[]) => {
      if (targets.length === 0) return;
      const inboxTargets = targets.filter((t) => t.inInbox);
      const sentOnlyTargets = targets.filter((t) => !t.inInbox);
      const isSingle = targets.length === 1;

      const previewLines = targets
        .slice(0, 5)
        .map((t) => `${t.primaryContact.name} — ${t.subject}`);
      if (targets.length > 5) {
        previewLines.push(`…and ${targets.length - 5} more threads`);
      }

      setPendingAction({
        title: isSingle
          ? inboxTargets.length === 1
            ? 'Archive this thread in Gmail?'
            : 'Clear this follow-up from Waiting?'
          : `Archive ${targets.length} threads?`,
        description:
          inboxTargets.length > 0
            ? `This removes the Inbox label from ${inboxTargets.length} ${
                inboxTargets.length === 1 ? 'thread' : 'threads'
              } in Gmail${
                sentOnlyTargets.length > 0
                  ? ` and clears ${sentOnlyTargets.length} sent follow-up(s) from today's queue`
                  : ''
              }. Archived threads stay searchable in All Mail.`
            : 'This clears the sent thread from your Waiting on Reply queue for today without deleting it from Gmail Sent.',
        details: previewLines,
        confirmLabel:
          inboxTargets.length > 0
            ? isSingle
              ? 'Archive thread'
              : `Archive ${targets.length} threads`
            : 'Clear follow-up',
        tone: 'primary',
        onConfirm: async () => {
          if (inboxTargets.length > 0) {
            const inboxIds = inboxTargets.map((t) => t.id);
            await archiveThreads(token, inboxIds);
            updateRawThreadLabels(new Set(inboxIds), [], ['INBOX']);
          }
          const waitingOrSentIds = targets
            .filter((t) => !t.inInbox || t.bucket === 'waiting')
            .map((t) => t.id);
          if (waitingOrSentIds.length > 0) {
            setDismissedWaitingIds((prev) => [...new Set([...prev, ...waitingOrSentIds])]);
          }
          setCheckedIds((prev) => {
            const next = new Set(prev);
            targets.forEach((t) => next.delete(t.id));
            return next;
          });
          recordCleared(targets);
          showTransientStatus(
            isSingle
              ? `Cleared "${targets[0].subject}".`
              : `Cleared ${targets.length} threads.`
          );
        },
      });
    },
    [token, recordCleared, updateRawThreadLabels, showTransientStatus]
  );

  const requestToggleRead = useCallback(
    (targets: TriagedThread[], markRead: boolean) => {
      if (targets.length === 0) return;
      const isSingle = targets.length === 1;
      const verb = markRead ? 'read' : 'unread';

      setPendingAction({
        title: isSingle
          ? `Mark this thread as ${verb}?`
          : `Mark ${targets.length} threads as ${verb}?`,
        description: `This updates the ${verb} status directly in your Gmail account.`,
        details: targets.slice(0, 5).map((t) => `${t.primaryContact.name} — ${t.subject}`),
        confirmLabel: markRead ? 'Mark as read' : 'Mark as unread',
        tone: 'primary',
        onConfirm: async () => {
          const ids = targets.map((t) => t.id);
          await setThreadsReadState(token, ids, markRead);
          updateRawThreadLabels(
            new Set(ids),
            markRead ? [] : ['UNREAD'],
            markRead ? ['UNREAD'] : []
          );
          setCheckedIds(new Set());
          showTransientStatus(
            isSingle
              ? `Marked thread as ${verb}.`
              : `Marked ${targets.length} threads as ${verb}.`
          );
        },
      });
    },
    [token, updateRawThreadLabels, showTransientStatus]
  );

  const requestToggleStar = useCallback(
    (target: TriagedThread) => {
      const nextStarred = !target.isStarred;
      setPendingAction({
        title: nextStarred ? 'Star this thread in Gmail?' : 'Remove star from this thread?',
        description: nextStarred
          ? 'Adds the Starred label in Gmail and prioritizes this thread in Action Needed.'
          : 'Removes the Starred label from this thread in Gmail.',
        details: [`${target.primaryContact.name} — ${target.subject}`],
        confirmLabel: nextStarred ? 'Star thread' : 'Remove star',
        tone: 'primary',
        onConfirm: async () => {
          await setThreadStarred(token, target.id, nextStarred);
          updateRawThreadLabels(
            new Set([target.id]),
            nextStarred ? ['STARRED'] : [],
            nextStarred ? [] : ['STARRED']
          );
          showTransientStatus(nextStarred ? 'Starred thread.' : 'Removed star.');
        },
      });
    },
    [token, updateRawThreadLabels, showTransientStatus]
  );

  const requestTrashThread = useCallback(
    (target: TriagedThread) => {
      setPendingAction({
        title: 'Move this thread to Gmail Trash?',
        description:
          'This moves the entire conversation to Trash in your Gmail account. Messages in Trash are permanently removed by Gmail after 30 days.',
        details: [`${target.primaryContact.name} — ${target.subject}`],
        confirmLabel: 'Move to Trash',
        tone: 'danger',
        onConfirm: async () => {
          await trashThreads(token, [target.id]);
          removeRawThreadsByIds(new Set([target.id]));
          showTransientStatus(`Moved "${target.subject}" to Trash.`);
        },
      });
    },
    [token, removeRawThreadsByIds, showTransientStatus]
  );

  const requestSendReply = useCallback(
    (target: TriagedThread, body: string, archiveAfter: boolean) => {
      const recipientEmail = target.replyTarget.email;
      if (!recipientEmail) {
        setErrorBanner('Could not determine a valid reply email address for this thread.');
        return;
      }

      const lastMsg = target.messages[target.messages.length - 1];
      setPendingAction({
        title: archiveAfter ? 'Send reply and archive thread?' : 'Send reply via Gmail?',
        description: archiveAfter
          ? 'Sends this reply from your Gmail account and archives the thread from your Inbox.'
          : 'Sends this reply immediately from your Gmail account and moves the thread to Waiting on Reply.',
        details: [
          `To: ${target.replyTarget.name} <${recipientEmail}>`,
          `Subject: ${/^re:/i.test(target.subject) ? target.subject : `Re: ${target.subject}`}`,
          `Message:\n${body}`,
        ],
        confirmLabel: archiveAfter ? 'Send & Archive' : 'Send reply',
        tone: 'primary',
        onConfirm: async () => {
          await sendThreadReply(token, {
            threadId: target.id,
            to: recipientEmail,
            subject: target.subject,
            body,
            inReplyTo: lastMsg?.messageIdHeader,
            references: lastMsg?.referencesHeader,
          });
          if (archiveAfter && target.inInbox) {
            await archiveThreads(token, [target.id]);
            recordCleared([target]);
          }
          setReplyDrafts((prev) => {
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
          showTransientStatus(
            archiveAfter
              ? `Reply sent and archived "${target.subject}".`
              : `Reply sent to ${target.replyTarget.name}.`
          );
          await syncMailbox(timeWindowDays, true);
        },
      });
    },
    [token, recordCleared, showTransientStatus, syncMailbox, timeWindowDays]
  );

  const requestScheduleInterview = useCallback(
    (threadId: string, input: CreateInterviewEventInput) => {
      const detailLines = [
        `Event: ${input.summary}`,
        `Date & Time: ${input.dateIso} at ${input.startTime24} (${input.durationMinutes} min)`,
      ];
      if (input.locationOrLink?.trim()) {
        detailLines.push(`Location / Link: ${input.locationOrLink.trim()}`);
      }

      setPendingAction({
        title: 'Add interview to Google Calendar?',
        description:
          'Creates this interview event on your primary Google Calendar using your local time zone.',
        details: detailLines,
        confirmLabel: 'Add to Google Calendar',
        tone: 'primary',
        onConfirm: async () => {
          const created = await createInterviewCalendarEvent(token, input);
          setScheduledEventsByThread((prev) => ({
            ...prev,
            [threadId]: created,
          }));
          showTransientStatus(`Added "${created.summary}" to Google Calendar.`);
        },
      });
    },
    [token, showTransientStatus]
  );

  const handleMoveBucket = useCallback(
    (threadId: string, target: TriageBucket | 'auto') => {
      setOverrides((prev) => {
        const next = { ...prev };
        if (target === 'auto') {
          delete next[threadId];
        } else {
          next[threadId] = target;
        }
        return next;
      });
      showTransientStatus(
        target === 'auto'
          ? 'Restored automatic triage grouping.'
          : `Moved thread to ${QUEUE_TITLES[target]}.`
      );
    },
    [showTransientStatus]
  );

  const handleChangeJobStatus = useCallback(
    (threadId: string, status: JobApplicationStatus | 'auto') => {
      setJobStatusOverrides((prev) => {
        const next = { ...prev };
        if (status === 'auto') {
          delete next[threadId];
        } else {
          next[threadId] = status;
        }
        return next;
      });
      showTransientStatus(
        status === 'auto'
          ? 'Restored detected application stage.'
          : `Updated application stage to ${JOB_STATUS_META[status].label}.`
      );
    },
    [showTransientStatus]
  );

  const handleTrackThreadInCareerStudio = useCallback(
    (thread: TriagedThread) => {
      const detectedSlot = extractInterviewSchedule(
        thread,
        thread.subject,
        thread.primaryContact.name
      );
      const hasInterviewSignal =
        Boolean(detectedSlot) ||
        /\b(interview|phone screen|screening call|availability|calendly\.com|cal\.com|meet\.google\.com|zoom\.us)\b/i.test(
          `${thread.subject} ${thread.snippet}`
        );
      const initialStage: JobApplicationStatus = hasInterviewSignal ? 'interview' : 'submitted';

      setJobStatusOverrides((prev) => ({
        ...prev,
        [thread.id]: initialStage,
      }));
      setCareerStatusFilter('all');
      setCareerPortalFilter('all');
      setCareerDisciplineFilter('all');
      setCareerSubView('pipeline');
      setSelectedCareerRoleId(thread.id);
      setWorkspaceSection('career');
      showTransientStatus(
        `Tracked "${thread.subject}" in Career Studio (${JOB_STATUS_META[initialStage].label}).`
      );
    },
    [showTransientStatus]
  );

  // Keyboard shortcuts in Morning Triage
  useEffect(() => {
    if (workspaceSection !== 'triage') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (pendingAction) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'j' || key === 'k') {
        if (visibleThreads.length === 0) return;
        e.preventDefault();
        const currentIdx = visibleThreads.findIndex((t) => t.id === selectedThreadId);
        const nextIdx =
          key === 'j'
            ? Math.min(visibleThreads.length - 1, currentIdx + 1)
            : Math.max(0, currentIdx - 1);
        setSelectedThreadId(visibleThreads[nextIdx].id);
      } else if (key === 'e' && selectedThread && activeQueue !== 'cleared') {
        e.preventDefault();
        requestArchiveThreads([selectedThread]);
      } else if (key === 'm' && selectedThread) {
        e.preventDefault();
        requestToggleRead([selectedThread], selectedThread.isUnread);
      } else if (key === 'r' && selectedThread && activeQueue !== 'cleared') {
        e.preventDefault();
        setFocusReplyNonce((n) => n + 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    workspaceSection,
    pendingAction,
    visibleThreads,
    selectedThreadId,
    selectedThread,
    activeQueue,
    requestArchiveThreads,
    requestToggleRead,
  ]);

  const totalMorningVolume = summary.totalActiveCount + summary.clearedTodayCount;
  const clearedPercent =
    totalMorningVolume > 0
      ? Math.round((summary.clearedTodayCount / totalMorningVolume) * 100)
      : 0;

  return (
    <div className="flex h-screen overflow-hidden bg-[#F8F9FB] text-slate-900">
      <Sidebar
        userEmail={gmailAddress || user.email || ''}
        userDisplayName={user.displayName || ''}
        scopeStatus={scopeStatus}
        isUpdatingAuth={isUpdatingAuth}
        workspaceSection={workspaceSection}
        onChangeWorkspaceSection={setWorkspaceSection}
        activeQueue={activeQueue}
        onSelectQueue={setActiveQueue}
        isolateCareerEmails={isolateCareerEmails}
        onToggleIsolateCareerEmails={setIsolateCareerEmails}
        summary={summary}
        careerTotalCount={allCareerRoles.length}
        careerInterviewCount={careerInterviewCount}
        careerSubView={careerSubView}
        onChangeCareerSubView={setCareerSubView}
        careerDisciplineCounts={careerDisciplineCounts}
        selectedDiscipline={careerDisciplineFilter}
        onSelectDiscipline={setCareerDisciplineFilter}
        timeWindowDays={timeWindowDays}
        onChangeTimeWindow={setTimeWindowDays}
        onOpenIntegrations={() => setIntegrationsModalOpen(true)}
        onSwitchAccount={onSwitchAccount}
        onSignOut={onSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Workspace Header */}
        <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open workspace navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden shrink-0"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">
                {workspaceSection === 'career' ? 'Career Studio' : 'Morning Triage'}
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-base font-semibold text-slate-900">
                {workspaceSection === 'career'
                  ? careerSubView === 'profile'
                    ? 'Resume & Voice AI'
                    : careerDisciplineFilter === 'all'
                    ? 'Role Pipeline & Interview Prep'
                    : careerDisciplineFilter
                  : QUEUE_TITLES[activeQueue]}
              </h1>
            </div>
          </div>

          {/* Search & Unread Filter */}
          <div className="flex flex-1 max-w-md items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="thread-search-input" className="sr-only">
                Search
              </label>
              <input
                id="thread-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  workspaceSection === 'career'
                    ? 'Search role, company, salary, recruiter, or JD...'
                    : 'Search sender, subject, or message...'
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] pr-8 pl-9 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {workspaceSection === 'triage' && (
              <button
                type="button"
                onClick={() => setUnreadOnly((v) => !v)}
                aria-pressed={unreadOnly}
                className={`hidden h-9 items-center rounded-lg border px-3 text-xs font-medium transition-colors sm:inline-flex whitespace-nowrap shrink-0 ${
                  unreadOnly
                    ? 'border-[#0F2942] bg-slate-100 text-[#0F2942]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                Unread only
              </button>
            )}
          </div>

          {/* Primary Sync Action */}
          <button
            type="button"
            onClick={() => syncMailbox(timeWindowDays, true, true)}
            disabled={isLoading || isSyncing}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#0F2942] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 shrink-0 ${isLoading || isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isSyncing ? 'Syncing...' : 'Sync Gmail'}</span>
          </button>
        </header>

        {/* Seamless Missing-Integration Enablement Bar */}
        {!scopeStatus.allGranted && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                {!scopeStatus.gmailGranted && !scopeStatus.calendarGranted
                  ? 'Gmail & Google Calendar checkboxes were not ticked during Google sign-in (or scopes need to be added under Google Auth Platform → Data Access).'
                  : !scopeStatus.calendarGranted
                  ? 'Google Calendar permission box was not checked yet—enable it to check conflicts and schedule interviews.'
                  : scopeStatus.gmailReadOnlyOnly
                  ? 'Only read-only Gmail access was granted—click Open Consent & Tick Gmail to allow gmail.modify.'
                  : 'Gmail permission box was not checked on Google’s sign-in screen—click Open Consent & Tick Gmail and tick "View and modify your email".'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIntegrationsModalOpen(true)}
                className="rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/60 whitespace-nowrap shrink-0"
              >
                Client ID &amp; Scopes
              </button>
              <button
                type="button"
                onClick={onEnableIntegrations}
                disabled={isUpdatingAuth}
                className="rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isUpdatingAuth
                  ? 'Opening Consent...'
                  : !scopeStatus.gmailGranted
                  ? 'Open Consent & Tick Gmail'
                  : 'Enable Calendar'}
              </button>
            </div>
          </div>
        )}

        {/* Inline Error or Transient Confirmation Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs sm:text-sm text-red-800"
          >
            <div className="flex items-start gap-2 max-w-4xl">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onEnableIntegrations}
                disabled={isUpdatingAuth}
                className="rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                Open Consent &amp; Tick Gmail
              </button>
              <button
                type="button"
                onClick={() => setIntegrationsModalOpen(true)}
                className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                Client ID Setup
              </button>
              <button
                type="button"
                onClick={() => syncMailbox(timeWindowDays, false, true)}
                className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {statusMessage && !errorBanner && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs font-medium text-emerald-800"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Dismiss notice"
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* ===================================================================
            SEPARATED WORKSPACE VIEWPORT
            1. Career & Interview Studio (`workspaceSection === 'career'`)
            2. Daily General Morning Inbox Triage (`workspaceSection === 'triage'`)
           =================================================================== */}
        {workspaceSection === 'career' ? (
          <CareerStudioView
            allRoles={allCareerRoles}
            filteredRoles={filteredCareerRoles}
            selectedRoleId={selectedCareerRoleId}
            onSelectRole={setSelectedCareerRoleId}
            statusFilter={careerStatusFilter}
            onChangeStatusFilter={setCareerStatusFilter}
            portalFilter={careerPortalFilter}
            onChangePortalFilter={setCareerPortalFilter}
            disciplineFilter={careerDisciplineFilter}
            onChangeDisciplineFilter={setCareerDisciplineFilter}
            sortBy={careerSortBy}
            onChangeSortBy={setCareerSortBy}
            searchQuery={searchQuery}
            isLoading={isLoading}
            isGmailConnected={true}
            token={token}
            resumeProfile={resumeProfile}
            onChangeResumeProfile={setResumeProfile}
            activeSubView={careerSubView}
            onChangeSubView={setCareerSubView}
            onAddManualRole={(input) => {
              const id = addManualRole(input);
              setSelectedCareerRoleId(id);
              showTransientStatus(`Added "${input.roleTitle}" to Career Studio.`);
            }}
            onDeleteManualRole={(id) => {
              deleteManualRole(id);
              showTransientStatus('Removed manual role from Career Studio.');
            }}
            onUpdateManualRoleStatus={(id, status) => {
              updateManualRoleStatus(id, status);
              showTransientStatus(`Updated stage to ${JOB_STATUS_META[status].label}.`);
            }}
            onChangeGmailJobStatus={handleChangeJobStatus}
            onUpdateRoleRecord={updateRoleRecord}
            scheduledEventsByThread={scheduledEventsByThread}
            onRequestScheduleInterview={requestScheduleInterview}
            onEnableCalendarPermission={onEnableIntegrations}
            onAuthExpired={onAuthExpired}
            onRefreshGmail={() => syncMailbox(timeWindowDays, true, true)}
            replyDrafts={replyDrafts}
            onChangeReplyDraft={(threadId, body) =>
              setReplyDrafts((prev) => ({ ...prev, [threadId]: body }))
            }
            onRequestSendReply={requestSendReply}
          />
        ) : (
          <>
            {/* Morning Triage 4-Column Summary Strip */}
            <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 border-b border-slate-200 bg-white md:grid-cols-4 md:divide-y-0">
              <button
                type="button"
                onClick={() => setActiveQueue('action')}
                className={`px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                  activeQueue === 'action' ? 'bg-slate-50/90' : ''
                }`}
              >
                <p className="text-xs font-medium text-red-700">Action Needed</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {summary.actionCount}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {summary.actionUnreadCount} unread
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveQueue('waiting')}
                className={`px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                  activeQueue === 'waiting' ? 'bg-slate-50/90' : ''
                }`}
              >
                <p className="text-xs font-medium text-amber-700">Waiting on Reply</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {summary.waitingCount}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {summary.waitingOverdueCount} overdue &gt;48h
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveQueue('fyi')}
                className={`px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                  activeQueue === 'fyi' ? 'bg-slate-50/90' : ''
                }`}
              >
                <p className="text-xs font-medium text-slate-600">FYI Newsletters</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {summary.fyiCount}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {summary.fyiUnreadCount} unread
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveQueue('cleared')}
                className={`px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                  activeQueue === 'cleared' ? 'bg-slate-50/90' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-emerald-700">Cleared Today</p>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {clearedPercent}%
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-3">
                  <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {summary.clearedTodayCount}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                      style={{ width: `${clearedPercent}%` }}
                    />
                  </div>
                </div>
              </button>
            </div>

            {/* Morning Triage Master-Detail Split */}
            <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
              <div
                className={`min-h-0 lg:col-span-5 ${
                  mobileShowDetail ? 'hidden lg:block' : 'block'
                }`}
              >
                <ThreadListPane
                  threads={visibleThreads}
                  activeQueue={activeQueue}
                  selectedThreadId={selectedThreadId}
                  checkedIds={checkedIds}
                  isLoading={isLoading}
                  searchQuery={searchQuery}
                  unreadOnly={unreadOnly}
                  timeWindowDays={timeWindowDays}
                  onSelectThread={(id) => {
                    setSelectedThreadId(id);
                    setMobileShowDetail(true);
                  }}
                  onToggleCheck={(id) => {
                    setCheckedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(id)) next.delete(id);
                      else next.add(id);
                      return next;
                    });
                  }}
                  onToggleCheckAll={() => {
                    if (checkedIds.size === visibleThreads.length) {
                      setCheckedIds(new Set());
                    } else {
                      setCheckedIds(new Set(visibleThreads.map((t) => t.id)));
                    }
                  }}
                  onClearChecked={() => setCheckedIds(new Set())}
                  onBulkArchive={requestArchiveThreads}
                  onBulkMarkRead={(targets) => requestToggleRead(targets, true)}
                  onSweepAllFyi={() => {
                    const inboxFyi = visibleThreads.filter((t) => t.inInbox);
                    requestArchiveThreads(inboxFyi);
                  }}
                  onExpandWindow={() => setTimeWindowDays(14)}
                  onRefresh={() => syncMailbox(timeWindowDays, true, true)}
                />
              </div>

              <div
                className={`min-h-0 lg:col-span-7 ${
                  mobileShowDetail ? 'block' : 'hidden lg:block'
                }`}
              >
                <ThreadDetailPane
                  thread={selectedThread}
                  token={token}
                  isClearedView={activeQueue === 'cleared'}
                  isJobsView={false}
                  jobApplication={selectedJobApplication}
                  detectedInterview={selectedDetectedInterview}
                  scheduledEvent={
                    selectedThread ? scheduledEventsByThread[selectedThread.id] ?? null : null
                  }
                  replyDraft={selectedThread ? replyDrafts[selectedThread.id] ?? '' : ''}
                  onChangeReplyDraft={(val) => {
                    if (!selectedThread) return;
                    setReplyDrafts((prev) => ({ ...prev, [selectedThread.id]: val }));
                  }}
                  focusReplyNonce={focusReplyNonce}
                  onBackMobile={() => setMobileShowDetail(false)}
                  onArchiveThread={(t) => requestArchiveThreads([t])}
                  onToggleRead={(t) => requestToggleRead([t], t.isUnread)}
                  onToggleStar={requestToggleStar}
                  onTrashThread={requestTrashThread}
                  onMoveBucket={handleMoveBucket}
                  onChangeJobStatus={handleChangeJobStatus}
                  onTrackInCareerStudio={handleTrackThreadInCareerStudio}
                  onOpenInCareerStudio={(threadId) => {
                    setCareerSubView('pipeline');
                    setSelectedCareerRoleId(threadId);
                    setWorkspaceSection('career');
                  }}
                  onRequestScheduleInterview={requestScheduleInterview}
                  onEnableCalendarPermission={onEnableIntegrations}
                  onAuthExpired={onAuthExpired}
                  onRequestSendReply={requestSendReply}
                />
              </div>
            </main>
          </>
        )}
      </div>

      <AccountIntegrationsModal
        open={integrationsModalOpen}
        userEmail={gmailAddress || user.email || ''}
        userDisplayName={user.displayName || ''}
        authSource={user.authSource}
        savedCustomClientId={savedCustomClientId}
        scopeStatus={scopeStatus}
        isBusy={isUpdatingAuth}
        onClose={() => setIntegrationsModalOpen(false)}
        onSwitchAccount={() => {
          setIntegrationsModalOpen(false);
          onSwitchAccount();
        }}
        onEnableIntegrations={onEnableIntegrations}
        onSaveCustomClientId={onSaveCustomClientId}
        onClearCustomClientId={onClearCustomClientId}
      />

      <ConfirmationModal
        action={pendingAction}
        isSubmitting={isApplyingAction}
        onCancel={() => setPendingAction(null)}
        onConfirm={handleConfirmPendingAction}
      />
    </div>
  );
};
