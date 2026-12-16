import type {
  MockInterviewQuestion,
  ResumeVoiceProfile,
  RoleAssessment,
} from '../types/career';

export class CareerAiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CareerAiError';
    this.status = status;
  }
}

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // non-json response
  }

  if (!res.ok) {
    const errMsg =
      (data as { error?: string } | null)?.error ||
      `AI Career Studio request failed (HTTP ${res.status}).`;
    throw new CareerAiError(errMsg, res.status);
  }

  return data as T;
}

export interface ScannedResumeResult {
  candidateName: string;
  candidateHeadline: string;
  summary: string;
  coreSkills: string[];
  experienceHighlights: string[];
}

export async function scanResumeWithAi(input: {
  mimeType?: string;
  base64Data?: string;
  resumeText?: string;
}): Promise<ScannedResumeResult> {
  return postJson<ScannedResumeResult>('/api/career/scan-resume', input);
}

export async function assessJobRoleWithAi(input: {
  roleTitle: string;
  companyName: string;
  roleDiscipline: string;
  emailOrJdContext: string;
  userNotes: string;
  resumeProfile: Pick<
    ResumeVoiceProfile,
    'summary' | 'coreSkills' | 'experienceHighlights'
  >;
}): Promise<Omit<RoleAssessment, 'generatedAtMs'>> {
  return postJson<Omit<RoleAssessment, 'generatedAtMs'>>('/api/career/assess-role', input);
}

export interface GeneratedQuestionItem {
  category: MockInterviewQuestion['category'];
  prompt: string;
  whyAsked: string;
  coachingHint: string;
}

export async function generateMockQuestionsWithAi(input: {
  roleTitle: string;
  companyName: string;
  roleDiscipline: string;
  emailOrJdContext: string;
  userNotes: string;
  resumeProfile: Pick<
    ResumeVoiceProfile,
    'summary' | 'coreSkills' | 'experienceHighlights'
  >;
}): Promise<{ questions: GeneratedQuestionItem[] }> {
  return postJson<{ questions: GeneratedQuestionItem[] }>(
    '/api/career/generate-questions',
    input
  );
}

export interface TailoredAnswerResponse {
  tailoredAnswer: string;
  grammarFixesApplied: string[];
  voiceMatchNotes: string;
  deliveryTip: string;
}

export async function tailorInterviewAnswerWithAi(input: {
  roleTitle: string;
  companyName: string;
  question: string;
  roughAnswer: string;
  voiceSample: string;
  speakingStyleNotes: string;
  resumeProfile: Pick<
    ResumeVoiceProfile,
    'summary' | 'coreSkills' | 'experienceHighlights'
  >;
}): Promise<TailoredAnswerResponse> {
  return postJson<TailoredAnswerResponse>('/api/career/tailor-answer', input);
}
