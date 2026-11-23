import React from 'react';
import AppLayout from '@/components/AppLayout';
import BillingView from './components/BillingView';
import { BillingSkeleton } from '@/components/ui/PageSkeletons';

export default function BillingPage() {
  return (
    <AppLayout skeleton={<BillingSkeleton />}>
      <div className="px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-xl">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-foreground">Plan &amp; Billing</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Your plan, allowance and upgrade options
          </p>
        </div>

        <BillingView />
      </div>
    </AppLayout>
  );
}
