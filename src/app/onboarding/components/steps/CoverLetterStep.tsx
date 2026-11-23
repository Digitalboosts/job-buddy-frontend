'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { ResumeInfo } from '@/lib/api';
import { currentRoleOf } from '@/lib/resumeImprovement';
import {
  OWN_LETTER_MIN_LENGTH,
  fillTemplate,
  loadCoverLetterSettings,
  previewCoverLetter,
  saveCoverLetterSettings,
  type CoverLetterMode,
  type CoverLetterSettings,
  type CoverLetterStyle,
  type CoverLetterTone,
} from '@/lib/coverLetter';

const MODES: {
  value: CoverLetterMode;
  title: string;
  text: string;
  icon: React.ReactNode;
  recommended?: boolean;
}[] = [
  {
    value: 'ai',
    title: 'AI writes one for each job',
    text: 'A new letter from your resume and each job description.',
    icon: <Sparkles size={16} />,
    recommended: true,
  },
  {
    value: 'own',
    title: 'Use my own cover letter',
    text: 'Paste your letter once. The company and role are filled in for each job.',
    icon: <FileText size={16} />,
  },
  {
    value: 'none',
    title: 'No cover letter',
    text: 'Applications go without one.',
    icon: <Ban size={16} />,
  },
];

const TONES: { value: CoverLetterTone; label: string }[] = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'confident', label: 'Confident' },
];

const STYLES: { value: CoverLetterStyle; label: string }[] = [
  { value: 'modern', label: 'Modern' },
  { value: 'classic', label: 'Classic' },
];

