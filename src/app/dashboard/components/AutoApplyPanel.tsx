'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Inbox,
  Loader2,
  MapPin,
  Hand,
  Pencil,
  Rocket,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  isExtensionConfigured,
  pingExtension,
  runSearch,
  getExtensionState,
  stopExtension,
  downloadCollectedJobs,
  clearCollectedJobs,
  startJobApplication,
  saveJobMatches,
  clearApplicationState,
  DEFAULT_PLATFORM,
  PLATFORM_LABELS,
  supportsAutoApply,
  type ApplicationBackendContext,
  type ApplicationProfile,
  type ApplicationStatus,
  type CollectedJob,
  type JobPlatform,
  type RunState,
} from '@/lib/extensionBridge';
import {
  ApiError,
  JOBPILOT_API_BASE_URL,
  getProfileDetails,
  getToken,
  matchJobs,
  saveProfileDetails,
  tailorResume,
  tailoredResumeIdOf,
  type MatchableJob,
  type SubscriptionUsage,
  type TailorResumeJob,
} from '@/lib/api';
import { PLATFORMS } from '@/lib/platforms';
import { buildApplicationProfile as buildApplicationProfileFromResume } from '@/lib/applicationProfile';
import { useActivePreferences, useActiveResume, useResumeProfiles } from '@/lib/roleProfiles';
import SubscribeDialog from '@/components/SubscribeDialog';
import TailorResumeButton from '@/components/TailorResumeButton';
import ApplyActivityView, {
  appendApplyEvent,
  APPLY_ACTIVE_STATUSES,
  type ApplyActivityJob,
  type ApplyEvent,
} from '@/components/ApplyActivityView';
import {
  isSubscriptionRequiredError,
  refreshSubscription,
  useSubscription,
  getSubscriptionSnapshot,
  formatResetAt,
  limitReachedMessage,
  tailorLimitReached,
  tailorLimitReachedMessage,
} from '@/lib/subscription';
import { syncSubmittedJobs } from '@/lib/appliedJobsSync';
import { prefilledJobTitles } from '@/lib/jobTitles';
import JobTitleCombobox from '@/components/ui/JobTitleCombobox';
import LocationCombobox from '@/components/ui/LocationCombobox';
import { EXPERIENCE_CODES, JOB_TYPE_CODES, WORK_STYLE_CODES } from '@/lib/searchPreferences';

const JOB_TYPE_OPTIONS = [
  { value: '', label: 'Any' },
  { value: 'F', label: 'Full-time' },
  { value: 'P', label: 'Part-time' },
  { value: 'C', label: 'Contract' },
  { value: 'I', label: 'Internship' },
];

const DATE_POSTED_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: 'r86400', label: 'Past 24 hours' },
  { value: 'r604800', label: 'Past week' },
];

const POLL_MS = 2000;
// Used when the "Jobs" box is left empty.
const DEFAULT_MAX_APPLICATIONS = 5;
// At most this many applications in one day.
const DAILY_APPLICATION_LIMIT = 25;
// Jobs matching the resume below this score (%) are applied to only after the user confirms.
const LOW_MATCH_SCORE = 10;

const isLowMatch = (job: CollectedJob) =>
  job.match?.score != null && job.match.score < LOW_MATCH_SCORE;

// Auto-pilot (paid plans): find -> match -> apply without any further clicks.
const AUTO_PILOT_KEY = 'jobbuddy_auto_pilot';
// Per-platform "let the bot press Submit itself" choice, stored as a map e.g. { linkedin: true,
// indeed: false }. LinkedIn defaults ON (its proven, hands-off behaviour); Indeed defaults OFF, so
// the bot fills the form and stops at the review step until the user turns it on.
const AUTO_SUBMIT_KEY = 'jobbuddy_auto_submit';
const autoSubmitDefault = (platform: JobPlatform) => platform === 'linkedin';
// "paused" and "manual": the user took over the LinkedIn form; the application is still open.
const BUSY_APPLICATION_STATUSES = ['opening', 'filling', 'submitting', 'paused', 'manual'];

// Some jobs end with application_status 'error' but aren't real failures — the bot cleanly handed
// the job back for the user to finish (it applies on the company site / needs an Indeed resume, or
// the bot reached a step it won't complete on its own). We show those as "needs you", not red
// "Apply failed". These phrases must stay in sync with the reason strings the extension emits
// (jobbuddy-extension/content-indeed.js and content.js).
const MANUAL_HANDBACK_HINTS = [
  "can't be auto-applied",
  'company site',
  'auto-submit is off',
  'submit it yourself',
  'apply manually',
  'finish it on indeed',
  "answer-bank couldn't provide",
  'please answer it on indeed',
];
const isManualHandback = (failure: string) => {
  const text = failure.toLowerCase();
  return MANUAL_HANDBACK_HINTS.some((hint) => text.includes(hint));
};

// The subset of a collected job worth sending to the tailor API. The backend accepts any shape;
// this keeps the payload lean and relevant (a description, when the platform gave one, helps most).
function jobForTailor(job: CollectedJob): TailorResumeJob {
  return {
    job_id: job.job_id,
    title: job.title,
    company: job.company,
    location: job.location,
    url: job.url,
    description: job.description,
    platform: job.platform,
  };
}

type AutoPhase = 'idle' | 'collecting' | 'matching' | 'applying';

function loadAutoPilot() {
  try {
    return window.localStorage.getItem(AUTO_PILOT_KEY) !== 'off';
  } catch {
    return true;
  }
}

