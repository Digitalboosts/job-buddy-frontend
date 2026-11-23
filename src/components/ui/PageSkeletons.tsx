import React from 'react';
import { Skeleton } from './LoadingSkeleton';

// Placeholders shaped like each page, shown with the top loading bar until data arrives.

function PageShell({ children, width = 'max-w-screen-2xl' }: { children: React.ReactNode; width?: string }) {
  return (
    <div className={`px-6 xl:px-8 2xl:px-10 py-6 ${width}`} aria-busy="true" aria-label="Loading">
      {children}
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="mb-6 space-y-2">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-3 w-72 max-w-full" />
    </div>
  );
}

function PaneSkeleton() {
  return (
    <div className="flex items-start gap-4 p-5 sm:p-6">
      <Skeleton className="h-11 w-11 flex-shrink-0 rounded-xl" />
      <div className="flex-1 space-y-2.5">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-5 w-48 max-w-full" />
        <Skeleton className="h-3 w-64 max-w-full" />
        <div className="flex gap-1.5 pt-1">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <PageShell>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-3 w-56" />
        </div>
        <div className="card grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-border w-full lg:w-auto lg:min-w-[640px]">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-9 w-9 rounded-lg flex-shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="h-2.5 w-20" />
                <Skeleton className="h-5 w-10" />
                <Skeleton className="h-2.5 w-24" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card mb-6 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-border">
        <PaneSkeleton />
        <PaneSkeleton />
      </div>

      <div className="card mb-6 overflow-hidden">
        <div className="flex items-center justify-between border-b border-border p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
          </div>
          <Skeleton className="h-6 w-20 rounded-full" />
        </div>
        <div className="grid grid-cols-3 gap-2 px-5 py-4 sm:px-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <Skeleton className="h-7 w-7 rounded-full flex-shrink-0" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
        <div className="px-5 pb-5 sm:px-6 space-y-4">
          <Skeleton className="h-[60px] w-full rounded-xl" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-28 rounded-full" />
            ))}
          </div>
        </div>
      </div>
    </PageShell>
  );
}

export function ProfileFormSkeleton() {
  return (
    <div className="card p-5 sm:p-6 space-y-6" aria-busy="true" aria-label="Loading profile details">
      <div className="space-y-1.5">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-72 max-w-full" />
          </div>
          <Skeleton className="h-8 w-28" />
        </div>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-8" />
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <Skeleton className="h-9 w-32" />
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <PageShell width="max-w-screen-lg">
      <HeaderSkeleton />
      <ProfileFormSkeleton />
    </PageShell>
  );
}

export function AppliedJobsTableSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading applied jobs">
      <div className="flex items-center gap-3 mb-4">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-7 w-20 ml-auto" />
      </div>
      <div className="rounded-lg border border-border overflow-hidden">
        <div className="bg-muted px-4 py-3 grid grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-3 w-16" />
          ))}
        </div>
        {Array.from({ length: 6 }).map((_, row) => (
          <div key={row} className="px-4 py-3.5 grid grid-cols-6 gap-4 border-t border-border">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-8" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AppliedJobsSkeleton() {
  return (
    <PageShell>
      <HeaderSkeleton />
      <AppliedJobsTableSkeleton />
    </PageShell>
  );
}

export function OnboardingSkeleton() {
  return (
    <PageShell>
      <HeaderSkeleton />
      <div className="max-w-2xl mx-auto mb-8 flex items-center justify-center gap-4">
        <Skeleton className="h-8 w-8 rounded-full" />
        <Skeleton className="h-1 w-24" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
      <div className="max-w-2xl mx-auto card p-8 sm:p-10 space-y-5">
        <Skeleton className="h-5 w-48 mx-auto" />
        <Skeleton className="h-3 w-72 max-w-full mx-auto" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-10 w-40 mx-auto" />
      </div>
    </PageShell>
  );
}

export function BillingSkeleton() {
  return (
    <PageShell width="max-w-screen-xl">
      <HeaderSkeleton />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
        <Skeleton className="h-[440px] w-full rounded-xl" />
      </div>
    </PageShell>
  );
}
