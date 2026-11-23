import React from 'react';
import AppLayout from '@/components/AppLayout';
import RoleSwitcher, { ActiveRoleScope } from '@/components/RoleSwitcher';
import AutoApplyPanel from './components/AutoApplyPanel';
import HeaderStats from './components/HeaderStats';
import ResumeBotCard from './components/ResumeBotCard';
import UpgradeBanner from './components/UpgradeBanner';

export default function DashboardPage() {
  return (
    <AppLayout>
      <div className="px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-2xl">
        {/* Page Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
              <RoleSwitcher />
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-60"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
              </span>
              Job search overview · live
            </p>
          </div>
          <HeaderStats />
        </div>

        <UpgradeBanner />

        <ResumeBotCard />

        {/* The job search uses the active role's preferences. */}
        <ActiveRoleScope>
          <AutoApplyPanel />
        </ActiveRoleScope>
      </div>
    </AppLayout>
  );
}
