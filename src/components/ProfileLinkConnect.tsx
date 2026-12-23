'use client';

// Saves a profile link for any platform that connects by a pasted URL (Indeed today, and any
// future board whose registry entry uses connect.kind === 'manual-url'). The backend validates the
// host and, once saved, refuses any change (409) — so a saved link is shown read-only.

import { useState, type ReactNode } from 'react';
import { AlertCircle, Check, ExternalLink, Loader2, Lock } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { savePlatformUrl, type PlatformConfig } from '@/lib/platforms';

function displayUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="mt-3 flex items-start gap-2.5 rounded-lg border border-danger/25 bg-danger/10 p-3 text-xs leading-relaxed text-danger"
    >
      <AlertCircle size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
      <div className="flex-1">{children}</div>
    </div>
  );
}

export default function ProfileLinkConnect({
  platform,
  value,
  onConnected,
}: {
  platform: PlatformConfig;
  /** The saved profile link, or '' when none is saved. */
  value: string;
  onConnected: (url: string) => void;
}) {
  const [input, setInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const connect = platform.connect;
  const host = connect.kind === 'manual-url' ? connect.host : '';
  const placeholder = connect.kind === 'manual-url' ? connect.placeholder : '';
  const connected = Boolean(value);

  const save = async () => {
    const url = input.trim();
    if (!url || saving) return;
    // Mirror the backend rule so the user gets feedback before the request.
    if (host && !new RegExp(host.replace(/\./g, '\\.'), 'i').test(url)) {
      setError(`That doesn’t look like a ${platform.label} link. Use your ${host} profile URL.`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await savePlatformUrl(platform.id, url);
      onConnected(url);
      setInput('');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : `Could not save your ${platform.label} link. Try again.`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        connected ? 'border-primary/30 bg-primary/5' : 'border-border bg-card'
      }`}
      style={connected ? undefined : { borderColor: `${platform.brandColor}40` }}
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <span className="relative flex-shrink-0" aria-hidden="true">
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl shadow-sm"
            style={{ backgroundColor: platform.brandColor }}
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
                {platform.label} connected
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
                Add your {platform.label} profile
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Open your {platform.label} profile, copy the page link and paste it here.
              </p>
            </>
          )}
        </div>
      </div>

      {connected ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-2xs text-muted-foreground">
          <Lock size={11} aria-hidden="true" /> Saved and locked — this link can’t be changed.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            inputMode="url"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void save();
              }
            }}
            placeholder={placeholder}
            aria-label={`${platform.label} profile URL`}
            maxLength={500}
            disabled={saving}
            className="input-base w-full flex-1 text-xs"
          />
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !input.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 sm:py-2"
            style={{ backgroundColor: platform.brandColor }}
          >
            {saving ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : null}
            {saving ? 'Saving…' : 'Save link'}
          </button>
        </div>
      )}

      {error && <Notice>{error}</Notice>}
    </div>
  );
}
