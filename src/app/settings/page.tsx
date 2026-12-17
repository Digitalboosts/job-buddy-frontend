import React from 'react';
import AppLayout from '@/components/AppLayout';
import GmailCard from './components/GmailCard';

export default function SettingsPage() {
  return (
    <AppLayout>
      <div className="px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-2xl">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-foreground">Settings</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Connect your accounts and manage how JobBuddy tracks your job search.
          </p>
        </div>

        <GmailCard />
      </div>
    </AppLayout>
  );
}
