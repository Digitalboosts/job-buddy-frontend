// Reports confirmed extension submissions to POST /jobs/applied/; retries failed saves.
import {
  ApiError,
  addAppliedJobs,
  getAppliedJobs,
  getToken,
  type AppliedJobRecord,
  type SubscriptionUsage,
} from './api';
import { getSession } from './auth';
import type { ApplicationState, CollectedJob } from './extensionBridge';

export const APPLIED_JOBS_UPDATED_EVENT = 'jobbuddy:applied-jobs-updated';
const PENDING_KEY = 'jobbuddy_pending_applied_jobs';
type SubmittedJob = NonNullable<ApplicationState['job']> & Partial<CollectedJob>;

interface SyncSession {
  token: string;
  storageKey: string | null;
  reported: Set<string>;
  pending: Map<string, AppliedJobRecord>;
  seeded: boolean;
  inFlight: Promise<void> | null;
  quotaError: ApiError | null;
  retryAt: number;
}

let currentSession: SyncSession | null = null;

function persistPending(session: SyncSession) {
  if (!session.storageKey) return;
  try {
    if (session.pending.size) {
      window.localStorage.setItem(
        session.storageKey,
        JSON.stringify([...session.pending.values()])
      );
    } else {
      window.localStorage.removeItem(session.storageKey);
    }
  } catch {
    // The in-memory queue still retries when browser storage is unavailable/full.
  }
}

function sessionFor(token: string): SyncSession {
  if (currentSession?.token === token) return currentSession;
  const userId = getSession()?.id;
  const storageKey = userId == null ? null : `${PENDING_KEY}:${userId}`;
  const pending = new Map<string, AppliedJobRecord>();
  if (storageKey) {
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(saved)) {
        for (const job of saved) {
          if (job && typeof job.job_id === 'string' && job.applied_status === true) {
            pending.set(job.job_id, job);
          }
        }
      }
    } catch {
      // Ignore malformed storage and rebuild from the extension's confirmed submissions.
    }
  }
  currentSession = {
    token,
    storageKey,
    reported: new Set(),
    pending,
    seeded: false,
    inFlight: null,
    quotaError: null,
    retryAt: 0,
  };
  return currentSession;
}

// LinkedIn's location line also carries "- 2 minutes ago - 0 applicants" and hirer notes;
// the full text stays in posted_text.
function cleanLocation(value: unknown) {
  const firstLine = String(value ?? '').split('\n')[0];
  return firstLine.split(/\s+[-·]\s+/)[0].trim();
}

// The full collected job, as sent to jobs/match/, plus the applied fields. The extension's
// own apply tracking is left out: applied_status/applied_at replace it.
function toRecord(job: SubmittedJob, timestamp?: string): AppliedJobRecord {
  const {
    application_status: _status,
    application_error: _error,
    application_updated_at: _updatedAt,
    ...details
  } = job;
  return {
    ...details,
    job_id: String(job.job_id),
    location: cleanLocation(job.location),
    url: job.url || `https://www.linkedin.com/jobs/view/${job.job_id}`,
    applied_status: true,
    applied_at: timestamp || new Date().toISOString(),
    match_score: job.match?.score ?? null,
  };
}

export function syncSubmittedJobs(
  jobs: CollectedJob[],
  application?: ApplicationState,
  usage?: SubscriptionUsage
): Promise<void> {
  const token = getToken();
  if (!token) return Promise.resolve();
  const session = sessionFor(token);
  const submitted: SubmittedJob[] = jobs.filter((job) => job.application_status === 'submitted');
  // Older runs can report success in applicationState without updating the collected row.
  if (application?.status === 'submitted' && application.job?.job_id) {
    const collected = jobs.find((job) => String(job.job_id) === String(application.job?.job_id));
    submitted.push({ ...collected, ...application.job, application_status: 'submitted' });
  }
  for (const job of submitted) {
    const id = String(job.job_id || '');
    if (!id || session.reported.has(id) || session.pending.has(id)) continue;
    const updatedAt =
      typeof job.application_updated_at === 'string'
        ? job.application_updated_at
        : String(application?.job?.job_id) === id
          ? application?.updatedAt
          : undefined;
    const timestamp = updatedAt && !Number.isNaN(Date.parse(updatedAt)) ? updatedAt : undefined;
    session.pending.set(id, toRecord(job, timestamp));
  }
  persistPending(session);
  if (session.inFlight) return session.inFlight;
  if (!session.pending.size) return Promise.resolve();
  if (session.quotaError) {
    if (
      (usage && (usage.can_apply === null || usage.can_apply > 0)) ||
      Date.now() >= session.retryAt
    ) {
      session.quotaError = null;
    } else {
      return Promise.reject(session.quotaError);
    }
  }

  function pauseOnQuota(error: ApiError) {
    session.quotaError = error;
    const reset = Date.parse(error.usage?.resets_at?.day || '');
    session.retryAt = Math.max(Date.now() + 30000, Number.isNaN(reset) ? 0 : reset);
  }

  session.inFlight = (async () => {
    try {
      if (!session.seeded) {
        const existing = await getAppliedJobs();
        if (getToken() !== token) return;
        for (const [id, job] of Object.entries(existing.applied ?? {})) {
          if (job.applied_status !== false) session.reported.add(String(job.job_id || id));
        }
        session.seeded = true;
      }
      // A poll can enqueue another submission while the previous batch is being saved.
      while (session.pending.size && getToken() === token) {
        for (const id of session.reported) session.pending.delete(id);
        persistPending(session);
        const fresh = [...session.pending.values()];
        if (!fresh.length) break;
        const job = fresh[0];
        let result;
        try {
          // A multi-job POST can be rejected entirely when only one slot remains.
          result = await addAppliedJobs([job]);
        } catch (error) {
          console.error('[jobs/applied] POST failed:', error, {
            status: error instanceof ApiError ? error.status : undefined,
            usage: error instanceof ApiError ? error.usage : undefined,
          });
          if (error instanceof ApiError && error.status === 429) pauseOnQuota(error);
          throw error;
        }
        session.reported.add(job.job_id);
        session.pending.delete(job.job_id);
        persistPending(session);
        window.dispatchEvent(new Event(APPLIED_JOBS_UPDATED_EVENT));
        if (result.usage?.can_apply === 0 && session.pending.size) {
          const error = new ApiError(
            'You have reached the application limit of your plan.',
            429,
            result.usage
          );
          pauseOnQuota(error);
          throw error;
        }
      }
    } finally {
      session.inFlight = null;
    }
  })();
  return session.inFlight;
}
