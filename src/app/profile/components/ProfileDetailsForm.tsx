'use client';

import React, { useEffect, useState } from 'react';
import { Layers, ListChecks, Loader2, MessageSquareText, Plus, Save, Trash2 } from 'lucide-react';
import ExtensionProfileConnect from '@/components/ExtensionProfileConnect';
import ProfileLinkConnect from '@/components/ProfileLinkConnect';
import PlatformSelect from '@/components/PlatformSelect';
import { getProfileDetails, saveProfileDetails, type ProfileDetails } from '@/lib/api';
import { PLATFORMS, getPlatform, platformProfileUrl, type PlatformId } from '@/lib/platforms';
import { useTopLoading } from '@/components/ui/TopLoadingBar';
import { ProfileFormSkeleton } from '@/components/ui/PageSkeletons';
import { isRequiredQuestion, parseAnswer } from '@/lib/applicationQuestions';
import RequiredQuestionsFields, {
  requiredAnswersComplete,
  requiredAnswersPayload,
  toRequiredAnswers,
  type RequiredAnswers,
} from '@/components/RequiredQuestionsFields';

interface AnswerRow {
  id: number;
  // Question text as saved on the backend; null for rows added in this session.
  savedQuestion: string | null;
  question: string;
  answer: string;
}

let nextRowId = 0;

// The user's own questions; the required ones have their own fields.
function toRows(details: ProfileDetails): AnswerRow[] {
  return Object.entries(details.application_answers || {})
    .filter(([question]) => !isRequiredQuestion(question))
    .map(([question, answer]) => ({
      id: nextRowId++,
      savedQuestion: question,
      question,
      answer: String(answer),
    }));
}

const MAX_QUESTIONS = 50;
const MAX_CHARS = 2000;

function emptyUrls(): Record<PlatformId, string> {
  return PLATFORMS.reduce(
    (map, platform) => {
      map[platform.id] = '';
      return map;
    },
    {} as Record<PlatformId, string>
  );
}

function urlsFromDetails(details: ProfileDetails): Record<PlatformId, string> {
  return PLATFORMS.reduce(
    (map, platform) => {
      map[platform.id] = platformProfileUrl(details, platform.id);
      return map;
    },
    {} as Record<PlatformId, string>
  );
}

