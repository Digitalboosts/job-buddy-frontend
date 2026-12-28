'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppLayout, { useSavedResume } from '@/components/AppLayout';
import StepProgress, { StepMeta } from './components/StepProgress';
import RoleProfileTabs from './components/RoleProfileTabs';
import ProfileStep, { ProfileData } from './components/steps/ProfileStep';
import RoleResumeStep from './components/steps/RoleResumeStep';
import CoverLetterStep from './components/steps/CoverLetterStep';
import PreferencesStep, { PreferencesData } from './components/steps/PreferencesStep';
import QuestionsStep from './components/steps/QuestionsStep';
import ExtensionStep from './components/steps/ExtensionStep';
import { OnboardingSkeleton } from '@/components/ui/PageSkeletons';
import { prefilledJobTitles } from '@/lib/jobTitles';
import {
  deleteResumeProfile,
  getResumeProfile,
  type ResumeInfo,
  type ResumeProfile,
  type ResumeProfileSummary,
} from '@/lib/api';
import { currentRoleOf, relatedRoles } from '@/lib/resumeImprovement';
import {
  forgetProfile,
  profilePreferences,
  refreshResumeProfiles,
  saveActivePreferences,
  saveProfilePreferences,
  setActiveProfileId,
  useActivePreferences,
  useResumeProfiles,
} from '@/lib/roleProfiles';

// Onboarding only sets things up; collecting, matching and applying happen on the dashboard.
const STEPS: StepMeta[] = [
  { key: 'profile', label: 'Resume Profile' },
  { key: 'cover-letter', label: 'Cover Letter' },
  { key: 'preferences', label: 'Job Preferences' },
  { key: 'questions', label: 'Application Questions' },
  { key: 'extension', label: 'Chrome Extension' },
];

// Added roles reuse the account's Chrome extension and LinkedIn connection, so they skip that step.
const ROLE_STEPS = STEPS.filter((step) => step.key !== 'extension');

const DEFAULT_PREFERENCES: PreferencesData = {
  titles: [],
  locations: [],
  workStyles: [],
  jobTypes: [],
  experienceLevel: 'Mid-level',
  jobStatus: 'Actively Looking',
  salaryRange: '',
};

function experienceLevelFor(years = 0) {
  if (years >= 8) return 'Staff+';
  if (years >= 4) return 'Senior';
  if (years >= 2) return 'Mid-level';
  return 'Entry-level';
}

/** An added role: a saved profile, or a new role whose profile is created by its first upload. */
interface RoleTarget {
  id?: number;
  role: string;
}

export default function OnboardingPage() {
  return (
    <AppLayout skeleton={<OnboardingSkeleton />}>
      <OnboardingContent />
    </AppLayout>
  );
}

