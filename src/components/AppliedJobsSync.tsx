'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { syncSubmittedJobs } from '@/lib/appliedJobsSync';
import { getExtensionState } from '@/lib/extensionBridge';
import { ApiError, type SubscriptionUsage } from '@/lib/api';
import { useSubscription, limitReachedMessage } from '@/lib/subscription';

// Keep saving/retrying on every authenticated app page, including Applied Jobs.
export default function AppliedJobsSync() {
  const [error, setError] = useState('');
  const subscription = useSubscription();
  const usage = useRef<SubscriptionUsage | undefined>(undefined);
  usage.current = 'usage' in subscription ? subscription.usage : undefined;
  useEffect(() => {
    let active = true;
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    async function sync() {
      if (!active || busy) return;
      busy = true;
      clearTimeout(timer);
      try {
        // Retry queued saves even with the extension disconnected or collected jobs cleared.
        await syncSubmittedJobs([], undefined, usage.current);
        let state;
        try {
          state = await getExtensionState();
        } catch {
          // Missing extension is expected on mobile/other browsers.
        }
        if (!active) return;
        if (state) await syncSubmittedJobs(state.jobs ?? [], state.applicationState, usage.current);
        if (active) setError('');
      } catch (err) {
        if (active)
          setError(
            err instanceof ApiError && err.status === 429
              ? `${err.message} ${err.usage ? limitReachedMessage(err.usage) : ''} Pending saves will retry when your allowance resets or you upgrade.`
              : `Application submitted, but saving to Applied Jobs failed: ${err instanceof Error ? err.message : 'Please check your connection.'} Retrying automatically.`
          );
      } finally {
        busy = false;
        if (active) timer = setTimeout(sync, 2000);
      }
    }
    void sync();
    window.addEventListener('focus', sync);
    window.addEventListener('online', sync);
    return () => {
      active = false;
      clearTimeout(timer);
      window.removeEventListener('focus', sync);
      window.removeEventListener('online', sync);
    };
  }, []);

  if (!error) return null;
  return (
    <div
      role="alert"
      className="mx-6 mt-4 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/10 p-3 text-xs text-danger"
    >
      <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p>{error}</p>
    </div>
  );
}
