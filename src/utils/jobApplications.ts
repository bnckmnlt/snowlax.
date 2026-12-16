import type {
  CalendarEventItem,
  DetectedInterviewSlot,
  JobApplicationItem,
  JobApplicationStatus,
  JobPortalSource,
  JobSortBy,
  ParsedMessage,
  TriagedThread,
} from '../types/inbox';

interface PortalMatcher {
  portal: JobPortalSource;
  domainRe: RegExp;
  senderOrSubjectRe: RegExp;
}

const PORTAL_MATCHERS: PortalMatcher[] = [
  {
    portal: 'Indeed',
    domainRe: /(^|\.)(indeed\.com|indeedemail\.com|indeed\.co\.[a-z]+|indeed\.[a-z]+)$/i,
    senderOrSubjectRe: /\bindeed\b/i,
  },
  {
    portal: 'JobStreet',
    domainRe: /(^|\.)(jobstreet\.com(\.[a-z]+)?|seek\.com(\.[a-z]+)?|seekasia\.com)$/i,
    senderOrSubjectRe: /\b(jobstreet|seek)\b/i,
  },
  {
    portal: 'LinkedIn',
    domainRe: /(^|\.)linkedin\.com$/i,
    senderOrSubjectRe: /\blinkedin\b/i,
  },
  {
    portal: 'Greenhouse',
    domainRe: /(^|\.)(greenhouse\.io|greenhouse-mail\.io)$/i,
    senderOrSubjectRe: /\bgreenhouse\b/i,
  },
  {
    portal: 'Lever',
    domainRe: /(^|\.)hire\.lever\.co$|(^|\.)lever\.co$/i,
    senderOrSubjectRe: /\blever\b/i,
  },
  {
    portal: 'Workday',
    domainRe: /(^|\.)myworkday(jobs)?\.com$/i,
    senderOrSubjectRe: /\bworkday\b/i,
  },
  {
    portal: 'Glassdoor',
    domainRe: /(^|\.)glassdoor\.com$/i,
    senderOrSubjectRe: /\bglassdoor\b/i,
  },
];

// Additional modern ATS mail domains sent on behalf of direct companies
const DIRECT_ATS_DOMAIN_RE =
  /(^|\.)(ashbyhq\.com|smartrecruiters\.com|workablemail\.com|workable\.com|bamboohr\.com|teamtailor\.com|breezy\.hr|recruitee\.com|icims\.com|jobvite\.com|jazzhr\.com|pinpointhq\.com|rippling\.com|gusto\.com)$/i;

const RECRUITING_LOCAL_PART_RE =
  /^(careers?|recruiting|recruitment|recruiters?|talent|talent[-_.]?acquisition|hiring|hr|human[-_.]?resources|people|people[-_.]?ops|jobs|employers?|interviews?|apply|applications?|candidates?)$/i;

const RECRUITING_DISPLAY_NAME_RE =
  /\b(recruiter|recruiting|recruitment|talent acquisition|talent team|human resources|hr team|hiring team|hiring manager|people ops|people team|careers)\b/i;

const AUTOMATED_RECRUITER_LOCAL_RE =
  /^(no[-_.]?reply|noreply|do[-_.]?not[-_.]?reply|donotreply|notifications?|alerts?|jobs-noreply|jobalerts-noreply|indeedapply|system|automated|mailer-daemon)$/i;

// Exclude generic job-alert / marketing digests from actual application tracking unless user applied/interviewed
const GENERIC_JOB_ALERT_RE =
  /\b(jobs? for you|new jobs? matching|job alert|recommended jobs?|daily job digest|top jobs? this week|jobs? you might like|people also viewed|who viewed your profile|connection request)\b/i;

// Guard against internal team meetings being mistaken for job interviews
const INTERNAL_MEETING_SUBJECT_RE =
  /\b(daily standup|weekly standup|sprint planning|sprint retro|retrospective|all[- ]hands|town hall|team sync|weekly sync)\b/i;

const JOB_CONTEXT_RE =
  /\b(application|applied|applying|candidacy|candidate|position|role|job|opening|opportunity|vacancy|resume|cv|curriculum vitae|portfolio|recruiter|recruiting|recruitment|talent acquisition|hiring team|hiring manager|hr team|human resources|interview|interviewing|phone screen|screening call|introductory call|intro call|initial call|technical screen|technical assessment|take[- ]home|coding challenge|first round|second round|final round|next round|onsite|shortlisted|offer letter|offer of employment)\b/i;

const PERSONAL_CANDIDACY_SIGNAL_RE =
  /\b(your (?:application|candidacy|resume|cv|portfolio|interview|availability)|thank(?:s| you) for applying|received your (?:application|resume|cv)|reviewed your (?:application|resume|cv|profile|portfolio)|invite you (?:to|for)|selected (?:you )?for (?:an? )?interview|shortlisted (?:for|your))\b/i;

