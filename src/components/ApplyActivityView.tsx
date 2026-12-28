'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  Send,
  Square,
  Video,
  X,
} from 'lucide-react';
import { getApplyFrame, type ApplicationStatus } from '@/lib/extensionBridge';

// How often to pull a fresh screenshot from the extension while the bot is working (~1.4 fps).
const FRAME_POLL_MS = 700;
// After the application ends, keep the panel up briefly so the outcome is visible, then close it.
const AUTO_CLOSE_MS = 4000;

// A full-sentence description of each step, for the live activity panel (the Claude-style feed).
const APPLY_STEP_TEXT: Record<ApplicationStatus, string> = {
  idle: 'Finished.',
  opening: 'Opening the job posting…',
  filling: 'Filling in your details from your resume…',
  needs_answers: 'Answering the screening questions…',
  submitting: 'Submitting the application…',
  paused: 'Paused — waiting for you to hand it back.',
  manual: 'Handed the form to you to finish the last steps.',
  submitted: 'Application submitted.',
  error: 'Could not finish this application.',
};

// Statuses that mean the extension is still working (so the current step should animate).
export const APPLY_ACTIVE_STATUSES: ApplicationStatus[] = [
  'opening',
  'filling',
  'needs_answers',
  'submitting',
  'paused',
];

export interface ApplyActivityJob {
  title?: string;
  company?: string;
  url?: string;
}

export interface ApplyEvent {
  status: ApplicationStatus;
  at: number;
  detail?: string;
}

// Add a step to the log, skipping an unchanged repeat but updating a step whose detail moved on
// (e.g. more screening questions were found). Used by both apply flows' setState updaters.
export function appendApplyEvent(
  prev: ApplyEvent[],
  status: ApplicationStatus,
  detail?: string
): ApplyEvent[] {
  const last = prev[prev.length - 1];
  if (last && last.status === status && last.detail === detail) return prev;
  if (last && last.status === status) {
    return [...prev.slice(0, -1), { status, at: last.at, detail }];
  }
  return [...prev, { status, at: Date.now(), detail }];
}

/**
 * A live view of the application the extension is running: a near-real-time screenshot preview of
 * the apply tab (captured by the extension over the debugger API and polled here), the current
 * step, and a collapsible timeline of every step with its time. Shared by search and dashboard.
 */
