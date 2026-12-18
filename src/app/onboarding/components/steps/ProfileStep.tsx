'use client';

import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, X, ArrowRight, RefreshCw, Undo2 } from 'lucide-react';
import {
  extractResume,
  latestResumeFileUrl,
  resumeInfoOf,
  saveResume,
  updateResume,
  type ResumeInfo,
  type SavedResume,
} from '@/lib/api';
import {
  RESUME_IMPROVEMENT_ENABLED,
  isResumeReviewed,
  markResumeReviewed,
} from '@/lib/resumeImprovement';
import { refreshResumeProfiles } from '@/lib/roleProfiles';
import LinkedInResumeGuide from './LinkedInResumeGuide';
import ResumeSummaryCard from './ResumeSummaryCard';
import ResumeImprovementDialog, { type ResumeFileKind } from '../ResumeImprovementDialog';

export interface ProfileData {
  fileName: string;
  fileSize: string;
  fullName: string;
  email: string;
  resumeInfo?: ResumeInfo;
}

interface ProfileStepProps {
  profile: ProfileData;
  onChange: (profile: ProfileData) => void;
  onNext: () => void;
  /** The resume already saved on the account, shown until the user uploads a new one. */
  savedResume?: SavedResume | null;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function formatDate(value?: string) {
  if (!value || Number.isNaN(Date.parse(value))) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function fileNameFromUrl(url: string | null) {
  if (!url) return '';
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() || '');
  } catch {
    return '';
  }
}