const REJECTED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(regret to inform|not moving forward|will not be moving forward|won't be moving forward|not be proceeding|decided to move forward with other candidates|moving forward with other candidates|pursue other candidates|other candidates whose|position has been filled|role has been filled|not selected|application was not selected|unable to offer you|decided not to proceed with your (?:application|candidacy))\b/i,
    reason: 'Not selected update detected',
  },
];

const OFFER_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(pleased to offer|excited to offer|delighted to offer|extend an offer|formal offer|offer of employment|offer letter|compensation package|job offer)\b/i,
    reason: 'Job offer language detected',
  },
];

const INTERVIEW_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(schedule (?:an? |our |your )?(?:initial |introductory |intro |brief |quick |technical |hr |video |phone |\d+[- ]minute )?(?:interview|call|chat|phone screen|screening|screen|conversation)|set up (?:an? |our |your )?(?:initial |introductory |technical |hr |video |phone )?(?:interview|call|chat|phone screen|time to (?:chat|speak|talk))|book (?:an? |your )?(?:interview|phone screen|intro call|time on my calendar))\b/i,
    reason: 'Interview invitation detected',
  },
  {
    re: /\b(invite you (?:to|for) (?:an? |the |our |your )?(?:initial |first |second |final |hr |technical |video |virtual |online |phone |zoom |panel |\d+[- ]minute )?(?:interview|call|chat|screen|screening|round|assessment|meeting|conversation)|(?:invited|selected|shortlisted) (?:you )?(?:to|for) (?:an? |the )?(?:initial |first |next |technical |hr |final )?(?:interview|screening|round|assessment))\b/i,
    reason: 'Direct interview invitation detected',
  },
  {
    re: /\b(interview invitation|interview confirmation|interview scheduled|interview details|interview with|availability for (?:an? |our |the )?(?:interview|call|chat|screen)|(?:share|send|provide|confirm|let (?:me|us) know) your availability|when are you (?:available|free) (?:for|to) (?:an? |our )?(?:interview|call|chat|speak|screen))\b/i,
    reason: 'Interview scheduling request detected',
  },
  {
    re: /\b((?:initial|hr|preliminary|screening|technical|final|panel|hiring manager|founder|behavioral|virtual|online|zoom|video) interview|phone screen with|hiring manager (?:call|interview|chat)|(?:move|moving|proceed|advance|advancing) (?:you )?(?:forward )?to (?:the )?(?:next |first |second |technical |final |interview )?(?:stage|round|interview|assessment))\b/i,
    reason: 'Interview round detected',
  },
  {
    re: /\b(technical assessment|coding challenge|coding assessment|take[- ]home (?:assignment|assessment|challenge|project)|online assessment)\b/i,
    reason: 'Technical assessment / interview stage detected',
  },
  {
    re: /\b(calendly\.com|goodtime\.io|modernloop\.io|cal\.com|savvycal\.com|oncehub\.com)\b/i,
    reason: 'Interview scheduling link included',
  },
];

const DIRECT_SUBJECT_INTERVIEW_RE =
  /^(?:re:\s*|fwd?:\s*)?(?:invitation:\s*|confirmed:\s*|scheduled:\s*)?(?:.*?\binterview\b.*|(?:phone|technical|initial|hr) screen\b.*)$/i;

const VIEWED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(application was viewed|viewed your application|employer viewed your application|recruiter viewed your application|resume was viewed|profile was viewed by the employer|currently reviewing your (?:application|resume|cv|profile)|under review by|moved to review|shortlisted your (?:application|profile|resume)|we reviewed your (?:application|resume|cv|portfolio))\b/i,
    reason: 'Employer viewed or shortlisted application',
  },
];

const SUBMITTED_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  {
    re: /\b(application (?:was |has been )?(?:submitted|received|sent)|thank you for applying|thanks for applying|thank you for your application|received your (?:application|resume|cv)|we have received your application|you applied (?:for|to)|successfully applied|application confirmation|indeed application:)\b/i,
    reason: 'Application submission confirmed',
  },
];

const MEETING_LINK_RE =
  /https?:\/\/(?:[a-z0-9-]+\.)?(?:meet\.google\.com\/[a-z0-9-]+|zoom\.us\/[jw]\/[0-9a-zA-Z?=&._-]+|teams\.microsoft\.com\/l\/meetup-join\/[^\s<>")]+|calendly\.com\/[^\s<>")]+|cal\.com\/[^\s<>")]+|savvycal\.com\/[^\s<>")]+)/i;

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export function detectJobPortal(messages: ParsedMessage[], subject: string): JobPortalSource | null {
  for (const msg of messages) {
    const emailDomain = msg.from.email.split('@')[1]?.toLowerCase() ?? '';
    const senderBlob = `${msg.from.name} ${msg.from.email}`;

    for (const matcher of PORTAL_MATCHERS) {
      if (matcher.domainRe.test(emailDomain) || matcher.senderOrSubjectRe.test(senderBlob)) {
        return matcher.portal;
      }
    }

    if (DIRECT_ATS_DOMAIN_RE.test(emailDomain)) {
      return 'Direct';
    }
  }

  for (const matcher of PORTAL_MATCHERS) {
    if (matcher.senderOrSubjectRe.test(subject)) {
      return matcher.portal;
    }
  }

  return null;
}