function OnboardingContent() {
  const savedResume = useSavedResume();
  const { data, profiles, defaultId, activeId, ready, error } = useResumeProfiles();
  const [draftRole, setDraftRole] = useState<string | null>(null);
  // Changes only when the user opens another role, so a new role keeps its place in the steps
  // when its first upload turns it into a saved profile.
  const [setupKey, setSetupKey] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');

  const mainProfile = profiles.find((profile) => profile.is_default) ?? null;
  const others = profiles.filter((profile) => !profile.is_default);
  const selectedProfile = others.find((profile) => profile.id === activeId) ?? null;
  const target: RoleTarget | null = draftRole
    ? { role: draftRole }
    : selectedProfile
      ? { id: selectedProfile.id, role: selectedProfile.role }
      : null;

  useEffect(() => {
    if (ready && setupKey === null) setSetupKey(`profile-${activeId ?? 'main'}`);
  }, [ready, setupKey, activeId]);

  const openProfile = (id: number | null) => {
    setDraftRole(null);
    setRemoveError('');
    if (id) setActiveProfileId(id);
    setSetupKey(`profile-${id ?? 'main'}`);
  };

  // The extension step only exists on the main profile; open it there when it is requested.
  useEffect(() => {
    if (!ready || !selectedProfile || !defaultId) return;
    if (new URLSearchParams(window.location.search).get('step') === 'extension') {
      openProfile(defaultId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedProfile, defaultId]);

  const removeProfile = async (profile: ResumeProfileSummary) => {
    setRemoving(true);
    setRemoveError('');
    try {
      const result = await deleteResumeProfile(profile.id);
      await forgetProfile(profile.id);
      await refreshResumeProfiles();
      openProfile(result.default_profile_id);
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : 'Could not remove this role.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="px-4 sm:px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-2xl">
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-foreground">Get Started</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          {target
            ? `Set up your ${target.role} job search. Your main resume and its settings stay as they are.`
            : savedResume
              ? 'Review your resume and job preferences.'
              : 'From resume to interviews in minutes, not months.'}
        </p>
      </div>

      {/* Roles need a main resume to start from. */}
      {savedResume && data && (
        <div className="max-w-3xl mx-auto">
          <RoleProfileTabs
            mainProfile={mainProfile}
            mainRole={currentRoleOf(savedResume.resume_information)}
            profiles={others}
            selected={draftRole ? 'draft' : (selectedProfile?.id ?? null)}
            draftRole={draftRole}
            limit={data.limit}
            used={data.used}
            canCreate={data.can_create}
            removing={removing}
            onSelect={openProfile}
            onAdd={(role) => {
              setDraftRole(role);
              setSetupKey(`draft-${Date.now()}`);
            }}
            onDiscardDraft={() => openProfile(activeId)}
            onRemove={removeProfile}
          />
          {removeError && <p className="-mt-3 mb-4 text-xs text-danger">{removeError}</p>}
        </div>
      )}
      {error && (
        <p className="max-w-3xl mx-auto mb-4 text-xs text-danger">
          Could not load your roles: {error}
        </p>
      )}

      {ready && setupKey && (
        <RoleSetup
          key={setupKey}
          target={target}
          mainProfileId={defaultId}
          onCreated={async (id) => {
            await refreshResumeProfiles();
            setActiveProfileId(id);
            setDraftRole(null);
          }}
        />
      )}
    </div>
  );
}

function RoleSetup({
  target,
  mainProfileId,
  onCreated,
}: {
  /** The added role being set up, or null for the main profile. */
  target: RoleTarget | null;
  mainProfileId: number | null;
  onCreated: (id: number) => Promise<void>;
}) {
  const router = useRouter();
  const savedResume = useSavedResume();
  const mainInfo = savedResume?.resume_information;
  const mainName = savedResume?.name || mainInfo?.name || '';
  const steps = target ? ROLE_STEPS : STEPS;
  const [step, setStep] = useState(0);
  const [maxStepReached, setMaxStepReached] = useState(() => (target?.id ? 2 : 0));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const [profile, setProfile] = useState<ProfileData>({
    fileName: '',
    fileSize: '',
    fullName: '',
    email: '',
  });

  // The added role's saved resume, loaded from its profile.
  const [roleResume, setRoleResume] = useState<ResumeProfile | null>(null);
  const [roleInfo, setRoleInfo] = useState<ResumeInfo | undefined>(undefined);
  const [loadingRoleResume, setLoadingRoleResume] = useState(Boolean(target?.id));

  const [preferences, setPreferences] = useState<PreferencesData>(() => {
    if (!target) return DEFAULT_PREFERENCES;
    const saved = target.id ? profilePreferences(target.id) : null;
    return {
      ...DEFAULT_PREFERENCES,
      titles: [target.role],
      experienceLevel: experienceLevelFor(mainInfo?.experience_years),
      ...saved,
      jobStatus: saved?.jobStatus || DEFAULT_PREFERENCES.jobStatus,
      salaryRange: saved?.salaryRange || '',
    };
  });

  const profileId = target ? target.id : (mainProfileId ?? undefined);

  // The saved preferences for this profile, from the backend. The useState initializer above runs
  // once at mount (cache may still be empty); this overlays them, once, as soon as they arrive.
  const activePrefs = useActivePreferences();
  const savedPrefs = target?.id ? profilePreferences(target.id) : activePrefs;
  const appliedSavedPrefs = useRef(false);
  useEffect(() => {
    if (appliedSavedPrefs.current || !savedPrefs) return;
    appliedSavedPrefs.current = true;
    setPreferences((prev) => ({
      ...prev,
      ...savedPrefs,
      jobStatus: savedPrefs.jobStatus || prev.jobStatus,
      salaryRange: savedPrefs.salaryRange || prev.salaryRange,
    }));
  }, [savedPrefs]);

  // The resume this profile applies with, and the role it was written for.
  const info = target
    ? (roleInfo ?? roleResume?.resume_information)
    : (profile.resumeInfo ?? mainInfo);
  const resumeRole = currentRoleOf(info);
  const switchingTo =
    target && resumeRole && target.role.toLowerCase() !== resumeRole.toLowerCase()
      ? target.role
      : undefined;

  const goTo = (index: number) => {
    setStep(index);
    setMaxStepReached((m) => Math.max(m, index));
    const url = new URL(window.location.href);
    if (index > 0) {
      url.searchParams.set('new', '1');
      url.searchParams.set('step', steps[index].key);
    } else {
      url.searchParams.delete('step');
    }
    const nextUrl = `${url.pathname}${url.search}`;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      router.replace(nextUrl, { scroll: false });
    }
  };

  useEffect(() => {
    if (!target?.id) return;
    let active = true;
    getResumeProfile(target.id)
      .then((result) => active && setRoleResume(result))
      .catch(() => active && setRoleResume(null))
      .finally(() => active && setLoadingRoleResume(false));
    return () => {
      active = false;
    };
    // Loaded once per role; a later upload in this setup updates roleInfo instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Editing from the dashboard: jump straight to the requested step (?step=preferences) when a
  // resume already exists. The saved preferences are overlaid by the effect above.
  useEffect(() => {
    if (target ? target.id : savedResume) {
      const requestedStep = new URLSearchParams(window.location.search).get('step');
      const index = steps.findIndex((item) => item.key === requestedStep);
      if (index > 0) goTo(index);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="max-w-3xl mx-auto mb-5">
        <StepProgress
          steps={steps}
          currentStep={step}
          maxStepReached={maxStepReached}
          onStepClick={goTo}
        />
      </div>

      <div className="max-w-2xl mx-auto">
        {target && step === 3 && (
          <p className="mb-3 text-center text-xs text-muted-foreground">
            Shared by all your roles. The Chrome extension and LinkedIn connection are too.
          </p>
        )}
        {step === 0 &&
          (target ? (
            <RoleResumeStep
              role={target.role}
              profileId={target.id}
              current={roleResume}
              loadingCurrent={loadingRoleResume}
              name={mainName}
              onUploaded={async (id, uploadedInfo) => {
                setRoleInfo(uploadedInfo);
                if (!target.id) await onCreated(id);
              }}
              onNext={() => goTo(1)}
            />
          ) : (
            <ProfileStep
              profile={profile}
              onChange={setProfile}
              savedResume={savedResume}
              onNext={() => {
                // Prefill preferences from the extracted resume, without clobbering anything the user already typed.
                setPreferences((prev) => {
                  const resumeInfo = profile.resumeInfo ?? mainInfo;
                  if (!resumeInfo || prev.titles.length > 0) return prev;
                  return {
                    ...prev,
                    titles: resumeInfo.job_titles?.length ? resumeInfo.job_titles : prev.titles,
                    experienceLevel: experienceLevelFor(resumeInfo.experience_years),
                  };
                });
                goTo(1);
              }}
            />
          ))}
        {step === 1 && (
          <CoverLetterStep
            info={info}
            profileId={profileId}
            switchingTo={switchingTo}
            onBack={() => goTo(0)}
            onNext={() => goTo(2)}
          />
        )}
        {step === 2 && (
          <PreferencesStep
            preferences={preferences}
            onChange={setPreferences}
            saving={saving}
            error={saveError}
            titleSuggestions={prefilledJobTitles({
              titles: target
                ? [target.role, ...relatedRoles(target.role)]
                : [
                    profile.resumeInfo?.target_role ?? mainInfo?.target_role ?? '',
                    ...(profile.resumeInfo?.job_titles ?? mainInfo?.job_titles ?? []),
                  ],
              skills: info?.skills,
            })}
            onNext={async () => {
              setSaving(true);
              setSaveError('');
              try {
                // The active profile's preferences drive the dashboard search. Saved on the backend
                // profile, keyed by profile id, so nothing is kept in this browser.
                if (profileId) await saveProfilePreferences(profileId, preferences);
                else await saveActivePreferences(preferences);
                goTo(3);
              } catch (err) {
                setSaveError(err instanceof Error ? err.message : 'Could not save your details.');
              } finally {
                setSaving(false);
              }
            }}
          />
        )}
        {step === 3 && (
          <QuestionsStep
            experienceYears={info?.experience_years}
            finishLabel={target ? 'Finish and go to Dashboard' : undefined}
            onBack={() => goTo(2)}
            onNext={() => (target ? router.push('/dashboard') : goTo(4))}
          />
        )}
        {step === 4 && !target && (
          <ExtensionStep onBack={() => goTo(3)} onContinue={() => router.push('/dashboard')} />
        )}
      </div>
    </>
  );
}
