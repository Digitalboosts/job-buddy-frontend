'use client';

import Link from 'next/link';
import { Crown, RefreshCw } from 'lucide-react';
import {
  useSubscription,
  refreshSubscription,
  formatLimit,
  formatResetAt,
  limitReachedMessage,
} from '@/lib/subscription';
import { formatDate } from '@/lib/billing';
import { Skeleton } from '@/components/ui/LoadingSkeleton';

export default function PlanUsageSummary({ showManageLink = true }: { showManageLink?: boolean }) {
  const state = useSubscription();
  if (state.status === 'loading') return <Skeleton className="mb-6 h-32 w-full rounded-xl" />;
  if (state.status === 'unknown')
    return (
      <div role="alert" className="card mb-6 p-4 text-xs text-danger">
        {state.error}{' '}
        <button onClick={() => void refreshSubscription()} className="ml-2 underline">
          Retry usage
        </button>
      </div>
    );
  const usage = state.usage;
  return (
    <section className="card mb-6 overflow-hidden border-primary/25" aria-label="Plan and usage">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-primary/5 px-5 py-4">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Crown size={17} className="text-primary" />
            {usage.plan.name} plan
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {state.status === 'free'
              ? 'Included automatically. No payment needed.'
              : usage.plan.expires_at
                ? `Expires ${formatDate(usage.plan.expires_at)}`
                : 'Active paid subscription'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void refreshSubscription()}
            className="btn-ghost p-2"
            aria-label="Refresh plan usage"
          >
            <RefreshCw size={14} />
          </button>
          {showManageLink && (
            <Link href="/billing" className="btn-primary px-3 py-2 text-xs">
              {state.status === 'free' ? 'Upgrade plan' : 'Manage plan'}
            </Link>
          )}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3 px-5 py-4">
        {(['day', 'week', 'month'] as const).map((period) => (
          <div key={period}>
            <p className="text-2xs uppercase tracking-wider text-muted-foreground">
              {period === 'day' ? 'Today' : period === 'week' ? 'This week' : 'This month'}
            </p>
            <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
              {usage.used?.[period] ?? '—'}{' '}
              <span className="font-normal text-muted-foreground">
                / {usage.limits ? formatLimit(usage.limits[period]) : '—'}
              </span>
            </p>
            <p className="mt-1 text-2xs text-muted-foreground">
              {usage.remaining
                ? `${formatLimit(usage.remaining[period])} remaining`
                : 'Usage unavailable'}
            </p>
          </div>
        ))}
      </div>
      <p
        className={`border-t border-border px-5 py-3 text-xs ${usage.can_apply === 0 ? 'text-danger' : 'text-muted-foreground'}`}
        role="status"
      >
        {usage.can_apply === 0
          ? limitReachedMessage(usage)
          : usage.can_apply === null
            ? 'Unlimited applications available.'
            : `${usage.can_apply} application${usage.can_apply === 1 ? '' : 's'} available right now.`}
        {usage.can_apply !== 0 && usage.resets_at?.day && (
          <span className="ml-1">Daily reset: {formatResetAt(usage.resets_at.day)}.</span>
        )}
      </p>
    </section>
  );
}