function hasRecruitingSenderCue(messages: ParsedMessage[]): boolean {
  return messages.some((msg) => {
    if (msg.isSent) return false;
    const [localPart = '', domain = ''] = msg.from.email.toLowerCase().split('@');
    if (DIRECT_ATS_DOMAIN_RE.test(domain)) return true;
    if (RECRUITING_LOCAL_PART_RE.test(localPart)) return true;
    if (RECRUITING_DISPLAY_NAME_RE.test(msg.from.name)) return true;
    return false;
  });
}

function extractRecruiterContact(
  messages: ParsedMessage[],
  portal: JobPortalSource
): { name: string; email: string } {
  // Walk newest-first to find a real human or direct company recruiting contact
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.isSent) continue;

    const candidate = msg.replyTo?.email ? msg.replyTo : msg.from;
    const email = candidate.email.trim().toLowerCase();
    if (!email) continue;

    const [localPart = '', domain = ''] = email.split('@');
    const isPortalAutomated =
      portal !== 'Direct' &&
      (PORTAL_MATCHERS.some((m) => m.domainRe.test(domain)) ||
        AUTOMATED_RECRUITER_LOCAL_RE.test(localPart));

    if (isPortalAutomated) continue;

    const isNoReply = AUTOMATED_RECRUITER_LOCAL_RE.test(localPart);
    const cleanName = candidate.name
      .replace(/\s*\(via [^)]+\)\s*/gi, '')
      .trim();

    if (!isNoReply) {
      return {
        name: cleanName && cleanName !== email ? cleanName : '',
        email,
      };
    }
  }
  return { name: '', email: '' };
}

