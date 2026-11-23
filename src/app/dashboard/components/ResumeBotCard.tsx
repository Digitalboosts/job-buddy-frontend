'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Bot, Check, FileText, Sparkles, Upload, X } from 'lucide-react';
import { useActiveResume } from '@/lib/roleProfiles';
import {
  clearApplicationState,
  getExtensionState,
  isExtensionConfigured,
  type ApplicationState,
} from '@/lib/extensionBridge';

const POLL_MS = 2000;

const STEPS = [
  { status: 'opening', label: 'Opening' },
  { status: 'filling', label: 'Filling' },
  { status: 'submitting', label: 'Submitting' },
  { status: 'submitted', label: 'Submitted' },
] as const;

type BotTone = 'idle' | 'active' | 'success' | 'error';

function toneFor(status?: ApplicationState['status']): BotTone {
  if (status === 'submitted') return 'success';
  if (status === 'error' || status === 'needs_answers') return 'error';
  if (
    status === 'opening' ||
    status === 'filling' ||
    status === 'submitting' ||
    status === 'paused' ||
    status === 'manual'
  )
    return 'active';
  return 'idle';
}

const TONE = {
  idle: { badge: 'border-border bg-muted text-muted-foreground', icon: 'bg-muted text-muted-foreground border-border', label: 'Ready' },
  active: { badge: 'border-primary/25 bg-primary/10 text-primary', icon: 'bg-primary/10 text-primary border-primary/30', label: 'Applying' },
  success: { badge: 'border-success/25 bg-success/10 text-success', icon: 'bg-success/10 text-success border-success/30', label: 'Submitted' },
  error: { badge: 'border-danger/25 bg-danger/10 text-danger', icon: 'bg-danger/10 text-danger border-danger/30', label: 'Action needed' },
} as const;

const ACTIVE_TEXT: Record<string, string> = {
  opening: 'Opening the job on LinkedIn and starting Easy Apply…',
  filling: 'Filling the form with your saved details and answers…',
  submitting: 'Submitting the application…',
  paused: 'Paused while you edit the form on LinkedIn. Click Resume there to continue.',
  manual: 'You’re finishing this application on LinkedIn. It’s recorded once you submit.',
};

