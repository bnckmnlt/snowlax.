import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  FileText,
  MessageSquare,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CareerSortBy,
  ManualCareerRole,
  MockInterviewQuestion,
  PerRoleWorkspaceRecord,
  ResumeVoiceProfile,
  RoleAssessment,
  RoleDiscipline,
  UnifiedCareerRole,
} from '../types/career';
import type {
  CalendarEventItem,
  DetectedInterviewSlot,
  JobApplicationStatus,
  JobPortalSource,
  TriagedThread,
} from '../types/inbox';
import type { CreateInterviewEventInput } from '../services/calendarApi';
import {
  assessJobRoleWithAi,
  generateMockQuestionsWithAi,
  tailorInterviewAnswerWithAi,
} from '../services/careerAiApi';
import {
  ALL_ROLE_DISCIPLINES,
  formatStructuredRoleContext,
  isResumeProfileReady,
} from '../utils/careerStudio';
import { formatFullTimestamp, formatRelativeTime } from '../utils/gmailFormat';
import { FormattedEmailBody } from './FormattedEmailBody';
import { InterviewSchedulerCard } from './InterviewSchedulerCard';
import { JOB_STATUS_META } from './JobApplicationsPane';
import { ResumeVoiceProfilePanel } from './ResumeVoiceProfilePanel';

interface CareerStudioViewProps {
  allRoles: UnifiedCareerRole[];
  filteredRoles: UnifiedCareerRole[];
  selectedRoleId: string | null;
  onSelectRole: (id: string) => void;
  statusFilter: JobApplicationStatus | 'all';
  onChangeStatusFilter: (status: JobApplicationStatus | 'all') => void;
  portalFilter: JobPortalSource | 'Manual' | 'all';
  onChangePortalFilter: (portal: JobPortalSource | 'Manual' | 'all') => void;
  disciplineFilter: RoleDiscipline | 'all';
  onChangeDisciplineFilter: (discipline: RoleDiscipline | 'all') => void;
  sortBy: CareerSortBy;
  onChangeSortBy: (sort: CareerSortBy) => void;
  searchQuery: string;
  isLoading: boolean;
  isGmailConnected: boolean;
  token: string | null;
  resumeProfile: ResumeVoiceProfile;
  onChangeResumeProfile: (next: ResumeVoiceProfile) => void;
  activeSubView: 'pipeline' | 'profile';
  onChangeSubView: (sub: 'pipeline' | 'profile') => void;
  onAddManualRole: (role: Omit<ManualCareerRole, 'id' | 'createdAtMs' | 'updatedAtMs'>) => void;
  onDeleteManualRole: (id: string) => void;
  onUpdateManualRoleStatus: (id: string, status: JobApplicationStatus) => void;
  onChangeGmailJobStatus: (threadId: string, status: JobApplicationStatus | 'auto') => void;
  onUpdateRoleRecord: (
    roleId: string,
    updater: (prev: PerRoleWorkspaceRecord) => PerRoleWorkspaceRecord
  ) => void;
  scheduledEventsByThread: Record<string, CalendarEventItem>;
  onRequestScheduleInterview?: (threadId: string, input: CreateInterviewEventInput) => void;
  onEnableCalendarPermission?: () => void;
  onAuthExpired?: (reason: string) => void;
  onConnectGoogle?: () => void;
  onRefreshGmail?: () => void;
  replyDrafts?: Record<string, string>;
  onChangeReplyDraft?: (threadId: string, body: string) => void;
  onRequestSendReply?: (thread: TriagedThread, body: string, archiveAfter: boolean) => void;
}

const PORTAL_FILTER_OPTIONS: Array<{ value: JobPortalSource | 'Manual' | 'all'; label: string }> = [
  { value: 'all', label: 'All Sources' },
  { value: 'Indeed', label: 'Indeed' },
  { value: 'JobStreet', label: 'JobStreet / SEEK' },
  { value: 'LinkedIn', label: 'LinkedIn' },
  { value: 'Greenhouse', label: 'Greenhouse' },
  { value: 'Lever', label: 'Lever' },
  { value: 'Workday', label: 'Workday' },
  { value: 'Glassdoor', label: 'Glassdoor' },
  { value: 'Direct', label: 'Direct Company' },
  { value: 'Manual', label: 'Added Manually' },
];

function createDefaultRecord(): PerRoleWorkspaceRecord {
  return {
    notes: '',
    assessment: null,
    mockQuestions: [],
    updatedAtMs: Date.now(),
  };
}

function buildManualInterviewSlot(role: UnifiedCareerRole): DetectedInterviewSlot {
  const nextBiz = new Date();
  nextBiz.setDate(nextBiz.getDate() + 1);
  if (nextBiz.getDay() === 6) nextBiz.setDate(nextBiz.getDate() + 2);
  if (nextBiz.getDay() === 0) nextBiz.setDate(nextBiz.getDate() + 1);
  const y = nextBiz.getFullYear();
  const m = String(nextBiz.getMonth() + 1).padStart(2, '0');
  const d = String(nextBiz.getDate()).padStart(2, '0');
  return {
    hasInterviewCue: true,
    confidence: 'medium',
    suggestedTitle: `Interview: ${role.roleTitle} — ${role.companyName}`,
    dateIso: `${y}-${m}-${d}`,
    startTime24: '10:00',
    durationMinutes: 45,
    meetingLink: '',
    matchedText: 'Stage set to Interview — pick date & time to check Google Calendar conflicts',
    hasExplicitDateTime: false,
  };
}

