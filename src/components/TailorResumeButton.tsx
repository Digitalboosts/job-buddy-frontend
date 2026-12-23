'use client';

import { Crown, ExternalLink, FileText, Loader2 } from 'lucide-react';

/**
 * The per-job "Tailor resume" control, shared by the dashboard and search panels so the three
 * states look identical everywhere:
 *   - ready: a link to the already-generated PDF
 *   - limit reached: an amber "Upgrade" call-to-action (never a dead disabled button) that opens
 *     the paywall, so the user always has a way forward
 *   - idle / in-flight: the normal tailor button, with a subtle "N left" hint when the monthly
 *     quota is running low
 */
export default function TailorResumeButton({
  tailoredUrl,
  tailoring,
  disabled = false,
  limitReached = false,
  remaining,
  limitTitle,
  onTailor,
  onUpgrade,
}: {
  tailoredUrl?: string;
  tailoring: boolean;
  /** Another tailor is in flight, or the list is loading — greys out the idle button. */
  disabled?: boolean;
  limitReached?: boolean;
  /** Tailored resumes left this month: a number, null (unlimited) or undefined (unknown). */
  remaining?: number | null;
  /** Tooltip for the limit-reached state (e.g. when the quota resets). */
  limitTitle?: string;
  onTailor: () => void;
  onUpgrade?: () => void;
}) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-2xs font-semibold transition-colors';

  if (tailoredUrl) {
    return (
      <a
        href={tailoredUrl}
        target="_blank"
        rel="noopener noreferrer"
        title="Open the resume tailored to this job"
        className={`${base} border border-info/30 bg-info/5 text-info hover:bg-info/10`}
      >
        <ExternalLink size={12} />
        Open resume
      </a>
    );
  }

  if (limitReached) {
    return (
      <button
        type="button"
        onClick={onUpgrade}
        title={limitTitle ?? 'Monthly tailored resume limit reached'}
        className={`${base} border border-warning/40 bg-warning/10 text-warning hover:bg-warning/20`}
      >
        <Crown size={12} />
        Upgrade to tailor
      </button>
    );
  }

  // Finite, low quota: nudge the user so they're not surprised when it runs out.
  const low = typeof remaining === 'number' && remaining > 0 && remaining <= 3;

  return (
    <button
      type="button"
      onClick={onTailor}
      disabled={disabled || tailoring}
      title="Generate a resume tailored to this job (needs an uploaded resume)"
      className={`${base} border border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {tailoring ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
      {tailoring ? 'Tailoring…' : 'Tailor resume'}
      {!tailoring && low && (
        <span className="rounded-full bg-warning/15 px-1.5 py-px text-[0.5625rem] font-semibold text-warning">
          {remaining} left
        </span>
      )}
    </button>
  );
}
