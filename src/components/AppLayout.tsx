'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from './Sidebar';
import AppliedJobsSync from './AppliedJobsSync';
import { useTopLoading } from './ui/TopLoadingBar';
import { DashboardSkeleton } from './ui/PageSkeletons';
import { isAuthenticated, logout } from '@/lib/auth';
import { getResume, getToken, isResumeNotFoundError, type SavedResume } from '@/lib/api';
import { firstIncompleteSetupStep, isSetupKnownComplete } from '@/lib/setupStatus';

interface AppLayoutProps {
  children: React.ReactNode;
  /** Placeholder shaped like the page, shown until the first resume check finishes. */
  skeleton?: React.ReactNode;
}

const ResumeContext = createContext<SavedResume | null>(null);

// Pages that need the finished setup (preferences, extension, LinkedIn); an unfinished setup
// reopens onboarding at the first open step instead.
const SETUP_REQUIRED_PATHS = ['/dashboard', '/applied-jobs'];

function needsSetup(pathname: string) {
  return SETUP_REQUIRED_PATHS.some((path) => pathname.startsWith(path));
}

// Last resume check, per login token, so page switches render at once and re-check in the background.
let resumeCache: { token: string | null; resume: SavedResume | null } | null = null;

function cachedResume() {
  return resumeCache && resumeCache.token === getToken() ? resumeCache : null;
}

export function useSavedResume() {
  return useContext(ResumeContext);
}

export default function AppLayout({ children, skeleton = <DashboardSkeleton /> }: AppLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [resume, setResume] = useState<SavedResume | null>(() => cachedResume()?.resume ?? null);
  const [status, setStatus] = useState<'checking' | 'ready' | 'error'>(() =>
    cachedResume() && (!needsSetup(pathname) || isSetupKnownComplete()) ? 'ready' : 'checking'
  );
  const [revalidating, setRevalidating] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!isAuthenticated()) {
      const next = pathname === '/billing' ? `${pathname}${window.location.search}` : '';
      router.replace(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
      return;
    }
    let active = true;
    if (!cachedResume() || (needsSetup(pathname) && !isSetupKnownComplete())) {
      setStatus('checking');
    }
    setRevalidating(true);
    setError('');

    getResume()
      .then(async (savedResume) => {
        if (!active) return;
        if (
          !savedResume ||
          typeof savedResume !== 'object' ||
          !savedResume.resume_information ||
          typeof savedResume.resume_information !== 'object'
        ) {
          setError('Unexpected resume response. Please try again.');
          setStatus('error');
          return;
        }
        resumeCache = { token: getToken(), resume: savedResume };
        const onOnboarding = pathname === '/onboarding';
        // "?new=1" is an intentional visit (new resume, a chosen step); keep it.
        const intentionalOnboarding =
          onOnboarding && new URLSearchParams(window.location.search).get('new') === '1';
        if (!intentionalOnboarding && (onOnboarding || needsSetup(pathname))) {
          const step = await firstIncompleteSetupStep();
          if (!active) return;
          if (!step && onOnboarding) {
            router.replace('/dashboard');
            return;
          }
          if (step) {
            const target = `/onboarding?new=1&step=${step}`;
            if (!onOnboarding) {
              router.replace(target);
              return;
            }
            // Same page: update the URL before onboarding mounts and reads its step.
            window.history.replaceState(window.history.state, '', target);
          }
        }
        setResume(savedResume);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (isResumeNotFoundError(err)) {
          resumeCache = { token: getToken(), resume: null };
          if (pathname !== '/onboarding') {
            router.replace('/onboarding');
            return;
          }
          setResume(null);
          setStatus('ready');
          return;
        }
        // A failed background re-check keeps showing the cached page.
        if (cachedResume() && (!needsSetup(pathname) || isSetupKnownComplete())) return;
        setError(err instanceof Error ? err.message : 'Could not check your account setup.');
        setStatus('error');
      })
      .finally(() => {
        if (active) setRevalidating(false);
      });

    return () => {
      active = false;
    };
  }, [pathname, retryCount, router]);

  useTopLoading(status === 'checking' || revalidating);

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="card max-w-md w-full p-7 text-center">
          <h1 className="text-base font-semibold text-foreground">Account check failed</h1>
          <p className="text-sm text-muted-foreground mt-2">{error}</p>
          <div className="flex justify-center gap-3 mt-5">
            <button className="btn-primary" onClick={() => setRetryCount((count) => count + 1)}>
              Try again
            </button>
            <button
              className="btn-ghost"
              onClick={() => {
                logout();
                router.replace('/login');
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ResumeContext.Provider value={resume}>
      <div className="min-h-screen bg-background flex">
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
        <main
          className="flex-1 min-w-0 content-transition"
          style={{ marginLeft: collapsed ? 64 : 240 }}
        >
          {status === 'ready' && <AppliedJobsSync />}
          {status === 'ready' ? children : skeleton}
        </main>
      </div>
    </ResumeContext.Provider>
  );
}