export default function ApplyActivityView({
  job,
  events,
  busy,
  onDismiss,
  onStop,
}: {
  job: ApplyActivityJob;
  events: ApplyEvent[];
  busy: boolean;
  onDismiss: () => void;
  /**
   * Abort the application that is in flight. When provided, a Stop button shows while the bot is
   * working so the user can cancel mid-apply; the parent is responsible for telling the extension
   * to stop and tearing down its own watch. Omit it to hide the button.
   */
  onStop?: () => void | Promise<void>;
}) {
  const last = events[events.length - 1];
  const finalStatus = last?.status;
  const done = finalStatus === 'submitted';
  const failed = finalStatus === 'error';
  const handedOff = finalStatus === 'manual';

  // Pull the live screenshot from the extension while the bot is working; freeze on the last
  // frame once it finishes. Keeps the newest non-empty frame to avoid flashing to blank.
  const [frame, setFrame] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  // Tracks a user-initiated stop so the panel reads "Stopping…" then "Application stopped",
  // whatever the extension's last status was. The parent does the real aborting in onStop.
  const [stopping, setStopping] = useState(false);
  const handleStop = async () => {
    if (stopping || !onStop) return;
    setStopping(true);
    try {
      await onStop();
    } catch {
      // Best-effort: the panel still reflects the stop even if the extension was slow to answer.
    }
  };

  useEffect(() => {
    if (!busy) return;
    let active = true;
    const tick = async () => {
      try {
        const result = await getApplyFrame();
        if (active && result.frame) setFrame(result.frame);
      } catch {
        // Between frames the extension may be busy; keep showing the last one.
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), FRAME_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [busy]);

  // Auto-close once the application finishes. A short grace period lets the final frame and
  // outcome register; if a new application starts (busy flips back on) the timer is cancelled.
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  useEffect(() => {
    if (busy) return;
    const timer = setTimeout(() => onDismissRef.current(), AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  const headline = stopping
    ? busy
      ? 'Stopping the application…'
      : 'Application stopped'
    : busy
      ? 'Applying through the extension'
      : done
        ? 'Applied through the extension'
        : failed
          ? 'Application stopped'
          : handedOff
            ? 'Finish the application in the extension'
            : 'Application finished';

  const headTone =
    stopping || handedOff
      ? 'border-warning/30 bg-warning/10 text-warning'
      : done
        ? 'border-success/30 bg-success/10 text-success'
        : failed
          ? 'border-danger/30 bg-danger/10 text-danger'
          : 'border-primary/30 bg-primary/10 text-primary';

  const currentStepText =
    stopping && !busy
      ? 'Stopped.'
      : last
        ? `${APPLY_STEP_TEXT[last.status]}${last.detail ? ` (${last.detail})` : ''}`
        : '';

  return (
    <div className="border-t border-border bg-muted/30 px-5 py-4 sm:px-6">
      <div className="fade-in overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="flex items-start gap-3 p-4">
          <span
            className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border ${headTone}`}
          >
            {busy ? (
              <Loader2 size={16} className="animate-spin" />
            ) : stopping ? (
              <Square size={15} />
            ) : done ? (
              <CheckCircle2 size={16} />
            ) : failed ? (
              <AlertCircle size={16} />
            ) : (
              <Send size={16} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-foreground">{headline}</p>
            <p className="truncate text-xs text-muted-foreground">
              {job.title || 'This job'}
              {job.company ? ` · ${job.company}` : ''}
            </p>
          </div>
          <div className="flex flex-shrink-0 items-center gap-1">
            {busy && onStop && (
              <button
                type="button"
                onClick={() => void handleStop()}
                disabled={stopping}
                title="Stop this application"
                className="inline-flex items-center gap-1 rounded-md border border-danger/30 bg-danger/10 px-2 py-1 text-xs font-semibold text-danger transition-colors hover:bg-danger/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {stopping ? <Loader2 size={13} className="animate-spin" /> : <Square size={13} />}
                {stopping ? 'Stopping…' : 'Stop'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Shrink preview' : 'Expand preview'}
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            {!busy && (
              <button
                type="button"
                onClick={onDismiss}
                title="Close"
                className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Live preview of the apply tab — compact by default, toggles to full size */}
        <div
          className={`relative w-full overflow-hidden border-y border-border bg-black/90 ${
            expanded ? 'aspect-video' : 'h-44 sm:h-52'
          }`}
        >
          {frame ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={frame}
              alt="Live preview of the application in progress"
              className={`h-full w-full object-cover object-top ${busy ? '' : 'opacity-90'}`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <Video size={22} className="opacity-60" />
              <p className="text-xs">
                {busy ? 'Starting the live preview…' : 'No preview captured.'}
              </p>
            </div>
          )}
          {busy && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-danger" />
              Live
            </span>
          )}
          {currentStepText && (
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/75 to-transparent px-3 py-2 text-xs text-white">
              {busy ? (
                <Loader2 size={12} className="flex-shrink-0 animate-spin" />
              ) : stopping ? (
                <Square size={12} className="flex-shrink-0" />
              ) : failed ? (
                <AlertCircle size={12} className="flex-shrink-0" />
              ) : (
                <CheckCircle2 size={12} className="flex-shrink-0" />
              )}
              <span className="truncate">{currentStepText}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 p-4">
          <details className="min-w-0 flex-1">
            <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground">
              Show steps ({events.length})
            </summary>
            <ol className="mt-3 space-y-3 border-l border-border pl-5">
              {events.map((event, index) => {
                const isLast = index === events.length - 1;
                const stepActive = busy && isLast && APPLY_ACTIVE_STATUSES.includes(event.status);
                const isError = event.status === 'error';
                const dotTone = stepActive
                  ? 'border-primary bg-card text-primary'
                  : isError
                    ? 'border-danger bg-danger/10 text-danger'
                    : 'border-success bg-success/10 text-success';
                return (
                  <li key={`${event.status}-${event.at}-${index}`} className="relative">
                    <span
                      className={`absolute -left-[1.6875rem] flex h-4 w-4 items-center justify-center rounded-full border ${dotTone}`}
                    >
                      {stepActive ? (
                        <Loader2 size={10} className="animate-spin" />
                      ) : isError ? (
                        <AlertCircle size={10} />
                      ) : (
                        <CheckCircle2 size={10} />
                      )}
                    </span>
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={`text-xs ${stepActive ? 'font-medium text-foreground' : isError ? 'text-danger' : 'text-muted-foreground'}`}
                      >
                        {APPLY_STEP_TEXT[event.status]}
                        {event.detail ? ` (${event.detail})` : ''}
                      </p>
                      <span className="flex-shrink-0 text-[10px] tabular-nums text-muted-foreground">
                        {new Date(event.at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </details>

          {job.url && (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-shrink-0 items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <ExternalLink size={12} />
              Open the posting
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
