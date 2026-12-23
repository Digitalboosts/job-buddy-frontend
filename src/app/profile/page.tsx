import React from 'react';
import AppLayout from '@/components/AppLayout';
import ProfileDetailsForm from './components/ProfileDetailsForm';
import { ProfileSkeleton } from '@/components/ui/PageSkeletons';

export default function ProfilePage() {
  return (
    <AppLayout skeleton={<ProfileSkeleton />}>
      <div className="px-6 xl:px-8 2xl:px-10 py-6 max-w-screen-lg">
        <div className="mb-6">
          <h1 className="text-xl font-semibold text-foreground">Profile</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Your job platform, profile link, and saved answers to application questions
          </p>
        </div>

        <ProfileDetailsForm />
      </div>
    </AppLayout>
  );
}
