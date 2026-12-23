'use client';

// Connects the account signed in on this browser for any extension-based platform: the extension
// opens the member's profile, reads its URL, and it is saved through the profile details API.
// LinkedIn and Indeed both use this; the platform config supplies the brand and which profile to
// read. Manual-link platforms use ProfileLinkConnect instead.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { ApiError } from '@/lib/api';
import { getPlatformProfile, isExtensionConfigured, pingExtension } from '@/lib/extensionBridge';
import { EXTENSION_STORE_URL } from '@/lib/extensionConfig';
import { savePlatformUrl, type PlatformConfig } from '@/lib/platforms';

type ConnectState = 'idle' | 'connecting' | 'signed-out' | 'no-extension' | 'error';
type Phase = 0 | 1 | 2;

function displayUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

function Progress({ phase, color }: { phase: Phase; color: string }) {
  const labels = ['Opening your profile', 'Reading your profile link', 'Linking it to JobBuddy'];
  return (
    <ol className="mt-4 space-y-2.5 border-t border-border pt-4" aria-live="polite">
      {labels.map((label, index) => {
        const done = index < phase;
        const active = index === phase;
        return (
          <li key={label} className="flex items-center gap-2.5 text-xs">
            <span
              className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${
                done
                  ? 'bg-primary text-primary-foreground'
                  : active
                    ? ''
                    : 'border border-border text-muted-foreground'
              }`}
              style={active ? { color } : undefined}
            >
              {done ? (
                <Check size={11} strokeWidth={3} />
              ) : active ? (
                <Loader2 size={15} className="animate-spin" />
              ) : null}
            </span>
            <span
              className={
                active
                  ? 'font-medium text-foreground'
                  : done
                    ? 'text-foreground'
                    : 'text-muted-foreground'
              }
            >
              {label}
              {active && '…'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Notice({
  tone,
  children,
  action,
}: {
  tone: 'warning' | 'danger';
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={`mt-4 flex items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed ${
        tone === 'warning'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
          : 'border-danger/25 bg-danger/10 text-danger'
      }`}
    >
      <AlertCircle size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  );
}

export default function ExtensionProfileConnect({
  platform,
  value,
  onConnected,
  disabledReason,
}: {
  platform: PlatformConfig;
  /** The saved profile URL for this platform, or '' when none is saved. */
  value: string;
  onConnected: (url: string) => void;
  /** Shown instead of allowing a connect, e.g. while the extension is missing. */
  disabledReason?: string;
}) {
  const [state, setState] = useState<ConnectState>('idle');
  const [phase, setPhase] = useState<Phase>(0);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const label = platform.label;
  const color = platform.brandColor;

  // Optional pasted-link fallback, for when the installed extension can't read this platform yet.
  const manual = platform.connect.kind === 'extension' ? platform.connect.manual : undefined;
  const [showManual, setShowManual] = useState(false);
  const [manualReason, setManualReason] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const saveManual = async () => {
    const url = manualInput.trim();
    if (!url || savingManual || !manual) return;
    if (!new RegExp(manual.host.replace(/\./g, '\\.'), 'i').test(url)) {
      setError(`That doesn’t look like a ${label} link. Use your ${manual.host} profile URL.`);
      return;
    }
    setSavingManual(true);
    setError('');
    try {
      await savePlatformUrl(platform.id, url);
      onConnected(url);
      setManualInput('');
      setShowManual(false);
      setManualReason('');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : `Could not save your ${label} link. Try again.`
      );
    } finally {
      setSavingManual(false);
    }
  };

  const connect = async () => {
    if (busy.current || disabledReason) return;
    busy.current = true;
    setState('connecting');
    setPhase(0);
    setError('');
    let readingTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!isExtensionConfigured() || !(await pingExtension())) {
        setState('no-extension');
        return;
      }
      // The extension reports only the result; show reading once the profile has had time to open.
      readingTimer = setTimeout(() => setPhase(1), 2500);
      const result = await getPlatformProfile(platform.id);
      clearTimeout(readingTimer);
      if (!result.signedIn) {
        setState('signed-out');
        return;
      }
      if (!result.profileUrl) throw new Error(`Could not read your ${label} profile link.`);
      setPhase(2);
      await savePlatformUrl(platform.id, result.profileUrl);
      onConnected(result.profileUrl);
      setState('idle');
    } catch (err) {
      const message = err instanceof Error ? err.message : `Could not connect ${label}.`;
      if (manual) {
        // This extension build can't read the platform yet: offer the pasted-link fallback.
        setShowManual(true);
        setManualReason(
          `We couldn’t auto-connect ${label} yet. Paste your ${label} profile link instead.`
        );
        setError('');
        setState('idle');
      } else {
        setError(message);
        setState('error');
      }
    } finally {
      clearTimeout(readingTimer);
      busy.current = false;
    }
  };

  // Back from signing in to the platform in the other tab: try again on its own.
  useEffect(() => {
    if (state !== 'signed-out') return;
    const retry = () => void connect();
    window.addEventListener('focus', retry);
    return () => window.removeEventListener('focus', retry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const connecting = state === 'connecting';
  const connected = Boolean(value) && !connecting;
  const retryButton = (
    <button
      type="button"
      onClick={() => void connect()}
      className="flex-shrink-0 font-medium underline underline-offset-2"
    >
      Try again
    </button>
  );

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${connected ? 'border-primary/30 bg-primary/5' : 'bg-card'}`}
      style={connected ? undefined : { borderColor: `${color}40` }}
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <span className="relative flex-shrink-0" aria-hidden="true">
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl shadow-sm"
            style={{ backgroundColor: color }}
          >
            <platform.Mark className="h-5 w-5 fill-white" />
          </span>
          {connected && (
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground">
              <Check size={11} strokeWidth={3} />
            </span>
          )}
        </span>
        <div className="min-w-[12rem] flex-1">
          {connected ? (
            <>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-foreground">
                {label} connected
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-2xs font-medium text-primary">
                  Active
                </span>
              </p>
              <a
                href={value}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <span className="truncate">{displayUrl(value)}</span>
                <ExternalLink size={11} className="flex-shrink-0" aria-hidden="true" />
              </a>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-foreground">
                {connecting ? `Connecting ${label}…` : `Connect your ${label}`}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {connecting
                  ? 'We opened your profile in a new tab. You’ll be brought back here automatically.'
                  : `We’ll open your ${label} profile, pick up its link and bring you right back.`}
              </p>
            </>
          )}
        </div>
        {connected ? (
          <button
            type="button"
            onClick={() => void connect()}
            disabled={Boolean(disabledReason)}
            className="btn-ghost px-3 py-2 text-xs disabled:opacity-50"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Reconnect
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void connect()}
            disabled={connecting || Boolean(disabledReason)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 sm:w-auto"
            style={{ backgroundColor: color }}
          >
            {connecting ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
            {connecting ? 'Connecting…' : `Connect ${label}`}
          </button>
        )}
      </div>

      {connecting && <Progress phase={phase} color={color} />}

      {!connected && !connecting && state === 'idle' && !showManual && (
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-2xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Lock size={11} aria-hidden="true" /> No password shared
          </span>
          <span className="inline-flex items-center gap-1">
            <Check size={11} aria-hidden="true" /> Uses your signed-in {label}
          </span>
          <span className="inline-flex items-center gap-1">
            <Zap size={11} aria-hidden="true" /> Takes a few seconds
          </span>
          {manual && (
            <button
              type="button"
              onClick={() => setShowManual(true)}
              className="inline-flex items-center gap-1 font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              <Link2 size={11} aria-hidden="true" /> Paste link instead
            </button>
          )}
        </div>
      )}

      {!connected && manual && showManual && (
        <div className="mt-3.5 border-t border-border pt-3.5">
          {manualReason ? (
            <p className="mb-2 flex items-start gap-2 text-2xs leading-relaxed text-amber-700 dark:text-amber-400">
              <AlertCircle size={13} className="mt-px flex-shrink-0" aria-hidden="true" />
              {manualReason}
            </p>
          ) : (
            <p className="mb-2 text-2xs text-muted-foreground">
              Open your {label} profile, copy the page link and paste it here.
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="url"
              inputMode="url"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void saveManual();
                }
              }}
              placeholder={manual.placeholder}
              aria-label={`${label} profile URL`}
              maxLength={500}
              disabled={savingManual}
              className="input-base w-full flex-1 text-xs"
            />
            <button
              type="button"
              onClick={() => void saveManual()}
              disabled={savingManual || !manualInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 sm:py-2"
              style={{ backgroundColor: color }}
            >
              {savingManual ? (
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              ) : null}
              {savingManual ? 'Saving…' : 'Save link'}
            </button>
          </div>
          {error && <p className="mt-2 text-2xs text-danger">{error}</p>}
        </div>
      )}

      {disabledReason && !connecting && (
        <p className="mt-3 text-xs text-muted-foreground">{disabledReason}</p>
      )}

      {state === 'signed-out' && (
        <Notice tone="warning" action={retryButton}>
          You’re not signed in to {label}. Sign in on the {label} tab we opened, then come back.
          We’ll connect automatically.
        </Notice>
      )}
      {state === 'no-extension' && (
        <Notice tone="danger" action={retryButton}>
          The JobBuddy Chrome extension is needed to connect {label}.{' '}
          <a
            href={EXTENSION_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2"
          >
            Add it to Chrome <ExternalLink size={11} aria-hidden="true" />
          </a>
        </Notice>
      )}
      {state === 'error' && (
        <Notice tone="danger" action={retryButton}>
          {error}
        </Notice>
      )}
    </div>
  );
}
