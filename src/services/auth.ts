import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  type Auth,
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  CALENDAR_EVENTS_SCOPE,
  GMAIL_MODIFY_SCOPE,
  type IntegrationScopeStatus,
  evaluateGrantedScopes,
} from '../utils/authScopes';
import {
  CUSTOM_CLIENT_ID_STORAGE_KEY,
  validateGoogleClientId,
} from '../utils/oauthConfig';

export const SCOPES = [GMAIL_MODIFY_SCOPE, CALENDAR_EVENTS_SCOPE] as const;

interface OptionalFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

// Optionally load `firebase-applet-config.json` when present (e.g. AI Studio runtime)
// without breaking standalone GitHub clones where `firebase-applet-config.json` is gitignored.
const localFirebaseModules = import.meta.glob<OptionalFirebaseConfig>(
  '../../firebase-applet-config.json',
  { eager: true, import: 'default' }
);
const fileFirebaseConfig: OptionalFirebaseConfig =
  Object.values(localFirebaseModules)[0] ?? {};

const resolvedFirebaseConfig: OptionalFirebaseConfig = {
  apiKey:
    fileFirebaseConfig.apiKey ||
    (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() ||
    '',
  authDomain:
    fileFirebaseConfig.authDomain ||
    (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() ||
    '',
  projectId:
    fileFirebaseConfig.projectId ||
    (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() ||
    '',
  appId:
    fileFirebaseConfig.appId ||
    (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() ||
    '',
  storageBucket: fileFirebaseConfig.storageBucket,
  messagingSenderId: fileFirebaseConfig.messagingSenderId,
};

const hasBuiltinFirebaseConfig = Boolean(
  resolvedFirebaseConfig.apiKey &&
    resolvedFirebaseConfig.apiKey !== 'YOUR_FIREBASE_WEB_API_KEY' &&
    resolvedFirebaseConfig.authDomain &&
    resolvedFirebaseConfig.projectId
);

export const BUILTIN_PROJECT_ID = resolvedFirebaseConfig.projectId || '';
export const BUILTIN_AUTH_DOMAIN = resolvedFirebaseConfig.authDomain || '';

export interface WorkspaceUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL?: string | null;
  authSource: 'builtin' | 'custom_client_id';
}

export interface GoogleSignInOptions {
  /** Force Google's OAuth consent screen to re-prompt for unchecked scopes (Gmail / Calendar). */
  forceConsent?: boolean;
  /** Always show Google's multi-account chooser so any user can pick a different account. */
  selectAccount?: boolean;
  /** Pre-fill the active email when incrementally enabling permissions for the current user. */
  loginHint?: string;
  /** Optional explicit public Google OAuth Web Client ID override (*.apps.googleusercontent.com). */
  customClientId?: string;
}

interface GisTokenResponse {
  access_token?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            include_granted_scopes?: boolean;
            prompt?: string;
            hint?: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let cachedFirebaseAuth: Auth | null = null;

function getOptionalFirebaseAuth(): Auth | null {
  if (!hasBuiltinFirebaseConfig) {
    return null;
  }
  if (cachedFirebaseAuth) {
    return cachedFirebaseAuth;
  }
  try {
    const app =
      getApps().length > 0 ? getApp() : initializeApp(resolvedFirebaseConfig);
    cachedFirebaseAuth = getAuth(app);
    return cachedFirebaseAuth;
  } catch {
    return null;
  }
}

function getEnvGoogleClientId(): string {
  const raw = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const check = validateGoogleClientId(raw);
  return check.valid ? check.normalized : '';
}

export function getSavedCustomClientId(): string {
  try {
    const saved = window.localStorage.getItem(CUSTOM_CLIENT_ID_STORAGE_KEY) ?? '';
    const check = validateGoogleClientId(saved);
    if (check.valid) {
      return check.normalized;
    }
    return getEnvGoogleClientId();
  } catch {
    return getEnvGoogleClientId();
  }
}

export function saveCustomClientId(clientId: string): void {
  const check = validateGoogleClientId(clientId);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid Google OAuth Web Client ID.');
  }
  try {
    window.localStorage.setItem(CUSTOM_CLIENT_ID_STORAGE_KEY, check.normalized);
  } catch {
    // ignore storage quota error
  }
}

export function clearSavedCustomClientId(): void {
  try {
    window.localStorage.removeItem(CUSTOM_CLIENT_ID_STORAGE_KEY);
  } catch {
    // ignore storage error
  }
}

function buildPromptValue(options?: GoogleSignInOptions): string {
  const shouldSelectAccount = options?.selectAccount ?? !options?.loginHint;
  const promptParts: string[] = [];
  if (options?.forceConsent) promptParts.push('consent');
  if (shouldSelectAccount) promptParts.push('select_account');
  return promptParts.length > 0 ? promptParts.join(' ') : 'select_account';
}

function buildGoogleProvider(options?: GoogleSignInOptions): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }

  const customParams: Record<string, string> = {
    include_granted_scopes: 'true',
    prompt: buildPromptValue(options),
  };

  if (options?.loginHint) {
    customParams.login_hint = options.loginHint;
  }

  provider.setCustomParameters(customParams);
  return provider;
}

let gisLoadPromise: Promise<void> | null = null;

function ensureGoogleIdentityScript(): Promise<void> {
  if (typeof window !== 'undefined' && window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Unable to load Google Identity Services script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Unable to load Google Identity Services script.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

async function fetchGoogleUserInfo(accessToken: string): Promise<WorkspaceUser> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Connected to Google OAuth, but could not load account profile info.');
  }
  const profile = (await res.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    picture?: string;
  };
  return {
    uid: `custom:${profile.sub || profile.email || 'user'}`,
    email: profile.email ?? null,
    displayName: profile.name ?? profile.email ?? 'Google Account',
    photoURL: profile.picture ?? null,
    authSource: 'custom_client_id',
  };
}

function toWorkspaceUserFromFirebase(fbUser: User): WorkspaceUser {
  return {
    uid: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName,
    photoURL: fbUser.photoURL,
    authSource: 'builtin',
  };
}

export async function fetchGrantedScopeStatus(
  accessToken: string
): Promise<IntegrationScopeStatus> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) {
      return evaluateGrantedScopes(SCOPES);
    }
    const data = (await res.json()) as { scope?: string };
    // Never default an empty data.scope to SCOPES when tokeninfo succeeded—an omitted scope field means zero Workspace scopes were ticked!
    return evaluateGrantedScopes(data.scope ?? '');
  } catch {
    return evaluateGrantedScopes(SCOPES);
  }
}

