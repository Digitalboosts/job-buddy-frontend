import React from 'react';
import AppLayout from '@/components/AppLayout';
import JobSearchPanel from './components/JobSearchPanel';

export default function SearchJobsPage() {
  return (
    <AppLayout>
      <div className="px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-2xl">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-foreground">Search jobs</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Search jobs from across the web — no browser extension needed. Match them against your
            resume, then open to apply.
          </p>
        </div>

        <JobSearchPanel />
      </div>
    </AppLayout>
  );
}