export default function ProfileDetailsForm() {
  // One entry per platform in the registry; grows automatically as platforms are added.
  const [urls, setUrls] = useState<Record<PlatformId, string>>(() => emptyUrls());
  const [selectedProfile, setSelectedProfile] = useState<PlatformId | null>(null);
  // The platform whose selection is being saved, so its card can show a spinner.
  const [savingSelection, setSavingSelection] = useState<PlatformId | null>(null);
  const [required, setRequired] = useState<RequiredAnswers>(() => toRequiredAnswers());
  const [showRequiredErrors, setShowRequiredErrors] = useState(false);
  const [rows, setRows] = useState<AnswerRow[]>([]);
  const [deleted, setDeleted] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useTopLoading(loading || saving);

  const applyDetails = (details: ProfileDetails) => {
    applyProfileFields(details);
    setRequired(toRequiredAnswers(details.application_answers));
    setRows(toRows(details));
    setDeleted([]);
  };

  // The platform fields only. Used by inline saves (select a platform, connect a link) so a save
  // never discards question edits that haven't been submitted yet.
  const applyProfileFields = (details: ProfileDetails) => {
    setUrls(urlsFromDetails(details));
    setSelectedProfile(details.selected_profile ?? null);
  };

  const setPlatformUrl = (id: PlatformId, url: string) =>
    setUrls((prev) => ({ ...prev, [id]: url }));

  const handleSelectPlatform = async (platform: PlatformId) => {
    if (platform === selectedProfile || savingSelection) return;
    const previous = selectedProfile;
    setSelectedProfile(platform); // optimistic
    setSavingSelection(platform);
    setError('');
    setNotice('');
    try {
      const details = await saveProfileDetails({ selected_profile: platform });
      applyProfileFields(details);
    } catch (err) {
      setSelectedProfile(previous);
      setError(err instanceof Error ? err.message : 'Could not save your platform choice.');
    } finally {
      setSavingSelection(null);
    }
  };

  useEffect(() => {
    let active = true;
    getProfileDetails()
      .then((details) => {
        if (active) applyDetails(details);
      })
      .catch((err: unknown) => {
        if (!active) return;
        // A user who never saved details has nothing to load yet.
        if (err instanceof Error && /not found/i.test(err.message)) return;
        setError(err instanceof Error ? err.message : 'Could not load profile details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateRow = (id: number, patch: Partial<AnswerRow>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const removeRow = (row: AnswerRow) => {
    setRows((prev) => prev.filter((item) => item.id !== row.id));
    if (row.savedQuestion) setDeleted((prev) => [...prev, row.savedQuestion as string]);
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { id: nextRowId++, savedQuestion: null, question: '', answer: '' },
    ]);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError('');
    setNotice('');

    if (!requiredAnswersComplete(required)) {
      setShowRequiredErrors(true);
      setError('Answer every required question before saving.');
      return;
    }
    const filled = rows.filter((row) => row.question.trim());
    if (filled.some((row) => isRequiredQuestion(row.question.trim()))) {
      setError('That question is already in Required questions above; answer it there.');
      return;
    }
    if (filled.some((row) => !row.answer.trim())) {
      setError('Fill in an answer for every question, or delete that row.');
      return;
    }
    if (filled.some((row) => row.question.length > MAX_CHARS || row.answer.length > MAX_CHARS)) {
      setError(`Questions and answers can be at most ${MAX_CHARS} characters.`);
      return;
    }

    const current = new Set(filled.map((row) => row.question.trim()));
    // A renamed question deletes the old text and saves the new one.
    const removed = [
      ...deleted,
      ...rows
        .filter((row) => row.savedQuestion && row.savedQuestion !== row.question.trim())
        .map((row) => row.savedQuestion as string),
    ].filter((question) => !current.has(question));

    const questions = [
      ...requiredAnswersPayload(required),
      ...filled.map((row) => ({ question: row.question.trim(), answer: parseAnswer(row.answer) })),
      ...Array.from(new Set(removed)).map((question) => ({ question, answer: null })),
    ];
    if (questions.length > MAX_QUESTIONS) {
      setError(`You can save at most ${MAX_QUESTIONS} questions at once.`);
      return;
    }

    setSaving(true);
    try {
      // Profile links and the platform choice save on their own (inline), so this submit only
      // sends the questions — re-sending a locked link here would risk a needless 409.
      const details = await saveProfileDetails({ questions });
      applyDetails(details);
      setNotice('Profile details saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile details.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ProfileFormSkeleton />;

  // Which connect card to show: the chosen platform, or — before a choice is made — the first one
  // whose link is already saved, so an existing user still sees their connection.
  const connectId: PlatformId | null =
    selectedProfile ?? PLATFORMS.find((platform) => urls[platform.id])?.id ?? null;
  const connectPlatform = connectId ? getPlatform(connectId) : null;
  const connectedUrlMap = PLATFORMS.reduce(
    (map, platform) => {
      map[platform.id] = Boolean(urls[platform.id]);
      return map;
    },
    {} as Record<PlatformId, boolean>
  );

  return (
    <form onSubmit={handleSave} className="card p-5 sm:p-6 fade-in space-y-6">
      <div>
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Layers size={15} className="text-primary" />
          Your job platform
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5 mb-3">
          Pick where you apply. JobBuddy searches and applies on this platform, and uses its profile
          link. You can switch any time.
        </p>
        <PlatformSelect
          value={selectedProfile}
          onChange={handleSelectPlatform}
          connected={connectedUrlMap}
          busy={savingSelection}
        />

        <div className="mt-3">
          {connectPlatform === null ? (
            <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
              Choose a platform above to connect your profile link.
            </p>
          ) : connectPlatform.connect.kind === 'extension' ? (
            // Read automatically by the browser extension (LinkedIn, Indeed).
            <ExtensionProfileConnect
              platform={connectPlatform}
              value={urls[connectPlatform.id]}
              onConnected={(url) => setPlatformUrl(connectPlatform.id, url)}
            />
          ) : (
            <ProfileLinkConnect
              platform={connectPlatform}
              value={urls[connectPlatform.id]}
              onConnected={(url) => setPlatformUrl(connectPlatform.id, url)}
            />
          )}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <ListChecks size={15} className="text-primary" />
          Required questions
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5 mb-3">
          Asked on most Easy Apply forms. JobBuddy needs all of them to fill your applications.
        </p>
        <RequiredQuestionsFields
          answers={required}
          onChange={setRequired}
          showErrors={showRequiredErrors}
          disabled={saving}
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <MessageSquareText size={15} className="text-primary" />
              Application answers
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Saved answers to common Easy Apply questions. Numbers and true/false are saved with
              their type.
            </p>
          </div>
          <button type="button" onClick={addRow} className="btn-ghost text-xs flex-shrink-0">
            <Plus size={13} />
            Add question
          </button>
        </div>

        {rows.length === 0 ? (
          <p className="text-xs text-muted-foreground border border-dashed border-border rounded-md px-3 py-6 text-center">
            No saved answers yet. Use &quot;Add question&quot; to add one.
          </p>
        ) : (
          <div className="space-y-2">
            {rows.map((row) => (
              <div
                key={row.id}
                className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-start"
              >
                <input
                  type="text"
                  value={row.question}
                  onChange={(e) => updateRow(row.id, { question: e.target.value })}
                  placeholder="Question, e.g. Notice period?"
                  aria-label="Question"
                  maxLength={MAX_CHARS}
                  className="input-base w-full text-xs"
                />
                <input
                  type="text"
                  value={row.answer}
                  onChange={(e) => updateRow(row.id, { answer: e.target.value })}
                  placeholder="Answer, e.g. 30 days"
                  aria-label="Answer"
                  maxLength={MAX_CHARS}
                  className="input-base w-full text-xs"
                />
                <button
                  type="button"
                  onClick={() => removeRow(row)}
                  className="btn-ghost text-danger px-2 py-2"
                  title="Delete question"
                  aria-label="Delete question"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}
      {!error && notice && <p className="text-xs text-success">{notice}</p>}

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          Save details
        </button>
      </div>
    </form>
  );
}