let isSigningIn = false;
// Strictly keep OAuth access token & active user session in memory (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedScopeStatus: IntegrationScopeStatus | null = null;
let cachedCustomUser: WorkspaceUser | null = null;

export const initAuth = (
  onAuthSuccess?: (
    user: WorkspaceUser,
    token: string,
    scopeStatus: IntegrationScopeStatus
  ) => void,
  onAuthFailure?: () => void
) => {
  const fbAuth = getOptionalFirebaseAuth();
  if (!fbAuth) {
    if (cachedCustomUser && cachedAccessToken) {
      onAuthSuccess?.(
        cachedCustomUser,
        cachedAccessToken,
        cachedScopeStatus ?? evaluateGrantedScopes(SCOPES)
      );
    } else if (!isSigningIn) {
      onAuthFailure?.();
    }
    return () => {};
  }

  return onAuthStateChanged(fbAuth, (fbUser: User | null) => {
    if (cachedCustomUser && cachedAccessToken) {
      onAuthSuccess?.(
        cachedCustomUser,
        cachedAccessToken,
        cachedScopeStatus ?? evaluateGrantedScopes(SCOPES)
      );
      return;
    }

    if (fbUser) {
      if (cachedAccessToken) {
        onAuthSuccess?.(
          toWorkspaceUserFromFirebase(fbUser),
          cachedAccessToken,
          cachedScopeStatus ?? evaluateGrantedScopes(SCOPES)
        );
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        cachedScopeStatus = null;
        onAuthFailure?.();
      }
    } else {
      if (!isSigningIn && !cachedCustomUser) {
        cachedAccessToken = null;
        cachedScopeStatus = null;
        onAuthFailure?.();
      }
    }
  });
};

