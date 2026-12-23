'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { ApiError, getMe, getToken, SUBSCRIPTION_USAGE_EVENT, type SubscriptionUsage } from './api';

export type SubscriptionState =
  | { status: 'loading' }
  | { status: 'active' | 'free'; usage: SubscriptionUsage }
  | { status: 'unknown'; error: string };

const LOADING: SubscriptionState = { status: 'loading' };
let state: SubscriptionState = LOADING;
let loadedFor: string | null = null;
let revision = 0;
let inFlight: { token: string | null; promise: Promise<SubscriptionState> } | null = null;
const listeners = new Set<() => void>();

function setState(next: SubscriptionState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function validUsage(usage: SubscriptionUsage) {
  return (
    usage &&
    (usage.can_apply === null || (typeof usage.can_apply === 'number' && usage.can_apply >= 0)) &&
    usage.plan
  );
}

export function getSubscriptionSnapshot(): SubscriptionState {
  return loadedFor === getToken() ? state : LOADING;
}

export function updateSubscriptionUsage(usage: SubscriptionUsage, token = getToken()) {
  // DEBUG: remove after verifying can_apply updates from jobs/applied/.
  console.log('[usage] update from response:', usage?.can_apply, usage);
  if (!token || token !== getToken() || !validUsage(usage)) return;
  if (loadedFor === token && 'usage' in state && state.usage === usage) return;
  loadedFor = token;
  revision++;
  setState({ status: usage.has_subscription ? 'active' : 'free', usage });
}

export function refreshSubscription(): Promise<SubscriptionState> {
  const token = getToken();
  if (inFlight?.token === token) return inFlight.promise;
  if (loadedFor !== token) setState(LOADING);
  const startedRevision = revision;
  const request = { token, promise: Promise.resolve(LOADING) };
  request.promise = getMe()
    .then((profile): SubscriptionState => {
      if (!validUsage(profile.subscription))
        throw new Error('Could not read your plan limits. Please retry.');
      return {
        status: profile.has_subscription ? 'active' : 'free',
        usage: { ...profile.subscription, has_subscription: profile.has_subscription },
      };
    })
    .catch((error): SubscriptionState => ({
      status: 'unknown',
      error: error instanceof Error ? error.message : 'Could not load plan usage.',
    }))
    .then((next) => {
      if (token !== getToken()) return LOADING;
      // A POST/429 that finished after this GET started contains newer usage.
      if (startedRevision !== revision && loadedFor === token) return state;
      loadedFor = token;
      setState(next);
      return next;
    })
    .finally(() => {
      if (inFlight === request) inFlight = null;
    });
  inFlight = request;
  return request.promise;
}

function onUsage(event: Event) {
  const { usage, token } = (event as CustomEvent<{ usage: SubscriptionUsage; token: string }>)
    .detail;
  updateSubscriptionUsage(usage, token);
}

function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener(SUBSCRIPTION_USAGE_EVENT, onUsage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener(SUBSCRIPTION_USAGE_EVENT, onUsage);
  };
}

export function useSubscription(): SubscriptionState {
  const current = useSyncExternalStore(subscribe, getSubscriptionSnapshot, () => LOADING);
  useEffect(() => {
    if (loadedFor !== getToken()) void refreshSubscription();
    const refresh = () => {
      void refreshSubscription();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
    };
  }, []);
  return current;
}

export function isSubscriptionRequiredError(error: unknown) {
  return error instanceof ApiError && [402, 403, 429].includes(error.status);
}

export function formatResetAt(value?: string) {
  if (!value || Number.isNaN(Date.parse(value))) return 'the next plan reset';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(value));
}

export function limitReachedMessage(usage: SubscriptionUsage) {
  return `Limit reached, resets at ${formatResetAt(usage.resets_at?.day)}.`;
}

// Tailored resumes left this month. null means unlimited; undefined if the backend did not send the
// field yet (treated as "not blocked" by the callers below).
export function tailorResumesLeft(usage: SubscriptionUsage): number | null | undefined {
  return usage.remaining?.tailor_resumes;
}

// Only 0 blocks the tailor action — null (unlimited) and undefined (field absent) do not.
export function tailorLimitReached(usage: SubscriptionUsage) {
  return usage.remaining?.tailor_resumes === 0;
}

export function tailorLimitReachedMessage(usage: SubscriptionUsage) {
  return `Monthly tailored resume limit reached, resets ${formatResetAt(usage.resets_at?.month)}.`;
}

// How many of `requested` jobs can be tailored right now. The tailor API is all-or-nothing: if a
// batch asks for more than what's left, it returns 429 and generates NOTHING. So any single-click
// "tailor all" / auto-apply flow must cap its batch to this before calling tailorResume(), rather
// than sending every job and losing the whole request.
// null limit (unlimited) or an absent field means "no cap" — tailor all `requested`.
export function tailorableCount(usage: SubscriptionUsage, requested: number) {
  const left = usage.remaining?.tailor_resumes;
  if (left === null || left === undefined) return requested;
  return Math.max(0, Math.min(requested, left));
}

// Message for when a batch had to be trimmed to fit the remaining quota (future "tailor all" flow).
export function tailorBatchCappedMessage(
  requested: number,
  allowed: number,
  usage: SubscriptionUsage
) {
  if (allowed === 0) return tailorLimitReachedMessage(usage);
  return `Tailoring ${allowed} of ${requested} job${requested === 1 ? '' : 's'} — only ${allowed} tailored resume${allowed === 1 ? '' : 's'} left this month.`;
}

export function formatLimit(value: number | null) {
  return value === null ? 'Unlimited' : String(value);
}

export function planFeatureLabel(feature: string) {
  const labels: Record<string, string> = {
    linkedin_auto_apply: 'LinkedIn application assistant',
    tailored_resume: 'Tailored resumes',
    dashboard_tracking: 'Dashboard tracking',
    cover_letter: 'Cover letters',
    application_tracking: 'Application tracking',
    email_support: 'Email support',
  };
  return (
    labels[feature] || feature.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
  );
}
