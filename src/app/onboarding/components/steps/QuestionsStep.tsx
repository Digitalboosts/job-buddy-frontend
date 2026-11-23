'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, Puzzle } from 'lucide-react';
import { getProfileDetails, saveProfileDetails } from '@/lib/api';
import RequiredQuestionsFields, {
  requiredAnswersComplete,
  requiredAnswersPayload,
  toRequiredAnswers,
  type RequiredAnswers,
} from '@/components/RequiredQuestionsFields';

const EXPERIENCE_QUESTION = 'Total work experience?';

export default function QuestionsStep({
  experienceYears,
  finishLabel,
  onBack,
  onNext,
}: {
  /** From the resume; prefills the experience answer when none is saved. */
  experienceYears?: number;
  /** Replaces "Continue to Chrome Setup" when this is the last step. */
  finishLabel?: string;
  onBack: () => void;
  onNext: () => void;
}) {
  const [answers, setAnswers] = useState<RequiredAnswers>(() => toRequiredAnswers());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const prefill = (saved: RequiredAnswers) => {
      if (!saved[EXPERIENCE_QUESTION] && experienceYears != null) {
        saved[EXPERIENCE_QUESTION] = String(experienceYears);
      }
      return saved;
    };
    getProfileDetails()
      .then((details) => {
        if (active) setAnswers(prefill(toRequiredAnswers(details.application_answers)));
      })
      .catch((err: unknown) => {
        if (!active) return;
        // A user who never saved details has nothing to load yet.
        if (err instanceof Error && /not found/i.test(err.message)) {
          setAnswers(prefill(toRequiredAnswers()));
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load your answers.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [experienceYears]);

  const handleNext = async () => {
    if (saving) return;
    if (!requiredAnswersComplete(answers)) {
      setShowErrors(true);
      setError('Answer every question to continue.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveProfileDetails({ questions: requiredAnswersPayload(answers) });
      onNext();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your answers.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card p-8 sm:p-10 fade-in">
      <h2 className="text-lg font-semibold text-foreground text-center">Application Questions</h2>
      <p className="text-sm text-muted-foreground mt-1.5 text-center max-w-md mx-auto">
        LinkedIn asks these on most Easy Apply forms. JobBuddy fills them in from your answers here,
        so every one is required.
      </p>

      <div className="mt-6 max-w-lg mx-auto">
        {loading ? (
          <div className="flex justify-center py-10 text-muted-foreground">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : (
          <RequiredQuestionsFields
            answers={answers}
            onChange={setAnswers}
            showErrors={showErrors}
            disabled={saving}
          />
        )}
      </div>

      {error && <p className="mt-4 text-center text-xs text-danger">{error}</p>}

      <div className="mt-8 flex flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            disabled={saving}
            className="btn-ghost px-4 py-2.5"
          >
            <ArrowLeft size={15} />
            Back
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={loading || saving}
            className="btn-primary glow-primary px-5 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              !finishLabel && <Puzzle size={15} />
            )}
            {saving ? 'Saving answers…' : (finishLabel ?? 'Continue to Chrome Setup')}
            <ArrowRight size={15} />
          </button>
        </div>
        <p className="text-2xs text-muted-foreground">
          You can change these later on your profile page.
        </p>
      </div>
    </div>
  );
}
