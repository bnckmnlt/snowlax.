export const GMAIL_MODIFY_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
export const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
export const CALENDAR_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export interface IntegrationScopeStatus {
  gmailGranted: boolean;
  gmailReadOnlyOnly: boolean;
  calendarGranted: boolean;
  allGranted: boolean;
  missingScopes: string[];
  grantedScopes: string[];
}

export type GoogleApi403Kind =
  | 'rate_limited'
  | 'insufficient_scopes'
  | 'api_not_enabled'
  | 'domain_or_account'
  | 'permission_denied';

export interface ClassifiedGoogle403 {
  kind: GoogleApi403Kind;
  retryable: boolean;
  projectNumber?: string;
  userMessage: string;
}

/**
 * Evaluates a space-delimited or array OAuth scope payload returned by Google
 * OAuth2 tokeninfo / credential responses to verify whether both Gmail and
 * Google Calendar permissions are active for the connected Google account.
 */
export function evaluateGrantedScopes(
  rawScopes: string | readonly string[] | null | undefined
): IntegrationScopeStatus {
  const tokens = Array.isArray(rawScopes)
    ? rawScopes.flatMap((s) => s.trim().split(/\s+/))
    : typeof rawScopes === 'string'
    ? rawScopes.trim().split(/\s+/)
    : [];

  const normalized = tokens.map((s) => s.trim()).filter(Boolean);
  const scopeSet = new Set(normalized);

  const gmailGranted =
    scopeSet.has(GMAIL_MODIFY_SCOPE) || scopeSet.has('https://mail.google.com/');
  const gmailReadOnlyOnly = !gmailGranted && scopeSet.has(GMAIL_READONLY_SCOPE);

  const calendarGranted =
    scopeSet.has(CALENDAR_EVENTS_SCOPE) ||
    scopeSet.has('https://www.googleapis.com/auth/calendar');

  const missingScopes: string[] = [];
  if (!gmailGranted) missingScopes.push(GMAIL_MODIFY_SCOPE);
  if (!calendarGranted) missingScopes.push(CALENDAR_EVENTS_SCOPE);

  return {
    gmailGranted,
    gmailReadOnlyOnly,
    calendarGranted,
    allGranted: gmailGranted && calendarGranted,
    missingScopes,
    grantedScopes: normalized,
  };
}

/**
 * Parses a raw Google Workspace REST 403 JSON payload so users see the exact
 * actionable root cause instead of a generic permission error.
 */
export function classifyGoogleApi403Error(
  errBody: unknown,
  serviceLabel: 'Gmail' | 'Google Calendar' = 'Gmail'
): ClassifiedGoogle403 {
  const errObj =
    errBody && typeof errBody === 'object' && 'error' in errBody
      ? (errBody as {
          error?: {
            message?: string;
            status?: string;
            errors?: Array<{ reason?: string; message?: string }>;
            details?: Array<{ reason?: string; metadata?: Record<string, string> }>;
          };
        }).error
      : undefined;

  const rawMessage = errObj?.message ?? '';
  const reasons = [
    ...(errObj?.errors?.map((e) => e.reason ?? '') ?? []),
    ...(errObj?.details?.map((d) => d.reason ?? '') ?? []),
  ]
    .filter(Boolean)
    .join(' ');
  const combined = `${reasons} ${rawMessage}`;

  if (/\b(rateLimitExceeded|userRateLimitExceeded|quotaExceeded|RATE_LIMIT_EXCEEDED)\b/i.test(combined)) {
    return {
      kind: 'rate_limited',
      retryable: true,
      userMessage: `${serviceLabel} is temporarily throttling requests (per-second quota burst). Wait a few seconds and click Retry.`,
    };
  }

  if (
    /\b(ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions)\b/i.test(combined) ||
    /insufficient authentication scopes/i.test(rawMessage)
  ) {
    const scopeName = serviceLabel === 'Gmail' ? 'gmail.modify' : 'calendar.events';
    return {
      kind: 'insufficient_scopes',
      retryable: false,
      userMessage:
        serviceLabel === 'Gmail'
          ? `Gmail API is enabled, but Google's sign-in token is missing the ${scopeName} permission. Click "Open Consent & Tick Gmail" and check the "View and modify your email" box on Google's consent popup (if using your own Client ID, also confirm ${GMAIL_MODIFY_SCOPE} is listed in Google Auth Platform → Data Access).`
          : `Google Calendar API is enabled, but this sign-in token is missing ${scopeName}. Click "Enable Permissions" and check the Google Calendar box on Google's consent popup.`,
    };
  }

  if (
    /\b(accessNotConfigured|SERVICE_DISABLED)\b/i.test(combined) ||
    /has not been used in project|it is disabled/i.test(rawMessage)
  ) {
    const projMatch =
      rawMessage.match(/project\s+([0-9]{6,})/i) ??
      rawMessage.match(/project=([0-9]{6,})/i);
    const projectNumber = projMatch?.[1];
    return {
      kind: 'api_not_enabled',
      retryable: false,
      projectNumber,
      userMessage: projectNumber
        ? `${serviceLabel} API is not enabled on Google Cloud project #${projectNumber} (the project owning your active Client ID), or Google is still propagating the change (~1 minute). Confirm project #${projectNumber} in Enabled APIs & Services, then click Retry.`
        : `${serviceLabel} API is not enabled on the Google Cloud project owning your active Client ID, or Google is still propagating the change (~1 minute). Verify the matching project in Enabled APIs & Services, then click Retry.`,
    };
  }

  if (/\b(domainPolicy|failedPrecondition)\b/i.test(combined) || /Mail service not enabled/i.test(rawMessage)) {
    return {
      kind: 'domain_or_account',
      retryable: false,
      userMessage:
        rawMessage ||
        `This Google account does not have ${serviceLabel} enabled or your Workspace administrator restricts third-party OAuth apps.`,
    };
  }

  return {
    kind: 'permission_denied',
    retryable: false,
    userMessage: rawMessage
      ? `${serviceLabel} returned 403: ${rawMessage} — Click "Open Consent & Tick ${serviceLabel === 'Gmail' ? 'Gmail' : 'Calendar'}" to re-authorize checkboxes.`
      : `${serviceLabel} permission was not granted on Google's consent screen. Click "Open Consent & Tick ${serviceLabel === 'Gmail' ? 'Gmail' : 'Calendar'}" and check all permission boxes.`,
  };
}