const NOTE_MAX = 300;
// Only names the example in the own-letter hint; AI previews are general letters for the role.
const SAMPLE_COMPANY = 'Example Technologies';

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{label}</p>
      <div
        className="inline-flex w-full rounded-lg border border-border bg-muted p-0.5"
        role="radiogroup"
        aria-label={label}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            onClick={() => onChange(option.value)}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              value === option.value
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function CoverLetterStep({
  info,
  profileId,
  switchingTo,
  onBack,
  onNext,
}: {
  /** From the resume; names the role the sample letter is for. */
  info?: ResumeInfo;
  /** The resume profile these settings and letters belong to; the default profile when empty. */
  profileId?: number | null;
  /** The new role when switching roles; letters then explain the move. */
  switchingTo?: string;
  onBack: () => void;
  onNext: () => void;
}) {
  const [settings, setSettings] = useState<CoverLetterSettings>(() =>
    loadCoverLetterSettings(profileId)
  );
  const [preview, setPreview] = useState<{ text: string; fileUrl: string } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const ownRef = useRef<HTMLTextAreaElement>(null);

  const currentRole = currentRoleOf(info);
  const switchFrom = switchingTo && currentRole ? currentRole : undefined;
  const role = switchingTo || currentRole || 'Software Engineer';
  const sampleJob = { company: SAMPLE_COMPANY, role };

  const update = (patch: Partial<CoverLetterSettings>) => {
    setError('');
    setSettings((current) => ({ ...current, ...patch }));
  };

  // A preview is only valid for the settings it was written with.
  useEffect(() => setPreview(null), [settings.tone, settings.note, settings.style]);

  const showPreview = async () => {
    setPreviewing(true);
    setError('');
    try {
      const result = await previewCoverLetter(settings, role, profileId, switchFrom);
      setPreview({ text: result.cover_letter.text, fileUrl: result.file_url });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not write a sample letter.');
    } finally {
      setPreviewing(false);
    }
  };

  const insertToken = (token: string) => {
    const field = ownRef.current;
    const text = settings.ownText;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    update({ ownText: text.slice(0, start) + token + text.slice(end) });
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handleNext = async () => {
    if (saving) return;
    if (settings.mode === 'own' && settings.ownText.trim().length < OWN_LETTER_MIN_LENGTH) {
      setError(`Paste your full cover letter (at least ${OWN_LETTER_MIN_LENGTH} characters).`);
      return;
    }
    setSaving(true);
    setError('');
    try {
      saveCoverLetterSettings(settings, profileId);
      onNext();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your choice.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card p-5 sm:p-6 fade-in">
      <h2 className="text-base font-semibold text-foreground text-center">Cover Letter</h2>
      <p className="text-xs text-muted-foreground mt-1 text-center max-w-md mx-auto">
        Many jobs ask for a cover letter. Choose how JobBuddy adds one to your applications.
      </p>
      {switchFrom && (
        <p className="mt-3 max-w-lg mx-auto rounded-lg bg-primary/5 px-3 py-2 text-center text-xs text-foreground">
          Applying as a <span className="font-semibold">{role}</span>. AI letters explain your move
          from {switchFrom} and lead with the skills that carry over.
        </p>
      )}

      <div className="mt-5 max-w-lg mx-auto space-y-2" role="radiogroup" aria-label="Cover letter">
        {MODES.map((mode) => {
          const selected = settings.mode === mode.value;
          return (
            <button
              key={mode.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => update({ mode: mode.value })}
              className={`flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                selected
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-muted-foreground/40'
              }`}
            >
              <span
                className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border ${
                  selected ? 'border-primary' : 'border-muted-foreground/50'
                }`}
              >
                {selected && <span className="h-2 w-2 rounded-full bg-primary" />}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`flex items-center gap-2 text-sm font-medium ${selected ? 'text-primary' : 'text-foreground'}`}
                >
                  {mode.icon}
                  {mode.title}
                  {mode.recommended && (
                    <span className="badge-base border border-primary/25 bg-primary/10 text-2xs text-primary">
                      Recommended
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{mode.text}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 max-w-lg mx-auto">
        {settings.mode === 'ai' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <Segmented
                label="Tone"
                options={TONES}
                value={settings.tone}
                onChange={(tone) => update({ tone })}
              />
              <Segmented
                label="PDF style"
                options={STYLES}
                value={settings.style}
                onChange={(style) => update({ style })}
              />
            </div>

            <div>
              <label htmlFor="cover-note" className="text-xs font-medium text-muted-foreground">
                Anything every letter should mention?{' '}
                <span className="font-normal">(optional)</span>
              </label>
              <textarea
                id="cover-note"
                value={settings.note}
                onChange={(event) => update({ note: event.target.value.slice(0, NOTE_MAX) })}
                rows={3}
                placeholder="e.g. I can join immediately and I'm open to relocating to Bengaluru."
                className="input-base mt-1 w-full resize-y"
              />
              <p className="mt-1 text-right text-2xs text-muted-foreground">
                {settings.note.length}/{NOTE_MAX}
              </p>
            </div>

            {preview ? (
              <div>
                <div className="mb-1.5 flex items-start justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Sample for <span className="font-medium text-foreground">{role}</span>. Real
                    letters also use each job&apos;s company and description.
                  </p>
                  <a
                    href={preview.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost flex-shrink-0 px-2 py-1 text-xs"
                  >
                    <ExternalLink size={12} />
                    PDF
                  </a>
                </div>
                <p className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-md bg-white px-6 py-5 font-serif text-[12.5px] leading-relaxed text-neutral-800 ring-1 ring-black/5">
                  {preview.text}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={showPreview}
                disabled={previewing}
                className="btn-ghost w-full justify-center border border-dashed border-border py-2.5"
              >
                {previewing ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                {previewing ? 'Writing a sample…' : 'Preview a sample letter'}
              </button>
            )}
          </div>
        )}

        {settings.mode === 'own' && (
          <div>
            <div className="flex items-end justify-between gap-2">
              <label htmlFor="cover-own" className="text-xs font-medium text-muted-foreground">
                Your cover letter
              </label>
              <div className="flex gap-1">
                {['{company}', '{role}'].map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => insertToken(token)}
                    className="rounded-md border border-border px-2 py-0.5 font-mono text-2xs text-muted-foreground hover:text-foreground"
                  >
                    + {token}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              id="cover-own"
              ref={ownRef}
              value={settings.ownText}
              onChange={(event) => update({ ownText: event.target.value })}
              rows={10}
              placeholder={`Dear Hiring Manager,\n\nI am excited to apply for the {role} position at {company}…`}
              className="input-base mt-1 w-full resize-y"
            />
            <p className="mt-1 text-2xs text-muted-foreground">
              Put <span className="font-mono">{'{company}'}</span> and{' '}
              <span className="font-mono">{'{role}'}</span> where the job details go. For example: “
              {fillTemplate('the {role} position at {company}', sampleJob)}”.
            </p>
          </div>
        )}

        {settings.mode === 'none' && (
          <p className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2.5 text-xs text-foreground">
            <AlertCircle size={14} className="mt-px flex-shrink-0 text-warning" />
            Some jobs require a cover letter, and those applications may not go through. You can
            switch to an AI letter any time from Get Started.
          </p>
        )}
      </div>

      {error && <p className="mt-4 text-center text-xs text-danger">{error}</p>}

      <div className="mt-6 flex items-center justify-center gap-2">
        <button type="button" onClick={onBack} disabled={saving} className="btn-ghost px-4 py-2.5">
          <ArrowLeft size={15} />
          Back
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={saving}
          className="btn-primary glow-primary px-5 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving && <Loader2 size={15} className="animate-spin" />}
          {saving ? 'Saving…' : 'Continue to Job Preferences'}
          {!saving && <ArrowRight size={15} />}
        </button>
      </div>
    </div>
  );
}
