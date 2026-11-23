'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, BriefcaseBusiness, CalendarCheck } from 'lucide-react';
import { getAppliedJobs, type AppliedJobRecord } from '@/lib/api';
import { getExtensionState, isExtensionConfigured, type CollectedJob } from '@/lib/extensionBridge';
import { Skeleton } from '@/components/ui/LoadingSkeleton';
import { APPLIED_JOBS_UPDATED_EVENT } from '@/lib/appliedJobsSync';

const APPLIED_REFRESH_MS = 30000;
const EXTENSION_POLL_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function appliedDate(job: AppliedJobRecord) {
  const date = typeof job.applied_at === 'string' ? new Date(job.applied_at) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function relativeTime(date: Date) {
  const minutes = Math.round((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days}d ago`;
}

function summarize(jobs: AppliedJobRecord[]) {
  const today = startOfDay(new Date());
  // Oldest first: 6 days ago … today.
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() - (6 - i) * DAY_MS));
  const perDay = days.map(() => 0);
  let last: Date | null = null;
  for (const job of jobs) {
    const date = appliedDate(job);
    if (!date) continue;
    if (!last || date > last) last = date;
    const index = Math.floor((startOfDay(date).getTime() - days[0].getTime()) / DAY_MS);
    if (index >= 0 && index < 7) perDay[index]++;
  }
  return {
    days,
    perDay,
    today: perDay[6],
    week: perDay.reduce((sum, count) => sum + count, 0),
    last,
  };
}

function Sparkline({ days, perDay }: { days: Date[]; perDay: number[] }) {
  const max = Math.max(1, ...perDay);
  return (
    <div className="flex h-7 items-end gap-[3px]" aria-hidden="true">
      {perDay.map((count, i) => (
        <div
          key={days[i].toISOString()}
          title={`${days[i].toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}: ${count}`}
          className={`w-1.5 rounded-sm transition-all duration-500 ${i === 6 ? 'bg-primary' : 'bg-primary/35'}`}
          style={{ height: `${Math.max(12, (count / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

interface StatProps {
  label: string;
  value: number | null;
  detail: React.ReactNode;
  icon: React.ReactNode;
  tone: string;
  aside?: React.ReactNode;
}

function Stat({ label, value, detail, icon, tone, aside }: StatProps) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 min-w-0">
      <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ${tone}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-2xs font-medium uppercase tracking-wider text-muted-foreground truncate">
          {label}
        </p>
        {value === null ? (
          <Skeleton className="my-1 h-5 w-10" />
        ) : (
          <p className="text-xl font-semibold leading-tight text-foreground tabular-nums">
            {value}
          </p>
        )}
        <p className="text-2xs text-muted-foreground truncate">{detail}</p>
      </div>
      {aside && <div className="ml-auto pl-1 hidden sm:block">{aside}</div>}
    </div>
  );
}

export default function HeaderStats() {
  const [applied, setApplied] = useState<{ count: number; jobs: AppliedJobRecord[] } | null>(null);
  const [extensionJobs, setExtensionJobs] = useState<CollectedJob[]>([]);

  useEffect(() => {
    let active = true;
    const load = () =>
      getAppliedJobs()
        .then((response) => {
          if (!active) return;
          const jobs = Object.values(response.applied ?? {});
          setApplied({ count: response.applied_count ?? jobs.length, jobs });
        })
        .catch(() => {
          if (active) setApplied((current) => current ?? { count: 0, jobs: [] });
        });
    load();
    const interval = setInterval(load, APPLIED_REFRESH_MS);
    window.addEventListener(APPLIED_JOBS_UPDATED_EVENT, load);
    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener(APPLIED_JOBS_UPDATED_EVENT, load);
    };
  }, []);

  useEffect(() => {
    if (!isExtensionConfigured()) return;
    let active = true;
    const load = async () => {
      try {
        const state = await getExtensionState();
        if (active) setExtensionJobs(state.jobs ?? []);
      } catch {
        // Extension closed; keep the last numbers.
      }
    };
    load();
    const interval = setInterval(load, EXTENSION_POLL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const summary = summarize(applied?.jobs ?? []);
  const failed = extensionJobs.filter((job) => job.application_status === 'error').length;
  const submitted = extensionJobs.filter((job) => job.application_status === 'submitted').length;
  const attempts = submitted + failed;
  const successRate = attempts ? Math.round((submitted / attempts) * 100) : null;

  return (
    <div className="card grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border overflow-hidden w-full lg:w-auto lg:min-w-[640px]">
      <Stat
        label="Total applied"
        value={applied ? applied.count : null}
        detail={summary.last ? `Last ${relativeTime(summary.last)}` : 'No applications yet'}
        icon={<BriefcaseBusiness size={17} />}
        tone="bg-success/15 text-success"
        aside={applied && <Sparkline days={summary.days} perDay={summary.perDay} />}
      />
      <Stat
        label="Applied today"
        value={applied ? summary.today : null}
        detail={`${summary.week} in last 7 days`}
        icon={<CalendarCheck size={17} />}
        tone="bg-info/15 text-info"
      />
      <Stat
        label="Failed"
        value={failed}
        detail={successRate === null ? 'No attempts this session' : `${successRate}% success rate`}
        icon={<AlertTriangle size={17} />}
        tone={failed ? 'bg-warning/15 text-warning' : 'bg-muted text-muted-foreground'}
      />
    </div>
  );
}
