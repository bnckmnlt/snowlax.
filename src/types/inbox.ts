export type TriageBucket = 'action' | 'waiting' | 'fyi';

export type QueueFilter = TriageBucket | 'all' | 'jobs' | 'cleared';

export type TimeWindowDays = 1 | 3 | 7 | 14 | 30;

export type JobApplicationStatus =
  | 'submitted'
  | 'viewed'
  | 'interview'
  | 'offer'
  | 'rejected';

export type JobPortalSource =
  | 'Indeed'
  | 'JobStreet'
  | 'LinkedIn'
  | 'Greenhouse'
  | 'Lever'
  | 'Workday'
  | 'Glassdoor'
  | 'Direct';

export type JobSortBy = 'recent' | 'interview_first' | 'stage' | 'company';

export interface DetectedInterviewSlot {
  hasInterviewCue: boolean;
  confidence: 'high' | 'medium';
  suggestedTitle: string;
  dateIso: string; // YYYY-MM-DD
  startTime24: string; // HH:mm
  durationMinutes: number;
  meetingLink: string;
  matchedText: string;
  hasExplicitDateTime: boolean;
}

export interface JobApplicationItem {
  threadId: string;
  thread: TriagedThread;
  roleTitle: string;
  companyName: string;
  portal: JobPortalSource;
  status: JobApplicationStatus;
  autoStatus: JobApplicationStatus;
  isManuallyUpdated: boolean;
  statusReason: string;
  latestDateMs: number;
  interview: DetectedInterviewSlot | null;
  detectedRecruiterName?: string;
  detectedRecruiterEmail?: string;
}

export interface EmailAttachmentMeta {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  startIso: string;
  endIso: string;
  htmlLink?: string;
  hangoutLink?: string;
  location?: string;
  isAllDay: boolean;
}

export interface EmailAddress {
  name: string;
  email: string;
  raw: string;
}

export interface GmailHeader {
  name: string;
  value: string;
}

export interface GmailMessagePart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: {
    size?: number;
    data?: string;
    attachmentId?: string;
  };
  parts?: GmailMessagePart[];
}

export interface RawGmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
}

export interface RawGmailThread {
  id: string;
  historyId?: string;
  snippet?: string;
  messages?: RawGmailMessage[];
}

export interface ParsedMessage {
  id: string;
  threadId: string;
  from: EmailAddress;
  to: EmailAddress[];
  cc: EmailAddress[];
  replyTo: EmailAddress | null;
  subject: string;
  messageIdHeader: string;
  referencesHeader: string;
  dateMs: number;
  snippet: string;
  bodyText: string;
  bodyHtml?: string;
  attachments?: EmailAttachmentMeta[];
  labelIds: string[];
  isUnread: boolean;
  isSent: boolean;
  isDraft: boolean;
  hasListUnsubscribe: boolean;
  hasListId: boolean;
  precedence: string;
  autoSubmitted: string;
}

export interface TriagedThread {
  id: string;
  subject: string;
  snippet: string;
  bucket: TriageBucket;
  autoBucket: TriageBucket;
  isManuallyMoved: boolean;
  triageReason: string;
  urgencyScore: number;
  isOverdueFollowUp: boolean;
  waitingHours: number | null;
  latestDateMs: number;
  messageCount: number;
  participants: EmailAddress[];
  primaryContact: EmailAddress;
  replyTarget: EmailAddress;
  isUnread: boolean;
  isStarred: boolean;
  isImportant: boolean;
  inInbox: boolean;
  labelIds: string[];
  messages: ParsedMessage[];
}

export interface TriageSummary {
  actionCount: number;
  actionUnreadCount: number;
  waitingCount: number;
  waitingOverdueCount: number;
  fyiCount: number;
  fyiUnreadCount: number;
  totalActiveCount: number;
  clearedTodayCount: number;
}

export interface ConfirmationAction {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  tone: 'primary' | 'danger';
  onConfirm: () => Promise<void>;
}
