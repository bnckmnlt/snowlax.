import type {
  CareerSortBy,
  ManualCareerRole,
  PerRoleWorkspaceRecord,
  ResumeVoiceProfile,
  RoleDiscipline,
  UnifiedCareerRole,
} from '../types/career';
import type {
  JobApplicationItem,
  JobApplicationStatus,
  JobPortalSource,
  TriagedThread,
} from '../types/inbox';

export const ALL_ROLE_DISCIPLINES: readonly RoleDiscipline[] = [
  'Frontend Engineering',
  'Full-Stack Engineering',
  'Backend & Platform',
  'Data, AI & ML',
  'Product & Design',
  'Mobile & Desktop',
  'DevOps & Security',
  'Operations & General',
] as const;

const DISCIPLINE_PATTERNS: Array<{ discipline: RoleDiscipline; re: RegExp }> = [
  {
    discipline: 'Mobile & Desktop',
    re: /\b(ios|android|mobile|react native|flutter|swift|kotlin|tauri|electron|desktop)\b/i,
  },
  {
    discipline: 'Data, AI & ML',
    re: /\b(machine learning|ml\b|ai\b|artificial intelligence|llm|nlp|data scientist|data engineer|data analyst|analytics|research scientist|deep learning)\b/i,
  },
  {
    discipline: 'DevOps & Security',
    re: /\b(devops|sre|site reliability|security|infosec|cybersecurity|cloud architect|kubernetes|infrastructure|platform security)\b/i,
  },
  {
    discipline: 'Product & Design',
    re: /\b(product designer|ux|ui\/ux|ui designer|design system|graphic designer|brand designer|product manager|technical product manager|pm\b|program manager|scrum)\b/i,
  },
  {
    discipline: 'Full-Stack Engineering',
    re: /\b(full[- ]?stack|fullstack|founding engineer|product engineer|forward deployed)\b/i,
  },
  {
    discipline: 'Frontend Engineering',
    re: /\b(front[- ]?end|frontend|web developer|ui engineer|react|vue|angular|typescript ui|design engineer)\b/i,
  },
  {
    discipline: 'Backend & Platform',
    re: /\b(back[- ]?end|backend|distributed systems|api engineer|platform engineer|systems engineer|golang|rust|java developer|python developer|node\.?js|software engineer|swe\b|software developer)\b/i,
  },
];

export function classifyRoleDiscipline(roleTitle: string, contextText = ''): RoleDiscipline {
  // Check explicit roleTitle first so incidental body keywords don't override an explicit title
  for (const matcher of DISCIPLINE_PATTERNS) {
    if (matcher.re.test(roleTitle)) {
      return matcher.discipline;
    }
  }
  if (contextText) {
    for (const matcher of DISCIPLINE_PATTERNS) {
      if (matcher.re.test(contextText)) {
        return matcher.discipline;
      }
    }
  }
  return 'Operations & General';
}

const STAGE_RANK: Record<JobApplicationStatus, number> = {
  interview: 1,
  offer: 2,
  viewed: 3,
  submitted: 4,
  rejected: 5,
};

