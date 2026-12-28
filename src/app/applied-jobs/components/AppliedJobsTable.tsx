'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BriefcaseBusiness,
  Check,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  X,
} from 'lucide-react';
import EmptyState from '@/components/ui/EmptyState';
import {
  getAppliedJobs,
  updateAppliedJobs,
  type AppliedJobRecord,
  type AppliedJobsResponse,
} from '@/lib/api';
import { useTopLoading } from '@/components/ui/TopLoadingBar';
import { AppliedJobsTableSkeleton } from '@/components/ui/PageSkeletons';
import { APPLIED_JOBS_UPDATED_EVENT } from '@/lib/appliedJobsSync';
import { PLATFORM_LABELS, platformFromUrl, type JobPlatform } from '@/lib/extensionBridge';

type SortKey = 'appliedAt' | 'company';
type SortDir = 'asc' | 'desc';

// Which job board this application came from: the saved platform if present, else inferred from the
// posting URL (older records that predate the platform field still get a sensible label).
function jobPlatform(job: AppliedJobRecord): JobPlatform {
  const saved = job.platform;
  return typeof saved === 'string' && saved in PLATFORM_LABELS
    ? (saved as JobPlatform)
    : platformFromUrl(job.url);
}

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey)
    return <ArrowUpDown size={13} className="text-muted-foreground opacity-40" />;
  return sortDir === 'asc' ? (
    <ArrowUp size={13} className="text-primary" />
  ) : (
    <ArrowDown size={13} className="text-primary" />
  );
}

function appliedAt(job: AppliedJobRecord) {
  return typeof job.applied_at === 'string' ? job.applied_at : '';
}

function formatDate(value: string) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: '2-digit' });
}