function fileKindFromUrl(url: string | null): ResumeFileKind | null {
  if (!url) return null;
  return /\.(png|jpe?g|webp)(\?|#|$)/i.test(url) ? 'image' : 'pdf';
}

const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

interface ResumeReview {
  /** Identifies the reviewed resume, so continuing with it later skips the popup. */
  signature: string;
  info: ResumeInfo;
  name: string;
  phone?: string;
  fileUrl: string | null;
  fileKind: ResumeFileKind | null;
}

export default function ProfileStep({
  profile,
  onChange,
  onNext,
  savedResume = null,
}: ProfileStepProps) {
  const [replacing, setReplacing] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The picked file, previewed in the improvement popup without waiting for the upload URL.
  const [preview, setPreview] = useState<{ url: string; kind: ResumeFileKind } | null>(null);
  const [review, setReview] = useState<ResumeReview | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const linkedinFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  // Saved resumes go through the improvement popup once; job applications come after it.
  const reviewThenNext = (saved: SavedResume, filePreview: typeof preview) => {
    // The main resume is the default profile; refresh the role tabs that show its role.
    refreshResumeProfiles().catch(() => {});
    const savedUrl = latestResumeFileUrl(saved);
    const signature = savedUrl || saved.updated_at;
    // When the improvement step is hidden, advance straight to the next step after saving.
    if (!RESUME_IMPROVEMENT_ENABLED || isResumeReviewed(signature)) {
      onNext();
      return;
    }
    setReview({
      signature,
      info: saved.resume_information,
      name: saved.name || saved.resume_information.name || '',
      phone: saved.phone_number,
      fileUrl: filePreview?.url ?? savedUrl,
      fileKind: filePreview?.kind ?? fileKindFromUrl(savedUrl),
    });
  };

  const savedInfo = savedResume?.resume_information;
  const savedName = savedResume?.name || savedInfo?.name || '';
  const savedEmail = savedInfo?.email || '';
  const savedFileUrl = latestResumeFileUrl(savedResume);
  // The saved resume is used until the user picks a new file.
  const usingSaved = Boolean(savedResume) && !replacing && !profile.fileName;

  const restoreSavedDetails = () =>
    onChange({
      ...profile,
      fileName: '',
      fileSize: '',
      resumeInfo: undefined,
      fullName: savedName,
      email: savedEmail,
    });

  // Start from the saved name and email; read after mount so typed changes are not replaced.
  useEffect(() => {
    if (savedResume && !profile.fileName && !profile.fullName && !profile.email) {
      restoreSavedDetails();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedResume]);

  const handleFile = async (file?: File, linkedinPdf = false) => {
    if (!file || extracting || saving) return;
    if (linkedinPdf && file.type !== 'application/pdf') {
      setError('Choose the PDF you saved from LinkedIn.');
      if (linkedinFileInputRef.current) linkedinFileInputRef.current.value = '';
      return;
    }
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Resume must be a PDF, JPEG, PNG or WebP file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Resume must be at most 10 MB.');
      return;
    }
    setError('');
    onChange({
      ...profile,
      fileName: file.name,
      fileSize: formatSize(file.size),
      resumeInfo: undefined,
    });
    setPreview({
      url: URL.createObjectURL(file),
      kind: file.type === 'application/pdf' ? 'pdf' : 'image',
    });
    setExtracting(true);
    try {
      const info = resumeInfoOf(await extractResume(file));
      onChange({
        ...profile,
        fileName: file.name,
        fileSize: formatSize(file.size),
        fullName: info.name || '',
        email: info.email || '',
        resumeInfo: info,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract the resume.');
      onChange({ ...profile, fileName: '', fileSize: '', resumeInfo: undefined });
      setPreview(null);
    } finally {
      setExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (linkedinFileInputRef.current) linkedinFileInputRef.current.value = '';
    }
  };

  const handleContinue = async () => {
    if (!canContinue) return;
    if (usingSaved && savedResume) {
      const fullName = profile.fullName.trim();
      const email = profile.email.trim();
      if (fullName === savedName && email === savedEmail) {
        reviewThenNext(savedResume, null);
        return;
      }
      setSaving(true);
      setError('');
      try {
        const saved = await saveResume({
          name: fullName,
          phone_number: savedResume.phone_number || savedInfo?.phone || '',
          resume_information: { ...savedInfo, name: fullName, email },
        });
        reviewThenNext(saved, null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save your details.');
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!profile.resumeInfo) return;
    setSaving(true);
    setError('');
    try {
      const saved = await saveResume({
        name: profile.fullName.trim(),
        phone_number: profile.resumeInfo.phone || '',
        resume_information: {
          ...profile.resumeInfo,
          name: profile.fullName.trim(),
          email: profile.email.trim(),
        },
      });
      reviewThenNext(saved, preview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the resume.');
    } finally {
      setSaving(false);
    }
  };

  const canContinue = Boolean(
    (usingSaved || (profile.fileName && profile.resumeInfo)) &&
    profile.fullName.trim() &&
    profile.email.trim() &&
    !extracting &&
    !saving
  );

  return (
    <div className="card p-5 sm:p-6 fade-in">
      <h2 className="text-base font-semibold text-foreground text-center">Set Up Your Profile</h2>
      <p className="text-xs text-muted-foreground mt-1 text-center max-w-md mx-auto">
        {savedResume
          ? 'Continue with your current resume or upload a new one.'
          : 'Upload once. Get a tailored resume for each application.'}
      </p>

      {/* Resume upload */}
      <div className="mt-4 max-w-lg mx-auto">
        {usingSaved && savedResume ? (
          <ResumeSummaryCard
            fileName={fileNameFromUrl(savedFileUrl) || 'Your resume'}
            meta={
              formatDate(savedResume.updated_at)
                ? `Updated ${formatDate(savedResume.updated_at)}`
                : 'Saved on your account'
            }
            badge="Current"
            info={savedInfo}
            name={savedName}
            phone={savedResume.phone_number}
            fileUrl={savedFileUrl}
            action={
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setReplacing(true);
                }}
                disabled={saving}
                aria-label="Replace resume"
                className="btn-ghost flex-shrink-0 px-2.5 py-2 text-xs disabled:opacity-50 sm:px-3"
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Replace</span>
              </button>
            }
          />
        ) : profile.fileName ? (
          <ResumeSummaryCard
            fileName={profile.fileName}
            meta={extracting ? 'Extracting details from your resume…' : profile.fileSize}
            badge={profile.resumeInfo ? 'New' : undefined}
            info={profile.resumeInfo}
            loading={extracting}
            action={
              <button
                type="button"
                onClick={() => {
                  onChange({ ...profile, fileName: '', fileSize: '', resumeInfo: undefined });
                  setPreview(null);
                }}
                className="flex-shrink-0 text-muted-foreground transition-colors hover:text-danger disabled:opacity-50"
                title="Remove resume"
                aria-label="Remove resume"
                disabled={extracting || saving}
              >
                <X size={16} />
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
            className={`w-full flex items-center justify-center gap-3 px-4 py-4 rounded-lg border-2 border-dashed transition-colors
              ${dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted'}
            `}
          >
            <UploadCloud size={22} className="text-muted-foreground flex-shrink-0" />
            <span className="text-left">
              <span className="block text-xs text-foreground font-medium">
                Drop resume or browse files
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
        <input
          ref={linkedinFileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          aria-label="LinkedIn PDF file"
          className="hidden"
          disabled={extracting || saving}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            handleFile(file, true);
          }}
        />
        {!usingSaved && !profile.fileName && (
          <LinkedInResumeGuide
            onUpload={() => linkedinFileInputRef.current?.click()}
            disabled={extracting || saving}
          />
        )}
        {error && (
          <p role="alert" className="text-xs text-danger mt-2">
            {error}
          </p>
        )}
        {savedResume && !usingSaved && !extracting && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setReplacing(false);
              restoreSavedDetails();
            }}
            disabled={saving}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <Undo2 size={13} aria-hidden="true" />
            Keep my current resume
          </button>
        )}
      </div>

      {/* Basic info */}
      <div className="mt-4 max-w-lg mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="profile-full-name" className="text-xs font-medium text-muted-foreground">
            Full Name
          </label>
          <input
            id="profile-full-name"
            type="text"
            value={profile.fullName}
            onChange={(e) => onChange({ ...profile, fullName: e.target.value })}
            placeholder="Jordan Rivera"
            className="input-base w-full mt-1"
          />
        </div>
        <div>
          <label htmlFor="profile-email" className="text-xs font-medium text-muted-foreground">
            Email
          </label>
          <input
            id="profile-email"
            type="email"
            value={profile.email}
            onChange={(e) => onChange({ ...profile, email: e.target.value })}
            placeholder="you@example.com"
            className="input-base w-full mt-1"
          />
        </div>
      </div>

      <div className="mt-5 flex justify-center">
        <button
          onClick={handleContinue}
          disabled={!canContinue}
          className="btn-primary glow-primary px-5 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving resume…' : 'Continue'}
          {!saving && <ArrowRight size={15} />}
        </button>
      </div>

      {review && (
        <ResumeImprovementDialog
          info={review.info}
          name={review.name}
          phone={review.phone}
          fileUrl={review.fileUrl}
          fileKind={review.fileKind}
          onClose={() => setReview(null)}
          onDone={async (_version, addedSkills) => {
            // Confirmed skills are saved to the main profile; the rest of the improvement is a preview.
            if (addedSkills.length) {
              try {
                await updateResume({
                  resume_information: {
                    ...review.info,
                    skills: [...(review.info.skills ?? []), ...addedSkills],
                  },
                });
              } catch (err) {
                setReview(null);
                setError(err instanceof Error ? err.message : 'Could not save the added skills.');
                return;
              }
            }
            markResumeReviewed(review.signature);
            setReview(null);
            onNext();
          }}
        />
      )}
    </div>
  );
}
