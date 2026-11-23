// Talks to the "LinkedIn Job Collector" Chrome extension via chrome.runtime.sendMessage.
// Works without a content script because the extension lists this site under
// manifest.json -> externally_connectable, which makes window.chrome.runtime available here.

import { PUBLISHED_EXTENSION_ID } from './extensionConfig';

const EXTENSION_IDS = Array.from(
  new Set(
    [process.env.NEXT_PUBLIC_LINKEDIN_EXTENSION_ID?.trim(), PUBLISHED_EXTENSION_ID].filter(
      (id): id is string => Boolean(id)
    )
  )
);
const CONNECTED_EXTENSION_KEY = 'jobbuddy_connected_extension';
let connectedExtensionId: string | null = null;

// Builds that run announce.js post their own ID to JobBuddy pages, so an unpacked copy loaded
// from any folder is found next to the Web Store build without configuring its ID.
const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;
const announcedExtensionIds = new Set<string>();

if (typeof window !== 'undefined') {
  window.addEventListener('message', (event) => {
    const data = event.data as { type?: unknown; id?: unknown } | null;
    if (event.source !== window || data?.type !== 'JOBBUDDY_EXTENSION_ID') return;
    if (typeof data.id === 'string' && EXTENSION_ID_PATTERN.test(data.id)) {
      announcedExtensionIds.add(data.id);
    }
  });
}

function discoverExtensionIds(): Promise<string[]> {
  window.postMessage({ type: 'JOBBUDDY_EXTENSION_ID_REQUEST' }, window.location.origin);
  return new Promise((resolve) => setTimeout(() => resolve([...announcedExtensionIds]), 150));
}

function preferredExtensionId(): string {
  if (connectedExtensionId) return connectedExtensionId;
  if (typeof window !== 'undefined') {
    try {
      // Saved only after a successful PING, possibly to an announced ID.
      const saved = window.sessionStorage.getItem(CONNECTED_EXTENSION_KEY);
      if (saved && EXTENSION_ID_PATTERN.test(saved)) return saved;
    } catch {
      // Detection still works when browser storage is unavailable.
    }
  }
  return EXTENSION_IDS[0];
}

export interface CollectorFilters {
  easyApply: boolean;
  jobType: string[];
  datePosted: string;
  sortBy: string;
  experienceLevel?: string[];
  workplaceType?: string[];
}

export interface CollectorSearch {
  term: string;
  location: string;
  maxPages: number;
  maxJobs: number;
  filters: CollectorFilters;
}

export interface CollectorConfig {
  maxTotalJobs?: number;
  searches: CollectorSearch[];
  configuredExperienceYears: number;
  delayMs: number;
  application?: {
    enabled: boolean;
    maxApplications?: number;
    profile: ApplicationProfile;
    backend: ApplicationBackendContext;
  };
}

export interface CollectedJob {
  job_id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  collection_status: string;
  description?: string;
  configured_experience_years?: number;
  match?: { job_id: string; score: number | null; status: string } | null;
  [key: string]: unknown;
}

export type ApplicationQuestionType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'file'
  | 'unknown';

export interface ApplicationQuestionOption {
  value: string;
  label: string;
}

export interface ApplicationQuestion {
  key: string;
  label: string;
  type: ApplicationQuestionType;
  required: boolean;
  options?: ApplicationQuestionOption[];
  placeholder?: string;
}

export interface ApplicationFileAnswer {
  name: string;
  type: string;
  dataUrl: string;
}

export type ApplicationAnswerValue = string | boolean | string[] | ApplicationFileAnswer | null;

export interface ApplicationProfile {
  name?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  targetRole?: string;
  experienceYears?: number;
  skills?: string[];
  summary?: string;
  raw?: Record<string, unknown>;
}

export interface ApplicationBackendContext {
  apiBaseUrl: string;
  token: string;
  answerEndpoint: string;
  resumeEndpoint: string;
  /** The selected resume profile; send it as `profile_id` to the answer, resume and tailor APIs. */
  profileId?: number;
  preferences?: Record<string, unknown>;
}

export type ApplicationStatus =
  | 'idle'
  | 'opening'
  | 'filling'
  | 'needs_answers'
  | 'submitting'
  /** The user took over the form; the bot waits for Resume. */
  | 'paused'
  /** The user chose to finish and submit the application themselves. */
  | 'manual'
  | 'submitted'
  | 'error';

export interface ApplicationState {
  status: ApplicationStatus;
  job?: Pick<CollectedJob, 'job_id' | 'title' | 'company' | 'location' | 'url'>;
  questions?: ApplicationQuestion[];
  error?: string;
  updatedAt?: string;
}

export interface RunState {
  status: 'idle' | 'starting' | 'running' | 'completed' | 'stopped' | 'error';
  collected?: number;
  phase?: string;
  submitted?: number;
  failed?: number;
  applicationLimit?: number;
  error?: string;
  page?: number;
  searchTerm?: string;
  startedAt?: string;
  completedAt?: string;
  stoppedAt?: string;
}

export interface ExtensionState {
  config?: CollectorConfig;
  jobs?: CollectedJob[];
  runState?: RunState;
  applicationState?: ApplicationState;
}

interface MinimalChromeRuntime {
  lastError?: { message?: string };
  sendMessage: (
    extensionId: string,
    message: Record<string, unknown>,
    callback: (response: unknown) => void
  ) => void;
}