// <input type="date"> works with YYYY-MM-DD.
function toDateInput(value: string) {
  const date = new Date(value);
  return !value || Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

export default function AppliedJobsTable() {
  const [data, setData] = useState<AppliedJobsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [sortKey, setSortKey] = useState<SortKey>('appliedAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [filterCompany, setFilterCompany] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setReloadKey((key) => key + 1);
    window.addEventListener(APPLIED_JOBS_UPDATED_EVENT, refresh);
    return () => window.removeEventListener(APPLIED_JOBS_UPDATED_EVENT, refresh);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getAppliedJobs()
      .then((response) => {
        if (active) setData(response);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load applied jobs.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useTopLoading(loading || Boolean(savingId));

  const jobs = Object.values(data?.applied ?? {});
  const companies = Array.from(
    new Set(jobs.map((job) => job.company).filter(Boolean) as string[])
  ).sort();

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const visibleJobs = jobs
    .filter((job) => filterCompany === '' || job.company === filterCompany)
    .sort((a, b) => {
      const av = sortKey === 'appliedAt' ? appliedAt(a) : a.company || '';
      const bv = sortKey === 'appliedAt' ? appliedAt(b) : b.company || '';
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });

  const startEdit = (job: AppliedJobRecord) => {
    setEditingId(job.job_id);
    setEditValue(toDateInput(appliedAt(job)));
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditValue('');
  };

  const commitEdit = async (job: AppliedJobRecord) => {
    if (!editValue || savingId) return;
    setSavingId(job.job_id);
    setError('');
    try {
      const response = await updateAppliedJobs([
        { job_id: job.job_id, applied_at: new Date(`${editValue}T00:00:00`).toISOString() },
      ]);
      setData(response);
      cancelEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the applied job.');
    } finally {
      setSavingId(null);
    }
  };

  if (loading && !data) return <AppliedJobsTableSkeleton />;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <span className="badge-base bg-primary/10 text-primary border border-primary/25 text-xs">
          {data?.applied_count ?? jobs.length} applied
        </span>
        <select
          className="select-base text-sm"
          value={filterCompany}
          onChange={(e) => setFilterCompany(e.target.value)}
          aria-label="Filter by company"
        >
          <option value="">All Companies</option>
          {companies.map((company) => (
            <option key={company} value={company}>
              {company}
            </option>
          ))}
        </select>
        {filterCompany && (
          <button className="btn-ghost text-xs px-2 py-1" onClick={() => setFilterCompany('')}>
            <X size={12} /> Clear filter
          </button>
        )}
        <button
          className="btn-ghost text-xs px-2 py-1 ml-auto"
          onClick={() => setReloadKey((key) => key + 1)}
          disabled={loading}
        >
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {error && <p className="text-xs text-danger mb-3">{error}</p>}

      {visibleJobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title="No applications yet"
          description="Apply to a job from the Dashboard. It shows up here once submitted."
        />
      ) : (
        <div className="overflow-x-auto scrollbar-thin rounded-lg border border-border">
          <table className="w-full min-w-[760px]">
            <thead className="bg-muted">
              <tr>
                <th className="table-header-cell">Title</th>
                <th className="table-header-cell">
                  <button
                    onClick={() => handleSort('company')}
                    className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Company <SortIcon col="company" sortKey={sortKey} sortDir={sortDir} />
                  </button>
                </th>
                <th className="table-header-cell">Location</th>
                <th className="table-header-cell">Status</th>
                <th className="table-header-cell">
                  <button
                    onClick={() => handleSort('appliedAt')}
                    className="flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Applied <SortIcon col="appliedAt" sortKey={sortKey} sortDir={sortDir} />
                  </button>
                </th>
                <th className="table-header-cell">Platform</th>
              </tr>
            </thead>
            <tbody>
              {visibleJobs.map((job) => {
                const platformLabel = PLATFORM_LABELS[jobPlatform(job)];
                return (
                  <tr key={job.job_id} className="border-b border-border row-hover">
                    <td className="table-cell font-medium text-foreground max-w-[240px]">
                      <span className="block truncate" title={job.title}>
                        {job.title || job.job_id}
                      </span>
                    </td>
                    <td className="table-cell text-muted-foreground">{job.company || '—'}</td>
                    <td className="table-cell text-muted-foreground max-w-[160px]">
                      <span className="block truncate text-xs" title={job.location}>
                        {job.location || '—'}
                      </span>
                    </td>
                    <td className="table-cell">
                      {job.applied_status === false ? (
                        <span className="badge-base border bg-warning/10 text-warning border-warning/25 text-2xs">
                          Not applied
                        </span>
                      ) : (
                        <span className="badge-base border bg-success/10 text-success border-success/25 text-2xs">
                          Applied
                        </span>
                      )}
                    </td>
                    <td className="table-cell">
                      {editingId === job.job_id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="date"
                            className="input-base text-xs w-[140px]"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitEdit(job);
                              if (e.key === 'Escape') cancelEdit();
                            }}
                            aria-label="Applied date"
                            autoFocus
                          />
                          <button
                            onClick={() => commitEdit(job)}
                            disabled={savingId === job.job_id}
                            className="text-success p-0.5"
                            title="Save date"
                          >
                            {savingId === job.job_id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Check size={13} />
                            )}
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="text-muted-foreground hover:text-foreground p-0.5"
                            title="Cancel"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 group/edit">
                          <span className="text-xs text-muted-foreground">
                            {formatDate(appliedAt(job))}
                          </span>
                          <button
                            onClick={() => startEdit(job)}
                            className="opacity-0 group-hover/edit:opacity-100 focus:opacity-100 transition-opacity text-muted-foreground hover:text-foreground"
                            title="Edit date applied"
                          >
                            <Pencil size={11} />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="table-cell">
                      {job.url ? (
                        <a
                          href={job.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          title={`View on ${platformLabel}`}
                        >
                          <span className="badge-base border border-border bg-muted text-foreground text-2xs font-medium">
                            {platformLabel}
                          </span>
                          <ExternalLink size={12} />
                        </a>
                      ) : (
                        <span className="badge-base border border-border bg-muted text-foreground text-2xs font-medium">
                          {platformLabel}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
