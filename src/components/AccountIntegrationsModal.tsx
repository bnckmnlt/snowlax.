import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Mail,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useLogoConcept } from '../hooks/useLogoConcept';
import type { IntegrationScopeStatus } from '../utils/authScopes';
import { SNOWLUX_LOGO_CONCEPTS } from '../utils/brandAssets';
import {
  detectRuntimeOriginInfo,
  maskClientId,
  validateGoogleClientId,
} from '../utils/oauthConfig';
import { SnowluxLogo } from './SnowluxLogo';

interface AccountIntegrationsModalProps {
  open: boolean;
  userEmail: string;
  userDisplayName: string;
  authSource: 'builtin' | 'custom_client_id';
  savedCustomClientId: string;
  scopeStatus: IntegrationScopeStatus;
  isBusy: boolean;
  onClose: () => void;
  onSwitchAccount: () => void;
  onEnableIntegrations: () => void;
  onSaveCustomClientId: (clientId: string) => void;
  onClearCustomClientId: () => void;
}

export const AccountIntegrationsModal: React.FC<AccountIntegrationsModalProps> = ({
  open,
  userEmail,
  userDisplayName,
  authSource,
  savedCustomClientId,
  scopeStatus,
  isBusy,
  onClose,
  onSwitchAccount,
  onEnableIntegrations,
  onSaveCustomClientId,
  onClearCustomClientId,
}) => {
  const { activeConcept, setActiveConcept } = useLogoConcept();
  const [showClientConfig, setShowClientConfig] = useState(Boolean(savedCustomClientId));
  const [clientInput, setClientInput] = useState(savedCustomClientId);
  const [clientError, setClientError] = useState<string | null>(null);
  const [clientSavedMsg, setClientSavedMsg] = useState<string | null>(null);
  const [originCopied, setOriginCopied] = useState(false);

  const originInfo = useMemo(() => detectRuntimeOriginInfo(), []);

  useEffect(() => {
    setClientInput(savedCustomClientId);
  }, [savedCustomClientId, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, isBusy, onClose]);

  if (!open) return null;

  const handleSaveClient = () => {
    const check = validateGoogleClientId(clientInput);
    if (!check.valid) {
      setClientError(check.error);
      setClientSavedMsg(null);
      return;
    }
    setClientError(null);
    onSaveCustomClientId(check.normalized);
    setClientSavedMsg('Saved Client ID on this device. Click Switch Google Account to connect with it.');
  };

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(originInfo.currentOrigin);
      setOriginCopied(true);
      window.setTimeout(() => setOriginCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="integrations-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <SnowluxLogo variant="mark" markClassName="h-9 w-9" decorative />
            <div>
              <h2
                id="integrations-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Device Credentials &amp; Integrations
              </h2>
              <p className="text-xs text-slate-500">
                Manage your own Google OAuth Client ID, switch accounts, or verify permissions.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close credentials and integrations dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Active Google Account & Device Client ID */}
        <div className="mt-5 rounded-xl border border-slate-200 bg-[#F7F8FA] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Connected Account ·{' '}
                {authSource === 'custom_client_id' ? 'Your Device Client ID' : 'Default Client'}
              </p>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                {userDisplayName || 'Google Workspace User'}
              </p>
              <p className="truncate font-mono text-xs text-slate-600">{userEmail}</p>
            </div>

            <button
              type="button"
              onClick={onSwitchAccount}
              disabled={isBusy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Users className="h-3.5 w-3.5 shrink-0 text-[#0F2942]" aria-hidden="true" />
              <span>{isBusy ? 'Opening Google...' : 'Switch Google Account'}</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 text-xs text-slate-600">
            <span>Use your own Google Cloud OAuth Client ID</span>
            <button
              type="button"
              onClick={() => setShowClientConfig((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold text-[#0F2942] hover:underline whitespace-nowrap"
            >
              <KeyRound className="h-3 w-3 shrink-0 text-amber-600" aria-hidden="true" />
              <span>{showClientConfig ? 'Hide Client ID Setup' : 'Configure Client ID'}</span>
            </button>
          </div>

          {showClientConfig && (
            <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="modal-custom-client-id"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Your Public Web Client ID (Local / Tauri v2)
                </label>
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F2942] hover:underline whitespace-nowrap"
                >
                  <span>Google Credentials</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 rounded border border-slate-200 bg-[#F7F8FA] px-2.5 py-1 text-[11px]">
                <span className="truncate text-slate-600">
                  Authorized Origin:{' '}
                  <code className="font-mono text-slate-800">{originInfo.currentOrigin}</code>
                </span>
                <button
                  type="button"
                  onClick={handleCopyOrigin}
                  className="inline-flex items-center gap-1 font-semibold text-[#0F2942] hover:underline whitespace-nowrap shrink-0"
                >
                  {originCopied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              {savedCustomClientId && (
                <p className="mt-1.5 font-mono text-[11px] text-emerald-700">
                  Active on device: {maskClientId(savedCustomClientId)}
                </p>
              )}

              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  id="modal-custom-client-id"
                  type="text"
                  value={clientInput}
                  onChange={(e) => {
                    setClientInput(e.target.value);
                    if (clientError) setClientError(null);
                  }}
                  placeholder="1234567890-abc.apps.googleusercontent.com"
                  className="h-9 flex-1 rounded-md border border-slate-300 bg-[#F7F8FA] px-2.5 font-mono text-base sm:text-xs text-slate-900 focus:border-[#0F2942] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveClient}
                  className="min-h-[36px] rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C] whitespace-nowrap shrink-0"
                >
                  Save Client ID
                </button>
              </div>

              {savedCustomClientId && (
                <button
                  type="button"
                  onClick={() => {
                    onClearCustomClientId();
                    setClientInput('');
                    setClientSavedMsg('Cleared custom Client ID from this device.');
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Clear saved Client ID</span>
                </button>
              )}

              {clientError && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
                  {clientError}
                </p>
              )}
              {clientSavedMsg && !clientError && (
                <p role="status" className="mt-1.5 text-xs font-medium text-emerald-700">
                  {clientSavedMsg}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Gmail & Google Calendar Live Integration Status */}
        <div className="mt-5 space-y-3">
          <p className="text-xs font-semibold text-slate-700">Workspace Permissions</p>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3">
            <div className="flex min-w-0 items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#0F2942]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Gmail Triage &amp; Career Sync</p>
                <p className="text-xs text-slate-500">
                  {scopeStatus.gmailReadOnlyOnly
                    ? 'Read-only scope granted — enable gmail.modify to archive, mark read, and reply.'
                    : 'Separates daily threads from 45-day direct company, Indeed, JobStreet, and LinkedIn updates.'}
                </p>
              </div>
            </div>
            {scopeStatus.gmailGranted ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Enabled</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onEnableIntegrations}
                disabled={isBusy}
                className="min-h-[34px] rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {scopeStatus.gmailReadOnlyOnly ? 'Enable Modify' : 'Tick Gmail Box'}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3">
            <div className="flex min-w-0 items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  Google Calendar Conflict Guard
                </p>
                <p className="text-xs text-slate-500">
                  Checks free/busy overlaps and books confirmed interview events.
                </p>
              </div>
            </div>
            {scopeStatus.calendarGranted ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Enabled</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onEnableIntegrations}
                disabled={isBusy}
                className="min-h-[34px] rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163B5C] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                Tick Calendar Box
              </button>
            )}
          </div>
        </div>

        {!scopeStatus.allGranted && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              Even when Gmail API is enabled in Google Cloud, Google requires you to{' '}
              <strong>check the permission boxes</strong> on the sign-in consent popup
              {authSource === 'custom_client_id'
                ? ' (and add gmail.modify + calendar.events under Google Auth Platform → Data Access)'
                : ''}
              . Click <strong>Tick Gmail Box</strong> above to re-open consent without signing out.
            </span>
          </div>
        )}

        {/* Active Brand Mark Variant Selector */}
        <div className="mt-5 border-t border-slate-200 pt-4">
          <p className="text-xs font-semibold text-slate-700">Brand Mark Variant</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {SNOWLUX_LOGO_CONCEPTS.map((concept) => {
              const active = activeConcept === concept.id;
              return (
                <button
                  key={concept.id}
                  type="button"
                  onClick={() => setActiveConcept(concept.id)}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border px-2.5 py-2.5 text-center transition-colors ${
                    active
                      ? 'border-[#0F2942] bg-slate-50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <SnowluxLogo
                    variant="mark"
                    concept={concept.id}
                    markClassName="h-7 w-7"
                    decorative
                  />
                  <span className="text-[11px] font-semibold leading-tight">
                    {concept.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span>
            snowlax. connects directly from your local browser or Tauri v2 webview to Google APIs.
            OAuth access tokens stay strictly in session memory.
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onEnableIntegrations}
            disabled={isBusy}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Re-verify Permissions</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163B5C] whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
