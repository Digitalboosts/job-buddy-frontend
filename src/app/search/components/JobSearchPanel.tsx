'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Globe,
  Inbox,
  Loader2,
  MapPin,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  ApiError,
  getAppliedJobs,
  getToken,
  matchJobs,
  searchJobs,
  tailorResume,
  tailoredResumeIdOf,
  JOBPILOT_API_BASE_URL,
  type JobSalary,
  type JobSearchResponse,
  type MatchableJob,
  type SearchedJob,
  type TailorResumeJob,
} from '@/lib/api';
import { useActiveResume, useResumeProfiles } from '@/lib/roleProfiles';
import { loadSearchPreferences } from '@/lib/searchPreferences';
import {
  isSubscriptionRequiredError,
  limitReachedMessage,
  refreshSubscription,
  useSubscription,
  tailorLimitReached,
  tailorLimitReachedMessage,
} from '@/lib/subscription';
import { APPLIED_JOBS_UPDATED_EVENT, syncSubmittedJobs } from '@/lib/appliedJobsSync';
import { buildApplicationProfile } from '@/lib/applicationProfile';
import {
  clearApplicationState,
  getExtensionState,
  isExtensionConfigured,
  pingExtension,
  platformFromUrl,
  startJobApplication,
  type ApplicationBackendContext,
  type ApplicationStatus,
  type CollectedJob,
} from '@/lib/extensionBridge';
import SubscribeDialog from '@/components/SubscribeDialog';
import TailorResumeButton from '@/components/TailorResumeButton';
import ApplyActivityView, {
  appendApplyEvent,
  type ApplyActivityJob,
  type ApplyEvent,
} from '@/components/ApplyActivityView';
import JobTitleCombobox from '@/components/ui/JobTitleCombobox';
import { Skeleton } from '@/components/ui/LoadingSkeleton';

// The backend wants a 2-letter country code (default 'in'). A short, useful list of markets.
const COUNTRY_OPTIONS = [
  { code: 'in', label: 'India' },
  { code: 'us', label: 'United States' },
  { code: 'gb', label: 'United Kingdom' },
  { code: 'ca', label: 'Canada' },
  { code: 'ae', label: 'United Arab Emirates' },
  { code: 'sg', label: 'Singapore' },
  { code: 'au', label: 'Australia' },
  { code: 'de', label: 'Germany' },
  { code: 'nl', label: 'Netherlands' },
  { code: 'ie', label: 'Ireland' },
  { code: 'fr', label: 'France' },
  { code: 'sa', label: 'Saudi Arabia' },
  { code: 'jp', label: 'Japan' },
];

const PAGE_SIZE_OPTIONS = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

// Short labels for the Apply button while the extension drives the form.
const APPLY_STATUS_LABELS: Record<ApplicationStatus, string> = {
  idle: 'Apply',
  opening: 'Opening…',
  filling: 'Filling…',
  needs_answers: 'Answering…',
  submitting: 'Submitting…',
  paused: 'Paused',
  manual: 'Finish in tab',
  submitted: 'Applied',
  error: 'Retry',
};

interface ActiveQuery {
  role: string;
  city: string;
  country: string;
}

// The last search's results are kept in localStorage so reopening the page shows the list
// instantly, without re-calling the search API every time. The user refreshes with "Find jobs".
const SEARCH_CACHE_KEY = 'jobbuddy_search_cache';
// Remembers whether the user left Auto-pilot (search → match → apply in one press) on.
const AUTO_PILOT_KEY = 'jobbuddy_search_autopilot';

interface SearchCache {
  data: JobSearchResponse;
  activeQuery: ActiveQuery | null;
  pageSize: number;
  savedAt: number;
}

function loadSearchCache(): SearchCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SEARCH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SearchCache;
    if (!parsed?.data || !Array.isArray(parsed.data.jobs)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSearchCache(cache: SearchCache) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEARCH_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // A convenience cache, not critical — ignore quota/serialization failures.
  }
}