function ResumePane() {
  const resume = useActiveResume();
  if (!resume) return null;

  const info = resume.resume_information;
  const name = resume.name || info?.name || 'Uploaded resume';
  const role = info?.target_role || (Array.isArray(info?.job_titles) ? info.job_titles[0] : null);
  const skills = Array.isArray(info?.skills) ? info.skills : [];
  const updated = resume.updated_at && new Date(resume.updated_at);
  const updatedLabel =
    updated && !Number.isNaN(updated.getTime())
      ? updated.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
      : null;

  return (
    <div className="flex items-start gap-4 min-w-0 p-5 sm:p-6">
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10">
        <FileText size={21} className="text-primary" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Resume in use</p>
          <span className="badge-base border border-success/25 bg-success/10 text-success text-2xs">Active</span>
          <Link
            href="/onboarding?new=1"
            className="ml-auto inline-flex flex-shrink-0 items-center gap-1.5 rounded-md border border-primary/40 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary shadow-sm transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <Upload size={13} strokeWidth={2.25} />
            Upload new resume
          </Link>
        </div>
        <h2 className="mt-1 text-base font-semibold text-foreground truncate">{name}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground truncate">
          {role || 'Current job matching profile'}
          {updatedLabel ? ` · Updated ${updatedLabel}` : ''}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {skills.slice(0, 3).map((skill) => (
            <span key={skill} className="badge-base border border-border bg-background text-muted-foreground text-2xs">
              <Sparkles size={10} className="mr-1 text-primary" />
              {skill}
            </span>
          ))}
          {skills.length > 3 && (
            <span className="badge-base border border-border bg-background text-muted-foreground text-2xs">
              +{skills.length - 3}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function BotAvatar({ tone }: { tone: BotTone }) {
  return (
    <div className="relative flex h-11 w-11 flex-shrink-0 items-center justify-center">
      {tone === 'active' && (
        <>
          <span className="bot-ring absolute inset-0 rounded-xl border-2 border-primary/50" />
          <span className="bot-ring absolute inset-0 rounded-xl border-2 border-primary/40 [animation-delay:0.9s]" />
        </>
      )}
      <div
        className={`relative flex h-11 w-11 items-center justify-center rounded-xl border ${TONE[tone].icon} ${
          tone === 'idle' || tone === 'active' ? 'bot-float' : ''
        }`}
      >
        {tone === 'success' ? (
          <Check size={21} className="bot-pop" strokeWidth={2.5} />
        ) : tone === 'error' ? (
          <AlertCircle size={21} className="bot-pop" />
        ) : (
          <Bot size={21} />
        )}
      </div>
    </div>
  );
}

function StepTrack({ status }: { status?: ApplicationState['status'] }) {
  const current = STEPS.findIndex((step) => step.status === status);
  return (
    <ol className="mt-4 grid grid-cols-4 gap-1.5" aria-label="Application progress">
      {STEPS.map((step, index) => {
        const done = index < current || status === 'submitted';
        const active = index === current && status !== 'submitted';
        return (
          <li key={step.status} className="min-w-0">
            <div className="relative h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={`absolute inset-y-0 left-0 rounded-full transition-all duration-500 ${
                  done ? 'w-full bg-success' : active ? 'w-full bg-primary' : 'w-0 bg-primary'
                }`}
              />
              {active && <div className="bot-shimmer absolute inset-0" />}
            </div>
            <p
              className={`mt-1.5 truncate text-2xs ${
                active ? 'font-medium text-primary' : done ? 'text-success' : 'text-muted-foreground'
              }`}
              aria-current={active ? 'step' : undefined}
            >
              {step.label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function BotPane() {
  const [state, setState] = useState<ApplicationState | null>(null);

  useEffect(() => {
    if (!isExtensionConfigured()) return;
    let active = true;
    const load = async () => {
      try {
        const next = await getExtensionState();
        if (active) setState(next.applicationState ?? null);
      } catch {
        // Extension closed or disabled; keep showing the last known state.
      }
    };
    load();
    const interval = setInterval(load, POLL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleClear = async () => {
    try {
      await clearApplicationState();
    } catch {
      // best-effort
    }
    setState(null);
  };

  const tone = toneFor(state?.status);
  const jobLabel = [state?.job?.title, state?.job?.company].filter(Boolean).join(' at ');
  const message =
    tone === 'success'
      ? 'Application submitted. It will be saved to Applied Jobs.'
      : tone === 'error'
        ? state?.error || 'The application did not complete.'
        : tone === 'active'
          ? ACTIVE_TEXT[state?.status ?? ''] ?? 'The bot is working…'
          : 'Press Apply on a collected job below and the bot will fill the LinkedIn form.';

  return (
    <div className="flex items-start gap-4 min-w-0 p-5 sm:p-6" aria-live="polite">
      <BotAvatar tone={tone} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">LinkedIn Apply Bot</p>
          <span className={`badge-base border text-2xs ${TONE[tone].badge}`}>
            {tone === 'active' && <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />}
            {TONE[tone].label}
          </span>
          {(tone === 'success' || tone === 'error') && (
            <button
              type="button"
              onClick={handleClear}
              className="ml-auto flex items-center gap-1 text-2xs text-muted-foreground hover:text-foreground transition-colors"
              title="Clear status"
            >
              <X size={12} /> Clear
            </button>
          )}
        </div>
        <h2 className="mt-1 text-base font-semibold text-foreground truncate" title={jobLabel || undefined}>
          {jobLabel || 'No application running'}
        </h2>
        <p
          className={`mt-0.5 text-xs ${tone === 'error' ? 'text-danger line-clamp-3' : 'text-muted-foreground'}`}
          title={tone === 'error' ? message : undefined}
        >
          {message}
        </p>
        {tone !== 'idle' && <StepTrack status={state?.status} />}
      </div>
    </div>
  );
}

export default function ResumeBotCard() {
  return (
    <section
      className="card mb-6 overflow-hidden border-primary/25 bg-gradient-to-br from-primary/5 via-card to-card fade-in"
      aria-label="Resume and apply bot"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-border">
        <ResumePane />
        <BotPane />
      </div>
    </section>
  );
}
