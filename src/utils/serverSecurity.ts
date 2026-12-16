/**
 * Pure server-side security helpers for HTTP headers, same-origin CSRF checks,
 * per-IP sliding-window rate limiting, and upstream error sanitization.
 */

export interface HeaderMapLike {
  origin?: string | string[];
  host?: string | string[];
  'x-forwarded-host'?: string | string[];
  'x-forwarded-for'?: string | string[];
  'content-type'?: string | string[];
}

function firstHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return (value[0] ?? '').split(',')[0].trim();
  }
  if (typeof value === 'string') {
    return value.split(',')[0].trim();
  }
  return '';
}

/**
 * Frame-compatible HTTP security headers.
 * Intentionally omits `X-Frame-Options` and restrictive `frame-ancestors` so the app
 * renders properly inside embedded preview iframes and Tauri v2 webviews, while
 * keeping `Cross-Origin-Opener-Policy: same-origin-allow-popups` so Google OAuth
 * popups can complete their handshake with the opener window.
 */
export function buildSecurityHeaders(isProduction: boolean): Record<string, string> {
  const cspDirectives = [
    "default-src 'self'",
    isProduction
      ? "script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com https://apis.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' https: http: data: blob:",
    isProduction
      ? "connect-src 'self' https://*.googleapis.com https://accounts.google.com https://oauth2.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com"
      : "connect-src 'self' ws: wss: https://*.googleapis.com https://accounts.google.com https://oauth2.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com",
    "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://*.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Content-Security-Policy': cspDirectives.join('; '),
  };
}

const TAURI_ALLOWED_HOSTS = new Set(['tauri.localhost']);

function isLocalLoopbackHost(hostWithoutPort: string): boolean {
  return hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1';
}

/**
 * Verifies that mutating API requests (`POST`, `PUT`, `PATCH`, `DELETE`) originate
 * from the same host (or Tauri desktop webview / local loopback), preventing
 * malicious third-party sites from abusing the user's Gemini API proxy cross-origin.
 */
export function verifySameOriginRequest(headers: HeaderMapLike): {
  allowed: boolean;
  reason?: string;
} {
  const originRaw = firstHeaderValue(headers.origin);
  if (!originRaw) {
    // Non-browser or same-origin requests without an Origin header
    return { allowed: true };
  }

  // Tauri v2 custom protocol origin on macOS/Linux (`tauri://localhost`)
  if (originRaw === 'tauri://localhost') {
    return { allowed: true };
  }

  let originUrl: URL;
  try {
    originUrl = new URL(originRaw);
  } catch {
    return { allowed: false, reason: 'Malformed Origin header.' };
  }

  if (TAURI_ALLOWED_HOSTS.has(originUrl.hostname.toLowerCase())) {
    return { allowed: true };
  }

  const expectedHost = (
    firstHeaderValue(headers['x-forwarded-host']) || firstHeaderValue(headers.host)
  ).toLowerCase();

  if (!expectedHost) {
    return { allowed: false, reason: 'Missing Host header on cross-origin check.' };
  }

  const actualHost = originUrl.host.toLowerCase();
  if (actualHost === expectedHost) {
    return { allowed: true };
  }

  // Allow localhost <-> 127.0.0.1 equivalence on matching port for local dev
  const expectedHostname = expectedHost.split(':')[0];
  const expectedPort = expectedHost.includes(':') ? expectedHost.split(':')[1] : '';
  const actualPort =
    originUrl.port || (originUrl.protocol === 'https:' ? '443' : '80');
  const normalizedExpectedPort = expectedPort || '80';

  if (
    isLocalLoopbackHost(originUrl.hostname.toLowerCase()) &&
    isLocalLoopbackHost(expectedHostname) &&
    actualPort === normalizedExpectedPort
  ) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: 'Cross-origin API requests are not permitted.',
  };
}

export function hasJsonContentType(headers: HeaderMapLike): boolean {
  const ct = firstHeaderValue(headers['content-type']).toLowerCase();
  return ct.includes('application/json');
}

export function extractClientIp(
  headers: HeaderMapLike,
  remoteAddress?: string | null
): string {
  const forwarded = firstHeaderValue(headers['x-forwarded-for']);
  if (forwarded) return forwarded;
  return (remoteAddress ?? 'unknown').trim() || 'unknown';
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createSlidingWindowRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
}) {
  const { windowMs, maxRequests, maxTrackedKeys = 2000 } = options;
  const buckets = new Map<string, number[]>();

  const pruneExpired = (nowMs: number) => {
    const cutoff = nowMs - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else if (fresh.length !== timestamps.length) {
        buckets.set(key, fresh);
      }
    }
  };

  return {
    check(clientKey: string, nowMs = Date.now()): RateLimitDecision {
      const key = clientKey || 'unknown';
      const cutoff = nowMs - windowMs;

      if (buckets.size > maxTrackedKeys) {
        pruneExpired(nowMs);
      }

      const existing = (buckets.get(key) ?? []).filter((t) => t > cutoff);
      if (existing.length >= maxRequests) {
        const oldestInWindow = existing[0] ?? nowMs;
        const retryAfterMs = Math.max(1000, oldestInWindow + windowMs - nowMs);
        buckets.set(key, existing);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      existing.push(nowMs);
      buckets.set(key, existing);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

/**
 * Maps upstream Gemini/SDK errors to safe, actionable user messages without leaking
 * internal stack traces, file paths, or raw SDK diagnostic payloads on 500 errors.
 */
export function sanitizeGeminiError(err: unknown): {
  status: number;
  message: string;
} {
  const rawMsg = err instanceof Error ? err.message : String(err);
  const customStatus = (err as { statusCode?: number } | null)?.statusCode;

  if (customStatus === 503) {
    return { status: 503, message: rawMsg };
  }
  if (/PERMISSION_DENIED|API_KEY_INVALID|API key not valid|403/i.test(rawMsg)) {
    return {
      status: 403,
      message:
        'Gemini API access was denied or the API key is invalid. Please check your GEMINI_API_KEY configuration.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(rawMsg)) {
    return {
      status: 429,
      message:
        'Gemini API rate limit or quota reached. Please wait a moment or upgrade to a billing-enabled API key.',
    };
  }
  if (/Gemini returned an empty response/i.test(rawMsg) || err instanceof SyntaxError) {
    return {
      status: 502,
      message:
        'The AI model returned an incomplete structured response. Please try again.',
    };
  }
  return {
    status: 500,
    message:
      'An unexpected error occurred while processing the AI Career Studio request. Please try again.',
  };
}