export default function JobSearchPanel() {
  const { activeId: profileId } = useResumeProfiles();
  // The active resume feeds the apply form; search preferences enrich the backend answer context.
  const resume = useActiveResume();
  const searchPrefs = useMemo(() => loadSearchPreferences(), []);

  const [role, setRole] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('in');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const [data, setData] = useState<JobSearchResponse | null>(null);
  const [activeQuery, setActiveQuery] = useState<ActiveQuery | null>(null);
  // When the list came from localStorage (not a fresh fetch), show when it was last searched.
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [matching, setMatching] = useState(false);
  // Which job's apply is being started, the live extension status, and whether an application is
  // still in flight — the Apply flow mirrors the dashboard: the extension drives the form.
  const [applyingId, setApplyingId] = useState('');
  const [applicationStatus, setApplicationStatus] = useState<ApplicationStatus | ''>('');
  const [applicationBusy, setApplicationBusy] = useState(false);
  // The live activity panel: the job being applied to and the ordered log of what the extension
  // did, so the user can watch each step unfold instead of just a spinner.
  const [applicationJob, setApplicationJob] = useState<ApplyActivityJob | null>(null);
  const [applicationEvents, setApplicationEvents] = useState<ApplyEvent[]>([]);
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  // Poll the extension only while an application is running, and ignore polls from a previous
  // apply (stateRevision bumps each time a new one starts).
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stateRevision = useRef(0);
  // Auto-apply-all: a client-side queue that applies to each matched, unapplied job in turn, so the
  // user doesn't click Apply on every card. Kept in a ref so the apply-polling loop (a long-lived
  // closure) always reads the live queue; applyNextRef points at the latest queue-advance function.
  const autoApplyRef = useRef<{
    running: boolean;
    queue: SearchedJob[];
    done: number;
    total: number;
  }>({
    running: false,
    queue: [],
    done: 0,
    total: 0,
  });
  const applyNextRef = useRef<() => void>(() => {});
  const [autoApplyActive, setAutoApplyActive] = useState(false);
  const [autoApplyProgress, setAutoApplyProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  // Auto-pilot: when on, one press of "Find jobs" runs the whole chain — search, match every result
  // to the resume, then auto-apply to the matched jobs. Persisted so the choice sticks per browser.
  const [autoPilot, setAutoPilot] = useState(false);
  // Resume tailoring: which job is in-flight, and the ready PDF link per job (so a slow request's
  // result stays openable even if the browser blocked the auto-opened tab).
  const [tailoringId, setTailoringId] = useState('');
  const [tailoredUrls, setTailoredUrls] = useState<Record<string, string>>({});
  // Tailored resume id per job (for "Match all jobs with new resume") and the scores from before
  // the last such re-score, so the cards can show old → new.
  const [tailoredResumeIds, setTailoredResumeIds] = useState<Record<string, number>>({});
  const [prevScores, setPrevScores] = useState<Record<string, number>>({});
  const [rematchResumeId, setRematchResumeId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [paywallReason, setPaywallReason] = useState('');
  const subscription = useSubscription();
  const tailorReached = 'usage' in subscription && tailorLimitReached(subscription.usage);

  const titleDefaults = useMemo(() => loadSearchPreferences()?.titles ?? [], []);

  // Prefill the role and city from the saved search preferences for a one-click first search.
  useEffect(() => {
    const prefs = loadSearchPreferences();
    if (prefs?.titles?.[0]) setRole((current) => current || prefs.titles![0]);
    const firstLocation = prefs?.locations?.[0];
    // Preferences store LinkedIn location strings ("Bengaluru, Karnataka, India"); the search API
    // wants just the city, so take the part before the first comma.
    if (firstLocation) setCity((current) => current || firstLocation.split(',')[0].trim());
  }, []);

  // Restore the Auto-pilot preference after mount (localStorage is client-only).
  useEffect(() => {
    try {
      setAutoPilot(window.localStorage.getItem(AUTO_PILOT_KEY) === '1');
    } catch {
      // Private mode / blocked storage — fall back to Auto-pilot off.
    }
  }, []);

  const toggleAutoPilot = () => {
    setAutoPilot((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(AUTO_PILOT_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage failures; the toggle still works for this session.
      }
      return next;
    });
  };

  // Restore the last search from localStorage after mount (not during render, to avoid an SSR
  // hydration mismatch), so the list is on screen without re-calling the search API.
  useEffect(() => {
    const saved = loadSearchCache();
    if (!saved) return;
    setData(saved.data);
    setActiveQuery(saved.activeQuery);
    setRestoredAt(saved.savedAt ?? null);
    if (saved.pageSize) setPageSize(saved.pageSize);
    if (saved.activeQuery) {
      setRole(saved.activeQuery.role);
      setCity(saved.activeQuery.city);
      setCountry(saved.activeQuery.country);
    }
  }, []);

  // The applied set, read from the backend. Re-read whenever the extension records a new
  // submission (syncSubmittedJobs fires APPLIED_JOBS_UPDATED_EVENT) so a card flips to "Applied".
  const refreshApplied = useCallback(async () => {
    try {
      const response = await getAppliedJobs();
      const ids = new Set<string>();
      for (const [id, record] of Object.entries(response.applied ?? {})) {
        if (record.applied_status !== false) ids.add(String(record.job_id || id));
      }
      setAppliedIds(ids);
    } catch {
      // Non-fatal: without the seed, applied jobs simply aren't pre-marked.
    }
  }, []);

  useEffect(() => {
    void refreshApplied();
    const onUpdate = () => void refreshApplied();
    window.addEventListener(APPLIED_JOBS_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(APPLIED_JOBS_UPDATED_EVENT, onUpdate);
  }, [refreshApplied]);

  // Persist the current results (including match scores and the page shown) so the next open
  // restores them from localStorage instead of hitting the search API again.
  useEffect(() => {
    if (!data) return;
    // Keep the original search time when these results were only restored or re-scored; stamp a
    // fresh time only for a new fetch (runSearch clears restoredAt).
    saveSearchCache({ data, activeQuery, pageSize, savedAt: restoredAt ?? Date.now() });
  }, [data, activeQuery, pageSize, restoredAt]);

  const showError = (e: unknown, reason: string) => {
    if (isSubscriptionRequiredError(e)) {
      setError(
        e instanceof ApiError
          ? `${e.message}${e.usage ? ` ${limitReachedMessage(e.usage)}` : ''}`
          : 'Check your plan allowance.'
      );
      void refreshSubscription();
      setPaywallReason(reason);
      return;
    }
    setError(e instanceof Error ? e.message : `Could not ${reason}.`);
  };

  const runSearch = async (query: ActiveQuery, page: number): Promise<JobSearchResponse | null> => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const result = await searchJobs({
        role: query.role,
        city: query.city,
        country: query.country,
        page,
        page_size: pageSize,
      });
      setData(result);
      setActiveQuery(query);
      setRestoredAt(null);
      // New result set: tailored resumes and old → new comparisons from the last search no longer apply.
      setTailoredUrls({});
      setTailoredResumeIds({});
      setPrevScores({});
      return result;
    } catch (e) {
      showError(e, 'search jobs');
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Auto-pilot: one press runs the whole chain — search, score every result against the resume,
  // then auto-apply to the matched jobs, best match first. Each step reports progress in the notice
  // and hands its result straight to the next (no waiting on React state in between).
  const runAutoPilot = async (query: ActiveQuery) => {
    if (!isExtensionConfigured()) {
      setError(
        'Extension is not configured. Set NEXT_PUBLIC_LINKEDIN_EXTENSION_ID in .env and restart the dev server.'
      );
      return;
    }

    // 1) Search.
    const result = await runSearch(query, 1);
    if (!result) return; // search error already shown
    if (result.jobs.length === 0) {
      setNotice(
        'Auto-pilot: no jobs found for this search. Try a different role, city or country.'
      );
      return;
    }

    // 2) Match every result against the active resume.
    setMatching(true);
    setNotice(`Auto-pilot: matching ${result.jobs.length} jobs to your resume…`);
    let scoredJobs: SearchedJob[];
    try {
      const { jobs: matched } = await matchJobs(result.jobs as MatchableJob[], profileId);
      const byId = new Map(matched.map((job) => [String(job.job_id), job.match ?? null]));
      scoredJobs = result.jobs.map((job) => ({
        ...job,
        match: byId.has(job.job_id) ? byId.get(job.job_id)! : (job.match ?? null),
      }));
      setData((prev) => (prev ? { ...prev, jobs: scoredJobs } : prev));
      setPrevScores({});
    } catch (e) {
      showError(e, 'match jobs with your resume');
      return;
    } finally {
      setMatching(false);
    }

    // 3) Auto-apply to the matched, not-yet-applied jobs, best match first.
    const candidates = scoredJobs
      .filter((job) => job.url && job.match?.score != null && !appliedIds.has(job.job_id))
      .sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0));
    if (candidates.length === 0) {
      setNotice(
        'Auto-pilot: searched and matched, but no job scored high enough with a link to apply to.'
      );
      return;
    }
    setNotice(
      `Auto-pilot: applying to ${candidates.length} matched job${candidates.length > 1 ? 's' : ''}…`
    );
    await launchAutoApply(candidates);
  };

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmed = role.trim();
    if (!trimmed) {
      setError('Enter a job title or role to search.');
      return;
    }
    if (loading || matching || autoApplyActive) return;
    const query = { role: trimmed, city: city.trim(), country };
    if (autoPilot) void runAutoPilot(query);
    else void runSearch(query, 1);
  };

  const goToPage = (page: number) => {
    if (!activeQuery || loading || page < 1) return;
    if (data && page > data.total_pages) return;
    void runSearch(activeQuery, page);
  };

  const handleMatch = async () => {
    if (!data || data.jobs.length === 0 || matching) return;
    setMatching(true);
    setError('');
    try {
      const { jobs: matched } = await matchJobs(data.jobs as MatchableJob[], profileId);
      const byId = new Map(matched.map((job) => [String(job.job_id), job.match ?? null]));
      setData((prev) =>
        prev
          ? {
              ...prev,
              jobs: prev.jobs.map((job) => ({
                ...job,
                match: byId.has(job.job_id) ? byId.get(job.job_id)! : (job.match ?? null),
              })),
            }
          : prev
      );
      // A fresh match against the base resume replaces any "old → new" comparison.
      setPrevScores({});
      setNotice('Jobs scored against your resume.');
    } catch (e) {
      showError(e, 'match jobs with your resume');
    } finally {
      setMatching(false);
    }
  };

  // Re-score every result against a tailored resume. Scores can drop (the resume targets one job),
  // so we keep the previous scores for an old → new comparison on each card.
  const handleMatchWithTailored = async (resumeId: number) => {
    if (!data || data.jobs.length === 0 || matching) return;
    setMatching(true);
    setRematchResumeId(resumeId);
    setError('');
    try {
      const before: Record<string, number> = {};
      data.jobs.forEach((job) => {
        if (typeof job.match?.score === 'number') before[job.job_id] = job.match.score;
      });
      const { jobs: matched } = await matchJobs(data.jobs as MatchableJob[], undefined, resumeId);
      const byId = new Map(matched.map((job) => [String(job.job_id), job.match ?? null]));
      setData((prev) =>
        prev
          ? {
              ...prev,
              jobs: prev.jobs.map((job) => ({
                ...job,
                match: byId.has(job.job_id) ? byId.get(job.job_id)! : (job.match ?? null),
              })),
            }
          : prev
      );
      setPrevScores(before);
      setNotice('Jobs scored against the new tailored resume.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError('That tailored resume is no longer available — tailor again, then match.');
      } else if (e instanceof ApiError && e.status === 503) {
        setError('Matching is busy right now — give it a moment and try again.');
      } else {
        showError(e, 'match jobs with your resume');
      }
    } finally {
      setMatching(false);
      setRematchResumeId(null);
    }
  };

  // The backend context the extension uses to answer apply-form questions from the user's resume
  // and search preferences. Mirrors the dashboard's so the two apply flows behave the same.
  const buildApplicationBackend = (): ApplicationBackendContext => ({
    apiBaseUrl: JOBPILOT_API_BASE_URL,
    token: getToken() || '',
    answerEndpoint: '/application/answer/',
    resumeEndpoint: '/resume/',
    ...(profileId ? { profileId } : {}),
    preferences: {
      titles: searchPrefs?.titles?.length ? searchPrefs.titles : [role.trim()].filter(Boolean),
      locations: [city.trim(), ...(searchPrefs?.locations ?? [])].filter(Boolean),
      work_styles: searchPrefs?.workStyles ?? [],
      experience_level: searchPrefs?.experienceLevel ?? '',
      job_status: searchPrefs?.jobStatus ?? '',
      ...(searchPrefs?.salaryRange && searchPrefs.salaryRange !== 'Prefer not to share'
        ? { expected_salary: searchPrefs.salaryRange }
        : {}),
    },
  });

  // A search result is an external career-page posting; map it to the job shape the extension
  // applies to, picking the adapter from the posting URL.
  const toCollectedJob = (job: SearchedJob): CollectedJob => ({
    job_id: job.job_id,
    platform: platformFromUrl(job.url),
    title: job.title || '',
    company: job.company || '',
    location: job.location || '',
    url: job.url,
    collection_status: 'collected',
    description: job.description,
    match: job.match ?? null,
  });

  const stopApplyPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = null;
  };

  const pushEvent = (status: ApplicationStatus, detail?: string) => {
    setApplicationEvents((prev) => appendApplyEvent(prev, status, detail));
  };

  // Close the activity panel once the run is over (kept open while the extension is working).
  const dismissApplication = () => {
    if (applicationBusy) return;
    setApplicationJob(null);
    setApplicationEvents([]);
    setApplicationStatus('');
  };

  // While an application runs, mirror the extension's status and report confirmed submissions to
  // POST /jobs/applied/ (syncSubmittedJobs). Stop once the extension reaches a terminal state.
  const startApplyPolling = () => {
    stopApplyPolling();
    const revision = stateRevision.current;
    pollRef.current = setInterval(async () => {
      if (revision !== stateRevision.current) return;
      try {
        const state = await getExtensionState();
        if (revision !== stateRevision.current) return;
        const status = state.applicationState?.status ?? '';
        setApplicationStatus(status);
        if (status) {
          const questionCount = state.applicationState?.questions?.length ?? 0;
          pushEvent(
            status,
            status === 'needs_answers' && questionCount
              ? `${questionCount} question${questionCount > 1 ? 's' : ''}`
              : status === 'error'
                ? state.applicationState?.error
                : undefined
          );
        }
        void syncSubmittedJobs(state.jobs ?? [], state.applicationState).catch(() => undefined);
        // 'manual' means the bot handed the form back for the user to finish — treat it, like
        // 'submitted'/'error'/'idle', as the end of our watch.
        if (!['opening', 'filling', 'needs_answers', 'submitting', 'paused'].includes(status)) {
          stopApplyPolling();
          setApplicationBusy(false);
          setApplyingId('');
          const auto = autoApplyRef.current;
          if (auto.running) {
            // Auto-apply run: count this job as processed and move on to the next. Per-job notices
            // stay quiet so the run shows one combined summary at the end (errors don't stop it —
            // only a hit plan limit, handled in beginApply, does).
            auto.done += 1;
            setApplicationJob(null);
            setApplicationEvents([]);
            setApplicationStatus('');
            setAutoApplyProgress({ done: auto.done, total: auto.total });
            setTimeout(() => applyNextRef.current(), 1200);
          } else if (status === 'submitted') {
            setNotice('Application submitted through the extension.');
          } else if (status === 'manual') {
            setNotice('The form is open in the extension — finish the last steps there.');
          } else if (status === 'error') {
            setError(state.applicationState?.error || 'The apply bot could not finish this job.');
          }
        }
      } catch {
        // Extension reloads drop a poll; keep trying until the revision changes.
      }
    }, 2500);
  };

  useEffect(() => () => stopApplyPolling(), []);

  // Core apply: hand one job to the extension and start watching it. The caller guarantees no other
  // application is in flight (both the single-apply button and the auto-apply queue gate on that).
  // Returns true when the apply actually started.
  const beginApply = async (job: SearchedJob): Promise<boolean> => {
    if (!job.url || job.match?.score == null || appliedIds.has(job.job_id)) return false;

    if (!isExtensionConfigured()) {
      setError(
        'Extension is not configured. Set NEXT_PUBLIC_LINKEDIN_EXTENSION_ID in .env and restart the dev server.'
      );
      return false;
    }

    setApplyingId(job.job_id);
    try {
      const connected = await pingExtension();
      if (!connected) {
        throw new Error(
          'JobBuddy extension not found. Install or enable it in Chrome, then reload this tab.'
        );
      }
      const plan = await refreshSubscription();
      if ('usage' in plan && plan.usage.can_apply === 0) {
        setError(limitReachedMessage(plan.usage));
        setPaywallReason('apply to jobs');
        setApplyingId('');
        return false;
      }
      stateRevision.current++;
      await startJobApplication(
        toCollectedJob(job),
        buildApplicationProfile(resume),
        buildApplicationBackend(),
        1,
        // Let the bot submit on boards that support it; LinkedIn always submits.
        true,
        // If this job was tailored, upload that resume at the form's resume step.
        tailoredUrls[job.job_id]
      );
      setApplicationBusy(true);
      setApplicationStatus('opening');
      setApplicationJob({ title: job.title, company: job.company, url: job.url });
      setApplicationEvents([{ status: 'opening', at: Date.now() }]);
      startApplyPolling();
      return true;
    } catch (e) {
      showError(e, 'apply to jobs');
      setApplyingId('');
      return false;
    }
  };

  // Apply flow (same as the dashboard): the job must be matched first, then the extension opens
  // the posting and fills the form from the resume. No match score means no Apply yet.
  const handleApply = async (job: SearchedJob) => {
    if (applyingId || applicationBusy || autoApplyRef.current.running || appliedIds.has(job.job_id))
      return;
    if (job.match?.score == null) {
      setError('Match this job with your resume first, then apply.');
      return;
    }
    setError('');
    setNotice('');
    await beginApply(job);
  };

  // The matched, not-yet-applied jobs on screen, best match first — the pool Auto-apply works
  // through. Applying needs a match score (the form fills against a scored resume) and a URL.
  const autoApplyCandidates = useMemo(
    () =>
      (data?.jobs ?? [])
        .filter((job) => job.url && job.match?.score != null && !appliedIds.has(job.job_id))
        .sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0)),
    [data, appliedIds]
  );

  const finishAutoApply = (stoppedEarly = false) => {
    const { done, total } = autoApplyRef.current;
    autoApplyRef.current = { running: false, queue: [], done: 0, total: 0 };
    setAutoApplyActive(false);
    setAutoApplyProgress(null);
    if (!stoppedEarly && total > 0) {
      setNotice(`Auto-apply finished — processed ${done} of ${total} job${total > 1 ? 's' : ''}.`);
    }
  };

  // Abort an application that is in flight. Tears down our watch (bumping the revision so the
  // in-flight poll bails and can't advance the auto-apply queue), tells the extension to stop and
  // reset to idle, and ends any auto-apply run. Best-effort: the panel reflects the stop even if the
  // extension is slow or gone.
  const stopApplication = async () => {
    stateRevision.current++;
    stopApplyPolling();
    setApplicationBusy(false);
    setApplyingId('');
    if (autoApplyRef.current.running) finishAutoApply(true);
    setNotice('Application stopped.');
    try {
      await clearApplicationState();
    } catch {
      // The extension may be reloading or gone; the UI already shows the stop.
    }
  };

  // Apply to the next job in the queue; when it's empty, wrap up. The apply-polling loop calls this
  // (via applyNextRef) each time a job reaches a terminal state, so the batch runs hands-free.
  const applyNextInQueue = async () => {
    const run = autoApplyRef.current;
    if (!run.running) return;
    let job: SearchedJob | undefined;
    while (run.queue.length > 0) {
      const candidate = run.queue.shift()!;
      // Skip any that got applied (e.g. in another tab) since the queue was built.
      if (candidate.url && candidate.match?.score != null && !appliedIds.has(candidate.job_id)) {
        job = candidate;
        break;
      }
    }
    if (!job) {
      finishAutoApply();
      return;
    }
    const started = await beginApply(job);
    // Could not start (plan limit hit, or extension gone) — stop the run; the reason is already shown.
    if (!started) finishAutoApply(true);
  };

  // Keep applyNextRef pointing at the latest closure so the polling loop always advances the queue
  // using current state (applied set, tailored resumes).
  useEffect(() => {
    applyNextRef.current = applyNextInQueue;
  });

  // Kick off a hands-free apply run over an explicit list of matched jobs. Shared by the manual
  // "Auto-apply all" button and the Auto-pilot pipeline. Returns false if it couldn't start.
  const launchAutoApply = async (jobsToApply: SearchedJob[]): Promise<boolean> => {
    if (jobsToApply.length === 0) return false;
    if (!isExtensionConfigured()) {
      setError(
        'Extension is not configured. Set NEXT_PUBLIC_LINKEDIN_EXTENSION_ID in .env and restart the dev server.'
      );
      return false;
    }
    autoApplyRef.current = {
      running: true,
      queue: [...jobsToApply],
      done: 0,
      total: jobsToApply.length,
    };
    setAutoApplyActive(true);
    setAutoApplyProgress({ done: 0, total: jobsToApply.length });
    await applyNextInQueue();
    return true;
  };

  // Start applying to every matched, unapplied job on screen, one after another.
  const startAutoApplyAll = async () => {
    if (applyingId || applicationBusy || autoApplyRef.current.running || loading || matching)
      return;
    if (autoApplyCandidates.length === 0) {
      setError('Match these jobs with your resume first, then auto-apply.');
      return;
    }
    setError('');
    setNotice(
      `Auto-apply started — ${autoApplyCandidates.length} job${autoApplyCandidates.length > 1 ? 's' : ''} queued.`
    );
    await launchAutoApply(autoApplyCandidates);
  };

  const stopAutoApplyAll = () => {
    if (!autoApplyRef.current.running) return;
    finishAutoApply(true);
    setNotice('Auto-apply stopped.');
  };

  const handleTailor = async (job: SearchedJob) => {
    if (tailoringId) return;
    // Out of monthly quota: show the limit + upgrade prompt instead of a doomed request.
    if ('usage' in subscription && tailorLimitReached(subscription.usage)) {
      setError(tailorLimitReachedMessage(subscription.usage));
      setPaywallReason('tailor your resume');
      return;
    }
    setTailoringId(job.job_id);
    setError('');
    setNotice('');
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
      // The request can take a while, so an auto-opened tab is often popup-blocked — the card keeps
      // an "Open resume" link as a reliable fallback.
      window.open(url, '_blank', 'noopener,noreferrer');
      setNotice(
        `Tailored resume ready for "${job.title || 'this job'}" — use "Open resume" on the card if it didn't open.`
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        setError('Upload your resume first (in Profile), then tailor it to a job.');
      } else {
        showError(e, 'tailor your resume');
      }
    } finally {
      setTailoringId('');
    }
  };

  const canSearch = role.trim().length > 0 && !loading && !matching && !autoApplyActive;
  // Any pipeline phase in flight — used to lock the search inputs until it's done.
  const pipelineBusy = loading || matching || autoApplyActive;
  // The submit button's label reflects which phase Auto-pilot is in.
  const findLabel = !autoPilot
    ? 'Find jobs'
    : autoApplyActive
      ? 'Applying…'
      : matching
        ? 'Matching…'
        : loading
          ? 'Searching…'
          : 'Find & apply';
  const scoredCount = data ? data.jobs.filter((job) => job.match?.score != null).length : 0;
  const restoredAgo = restoredAt != null ? formatPosted(new Date(restoredAt).toISOString()) : null;

  return (
    <section className="card overflow-hidden fade-in" aria-label="Search and apply to jobs">
      {/* Header + search bar — hidden while the live apply preview is up, to focus on it */}
      {!applicationJob && (
        <div className="border-b border-border bg-gradient-to-br from-primary/5 via-card to-card p-5 sm:p-6">
          <div className="mb-4 flex items-start gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Search size={18} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">Find jobs across the web</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Results come from job boards and company career pages, matched to your resume.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-background p-2 shadow-sm md:grid-cols-[1.2fr_1fr_0.9fr_auto]"
          >
            <div>
              <label htmlFor="search-role" className="sr-only">
                Job title or role
              </label>
              <JobTitleCombobox
                id="search-role"
                value={role}
                onChange={setRole}
                defaults={titleDefaults}
                placeholder="Job title, e.g. Python Developer"
                inputClassName="input-base h-11 w-full pl-9 text-sm"
                disabled={pipelineBusy}
              />
            </div>
            <div className="relative">
              <MapPin
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <label htmlFor="search-city" className="sr-only">
                City
              </label>
              <input
                id="search-city"
                type="text"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="City (optional), e.g. Bengaluru"
                className="input-base h-11 w-full pl-9 text-sm"
                disabled={pipelineBusy}
              />
            </div>
            <div className="relative">
              <Globe
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <label htmlFor="search-country" className="sr-only">
                Country
              </label>
              <select
                id="search-country"
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                disabled={pipelineBusy}
                className="input-base h-11 w-full cursor-pointer pl-9 text-sm"
              >
                {COUNTRY_OPTIONS.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!canSearch}
              className="btn-primary glow-primary h-11 justify-center px-6 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pipelineBusy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : autoPilot ? (
                <Send size={16} />
              ) : (
                <Search size={16} />
              )}
              {findLabel}
            </button>
          </form>

          {/* Auto-pilot: one press runs search → match → apply with no further clicks. */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
            <div className="flex items-center gap-2">
              <Sparkles size={14} className="flex-shrink-0 text-primary" />
              <div>
                <p className="text-xs font-semibold text-foreground">Auto-pilot</p>
                <p className="text-2xs text-muted-foreground">
                  One press finds jobs, matches them to your resume, then applies to the matches.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoPilot}
              onClick={toggleAutoPilot}
              disabled={pipelineBusy}
              title={autoPilot ? 'Auto-pilot is on' : 'Turn Auto-pilot on'}
              className="flex flex-shrink-0 items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="text-2xs font-semibold text-muted-foreground">
                {autoPilot ? 'On' : 'Off'}
              </span>
              <span
                className={`relative h-5 w-9 rounded-full transition-colors ${autoPilot ? 'bg-primary' : 'bg-muted-foreground/30'}`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${autoPilot ? 'left-4' : 'left-0.5'}`}
                />
              </span>
            </button>
          </div>

          {/* Page size + result meta */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-2xs text-muted-foreground">
            <label className="flex items-center gap-1.5">
              Results per page
              <select
                value={pageSize}
                onChange={(event) => setPageSize(Number(event.target.value))}
                disabled={pipelineBusy}
                className="h-6 cursor-pointer rounded-full border border-border bg-background px-2 text-xs font-medium text-foreground focus:ring-2 focus:ring-primary/40"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            {data && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {data.total} job{data.total === 1 ? '' : 's'} for{' '}
                  <span className="font-medium text-foreground">{data.search.role}</span>
                  {data.search.city ? ` in ${data.search.city}` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                    data.search.cached
                      ? 'border-border bg-muted text-muted-foreground'
                      : 'border-success/25 bg-success/10 text-success'
                  }`}
                  title={
                    data.search.fetched_at
                      ? `Fetched ${new Date(data.search.fetched_at).toLocaleString()}`
                      : undefined
                  }
                >
                  <Clock size={10} />
                  {data.search.cached ? 'Cached results' : 'Freshly fetched'}
                </span>
                {restoredAt != null && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-info/25 bg-info/10 px-2 py-0.5 text-info"
                    title={`Last searched ${new Date(restoredAt).toLocaleString()} — press Find jobs to refresh`}
                  >
                    <Clock size={10} />
                    Your last search{restoredAgo ? ` · ${restoredAgo}` : ''}
                  </span>
                )}
              </>
            )}
          </div>

          {error && <Alert tone="danger">{error}</Alert>}
          {!error && notice && <Alert tone="success">{notice}</Alert>}
        </div>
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
      {loading && !data ? (
        <ResultsSkeleton />
      ) : data && data.jobs.length > 0 ? (
        <div>
          <div className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
            <h3 className="text-sm font-semibold text-foreground">
              Page {data.page} of {data.total_pages}
            </h3>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleMatch()}
                disabled={matching || loading || autoApplyActive}
                className={`${scoredCount ? 'btn-ghost' : 'btn-primary glow-primary'} px-3 py-1.5 text-xs disabled:opacity-50`}
                title="Score these jobs against your active resume"
              >
                {matching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {scoredCount ? 'Re-match' : 'Match with resume'}
              </button>
              {autoApplyActive ? (
                <button
                  type="button"
                  onClick={stopAutoApplyAll}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger/20"
                  title="Stop the auto-apply run after the current job"
                >
                  <Loader2 size={13} className="animate-spin" />
                  Stop
                  {autoApplyProgress
                    ? ` · ${autoApplyProgress.done}/${autoApplyProgress.total}`
                    : ''}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startAutoApplyAll()}
                  disabled={
                    matching ||
                    loading ||
                    Boolean(applyingId) ||
                    applicationBusy ||
                    autoApplyCandidates.length === 0
                  }
                  className="btn-primary glow-primary px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
                  title={
                    autoApplyCandidates.length === 0
                      ? 'Match jobs with your resume first, then auto-apply'
                      : 'Apply to every matched job automatically, one after another'
                  }
                >
                  <Send size={13} />
                  Auto-apply all
                  {autoApplyCandidates.length ? ` (${autoApplyCandidates.length})` : ''}
                </button>
              )}
            </div>
          </div>

          <ul className="space-y-2 border-t border-border bg-muted/30 p-3 sm:p-4">
            {data.jobs.map((job) => (
              <JobCard
                key={job.job_id}
                job={job}
                applied={appliedIds.has(job.job_id)}
                applying={applyingId === job.job_id}
                applyDisabled={Boolean(applyingId) || applicationBusy || loading || autoApplyActive}
                applyStatus={applyingId === job.job_id ? applicationStatus : ''}
                onApply={() => void handleApply(job)}
                tailoring={tailoringId === job.job_id}
                tailorDisabled={Boolean(tailoringId) || loading || autoApplyActive}
                tailorLimitReached={tailorReached}
                tailorRemaining={
                  'usage' in subscription ? subscription.usage.remaining?.tailor_resumes : undefined
                }
                tailorLimitTitle={
                  'usage' in subscription
                    ? tailorLimitReachedMessage(subscription.usage)
                    : undefined
                }
                tailoredUrl={tailoredUrls[job.job_id]}
                onTailor={() => handleTailor(job)}
                onTailorUpgrade={() => setPaywallReason('tailor your resume')}
                tailoredResumeId={tailoredResumeIds[job.job_id]}
                rematching={
                  rematchResumeId != null && rematchResumeId === tailoredResumeIds[job.job_id]
                }
                matchDisabled={matching}
                prevScore={prevScores[job.job_id]}
                onMatchAll={() => void handleMatchWithTailored(tailoredResumeIds[job.job_id])}
              />
            ))}
          </ul>

          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            disabled={loading || autoApplyActive}
            onGoTo={goToPage}
          />
        </div>
      ) : data ? (
        <div className="flex items-center gap-3 border-t border-border px-5 py-6 text-xs text-muted-foreground sm:px-6">
          <Inbox size={16} className="flex-shrink-0" />
          No jobs found for this search. Try a different role, city or country.
        </div>
      ) : (
        <div className="flex items-center gap-3 border-t border-border px-5 py-6 text-xs text-muted-foreground sm:px-6">
          <Search size={16} className="flex-shrink-0" />
          Enter a role above and search to see jobs from across the web.
        </div>
      )}

      <SubscribeDialog
        open={Boolean(paywallReason)}
        reason={paywallReason}
        onClose={() => setPaywallReason('')}
      />
    </section>
  );
}

