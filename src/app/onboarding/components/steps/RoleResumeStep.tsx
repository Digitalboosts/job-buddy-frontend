'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, RefreshCw, UploadCloud } from 'lucide-react';
import {
  ApiError,
  extractResume,
  latestResumeFileUrl,
  resumeInfoOf,
  updateResume,
  type ResumeInfo,
  type ResumeProfile,
} from '@/lib/api';
import {
  RESUME_IMPROVEMENT_ENABLED,
  isResumeReviewed,
  markResumeReviewed,
} from '@/lib/resumeImprovement';
import ResumeSummaryCard from './ResumeSummaryCard';
import ResumeImprovementDialog, { type ResumeFileKind } from '../ResumeImprovementDialog';

const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function fileNameFromUrl(url: string | null) {
  if (!url) return '';
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
  } catch {
    return '';
  }
}

interface Uploaded {
  profileId: number;
  fileName: string;
  fileSize: string;
  info: ResumeInfo;
  /** The uploaded file's URL, which also identifies this upload for the popup. */
  fileUrl: string | null;
  preview: { url: string; kind: ResumeFileKind };
}

/** The resume step for an added role: always its own upload, kept apart from the main resume. */
export default function RoleResumeStep({
  role,
  profileId,
  current,
  loadingCurrent,
  name,
  onUploaded,
  onNext,
}: {
  role: string;
  /** The role's profile; empty until its first resume upload creates it. */
  profileId?: number;
  /** The role's saved resume, when it has one. */
  current: ResumeProfile | null;
  loadingCurrent: boolean;
  name: string;
  /** Called after every upload with the role's profile id (new for a first upload). */
  onUploaded: (profileId: number, info: ResumeInfo) => void | Promise<void>;
  onNext: () => void;
}) {
  const [uploaded, setUploaded] = useState<Uploaded | null>(null);
  const [extracting, setExtracting] = useState<{ fileName: string; fileSize: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState('');
  const [limitReached, setLimitReached] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!uploaded) return;
    return () => URL.revokeObjectURL(uploaded.preview.url);
  }, [uploaded]);

  const handleFile = async (file?: File) => {
    if (!file || extracting) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Resume must be a PDF, JPEG, PNG or WebP file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Resume must be at most 10 MB.');
      return;
    }
    setError('');
    setLimitReached(false);
    const meta = { fileName: file.name, fileSize: formatSize(file.size) };
    setExtracting(meta);
    try {
      // The first upload creates the role's profile; later ones replace its resume.
      const result = await extractResume(file, profileId ? { profileId } : { role });
      const info = resumeInfoOf(result);
      await onUploaded(result.profile_id, info);
      setUploaded({
        ...meta,
        profileId: result.profile_id,
        info,
        fileUrl: latestResumeFileUrl(result),
        preview: {
          url: URL.createObjectURL(file),
          kind: file.type === 'application/pdf' ? 'pdf' : 'image',
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the resume.');
      setLimitReached(err instanceof ApiError && err.status === 429);
    } finally {
      setExtracting(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const reviewKey =
    uploaded && `profile:${uploaded.profileId}:${uploaded.fileUrl || uploaded.fileName}`;

  const handleContinue = () => {
    // The improvement step is hidden for now — advance without opening the dialog.
    if (RESUME_IMPROVEMENT_ENABLED && uploaded && reviewKey && !isResumeReviewed(reviewKey))
      setReviewing(true);
    else onNext();
  };

  // Confirmed skills are saved to this role's profile; the rest of the improvement is a preview.
  const finishReview = async (addedSkills: string[]) => {
    if (!uploaded || !reviewKey) return;
    setFinishing(true);
    setError('');
    try {
      if (addedSkills.length) {
        const skills = [...(uploaded.info.skills ?? []), ...addedSkills];
        await updateResume({
          profile_id: uploaded.profileId,
          resume_information: { ...uploaded.info, skills },
        });
      }
      markResumeReviewed(reviewKey);
      setReviewing(false);
      onNext();
    } catch (err) {
      setReviewing(false);
      setError(err instanceof Error ? err.message : 'Could not save the added skills.');
    } finally {
      setFinishing(false);
    }
  };

  const currentFileUrl = latestResumeFileUrl(current);
  const showCurrent = Boolean(current) && !uploaded && !extracting;
  const canContinue = Boolean((uploaded || current) && !extracting && !finishing);

  return (
    <div className="card p-5 sm:p-6 fade-in">
      <h2 className="text-base font-semibold text-foreground text-center">Resume for {role}</h2>
      <p className="text-xs text-muted-foreground mt-1 text-center max-w-md mx-auto">
        Upload the resume you want to send for {role} jobs. Your main resume stays as it is.
      </p>

      <div className="mt-4 max-w-lg mx-auto">
        {loadingCurrent ? (
          <ResumeSummaryCard fileName="Loading resume…" meta="" loading />
        ) : extracting ? (
          <ResumeSummaryCard
            fileName={extracting.fileName}
            meta="Uploading and reading your resume…"
            loading
          />
        ) : uploaded ? (
          <ResumeSummaryCard
            fileName={uploaded.fileName}
            meta={uploaded.fileSize}
            badge="New"
            info={uploaded.info}
            name={name}
            fileUrl={uploaded.fileUrl}
            action={
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Replace resume"
                className="btn-ghost flex-shrink-0 px-2.5 py-2 text-xs sm:px-3"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Replace</span>
              </button>
            }
          />
        ) : showCurrent && current ? (
          <ResumeSummaryCard
            fileName={fileNameFromUrl(currentFileUrl) || 'Your resume'}
            meta={`Saved for ${role}`}
            badge="Current"
            info={current.resume_information}
            name={current.name}
            phone={current.phone_number}
            fileUrl={currentFileUrl}
            action={
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Replace resume"
                className="btn-ghost flex-shrink-0 px-2.5 py-2 text-xs sm:px-3"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Replace</span>
              </button>
            }
          />
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`w-full flex items-center justify-center gap-3 px-4 py-6 rounded-lg border-2 border-dashed transition-colors
              ${dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted'}
            `}
          >
            <UploadCloud size={22} className="text-muted-foreground flex-shrink-0" />
            <span className="text-left">
              <span className="block text-xs text-foreground font-medium">
                Drop your {role} resume or browse files
              </span>
              <span className="block text-2xs text-muted-foreground mt-1">
                PDF, JPEG, PNG, WebP · Max 10 MB
              </span>
            </span>
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        {error && (
          <p role="alert" className="text-xs text-danger mt-2">
            {error}{' '}
            {limitReached && (
              <Link href="/billing" className="font-medium underline underline-offset-2">
                Upgrade your plan
              </Link>
            )}
          </p>
        )}
      </div>

      <div className="mt-5 flex justify-center">
        <button
          onClick={handleContinue}
          disabled={!canContinue}
          className="btn-primary glow-primary px-5 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Continue
          <ArrowRight size={15} />
        </button>
      </div>

      {reviewing && uploaded && (
        <ResumeImprovementDialog
          info={uploaded.info}
          name={name}
          fileUrl={uploaded.preview.url}
          fileKind={uploaded.preview.kind}
          targetRole={role}
          onClose={() => setReviewing(false)}
          onDone={(_version, addedSkills) => finishReview(addedSkills)}
        />
      )}
    </div>
  );
}
