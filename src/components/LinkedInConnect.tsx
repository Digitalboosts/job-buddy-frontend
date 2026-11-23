'use client';

// Connects the LinkedIn account signed in on this browser: the extension opens the member's
// profile, reads its URL and it is saved as linkedin_profile_url through the existing
// profile details API.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Check, ExternalLink, Loader2, Lock, RefreshCw, Zap } from 'lucide-react';
import { saveProfileDetails } from '@/lib/api';
import { getLinkedInProfile, isExtensionConfigured, pingExtension } from '@/lib/extensionBridge';
import { EXTENSION_STORE_URL } from '@/lib/extensionConfig';

type ConnectState = 'idle' | 'connecting' | 'signed-out' | 'no-extension' | 'error';
type Phase = 0 | 1 | 2;

const PHASES = [
  'Opening your LinkedIn profile',
  'Reading your profile link',
  'Linking it to JobBuddy',
];
const LINKEDIN_BLUE = '#0a66c2';

function LinkedInLogo({ connected }: { connected: boolean }) {
  return (
    <span className="relative flex-shrink-0" aria-hidden="true">
      <span
        className="flex h-11 w-11 items-center justify-center rounded-xl shadow-sm"
        style={{ backgroundColor: LINKEDIN_BLUE }}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-white">
          <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45Z" />
        </svg>
      </span>
      {connected && (
        <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground">
          <Check size={11} strokeWidth={3} />
        </span>
      )}
    </span>
  );
}

function displayUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

function Progress({ phase }: { phase: Phase }) {
  return (
    <ol className="mt-4 space-y-2.5 border-t border-border pt-4" aria-live="polite">
      {PHASES.map((label, index) => {
        const done = index < phase;
        const active = index === phase;
        return (
          <li key={label} className="flex items-center gap-2.5 text-xs">
            <span
              className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full ${
                done
                  ? 'bg-primary text-primary-foreground'
                  : active
                    ? 'text-[#0a66c2]'
                    : 'border border-border text-muted-foreground'
              }`}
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

export default function LinkedInConnect({
  value,
  onConnected,
  disabledReason,
}: {
  /** The saved linkedin_profile_url, or '' when none is saved. */
  value: string;
  onConnected: (url: string) => void;
  /** Shown instead of allowing a connect, e.g. while the extension is missing. */
  disabledReason?: string;
}) {
  const [state, setState] = useState<ConnectState>('idle');
  const [phase, setPhase] = useState<Phase>(0);
  const [error, setError] = useState('');
  const busy = useRef(false);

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
      const result = await getLinkedInProfile();
      clearTimeout(readingTimer);
      if (!result.signedIn) {
        setState('signed-out');
        return;
      }
      if (!result.profileUrl) throw new Error('Could not read your LinkedIn profile link.');
      setPhase(2);
      await saveProfileDetails({ linkedin_profile_url: result.profileUrl });
      onConnected(result.profileUrl);
      setState('idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect LinkedIn.');
      setState('error');
    } finally {
      clearTimeout(readingTimer);
      busy.current = false;
    }
  };

  // Back from signing in to LinkedIn in the other tab: try again on its own.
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
      className={`rounded-xl border p-4 transition-colors ${
        connected
          ? 'border-primary/30 bg-primary/5'
          : 'border-[#0a66c2]/25 bg-gradient-to-br from-[#0a66c2]/[0.07] via-card to-card'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <LinkedInLogo connected={connected} />
        <div className="min-w-[12rem] flex-1">
          {connected ? (
            <>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-foreground">
                LinkedIn connected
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
                {connecting ? 'Connecting LinkedIn…' : 'Connect your LinkedIn'}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {connecting
                  ? 'We opened your profile in a new tab. You’ll be brought back here automatically.'
                  : 'We’ll open your LinkedIn profile, pick up its link and bring you right back.'}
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
            style={{ backgroundColor: LINKEDIN_BLUE }}
          >
            {connecting ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
            {connecting ? 'Connecting…' : 'Connect LinkedIn'}
          </button>
        )}
      </div>

      {connecting && <Progress phase={phase} />}

      {!connected && !connecting && state === 'idle' && (
        <div className="mt-3.5 flex flex-wrap gap-x-4 gap-y-1.5 text-2xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Lock size={11} aria-hidden="true" /> No password shared
          </span>
          <span className="inline-flex items-center gap-1">
            <Check size={11} aria-hidden="true" /> Uses your signed-in LinkedIn
          </span>
          <span className="inline-flex items-center gap-1">
            <Zap size={11} aria-hidden="true" /> Takes a few seconds
          </span>
        </div>
      )}

      {disabledReason && !connecting && (
        <p className="mt-3 text-xs text-muted-foreground">{disabledReason}</p>
      )}

      {state === 'signed-out' && (
        <Notice tone="warning" action={retryButton}>
          You’re not signed in to LinkedIn. Sign in on the LinkedIn tab we opened, then come back.
          We’ll connect automatically.
        </Notice>
      )}
      {state === 'no-extension' && (
        <Notice tone="danger" action={retryButton}>
          The JobBuddy Chrome extension is needed to connect LinkedIn.{' '}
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
