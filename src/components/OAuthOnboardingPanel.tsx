import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Laptop,
  RotateCcw,
} from 'lucide-react';
import { SCOPES } from '../services/auth';
import {
  detectRuntimeOriginInfo,
  maskClientId,
  validateGoogleClientId,
} from '../utils/oauthConfig';

interface OAuthOnboardingPanelProps {
  savedCustomClientId: string;
  onSaveCustomClientId: (clientId: string) => void;
  onClearCustomClientId: () => void;
  onConnectWithClientId: (clientId?: string) => void;
  isSigningIn: boolean;
}

export const OAuthOnboardingPanel: React.FC<OAuthOnboardingPanelProps> = ({
  savedCustomClientId,
  onSaveCustomClientId,
  onClearCustomClientId,
  onConnectWithClientId,
  isSigningIn,
}) => {
  const [clientIdInput, setClientIdInput] = useState(savedCustomClientId);
  const [inputError, setInputError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const originInfo = useMemo(() => detectRuntimeOriginInfo(), []);

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedToken(key);
      window.setTimeout(() => {
        setCopiedToken((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleSaveOnly = () => {
    const validation = validateGoogleClientId(clientIdInput);
    if (!validation.valid) {
      setInputError(validation.error);
      setSavedNotice(null);
      return;
    }
    setInputError(null);
    onSaveCustomClientId(validation.normalized);
    setClientIdInput(validation.normalized);
    setSavedNotice(
      'Saved your Web Client ID on this device. All Google sign-ins now connect directly through your own credentials.'
    );
  };

  const handleSaveAndConnect = () => {
    const validation = validateGoogleClientId(clientIdInput);
    if (!validation.valid) {
      setInputError(validation.error);
      setSavedNotice(null);
      return;
    }
    setInputError(null);
    setSavedNotice(null);
    onSaveCustomClientId(validation.normalized);
    setClientIdInput(validation.normalized);
    onConnectWithClientId(validation.normalized);
  };

  const handleResetDefault = () => {
    onClearCustomClientId();
    setClientIdInput('');
    setInputError(null);
    setSavedNotice('Cleared custom Client ID from this device.');
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 text-left lg:p-8">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold text-[#0F2942]">
            Self-Serve Device Credentials · Local &amp; Tauri v2 Ready
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            Connect any Google account with your own OAuth Client ID.
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
            No waiting for developer approval or shared rate limits. Create a free Web Client ID in
            your own Google Cloud Console once, paste it below, and run{' '}
            <strong className="font-semibold text-slate-900">snowlax.</strong> privately on your
            machine.
          </p>
        </div>

        {savedCustomClientId && (
          <span className="font-mono text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
            Device Client Active: {maskClientId(savedCustomClientId)}
          </span>
        )}
      </div>

      {/* 3-Step Self-Serve Credential Guide */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Step 01 */}
        <div className="flex flex-col justify-between border-b border-slate-200 pb-5 lg:border-r lg:border-b-0 lg:pr-6 lg:pb-0">
          <div>
            <p className="font-mono text-xs font-semibold text-[#0F2942]">01. Enable Free APIs</p>
            <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
              Turn on Gmail &amp; Calendar in Google Cloud
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Open Google Cloud Console, create a free personal project, and enable the{' '}
              <strong>Gmail API</strong> and <strong>Google Calendar API</strong>.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
            <a
              href="https://console.cloud.google.com/apis/library/gmail.googleapis.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0F2942] hover:underline whitespace-nowrap"
            >
              <span>Gmail API</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <a
              href="https://console.cloud.google.com/apis/library/calendar-json.googleapis.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0F2942] hover:underline whitespace-nowrap"
            >
              <span>Calendar API</span>
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Step 02 */}
        <div className="flex flex-col justify-between border-b border-slate-200 pb-5 lg:border-r lg:border-b-0 lg:pr-6 lg:pb-0">
          <div>
            <p className="font-mono text-xs font-semibold text-[#0F2942]">
              02. Configure Scopes &amp; Origin
            </p>
            <h3 className="mt-1 font-display text-sm font-bold text-slate-900">
              Add Data Access scopes, Audience &amp; Web Origin
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              In <strong>Google Auth Platform</strong>, add your email in <strong>Audience</strong>{' '}
              and paste both scopes below in <strong>Data Access</strong>. Create a{' '}
              <strong>Web application Client ID</strong> with this origin, and{' '}
              <strong>tick both permission boxes</strong> on Google&apos;s sign-in screen:
            </p>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F7F8FA] px-3 py-1.5">
              <code className="truncate font-mono text-[11px] text-slate-800">
                {originInfo.currentOrigin}
              </code>
              <button
                type="button"
                onClick={() => copyText(originInfo.currentOrigin, 'origin')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2942] hover:underline whitespace-nowrap shrink-0"
              >
                {copiedToken === 'origin' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy Origin</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Laptop className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                <span>
                  Tauri v2 desktop origin:{' '}
                  <code className="font-mono text-slate-700">http://localhost:1420</code>
                </span>
              </span>

              <button
                type="button"
                onClick={() => copyText(SCOPES.join(' '), 'scopes')}
                className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                {copiedToken === 'scopes' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span>Scopes Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy Scopes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Step 03: Input & Connect */}
        <div className="flex flex-col justify-between">
          <div>
            <p className="font-mono text-xs font-semibold text-amber-700">
              03. Paste Client ID &amp; Launch
            </p>
            <label
              htmlFor="custom-google-client-id"
              className="mt-1 block font-display text-sm font-bold text-slate-900"
            >
              Your Public Web Client ID
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Ends in <code className="font-mono text-slate-700">.apps.googleusercontent.com</code>{' '}
              (no client secret needed).
            </p>

            <input
              id="custom-google-client-id"
              type="text"
              value={clientIdInput}
              onChange={(e) => {
                setClientIdInput(e.target.value);
                if (inputError) setInputError(null);
                if (savedNotice) setSavedNotice(null);
              }}
              placeholder="1234567890-abcdefg.apps.googleusercontent.com"
              spellCheck={false}
              autoComplete="off"
              className="mt-2.5 h-10 w-full rounded-lg border border-slate-300 bg-[#F7F8FA] px-3 font-mono text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAndConnect}
                disabled={isSigningIn}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F2942] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                <span>{isSigningIn ? 'Connecting...' : 'Save & Sign In'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveOnly}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Save on Device
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#0F2942] hover:underline whitespace-nowrap"
              >
                <span>Open Google Credentials</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>

              {savedCustomClientId && (
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Clear Saved ID</span>
                </button>
              )}
            </div>

            {inputError && (
              <p role="alert" className="text-xs font-medium text-red-600">
                {inputError}
              </p>
            )}

            {savedNotice && !inputError && (
              <p role="status" className="text-xs font-medium text-emerald-700">
                {savedNotice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