export const CareerStudioView: React.FC<CareerStudioViewProps> = ({
  allRoles,
  filteredRoles,
  selectedRoleId,
  onSelectRole,
  statusFilter,
  onChangeStatusFilter,
  portalFilter,
  onChangePortalFilter,
  disciplineFilter,
  onChangeDisciplineFilter,
  sortBy,
  onChangeSortBy,
  searchQuery,
  isLoading,
  isGmailConnected,
  token,
  resumeProfile,
  onChangeResumeProfile,
  activeSubView,
  onChangeSubView,
  onAddManualRole,
  onDeleteManualRole,
  onUpdateManualRoleStatus,
  onChangeGmailJobStatus,
  onUpdateRoleRecord,
  scheduledEventsByThread,
  onRequestScheduleInterview,
  onEnableCalendarPermission,
  onAuthExpired,
  onConnectGoogle,
  onRefreshGmail,
  replyDrafts = {},
  onChangeReplyDraft,
  onRequestSendReply,
}) => {
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [detailTab, setDetailTab] = useState<'overview' | 'mock' | 'email'>('overview');

  // Add manual role form state
  const [showAddRoleModal, setShowAddRoleModal] = useState(false);
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newRoleStatus, setNewRoleStatus] = useState<JobApplicationStatus>('submitted');
  const [newRolePortal, setNewRolePortal] = useState<JobPortalSource | 'Manual'>('Direct');
  const [newRoleSalary, setNewRoleSalary] = useState('');
  const [newRoleRecruiter, setNewRoleRecruiter] = useState('');
  const [newRoleWorkMode, setNewRoleWorkMode] = useState('');
  const [newRoleJd, setNewRoleJd] = useState('');
  const [addRoleError, setAddRoleError] = useState<string | null>(null);

  // Inline editable title/company drafts synced per selected role
  const [titleDraft, setTitleDraft] = useState('');
  const [companyDraft, setCompanyDraft] = useState('');

  // AI loading & feedback states
  const [isAssessing, setIsAssessing] = useState(false);
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [tailoringQuestionId, setTailoringQuestionId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [customQuestionInput, setCustomQuestionInput] = useState('');
  const [replyValidationError, setReplyValidationError] = useState<string | null>(null);

  const selectedRole = useMemo(
    () =>
      filteredRoles.find((r) => r.id === selectedRoleId) ??
      allRoles.find((r) => r.id === selectedRoleId) ??
      null,
    [filteredRoles, allRoles, selectedRoleId]
  );

  useEffect(() => {
    setAiError(null);
    setReplyValidationError(null);
    setTitleDraft(selectedRole?.roleTitle ?? '');
    setCompanyDraft(selectedRole?.companyName ?? '');
    if (selectedRole?.sourceType === 'manual' && detailTab === 'email') {
      setDetailTab('overview');
    }
  }, [selectedRole?.id, selectedRole?.sourceType, detailTab]);

  const counts = useMemo(() => {
    const uniqueTracks = new Set(allRoles.map((r) => r.roleDiscipline)).size;
    return {
      all: allRoles.length,
      interview: allRoles.filter((i) => i.status === 'interview').length,
      viewed: allRoles.filter((i) => i.status === 'viewed').length,
      submitted: allRoles.filter((i) => i.status === 'submitted').length,
      offer: allRoles.filter((i) => i.status === 'offer').length,
      rejected: allRoles.filter((i) => i.status === 'rejected').length,
      uniqueTracks,
    };
  }, [allRoles]);

  const profileReady = isResumeProfileReady(resumeProfile);
  const hasVoiceSample = Boolean(resumeProfile.voiceSample.trim());

  const buildEmailOrJdContext = (role: UnifiedCareerRole): string => {
    const parts: string[] = [];
    if (role.jobDescriptionSnippet.trim()) {
      parts.push(`Job Description / Posting:\n${role.jobDescriptionSnippet.trim()}`);
    }
    if (role.thread) {
      const latestMsgs = role.thread.messages.slice(-2);
      const emailText = latestMsgs
        .map((m) => `Subject: ${m.subject}\n${m.bodyText.slice(0, 2000)}`)
        .join('\n---\n');
      parts.push(`Email Thread:\n${emailText}`);
    }
    return parts.join('\n\n');
  };

  const handleAssessRole = async (role: UnifiedCareerRole) => {
    setAiError(null);
    setIsAssessing(true);
    try {
      const res = await assessJobRoleWithAi({
        roleTitle: role.roleTitle,
        companyName: role.companyName,
        roleDiscipline: role.roleDiscipline,
        emailOrJdContext: buildEmailOrJdContext(role),
        userNotes: formatStructuredRoleContext(role),
        resumeProfile: {
          summary: resumeProfile.summary,
          coreSkills: resumeProfile.coreSkills,
          experienceHighlights: resumeProfile.experienceHighlights,
        },
      });
      const assessment: RoleAssessment = {
        ...res,
        generatedAtMs: Date.now(),
      };
      onUpdateRoleRecord(role.id, (prev) => ({
        ...(prev ?? createDefaultRecord()),
        assessment,
        updatedAtMs: Date.now(),
      }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to assess role right now.');
    } finally {
      setIsAssessing(false);
    }
  };

  const handleGenerateMockQuestions = async (role: UnifiedCareerRole) => {
    setAiError(null);
    setIsGeneratingQuestions(true);
    try {
      const res = await generateMockQuestionsWithAi({
        roleTitle: role.roleTitle,
        companyName: role.companyName,
        roleDiscipline: role.roleDiscipline,
        emailOrJdContext: buildEmailOrJdContext(role),
        userNotes: formatStructuredRoleContext(role),
        resumeProfile: {
          summary: resumeProfile.summary,
          coreSkills: resumeProfile.coreSkills,
          experienceHighlights: resumeProfile.experienceHighlights,
        },
      });

      const newItems: MockInterviewQuestion[] = res.questions.map((q, idx) => ({
        id: `q-${Date.now()}-${idx}`,
        category: q.category,
        prompt: q.prompt,
        whyAsked: q.whyAsked,
        coachingHint: q.coachingHint,
        roughDraft: '',
        tailoredAnswer: '',
        grammarFixesApplied: [],
        voiceMatchNotes: '',
        deliveryTip: '',
        updatedAtMs: Date.now(),
      }));

      onUpdateRoleRecord(role.id, (prev) => {
        const base = prev ?? createDefaultRecord();
        return {
          ...base,
          mockQuestions: [...newItems, ...base.mockQuestions],
          updatedAtMs: Date.now(),
        };
      });
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to generate mock interview questions.'
      );
    } finally {
      setIsGeneratingQuestions(false);
    }
  };

  const handleAddCustomQuestion = (role: UnifiedCareerRole) => {
    const trimmed = customQuestionInput.trim();
    if (!trimmed) return;
    const customQ: MockInterviewQuestion = {
      id: `q-custom-${Date.now()}`,
      category: 'Custom',
      prompt: trimmed,
      whyAsked: 'Custom practice question added for this interview.',
      coachingHint: 'Write how you would naturally answer aloud, then click Tailor & Fix Grammar in My Voice.',
      roughDraft: '',
      tailoredAnswer: '',
      grammarFixesApplied: [],
      voiceMatchNotes: '',
      deliveryTip: '',
      updatedAtMs: Date.now(),
    };
    onUpdateRoleRecord(role.id, (prev) => {
      const base = prev ?? createDefaultRecord();
      return {
        ...base,
        mockQuestions: [customQ, ...base.mockQuestions],
        updatedAtMs: Date.now(),
      };
    });
    setCustomQuestionInput('');
  };

  const handleUpdateMockQuestion = (
    roleId: string,
    questionId: string,
    patch: Partial<MockInterviewQuestion>
  ) => {
    onUpdateRoleRecord(roleId, (prev) => {
      const base = prev ?? createDefaultRecord();
      return {
        ...base,
        mockQuestions: base.mockQuestions.map((q) =>
          q.id === questionId ? { ...q, ...patch, updatedAtMs: Date.now() } : q
        ),
        updatedAtMs: Date.now(),
      };
    });
  };

  const handleDeleteMockQuestion = (roleId: string, questionId: string) => {
    onUpdateRoleRecord(roleId, (prev) => {
      const base = prev ?? createDefaultRecord();
      return {
        ...base,
        mockQuestions: base.mockQuestions.filter((q) => q.id !== questionId),
        updatedAtMs: Date.now(),
      };
    });
  };

  const handleTailorAnswer = async (
    role: UnifiedCareerRole,
    questionItem: MockInterviewQuestion
  ) => {
    setAiError(null);
    setTailoringQuestionId(questionItem.id);
    try {
      const tailored = await tailorInterviewAnswerWithAi({
        roleTitle: role.roleTitle,
        companyName: role.companyName,
        question: questionItem.prompt,
        roughAnswer: questionItem.roughDraft,
        voiceSample: resumeProfile.voiceSample,
        speakingStyleNotes: resumeProfile.speakingStyleNotes,
        resumeProfile: {
          summary: resumeProfile.summary,
          coreSkills: resumeProfile.coreSkills,
          experienceHighlights: resumeProfile.experienceHighlights,
        },
      });

      handleUpdateMockQuestion(role.id, questionItem.id, {
        tailoredAnswer: tailored.tailoredAnswer,
        grammarFixesApplied: tailored.grammarFixesApplied,
        voiceMatchNotes: tailored.voiceMatchNotes,
        deliveryTip: tailored.deliveryTip,
      });
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Could not tailor interview answer right now.'
      );
    } finally {
      setTailoringQuestionId(null);
    }
  };

  const handleCreateManualRoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newRoleTitle.trim();
    const company = newCompanyName.trim();
    if (!title) {
      setAddRoleError('Enter the job role title (e.g., Senior Frontend Engineer).');
      return;
    }
    setAddRoleError(null);
    onAddManualRole({
      roleTitle: title,
      companyName: company || 'Target Company',
      portal: newRolePortal,
      status: newRoleStatus,
      salaryRange: newRoleSalary.trim(),
      recruiterName: newRoleRecruiter.trim(),
      workModeLocation: newRoleWorkMode.trim(),
      jobDescriptionText: newRoleJd.trim(),
    });
    setNewRoleTitle('');
    setNewCompanyName('');
    setNewRoleSalary('');
    setNewRoleRecruiter('');
    setNewRoleWorkMode('');
    setNewRoleJd('');
    setNewRoleStatus('submitted');
    setNewRolePortal('Direct');
    setShowAddRoleModal(false);
    onChangeSubView('pipeline');
  };

  if (activeSubView === 'profile') {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <ResumeVoiceProfilePanel
          profile={resumeProfile}
          onChangeProfile={onChangeResumeProfile}
          onBackToPipeline={() => onChangeSubView('pipeline')}
        />
      </div>
    );
  }

  const statusTabs: Array<{ id: JobApplicationStatus | 'all'; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'interview', label: 'Interview', count: counts.interview },
    { id: 'viewed', label: 'Viewed', count: counts.viewed },
    { id: 'submitted', label: 'Submitted', count: counts.submitted },
    { id: 'offer', label: 'Offer', count: counts.offer },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
  ];

  const effectiveInterviewSlot =
    selectedRole && isGmailConnected
      ? selectedRole.interview ??
        (selectedRole.status === 'interview' ? buildManualInterviewSlot(selectedRole) : null)
      : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Flat 4-Column Career Studio Summary Strip */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-white lg:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            onChangeStatusFilter(statusFilter === 'interview' ? 'all' : 'interview')
          }
          className={`border-r border-b border-slate-200 px-4 py-3 text-left transition-colors hover:bg-slate-50 lg:border-b-0 ${
            statusFilter === 'interview' ? 'bg-slate-50/90' : ''
          }`}
        >
          <p className="text-xs font-medium text-blue-700">Interviews Ready</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {counts.interview}
            </span>
            <span className="text-xs text-slate-500">Calendar &amp; mock prep</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeSortBy(sortBy === 'role_track' ? 'role_az' : 'role_track')}
          className="border-b border-slate-200 px-4 py-3 text-left transition-colors hover:bg-slate-50 lg:border-r lg:border-b-0"
        >
          <p className="text-xs font-medium text-[#0F2942]">Tracked Roles &amp; Tracks</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
              {counts.all}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              across {counts.uniqueTracks}{' '}
              {counts.uniqueTracks === 1 ? 'discipline' : 'disciplines'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onChangeSubView('profile')}
          className="col-span-2 border-b border-slate-200 px-4 py-3 text-left transition-colors hover:bg-slate-50 sm:col-span-1 sm:border-r sm:border-b-0"
        >
          <p className="text-xs font-medium text-amber-700">Resume &amp; Voice Profile</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-sm font-semibold text-slate-900">
              {profileReady && hasVoiceSample
                ? 'Resume + Voice calibrated'
                : profileReady
                ? 'Resume scanned · Add voice'
                : 'Upload PDF & voice sample'}
            </span>
          </div>
        </button>

        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:col-span-1">
          <button
            type="button"
            onClick={() => setShowAddRoleModal(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Add Role</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSubView('profile')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <Mic className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span>Voice &amp; PDF</span>
          </button>
        </div>
      </div>

      {/* Add Manual Target Role Modal */}
      {showAddRoleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-role-dialog-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2
                id="add-role-dialog-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Add Target Role &amp; Job Description
              </h2>
              <button
                type="button"
                onClick={() => setShowAddRoleModal(false)}
                aria-label="Close add role dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateManualRoleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="manual-role-title" className="block text-xs font-semibold text-slate-700">
                    Role Title
                  </label>
                  <input
                    id="manual-role-title"
                    type="text"
                    value={newRoleTitle}
                    onChange={(e) => {
                      setNewRoleTitle(e.target.value);
                      if (addRoleError) setAddRoleError(null);
                    }}
                    placeholder="e.g., Senior Frontend Engineer"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="manual-company-name" className="block text-xs font-semibold text-slate-700">
                    Company Name
                  </label>
                  <input
                    id="manual-company-name"
                    type="text"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    placeholder="e.g., Stripe"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="manual-role-stage" className="block text-xs font-semibold text-slate-700">
                    Stage
                  </label>
                  <select
                    id="manual-role-stage"
                    value={newRoleStatus}
                    onChange={(e) => setNewRoleStatus(e.target.value as JobApplicationStatus)}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="submitted">Submitted</option>
                    <option value="viewed">Viewed</option>
                    <option value="interview">Interview</option>
                    <option value="offer">Offer</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="manual-role-portal" className="block text-xs font-semibold text-slate-700">
                    Source / Channel
                  </label>
                  <select
                    id="manual-role-portal"
                    value={newRolePortal}
                    onChange={(e) =>
                      setNewRolePortal(e.target.value as JobPortalSource | 'Manual')
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="Direct">Direct Company Email</option>
                    <option value="Manual">Added Manually</option>
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Indeed">Indeed</option>
                    <option value="JobStreet">JobStreet / SEEK</option>
                    <option value="Greenhouse">Greenhouse</option>
                    <option value="Lever">Lever</option>
                    <option value="Workday">Workday</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="manual-role-salary" className="block text-xs font-semibold text-slate-700">
                    Salary / Comp Band
                  </label>
                  <input
                    id="manual-role-salary"
                    type="text"
                    value={newRoleSalary}
                    onChange={(e) => setNewRoleSalary(e.target.value)}
                    placeholder="e.g., $175k–$195k"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 font-mono text-base sm:text-xs text-slate-900 tabular-nums focus:border-[#0F2942] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="manual-role-recruiter" className="block text-xs font-semibold text-slate-700">
                    Recruiter / Contact
                  </label>
                  <input
                    id="manual-role-recruiter"
                    type="text"
                    value={newRoleRecruiter}
                    onChange={(e) => setNewRoleRecruiter(e.target.value)}
                    placeholder="e.g., Elena Rostova"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="manual-role-location" className="block text-xs font-semibold text-slate-700">
                    Work Mode &amp; Location
                  </label>
                  <input
                    id="manual-role-location"
                    type="text"
                    value={newRoleWorkMode}
                    onChange={(e) => setNewRoleWorkMode(e.target.value)}
                    placeholder="e.g., Remote · US"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="manual-role-jd" className="block text-xs font-semibold text-slate-700">
                  Full Job Description (Whole Posting — feeds AI Role Assessment &amp; Mock Questions)
                </label>
                <textarea
                  id="manual-role-jd"
                  rows={5}
                  value={newRoleJd}
                  onChange={(e) => setNewRoleJd(e.target.value)}
                  placeholder="Paste the complete job description as a whole..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs leading-relaxed text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
              </div>

              {addRoleError && (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {addRoleError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddRoleModal(false)}
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5C]"
                >
                  Save Role to Studio
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Master-Detail Career Studio Split */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* ===================================================================
            LEFT PANE: Role List with Sort-by-Role & Role Discipline Filters
           =================================================================== */}
        <section
          aria-label="Tracked job roles"
          className={`flex h-full min-h-0 flex-col border-r border-slate-200 bg-white lg:col-span-5 ${
            mobileShowDetail ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="space-y-2.5 border-b border-slate-200 bg-[#F8F9FB] px-4 py-2.5">
            {/* Stage Segmented Tabs */}
            <div
              className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1"
              role="group"
              aria-label="Filter applications by stage"
            >
              {statusTabs.map((tab) => {
                const active = statusFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeStatusFilter(tab.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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

            {/* Role Discipline, Portal & Sort-by-Role Selectors */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <label htmlFor="career-discipline-filter" className="sr-only">
                  Filter by role discipline
                </label>
                <select
                  id="career-discipline-filter"
                  value={disciplineFilter}
                  onChange={(e) =>
                    onChangeDisciplineFilter(e.target.value as RoleDiscipline | 'all')
                  }
                  className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
                >
                  <option value="all">All Role Tracks</option>
                  {ALL_ROLE_DISCIPLINES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <label htmlFor="career-sort-select" className="sr-only">
                  Sort job roles
                </label>
                <select
                  id="career-sort-select"
                  value={sortBy}
                  onChange={(e) => onChangeSortBy(e.target.value as CareerSortBy)}
                  className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
                >
                  <option value="interview_first">Sort: Interviews first</option>
                  <option value="role_az">Sort: Role title (A–Z)</option>
                  <option value="role_track">Sort: Role track / discipline</option>
                  <option value="stage">Sort: Pipeline stage</option>
                  <option value="company">Sort: Company (A–Z)</option>
                  <option value="recent">Sort: Latest activity</option>
                </select>

                <label htmlFor="career-portal-filter" className="sr-only">
                  Filter by source portal
                </label>
                <select
                  id="career-portal-filter"
                  value={portalFilter}
                  onChange={(e) =>
                    onChangePortalFilter(e.target.value as JobPortalSource | 'Manual' | 'all')
                  }
                  className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
                >
                  {PORTAL_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                {filteredRoles.length} {filteredRoles.length === 1 ? 'role' : 'roles'}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="divide-y divide-slate-200" aria-busy="true">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="px-4 py-3.5">
                    <div className="h-4 w-44 animate-pulse rounded bg-slate-200" />
                    <div className="mt-2 h-3.5 w-28 animate-pulse rounded bg-slate-200" />
                    <div className="mt-2 h-3 w-52 animate-pulse rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : filteredRoles.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-[#F8F9FB] text-slate-500">
                  <Briefcase className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                  {allRoles.length === 0
                    ? 'Start tracking & rehearsing your target roles'
                    : 'No roles match these filters'}
                </h3>
                <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
                  {allRoles.length === 0
                    ? isGmailConnected
                      ? 'No direct company or portal application emails detected in the last 45 days yet. Add a target role manually or click "Track in Career" on any email in Morning Triage.'
                      : 'Add a target role manually right now to run AI Role Assessments and voice-matched mock interviews—or connect Gmail to import direct company, Indeed, JobStreet, and LinkedIn updates.'
                    : searchQuery
                    ? 'Clear your search query or reset filters to view all tracked roles.'
                    : 'Reset your stage, role track, or source filters above.'}
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddRoleModal(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#163B5C] whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Target Role</span>
                  </button>

                  {!isGmailConnected && onConnectGoogle && (
                    <button
                      type="button"
                      onClick={onConnectGoogle}
                      className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Connect Gmail (45d Sync)
                    </button>
                  )}

                  {isGmailConnected && onRefreshGmail && (
                    <button
                      type="button"
                      onClick={onRefreshGmail}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rescan Gmail</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200" role="list">
                {filteredRoles.map((role) => {
                  const isSelected = role.id === selectedRole?.id;
                  const statusMeta = JOB_STATUS_META[role.status];
                  const portalLabel = role.portal === 'Direct' ? 'Direct Company' : role.portal;
                  const salaryText = role.salaryRange.trim();
                  const recruiterText = role.recruiterName.trim();
                  const qCount = role.mockQuestions.length;

                  return (
                    <li
                      key={role.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRole(role.id);
                          setMobileShowDetail(true);
                        }}
                        aria-current={isSelected ? 'true' : undefined}
                        className="w-full px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942]"
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {role.thread?.isStarred && (
                              <Star
                                className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
                                aria-label="Starred"
                              />
                            )}
                            <span className="truncate text-sm font-semibold text-slate-900">
                              {role.roleTitle}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                            {formatRelativeTime(role.latestDateMs)}
                          </span>
                        </div>

                        <p className="mt-0.5 truncate text-xs font-medium text-slate-700">
                          {role.companyName}
                        </p>

                        {/* Clean Unboxed Zero-Pill Metadata Line */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                          <span className={`font-semibold ${statusMeta.colorClass}`}>
                            {statusMeta.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">{role.roleDiscipline}</span>
                          <span aria-hidden="true">·</span>
                          <span>{portalLabel}</span>
                          {salaryText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-medium text-slate-800 tabular-nums">
                                {salaryText}
                              </span>
                            </>
                          )}
                          {recruiterText && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700">{recruiterText}</span>
                            </>
                          )}
                          {qCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#0F2942] tabular-nums">
                                {qCount} Q&amp;A
                              </span>
                            </>
                          )}
                          {role.interview && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                                <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="font-mono tabular-nums">
                                  {role.interview.dateIso}
                                </span>
                              </span>
                            </>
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

        {/* ===================================================================
            RIGHT PANE: Role Assessment, Notes, Mock Interview & Voice Coach
           =================================================================== */}
        <section
          aria-label="Role preparation studio"
          className={`flex h-full min-h-0 flex-col bg-[#F8F9FB] lg:col-span-7 ${
            mobileShowDetail ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {!selectedRole ? (
            <div className="flex h-full flex-col items-center justify-center px-8 text-center">
              <p className="font-display text-base font-semibold text-slate-800">
                Select or add a role to assess fit, write notes, and practice mock interviews
              </p>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Upload your PDF resume and a 2-sentence voice sample once—snowlax. tailors every
                mock interview answer to your natural spoken sentence structure while fixing
                grammar.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddRoleModal(true)}
                  className="min-h-[38px] rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5C]"
                >
                  Add Target Role
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubView('profile')}
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Configure Resume &amp; Voice
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Role Studio Header */}
              <div className="border-b border-slate-200 bg-white px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileShowDetail(false)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 lg:hidden whitespace-nowrap shrink-0"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Roles</span>
                    </button>

                    {/* Segmented Detail Tabs */}
                    <div
                      role="group"
                      aria-label="Role preparation tabs"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailTab('overview')}
                        aria-pressed={detailTab === 'overview'}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          detailTab === 'overview'
                            ? 'bg-white font-semibold text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Role Fit &amp; Details</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDetailTab('mock')}
                        aria-pressed={detailTab === 'mock'}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          detailTab === 'mock'
                            ? 'bg-white font-semibold text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Mic className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                        <span className="tabular-nums">
                          Mock Interview ({selectedRole.mockQuestions.length})
                        </span>
                      </button>

                      {selectedRole.thread && (
                        <button
                          type="button"
                          onClick={() => setDetailTab('email')}
                          aria-pressed={detailTab === 'email'}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            detailTab === 'email'
                              ? 'bg-white font-semibold text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="tabular-nums">
                            Email ({selectedRole.thread.messageCount})
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stage & Role Discipline Editors */}
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="selected-role-discipline" className="sr-only">
                      Role discipline track
                    </label>
                    <select
                      id="selected-role-discipline"
                      value={selectedRole.roleDiscipline}
                      onChange={(e) => {
                        const nextDisc = e.target.value as RoleDiscipline;
                        onUpdateRoleRecord(selectedRole.id, (prev) => ({
                          ...(prev ?? createDefaultRecord()),
                          customDiscipline: nextDisc,
                          updatedAtMs: Date.now(),
                        }));
                      }}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
                    >
                      {ALL_ROLE_DISCIPLINES.map((d) => (
                        <option key={d} value={d}>
                          Track: {d}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="selected-role-stage" className="sr-only">
                      Application stage
                    </label>
                    <select
                      id="selected-role-stage"
                      value={selectedRole.status}
                      onChange={(e) => {
                        const nextStage = e.target.value as JobApplicationStatus;
                        if (selectedRole.sourceType === 'manual') {
                          onUpdateManualRoleStatus(selectedRole.id, nextStage);
                        } else {
                          onChangeGmailJobStatus(selectedRole.id, nextStage);
                        }
                      }}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-[#0F2942] focus:outline-none"
                    >
                      <option value="submitted">Stage: Submitted</option>
                      <option value="viewed">Stage: Viewed</option>
                      <option value="interview">Stage: Interview</option>
                      <option value="offer">Stage: Offer</option>
                      <option value="rejected">Stage: Rejected</option>
                    </select>

                    {selectedRole.sourceType === 'gmail' && selectedRole.isManuallyUpdatedStatus && (
                      <button
                        type="button"
                        onClick={() => onChangeGmailJobStatus(selectedRole.id, 'auto')}
                        title="Restore detected stage"
                        aria-label="Restore detected stage"
                        className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {selectedRole.sourceType === 'manual' && (
                      <button
                        type="button"
                        onClick={() => onDeleteManualRole(selectedRole.id)}
                        aria-label={`Remove ${selectedRole.roleTitle}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Role Title & Unboxed Metadata */}
                <div className="mt-3.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">{selectedRole.companyName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedRole.roleDiscipline}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {selectedRole.portal === 'Direct' ? 'Direct Company' : selectedRole.portal}
                    </span>
                    {selectedRole.salaryRange.trim() && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-medium text-slate-800 tabular-nums">
                          {selectedRole.salaryRange.trim()}
                        </span>
                      </>
                    )}
                    {selectedRole.workModeLocation.trim() && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedRole.workModeLocation.trim()}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${JOB_STATUS_META[selectedRole.status].colorClass}`}
                    >
                      {JOB_STATUS_META[selectedRole.status].label}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold leading-snug text-slate-900">
                    {selectedRole.roleTitle}
                  </h2>
                </div>
              </div>

              {aiError && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 border-b border-red-200 bg-red-50 px-5 py-2.5 text-xs font-medium text-red-800"
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                    <span>{aiError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiError(null)}
                    aria-label="Dismiss error"
                    className="text-red-700 hover:text-red-900"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* =============================================================
                  TAB 1: ROLE FIT ASSESSMENT, CALENDAR SCHEDULER & NOTES
                 ============================================================= */}
              {detailTab === 'overview' && (
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                  {/* Google Calendar Interview Scheduler when connected & applicable */}
                  {effectiveInterviewSlot &&
                    token &&
                    onRequestScheduleInterview &&
                    onEnableCalendarPermission &&
                    onAuthExpired && (
                      <InterviewSchedulerCard
                        threadId={selectedRole.id}
                        token={token}
                        slot={effectiveInterviewSlot}
                        scheduledEvent={scheduledEventsByThread[selectedRole.id] ?? null}
                        onAuthExpired={onAuthExpired}
                        onEnableCalendarPermission={onEnableCalendarPermission}
                        onRequestSchedule={onRequestScheduleInterview}
                      />
                    )}

                  {/* AI Role Assessment Section */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          AI Role Fit &amp; Preparation Assessment
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {profileReady
                            ? 'Evaluates this role against your scanned PDF resume, job details, and notes.'
                            : 'Tip: Scan your PDF resume in Voice & PDF so role assessments match your background.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {!profileReady && (
                          <button
                            type="button"
                            onClick={() => onChangeSubView('profile')}
                            className="min-h-[36px] rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                          >
                            Upload PDF Resume
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAssessRole(selectedRole)}
                          disabled={isAssessing}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {isAssessing
                              ? 'Assessing Role...'
                              : selectedRole.assessment
                              ? 'Refresh Assessment'
                              : 'Assess Job Role'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {selectedRole.assessment ? (
                      <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-700">
                        <div>
                          <p className="text-xs text-slate-500">
                            Detected Track:{' '}
                            <strong className="text-slate-900">
                              {selectedRole.assessment.roleTrack}
                            </strong>{' '}
                            · Seniority:{' '}
                            <strong className="text-slate-900">
                              {selectedRole.assessment.seniorityLevel}
                            </strong>
                          </p>
                          <p className="mt-1.5 text-sm text-slate-800">
                            {selectedRole.assessment.roleSummary}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3.5 sm:grid-cols-2">
                          <div>
                            <p className="font-semibold text-emerald-800">
                              Matching Strengths to Emphasize
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-700">
                              {selectedRole.assessment.matchingStrengths.map((item, i) => (
                                <li key={i}>• {item}</li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <p className="font-semibold text-amber-800">
                              Gaps &amp; Watchouts to Prepare For
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-700">
                              {selectedRole.assessment.preparationGaps.map((item, i) => (
                                <li key={i}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3.5 sm:grid-cols-2">
                          <div>
                            <p className="font-semibold text-slate-900">
                              High-Leverage Talking Points
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-700">
                              {selectedRole.assessment.highValueTalkingPoints.map((item, i) => (
                                <li key={i}>• {item}</li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <p className="font-semibold text-slate-900">
                              Questions to Ask the Interviewer
                            </p>
                            <ul className="mt-1.5 space-y-1 text-slate-700">
                              {selectedRole.assessment.questionsForInterviewer.map((item, i) => (
                                <li key={i}>• {item}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3.5 text-xs text-slate-500">
                        Click <strong>Assess Job Role</strong> to analyze what this position tests
                        for, how your resume aligns, and which talking points to bring into your
                        interview.
                      </p>
                    )}
                  </div>

                  {/* Card 1: Focused Role Details & Hiring Contact */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          Role Details &amp; Hiring Contact
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Focused compensation, recruiter, location, and interview round fields.
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 whitespace-nowrap">
                        Auto-saved on device
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="role-detail-title"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Role Title
                        </label>
                        <input
                          id="role-detail-title"
                          type="text"
                          value={titleDraft}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTitleDraft(val);
                            if (val.trim()) {
                              onUpdateRoleRecord(selectedRole.id, (prev) => ({
                                ...(prev ?? createDefaultRecord()),
                                customRoleTitle: val,
                                updatedAtMs: Date.now(),
                              }));
                            }
                          }}
                          placeholder="e.g., Staff Frontend Engineer"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-company"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Company Name
                        </label>
                        <input
                          id="role-detail-company"
                          type="text"
                          value={companyDraft}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompanyDraft(val);
                            if (val.trim()) {
                              onUpdateRoleRecord(selectedRole.id, (prev) => ({
                                ...(prev ?? createDefaultRecord()),
                                customCompanyName: val,
                                updatedAtMs: Date.now(),
                              }));
                            }
                          }}
                          placeholder="e.g., Linear"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-salary"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Salary / Compensation Band
                        </label>
                        <input
                          id="role-detail-salary"
                          type="text"
                          value={selectedRole.salaryRange}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateRoleRecord(selectedRole.id, (prev) => ({
                              ...(prev ?? createDefaultRecord()),
                              salaryRange: val,
                              updatedAtMs: Date.now(),
                            }));
                          }}
                          placeholder="e.g., $175k–$195k + equity"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 font-mono text-base sm:text-xs text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-location"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Work Mode &amp; Location
                        </label>
                        <input
                          id="role-detail-location"
                          type="text"
                          value={selectedRole.workModeLocation}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateRoleRecord(selectedRole.id, (prev) => ({
                              ...(prev ?? createDefaultRecord()),
                              workModeLocation: val,
                              updatedAtMs: Date.now(),
                            }));
                          }}
                          placeholder="e.g., Remote · US or Hybrid · Manila"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-recruiter"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Recruiter / Hiring Contact Name
                        </label>
                        <input
                          id="role-detail-recruiter"
                          type="text"
                          value={selectedRole.recruiterName}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateRoleRecord(selectedRole.id, (prev) => ({
                              ...(prev ?? createDefaultRecord()),
                              recruiterName: val,
                              updatedAtMs: Date.now(),
                            }));
                          }}
                          placeholder="e.g., Elena Rostova (Talent Lead)"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-recruiter-email"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Recruiter / Contact Email
                        </label>
                        <input
                          id="role-detail-recruiter-email"
                          type="email"
                          value={selectedRole.recruiterEmail}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateRoleRecord(selectedRole.id, (prev) => ({
                              ...(prev ?? createDefaultRecord()),
                              recruiterEmail: val,
                              updatedAtMs: Date.now(),
                            }));
                          }}
                          placeholder="e.g., elena@company.com"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 font-mono text-base sm:text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-stage-focus"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Current Round / Next Step
                        </label>
                        <input
                          id="role-detail-stage-focus"
                          type="text"
                          value={selectedRole.interviewStageFocus}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateRoleRecord(selectedRole.id, (prev) => ({
                              ...(prev ?? createDefaultRecord()),
                              interviewStageFocus: val,
                              updatedAtMs: Date.now(),
                            }));
                          }}
                          placeholder="e.g., Round 2: System Design · Thu 2:30 PM"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="role-detail-url"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Job Posting / Company URL
                        </label>
                        <input
                          id="role-detail-url"
                          type="url"
                          value={selectedRole.jobUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateRoleRecord(selectedRole.id, (prev) => ({
                              ...(prev ?? createDefaultRecord()),
                              jobUrl: val,
                              updatedAtMs: Date.now(),
                            }));
                          }}
                          placeholder="https://company.com/careers/role"
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 font-mono text-base sm:text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="border-t border-slate-100 pt-3.5">
                      <label
                        htmlFor="role-personal-notes"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Additional Prep Notes &amp; Takeaways
                      </label>
                      <textarea
                        id="role-personal-notes"
                        rows={3}
                        value={selectedRole.notes}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdateRoleRecord(selectedRole.id, (prev) => ({
                            ...(prev ?? createDefaultRecord()),
                            notes: val,
                            updatedAtMs: Date.now(),
                          }));
                        }}
                        placeholder="Key takeaways from recruiter chat, team culture notes, or specific stories to highlight..."
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-2.5 text-base sm:text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Card 2: Dedicated Whole Job Description */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <label
                          htmlFor="role-jd-snippet"
                          className="block font-display text-base font-bold text-slate-900"
                        >
                          Full Job Description
                        </label>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Keep the entire job posting here as a whole—feeds AI Role Fit Assessment
                          and Mock Interview Questions.
                        </p>
                      </div>
                      <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {selectedRole.jobDescriptionSnippet.trim()
                          ? `${
                              selectedRole.jobDescriptionSnippet.trim().split(/\s+/).length
                            } words`
                          : 'Whole posting'}
                      </span>
                    </div>

                    <textarea
                      id="role-jd-snippet"
                      rows={9}
                      value={selectedRole.jobDescriptionSnippet}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateRoleRecord(selectedRole.id, (prev) => ({
                          ...(prev ?? createDefaultRecord()),
                          jobDescriptionSnippet: val,
                          updatedAtMs: Date.now(),
                        }));
                      }}
                      placeholder="Paste the complete job description (overview, responsibilities, qualifications, and tech stack) as a whole..."
                      className="w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3.5 py-3 text-base sm:text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* =============================================================
                  TAB 2: MOCK INTERVIEW QUESTIONS & VOICE-MATCHED GRAMMAR COACH
                 ============================================================= */}
              {detailTab === 'mock' && (
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                  {/* Top Generator & Voice Calibration Strip */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900">
                          Mockup Interview Q&amp;A + Voice-Matched Answer Coach
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-600">
                          {hasVoiceSample
                            ? 'Active Voice Sample: snowlax. keeps your natural sentence rhythm while fixing grammar.'
                            : 'Add a 2-sentence voice sample in Voice & PDF so tailored answers mirror how you naturally talk.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onChangeSubView('profile')}
                          className="min-h-[36px] rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          {hasVoiceSample ? 'Edit Voice Sample' : 'Set Voice Sample'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleGenerateMockQuestions(selectedRole)}
                          disabled={isGeneratingQuestions}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {isGeneratingQuestions
                              ? 'Generating Questions...'
                              : 'Generate 4 Mock Questions'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Add Custom Mockup Question */}
                    <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3.5 sm:flex-row">
                      <label htmlFor="custom-mock-question" className="sr-only">
                        Add a custom mock interview question
                      </label>
                      <input
                        id="custom-mock-question"
                        type="text"
                        value={customQuestionInput}
                        onChange={(e) => setCustomQuestionInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomQuestion(selectedRole);
                          }
                        }}
                        placeholder="Or add any custom interview question you want to rehearse (e.g., Tell me about a tough production outage)..."
                        className="h-9 flex-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomQuestion(selectedRole)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add Question</span>
                      </button>
                    </div>
                  </div>

                  {/* Mock Question Cards */}
                  {selectedRole.mockQuestions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
                      <p className="font-display text-sm font-semibold text-slate-900">
                        No mock interview questions added for this role yet
                      </p>
                      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                        Click <strong>Generate 4 Mock Questions</strong> above to create tailored
                        behavioral and technical prompts for {selectedRole.roleTitle}, or type your
                        own question.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {selectedRole.mockQuestions.map((q, idx) => {
                        const isTailoring = tailoringQuestionId === q.id;
                        return (
                          <article
                            key={q.id}
                            className="rounded-xl border border-slate-200 bg-white p-5"
                          >
                            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                              <div>
                                <p className="text-xs text-slate-500">
                                  <span className="font-mono font-semibold text-[#0F2942] tabular-nums">
                                    Q{idx + 1}
                                  </span>{' '}
                                  · <span className="font-medium text-slate-700">{q.category}</span>
                                </p>
                                <h4 className="mt-1 font-display text-sm font-bold text-slate-900">
                                  {q.prompt}
                                </h4>
                                {q.whyAsked && (
                                  <p className="mt-1 text-xs text-slate-500">
                                    Why asked: {q.whyAsked}
                                  </p>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => handleDeleteMockQuestion(selectedRole.id, q.id)}
                                aria-label={`Delete question ${idx + 1}`}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            {/* User's Rough Spoken Thoughts */}
                            <div className="mt-3.5">
                              <label
                                htmlFor={`rough-draft-${q.id}`}
                                className="block text-xs font-semibold text-slate-700"
                              >
                                Your Rough Answer (type how you naturally construct sentences —
                                grammar slips welcome)
                              </label>
                              <textarea
                                id={`rough-draft-${q.id}`}
                                rows={3}
                                value={q.roughDraft}
                                onChange={(e) =>
                                  handleUpdateMockQuestion(selectedRole.id, q.id, {
                                    roughDraft: e.target.value,
                                  })
                                }
                                placeholder={
                                  q.coachingHint ||
                                  'Write your raw spoken answer here (or leave blank to draft a starter answer in your voice sample)...'
                                }
                                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                              />
                            </div>

                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500">
                                Adopts your sentence structure &amp; pronunciation flow while fixing
                                grammar
                              </span>
                              <button
                                type="button"
                                onClick={() => handleTailorAnswer(selectedRole, q)}
                                disabled={isTailoring}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                <Mic className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                                <span>
                                  {isTailoring
                                    ? 'Tailoring in Your Voice...'
                                    : q.roughDraft.trim()
                                    ? 'Tailor & Fix Grammar in My Voice'
                                    : 'Draft Starter Answer in My Voice'}
                                </span>
                              </button>
                            </div>

                            {/* Tailored Voice-Matched Output */}
                            {q.tailoredAnswer && (
                              <div className="mt-4 border-t border-slate-200 pt-3.5 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <label
                                    htmlFor={`tailored-answer-${q.id}`}
                                    className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800"
                                  >
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                      aria-hidden="true"
                                    />
                                    <span>Polished Spoken Answer (In Your Sentence Cadence)</span>
                                  </label>
                                </div>

                                <textarea
                                  id={`tailored-answer-${q.id}`}
                                  rows={4}
                                  value={q.tailoredAnswer}
                                  onChange={(e) =>
                                    handleUpdateMockQuestion(selectedRole.id, q.id, {
                                      tailoredAnswer: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-2 text-base sm:text-xs leading-relaxed text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                                />

                                {q.grammarFixesApplied.length > 0 && (
                                  <div className="text-xs text-slate-600">
                                    <span className="font-semibold text-slate-800">
                                      Grammar &amp; phrasing cleaned up:{' '}
                                    </span>
                                    <span>{q.grammarFixesApplied.join(' · ')}</span>
                                  </div>
                                )}

                                {(q.voiceMatchNotes || q.deliveryTip) && (
                                  <div className="text-xs text-slate-500">
                                    {q.voiceMatchNotes && <span>{q.voiceMatchNotes} </span>}
                                    {q.deliveryTip && (
                                      <span className="font-medium text-slate-700">
                                        Delivery cue: {q.deliveryTip}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* =============================================================
                  TAB 3: GMAIL CONVERSATION & CONFIRMATION-GATED QUICK REPLY
                 ============================================================= */}
              {detailTab === 'email' && selectedRole.thread && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
                    {selectedRole.thread.messages.map((msg) => (
                      <article
                        key={msg.id}
                        className="rounded-xl border border-slate-200 bg-white px-5 py-4"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div>
                            <span className="text-sm font-semibold text-slate-900">
                              {msg.from.name}
                            </span>{' '}
                            <span className="text-xs text-slate-500">{msg.from.email}</span>
                          </div>
                          <time className="font-mono text-xs text-slate-500 tabular-nums">
                            {formatFullTimestamp(msg.dateMs)}
                          </time>
                        </div>
                        <FormattedEmailBody message={msg} />
                      </article>
                    ))}
                  </div>

                  {onRequestSendReply && onChangeReplyDraft && (
                    <div className="border-t border-slate-200 bg-white px-5 py-4">
                      <p className="text-xs text-slate-600">
                        Reply to{' '}
                        <strong className="text-slate-900">
                          {selectedRole.thread.replyTarget.name}
                        </strong>{' '}
                        ({selectedRole.thread.replyTarget.email})
                      </p>
                      <textarea
                        rows={3}
                        value={replyDrafts[selectedRole.thread.id] ?? ''}
                        onChange={(e) => {
                          onChangeReplyDraft(selectedRole.thread!.id, e.target.value);
                          if (replyValidationError) setReplyValidationError(null);
                        }}
                        placeholder="Write a recruiter reply (previewed for confirmation before sending)..."
                        className="mt-2 w-full resize-none rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-2 text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                      />
                      {replyValidationError && (
                        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                          {replyValidationError}
                        </p>
                      )}
                      <div className="mt-2.5 flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            const draft = (replyDrafts[selectedRole.thread!.id] ?? '').trim();
                            if (!draft) {
                              setReplyValidationError('Write a reply message before sending.');
                              return;
                            }
                            onRequestSendReply(selectedRole.thread!, draft, false);
                          }}
                          className="min-h-[36px] rounded-lg bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C]"
                        >
                          Preview &amp; Send Reply
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