function getRuntime(): MinimalChromeRuntime | null {
  if (typeof window === 'undefined') return null;
  const runtime = (window as unknown as { chrome?: { runtime?: MinimalChromeRuntime } }).chrome
    ?.runtime;
  return runtime ?? null;
}

export function isExtensionConfigured(): boolean {
  return EXTENSION_IDS.length > 0;
}

function sendToExtension<T>(
  message: Record<string, unknown>,
  timeoutMs = 8000,
  extensionId = preferredExtensionId()
): Promise<T> {
  return new Promise((resolve, reject) => {
    const runtime = getRuntime();
    if (!runtime) {
      reject(new Error('EXTENSION_NOT_FOUND'));
      return;
    }
    const timer = setTimeout(() => reject(new Error('EXTENSION_TIMEOUT')), timeoutMs);
    try {
      runtime.sendMessage(extensionId, message, (raw: unknown) => {
        clearTimeout(timer);
        const response = raw as (T & { ok?: boolean; error?: string }) | undefined;
        if (runtime.lastError) {
          reject(new Error(runtime.lastError.message || 'EXTENSION_NOT_FOUND'));
          return;
        }
        if (response && response.ok === false) {
          reject(new Error(response.error || 'EXTENSION_ERROR'));
          return;
        }
        resolve(response as T);
      });
    } catch (error) {
      clearTimeout(timer);
      reject(error instanceof Error ? error : new Error('EXTENSION_ERROR'));
    }
  });
}

export async function pingExtension(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const announced = await discoverExtensionIds();
  const candidates = Array.from(
    new Set([
      ...(connectedExtensionId ? [connectedExtensionId] : []),
      ...announced,
      preferredExtensionId(),
      ...EXTENSION_IDS,
    ])
  );
  for (const extensionId of candidates) {
    try {
      const response = await sendToExtension<unknown>({ type: 'PING' }, 2500, extensionId);
      if (!response) continue;
      connectedExtensionId = extensionId;
      try {
        window.sessionStorage.setItem(CONNECTED_EXTENSION_KEY, extensionId);
      } catch {
        // Keep the connected ID in memory if storage is blocked.
      }
      return true;
    } catch {
      // Try the next build: announced, configured development or Web Store.
    }
  }
  connectedExtensionId = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(CONNECTED_EXTENSION_KEY);
    } catch {
      // Storage may be blocked.
    }
  }
  return false;
}

export function runSearch(config: CollectorConfig) {
  return sendToExtension<{ ok: boolean; status?: string }>({ type: 'RUN_SEARCH', config });
}

export function getExtensionState() {
  return sendToExtension<ExtensionState>({ type: 'GET_STATE' });
}

export function stopExtension() {
  return sendToExtension<{ ok: boolean }>({ type: 'STOP' });
}

export function downloadCollectedJobs() {
  return sendToExtension<{ ok: boolean }>({ type: 'DOWNLOAD' });
}

export function startJobApplication(
  job: CollectedJob,
  profile: ApplicationProfile,
  backend?: ApplicationBackendContext,
  maxApplications?: number
) {
  return sendToExtension<{ ok: boolean; applicationState?: ApplicationState }>(
    { type: 'START_APPLY', job, profile, backend, maxApplications },
    15000
  );
}

export function submitApplicationAnswers(answers: Record<string, ApplicationAnswerValue>) {
  return sendToExtension<{ ok: boolean; applicationState?: ApplicationState }>(
    { type: 'SUBMIT_ANSWERS', answers },
    15000
  );
}

export function clearApplicationState() {
  return sendToExtension<{ ok: boolean }>({ type: 'CLEAR_APPLICATION' });
}

export interface LinkedInProfileResult {
  ok: boolean;
  signedIn?: boolean;
  /** "https://www.linkedin.com/in/<slug>/" of the member signed in to LinkedIn in this browser. */
  profileUrl?: string;
  error?: string;
}

/** Reads the profile URL from the browser's LinkedIn session; may open a background tab. */
export async function getLinkedInProfile() {
  const response = await sendToExtension<LinkedInProfileResult>(
    { type: 'GET_LINKEDIN_PROFILE' },
    45000
  ).catch((error: Error) => {
    if (error.message === 'EXTENSION_TIMEOUT')
      throw new Error(
        'LinkedIn did not respond. Make sure the JobBuddy extension is up to date and try again.'
      );
    throw error;
  });
  if (!response || typeof response.signedIn !== 'boolean')
    throw new Error(
      'This extension version cannot connect LinkedIn. Update or reload JobBuddy from chrome://extensions.'
    );
  return response;
}

export function saveJobMatches(jobs: CollectedJob[]) {
  return sendToExtension<{ ok: boolean; jobs: CollectedJob[] }>({ type: 'SAVE_JOB_MATCHES', jobs });
}

export async function clearCollectedJobs() {
  const response = await sendToExtension<{ ok: boolean }>({ type: 'CLEAR_JOBS' }, 15000);
  if (!response?.ok)
    throw new Error(
      'Clear Jobs is not supported by this extension version. Reload the LinkedIn extension from chrome://extensions.'
    );
  const state = await getExtensionState();
  if (!state || !Array.isArray(state.jobs) || state.jobs.length > 0) {
    throw new Error(
      'Extension storage was not cleared. Reload the extension and press Clear Jobs again.'
    );
  }
  return response;
}
