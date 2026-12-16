export const CUSTOM_CLIENT_ID_STORAGE_KEY = 'snowlux:custom-google-client-id';

export interface ClientIdValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

/**
 * Validates a public Google OAuth 2.0 Web Client ID while explicitly preventing
 * users from accidentally pasting a private Client Secret or API Key.
 */
export function validateGoogleClientId(rawInput: string): ClientIdValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a Google OAuth Web Client ID ending in .apps.googleusercontent.com.',
    };
  }

  if (/^GOCSPX-/i.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error:
        'That looks like a Google Client Secret (GOCSPX-…). Never paste a secret—use only the public Web Client ID ending in .apps.googleusercontent.com.',
    };
  }

  if (/^AIza[0-9A-Za-z_-]{20,}$/.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error:
        'That looks like a Google API Key (AIza…). Create an OAuth 2.0 Web Client ID ending in .apps.googleusercontent.com instead.',
    };
  }

  const clientIdPattern = /^[0-9]{6,}-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i;
  if (!clientIdPattern.test(trimmed)) {
    return {
      valid: false,
      normalized: trimmed,
      error:
        'Invalid Client ID format. Expected <project-number>-<hash>.apps.googleusercontent.com.',
    };
  }

  return {
    valid: true,
    normalized: trimmed,
    error: null,
  };
}

export function maskClientId(clientId: string): string {
  const trimmed = clientId.trim();
  const suffix = '.apps.googleusercontent.com';
  if (!trimmed.toLowerCase().endsWith(suffix)) return trimmed;
  const prefix = trimmed.slice(0, -suffix.length);
  if (prefix.length <= 12) return trimmed;
  return `${prefix.slice(0, 6)}…${prefix.slice(-5)}${suffix}`;
}

export interface RuntimeOriginInfo {
  currentOrigin: string;
  isTauriDesktop: boolean;
  recommendedOrigins: string[];
}

export function detectRuntimeOriginInfo(
  win?: {
    location?: { origin?: string };
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
  }
): RuntimeOriginInfo {
  const target =
    win ??
    (typeof window !== 'undefined'
      ? (window as unknown as {
          location?: { origin?: string };
          __TAURI_INTERNALS__?: unknown;
          __TAURI__?: unknown;
        })
      : undefined);

  const currentOrigin = target?.location?.origin || 'http://localhost:3000';
  const isTauriDesktop = Boolean(
    target && ('__TAURI_INTERNALS__' in target || '__TAURI__' in target)
  );

  const origins = new Set<string>();
  if (currentOrigin.startsWith('http://') || currentOrigin.startsWith('https://')) {
    origins.add(currentOrigin);
  }
  origins.add('http://localhost:1420'); // Standard Tauri v2 devUrl / local webview port
  origins.add('http://localhost:3000'); // Standard local Vite port

  return {
    currentOrigin,
    isTauriDesktop,
    recommendedOrigins: Array.from(origins),
  };
}