async function signInWithCustomClientId(
  clientId: string,
  options?: GoogleSignInOptions
): Promise<{
  user: WorkspaceUser;
  accessToken: string;
  scopeStatus: IntegrationScopeStatus;
}> {
  await ensureGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google Identity Services failed to initialize in this browser.');
  }

  const prompt = buildPromptValue(options);
  const fullScope = ['openid', 'email', 'profile', ...SCOPES].join(' ');

  const tokenResponse = await new Promise<GisTokenResponse>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: fullScope,
      include_granted_scopes: true,
      prompt,
      hint: options?.loginHint,
      callback: (resp) => {
        if (resp.error) {
          const err = new Error(resp.error_description || resp.error) as Error & {
            code?: string;
          };
          err.code =
            resp.error === 'access_denied'
              ? 'oauth/access-denied-testing'
              : `oauth/${resp.error}`;
          reject(err);
          return;
        }
        resolve(resp);
      },
      error_callback: (err) => {
        const wrapped = new Error(err.message || err.type || 'Popup closed') as Error & {
          code?: string;
        };
        if (err.type === 'popup_failed_to_open') {
          wrapped.code = 'auth/popup-blocked';
        } else if (err.type === 'popup_closed') {
          wrapped.code = 'auth/popup-closed-by-user';
        }
        reject(wrapped);
      },
    });

    client.requestAccessToken({
      prompt,
      hint: options?.loginHint,
    });
  });

  if (!tokenResponse.access_token) {
    throw new Error('No access token returned by Google OAuth.');
  }

  const token = tokenResponse.access_token;
  const [userProfile, scopeStatus] = await Promise.all([
    fetchGoogleUserInfo(token),
    tokenResponse.scope
      ? Promise.resolve(evaluateGrantedScopes(tokenResponse.scope))
      : fetchGrantedScopeStatus(token),
  ]);

  cachedCustomUser = userProfile;
  cachedAccessToken = token;
  cachedScopeStatus = scopeStatus;

  return {
    user: userProfile,
    accessToken: token,
    scopeStatus,
  };
}

export const googleSignIn = async (
  options?: GoogleSignInOptions
): Promise<{
  user: WorkspaceUser;
  accessToken: string;
  scopeStatus: IntegrationScopeStatus;
}> => {
  try {
    isSigningIn = true;
    const activeCustomClientId = (
      options?.customClientId ?? getSavedCustomClientId()
    ).trim();

    if (activeCustomClientId) {
      return await signInWithCustomClientId(activeCustomClientId, options);
    }

    const fbAuth = getOptionalFirebaseAuth();
    if (!fbAuth) {
      const missingErr = new Error(
        'No default OAuth Client ID is configured in this clone yet. Paste your Google Cloud Web Client ID below or set VITE_GOOGLE_CLIENT_ID in .env.'
      ) as Error & { code?: string };
      missingErr.code = 'oauth/missing-client-id';
      throw missingErr;
    }

    const provider = buildGoogleProvider(options);
    const result = await signInWithPopup(fbAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not retrieve a Google Workspace access token from Sign-In.');
    }

    const token = credential.accessToken;
    const scopeStatus = await fetchGrantedScopeStatus(token);
    const wsUser = toWorkspaceUserFromFirebase(result.user);

    cachedCustomUser = null;
    cachedAccessToken = token;
    cachedScopeStatus = scopeStatus;
    return {
      user: wsUser,
      accessToken: token,
      scopeStatus,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/access_denied|not completed the Google verification/i.test(message)) {
      const tagged = (err instanceof Error ? err : new Error(message)) as Error & {
        code?: string;
      };
      tagged.code = 'oauth/access-denied-testing';
      throw tagged;
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
  cachedScopeStatus = null;
  cachedCustomUser = null;
};

export const logout = async () => {
  const tokenToRevoke = cachedAccessToken;
  const wasCustom = Boolean(cachedCustomUser);
  cachedAccessToken = null;
  cachedScopeStatus = null;
  cachedCustomUser = null;

  if (wasCustom && tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    window.google.accounts.oauth2.revoke(tokenToRevoke);
  }
  const fbAuth = getOptionalFirebaseAuth();
  if (fbAuth) {
    await fbAuth.signOut();
  }
};