function cleanExtractedEntity(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[-–—:|"'(\s]+|[-–—:|"')\s.!?,]+$/g, '')
    .trim();
}

function titleCaseDomainRoot(domainRoot: string): string {
  if (!domainRoot) return '';
  return domainRoot
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function extractRoleAndCompany(
  subject: string,
  messages: ParsedMessage[],
  portal: JobPortalSource
): { roleTitle: string; companyName: string } {
  const cleanSubject = subject
    .replace(/^(?:re|fwd|fw):\s*/gi, '')
    .replace(/^invitation:\s*/i, '')
    .trim();
  const latest = messages[messages.length - 1];
  const first = messages[0];
  const combinedBody = `${first?.snippet ?? ''}\n${first?.bodyText.slice(0, 1400) ?? ''}\n${
    latest?.snippet ?? ''
  }\n${latest?.bodyText.slice(0, 1000) ?? ''}`;

  let roleTitle = '';
  let companyName = '';

  // Pattern 1: "Indeed Application: Senior Product Designer - Acme Corp"
  const indeedMatch = cleanSubject.match(/^indeed application:\s*(.+)$/i);
  if (indeedMatch) {
    const rest = indeedMatch[1].trim();
    const dashParts = rest.split(/\s+[-–—]\s+/);
    roleTitle = cleanExtractedEntity(dashParts[0] ?? rest);
    if (dashParts[1]) {
      companyName = cleanExtractedEntity(dashParts[1]);
    }
  }

  // Pattern 2: "Your application to [Role] at [Company]"
  if (!roleTitle) {
    const appToAt = cleanSubject.match(
      /(?:your )?application (?:to|for)(?: the)?\s+(.+?)\s+(?:position |role )?at\s+(.+)$/i
    );
    if (appToAt) {
      roleTitle = cleanExtractedEntity(appToAt[1]);
      companyName = cleanExtractedEntity(appToAt[2]);
    }
  }

  // Pattern 3: "[Company] viewed your application"
  if (!companyName) {
    const companyViewed = cleanSubject.match(/^(.+?)\s+viewed your application/i);
    if (companyViewed) {
      companyName = cleanExtractedEntity(companyViewed[1]);
    }
  }

  // Pattern 4: "Thank you for applying to [Company]" / "Thanks for applying to [Company] for [Role]"
  if (!companyName) {
    const thanksAt = cleanSubject.match(
      /thank(?:s| you) for applying (?:to|for|at)\s+(.+?)(?:\s+for\s+(.+))?$/i
    );
    if (thanksAt) {
      companyName = cleanExtractedEntity(thanksAt[1]);
      if (thanksAt[2] && !roleTitle) {
        roleTitle = cleanExtractedEntity(thanksAt[2]);
      }
    }
  }

  // Pattern 5: "Interview Invitation: [Role] at/@/with/- [Company]" or "Next steps: [Role] at [Company]"
  if (!roleTitle || !companyName) {
    const interviewFor = cleanSubject.match(
      /(?:interview|phone screen|next steps|invitation to (?:chat|interview))[^:–—-]*[:–—-]\s*(.+?)(?:\s+(?:at|@|with|[-–—|])\s+(.+))?$/i
    );
    if (interviewFor) {
      roleTitle = roleTitle || cleanExtractedEntity(interviewFor[1]);
      if (interviewFor[2]) {
        companyName = companyName || cleanExtractedEntity(interviewFor[2]);
      }
    }
  }

  // Pattern 6: Direct company "[Company] - [Role] Interview" or "[Role] Interview with [Company]"
  if (!roleTitle || !companyName) {
    const roleInterviewWith = cleanSubject.match(
      /^(.+?)\s+interview\s+(?:with|at|@|[-–—|])\s+(.+?)(?:\s+@\s+.+)?$/i
    );
    if (roleInterviewWith) {
      roleTitle = roleTitle || cleanExtractedEntity(roleInterviewWith[1]);
      companyName = companyName || cleanExtractedEntity(roleInterviewWith[2]);
    }
  }

  if (!roleTitle || !companyName) {
    const companyDashRoleInterview = cleanSubject.match(
      /^([A-Z][A-Za-z0-9 .&'-]{1,36}?)\s*[-–—|:]\s*(.+?)\s+interview\b/i
    );
    if (companyDashRoleInterview) {
      companyName = companyName || cleanExtractedEntity(companyDashRoleInterview[1]);
      roleTitle = roleTitle || cleanExtractedEntity(companyDashRoleInterview[2]);
    }
  }

  // Pattern 7: Body extraction: "applied for <Role> at <Company>" or "application for <Role> with <Company>"
  if (!roleTitle || !companyName) {
    const bodyRoleAtCompany = combinedBody.match(
      /(?:applied (?:for|to)|application for(?: the)?|interview for(?: the)?|candidacy for(?: the)?)\s+([A-Z][A-Za-z0-9 /,&()+-]{2,55}?)\s+(?:position |role |opening )?(?:at|with)\s+([A-Z][A-Za-z0-9 .,&()-]{1,45}?)(?:[.,!\n]| has been| was | and )/
    );
    if (bodyRoleAtCompany) {
      roleTitle = roleTitle || cleanExtractedEntity(bodyRoleAtCompany[1]);
      companyName = companyName || cleanExtractedEntity(bodyRoleAtCompany[2]);
    }
  }

  // Pattern 8: Direct company body extraction when only role is named ("for the Senior Frontend Engineer role/position")
  if (!roleTitle) {
    const directRoleInBody = combinedBody.match(
      /\b(?:for|regarding)\s+(?:the|our)\s+([A-Z][A-Za-z0-9 /,&()+-]{2,52}?)\s+(?:position|role|opening|opportunity)\b/
    );
    if (directRoleInBody) {
      roleTitle = cleanExtractedEntity(directRoleInBody[1]);
    }
  }

  // Company fallback from corporate domain first on Direct emails (so "Sarah Chen <sarah@stripe.com>" -> company "Stripe", NOT "Sarah Chen"!)
  const externalMsg =
    messages.find((m) => !m.isSent && m.from.email) ?? first ?? latest;
  const senderEmail = externalMsg?.from.email ?? '';
  const senderDomain = senderEmail.split('@')[1]?.toLowerCase() ?? '';
  const domainParts = senderDomain.split('.').filter(Boolean);
  const domainRoot =
    domainParts.length >= 2 ? domainParts[domainParts.length - 2] : domainParts[0] ?? '';
  const isGenericMailHost =
    /^(indeed|indeedemail|linkedin|jobstreet|seek|seekasia|greenhouse|greenhouse-mail|lever|myworkday|myworkdayjobs|glassdoor|ashbyhq|smartrecruiters|workable|workablemail|bamboohr|teamtailor|breezy|recruitee|icims|jobvite|jazzhr|gmail|googlemail|yahoo|outlook|hotmail|icloud|proton|protonmail|aol|live|msn)$/i.test(
      domainRoot
    );

  if (!companyName && portal === 'Direct' && domainRoot && !isGenericMailHost) {
    // Check if sender display name explicitly mentions company ("Sarah from Linear" / "Acme Recruiting")
    const senderName = externalMsg?.from.name ?? '';
    const fromCompanyMatch = senderName.match(/\b(?:from|at|@)\s+([A-Z][A-Za-z0-9 .&'-]{1,35})$/);
    const companyOrgMatch = senderName.match(
      /^([A-Z][A-Za-z0-9 .&'-]{1,35}?)\s+(?:Careers|Recruiting|Recruitment|Talent|HR|Hiring|Team|People)\b/i
    );
    if (fromCompanyMatch) {
      companyName = cleanExtractedEntity(fromCompanyMatch[1]);
    } else if (companyOrgMatch) {
      companyName = cleanExtractedEntity(companyOrgMatch[1]);
    } else {
      companyName = titleCaseDomainRoot(domainRoot);
    }
  }

  // Fallback company name from sender display name if not a generic portal name
  if (!companyName) {
    const senderName = externalMsg?.from.name ?? '';
    const cleanedSender = senderName
      .replace(
        /\b(via indeed|via linkedin|jobstreet|careers|recruiting|recruitment|talent|hr|hiring|team|no-reply|noreply)\b/gi,
        ''
      )
      .trim();
    if (
      cleanedSender &&
      cleanedSender.length >= 2 &&
      cleanedSender.toLowerCase() !== portal.toLowerCase()
    ) {
      companyName = cleanExtractedEntity(cleanedSender);
    } else if (domainRoot && !isGenericMailHost) {
      companyName = titleCaseDomainRoot(domainRoot);
    }
  }

  return {
    roleTitle: roleTitle || cleanSubject || 'Job Application',
    companyName: companyName || (portal !== 'Direct' ? `${portal} Employer` : 'Direct Company'),
  };
}

function formatDateIsoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTime24(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function extractInterviewSchedule(
  thread: TriagedThread,
  roleTitle: string,
  companyName: string,
  nowMs: number = Date.now()
): DetectedInterviewSlot | null {
  const latest = thread.messages[thread.messages.length - 1];
  if (!latest) return null;

  // Inspect messages newest-first for interview cues
  const combinedLatest = `${thread.subject}\n${latest.snippet}\n${latest.bodyText.slice(0, 2500)}`;
  const fullThreadText = thread.messages
    .map((m) => `${m.subject}\n${m.bodyText.slice(0, 1500)}`)
    .join('\n');

  const hasStrongInterviewCue =
    INTERVIEW_PATTERNS.some((p) => p.re.test(fullThreadText)) ||
    DIRECT_SUBJECT_INTERVIEW_RE.test(thread.subject);
  const linkMatch = combinedLatest.match(MEETING_LINK_RE) ?? fullThreadText.match(MEETING_LINK_RE);
  const meetingLink = linkMatch ? linkMatch[0] : '';

  const mentionsInterviewWord =
    /\b(interview|phone screen|technical screen|screening call|introductory call|hiring manager chat)\b/i.test(
      fullThreadText
    );

  // Guard against rejection emails mentioning "thank you for interviewing"
  const latestIsRejection = REJECTED_PATTERNS.some((p) => p.re.test(combinedLatest));
  if (latestIsRejection) return null;

  if (!hasStrongInterviewCue && !(mentionsInterviewWord && meetingLink)) {
    return null;
  }

  const refDate = new Date(nowMs);
  let targetDate: Date | null = null;
  let matchedDateSnippet = '';

  // 1. Explicit ISO date: 2026-12-18
  const isoDateMatch = combinedLatest.match(/\b(202[5-9])-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoDateMatch) {
    targetDate = new Date(
      Number(isoDateMatch[1]),
      Number(isoDateMatch[2]) - 1,
      Number(isoDateMatch[3])
    );
    matchedDateSnippet = isoDateMatch[0];
  }

  // 2. Month Day[, Year]: "Dec 18", "December 18, 2026"
  if (!targetDate) {
    const monthDayMatch = combinedLatest.match(
      /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(202[5-9]))?\b/i
    );
    if (monthDayMatch) {
      const monthIdx = MONTH_MAP[monthDayMatch[1].toLowerCase()];
      const dayNum = Number(monthDayMatch[2]);
      let yearNum = monthDayMatch[3] ? Number(monthDayMatch[3]) : refDate.getFullYear();
      if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
        const candidate = new Date(yearNum, monthIdx, dayNum);
        if (!monthDayMatch[3] && candidate.getTime() < nowMs - 30 * 86_400_000) {
          yearNum += 1;
        }
        targetDate = new Date(yearNum, monthIdx, dayNum);
        matchedDateSnippet = monthDayMatch[0];
      }
    }
  }

  // 3. Day Month [Year]: "18 December 2026"
  if (!targetDate) {
    const dayMonthMatch = combinedLatest.match(
      /\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+(202[5-9]))?\b/i
    );
    if (dayMonthMatch) {
      const dayNum = Number(dayMonthMatch[1]);
      const monthIdx = MONTH_MAP[dayMonthMatch[2].toLowerCase()];
      const yearNum = dayMonthMatch[3] ? Number(dayMonthMatch[3]) : refDate.getFullYear();
      if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
        targetDate = new Date(yearNum, monthIdx, dayNum);
        matchedDateSnippet = dayMonthMatch[0];
      }
    }
  }

  // 4. Slash numeric date: "12/18/2026"
  if (!targetDate) {
    const slashDateMatch = combinedLatest.match(/\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(202[5-9])\b/);
    if (slashDateMatch) {
      targetDate = new Date(
        Number(slashDateMatch[3]),
        Number(slashDateMatch[1]) - 1,
        Number(slashDateMatch[2])
      );
      matchedDateSnippet = slashDateMatch[0];
    }
  }

  // 5. Relative day: "tomorrow" or weekday name ("on Thursday", "this Friday")
  if (!targetDate) {
    if (/\btomorrow\b/i.test(combinedLatest)) {
      const base = new Date(Math.max(latest.dateMs, nowMs));
      base.setDate(base.getDate() + 1);
      targetDate = base;
      matchedDateSnippet = 'Tomorrow';
    } else {
      const weekdayMatch = combinedLatest.match(
        /\b(?:on|this|next)\s+(Monday|Tuesday|Wednesday|Thursday|Friday)\b/i
      );
      if (weekdayMatch) {
        const desiredDay = WEEKDAY_MAP[weekdayMatch[1].toLowerCase()];
        if (desiredDay !== undefined) {
          const base = new Date(Math.max(latest.dateMs, nowMs));
          const diff = (desiredDay - base.getDay() + 7) % 7 || 7;
          base.setDate(base.getDate() + diff);
          targetDate = base;
          matchedDateSnippet = weekdayMatch[0];
        }
      }
    }
  }

  // Time extraction: "at 2:30 PM", "14:00", "15:30 - 16:15", "10am", "10:30 am - 11:15 am"
  let hours24: number | null = null;
  let minutes = 0;
  let durationMinutes = 45;
  let matchedTimeSnippet = '';

  const timeRangeMatch = combinedLatest.match(
    /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:[-–—]|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i
  );
  if (timeRangeMatch) {
    let startH = Number(timeRangeMatch[1]);
    const startM = timeRangeMatch[2] ? Number(timeRangeMatch[2]) : 0;
    const endMeridiem = timeRangeMatch[6].toLowerCase();
    const startMeridiem = (timeRangeMatch[3] || endMeridiem).toLowerCase();
    let endH = Number(timeRangeMatch[4]);
    const endM = timeRangeMatch[5] ? Number(timeRangeMatch[5]) : 0;

    if (startMeridiem === 'pm' && startH < 12) startH += 12;
    if (startMeridiem === 'am' && startH === 12) startH = 0;
    if (endMeridiem === 'pm' && endH < 12) endH += 12;
    if (endMeridiem === 'am' && endH === 12) endH = 0;

    hours24 = startH;
    minutes = startM;
    const diffMins = endH * 60 + endM - (startH * 60 + startM);
    if (diffMins >= 15 && diffMins <= 240) {
      durationMinutes = diffMins;
    }
    matchedTimeSnippet = timeRangeMatch[0];
  } else {
    const singleTimeMatch = combinedLatest.match(
      /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i
    );
    if (singleTimeMatch) {
      let h = Number(singleTimeMatch[1]);
      const m = singleTimeMatch[2] ? Number(singleTimeMatch[2]) : 0;
      const mer = singleTimeMatch[3].toLowerCase();
      if (mer === 'pm' && h < 12) h += 12;
      if (mer === 'am' && h === 12) h = 0;
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        hours24 = h;
        minutes = m;
        matchedTimeSnippet = singleTimeMatch[0].trim();
      }
    } else {
      // 24-hour time format ("at 14:00", "15:30 - 16:15", "at 09:30")
      const range24Match = combinedLatest.match(
        /\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:[-–—]|to)\s*([01]?\d|2[0-3]):([0-5]\d)\b/
      );
      if (range24Match) {
        const sH = Number(range24Match[1]);
        const sM = Number(range24Match[2]);
        const eH = Number(range24Match[3]);
        const eM = Number(range24Match[4]);
        hours24 = sH;
        minutes = sM;
        const diffMins = eH * 60 + eM - (sH * 60 + sM);
        if (diffMins >= 15 && diffMins <= 240) {
          durationMinutes = diffMins;
        }
        matchedTimeSnippet = range24Match[0];
      } else {
        const single24Match = combinedLatest.match(/\b(?:at\s+)([01]?\d|2[0-3]):([0-5]\d)\b/i);
        if (single24Match) {
          hours24 = Number(single24Match[1]);
          minutes = Number(single24Match[2]);
          matchedTimeSnippet = single24Match[0].trim();
        }
      }
    }
  }

  // Duration mention fallback ("30-minute", "60 min", "1 hour")
  const durationMention = combinedLatest.match(/\b(15|20|30|45|60|90)\s*[- ]?(?:min(?:ute)?s?)\b/i);
  if (durationMention && !timeRangeMatch) {
    durationMinutes = Number(durationMention[1]);
  } else if (/\b1\s*[- ]?hour\b/i.test(combinedLatest) && !timeRangeMatch) {
    durationMinutes = 60;
  }

  const hasExplicitDateTime = Boolean(targetDate && hours24 !== null);

  if (!targetDate) {
    const fallback = new Date(nowMs);
    fallback.setDate(fallback.getDate() + 1);
    if (fallback.getDay() === 6) fallback.setDate(fallback.getDate() + 2);
    if (fallback.getDay() === 0) fallback.setDate(fallback.getDate() + 1);
    targetDate = fallback;
  }

  const resolvedHours = hours24 !== null ? hours24 : 10;
  const resolvedMinutes = hours24 !== null ? minutes : 0;

  const cleanRole = roleTitle && roleTitle !== 'Job Application' ? roleTitle : 'Candidate Interview';
  const suggestedTitle =
    companyName && !companyName.endsWith('Employer')
      ? `Interview: ${cleanRole} — ${companyName}`
      : `Interview: ${cleanRole}`;

  const matchedParts = [matchedDateSnippet, matchedTimeSnippet].filter(Boolean);

  return {
    hasInterviewCue: true,
    confidence: hasExplicitDateTime ? 'high' : 'medium',
    suggestedTitle,
    dateIso: formatDateIsoLocal(targetDate),
    startTime24: formatTime24(resolvedHours, resolvedMinutes),
    durationMinutes,
    meetingLink,
    matchedText:
      matchedParts.length > 0
        ? `Detected slot: ${matchedParts.join(' · ')}`
        : 'Interview invitation detected — confirm preferred date & time',
    hasExplicitDateTime,
  };
}

export function classifyJobApplication(
  thread: TriagedThread,
  options?: {
    statusOverrides?: Record<string, JobApplicationStatus>;
    nowMs?: number;
  }
): JobApplicationItem | null {
  const manualStatus = options?.statusOverrides?.[thread.id];
  const portal = detectJobPortal(thread.messages, thread.subject);
  const isRecruitingSender = hasRecruitingSenderCue(thread.messages);

  const fullText = thread.messages
    .map((m) => `${m.subject}\n${m.snippet}\n${m.bodyText.slice(0, 2200)}`)
    .join('\n');
  const latest = thread.messages[thread.messages.length - 1];
  const latestText = latest
    ? `${latest.subject}\n${latest.snippet}\n${latest.bodyText.slice(0, 2400)}`
    : fullText;

  // Reject generic job alerts / recommended job digests unless manually promoted by the user
  if (
    !manualStatus &&
    GENERIC_JOB_ALERT_RE.test(thread.subject) &&
    !SUBMITTED_PATTERNS.some((p) => p.re.test(fullText)) &&
    !VIEWED_PATTERNS.some((p) => p.re.test(fullText)) &&
    !INTERVIEW_PATTERNS.some((p) => p.re.test(fullText))
  ) {
    return null;
  }

  // Guard against internal standups / sprint meetings unless explicitly job/recruiting related or manually tracked
  if (
    !manualStatus &&
    !portal &&
    !isRecruitingSender &&
    INTERNAL_MEETING_SUBJECT_RE.test(thread.subject)
  ) {
    return null;
  }

  // Guard against bulk marketing newsletters mentioning the word "interview" in an article
  const isBulkMailingList = Boolean(
    latest &&
      (latest.hasListUnsubscribe ||
        latest.hasListId ||
        /^(bulk|list|junk)$/i.test(latest.precedence))
  );

  if (
    !manualStatus &&
    !portal &&
    !isRecruitingSender &&
    isBulkMailingList &&
    !PERSONAL_CANDIDACY_SIGNAL_RE.test(fullText)
  ) {
    return null;
  }

  let autoStatus: JobApplicationStatus | null = null;
  let statusReason = '';

  // Evaluate latest message first, then full thread history by lifecycle precedence
  for (const p of REJECTED_PATTERNS) {
    if (p.re.test(latestText) || p.re.test(fullText)) {
      autoStatus = 'rejected';
      statusReason = p.reason;
      break;
    }
  }

  if (!autoStatus) {
    for (const p of OFFER_PATTERNS) {
      if (p.re.test(latestText) || p.re.test(fullText)) {
        autoStatus = 'offer';
        statusReason = p.reason;
        break;
      }
    }
  }

  if (!autoStatus) {
    for (const p of INTERVIEW_PATTERNS) {
      if (p.re.test(latestText) || p.re.test(fullText)) {
        autoStatus = 'interview';
        statusReason = p.reason;
        break;
      }
    }
  }

  // Direct company subject line like "Interview with Acme Corp" or "Invitation: Technical Interview"
  if (!autoStatus && DIRECT_SUBJECT_INTERVIEW_RE.test(thread.subject)) {
    autoStatus = 'interview';
    statusReason = 'Direct company interview subject detected';
  }

  if (!autoStatus) {
    for (const p of VIEWED_PATTERNS) {
      if (p.re.test(latestText) || p.re.test(fullText)) {
        autoStatus = 'viewed';
        statusReason = p.reason;
        break;
      }
    }
  }

  if (!autoStatus) {
    for (const p of SUBMITTED_PATTERNS) {
      if (p.re.test(latestText) || p.re.test(fullText)) {
        autoStatus = 'submitted';
        statusReason = p.reason;
        break;
      }
    }
  }

  // Known job portal or direct recruiting sender mentioning application/candidacy/role
  if (!autoStatus && (portal || isRecruitingSender) && JOB_CONTEXT_RE.test(fullText)) {
    autoStatus = 'submitted';
    statusReason = portal ? `${portal} application update` : 'Direct company recruiting thread';
  }

  // Manual promotion from Morning Triage ("Track in Career Studio") always succeeds
  if (!autoStatus && manualStatus) {
    autoStatus = manualStatus;
    statusReason = 'Tracked from inbox in Career Studio';
  }

  if (!autoStatus) {
    return null;
  }

  if (
    !manualStatus &&
    !portal &&
    !isRecruitingSender &&
    !JOB_CONTEXT_RE.test(fullText) &&
    !DIRECT_SUBJECT_INTERVIEW_RE.test(thread.subject)
  ) {
    return null;
  }

  const resolvedPortal: JobPortalSource = portal ?? 'Direct';
  const { roleTitle, companyName } = extractRoleAndCompany(
    thread.subject,
    thread.messages,
    resolvedPortal
  );
  const recruiter = extractRecruiterContact(thread.messages, resolvedPortal);

  const interview = extractInterviewSchedule(
    thread,
    roleTitle,
    companyName,
    options?.nowMs ?? Date.now()
  );

  const effectiveAutoStatus: JobApplicationStatus =
    interview && autoStatus !== 'rejected' && autoStatus !== 'offer' ? 'interview' : autoStatus;
  const effectiveStatus = manualStatus ?? effectiveAutoStatus;
  const isManuallyUpdated = Boolean(manualStatus && manualStatus !== effectiveAutoStatus);

  return {
    threadId: thread.id,
    thread,
    roleTitle,
    companyName,
    portal: resolvedPortal,
    status: effectiveStatus,
    autoStatus: effectiveAutoStatus,
    isManuallyUpdated,
    statusReason: isManuallyUpdated ? `Updated manually · ${statusReason}` : statusReason,
    latestDateMs: thread.latestDateMs,
    interview,
    detectedRecruiterName: recruiter.name || undefined,
    detectedRecruiterEmail: recruiter.email || undefined,
  };
}

const STAGE_RANK: Record<JobApplicationStatus, number> = {
  interview: 1,
  offer: 2,
  viewed: 3,
  submitted: 4,
  rejected: 5,
};

export function extractJobApplications(
  threads: TriagedThread[],
  options?: {
    statusOverrides?: Record<string, JobApplicationStatus>;
    nowMs?: number;
  }
): JobApplicationItem[] {
  const items: JobApplicationItem[] = [];
  for (const thread of threads) {
    const classified = classifyJobApplication(thread, options);
    if (classified) items.push(classified);
  }
  return items;
}

export function sortAndFilterJobApplications(
  items: JobApplicationItem[],
  filters: {
    status: JobApplicationStatus | 'all';
    portal: JobPortalSource | 'all';
    searchQuery: string;
    sortBy: JobSortBy;
  }
): JobApplicationItem[] {
  const query = filters.searchQuery.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (filters.status !== 'all' && item.status !== filters.status) {
      return false;
    }
    if (filters.portal !== 'all' && item.portal !== filters.portal) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      item.roleTitle,
      item.companyName,
      item.portal,
      item.status,
      item.statusReason,
      item.thread.subject,
      item.thread.snippet,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'interview_first') {
      const aHasInt = a.status === 'interview' || Boolean(a.interview) ? 0 : 1;
      const bHasInt = b.status === 'interview' || Boolean(b.interview) ? 0 : 1;
      if (aHasInt !== bHasInt) return aHasInt - bHasInt;
      return b.latestDateMs - a.latestDateMs;
    }
    if (filters.sortBy === 'stage') {
      const rankDiff = STAGE_RANK[a.status] - STAGE_RANK[b.status];
      if (rankDiff !== 0) return rankDiff;
      return b.latestDateMs - a.latestDateMs;
    }
    if (filters.sortBy === 'company') {
      const cmp = a.companyName.localeCompare(b.companyName);
      if (cmp !== 0) return cmp;
      return b.latestDateMs - a.latestDateMs;
    }
    return b.latestDateMs - a.latestDateMs;
  });
}

export function buildSlotDateRange(
  dateIso: string,
  startTime24: string,
  durationMinutes: number
): { start: Date; end: Date } | null {
  const dateParts = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeParts = startTime24.match(/^(\d{2}):(\d{2})$/);
  if (!dateParts || !timeParts) return null;

  const start = new Date(
    Number(dateParts[1]),
    Number(dateParts[2]) - 1,
    Number(dateParts[3]),
    Number(timeParts[1]),
    Number(timeParts[2]),
    0,
    0
  );
  if (Number.isNaN(start.getTime())) return null;

  const safeDuration = Math.max(15, Math.min(480, durationMinutes || 45));
  const end = new Date(start.getTime() + safeDuration * 60_000);
  return { start, end };
}

export function findConflictingCalendarEvents(
  dateIso: string,
  startTime24: string,
  durationMinutes: number,
  events: CalendarEventItem[]
): CalendarEventItem[] {
  const slot = buildSlotDateRange(dateIso, startTime24, durationMinutes);
  if (!slot) return [];

  const slotStartMs = slot.start.getTime();
  const slotEndMs = slot.end.getTime();

  return events.filter((ev) => {
    if (ev.isAllDay) return false;
    const evStart = Date.parse(ev.startIso);
    const evEnd = Date.parse(ev.endIso);
    if (!Number.isFinite(evStart) || !Number.isFinite(evEnd)) return false;
    return evStart < slotEndMs && evEnd > slotStartMs;
  });
}
