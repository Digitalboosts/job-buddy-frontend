'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Briefcase,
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
  Sparkles,
  X,
} from 'lucide-react';
import {
  ApiError,
  addAppliedJobs,
  getAppliedJobs,
  matchJobs,
  searchJobs,
  tailorResume,
  tailoredResumeIdOf,
  type AppliedJobRecord,
  type JobSalary,
  type JobSearchResponse,
  type MatchableJob,
  type SearchedJob,
  type TailorResumeJob,
} from '@/lib/api';
import { useActivePreferences, useResumeProfiles } from '@/lib/roleProfiles';
import {
  isSubscriptionRequiredError,
  limitReachedMessage,
  refreshSubscription,
  useSubscription,
  tailorLimitReached,
  tailorLimitReachedMessage,
} from '@/lib/subscription';
import { APPLIED_JOBS_UPDATED_EVENT } from '@/lib/appliedJobsSync';
import SubscribeDialog from '@/components/SubscribeDialog';
import TailorResumeButton from '@/components/TailorResumeButton';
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

interface ActiveQuery {
  role: string;
  city: string;
  country: string;
}

// The last search's results are kept in localStorage so reopening the page shows the list
// instantly, without re-calling the search API every time. The user refreshes with "Find jobs".
const SEARCH_CACHE_KEY = 'jobbuddy_search_cache';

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
  // Search preferences prefill the search bar and enrich the resume-match context.
  const searchPrefs = useActivePreferences();

  const [role, setRole] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('in');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const [data, setData] = useState<JobSearchResponse | null>(null);
  // LinkedIn-style browser: the job whose details fill the right pane, and whether the details pane
  // is open. When closed, the list takes the full width; clicking a job reopens it.
  const [selectedId, setSelectedId] = useState<string>('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [activeQuery, setActiveQuery] = useState<ActiveQuery | null>(null);
  // When the list came from localStorage (not a fresh fetch), show when it was last searched.
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [matching, setMatching] = useState(false);
  // Manual apply tracking: the set of jobs already marked applied (seeded from the backend), the
  // job whose posting the user just opened (so the details pane can prompt "mark as applied"), and
  // the job currently being recorded as applied.
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [pendingApplyId, setPendingApplyId] = useState('');
  const [markingId, setMarkingId] = useState('');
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

  const titleDefaults = useMemo(() => searchPrefs?.titles ?? [], [searchPrefs]);

  // Prefill the role and city from the saved search preferences for a one-click first search.
  // Runs again if preferences arrive from the backend after mount.
  useEffect(() => {
    if (searchPrefs?.titles?.[0]) setRole((current) => current || searchPrefs.titles![0]);
    const firstLocation = searchPrefs?.locations?.[0];
    // Preferences store LinkedIn location strings ("Bengaluru, Karnataka, India"); the search API
    // wants just the city, so take the part before the first comma.
    if (firstLocation) setCity((current) => current || firstLocation.split(',')[0].trim());
  }, [searchPrefs]);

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

  // The applied set, read from the backend. Re-read whenever a job is marked applied (which fires
  // APPLIED_JOBS_UPDATED_EVENT) so the list and details flip to "Applied".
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

  // Keep a job selected for the details pane: preserve the current pick across re-scores, otherwise
  // fall back to the first result. Clear it when there are no results.
  useEffect(() => {
    if (!data || data.jobs.length === 0) {
      setSelectedId('');
      return;
    }
    setSelectedId((current) =>
      current && data.jobs.some((job) => job.job_id === current) ? current : data.jobs[0].job_id
    );
  }, [data]);

  const selectedJob = useMemo(
    () => data?.jobs.find((job) => job.job_id === selectedId) ?? null,
    [data, selectedId]
  );

  // Open the details pane for the clicked job.
  const openJob = (jobId: string) => {
    setSelectedId(jobId);
    setDetailsOpen(true);
  };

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

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmed = role.trim();
    if (!trimmed) {
      setError('Enter a job title or role to search.');
      return;
    }
    if (loading || matching) return;
    void runSearch({ role: trimmed, city: city.trim(), country }, 1);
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

  // Manual apply: open the posting in a new tab and remember the job so the details pane can prompt
  // the user to confirm once they've finished applying on the site.
  const handleApply = (job: SearchedJob) => {
    if (!job.url || appliedIds.has(job.job_id)) return;
    setError('');
    setNotice('');
    window.open(job.url, '_blank', 'noopener,noreferrer');
    setPendingApplyId(job.job_id);
  };

  // Record a job as applied on the backend so it shows as "Applied" here and on the Applied jobs
  // page. Optimistically flips the UI, then fires the shared event so every listener re-syncs.
  const handleMarkApplied = async (job: SearchedJob) => {
    if (markingId || appliedIds.has(job.job_id)) return;
    setMarkingId(job.job_id);
    setError('');
    setNotice('');
    try {
      const record: AppliedJobRecord = {
        job_id: job.job_id,
        title: job.title,
        company: job.company,
        location: job.location,
        url: job.url,
        applied_status: true,
        applied_at: new Date().toISOString(),
      };
      await addAppliedJobs([record]);
      setAppliedIds((prev) => new Set(prev).add(job.job_id));
      setPendingApplyId((current) => (current === job.job_id ? '' : current));
      window.dispatchEvent(new Event(APPLIED_JOBS_UPDATED_EVENT));
      void refreshSubscription();
      setNotice(`Marked "${job.title || 'this job'}" as applied.`);
    } catch (e) {
      showError(e, 'mark this job as applied');
    } finally {
      setMarkingId('');
    }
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

  const canSearch = role.trim().length > 0 && !loading && !matching;
  // Lock the search inputs while a search or a resume match is running.
  const pipelineBusy = loading || matching;
  const findLabel = loading ? 'Searching…' : 'Find jobs';
  const scoredCount = data ? data.jobs.filter((job) => job.match?.score != null).length : 0;
  const restoredAgo = restoredAt != null ? formatPosted(new Date(restoredAt).toISOString()) : null;

  return (
    <div className="fade-in space-y-4" aria-label="Search and browse jobs">
      {/* Header + search bar */}
      <section className="card overflow-hidden">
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
              {pipelineBusy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
              {findLabel}
            </button>
          </form>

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
      </section>

      {/* Results — a LinkedIn-style browser: the list on the left, the selected job's full
          details on the right. On narrow screens the details pane slides over the list. */}
      {loading && !data ? (
        <section className="card overflow-hidden">
          <ResultsSkeleton />
        </section>
      ) : data && data.jobs.length > 0 ? (
        <section className="card overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3 sm:px-5">
            <div className="flex items-baseline gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                {data.total} job{data.total === 1 ? '' : 's'}
              </h3>
              <span className="text-2xs text-muted-foreground">
                Page {data.page} of {data.total_pages}
              </span>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleMatch()}
                disabled={matching || loading}
                className={`${scoredCount ? 'btn-ghost' : 'btn-primary glow-primary'} px-3 py-1.5 text-xs disabled:opacity-50`}
                title="Score these jobs against your active resume"
              >
                {matching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {scoredCount ? 'Re-match' : 'Match with resume'}
              </button>
            </div>
          </div>

          {/* Two panes: list + details. With the details pane closed, the list is full-width. */}
          <div
            className={`grid grid-cols-1 lg:h-[calc(100vh-15rem)] lg:min-h-[560px] ${
              detailsOpen ? 'lg:grid-cols-[minmax(0,400px)_1fr]' : ''
            }`}
          >
            {/* Left — the job list */}
            <ul
              className={`${detailsOpen ? 'hidden lg:block lg:border-r lg:border-border' : 'block'} space-y-2 overflow-y-auto scrollbar-thin bg-muted/30 p-3 sm:p-4`}
            >
              {data.jobs.map((job) => (
                <JobListRow
                  key={job.job_id}
                  job={job}
                  selected={job.job_id === selectedId}
                  applied={appliedIds.has(job.job_id)}
                  onSelect={() => openJob(job.job_id)}
                />
              ))}
            </ul>

            {/* Right — the selected job's details */}
            <div
              className={`${
                detailsOpen ? 'block' : 'hidden'
              } overflow-y-auto scrollbar-thin bg-muted/20`}
            >
              {selectedJob ? (
                <JobDetails
                  job={selectedJob}
                  applied={appliedIds.has(selectedJob.job_id)}
                  pendingApply={pendingApplyId === selectedJob.job_id}
                  marking={markingId === selectedJob.job_id}
                  onApply={() => handleApply(selectedJob)}
                  onMarkApplied={() => void handleMarkApplied(selectedJob)}
                  onClose={() => setDetailsOpen(false)}
                  tailoring={tailoringId === selectedJob.job_id}
                  tailorDisabled={Boolean(tailoringId) || loading}
                  tailorLimitReached={tailorReached}
                  tailorRemaining={
                    'usage' in subscription
                      ? subscription.usage.remaining?.tailor_resumes
                      : undefined
                  }
                  tailorLimitTitle={
                    'usage' in subscription
                      ? tailorLimitReachedMessage(subscription.usage)
                      : undefined
                  }
                  tailoredUrl={tailoredUrls[selectedJob.job_id]}
                  onTailor={() => handleTailor(selectedJob)}
                  onTailorUpgrade={() => setPaywallReason('tailor your resume')}
                  tailoredResumeId={tailoredResumeIds[selectedJob.job_id]}
                  rematching={
                    rematchResumeId != null &&
                    rematchResumeId === tailoredResumeIds[selectedJob.job_id]
                  }
                  matchDisabled={matching}
                  prevScore={prevScores[selectedJob.job_id]}
                  onMatchAll={() =>
                    void handleMatchWithTailored(tailoredResumeIds[selectedJob.job_id])
                  }
                />
              ) : (
                <div className="flex h-full items-center justify-center p-10 text-center text-xs text-muted-foreground">
                  Select a job to see its details.
                </div>
              )}
            </div>
          </div>

          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            disabled={loading}
            onGoTo={goToPage}
          />
        </section>
      ) : data ? (
        <section className="card overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-6 text-xs text-muted-foreground sm:px-6">
            <Inbox size={16} className="flex-shrink-0" />
            No jobs found for this search. Try a different role, city or country.
          </div>
        </section>
      ) : (
        <section className="card overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-6 text-xs text-muted-foreground sm:px-6">
            <Search size={16} className="flex-shrink-0" />
            Enter a role above and search to see jobs from across the web.
          </div>
        </section>
      )}

      <SubscribeDialog
        open={Boolean(paywallReason)}
        reason={paywallReason}
        onClose={() => setPaywallReason('')}
      />
    </div>
  );
}

// The company logo (when the provider gives one) or a tinted monogram fallback.
function CompanyAvatar({ job, size = 44 }: { job: SearchedJob; size?: number }) {
  const logo = job.company_details?.logo;
  const letter = (job.company || '').trim().charAt(0).toUpperCase();
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logo}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="flex-shrink-0 rounded-xl border border-border bg-white object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <div
      className="flex flex-shrink-0 items-center justify-center rounded-xl border border-border bg-gradient-to-br from-primary/15 to-primary/5 font-bold text-primary"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden="true"
    >
      {letter || <Building2 size={size * 0.42} />}
    </div>
  );
}

