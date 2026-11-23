'use client';

import React, { useEffect, useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { ResumeInfo } from '@/lib/api';
import {
  chooseResumeVersion,
  currentRoleOf,
  downloadResumePdf,
  improveResume,
  withConfirmedSkills,
  type ResumeImprovement,
} from '@/lib/resumeImprovement';
import { Skeleton } from '@/components/ui/LoadingSkeleton';
import ResumePaper from './ResumePaper';
import ResumeScoreChart from './ResumeScoreChart';

export type ResumeFileKind = 'pdf' | 'image';

const STEPS = [
  'Reading your resume',
  'Scoring keywords, impact and layout',
  'Rewriting summary and experience',
  'Scoring the improved version',
];

interface ResumeImprovementDialogProps {
  info: ResumeInfo;
  name: string;
  phone?: string;
  /** The uploaded file, shown as-is on the left. */
  fileUrl?: string | null;
  fileKind?: ResumeFileKind | null;
  /** The role being applied for; differs from the resume's role when switching roles. */
  targetRole?: string;
  onClose: () => void;
  /** Called once the candidate picks the resume their applications will use. */
  onDone: (version: 'improved' | 'original', addedSkills: string[]) => void;
}

export default function ResumeImprovementDialog({
  info,
  name,
  phone,
  fileUrl,
  fileKind,
  targetRole,
  onClose,
  onDone,
}: ResumeImprovementDialogProps) {
  const [result, setResult] = useState<ResumeImprovement | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState(0);
  const [choosing, setChoosing] = useState<'improved' | 'original' | null>(null);
  const [leftView, setLeftView] = useState<'file' | 'text'>(fileUrl ? 'file' : 'text');
  // Missing skills the candidate says they have; only these are added to the resume.
  const [confirmed, setConfirmed] = useState<string[]>([]);

  const currentRole = currentRoleOf(info);
  const switching = Boolean(
    targetRole && currentRole && targetRole.trim().toLowerCase() !== currentRole.toLowerCase()
  );

  useEffect(() => {
    let active = true;
    setResult(null);
    setError('');
    setProgress(0);
    setConfirmed([]);
    improveResume(info, name, phone, targetRole)
      .then((improvement) => active && setResult(improvement))
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not improve your resume.');
      });
    return () => {
      active = false;
    };
    // Runs per attempt; the resume does not change while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => {
    if (result || error) return;
    const timer = setInterval(
      () => setProgress((step) => Math.min(step + 1, STEPS.length - 1)),
      800
    );
    return () => clearInterval(timer);
  }, [result, error]);

  const choose = async (version: 'improved' | 'original') => {
    setChoosing(version);
    setError('');
    try {
      const addedSkills = version === 'improved' ? confirmed : [];
      await chooseResumeVersion(version, addedSkills);
      onDone(version, addedSkills);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your choice.');
      setChoosing(null);
    }
  };

  const toggleSkill = (skill: string) =>
    setConfirmed((current) =>
      current.includes(skill) ? current.filter((item) => item !== skill) : [...current, skill]
    );

  const final = result ? withConfirmedSkills(result, confirmed) : null;
  const changed = new Set(final?.changed ?? []);

  return (
    <Dialog open onClose={() => !choosing && onClose()} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-2 sm:p-4">
        <DialogPanel className="flex h-full max-h-[96vh] w-full max-w-[1400px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
          {/* Header */}
          <div className="flex items-start gap-3 border-b border-border px-5 py-4">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base font-semibold text-foreground">
                {switching
                  ? `Tailor your resume for ${targetRole}`
                  : 'Improve your resume before you apply'}
              </DialogTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {switching
                  ? `You're moving from ${currentRole} to ${targetRole}. We rewrote your resume around the skills that carry over, so compare and choose the one to apply with.`
                  : 'We scored your resume and made an improved version. Compare them, then choose the one to use for your job applications.'}
              </p>
            </div>
            <button
              onClick={onClose}
              disabled={Boolean(choosing)}
              className="rounded-md p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {/* Scores */}
            <section className="border-b border-border px-5 py-4" aria-label="Resume scores">
              <ResumeScoreChart
                before={result?.original.scores ?? null}
                after={final?.scores ?? null}
                role={targetRole || currentRole}
              />
            </section>

            {result && (result.target.matched.length > 0 || result.target.missing.length > 0) && (
              <SkillsGap
                role={result.target.role}
                matched={result.target.matched}
                missing={result.target.missing}
                confirmed={confirmed}
                onToggle={toggleSkill}
                disabled={Boolean(choosing)}
              />
            )}

            {/* Side by side */}
            <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-2">
              <Pane
                title="Your uploaded resume"
                actions={
                  <>
                    {fileUrl && (
                      <div
                        className="inline-flex rounded-lg border border-border bg-muted p-0.5"
                        role="tablist"
                      >
                        {(['file', 'text'] as const).map((option) => (
                          <button
                            key={option}
                            role="tab"
                            aria-selected={leftView === option}
                            onClick={() => setLeftView(option)}
                            className={`rounded-md px-2.5 py-1 text-2xs font-medium transition-colors ${
                              leftView === option
                                ? 'bg-card text-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {option === 'file' ? 'Original file' : 'Text view'}
                          </button>
                        ))}
                      </div>
                    )}
                    {fileUrl && (
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-ghost px-2 text-xs"
                        title="Open in a new tab"
                        aria-label="Open uploaded resume in a new tab"
                      >
                        <ExternalLink size={13} />
                      </a>
                    )}
                  </>
                }
              >
                {leftView === 'file' && fileUrl ? (
                  fileKind === 'image' ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fileUrl}
                      alt="Uploaded resume"
                      className="mx-auto w-full rounded-md bg-white object-contain"
                    />
                  ) : (
                    <iframe
                      src={fileUrl}
                      title="Uploaded resume"
                      className="h-full min-h-[560px] w-full rounded-md bg-white"
                    />
                  )
                ) : result ? (
                  <ResumePaper doc={result.original.document} />
                ) : (
                  <PaperSkeleton />
                )}
              </Pane>

              <Pane
                title="Improved by JobBuddy"
                highlight
                actions={
                  final && (
                    <button
                      onClick={() => downloadResumePdf(final.document)}
                      className="btn-ghost text-xs"
                    >
                      <Download size={13} />
                      PDF
                    </button>
                  )
                }
              >
                {final ? (
                  <div className="space-y-3">
                    <ul className="flex flex-wrap gap-1.5" aria-label="What we improved">
                      {final.notes.map((note) => (
                        <li
                          key={note}
                          className="inline-flex items-center gap-1.5 rounded-full border border-success/25 bg-success/10 px-2.5 py-1 text-2xs font-medium text-foreground"
                        >
                          <CheckCircle2 size={12} className="text-success" />
                          {note}
                        </li>
                      ))}
                    </ul>
                    <ResumePaper doc={final.document} changed={changed} />
                  </div>
                ) : error ? (
                  <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                    <AlertCircle size={26} className="text-danger" />
                    <p className="text-sm text-foreground">{error}</p>
                    <button
                      onClick={() => setAttempt((count) => count + 1)}
                      className="btn-ghost border border-border"
                    >
                      <RotateCcw size={14} />
                      Try again
                    </button>
                  </div>
                ) : (
                  <div className="flex h-full min-h-[420px] flex-col items-center justify-center px-6 py-16">
                    <Sparkles size={26} className="animate-pulse text-primary" />
                    <p className="mt-3 text-sm font-medium text-foreground">
                      Improving your resume…
                    </p>
                    <ol className="mt-5 space-y-2.5">
                      {STEPS.map((label, index) => (
                        <li key={label} className="flex items-center gap-2.5 text-sm">
                          {index < progress ? (
                            <CheckCircle2 size={16} className="flex-shrink-0 text-success" />
                          ) : index === progress ? (
                            <Loader2
                              size={16}
                              className="flex-shrink-0 animate-spin text-primary"
                            />
                          ) : (
                            <span className="h-4 w-4 flex-shrink-0 rounded-full border border-border" />
                          )}
                          <span
                            className={
                              index <= progress ? 'text-foreground' : 'text-muted-foreground'
                            }
                          >
                            {label}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </Pane>
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-col gap-3 border-t border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheck size={14} className="mt-px flex-shrink-0 text-primary" />
              Only what is already on your resume is reworded. No skills, jobs or dates are
              invented. Demo preview until the resume service is connected.
            </p>
            <div className="flex flex-shrink-0 gap-2">
              <button
                onClick={() => choose('original')}
                disabled={Boolean(choosing)}
                className="btn-ghost border border-border justify-center px-4 py-2"
              >
                {choosing === 'original' && <Loader2 size={14} className="animate-spin" />}
                Keep my original
              </button>
              <button
                onClick={() => choose('improved')}
                disabled={!result || Boolean(choosing)}
                className="btn-primary glow-primary justify-center px-4 py-2"
              >
                {choosing === 'improved' ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}
                Use improved resume
              </button>
            </div>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

function Pane({
  title,
  highlight = false,
  actions,
  children,
}: {
  title: string;
  highlight?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`flex min-w-0 flex-col overflow-hidden rounded-xl border ${
        highlight ? 'border-primary/40' : 'border-border'
      } bg-muted/40`}
    >
      <div className="flex min-h-[48px] items-center justify-between gap-2 border-b border-border bg-card px-4 py-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span
            className="h-2.5 w-2.5 rounded-sm"
            style={{ background: highlight ? 'var(--chart-after)' : 'var(--chart-before)' }}
          />
          {title}
        </h2>
        <div className="flex items-center gap-1">{actions}</div>
      </div>
      <div className="h-[62vh] min-h-[420px] overflow-y-auto p-3 sm:p-4">{children}</div>
    </section>
  );
}

function SkillsGap({
  role,
  matched,
  missing,
  confirmed,
  onToggle,
  disabled,
}: {
  role: string;
  matched: string[];
  missing: string[];
  confirmed: string[];
  onToggle: (skill: string) => void;
  disabled: boolean;
}) {
  return (
    <section className="border-b border-border px-5 py-4" aria-label={`Skills for ${role}`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-xs font-medium text-foreground">Skills {role} jobs ask for</h2>
        <p className="text-2xs text-muted-foreground">
          {matched.length + confirmed.length} of {matched.length + missing.length} on your resume
        </p>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-muted-foreground">
            Already on your resume
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {matched.length ? (
              matched.map((skill) => (
                <li
                  key={skill}
                  className="inline-flex items-center gap-1 rounded-full border border-success/25 bg-success/10 px-2.5 py-1 text-xs text-foreground"
                >
                  <Check size={12} className="text-success" />
                  {skill}
                </li>
              ))
            ) : (
              <li className="text-xs text-muted-foreground">None yet</li>
            )}
          </ul>
        </div>
        {missing.length > 0 && (
          <div>
            <p className="mb-1.5 text-2xs font-medium uppercase tracking-wider text-muted-foreground">
              Missing · tap the ones you really have
            </p>
            <ul className="flex flex-wrap gap-1.5">
              {missing.map((skill) => {
                const on = confirmed.includes(skill);
                return (
                  <li key={skill}>
                    <button
                      type="button"
                      onClick={() => onToggle(skill)}
                      disabled={disabled}
                      aria-pressed={on}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        on
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-dashed border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      {on ? <Check size={12} className="text-primary" /> : <Plus size={12} />}
                      {skill}
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-2xs text-muted-foreground">
              Tapped skills are added to your improved resume. The rest stay off it and are worth
              learning for this role.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function PaperSkeleton() {
  return (
    <div className="space-y-3 rounded-md bg-card p-6">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-3 w-64 max-w-full" />
      {Array.from({ length: 8 }).map((_, index) => (
        <Skeleton key={index} className={`h-3 ${index % 3 === 2 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  );
}