function loadAutoSubmitMap(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(AUTO_SUBMIT_KEY);
    if (!raw) return {};
    // Back-compat: the key used to hold a plain 'on'/'off' string for an Indeed-only toggle.
    if (raw === 'on' || raw === 'off') return { indeed: raw === 'on' };
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function AutoApplyPanel() {
  // The selected resume profile; its id goes to every resume-based API and to the extension.
  const resume = useActiveResume();
  const { activeId: profileId } = useResumeProfiles();
  const [term, setTerm] = useState('');
  const [location, setLocation] = useState('');
  // Which job board to collect from. LinkedIn is fully supported (collect + auto-apply); Indeed
  // collects jobs for review today (auto-apply is still LinkedIn-only — see autoEnabled below).
  const [platform, setPlatform] = useState<JobPlatform>(DEFAULT_PLATFORM);
  // The platform is chosen on the Profile page (saved as selected_profile). The board here starts
  // from that choice and writes changes back, so the two stay in step.
  useEffect(() => {
    let active = true;
    getProfileDetails()
      .then((details) => {
        if (active && details.selected_profile) setPlatform(details.selected_profile);
      })
      .catch(() => {
        // No saved profile yet; keep the default board.
      });
    return () => {
      active = false;
    };
  }, []);
  const chooseBoard = (board: JobPlatform) => {
    setPlatform(board);
    // Persist the choice so the Profile page and a next visit agree. selected_profile only knows
    // linkedin/indeed; other boards don't change the saved choice. Fire-and-forget.
    if (board === 'linkedin' || board === 'indeed') {
      void saveProfileDetails({ selected_profile: board }).catch(() => {});
    }
  };
  const searchPrefs = useActivePreferences();
  const [jobType, setJobType] = useState('F');
  const [datePosted, setDatePosted] = useState('r86400');
  const [maxPages, setMaxPages] = useState(2);
  const [maxJobs, setMaxJobs] = useState(25);
  // Kept as typed so the box can be cleared while editing; empty means the default.
  const [maxApplicationsInput, setMaxApplicationsInput] = useState(
    String(DEFAULT_MAX_APPLICATIONS)
  );
  const maxApplications =
    maxApplicationsInput.trim() === '' ? DEFAULT_MAX_APPLICATIONS : Number(maxApplicationsInput);
  const setMaxApplications = (value: number) => setMaxApplicationsInput(String(value));
  const [dailyLimitNotice, setDailyLimitNotice] = useState<DailyLimitNotice | null>(null);
  // Warn once, before a run that won't auto-apply, that it will only find and list jobs.
  const [autoOffWarn, setAutoOffWarn] = useState(false);
  const autoOffAck = useRef(false);
  const handleMaxApplicationsChange = (value: string) => {
    if (Number(value) > DAILY_APPLICATION_LIMIT) {
      setMaxApplicationsInput(String(DAILY_APPLICATION_LIMIT));
      setDailyLimitNotice({ kind: 'capped' });
      return;
    }
    setMaxApplicationsInput(value);
  };
  const [experienceYears, setExperienceYears] = useState(3);
  const [delayMs, setDelayMs] = useState(1500);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [runState, setRunState] = useState<RunState>({ status: 'idle' });
  const [jobs, setJobs] = useState<CollectedJob[]>([]);
  const [matching, setMatching] = useState(false);
  const [applyingJobId, setApplyingJobId] = useState('');
  // Resume tailoring for a collected job: which one is in-flight, and the ready PDF link per job.
  const [tailoringJobId, setTailoringJobId] = useState('');
  const [tailoredUrls, setTailoredUrls] = useState<Record<string, string>>({});
  // The tailored resume generated per job, so "Match all jobs with new resume" can re-score the
  // whole list against it; prevScores keeps the scores from before that re-score (old → new).
  const [tailoredResumeIds, setTailoredResumeIds] = useState<Record<string, number>>({});
  const [prevScores, setPrevScores] = useState<Record<string, number>>({});
  const [rematchResumeId, setRematchResumeId] = useState<number | null>(null);
  const [applicationNotice, setApplicationNotice] = useState('');
  const [applicationBusy, setApplicationBusy] = useState(false);
  const [clearingJobs, setClearingJobs] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const subscription = useSubscription();
  // What the user tried to do without a plan; non-empty opens the subscribe dialog.
  const [paywallReason, setPaywallReason] = useState('');
  const [applicationStatus, setApplicationStatus] = useState('');
  // The live activity panel: the job being applied to and the ordered log of the extension's steps
  // (shared with the search page), reset whenever the extension moves on to a different job.
  const [applicationJob, setApplicationJob] = useState<ApplyActivityJob | null>(null);
  const [applicationEvents, setApplicationEvents] = useState<ApplyEvent[]>([]);
  const applyJobId = useRef<string>('');
  // Whether the activity panel is open. Gates the poll so it never reopens a panel that was
  // dismissed (manually or by auto-close) for an application that already finished.
  const applyOpenRef = useRef(false);
  const [autoPilot, setAutoPilot] = useState(true);
  const [autoSubmitMap, setAutoSubmitMap] = useState<Record<string, boolean>>({});
  const [autoPhase, setAutoPhase] = useState<AutoPhase>('idle');
  const autoSawRun = useRef(false);
  const autoTried = useRef<Set<string>>(new Set());
  // The user agreed, in this auto-pilot run, to apply to jobs under LOW_MATCH_SCORE.
  const autoLowMatchAllowed = useRef(false);
  const [lowMatchConfirm, setLowMatchConfirm] = useState<LowMatchConfirm | null>(null);
  // Resume tailoring in auto-pilot: asked once per run whether to generate ONE tailored resume and
  // apply to every job with it (not a new resume per job). `asked` guards the one-time prompt;
  // `allowed` is the user's answer; `tailorConsent` opens the prompt. The run's single tailored
  // resume link is cached in `autoTailoredUrl`, generated at most once (`autoTailoredTried`).
  const autoTailorAsked = useRef(false);
  const autoTailorAllowed = useRef(false);
  const [tailorConsent, setTailorConsent] = useState(false);
  const autoTailoredUrl = useRef('');
  const autoTailoredTried = useRef(false);
  const autoStep = useRef(false);
  const stateRevision = useRef(0);
  const restoredLimit = useRef(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isRunning = runState.status === 'starting' || runState.status === 'running';
  const titleDefaults = useMemo(() => {
    const info = resume?.resume_information;
    return prefilledJobTitles({
      titles: [
        ...(searchPrefs?.titles ?? []),
        info?.target_role ?? '',
        ...(info?.job_titles ?? []),
      ],
      skills: info?.skills,
    });
  }, [resume, searchPrefs]);
  const attempts = jobs.filter((job) => Boolean(job.application_status)).length;
  const quotaReached =
    'usage' in subscription &&
    (subscription.usage.can_apply === 0 || dailyApplicationsLeft(subscription.usage) === 0);
  const applyLimitReached = attempts >= maxApplications || quotaReached;
  // The monthly tailored-resume cap is separate from the daily apply quota.
  const tailorReached = 'usage' in subscription && tailorLimitReached(subscription.usage);
  const isPaid = subscription.status === 'active';
  // Auto-apply drives the platform's apply flow, which the extension implements for LinkedIn and
  // Indeed today. On boards without an apply adapter the panel still collects jobs for manual
  // review, but does not auto-apply.
  const autoEnabled = isPaid && autoPilot && supportsAutoApply(platform);
  const autoRunning = autoPhase !== 'idle';
  // Whether the bot may press Submit for the currently selected board (per-platform default).
  const autoSubmit = autoSubmitMap[platform] ?? autoSubmitDefault(platform);

  useEffect(() => {
    setAutoPilot(loadAutoPilot());
    const saved = loadAutoSubmitMap();
    setAutoSubmitMap(saved);
    // Persist the normalized map so the stored value always matches what's shown and never reverts
    // to a default once set — including upgrading the old 'on'/'off' format to the per-board map.
    try {
      window.localStorage.setItem(AUTO_SUBMIT_KEY, JSON.stringify(saved));
    } catch {
      // Non-fatal: the toggle still works for this visit when storage is blocked.
    }
  }, []);

  const toggleAutoPilot = () => {
    setAutoPilot((value) => {
      try {
        window.localStorage.setItem(AUTO_PILOT_KEY, value ? 'off' : 'on');
      } catch {
        // The toggle still works for this visit when storage is blocked.
      }
      return !value;
    });
  };

  // Answer to the "automation is off" warning. 'enable' turns on whichever toggle the dialog is
  // about — auto-pilot when auto-apply is off, otherwise auto-submit — so the next click runs with
  // it on; 'proceed' runs now with it off. Either way we don't warn again this session.
  const confirmAutoOff = (action: 'enable' | 'proceed') => {
    autoOffAck.current = true;
    setAutoOffWarn(false);
    if (action === 'enable') {
      if (!autoEnabled) {
        if (!autoPilot) toggleAutoPilot();
      } else if (!autoSubmit) {
        toggleAutoSubmit();
      }
    } else {
      void handleApply();
    }
  };

  const toggleAutoSubmit = () => {
    setAutoSubmitMap((map) => {
      const current = map[platform] ?? autoSubmitDefault(platform);
      const next = { ...map, [platform]: !current };
      try {
        window.localStorage.setItem(AUTO_SUBMIT_KEY, JSON.stringify(next));
      } catch {
        // The toggle still works for this visit when storage is blocked.
      }
      return next;
    });
  };

  useEffect(() => {
    startPolling();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Prefill from onboarding preferences, falling back to the saved resume.
  useEffect(() => {
    const prefs = searchPrefs;
    const info = resume?.resume_information;
    setTerm(
      (current) => current || prefs?.titles?.[0] || info?.target_role || info?.job_titles?.[0] || ''
    );
    setLocation((current) => current || prefs?.locations?.[0] || 'India');
    const preferredType = prefs?.jobTypes?.map((type) => JOB_TYPE_CODES[type]).find(Boolean);
    if (preferredType) setJobType(preferredType);
    const years = info?.experience_years;
    if (typeof years === 'number') setExperienceYears(years);
  }, [resume, searchPrefs]);

  const startPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const revision = stateRevision.current;
        const state = await getExtensionState();
        if (revision !== stateRevision.current) return;
        if (state.runState) setRunState(state.runState);
        if (!restoredLimit.current) {
          restoredLimit.current = true;
          if (state.runState?.applicationLimit) setMaxApplications(state.runState.applicationLimit);
        }
        if (state.jobs) {
          setJobs(state.jobs);
        }
        const appState = state.applicationState;
        const status = appState?.status ?? '';
        setApplicationBusy([...BUSY_APPLICATION_STATUSES, 'needs_answers'].includes(status));
        setApplicationStatus(status);
        // Feed the live activity panel. A different job_id means the extension moved on (auto-pilot
        // steps through the list), so start that job's log fresh.
        // Only OPEN the panel for an application that is still active; keep updating it while it
        // is open. Never reopen it for a finished (submitted/error/idle) job left in storage —
        // that caused the panel to flicker back after it auto-closed.
        const active = APPLY_ACTIVE_STATUSES.includes(status as ApplicationStatus);
        if (appState?.job && status && (applyOpenRef.current || active)) {
          applyOpenRef.current = true;
          const id = String(appState.job.job_id ?? '');
          setApplicationJob({
            title: appState.job.title,
            company: appState.job.company,
            url: appState.job.url,
          });
          const questionCount = appState.questions?.length ?? 0;
          const detail =
            status === 'needs_answers' && questionCount
              ? `${questionCount} question${questionCount > 1 ? 's' : ''}`
              : status === 'error'
                ? appState.error
                : undefined;
          setApplicationEvents((prev) =>
            id && id !== applyJobId.current
              ? [{ status: status as ApplicationStatus, at: Date.now(), detail }]
              : appendApplyEvent(prev, status as ApplicationStatus, detail)
          );
          if (id) applyJobId.current = id;
        }
      } catch {
        // Keep polling so extension reloads can reconnect.
      }
    }, POLL_MS);
  };

  const buildApplicationProfile = (): ApplicationProfile =>
    buildApplicationProfileFromResume(resume);

  const buildApplicationBackend = (): ApplicationBackendContext => {
    const info = resume?.resume_information;
    const raw = (info || {}) as Record<string, unknown>;
    return {
      apiBaseUrl: JOBPILOT_API_BASE_URL,
      token: getToken() || '',
      answerEndpoint: '/application/answer/',
      resumeEndpoint: '/resume/',
      ...(profileId ? { profileId } : {}),
      preferences: {
        titles: searchPrefs?.titles?.length
          ? searchPrefs.titles
          : (info?.job_titles ?? [term.trim()].filter(Boolean)),
        locations: location.trim() ? [location.trim()] : [],
        work_styles: searchPrefs?.workStyles ?? [],
        experience_level: searchPrefs?.experienceLevel ?? '',
        job_status: searchPrefs?.jobStatus ?? '',
        // Sent only when the user chose a range; "Prefer not to share" sends nothing.
        ...(searchPrefs?.salaryRange && searchPrefs.salaryRange !== 'Prefer not to share'
          ? { expected_salary: searchPrefs.salaryRange }
          : {}),
        job_type: jobType,
        date_posted: datePosted,
        experience_years: experienceYears,
        notice_period: raw.notice_period ?? raw.noticePeriod ?? '',
      },
    };
  };

  // Ask the backend before every batch/apply; Free users have an allowance too.
  const requirePlan = async (reason: string): Promise<SubscriptionUsage | null> => {
    try {
      const current = await refreshSubscription();
      if (!('usage' in current)) {
        setError(current.status === 'unknown' ? current.error : 'Please refresh your plan usage.');
        return null;
      }
      if (current.usage.can_apply === 0) {
        setError(limitReachedMessage(current.usage));
        setPaywallReason(reason);
        return null;
      }
      // Save the previous confirmation before another job can consume its allowance.
      const extension = await getExtensionState();
      await syncSubmittedJobs(extension.jobs ?? [], extension.applicationState, current.usage);
      const latest = getSubscriptionSnapshot();
      if (!('usage' in latest)) {
        setError('Please refresh your plan usage.');
        return null;
      }
      if (latest.usage.can_apply === 0) {
        setError(limitReachedMessage(latest.usage));
        setPaywallReason(reason);
        return null;
      }
      // Checked after the sync above, so today's count includes the last application.
      if (dailyApplicationsLeft(latest.usage) === 0) {
        setDailyLimitNotice({ kind: 'reached', resetsAt: latest.usage.resets_at?.day });
        return null;
      }
      return latest.usage;
    } catch (e) {
      if (!showPaywallFromError(e, reason))
        setError(e instanceof Error ? e.message : 'Could not check your application allowance.');
      return null;
    }
  };

  const showPaywallFromError = (e: unknown, reason: string) => {
    if (!isSubscriptionRequiredError(e)) return false;
    setError(
      e instanceof ApiError
        ? `${e.message}${e.usage ? ` ${limitReachedMessage(e.usage)}` : ''}`
        : 'Check your plan allowance.'
    );
    void refreshSubscription();
    setPaywallReason(reason);
    return true;
  };

  const handleApply = async () => {
    if (!term.trim() || submitting || isRunning) return;
    // Warn once if some automation is off before a run: auto-apply off (this run only finds and
    // lists jobs) or, when auto-apply is on, auto-submit off (the bot fills forms but stops at
    // review for the user to submit). Auto-apply off takes priority — it means nothing is applied.
    if (!autoOffAck.current && (!autoEnabled || !autoSubmit)) {
      setAutoOffWarn(true);
      return;
    }
    setError('');
    if (maxApplications > DAILY_APPLICATION_LIMIT) {
      setDailyLimitNotice({ kind: 'capped' });
      return;
    }
    if (!Number.isInteger(maxApplications) || maxApplications < 1) {
      setError(
        `Number of jobs to apply must be a whole number between 1 and ${DAILY_APPLICATION_LIMIT}.`
      );
      return;
    }

    if (!isExtensionConfigured()) {
      setError(
        'Extension is not configured. Set NEXT_PUBLIC_LINKEDIN_EXTENSION_ID in .env and restart the dev server.'
      );
      return;
    }

    setSubmitting(true);
    const connected = await pingExtension();
    if (!connected) {
      setSubmitting(false);
      setError(
        'LinkedIn Job Collector extension not found. Install or enable it in Chrome, then reload this tab.'
      );
      return;
    }

    try {
      const allowance = await requirePlan('find jobs');
      if (!allowance) return;
      const dailyLeft = dailyApplicationsLeft(allowance);
      const batchLimit = Math.min(maxApplications, allowance.can_apply ?? Infinity, dailyLeft);
      if (batchLimit !== maxApplications) setMaxApplications(batchLimit);
      if (batchLimit === dailyLeft && dailyLeft < maxApplications) {
        setDailyLimitNotice({ kind: 'left', left: dailyLeft });
      }
      await runSearch({
        platform,
        maxTotalJobs: batchLimit,
        searches: [
          {
            platform,
            term: term.trim(),
            location: location.trim(),
            maxPages,
            maxJobs,
            // easyApply and the filter codes are LinkedIn's filter vocabulary; other boards
            // (e.g. Indeed) search on term + location only, so they get no filters block.
            ...(platform === 'linkedin'
              ? {
                  filters: {
                    easyApply: true,
                    jobType: jobType ? [jobType] : [],
                    datePosted,
                    sortBy: 'R',
                    experienceLevel: searchPrefs
                      ? (EXPERIENCE_CODES[searchPrefs.experienceLevel] ?? [])
                      : [],
                    workplaceType: (searchPrefs?.workStyles ?? [])
                      .map((style) => WORK_STYLE_CODES[style])
                      .filter(Boolean),
                  },
                }
              : {}),
          },
        ],
        configuredExperienceYears: experienceYears,
        delayMs,
        application: {
          enabled: false,
          maxApplications: batchLimit,
          profile: buildApplicationProfile(),
          backend: buildApplicationBackend(),
        },
      });
      setJobs([]);
      setTailoredUrls({});
      setTailoredResumeIds({});
      setPrevScores({});
      setRunState({ status: 'starting' });
      if (autoEnabled) {
        autoSawRun.current = false;
        autoTried.current = new Set();
        autoLowMatchAllowed.current = false;
        autoTailorAsked.current = false;
        autoTailorAllowed.current = false;
        autoTailoredUrl.current = '';
        autoTailoredTried.current = false;
        setTailorConsent(false);
        setAutoPhase('collecting');
        setApplicationNotice('Auto-pilot started: finding jobs on LinkedIn…');
      }
      startPolling();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not trigger the extension.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStop = async () => {
    setAutoPhase('idle');
    try {
      await stopExtension();
    } catch {
      // best-effort
    }
  };

  const handleClearJobs = async () => {
    if (clearingJobs || matching || submitting || applyingJobId) return;
    setClearingJobs(true);
    setError('');
    stateRevision.current++;
    try {
      const state = await getExtensionState();
      // Queue confirmed submissions before clearing the only copy in extension storage.
      void syncSubmittedJobs(state.jobs ?? [], state.applicationState).catch(() => {
        // The app-wide sync retries the persisted queue and displays save failures.
      });
      await clearCollectedJobs();
      stateRevision.current++;
      setJobs([]);
      setTailoredUrls({});
      setTailoredResumeIds({});
      setPrevScores({});
      setRunState({ status: 'idle' });
      setApplicationBusy(false);
      setApplicationNotice('Collected jobs cleared.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clear jobs.');
    } finally {
      setClearingJobs(false);
    }
  };

  const handleDownload = async () => {
    try {
      await downloadCollectedJobs();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed.');
    }
  };

  const handleMatch = async (): Promise<boolean> => {
    if (jobs.length === 0 || matching || isRunning || applicationBusy) return false;
    setError('');
    setMatching(true);
    try {
      if (!(await requirePlan('match jobs with your resume'))) return false;
      const { jobs: matched } = await matchJobs(jobs as MatchableJob[], profileId);
      const saved = await saveJobMatches(matched as CollectedJob[]);
      stateRevision.current++;
      // A fresh match against the base resume replaces any "old → new" comparison.
      setPrevScores({});
      setJobs(saved.jobs);
      return true;
    } catch (e) {
      if (!showPaywallFromError(e, 'match jobs with your resume'))
        setError(e instanceof Error ? e.message : 'Could not match jobs.');
      return false;
    } finally {
      setMatching(false);
    }
  };

  // Re-score every collected job against a tailored resume (from a "Tailor resume" result). Scores
  // can go down — the resume was written for one job — so we keep the previous scores for old → new.
  const handleMatchWithTailored = async (resumeId: number): Promise<void> => {
    if (jobs.length === 0 || matching || isRunning || applicationBusy) return;
    setError('');
    setMatching(true);
    setRematchResumeId(resumeId);
    try {
      if (!(await requirePlan('match jobs with your resume'))) return;
      const before: Record<string, number> = {};
      jobs.forEach((job) => {
        if (typeof job.match?.score === 'number') before[job.job_id] = job.match.score;
      });
      const { jobs: matched } = await matchJobs(jobs as MatchableJob[], undefined, resumeId);
      const saved = await saveJobMatches(matched as CollectedJob[]);
      stateRevision.current++;
      setPrevScores(before);
      setJobs(saved.jobs);
      setApplicationNotice('Scored every job against the new tailored resume.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError('That tailored resume is no longer available — tailor the job again, then match.');
      } else if (e instanceof ApiError && e.status === 503) {
        setError('Matching is busy right now — give it a moment and try again.');
      } else if (!showPaywallFromError(e, 'match jobs with your resume')) {
        setError(e instanceof Error ? e.message : 'Could not match jobs.');
      }
    } finally {
      setMatching(false);
      setRematchResumeId(null);
    }
  };

  const handleTailor = async (job: CollectedJob) => {
    if (tailoringJobId) return;
    // Out of monthly quota: show the limit + upgrade prompt instead of a doomed request.
    if ('usage' in subscription && tailorLimitReached(subscription.usage)) {
      setError(tailorLimitReachedMessage(subscription.usage));
      setPaywallReason('tailor your resume');
      return;
    }
    setTailoringJobId(job.job_id);
    setError('');
    setApplicationNotice('');
    try {
      const result = await tailorResume({
        job: jobForTailor(job),
        ...(profileId ? { profile_id: profileId } : {}),
      });
      const url = result.file_url ?? result.files?.[0]?.file_url ?? '';
      if (!url) throw new Error('No tailored resume link was returned.');
      setTailoredUrls((prev) => ({ ...prev, [job.job_id]: url }));
      const resumeId = tailoredResumeIdOf(result);
      if (typeof resumeId === 'number') {
        setTailoredResumeIds((prev) => ({ ...prev, [job.job_id]: resumeId }));
      }
      // A tab opened after the slow request is often popup-blocked — the card keeps an
      // "Open resume" link as a reliable fallback.
      window.open(url, '_blank', 'noopener,noreferrer');
      setApplicationNotice(
        `Tailored resume ready for "${job.title || 'this job'}" — use "Open resume" on the card if it didn't open.`
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError('Upload your resume first (in Profile), then tailor it to a job.');
      } else if (!showPaywallFromError(e, 'tailor your resume')) {
        setError(e instanceof Error ? e.message : 'Could not tailor your resume.');
      }
    } finally {
      setTailoringJobId('');
    }
  };

  // Auto-pilot: generate ONE tailored resume for the whole run — tailored to `job` (the best match,
  // applied first) — and reuse its link on every application, instead of tailoring a new resume per
  // job. Generated at most once; returns the shared link (or '' if it couldn't be made, in which
  // case the run applies with the base resume rather than stalling).
  const ensureAutoTailoredResume = async (job: CollectedJob): Promise<string> => {
    if (autoTailoredUrl.current) return autoTailoredUrl.current;
    if (autoTailoredTried.current) return '';
    autoTailoredTried.current = true;
    if ('usage' in subscription && tailorLimitReached(subscription.usage)) return '';
    setTailoringJobId(job.job_id);
    setApplicationNotice('Auto-pilot: writing one tailored resume to apply with…');
    try {
      const result = await tailorResume({
        job: jobForTailor(job),
        ...(profileId ? { profile_id: profileId } : {}),
      });
      const url = result.file_url ?? result.files?.[0]?.file_url ?? '';
      if (!url) return '';
      autoTailoredUrl.current = url;
      // Record it on the job it was tailored from, so its card shows "Open resume" too.
      setTailoredUrls((prev) => ({ ...prev, [job.job_id]: url }));
      const resumeId = tailoredResumeIdOf(result);
      if (typeof resumeId === 'number') {
        setTailoredResumeIds((prev) => ({ ...prev, [job.job_id]: resumeId }));
      }
      void refreshSubscription();
      return url;
    } catch {
      // Any tailor failure: don't derail the run — apply with the base resume instead.
      return '';
    } finally {
      setTailoringJobId('');
    }
  };

  const handleApplyJob = async (
    job: CollectedJob,
    tailoredUrlOverride?: string
  ): Promise<boolean> => {
    // A failed attempt already counts toward the batch limit, so only the plan quota blocks a retry.
    const retrying = job.application_status === 'error';
    if (
      !job.url ||
      applyingJobId ||
      applicationBusy ||
      isRunning ||
      matching ||
      job.match?.score == null ||
      (job.application_status && !retrying) ||
      (retrying ? quotaReached : applyLimitReached)
    )
      return false;
    setError('');
    setApplicationNotice('');

    if (!isExtensionConfigured()) {
      setError(
        'Extension is not configured. Set NEXT_PUBLIC_LINKEDIN_EXTENSION_ID in .env and restart the dev server.'
      );
      return false;
    }

    setApplyingJobId(job.job_id);
    try {
      const connected = await pingExtension();
      if (!connected) {
        throw new Error(
          'LinkedIn Job Collector extension not found. Install or enable it in Chrome, then reload this tab.'
        );
      }
      if (!(await requirePlan('apply to jobs'))) return false;
      await startJobApplication(
        job,
        buildApplicationProfile(),
        buildApplicationBackend(),
        maxApplications,
        autoSubmit,
        // If this job was tailored, upload the tailored resume at the form's resume step. In
        // auto-pilot the freshly generated link is passed in directly (state hasn't settled yet).
        tailoredUrlOverride ?? tailoredUrls[job.job_id]
      );
      // Drop polls sent before the bot started so auto-pilot can't start a second job.
      stateRevision.current++;
      setApplicationBusy(true);
      setApplicationStatus('opening');
      // Open the live activity panel right away, before the first poll reports the status.
      applyOpenRef.current = true;
      applyJobId.current = String(job.job_id);
      setApplicationJob({ title: job.title, company: job.company, url: job.url });
      setApplicationEvents([{ status: 'opening', at: Date.now() }]);
      setApplicationNotice(
        autoRunning
          ? `Auto-pilot: applying to ${job.title || 'job'}${job.company ? ` at ${job.company}` : ''}…`
          : 'Apply bot started. Every question in the LinkedIn popup will be answered from the API.'
      );
      return true;
    } catch (e) {
      if (!showPaywallFromError(e, 'apply to jobs'))
        setError(e instanceof Error ? e.message : 'Could not start the apply bot.');
      return false;
    } finally {
      setApplyingJobId('');
    }
  };

  const finishAutoPilot = (message: string) => {
    setAutoPhase('idle');
    setApplicationNotice(message);
  };

  // Close the activity panel once the run is over (kept open while the extension is working).
  const dismissApplication = () => {
    if (applicationBusy) return;
    applyOpenRef.current = false;
    setApplicationJob(null);
    setApplicationEvents([]);
    applyJobId.current = '';
  };

  // Abort an application that is in flight. Stops the auto-pilot queue, tells the extension to stop
  // and reset to idle, and bumps the revision so the in-flight poll tick bails. Best-effort: the
  // panel reflects the stop even if the extension is slow or gone.
  const stopApplication = async () => {
    stateRevision.current++;
    setAutoPhase('idle');
    setApplicationBusy(false);
    setApplyingJobId('');
    setApplicationNotice('Application stopped.');
    try {
      await clearApplicationState();
    } catch {
      // The extension may be reloading or gone; the UI already shows the stop.
    }
  };

  // Auto-pilot step 1 -> 2: once collection finishes, match with the resume.
  useEffect(() => {
    if (autoPhase !== 'collecting') return;
    if (isRunning) {
      autoSawRun.current = true;
      return;
    }
    // Ignore the stale state polled before the extension picked up the new search.
    if (!autoSawRun.current) return;
    if (runState.status === 'stopped' || runState.status === 'error') {
      setAutoPhase('idle');
      return;
    }
    if (jobs.length === 0) {
      finishAutoPilot('Auto-pilot finished: no jobs found for this search.');
      return;
    }
    setAutoPhase('matching');
    setApplicationNotice('Auto-pilot: matching jobs with your resume…');
    void handleMatch().then((ok) => {
      if (!ok) {
        setAutoPhase('idle');
        return;
      }
      setAutoPhase((phase) => (phase === 'matching' ? 'applying' : phase));
    });
  }, [autoPhase, isRunning, runState.status, jobs.length]);

  // Auto-pilot step 3: apply to every collected job one at a time, best matches first.
  useEffect(() => {
    if (autoPhase !== 'applying' || autoStep.current || lowMatchConfirm || tailorConsent) return;
    if (applyingJobId || matching || isRunning) return;
    if (BUSY_APPLICATION_STATUSES.includes(applicationStatus)) return;
    autoStep.current = true;
    void (async () => {
      try {
        // Ask once per run — before the first job — whether to write a tailored resume for every
        // job. Only offered when a base resume exists and the monthly tailor quota isn't spent;
        // otherwise auto-pilot silently applies with the base resume.
        if (!autoTailorAsked.current) {
          autoTailorAsked.current = true;
          if (resume && !tailorReached) {
            setTailorConsent(true);
            return; // The dialog's answer resumes the applying phase.
          }
          autoTailorAllowed.current = false;
        }
        // A popup the bot could not answer would block the queue; skip that job.
        if (applicationStatus === 'needs_answers') {
          await clearApplicationState().catch(() => undefined);
          setApplicationStatus('');
          setApplicationBusy(false);
        }
        const next = [...jobs]
          .sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1))
          .find((job) => job.url && !job.application_status && !autoTried.current.has(job.job_id));
        if (applyLimitReached || !next) {
          const applied = jobs.filter((job) => job.application_status === 'submitted').length;
          // Jobs the bot cleanly handed back (apply on the company site, etc.) aren't failures —
          // call them out separately so "applied to N" doesn't look like the rest were lost.
          const manual = jobs.filter(
            (job) =>
              job.application_status === 'error' &&
              isManualHandback(
                typeof job.application_error === 'string' ? job.application_error : ''
              )
          ).length;
          finishAutoPilot(
            `Auto-pilot finished: applied to ${applied} job${applied === 1 ? '' : 's'}.` +
              (manual > 0
                ? ` ${manual} need${manual === 1 ? 's' : ''} you to finish on the job site.`
                : '') +
              (quotaReached && 'usage' in subscription
                ? ` ${limitReachedMessage(subscription.usage)}`
                : '')
          );
          return;
        }
        // Best matches go first, so only jobs under the low-match score are left: ask once.
        if (isLowMatch(next) && !autoLowMatchAllowed.current) {
          const count = jobs.filter(
            (job) => job.url && !job.application_status && isLowMatch(job)
          ).length;
          setLowMatchConfirm({ kind: 'auto', count });
          return;
        }
        autoTried.current.add(next.job_id);
        // When allowed, apply with the run's single tailored resume (generated once, on the first
        // job); every later job reuses that same resume. '' falls back to the base resume.
        const tailoredUrl = autoTailorAllowed.current
          ? (await ensureAutoTailoredResume(next)) || undefined
          : undefined;
        if (!(await handleApplyJob(next, tailoredUrl))) setAutoPhase('idle');
      } finally {
        autoStep.current = false;
      }
    })();
  }, [
    autoPhase,
    applicationStatus,
    applyingJobId,
    matching,
    isRunning,
    jobs,
    applyLimitReached,
    lowMatchConfirm,
    tailorConsent,
  ]);

  // Apply and Retry ask first for a job under the low-match score.
  const requestApplyJob = (job: CollectedJob) => {
    if (isLowMatch(job)) setLowMatchConfirm({ kind: 'job', job });
    else void handleApplyJob(job);
  };

  const confirmLowMatch = (apply: boolean) => {
    const confirm = lowMatchConfirm;
    if (!confirm) return;
    if (confirm.kind === 'job') {
      setLowMatchConfirm(null);
      if (apply) void handleApplyJob(confirm.job);
      return;
    }
    if (apply) {
      autoLowMatchAllowed.current = true;
    } else {
      const applied = jobs.filter((job) => job.application_status === 'submitted').length;
      finishAutoPilot(
        `Auto-pilot finished: applied to ${applied} job${applied === 1 ? '' : 's'}. ` +
          `Skipped ${confirm.count} job${confirm.count === 1 ? '' : 's'} under ${LOW_MATCH_SCORE}% match.`
      );
    }
    setLowMatchConfirm(null);
  };

  // The one-time answer to "tailor a resume for every job?". Remembered for the whole run, so
  // auto-pilot never asks again per job; closing the dialog any other way counts as No.
  const confirmTailorConsent = (allow: boolean) => {
    autoTailorAllowed.current = allow;
    setTailorConsent(false);
    if (allow)
      setApplicationNotice('Auto-pilot: one tailored resume will be used to apply to every job.');
  };

  const scoredCount = jobs.filter((job) => job.match?.score != null).length;
  const appliedCount = jobs.filter((job) => job.application_status === 'submitted').length;
  // 0 = find jobs, 1 = match them, 2 = apply.
  const stage =
    autoPhase === 'matching'
      ? 1
      : autoPhase === 'applying'
        ? 2
        : isRunning || jobs.length === 0
          ? 0
          : scoredCount === 0
            ? 1
            : 2;
  const collectedSoFar = runState.collected ?? jobs.length;
  // Best matches first; unscored jobs keep their collected order at the end.
  const sortedJobs = [...jobs].sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1));
  const inFilter = (job: CollectedJob, filter: ListFilter) =>
    filter === 'best'
      ? (job.match?.score ?? 0) >= 70
      : filter === 'applied'
        ? job.application_status === 'submitted'
        : true;
  const countFor = (filter: ListFilter) => jobs.filter((job) => inFilter(job, filter)).length;
  const visibleJobs = sortedJobs.filter((job) => inFilter(job, listFilter));
  const prefDetails = [
    ...(searchPrefs?.workStyles ?? []),
    searchPrefs?.experienceLevel,
    searchPrefs?.jobStatus,
    searchPrefs?.salaryRange,
  ].filter(Boolean) as string[];

  return (
    <section className="card mb-6 overflow-hidden fade-in" aria-label="Find and apply to jobs">
      {/* Header, stepper and search — hidden while the live apply preview is up, to focus on it */}
      {!applicationJob && (
        <>
          {/* Header */}
          <div className="flex flex-col gap-4 border-b border-border bg-gradient-to-br from-primary/5 via-card to-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <Zap size={18} />
              </div>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Find &amp; apply to jobs
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {autoEnabled
                    ? `Auto-pilot is on: one click finds ${PLATFORM_LABELS[platform]} jobs, scores them against your resume and applies only to 55%+ matches.`
                    : `Search ${PLATFORM_LABELS[platform]}, match jobs with your resume, then apply in one click.`}
                </p>
              </div>
            </div>
            <RunStatus runState={runState} jobsCount={jobs.length} appliedCount={appliedCount} />
          </div>

          <Stepper
            stage={stage}
            running={isRunning || autoRunning}
            steps={autoEnabled ? AUTO_STEPS : STEPS}
          />

          {/* Search */}
          <div className="px-5 pb-5 sm:px-6">
            {/* Which job board to collect from */}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">Job board</span>
              <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                {PLATFORMS.map(({ id }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => chooseBoard(id)}
                    disabled={isRunning}
                    aria-pressed={platform === id}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      platform === id
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {PLATFORM_LABELS[id]}
                  </button>
                ))}
              </div>
              {!supportsAutoApply(platform) && (
                <span className="text-xs text-muted-foreground">
                  Collects jobs for review · auto-apply isn&apos;t supported on this board yet
                </span>
              )}
            </div>
            {/* Let the bot press Submit itself, or fill the form and stop at the review step. The
            choice is remembered per board (LinkedIn defaults on, Indeed off). */}
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={autoSubmit}
                onClick={toggleAutoSubmit}
                disabled={isRunning}
                title={`On: the bot submits ${PLATFORM_LABELS[platform]} applications itself. Off: it fills the form and stops at the review step for you to submit.`}
                className="flex h-8 items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 text-xs font-medium text-primary disabled:opacity-60"
              >
                <span
                  className={`relative h-4 w-7 rounded-full transition-colors ${autoSubmit ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                >
                  <span
                    className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${autoSubmit ? 'left-3.5' : 'left-0.5'}`}
                  />
                </span>
                <Send size={12} />
                Auto-submit
              </button>
              <span className="text-xs text-muted-foreground">
                {autoSubmit
                  ? `The bot will submit ${PLATFORM_LABELS[platform]} applications for you.`
                  : `The bot fills the ${PLATFORM_LABELS[platform]} form and stops at review for you to submit.`}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-background p-2 shadow-sm md:grid-cols-[1fr_1fr_auto]">
              <div>
                <label htmlFor="job-title-keyword" className="sr-only">
                  Job title
                </label>
                <JobTitleCombobox
                  id="job-title-keyword"
                  value={term}
                  onChange={setTerm}
                  defaults={titleDefaults}
                  placeholder="Job title or tech, e.g. react, python"
                  inputClassName="input-base h-11 w-full pl-9 text-sm"
                  disabled={isRunning}
                />
              </div>
              <div>
                <label htmlFor="search-location" className="sr-only">
                  Location
                </label>
                <LocationCombobox
                  id="search-location"
                  value={location}
                  onChange={setLocation}
                  placeholder="City, country or region"
                  inputClassName="input-base h-11 w-full pl-9 text-sm"
                  disabled={isRunning}
                />
              </div>
              {!isRunning && !applicationBusy && !autoRunning ? (
                <button
                  onClick={handleApply}
                  disabled={
                    !term.trim() || submitting || applicationBusy || matching || clearingJobs
                  }
                  className="btn-primary glow-primary h-11 justify-center px-6 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : autoEnabled ? (
                    <Rocket size={16} />
                  ) : (
                    <Search size={16} />
                  )}
                  {autoEnabled ? 'Apply to best matches' : 'Find jobs'}
                </button>
              ) : (
                <button onClick={handleStop} className="btn-danger h-11 justify-center px-6">
                  <Square size={14} />
                  Stop
                </button>
              )}
            </div>

            {/* Quick picks from preferences */}
            {searchPrefs &&
              ((searchPrefs.titles?.length ?? 0) > 1 ||
                (searchPrefs.locations?.length ?? 0) > 1) && (
                <div className="mt-3 space-y-1.5">
                  <QuickPicks
                    label="Your titles"
                    values={searchPrefs.titles ?? []}
                    active={term}
                    onPick={setTerm}
                    disabled={isRunning}
                  />
                  <QuickPicks
                    label="Your locations"
                    values={searchPrefs.locations ?? []}
                    active={location}
                    onPick={setLocation}
                    disabled={isRunning}
                  />
                </div>
              )}

            {/* Filters */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <FilterSelect
                label="Job type"
                value={jobType}
                onChange={setJobType}
                options={JOB_TYPE_OPTIONS}
                disabled={isRunning}
              />
              <FilterSelect
                label="Posted"
                value={datePosted}
                onChange={setDatePosted}
                options={DATE_POSTED_OPTIONS}
                disabled={isRunning}
              />
              <label className="flex h-8 items-center gap-2 rounded-full border border-border bg-background pl-3 pr-1 text-xs text-muted-foreground">
                Jobs
                <input
                  id="max-applications"
                  type="number"
                  min={1}
                  max={DAILY_APPLICATION_LIMIT}
                  step={1}
                  value={maxApplicationsInput}
                  placeholder={String(DEFAULT_MAX_APPLICATIONS)}
                  onChange={(e) => handleMaxApplicationsChange(e.target.value)}
                  className="h-6 w-14 rounded-full border-0 bg-muted px-2 text-center text-xs font-medium text-foreground focus:ring-2 focus:ring-primary/40"
                  disabled={isRunning}
                  title="Up to this many jobs are collected; failed attempts also count toward the limit."
                />
              </label>
              {isPaid && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPilot}
                  onClick={toggleAutoPilot}
                  disabled={isRunning || autoRunning}
                  title="Automatically match and apply to jobs scoring 55% or higher after the search finishes"
                  className="flex h-8 items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-3 text-xs font-medium text-primary disabled:opacity-60"
                >
                  <span
                    className={`relative h-4 w-7 rounded-full transition-colors ${autoPilot ? 'bg-primary' : 'bg-muted-foreground/30'}`}
                  >
                    <span
                      className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${autoPilot ? 'left-3.5' : 'left-0.5'}`}
                    />
                  </span>
                  <Rocket size={12} />
                  Auto-pilot
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAdvanced((value) => !value)}
                aria-expanded={showAdvanced}
                className="ml-auto flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <SlidersHorizontal size={13} />
                Advanced
                <ChevronDown
                  size={13}
                  className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {showAdvanced && (
              <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/40 p-3 sm:grid-cols-4 fade-in">
                <NumberField
                  label="Max pages"
                  value={maxPages}
                  onChange={setMaxPages}
                  min={1}
                  disabled={isRunning}
                />
                <NumberField
                  label="Jobs per page"
                  value={maxJobs}
                  onChange={setMaxJobs}
                  min={1}
                  max={100}
                  disabled={isRunning}
                />
                <NumberField
                  label="Experience (years)"
                  value={experienceYears}
                  onChange={setExperienceYears}
                  min={0}
                  step={0.5}
                  disabled={isRunning}
                />
                <NumberField
                  label="Delay per job (ms)"
                  value={delayMs}
                  onChange={setDelayMs}
                  min={800}
                  step={100}
                  disabled={isRunning}
                />
              </div>
            )}

            {/* Preferences in use */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
              {prefDetails.length > 0 ? (
                <>
                  <span className="mr-0.5">Using your preferences:</span>
                  {prefDetails.map((detail) => (
                    <span
                      key={detail}
                      className="rounded-full bg-muted px-2 py-0.5 text-foreground"
                    >
                      {detail}
                    </span>
                  ))}
                  <Link
                    href={EDIT_PREFERENCES_HREF}
                    className="ml-1 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <Pencil size={11} /> Edit
                  </Link>
                </>
              ) : (
                <Link
                  href={EDIT_PREFERENCES_HREF}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <SlidersHorizontal size={11} /> Set your job preferences to improve results
                </Link>
              )}
            </div>

            {isRunning && (
              <div
                className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-3"
                aria-live="polite"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    <Loader2 size={13} className="animate-spin text-primary" />
                    Collecting jobs from LinkedIn…
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {collectedSoFar} / {maxApplications}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(6, (collectedSoFar / Math.max(1, maxApplications)) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {error && <Alert tone="danger">{error}</Alert>}
            {!error && runState.status === 'error' && runState.error && (
              <Alert tone="danger">Extension error: {runState.error}</Alert>
            )}
            {!error && applicationNotice && <Alert tone="success">{applicationNotice}</Alert>}
          </div>
        </>
      )}

      {applicationJob && (
        <ApplyActivityView
          job={applicationJob}
          events={applicationEvents}
          busy={applicationBusy}
          onDismiss={dismissApplication}
          onStop={stopApplication}
        />
      )}

      {/* Results */}
      {jobs.length > 0 ? (
        <div className="border-t border-border">
          <div className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
            <h3 className="text-sm font-semibold text-foreground">Collected jobs</h3>
            <div className="flex rounded-lg bg-muted p-0.5" role="tablist" aria-label="Filter jobs">
              {LIST_FILTERS.map((filter) => {
                const count = countFor(filter.key);
                const selected = listFilter === filter.key;
                return (
                  <button
                    key={filter.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setListFilter(filter.key)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {filter.label}
                    <span
                      className={`rounded-full px-1.5 text-2xs tabular-nums ${
                        selected
                          ? 'bg-primary/15 text-primary'
                          : 'bg-background text-muted-foreground'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {!isRunning && (
                <button
                  onClick={() => void handleMatch()}
                  disabled={matching || applicationBusy || clearingJobs || autoRunning}
                  className={`${stage === 1 ? 'btn-primary glow-primary' : 'btn-ghost'} px-3 py-1.5 text-xs disabled:opacity-50`}
                  title={
                    scoredCount
                      ? 'Score the jobs against your resume again'
                      : 'Score the jobs against your resume'
                  }
                >
                  {matching ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Sparkles size={13} />
                  )}
                  {scoredCount ? 'Re-match' : 'Match with resume'}
                </button>
              )}
              <button
                onClick={handleDownload}
                className="btn-ghost p-2 text-xs"
                title="Download collected jobs as JSON"
                aria-label="Download collected jobs"
              >
                <Download size={14} />
              </button>
              <button
                type="button"
                onClick={handleClearJobs}
                disabled={
                  clearingJobs || matching || submitting || Boolean(applyingJobId) || autoRunning
                }
                className="btn-ghost p-2 text-xs text-danger disabled:opacity-50"
                title="Clear collected jobs and match scores"
                aria-label="Clear collected jobs"
              >
                {clearingJobs ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Trash2 size={14} />
                )}
              </button>
            </div>
          </div>

          {visibleJobs.length === 0 ? (
            <p className="border-t border-border px-5 py-6 text-center text-xs text-muted-foreground sm:px-6">
              {listFilter === 'best' ? 'No jobs scored 70% or higher yet.' : 'No applications yet.'}
            </p>
          ) : (
            <ul className="max-h-[480px] space-y-2 overflow-y-auto scrollbar-thin border-t border-border bg-muted/30 p-3 sm:p-4">
              {visibleJobs.map((job) => {
                const score = job.match?.score ?? null;
                const status = job.application_status as string | undefined;
                const failure =
                  typeof job.application_error === 'string' ? job.application_error : '';
                // An 'error' status is either a real failure (retry) or a clean hand-back for the
                // user to finish on the job site (open it) — show them very differently.
                const manualHandback = status === 'error' && isManualHandback(failure);
                const failed = status === 'error' && !manualHandback;
                // Both kinds of 'error' can be retried (a hand-back offers Open *and* Retry).
                const retryable = status === 'error';
                const strong = score != null && score >= 70;
                const applyDisabled =
                  autoRunning ||
                  clearingJobs ||
                  isRunning ||
                  matching ||
                  applicationBusy ||
                  Boolean(applyingJobId) ||
                  !job.url ||
                  score == null ||
                  (Boolean(status) && !retryable) ||
                  (retryable ? quotaReached : applyLimitReached);
                return (
                  <li
                    key={job.job_id}
                    className={`group flex items-center gap-4 rounded-xl border bg-card p-3 transition-shadow hover:shadow-md sm:p-4 ${
                      strong && !status ? 'border-success/30' : 'border-border'
                    }`}
                  >
                    <ScoreRing score={score} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p
                          className="truncate text-sm font-semibold text-foreground"
                          title={job.title}
                        >
                          {job.title || 'Untitled job'}
                        </p>
                        {job.url && (
                          <a
                            href={job.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-shrink-0 text-muted-foreground opacity-60 transition-opacity hover:text-info group-hover:opacity-100"
                            title="Open on LinkedIn"
                            aria-label={`Open ${job.title || 'job'} on LinkedIn`}
                          >
                            <ExternalLink size={13} />
                          </a>
                        )}
                      </div>
                      <p className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
                        <Building2 size={12} className="flex-shrink-0" />
                        <span className="truncate">{job.company || 'Company not listed'}</span>
                        {job.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <MapPin size={12} className="flex-shrink-0" />
                            <span className="truncate">{job.location}</span>
                          </>
                        )}
                      </p>
                      <MatchLabel
                        score={score}
                        status={job.match?.status}
                        prev={prevScores[job.job_id]}
                      />
                      {failed && (
                        <p
                          className="mt-1 flex min-w-0 items-center gap-1 text-2xs text-danger"
                          title={failure || undefined}
                        >
                          <AlertCircle size={11} className="flex-shrink-0" />
                          <span className="truncate">
                            Apply failed{failure ? `: ${failure}` : ''}
                          </span>
                        </p>
                      )}
                      {manualHandback && (
                        <p
                          className="mt-1 flex min-w-0 items-center gap-1 text-2xs text-warning"
                          title={failure || undefined}
                        >
                          <Hand size={11} className="flex-shrink-0" />
                          <span className="truncate">
                            {failure || 'Finish this one on the job site yourself.'}
                          </span>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-shrink-0 flex-col items-end gap-1.5">
                      {failed ? (
                        <button
                          type="button"
                          onClick={() => requestApplyJob(job)}
                          disabled={applyDisabled}
                          title={
                            quotaReached && 'usage' in subscription
                              ? limitReachedMessage(subscription.usage)
                              : 'Try applying to this job again'
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2 text-xs font-semibold text-danger transition-colors hover:bg-danger/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {applyingJobId === job.job_id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <RotateCcw size={13} />
                          )}
                          Retry
                        </button>
                      ) : manualHandback ? (
                        <div className="flex items-center gap-2">
                          <a
                            href={job.url || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open this job to finish applying yourself"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs font-semibold text-warning transition-colors hover:bg-warning/10"
                          >
                            <ExternalLink size={13} />
                            Open
                          </a>
                          <button
                            type="button"
                            onClick={() => requestApplyJob(job)}
                            disabled={applyDisabled}
                            title={
                              quotaReached && 'usage' in subscription
                                ? limitReachedMessage(subscription.usage)
                                : 'Let the bot try this job again'
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {applyingJobId === job.job_id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <RotateCcw size={13} />
                            )}
                            Retry
                          </button>
                        </div>
                      ) : status ? (
                        <JobStatusBadge status={status} />
                      ) : (
                        <button
                          type="button"
                          onClick={() => requestApplyJob(job)}
                          disabled={applyDisabled}
                          title={
                            score == null
                              ? 'Run Match with resume first'
                              : applyLimitReached
                                ? quotaReached && 'usage' in subscription
                                  ? limitReachedMessage(subscription.usage)
                                  : 'Batch attempt limit reached'
                                : undefined
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            strong
                              ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                              : 'border border-border bg-background text-foreground hover:border-primary/50 hover:text-primary'
                          }`}
                        >
                          {applyingJobId === job.job_id ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Send size={13} />
                          )}
                          Apply
                        </button>
                      )}
                      <TailorResumeButton
                        tailoredUrl={tailoredUrls[job.job_id]}
                        tailoring={tailoringJobId === job.job_id}
                        disabled={Boolean(tailoringJobId)}
                        limitReached={tailorReached}
                        remaining={
                          'usage' in subscription
                            ? subscription.usage.remaining?.tailor_resumes
                            : undefined
                        }
                        limitTitle={
                          'usage' in subscription
                            ? tailorLimitReachedMessage(subscription.usage)
                            : undefined
                        }
                        onTailor={() => handleTailor(job)}
                        onUpgrade={() => setPaywallReason('tailor your resume')}
                      />
                      {tailoredResumeIds[job.job_id] != null && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleMatchWithTailored(tailoredResumeIds[job.job_id])
                          }
                          disabled={matching || isRunning || applicationBusy || autoRunning}
                          title="Re-score every collected job against this tailored resume"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-2xs font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {rematchResumeId === tailoredResumeIds[job.job_id] ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Sparkles size={12} />
                          )}
                          {rematchResumeId === tailoredResumeIds[job.job_id]
                            ? 'Matching…'
                            : 'Match all jobs with new resume'}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        !isRunning && (
          <div className="flex items-center gap-3 border-t border-border px-5 py-4 text-xs text-muted-foreground sm:px-6">
            <Inbox size={16} className="flex-shrink-0" />
            No jobs yet. Search above and the extension will collect matching LinkedIn jobs here.
          </div>
        )
      )}

      <SubscribeDialog
        open={Boolean(paywallReason)}
        reason={paywallReason}
        onClose={() => setPaywallReason('')}
      />
      <DailyLimitDialog notice={dailyLimitNotice} onClose={() => setDailyLimitNotice(null)} />
      <LowMatchDialog confirm={lowMatchConfirm} onAnswer={confirmLowMatch} />
      <TailorConsentDialog
        open={tailorConsent}
        jobCount={jobs.filter((job) => job.url && !job.application_status).length}
        onAnswer={confirmTailorConsent}
      />
      <AutoOffDialog
        open={autoOffWarn}
        mode={!autoEnabled ? 'apply' : 'submit'}
        isPaid={isPaid}
        platform={platform}
        canEnable={isPaid && supportsAutoApply(platform)}
        onEnable={() => confirmAutoOff('enable')}
        onProceed={() => confirmAutoOff('proceed')}
        onUpgrade={() => {
          setAutoOffWarn(false);
          setPaywallReason('auto-apply to jobs');
        }}
        onClose={() => setAutoOffWarn(false)}
      />
    </section>
  );
}

type LowMatchConfirm =
  // Auto-pilot reached the jobs under the low-match score; `count` are left.
  | { kind: 'auto'; count: number }
  // The user clicked Apply or Retry on a job under the low-match score.
  | { kind: 'job'; job: CollectedJob };

function LowMatchDialog({
  confirm,
  onAnswer,
}: {
  confirm: LowMatchConfirm | null;
  onAnswer: (apply: boolean) => void;
}) {
  const title =
    confirm?.kind === 'auto'
      ? `${confirm.count} job${confirm.count === 1 ? '' : 's'} match under ${LOW_MATCH_SCORE}%`
      : `This job matches under ${LOW_MATCH_SCORE}%`;
  const body =
    confirm?.kind === 'job'
      ? `${confirm.job.title || 'This job'}${confirm.job.company ? ` at ${confirm.job.company}` : ''} scored ${confirm.job.match?.score}% against your resume. Do you still want to apply?`
      : `All jobs scoring ${LOW_MATCH_SCORE}% or more are done. The rest barely match your resume. Do you want auto-pilot to apply to them too?`;
  return (
    // Closing the dialog any other way counts as No.
    <Dialog open={Boolean(confirm)} onClose={() => onAnswer(false)} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={() => onAnswer(false)}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <AlertCircle size={26} className="mb-4 text-warning" />
          <DialogTitle className="text-lg font-semibold text-foreground">{title}</DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">{body}</p>
          <div className="mt-5 flex gap-2">
            <button
              onClick={() => onAnswer(false)}
              className="btn-ghost flex-1 justify-center py-2.5"
            >
              {confirm?.kind === 'auto' ? 'No, stop here' : 'No'}
            </button>
            <button
              onClick={() => onAnswer(true)}
              className="btn-primary flex-1 justify-center py-2.5"
            >
              Yes, apply
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

// Auto-pilot's one-time "apply with a tailored resume?" prompt. Asked once at the start of the
// apply phase: one resume is generated and reused on every job, so generation needs the user's OK
// only once — never per job.
function TailorConsentDialog({
  open,
  jobCount,
  onAnswer,
}: {
  open: boolean;
  jobCount: number;
  onAnswer: (allow: boolean) => void;
}) {
  const count = jobCount || 1;
  return (
    // Closing the dialog any other way counts as No — apply with the base resume.
    <Dialog open={open} onClose={() => onAnswer(false)} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={() => onAnswer(false)}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <FileText size={26} className="mb-4 text-primary" />
          <DialogTitle className="text-lg font-semibold text-foreground">
            Apply with a tailored resume?
          </DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">
            Auto-pilot will generate <span className="font-medium text-foreground">one</span>{' '}
            tailored resume and use it to apply to all {count} job{count === 1 ? '' : 's'}, instead
            of your base resume. It uses a single tailored-resume credit from your monthly plan.
            You&apos;re asked only once — this choice covers the whole run.
          </p>
          <div className="mt-5 flex gap-2">
            <button
              onClick={() => onAnswer(false)}
              className="btn-ghost flex-1 justify-center py-2.5"
            >
              No, use base resume
            </button>
            <button
              onClick={() => onAnswer(true)}
              className="btn-primary flex-1 justify-center py-2.5"
            >
              Yes, tailor once
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

// One warning dialog, shown before a run when some automation is off. In 'apply' mode auto-apply
// is off (the run only finds and lists jobs) — the body adapts to the reason: an unsupported board,
// a free plan, or the auto-pilot toggle simply off. In 'submit' mode auto-apply is on but
// auto-submit is off, so the bot fills each form and stops at review for the user to submit.
function AutoOffDialog({
  open,
  mode,
  isPaid,
  platform,
  canEnable,
  onEnable,
  onProceed,
  onUpgrade,
  onClose,
}: {
  open: boolean;
  mode: 'apply' | 'submit';
  isPaid: boolean;
  platform: JobPlatform;
  canEnable: boolean;
  onEnable: () => void;
  onProceed: () => void;
  onUpgrade: () => void;
  onClose: () => void;
}) {
  const boardUnsupported = !supportsAutoApply(platform);
  const title = mode === 'submit' ? 'Auto-submit is off' : 'Auto-apply is off';
  const body =
    mode === 'submit'
      ? `Auto-submit is off, so the bot will fill each ${PLATFORM_LABELS[platform]} form and stop at the review step for you to submit yourself. Turn it on to let the bot submit applications for you.`
      : boardUnsupported
        ? `Auto-apply isn't supported on ${PLATFORM_LABELS[platform]} yet, so this run will only find and list jobs for you to review and apply to yourself. Switch to LinkedIn to apply automatically.`
        : !isPaid
          ? `Auto-apply is a paid feature, so this run will only find and list jobs — it won't apply for you. Upgrade to let auto-pilot score matches and apply automatically.`
          : `Auto-pilot is off, so this run will only find and list jobs — it won't apply for you. Turn it on to automatically apply to jobs scoring 55% or higher.`;
  const proceedLabel = mode === 'submit' ? 'Keep it off' : 'Just find jobs';
  return (
    // Closing the dialog any other way leaves the toggles as they are and does not start a run.
    <Dialog open={open} onClose={onClose} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={onClose}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <AlertTriangle size={26} className="mb-4 text-warning" />
          <DialogTitle className="text-lg font-semibold text-foreground">{title}</DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">{body}</p>
          <div className="mt-6 flex flex-col gap-2">
            {mode === 'submit' ? (
              <button
                onClick={onEnable}
                className="btn-primary w-full justify-center gap-2 whitespace-nowrap py-2.5"
              >
                <Send size={15} />
                Turn on auto-submit
              </button>
            ) : canEnable ? (
              <button
                onClick={onEnable}
                className="btn-primary w-full justify-center gap-2 whitespace-nowrap py-2.5"
              >
                <Rocket size={15} />
                Turn on auto-apply
              </button>
            ) : !isPaid ? (
              <button
                onClick={onUpgrade}
                className="btn-primary w-full justify-center whitespace-nowrap py-2.5"
              >
                Upgrade
              </button>
            ) : null}
            <button
              onClick={onProceed}
              className="btn-ghost w-full justify-center whitespace-nowrap py-2.5"
            >
              {proceedLabel}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

type DailyLimitNotice =
  // The "Jobs" number was over the limit and was set to it.
  | { kind: 'capped' }
  // Fewer applications than asked are left today; the run was set to these.
  | { kind: 'left'; left: number }
  // Today's applications reached the limit.
  | { kind: 'reached'; resetsAt?: string };

/** Applications still allowed today under the daily limit. */
function dailyApplicationsLeft(usage: SubscriptionUsage) {
  return Math.max(0, DAILY_APPLICATION_LIMIT - (usage.used?.day ?? 0));
}

function dailyLimitText(notice: DailyLimitNotice) {
  if (notice.kind === 'reached') {
    return {
      title: 'Daily limit reached',
      body: `You have applied to ${DAILY_APPLICATION_LIMIT} jobs today, the most allowed in one day. You can apply again after ${formatResetAt(notice.resetsAt)}.`,
    };
  }
  if (notice.kind === 'left') {
    return {
      title: `${notice.left} application${notice.left === 1 ? '' : 's'} left today`,
      body: `You can apply to at most ${DAILY_APPLICATION_LIMIT} jobs in one day, so this run applies to ${notice.left}.`,
    };
  }
  return {
    title: `Daily limit is ${DAILY_APPLICATION_LIMIT} jobs`,
    body: `You can apply to at most ${DAILY_APPLICATION_LIMIT} jobs in one day, so the number of jobs is set to ${DAILY_APPLICATION_LIMIT}.`,
  };
}

function DailyLimitDialog({
  notice,
  onClose,
}: {
  notice: DailyLimitNotice | null;
  onClose: () => void;
}) {
  const text = notice ? dailyLimitText(notice) : null;
  return (
    <Dialog open={Boolean(notice)} onClose={onClose} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={onClose}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <AlertCircle size={26} className="mb-4 text-primary" />
          <DialogTitle className="text-lg font-semibold text-foreground">{text?.title}</DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">{text?.body}</p>
          <button onClick={onClose} className="btn-primary mt-5 w-full justify-center py-2.5">
            OK
          </button>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

const EDIT_PREFERENCES_HREF = '/onboarding?new=1&step=preferences';

const STEPS = [
  { title: 'Find jobs', hint: 'Search the job board' },
  { title: 'Match', hint: 'Score against your resume' },
  { title: 'Apply', hint: 'One click per job' },
];

const AUTO_STEPS = [
  { title: 'Find jobs', hint: 'Search the job board' },
  { title: 'Match', hint: 'Automatic resume scoring' },
  { title: 'Apply', hint: 'Automatic for 55%+ matches' },
];

function Stepper({
  stage,
  running,
  steps,
}: {
  stage: number;
  running: boolean;
  steps: typeof STEPS;
}) {
  return (
    <ol className="grid grid-cols-3 gap-2 px-5 py-4 sm:px-6" aria-label="Progress">
      {steps.map((step, index) => {
        const done = index < stage;
        const active = index === stage;
        return (
          <li
            key={step.title}
            className="flex items-center gap-2.5 min-w-0"
            aria-current={active ? 'step' : undefined}
          >
            <span
              className={`relative flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                done
                  ? 'bg-success text-white'
                  : active
                    ? 'bg-primary text-primary-foreground ring-4 ring-primary/15'
                    : 'bg-muted text-muted-foreground'
              }`}
            >
              {done ? (
                <Check size={14} strokeWidth={3} />
              ) : active && running ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                index + 1
              )}
            </span>
            <div className="min-w-0">
              <p
                className={`truncate text-xs font-semibold ${active || done ? 'text-foreground' : 'text-muted-foreground'}`}
              >
                {step.title}
              </p>
              <p className="hidden truncate text-2xs text-muted-foreground sm:block">{step.hint}</p>
            </div>
            {index < steps.length - 1 && (
              <span
                className={`ml-auto hidden h-px flex-1 md:block ${done ? 'bg-success' : 'bg-border'}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function RunStatus({
  runState,
  jobsCount,
  appliedCount,
}: {
  runState: RunState;
  jobsCount: number;
  appliedCount: number;
}) {
  const running = runState.status === 'starting' || runState.status === 'running';
  const tone =
    runState.status === 'error'
      ? 'border-danger/25 bg-danger/10 text-danger'
      : running
        ? 'border-primary/25 bg-primary/10 text-primary'
        : jobsCount
          ? 'border-success/25 bg-success/10 text-success'
          : 'border-border bg-muted text-muted-foreground';
  const label =
    runState.status === 'error'
      ? 'Needs attention'
      : running
        ? 'Collecting…'
        : jobsCount
          ? `${jobsCount} jobs · ${appliedCount} applied`
          : 'Ready';
  return (
    <span
      className={`inline-flex items-center gap-1.5 self-start rounded-full border px-3 py-1 text-xs font-medium sm:self-auto ${tone}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${running ? 'animate-pulse' : ''}`} />
      {label}
    </span>
  );
}

function QuickPicks({
  label,
  values,
  active,
  onPick,
  disabled,
}: {
  label: string;
  values: string[];
  active: string;
  onPick: (value: string) => void;
  disabled?: boolean;
}) {
  if (values.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-2xs text-muted-foreground">{label}:</span>
      {values.map((value) => {
        const selected = value.toLowerCase() === active.trim().toLowerCase();
        return (
          <button
            key={value}
            type="button"
            onClick={() => onPick(value)}
            disabled={disabled}
            aria-pressed={selected}
            className={`rounded-full border px-2.5 py-0.5 text-2xs transition-colors disabled:opacity-60 ${
              selected
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-background text-foreground hover:border-primary/40 hover:text-primary'
            }`}
          >
            {value}
          </button>
        );
      })}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <label className="flex h-8 items-center gap-1.5 rounded-full border border-border bg-background pl-3 pr-1 text-xs text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="h-6 cursor-pointer rounded-full border-0 bg-muted py-0 pl-2 pr-7 text-xs font-medium text-foreground focus:ring-2 focus:ring-primary/40"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <label className="text-2xs font-medium text-muted-foreground">
      {label}
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        className="input-base mt-1 w-full text-xs"
      />
    </label>
  );
}

function Alert({ tone, children }: { tone: 'danger' | 'success'; children: React.ReactNode }) {
  const styles =
    tone === 'danger'
      ? 'border-danger/25 bg-danger/10 text-danger'
      : 'border-success/25 bg-success/10 text-success';
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${styles}`}
    >
      {tone === 'danger' ? (
        <AlertCircle size={14} className="mt-px flex-shrink-0" />
      ) : (
        <CheckCircle2 size={14} className="mt-px flex-shrink-0" />
      )}
      <span>{children}</span>
    </div>
  );
}

const MATCH_LABELS: Record<string, string> = {
  strong_match: 'Strong match',
  possible_match: 'Possible match',
  not_suitable: 'Not suitable',
  needs_review: 'Needs review',
};

type ListFilter = 'all' | 'best' | 'applied';

const LIST_FILTERS: { key: ListFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'best', label: 'Best matches' },
  { key: 'applied', label: 'Applied' },
];

function scoreTone(score: number) {
  if (score >= 70)
    return { ring: 'text-success', pill: 'border-success/25 bg-success/10 text-success' };
  if (score >= 55)
    return { ring: 'text-warning', pill: 'border-warning/25 bg-warning/10 text-warning' };
  return { ring: 'text-danger', pill: 'border-danger/25 bg-danger/10 text-danger' };
}

function ScoreRing({ score }: { score: number | null }) {
  const size = 48;
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  if (score == null) {
    return (
      <div
        className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full border-2 border-dashed border-border text-2xs text-muted-foreground"
        title="Not matched yet"
      >
        —
      </div>
    );
  }
  const value = Math.max(0, Math.min(100, score));
  return (
    <div
      className={`relative h-12 w-12 flex-shrink-0 ${scoreTone(value).ring}`}
      title={`${value}% match`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.15}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-xs font-bold tabular-nums text-foreground">
        {value}
        <span className="text-[9px] font-medium text-muted-foreground">%</span>
      </span>
    </div>
  );
}

function MatchLabel({
  score,
  status,
  prev,
}: {
  score: number | null;
  status?: string;
  prev?: number;
}) {
  if (score == null) {
    return (
      <p className="mt-1.5 text-2xs text-muted-foreground">
        Not matched yet — run Match with resume
      </p>
    );
  }
  const label =
    (status && MATCH_LABELS[status]) ||
    (score >= 70 ? 'Strong match' : score >= 55 ? 'Possible match' : 'Weak match');
  // After re-scoring against a tailored resume, show how the score moved (it can go down).
  const delta = typeof prev === 'number' && prev !== score ? score - prev : null;
  return (
    <span className="mt-1.5 inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-medium ${scoreTone(score).pill}`}
      >
        {label}
      </span>
      {delta != null && (
        <span
          className={`inline-flex items-center gap-0.5 text-2xs font-semibold tabular-nums ${
            delta > 0 ? 'text-success' : 'text-danger'
          }`}
          title="Score with the new tailored resume vs. before"
        >
          {prev} → {score}
          {delta > 0 ? ' ▲' : ' ▼'}
        </span>
      )}
    </span>
  );
}

function JobStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; style: string; icon: React.ReactNode }> = {
    submitted: {
      label: 'Applied',
      style: 'border-success/25 bg-success/10 text-success',
      icon: <CheckCircle2 size={13} />,
    },
    error: {
      label: 'Failed',
      style: 'border-danger/25 bg-danger/10 text-danger',
      icon: <AlertCircle size={13} />,
    },
    paused: {
      label: 'Paused · your turn',
      style: 'border-warning/25 bg-warning/10 text-warning',
      icon: <Hand size={13} />,
    },
    manual: {
      label: 'Finishing on LinkedIn',
      style: 'border-info/25 bg-info/10 text-info',
      icon: <Hand size={13} />,
    },
    needs_answers: {
      label: 'Needs answers',
      style: 'border-warning/25 bg-warning/10 text-warning',
      icon: <AlertCircle size={13} />,
    },
  };
  const badge = map[status] ?? {
    label: 'Applying…',
    style: 'border-primary/25 bg-primary/10 text-primary',
    icon: <Loader2 size={13} className="animate-spin" />,
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${badge.style}`}
    >
      {badge.icon}
      {badge.label}
    </span>
  );
}
