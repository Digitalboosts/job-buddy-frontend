import React from 'react';
import AppLayout from '@/components/AppLayout';
import AppliedJobsTable from './components/AppliedJobsTable';
import { AppliedJobsSkeleton } from '@/components/ui/PageSkeletons';

export default function AppliedJobsPage() {
  return (
    <AppLayout skeleton={<AppliedJobsSkeleton />}>
      <div className="px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-2xl">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-foreground">Applications</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Every job the LinkedIn Apply Bot has submitted
          </p>
        </div>

        <AppliedJobsTable />
      </div>
    </AppLayout>
  );
}
