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

// The job platforms an adapter can target. LinkedIn is the only one implemented today;
// the rest are declared so jobs, searches and the UI can be labelled as they are added.
// Keep this list in step with the adapters shipped in the extension.
export type JobPlatform =
  | 'linkedin'
  | 'indeed'
  | 'naukri'
  | 'greenhouse'
  | 'lever'
  | 'workday'
  | 'ashby'
  | 'smartrecruiters'
  | 'icims'
  // Catch-all for the future generic AI form-filler on an unknown site.
  | 'generic';

// Jobs collected before platform tagging existed, and the current LinkedIn-only extension,
// carry no platform; treat anything untagged as LinkedIn.
export const DEFAULT_PLATFORM: JobPlatform = 'linkedin';

export const PLATFORM_LABELS: Record<JobPlatform, string> = {
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  naukri: 'Naukri',
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  workday: 'Workday',
  ashby: 'Ashby',
  smartrecruiters: 'SmartRecruiters',
  icims: 'iCIMS',
  generic: 'Other',
};

/** The platform a job belongs to, defaulting untagged jobs to LinkedIn. */
export function jobPlatform(job: Pick<CollectedJob, 'platform'>): JobPlatform {
  return job.platform ?? DEFAULT_PLATFORM;
}

// Boards whose apply form the extension can drive end-to-end, so auto-pilot (collect → match →
// apply) is offered for them; every other board only collects jobs for manual review. LinkedIn
// always submits; Indeed's walker submits only when Auto-submit is on, otherwise it fills the form
// and stops at the review step for the user to submit.
export const AUTO_APPLY_PLATFORMS: readonly JobPlatform[] = ['linkedin', 'indeed'];

/** Whether auto-pilot can apply on this board, not just collect jobs for review. */
export function supportsAutoApply(platform: JobPlatform): boolean {
  return AUTO_APPLY_PLATFORMS.includes(platform);
}

// Hostname fragments that map an external job URL to the adapter the extension should run. Search
// results are company/ATS pages rather than collected LinkedIn jobs, so the platform is read from
// the posting URL; anything unrecognised falls back to the extension's generic form-filler.
const URL_PLATFORMS: [string, JobPlatform][] = [
  ['linkedin.com', 'linkedin'],
  ['indeed.', 'indeed'],
  ['naukri.com', 'naukri'],
  ['greenhouse.io', 'greenhouse'],
  ['lever.co', 'lever'],
  ['myworkdayjobs.com', 'workday'],
  ['workday.com', 'workday'],
  ['ashbyhq.com', 'ashby'],
  ['smartrecruiters.com', 'smartrecruiters'],
  ['icims.com', 'icims'],
];

/** Best-effort platform for an external posting URL, for the extension's adapter registry. */
export function platformFromUrl(url: string | null | undefined): JobPlatform {
  if (!url) return 'generic';
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return 'generic';
  }
  for (const [needle, platform] of URL_PLATFORMS) {
    if (host.includes(needle)) return platform;
  }
  return 'generic';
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
  /** Which platform to run this search on. Omitted means LinkedIn (DEFAULT_PLATFORM). */
  platform?: JobPlatform;
  term: string;
  location: string;
  maxPages: number;
  maxJobs: number;
  /** LinkedIn's filter vocabulary. Omitted for boards (e.g. Indeed) that search on term + location. */
  filters?: CollectorFilters;
}

export interface CollectorConfig {
  maxTotalJobs?: number;
  /** Default platform for searches that don't set their own. Omitted means LinkedIn. */
  platform?: JobPlatform;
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
  /** Which platform this job came from. Untagged jobs are treated as LinkedIn; use jobPlatform(). */
  platform?: JobPlatform;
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
  'text' | 'textarea' | 'select' | 'radio' | 'checkbox' | 'file' | 'unknown';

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
  job?: Pick<CollectedJob, 'job_id' | 'platform' | 'title' | 'company' | 'location' | 'url'>;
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

export interface ApplyFrame {
  ok: boolean;
  /** The latest apply-tab screenshot as a data URL, or null when none is available yet. */
  frame: string | null;
  /** When the frame was captured (epoch ms), or null. */
  at: number | null;
  /** Whether the extension is actively capturing frames right now. */
  capturing: boolean;
}

/** The latest live screenshot of the apply tab, captured by the extension over the debugger API. */
export function getApplyFrame() {
  return sendToExtension<ApplyFrame>({ type: 'GET_APPLY_FRAME' }, 4000);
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
  maxApplications?: number,
  /**
   * Let the bot press Submit itself. Only Indeed's adapter honours it today (LinkedIn always
   * submits); defaults to false, so the bot fills the form and stops at the review step.
   */
  allowSubmit?: boolean,
  /**
   * The resume tailored to this job (a `file_url` from POST /resume/tailor/). When provided, the
   * bot uploads it at the apply form's resume step instead of the default uploaded resume. Omit to
   * use the default resume.
   */
  tailoredResumeUrl?: string
) {
  return sendToExtension<{ ok: boolean; applicationState?: ApplicationState }>(
    { type: 'START_APPLY', job, profile, backend, maxApplications, allowSubmit, tailoredResumeUrl },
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

export interface PlatformProfileResult {
  ok: boolean;
  /** Which platform this profile is for. Older extensions omit it; treat as LinkedIn. */
  platform?: JobPlatform;
  signedIn?: boolean;
  /** The signed-in member's profile URL on that platform (e.g. a LinkedIn /in/<slug>/ URL). */
  profileUrl?: string;
  error?: string;
}

/** @deprecated LinkedIn-shaped alias kept for existing callers; use PlatformProfileResult. */
export type LinkedInProfileResult = PlatformProfileResult;

/**
 * Reads the signed-in profile for a platform from the browser session; may open a background tab.
 * LinkedIn keeps using the original GET_LINKEDIN_PROFILE message so the shipped extension still
 * works; other platforms use the generic GET_PROFILE that their adapters will answer.
 */
export async function getPlatformProfile(
  platform: JobPlatform = DEFAULT_PLATFORM
): Promise<PlatformProfileResult> {
  const label = PLATFORM_LABELS[platform];
  const message: Record<string, unknown> =
    platform === 'linkedin' ? { type: 'GET_LINKEDIN_PROFILE' } : { type: 'GET_PROFILE', platform };
  const response = await sendToExtension<PlatformProfileResult>(message, 45000).catch(
    (error: Error) => {
      if (error.message === 'EXTENSION_TIMEOUT')
        throw new Error(
          `${label} did not respond. Make sure the JobBuddy extension is up to date and try again.`
        );
      throw error;
    }
  );
  if (!response || typeof response.signedIn !== 'boolean')
    throw new Error(
      `This extension version cannot connect ${label}. Update or reload JobBuddy from chrome://extensions.`
    );
  // Guarantee the result is tagged with its platform even when an older extension omits it.
  return { platform, ...response };
}

/** Convenience wrapper for the LinkedIn connect flow; see getPlatformProfile. */
export function getLinkedInProfile(): Promise<PlatformProfileResult> {
  return getPlatformProfile('linkedin');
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
