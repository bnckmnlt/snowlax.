import { useEffect, useState } from 'react';
import {
  type GoogleSignInOptions,
  SCOPES,
  type WorkspaceUser,
  clearAccessToken,
  clearSavedCustomClientId,
  getSavedCustomClientId,
  googleSignIn,
  initAuth,
  logout,
  saveCustomClientId,
} from './services/auth';
import type { WorkspaceSection } from './types/career';
import {
  type IntegrationScopeStatus,
  evaluateGrantedScopes,
} from './utils/authScopes';
import { useLogoConcept } from './hooks/useLogoConcept';
import { buildFaviconDataUri } from './utils/brandAssets';
import { AuthenticatedWorkspace } from './components/AuthenticatedWorkspace';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SnowluxLogo } from './components/SnowluxLogo';
import { StandaloneCareerStudioShell } from './components/StandaloneCareerStudioShell';

export default function App() {
  const { activeConcept } = useLogoConcept();
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [standaloneCareerOpen, setStandaloneCareerOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || params.get('studio') === 'career';
  });
  const [initialWorkspaceSection, setInitialWorkspaceSection] =
    useState<WorkspaceSection>('triage');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<WorkspaceUser | null>(null);
  const [scopeStatus, setScopeStatus] = useState<IntegrationScopeStatus>(() =>
    evaluateGrantedScopes(SCOPES)
  );
  const [customClientId, setCustomClientId] = useState<string>(() => getSavedCustomClientId());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [isAccessDeniedNotice, setIsAccessDeniedNotice] = useState(false);

  // Inject transparent snowlux. geometric SVG favicon synced to active logo variant
  useEffect(() => {
    const uri = buildFaviconDataUri(activeConcept);
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/svg+xml';
      document.head.appendChild(link);
    }
    link.href = uri;
  }, [activeConcept]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken, grantedStatus) => {
        setUser(signedInUser);
        setToken(accessToken);
        setScopeStatus(grantedStatus);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleSaveCustomClientId = (clientId: string) => {
    saveCustomClientId(clientId);
    setCustomClientId(clientId);
  };

  const handleClearCustomClientId = () => {
    clearSavedCustomClientId();
    setCustomClientId('');
  };

  const performGoogleAuth = async (options?: GoogleSignInOptions): Promise<boolean> => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setIsAccessDeniedNotice(false);
    try {
      const result = await googleSignIn(options);
      setToken(result.accessToken);
      setUser(result.user);
      setScopeStatus(result.scopeStatus);
      setNeedsAuth(false);
      return true;
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'oauth/access-denied-testing') {
        setIsAccessDeniedNotice(true);
        setAuthNotice(
          'Google returned Error 403: access_denied. To use any Google account seamlessly on your device without waiting for approval, paste your own public Google Cloud Web Client ID below.'
        );
      } else if (code === 'oauth/missing-client-id') {
        setIsAccessDeniedNotice(true);
        setAuthNotice(
          'No default OAuth client is configured in this local clone yet. Paste your own public Google Cloud Web Client ID below (or set VITE_GOOGLE_CLIENT_ID in .env) to connect in 60 seconds.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice(
          'Your browser blocked the Google sign-in pop-up. Allow pop-ups for this site and try again.'
        );
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        if (needsAuth) {
          setAuthNotice(
            'Sign-in closed before completing. You can connect with your own Google OAuth Client ID below or open Career Studio directly.'
          );
        }
      } else {
        setAuthNotice(
          'Could not complete Google sign-in. Check pop-up permissions or paste your own Google OAuth Web Client ID below.'
        );
      }
      return false;
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogin = async () => {
    await performGoogleAuth({ selectAccount: true });
  };

  const handleConnectFromStandaloneCareer = async () => {
    setInitialWorkspaceSection('career');
    const ok = await performGoogleAuth({ selectAccount: true });
    if (ok) {
      setStandaloneCareerOpen(false);
    }
  };

  const handleConnectWithCustomClientId = async (explicitClientId?: string) => {
    await performGoogleAuth({
      selectAccount: true,
      forceConsent: true,
      customClientId: explicitClientId,
    });
  };

  const handleSwitchAccountInWorkspace = async () => {
    await performGoogleAuth({ selectAccount: true });
  };

  const handleEnableIntegrationsInWorkspace = async () => {
    await performGoogleAuth({
      forceConsent: true,
      selectAccount: !user?.email,
      loginHint: user?.email ?? undefined,
    });
  };

  const handleMarkGmailPermissionMissing = () => {
    setScopeStatus((prev) =>
      prev.gmailGranted
        ? {
            ...prev,
            gmailGranted: false,
            allGranted: false,
          }
        : prev
    );
  };

  const handleAuthExpired = (reason: string) => {
    clearAccessToken();
    setToken(null);
    setNeedsAuth(true);
    setAuthNotice(reason);
  };

  const handleSignOut = async () => {
    await logout();
    setToken(null);
    setUser(null);
    setNeedsAuth(true);
    setAuthNotice(null);
    setIsAccessDeniedNotice(false);
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <SnowluxLogo variant="vertical" markClassName="h-12 w-12" wordmarkClassName="text-xl" />
          <div className="flex items-center gap-2.5">
            <div
              className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#0F2942]"
              role="status"
              aria-label="Checking Google Workspace connection"
            />
            <p className="text-sm font-medium text-slate-600">Waking up snowlax. session...</p>
          </div>
        </div>
      </div>
    );
  }

  if (needsAuth || !user || !token) {
    if (standaloneCareerOpen) {
      return (
        <StandaloneCareerStudioShell
          onBackToLanding={() => setStandaloneCareerOpen(false)}
          onConnectGoogle={handleConnectFromStandaloneCareer}
          isSigningIn={isLoggingIn}
        />
      );
    }

    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        onOpenStandaloneCareerStudio={() => setStandaloneCareerOpen(true)}
        savedCustomClientId={customClientId}
        onSaveCustomClientId={handleSaveCustomClientId}
        onClearCustomClientId={handleClearCustomClientId}
        onConnectWithCustomClientId={handleConnectWithCustomClientId}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        isAccessDeniedNotice={isAccessDeniedNotice}
      />
    );
  }

  return (
    <AuthenticatedWorkspace
      key={user.uid}
      user={user}
      token={token}
      scopeStatus={scopeStatus}
      savedCustomClientId={customClientId}
      onSaveCustomClientId={handleSaveCustomClientId}
      onClearCustomClientId={handleClearCustomClientId}
      isUpdatingAuth={isLoggingIn}
      initialSection={initialWorkspaceSection}
      onSwitchAccount={handleSwitchAccountInWorkspace}
      onEnableIntegrations={handleEnableIntegrationsInWorkspace}
      onMarkGmailScopeMissing={handleMarkGmailPermissionMissing}
      onAuthExpired={handleAuthExpired}
      onSignOut={handleSignOut}
    />
  );
}