function JobCard({
  job,
  applied,
  applying,
  applyDisabled,
  applyStatus,
  onApply,
  tailoring,
  tailorDisabled,
  tailorLimitReached,
  tailorRemaining,
  tailorLimitTitle,
  tailoredUrl,
  onTailor,
  onTailorUpgrade,
  tailoredResumeId,
  rematching,
  matchDisabled,
  prevScore,
  onMatchAll,
}: {
  job: SearchedJob;
  applied: boolean;
  applying: boolean;
  applyDisabled: boolean;
  applyStatus: ApplicationStatus | '';
  onApply: () => void;
  tailoring: boolean;
  tailorDisabled: boolean;
  tailorLimitReached: boolean;
  tailorRemaining?: number | null;
  tailorLimitTitle?: string;
  tailoredUrl?: string;
  onTailor: () => void;
  onTailorUpgrade: () => void;
  tailoredResumeId?: number;
  rematching: boolean;
  matchDisabled: boolean;
  prevScore?: number;
  onMatchAll: () => void;
}) {
  const score = job.match?.score ?? null;
  const strong = score != null && score >= 70;
  const salary = formatSalary(job.salary);
  const posted = formatPosted(job.posted_at);
  const tags = jobTags(job);
  const sources = jobSources(job);
  // Apply only after the job is matched, so the extension fills the form against a scored resume.
  const notMatched = score == null;
  const applyLabel = applying ? APPLY_STATUS_LABELS[applyStatus || 'opening'] : 'Apply';

  return (
    <li
      className={`group flex items-start gap-4 rounded-xl border bg-card p-3 transition-shadow hover:shadow-md sm:p-4 ${
        strong ? 'border-success/30' : 'border-border'
      }`}
    >
      <ScoreRing score={score} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-foreground" title={job.title}>
            {job.title || 'Untitled job'}
          </p>
          {job.url && (
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-shrink-0 text-muted-foreground opacity-60 transition-opacity hover:text-info group-hover:opacity-100"
              title="Open the job posting"
              aria-label={`Open ${job.title || 'job'} posting`}
            >
              <ExternalLink size={13} />
            </a>
          )}
        </div>
        <p className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <Building2 size={12} className="flex-shrink-0" />
          <span className="truncate">{job.company || 'Company not listed'}</span>
          {job.location && (
            <>
              <span aria-hidden="true">·</span>
              <MapPin size={12} className="flex-shrink-0" />
              <span className="truncate">{job.location}</span>
            </>
          )}
          {salary && (
            <>
              <span aria-hidden="true">·</span>
              <Banknote size={12} className="flex-shrink-0" />
              <span className="truncate">{salary}</span>
            </>
          )}
          {posted && (
            <>
              <span aria-hidden="true">·</span>
              <Clock size={12} className="flex-shrink-0" />
              <span className="truncate">{posted}</span>
            </>
          )}
        </p>
        {(tags.length > 0 || score != null || sources.length > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <MatchLabel score={score} status={job.match?.status} prev={prevScore} />
            {sources.length > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-2xs font-medium text-primary"
                title={`Found on ${sources.join(', ')}`}
              >
                <Globe size={10} className="flex-shrink-0" />
                via {sources.join(', ')}
              </span>
            )}
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border bg-background px-2 py-0.5 text-2xs text-muted-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-shrink-0 flex-col items-stretch gap-1.5">
        {applied ? (
          <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-success/25 bg-success/10 px-3 py-2 text-xs font-semibold text-success">
            <CheckCircle2 size={13} />
            Applied
          </span>
        ) : (
          <button
            type="button"
            onClick={onApply}
            disabled={applyDisabled || !job.url || notMatched}
            title={
              !job.url
                ? 'No application link'
                : notMatched
                  ? 'Match this job with your resume first'
                  : 'Apply with your resume through the extension'
            }
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              strong
                ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                : 'border border-border bg-background text-foreground hover:border-primary/50 hover:text-primary'
            }`}
          >
            {applying ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            {applyLabel}
          </button>
        )}
        <TailorResumeButton
          tailoredUrl={tailoredUrl}
          tailoring={tailoring}
          disabled={tailorDisabled}
          limitReached={tailorLimitReached}
          remaining={tailorRemaining}
          limitTitle={tailorLimitTitle}
          onTailor={onTailor}
          onUpgrade={onTailorUpgrade}
        />
        {tailoredResumeId != null && (
          <button
            type="button"
            onClick={onMatchAll}
            disabled={matchDisabled}
            title="Re-score every job against this tailored resume"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-2xs font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {rematching ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {rematching ? 'Matching…' : 'Match all jobs with new resume'}
          </button>
        )}
      </div>
    </li>
  );
}

function Pagination({
  page,
  totalPages,
  disabled,
  onGoTo,
}: {
  page: number;
  totalPages: number;
  disabled: boolean;
  onGoTo: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-border px-5 py-3 sm:px-6">
      <button
        type="button"
        onClick={() => onGoTo(page - 1)}
        disabled={disabled || page <= 1}
        className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40"
      >
        <ChevronLeft size={14} />
        Previous
      </button>
      <span className="text-xs tabular-nums text-muted-foreground">
        Page {page} / {totalPages}
      </span>
      <button
        type="button"
        onClick={() => onGoTo(page + 1)}
        disabled={disabled || page >= totalPages}
        className="btn-ghost px-3 py-1.5 text-xs disabled:opacity-40"
      >
        Next
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div className="space-y-2 border-t border-border bg-muted/30 p-3 sm:p-4">
      {[0, 1, 2, 3].map((index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-4"
        >
          <Skeleton className="h-12 w-12 flex-shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-8 w-20 rounded-lg" />
        </div>
      ))}
    </div>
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
  if (score == null) return null;
  const label =
    (status && MATCH_LABELS[status]) ||
    (score >= 70 ? 'Strong match' : score >= 55 ? 'Possible match' : 'Weak match');
  // After re-scoring against a tailored resume, show how the score moved (it can go down).
  const delta = typeof prev === 'number' && prev !== score ? score - prev : null;
  return (
    <>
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
    </>
  );
}

// The subset of a search result worth sending to the tailor API — the fields that actually shape
// a resume. The backend accepts any shape, so this just keeps the payload lean and relevant.
function jobForTailor(job: SearchedJob): TailorResumeJob {
  return {
    job_id: job.job_id,
    title: job.title,
    company: job.company,
    location: job.location,
    url: job.url,
    description: job.description,
    employment_types: job.employment_types,
    seniority: job.seniority,
    technologies: job.technologies,
    is_remote: job.is_remote,
    is_hybrid: job.is_hybrid,
    salary: job.salary ?? undefined,
  };
}

// Known job boards get a properly cased label; anything else is title-cased as-is.
const PLATFORM_LABELS: Record<string, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  glassdoor: 'Glassdoor',
  ziprecruiter: 'ZipRecruiter',
  bayt: 'Bayt',
  naukri: 'Naukri',
  monster: 'Monster',
  dice: 'Dice',
  wellfound: 'Wellfound',
  angellist: 'AngelList',
  jobspipe: 'JobsPipe',
};

function prettyPlatform(value: string): string {
  const key = value.toLowerCase();
  return PLATFORM_LABELS[key] ?? value.charAt(0).toUpperCase() + value.slice(1);
}

/** Distinct platform names a job was found on — the board (provider), falling back to the source. */
function jobSources(job: SearchedJob): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const source of job.sources ?? []) {
    const raw = (source.provider || source.source || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(prettyPlatform(raw));
  }
  return names;
}

function titleCase(value: string) {
  return value
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('-');
}

/** Short descriptive chips: work style, employment type, seniority, experience and top tech. */
function jobTags(job: SearchedJob): string[] {
  const tags: string[] = [];
  if (job.is_remote) tags.push('Remote');
  if (job.is_hybrid) tags.push('Hybrid');
  for (const type of job.employment_types ?? []) tags.push(titleCase(type));
  if (job.seniority) tags.push(titleCase(job.seniority));
  const experience = job.experience;
  if (Array.isArray(experience) && experience.length) {
    const [min, max] = experience;
    if (typeof min === 'number' && typeof max === 'number' && max > min) {
      tags.push(`${min}–${max} yrs`);
    } else if (typeof min === 'number') {
      tags.push(`${min}+ yrs`);
    }
  }
  for (const tech of (job.technologies ?? []).slice(0, 3)) tags.push(tech);
  return tags.slice(0, 6);
}

function formatPosted(value?: string | null): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  const days = Math.floor((Date.now() - time) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

function formatSalary(salary?: JobSalary | null): string | null {
  if (!salary) return null;
  const { min, max, currency, period } = salary;
  if (min == null && max == null) return null;
  const compact = (amount: number) =>
    new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(
      amount
    );
  const range =
    min != null && max != null
      ? `${compact(min)}–${compact(max)}`
      : compact((min ?? max) as number);
  const per =
    period === 'year'
      ? '/yr'
      : period === 'month'
        ? '/mo'
        : period === 'hour'
          ? '/hr'
          : period
            ? `/${period}`
            : '';
  return `${currency ? `${currency} ` : ''}${range}${per}`.trim();
}
