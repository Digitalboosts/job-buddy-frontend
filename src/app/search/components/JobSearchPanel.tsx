'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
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
  addAppliedJobs,
  getAppliedJobs,
  matchJobs,
  searchJobs,
  tailorResume,
  type AppliedJobRecord,
  type JobSalary,
  type JobSearchResponse,
  type MatchableJob,
  type SearchedJob,
  type TailorResumeJob,
} from '@/lib/api';
import { useResumeProfiles } from '@/lib/roleProfiles';
import { loadSearchPreferences } from '@/lib/searchPreferences';
import {
  isSubscriptionRequiredError,
  limitReachedMessage,
  refreshSubscription,
} from '@/lib/subscription';
import { APPLIED_JOBS_UPDATED_EVENT } from '@/lib/appliedJobsSync';
import SubscribeDialog from '@/components/SubscribeDialog';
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
  const [applyingId, setApplyingId] = useState('');
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  // Resume tailoring: which job is in-flight, and the ready PDF link per job (so a slow request's
  // result stays openable even if the browser blocked the auto-opened tab).
  const [tailoringId, setTailoringId] = useState('');
  const [tailoredUrls, setTailoredUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [paywallReason, setPaywallReason] = useState('');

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

  // Seed the applied set so jobs already applied to show as such.
  useEffect(() => {
    let active = true;
    getAppliedJobs()
      .then((response) => {
        if (!active) return;
        const ids = new Set<string>();
        for (const [id, record] of Object.entries(response.applied ?? {})) {
          if (record.applied_status !== false) ids.add(String(record.job_id || id));
        }
        setAppliedIds(ids);
      })
      .catch(() => {
        // Non-fatal: without the seed, applied jobs simply aren't pre-marked.
      });
    return () => {
      active = false;
    };
  }, []);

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

  const runSearch = async (query: ActiveQuery, page: number) => {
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
    } catch (e) {
      showError(e, 'search jobs');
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
    if (loading) return;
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
      setNotice('Jobs scored against your resume.');
    } catch (e) {
      showError(e, 'match jobs with your resume');
    } finally {
      setMatching(false);
    }
  };

  const handleApply = (job: SearchedJob) => {
    if (!job.url || applyingId || appliedIds.has(job.job_id)) return;
    // Open the posting first (before any await) so the browser treats it as a user action and
    // doesn't block the tab. These jobs live on company sites, so the user finishes there.
    window.open(job.url, '_blank', 'noopener,noreferrer');
    setApplyingId(job.job_id);
    setError('');
    void (async () => {
      try {
        await addAppliedJobs([toAppliedRecord(job)]);
        setAppliedIds((prev) => new Set(prev).add(job.job_id));
        window.dispatchEvent(new Event(APPLIED_JOBS_UPDATED_EVENT));
        setNotice(
          `Marked "${job.title || 'job'}" as applied — finish the application in the tab that opened.`
        );
      } catch (e) {
        showError(e, 'record this application');
      } finally {
        setApplyingId('');
      }
    })();
  };

  const handleTailor = async (job: SearchedJob) => {
    if (tailoringId) return;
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

  const canSearch = role.trim().length > 0 && !loading;
  const scoredCount = data ? data.jobs.filter((job) => job.match?.score != null).length : 0;
  const restoredAgo =
    restoredAt != null ? formatPosted(new Date(restoredAt).toISOString()) : null;

  return (
    <section className="card overflow-hidden fade-in" aria-label="Search and apply to jobs">
      {/* Header + search bar */}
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
              disabled={loading}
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
              disabled={loading}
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
              disabled={loading}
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
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            Find jobs
          </button>
        </form>

        {/* Page size + result meta */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-2xs text-muted-foreground">
          <label className="flex items-center gap-1.5">
            Results per page
            <select
              value={pageSize}
              onChange={(event) => setPageSize(Number(event.target.value))}
              disabled={loading}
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

      {/* Results */}
      {loading && !data ? (
        <ResultsSkeleton />
      ) : data && data.jobs.length > 0 ? (
        <div>
          <div className="flex flex-wrap items-center gap-3 px-5 py-3 sm:px-6">
            <h3 className="text-sm font-semibold text-foreground">
              Page {data.page} of {data.total_pages}
            </h3>
            <button
              type="button"
              onClick={() => void handleMatch()}
              disabled={matching || loading}
              className={`${scoredCount ? 'btn-ghost' : 'btn-primary glow-primary'} ml-auto px-3 py-1.5 text-xs disabled:opacity-50`}
              title="Score these jobs against your active resume"
            >
              {matching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {scoredCount ? 'Re-match' : 'Match with resume'}
            </button>
          </div>

          <ul className="space-y-2 border-t border-border bg-muted/30 p-3 sm:p-4">
            {data.jobs.map((job) => (
              <JobCard
                key={job.job_id}
                job={job}
                applied={appliedIds.has(job.job_id)}
                applying={applyingId === job.job_id}
                applyDisabled={Boolean(applyingId) || loading}
                onApply={() => handleApply(job)}
                tailoring={tailoringId === job.job_id}
                tailorDisabled={Boolean(tailoringId) || loading}
                tailoredUrl={tailoredUrls[job.job_id]}
                onTailor={() => handleTailor(job)}
              />
            ))}
          </ul>

          <Pagination
            page={data.page}
            totalPages={data.total_pages}
            disabled={loading}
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
  onApply,
  tailoring,
  tailorDisabled,
  tailoredUrl,
  onTailor,
}: {
  job: SearchedJob;
  applied: boolean;
  applying: boolean;
  applyDisabled: boolean;
  onApply: () => void;
  tailoring: boolean;
  tailorDisabled: boolean;
  tailoredUrl?: string;
  onTailor: () => void;
}) {
  const score = job.match?.score ?? null;
  const strong = score != null && score >= 70;
  const salary = formatSalary(job.salary);
  const posted = formatPosted(job.posted_at);
  const tags = jobTags(job);
  const sources = jobSources(job);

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
            <MatchLabel score={score} status={job.match?.status} />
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
            disabled={applyDisabled || !job.url}
            title={job.url ? 'Open the posting and mark as applied' : 'No application link'}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              strong
                ? 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90'
                : 'border border-border bg-background text-foreground hover:border-primary/50 hover:text-primary'
            }`}
          >
            {applying ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Apply
          </button>
        )}
        {tailoredUrl ? (
          <a
            href={tailoredUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open the resume tailored to this job"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-info/30 bg-info/5 px-3 py-1.5 text-2xs font-semibold text-info transition-colors hover:bg-info/10"
          >
            <ExternalLink size={12} />
            Open resume
          </a>
        ) : (
          <button
            type="button"
            onClick={onTailor}
            disabled={tailorDisabled}
            title="Generate a resume tailored to this job (needs an uploaded resume)"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-2xs font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            {tailoring ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
            {tailoring ? 'Tailoring…' : 'Tailor resume'}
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

function MatchLabel({ score, status }: { score: number | null; status?: string }) {
  if (score == null) return null;
  const label =
    (status && MATCH_LABELS[status]) ||
    (score >= 70 ? 'Strong match' : score >= 55 ? 'Possible match' : 'Weak match');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-medium ${scoreTone(score).pill}`}
    >
      {label}
    </span>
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

function toAppliedRecord(job: SearchedJob): AppliedJobRecord {
  return {
    job_id: job.job_id,
    title: job.title,
    company: job.company,
    location: job.location,
    url: job.url,
    applied_status: true,
    applied_at: new Date().toISOString(),
    match_score: job.match?.score ?? null,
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