export function buildUnifiedCareerRoles(params: {
  gmailJobs: JobApplicationItem[];
  manualRoles: ManualCareerRole[];
  recordsById: Record<string, PerRoleWorkspaceRecord>;
}): UnifiedCareerRole[] {
  const { gmailJobs, manualRoles, recordsById } = params;
  const unified: UnifiedCareerRole[] = [];

  for (const job of gmailJobs) {
    const rec = recordsById[job.threadId];
    const resolvedTitle = rec?.customRoleTitle?.trim() || job.roleTitle;
    const resolvedCompany = rec?.customCompanyName?.trim() || job.companyName;
    const autoDiscipline = classifyRoleDiscipline(
      resolvedTitle,
      `${job.thread.subject} ${job.thread.snippet}`
    );

    unified.push({
      id: job.threadId,
      sourceType: 'gmail',
      roleTitle: resolvedTitle,
      companyName: resolvedCompany,
      roleDiscipline: rec?.customDiscipline ?? autoDiscipline,
      autoDiscipline,
      portal: job.portal,
      status: job.status,
      isManuallyUpdatedStatus: job.isManuallyUpdated,
      statusReason: job.statusReason,
      latestDateMs: job.latestDateMs,
      salaryRange: rec?.salaryRange ?? '',
      recruiterName: rec?.recruiterName ?? job.detectedRecruiterName ?? '',
      recruiterEmail: rec?.recruiterEmail ?? job.detectedRecruiterEmail ?? '',
      workModeLocation: rec?.workModeLocation ?? '',
      interviewStageFocus: rec?.interviewStageFocus ?? '',
      jobUrl: rec?.jobUrl ?? '',
      notes: rec?.notes ?? '',
      jobDescriptionSnippet: rec?.jobDescriptionSnippet ?? '',
      assessment: rec?.assessment ?? null,
      mockQuestions: rec?.mockQuestions ?? [],
      interview: job.interview,
      thread: job.thread,
      gmailJobItem: job,
    });
  }

  for (const manual of manualRoles) {
    const rec = recordsById[manual.id];
    const resolvedTitle = rec?.customRoleTitle?.trim() || manual.roleTitle;
    const resolvedCompany = rec?.customCompanyName?.trim() || manual.companyName;
    const autoDiscipline = classifyRoleDiscipline(resolvedTitle, manual.jobDescriptionText);

    unified.push({
      id: manual.id,
      sourceType: 'manual',
      roleTitle: resolvedTitle,
      companyName: resolvedCompany,
      roleDiscipline: rec?.customDiscipline ?? manual.roleDiscipline ?? autoDiscipline,
      autoDiscipline,
      portal: manual.portal,
      status: manual.status,
      isManuallyUpdatedStatus: false,
      statusReason: 'Added in Career Studio',
      latestDateMs: manual.updatedAtMs || manual.createdAtMs,
      salaryRange: rec?.salaryRange ?? manual.salaryRange ?? '',
      recruiterName: rec?.recruiterName ?? manual.recruiterName ?? '',
      recruiterEmail: rec?.recruiterEmail ?? manual.recruiterEmail ?? '',
      workModeLocation: rec?.workModeLocation ?? manual.workModeLocation ?? '',
      interviewStageFocus: rec?.interviewStageFocus ?? manual.interviewStageFocus ?? '',
      jobUrl: rec?.jobUrl ?? manual.jobUrl ?? '',
      notes: rec?.notes ?? '',
      jobDescriptionSnippet: rec?.jobDescriptionSnippet ?? manual.jobDescriptionText,
      assessment: rec?.assessment ?? null,
      mockQuestions: rec?.mockQuestions ?? [],
      interview: null,
      thread: null,
      gmailJobItem: null,
    });
  }

  return unified;
}

/**
 * Formats all focused structured role fields into clean context lines for
 * Gemini Role Fit Assessment and Mock Interview Question generation.
 */
export function formatStructuredRoleContext(role: UnifiedCareerRole): string {
  const lines: string[] = [];
  if (role.salaryRange.trim()) {
    lines.push(`Compensation / Salary Band: ${role.salaryRange.trim()}`);
  }
  if (role.workModeLocation.trim()) {
    lines.push(`Work Mode & Location: ${role.workModeLocation.trim()}`);
  }
  if (role.recruiterName.trim() || role.recruiterEmail.trim()) {
    const contact = [role.recruiterName.trim(), role.recruiterEmail.trim()]
      .filter(Boolean)
      .join(' · ');
    lines.push(`Recruiter / Hiring Contact: ${contact}`);
  }
  if (role.interviewStageFocus.trim()) {
    lines.push(`Current Interview Stage / Focus: ${role.interviewStageFocus.trim()}`);
  }
  if (role.jobUrl.trim()) {
    lines.push(`Job Posting URL: ${role.jobUrl.trim()}`);
  }
  if (role.notes.trim()) {
    lines.push(`Additional Prep Notes: ${role.notes.trim()}`);
  }
  return lines.join('\n');
}

