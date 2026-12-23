'use client';

// The card-based picker for the user's job platform. Cards come from the platform registry, so it
// grows automatically as platforms are added. Presentational: it reports a choice and shows
// per-platform connection state; the parent saves it.

import { Check, Loader2 } from 'lucide-react';
import type { SelectedProfile } from '@/lib/api';
import { PLATFORMS, type PlatformId } from '@/lib/platforms';

export interface PlatformSelectProps {
  value: PlatformId | null;
  onChange: (platform: PlatformId) => void;
  /** Whether each platform's profile link is connected, shown as a status line. */
  connected?: Partial<Record<PlatformId, boolean>>;
  /** The platform whose choice is being saved, if any. */
  busy?: SelectedProfile | null;
  disabled?: boolean;
  className?: string;
}

export default function PlatformSelect({
  value,
  onChange,
  connected,
  busy,
  disabled,
  className = '',
}: PlatformSelectProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Job platform"
      className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 ${className}`}
    >
      {PLATFORMS.map((platform) => {
        const selected = value === platform.id;
        const isConnected = connected?.[platform.id];
        const saving = busy === platform.id;
        return (
          <button
            key={platform.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(platform.id)}
            disabled={disabled || saving}
            className={`group relative flex flex-col gap-2.5 rounded-xl border p-3.5 text-left transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
              selected
                ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary'
                : 'border-border bg-card hover:border-primary/40 hover:bg-primary/[0.03]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg shadow-sm"
                style={{ backgroundColor: platform.brandColor }}
              >
                <platform.Mark className="h-4 w-4 fill-white" />
              </span>
              <span className="flex-1">
                <span className="block text-sm font-semibold text-foreground">
                  {platform.label}
                </span>
                <span className="block text-2xs text-muted-foreground">{platform.tagline}</span>
              </span>
              <span
                className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border transition-colors ${
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border text-transparent'
                }`}
                aria-hidden="true"
              >
                {saving ? (
                  <Loader2 size={11} className="animate-spin text-primary" />
                ) : (
                  <Check size={12} strokeWidth={3} />
                )}
              </span>
            </span>
            {connected !== undefined && (
              <span
                className={`inline-flex w-fit items-center gap-1 rounded-full px-1.5 py-0.5 text-2xs font-medium ${
                  isConnected
                    ? 'bg-success/10 text-success'
                    : 'bg-muted-foreground/10 text-muted-foreground'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isConnected ? 'bg-success' : 'bg-muted-foreground/50'
                  }`}
                />
                {isConnected ? 'Profile linked' : 'Not linked yet'}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
