import type {
  DetectedInterviewSlot,
  JobApplicationItem,
  JobApplicationStatus,
  JobPortalSource,
  TriagedThread,
} from './inbox';

export type WorkspaceSection = 'triage' | 'career';

export type RoleDiscipline =
  | 'Frontend Engineering'
  | 'Backend & Platform'
  | 'Full-Stack Engineering'
  | 'Data, AI & ML'
  | 'Product & Design'
  | 'Mobile & Desktop'
  | 'DevOps & Security'
  | 'Operations & General';

export type CareerSortBy =
  | 'interview_first'
  | 'recent'
  | 'role_az'
  | 'role_track'
  | 'stage'
  | 'company';

export interface ManualCareerRole {
  id: string;
  roleTitle: string;
  companyName: string;
  portal: JobPortalSource | 'Manual';
  status: JobApplicationStatus;
  roleDiscipline?: RoleDiscipline;
  salaryRange?: string;
  recruiterName?: string;
  recruiterEmail?: string;
  workModeLocation?: string;
  interviewStageFocus?: string;
  jobUrl?: string;
  jobDescriptionText: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface RoleAssessment {
  roleTrack: string;
  seniorityLevel: string;
  roleSummary: string;
  matchingStrengths: string[];
  preparationGaps: string[];
  highValueTalkingPoints: string[];
  questionsForInterviewer: string[];
  generatedAtMs: number;
}

export interface MockInterviewQuestion {
  id: string;
  category: 'Behavioral' | 'Role & Domain' | 'Problem Solving' | 'Culture & Ownership' | 'Custom';
  prompt: string;
  whyAsked: string;
  coachingHint: string;
  roughDraft: string;
  tailoredAnswer: string;
  grammarFixesApplied: string[];
  voiceMatchNotes: string;
  deliveryTip: string;
  updatedAtMs: number;
}

export interface PerRoleWorkspaceRecord {
  customRoleTitle?: string;
  customCompanyName?: string;
  customDiscipline?: RoleDiscipline;
  salaryRange?: string;
  recruiterName?: string;
  recruiterEmail?: string;
  workModeLocation?: string;
  interviewStageFocus?: string;
  jobUrl?: string;
  notes: string;
  jobDescriptionSnippet?: string;
  assessment: RoleAssessment | null;
  mockQuestions: MockInterviewQuestion[];
  updatedAtMs: number;
}

export interface ResumeVoiceProfile {
  candidateName: string;
  candidateHeadline: string;
  summary: string;
  coreSkills: string[];
  experienceHighlights: string[];
  rawResumeText: string;
  sourceFileName: string;
  voiceSample: string;
  speakingStyleNotes: string;
  updatedAtMs: number | null;
}

export interface UnifiedCareerRole {
  id: string; // threadId for Gmail-detected items, or manual id (`manual:...`)
  sourceType: 'gmail' | 'manual';
  roleTitle: string;
  companyName: string;
  roleDiscipline: RoleDiscipline;
  autoDiscipline: RoleDiscipline;
  portal: JobPortalSource | 'Manual';
  status: JobApplicationStatus;
  isManuallyUpdatedStatus: boolean;
  statusReason: string;
  latestDateMs: number;
  salaryRange: string;
  recruiterName: string;
  recruiterEmail: string;
  workModeLocation: string;
  interviewStageFocus: string;
  jobUrl: string;
  notes: string;
  jobDescriptionSnippet: string;
  assessment: RoleAssessment | null;
  mockQuestions: MockInterviewQuestion[];
  interview: DetectedInterviewSlot | null;
  thread: TriagedThread | null;
  gmailJobItem: JobApplicationItem | null;
}