export function filterAndSortCareerRoles(
  roles: UnifiedCareerRole[],
  filters: {
    status: JobApplicationStatus | 'all';
    portal: JobPortalSource | 'Manual' | 'all';
    discipline: RoleDiscipline | 'all';
    searchQuery: string;
    sortBy: CareerSortBy;
  }
): UnifiedCareerRole[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = roles.filter((item) => {
    if (filters.status !== 'all' && item.status !== filters.status) {
      return false;
    }
    if (filters.portal !== 'all' && item.portal !== filters.portal) {
      return false;
    }
    if (filters.discipline !== 'all' && item.roleDiscipline !== filters.discipline) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      item.roleTitle,
      item.companyName,
      item.roleDiscipline,
      item.portal,
      item.status,
      item.salaryRange,
      item.recruiterName,
      item.recruiterEmail,
      item.workModeLocation,
      item.interviewStageFocus,
      item.jobUrl,
      item.notes,
      item.jobDescriptionSnippet,
      item.thread?.subject ?? '',
      item.thread?.snippet ?? '',
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'role_az') {
      const cmp = a.roleTitle.localeCompare(b.roleTitle, undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp;
      return b.latestDateMs - a.latestDateMs;
    }

    if (filters.sortBy === 'role_track') {
      const trackCmp = a.roleDiscipline.localeCompare(b.roleDiscipline, undefined, {
        sensitivity: 'base',
      });
      if (trackCmp !== 0) return trackCmp;
      const roleCmp = a.roleTitle.localeCompare(b.roleTitle, undefined, { sensitivity: 'base' });
      if (roleCmp !== 0) return roleCmp;
      return b.latestDateMs - a.latestDateMs;
    }

    if (filters.sortBy === 'interview_first') {
      const aInt = a.status === 'interview' || Boolean(a.interview) ? 0 : 1;
      const bInt = b.status === 'interview' || Boolean(b.interview) ? 0 : 1;
      if (aInt !== bInt) return aInt - bInt;
      return b.latestDateMs - a.latestDateMs;
    }

    if (filters.sortBy === 'stage') {
      const rankDiff = STAGE_RANK[a.status] - STAGE_RANK[b.status];
      if (rankDiff !== 0) return rankDiff;
      return b.latestDateMs - a.latestDateMs;
    }

    if (filters.sortBy === 'company') {
      const cmp = a.companyName.localeCompare(b.companyName, undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp;
      return b.latestDateMs - a.latestDateMs;
    }

    return b.latestDateMs - a.latestDateMs;
  });
}

/**
 * Keeps general Morning Triage lanes (Action Needed, Waiting on Reply, FYI Newsletters)
 * focused on daily correspondence & newsletters by isolating job-application threads
 * into the dedicated Career & Interview Studio when `isolateCareerEmails` is enabled.
 */
export function isolateMorningTriageThreads(
  threads: TriagedThread[],
  jobThreadIds: ReadonlySet<string>,
  isolateCareerEmails: boolean
): TriagedThread[] {
  if (!isolateCareerEmails || jobThreadIds.size === 0) {
    return threads;
  }
  return threads.filter((t) => !jobThreadIds.has(t.id));
}

export function createEmptyResumeVoiceProfile(): ResumeVoiceProfile {
  return {
    candidateName: '',
    candidateHeadline: '',
    summary: '',
    coreSkills: [],
    experienceHighlights: [],
    rawResumeText: '',
    sourceFileName: '',
    voiceSample: '',
    speakingStyleNotes: 'Conversational, first-person, clear spoken sentences without stiff buzzwords.',
    updatedAtMs: null,
  };
}

export function isResumeProfileReady(profile: ResumeVoiceProfile): boolean {
  return Boolean(
    profile.summary.trim() ||
      profile.coreSkills.length > 0 ||
      profile.experienceHighlights.length > 0 ||
      profile.rawResumeText.trim()
  );
}