// A card in the list (the original design). Clicking it opens the job's details in the right pane.
function JobListRow({
  job,
  selected,
  applied,
  onSelect,
}: {
  job: SearchedJob;
  selected: boolean;
  applied: boolean;
  onSelect: () => void;
}) {
  const score = job.match?.score ?? null;
  const strong = score != null && score >= 70;
  const salary = formatSalary(job.salary);
  const posted = formatPosted(job.posted_at);
  const tags = jobTags(job);
  const sources = jobSources(job);

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect();
          }
        }}
        className={`group flex cursor-pointer items-start gap-4 rounded-xl border bg-card p-3 transition-all hover:shadow-md sm:p-4 ${
          selected
            ? 'border-primary ring-1 ring-primary/40'
            : strong
              ? 'border-success/30'
              : 'border-border'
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
                onClick={(event) => event.stopPropagation()}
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
          {(tags.length > 0 || score != null || sources.length > 0 || applied) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <MatchLabel score={score} status={job.match?.status} />
              {applied && (
                <span className="inline-flex items-center gap-1 rounded-full border border-success/25 bg-success/10 px-2 py-0.5 text-2xs font-semibold text-success">
                  <CheckCircle2 size={10} />
                  Applied
                </span>
              )}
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
      </div>
    </li>
  );
}

// The right-hand pane: the selected job's full details, actions and description.
function JobDetails({
  job,
  applied,
  pendingApply,
  marking,
  onApply,
  onMarkApplied,
  onClose,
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
  pendingApply: boolean;
  marking: boolean;
  onApply: () => void;
  onMarkApplied: () => void;
  onClose: () => void;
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
  const salary = formatSalary(job.salary);
  const posted = formatPosted(job.posted_at);
  const tags = jobTags(job);
  const sources = jobSources(job);
  const description = cleanDescription(job.description);

  return (
    <article className="flex min-h-full flex-col">
      {/* Top bar: back to the list (mobile) and a close (X) that returns to the full-width list */}
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-card/95 px-5 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground lg:hidden"
        >
          <ArrowLeft size={14} />
          Back to list
        </button>
        <span className="hidden text-2xs font-semibold uppercase tracking-wide text-muted-foreground lg:block">
          Job details
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close job details"
          title="Close"
          className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X size={16} />
        </button>
      </div>

      {/* Header */}
      <div className="border-b border-border bg-card px-5 py-5 sm:px-6">
        <div className="flex items-start gap-4">
          <CompanyAvatar job={job} size={56} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold leading-snug text-foreground">
              {job.title || 'Untitled job'}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-foreground">
              {job.company || 'Company not listed'}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {job.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={12} className="flex-shrink-0" />
                  {job.location}
                </span>
              )}
              {salary && (
                <span className="inline-flex items-center gap-1">
                  <Banknote size={12} className="flex-shrink-0" />
                  {salary}
                </span>
              )}
              {posted && (
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} className="flex-shrink-0" />
                  {posted}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Match + source + tags */}
        {(score != null || sources.length > 0 || tags.length > 0) && (
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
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

        {/* Actions — open the posting to apply manually, then track it as applied */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {applied ? (
            <>
              <span className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-success/25 bg-success/10 px-4 py-2 text-sm font-semibold text-success">
                <CheckCircle2 size={15} />
                Applied
              </span>
              {job.url && (
                <a
                  href={job.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                  title="Open the original posting"
                >
                  <ExternalLink size={15} />
                  View posting
                </a>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onApply}
                disabled={!job.url}
                title={job.url ? 'Open the posting in a new tab to apply' : 'No application link'}
                className="btn-primary glow-primary justify-center px-5 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ExternalLink size={15} />
                Apply
              </button>
              <button
                type="button"
                onClick={onMarkApplied}
                disabled={marking}
                title="Mark this job as applied so it's tracked in Applied jobs"
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  pendingApply
                    ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                    : 'border border-border bg-background text-foreground hover:border-primary/50 hover:text-primary'
                }`}
              >
                {marking ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={15} />
                )}
                Mark as applied
              </button>
            </>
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
        </div>
        {tailoredResumeId != null && (
          <button
            type="button"
            onClick={onMatchAll}
            disabled={matchDisabled}
            title="Re-score every job against this tailored resume"
            className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-2xs font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {rematching ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {rematching ? 'Matching…' : 'Match all jobs with new resume'}
          </button>
        )}
        {pendingApply && !applied && (
          <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-info/25 bg-info/10 px-3 py-2 text-2xs text-info">
            <ExternalLink size={13} className="mt-px flex-shrink-0" />
            Opened the posting in a new tab. Once you&rsquo;ve submitted your application there,
            choose &ldquo;Mark as applied&rdquo; so we can track it.
          </p>
        )}
      </div>

      {/* Description */}
      <div className="px-5 py-5 sm:px-6">
        <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Briefcase size={14} className="text-muted-foreground" />
          About this role
        </h3>
        {description ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            No description was provided for this posting.{' '}
            {job.url ? 'Open the posting to read the full details.' : ''}
          </p>
        )}
      </div>
    </article>
  );
}

// Job descriptions arrive as HTML or plain text; render them as readable plain text. Stripping
// tags (rather than injecting HTML) keeps this safe from script/markup in the provider's payload.
function cleanDescription(raw?: string): string {
  if (!raw) return '';
  let text = raw
    // Preserve structure: turn block ends and <br> into newlines, list items into bullets.
    .replace(/<\s*(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol)\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '• ')
    // Drop every remaining tag.
    .replace(/<[^>]+>/g, '');
  // Decode the handful of HTML entities that actually appear in job text.
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&bull;/gi, '•');
  // Tidy whitespace: trim line ends and collapse long runs of blank lines.
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
    <div className="space-y-2 bg-muted/30 p-3 sm:p-4">
      {[0, 1, 2, 3, 4].map((index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-xl border border-border bg-card p-4"
        >
          <Skeleton className="h-12 w-12 flex-shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-1/4" />
          </div>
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
