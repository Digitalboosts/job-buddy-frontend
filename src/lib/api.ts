// JobBuddy backend client — http://20.244.10.52:9090/ehatech/jobbuddy
// See the API reference for the exact request/response shapes; every path below keeps
// the trailing slash the backend requires.

export const JOBPILOT_API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://20.244.10.52:9090/ehatech/jobbuddy'
).replace(/\/$/, '');

export const API_BASE_URL = typeof window === 'undefined' ? JOBPILOT_API_BASE_URL : '/api/jobpilot';

const TOKEN_KEY = 'jobbuddy_token';
// Same key as src/lib/auth.ts; kept here so a 401 can end the session without a circular import.
const SESSION_KEY = 'jobbuddy_session';
export const SUBSCRIPTION_USAGE_EVENT = 'jobbuddy:subscription-usage';

export interface SubscriptionUsage {
  has_subscription: boolean;
  plan: { id: number; name: string; expires_at: string | null };
  limits: {
    day: number | null;
    week: number | null;
    month: number | null;
    resume_profiles: number | null;
    // Monthly tailored-resume cap. null means unlimited.
    tailor_resumes: number | null;
  };
  used: {
    day: number;
    week: number;
    month: number;
    resume_profiles: number;
    tailor_resumes: number;
  };
  remaining: {
    day: number | null;
    week: number | null;
    month: number | null;
    resume_profiles: number | null;
    // Tailored resumes left this month. 0 means the tailor action is out of quota; null is unlimited.
    tailor_resumes: number | null;
  };
  resets_at: { day: string; week: string; month: string };
  can_apply: number | null;
}

export interface ProfileResponse {
  user: AuthUser;
  has_subscription: boolean;
  subscription: SubscriptionUsage;
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY);
}

/** Error from the JobPilot API; `status` is the HTTP status (e.g. 409 for "already subscribed"). */
export class ApiError extends Error {
  status: number;
  usage?: SubscriptionUsage;
  /** Seconds to wait before retrying, from the `Retry-After` header (e.g. on a 503 "busy"). */
  retryAfter?: number;

  constructor(message: string, status: number, usage?: SubscriptionUsage, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.usage = usage;
    this.retryAfter = retryAfter;
  }
}

/** Parses a `Retry-After` header (delay-seconds or HTTP-date) into whole seconds from now. */
function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds));
  const when = Date.parse(value);
  if (!Number.isNaN(when)) return Math.max(0, Math.round((when - Date.now()) / 1000));
  return undefined;
}

async function apiFetch<T>(path: string, options: RequestInit = {}, auth = false): Promise<T> {
  const requestToken = auth ? getToken() : null;
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = requestToken;
    if (!token) throw new Error('Please log in.');
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new Error('Could not reach the JobPilot server. Check your network/CORS settings.');
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body (e.g. some error responses) — leave data as null
  }

  if (auth && response.status === 401) {
    if (requestToken !== getToken()) throw new ApiError('Your previous session has expired.', 401);
    clearToken();
    window.localStorage.removeItem(SESSION_KEY);
    if (window.location.pathname !== '/login') window.location.replace('/login');
    throw new Error('Your session has expired. Please log in again.');
  }

  const message =
    data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
      ? data.error
      : undefined;
  const usage =
    data && typeof data === 'object' && 'usage' in data
      ? (data.usage as SubscriptionUsage | undefined)
      : undefined;
  if (usage && typeof window !== 'undefined' && requestToken === getToken()) {
    window.dispatchEvent(
      new CustomEvent(SUBSCRIPTION_USAGE_EVENT, { detail: { usage, token: requestToken } })
    );
  }
  if (!response.ok || message) {
    throw new ApiError(
      message || `Request failed (${response.status}).`,
      response.status,
      usage,
      parseRetryAfter(response.headers.get('Retry-After'))
    );
  }
  return data as T;
}

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
}

export interface AuthResponse {
  message: string;
  token: string;
  token_type: string;
  expires_in: number;
  user: AuthUser;
}

export function registerUser(payload: {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
}) {
  return apiFetch<AuthResponse>('/register/', { method: 'POST', body: JSON.stringify(payload) });
}

export function loginUser(payload: { email: string; password: string }) {
  return apiFetch<AuthResponse>('/login/', { method: 'POST', body: JSON.stringify(payload) });
}

export function getMe() {
  return apiFetch<ProfileResponse>('/profile/', { method: 'GET', cache: 'no-store' }, true);
}

export interface ResumeInfo {
  name?: string;
  phone?: string;
  email?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  target_role?: string;
  experience_years?: number;
  skills?: string[];
  job_titles?: string[];
  key_experience?: string[];
  education?: string;
}

export interface SavedResume {
  user_id: number;
  name: string;
  phone_number: string;
  resume_information: ResumeInfo;
  /** Files saved by /resume/extract/: URLs or { url, uploaded_at } records, oldest first. */
  uploaded_resume_urls?: unknown;
  created_at: string;
  updated_at: string;
}

type ResumeFileEntry =
  string | { url?: string; resume_url?: string; file_url?: string; uploaded_at?: string };

/** The newest uploaded resume file, picked the same way the extension picks it for LinkedIn. */
export function latestResumeFileUrl(
  resume: { uploaded_resume_urls?: unknown; resume_information?: ResumeInfo } | null | undefined
): string | null {
  const value =
    resume?.uploaded_resume_urls ??
    (resume?.resume_information as { uploaded_resume_urls?: unknown } | undefined)
      ?.uploaded_resume_urls;
  const entries = (Array.isArray(value) ? value : [value])
    .map((entry: ResumeFileEntry, index) => {
      const url =
        typeof entry === 'string' ? entry : entry?.url || entry?.resume_url || entry?.file_url;
      const timestamp =
        typeof entry === 'object' && entry ? Date.parse(entry.uploaded_at || '') : NaN;
      return { url: typeof url === 'string' ? url.trim() : '', timestamp, index };
    })
    .filter((entry) => entry.url);
  if (!entries.length) return null;
  entries.sort((a, b) =>
    Number.isFinite(a.timestamp) && Number.isFinite(b.timestamp)
      ? b.timestamp - a.timestamp
      : b.index - a.index
  );
  try {
    return new URL(entries[0].url, `${JOBPILOT_API_BASE_URL}/`).href;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Resume profiles: one per role, each with its own resume. The default one is the main resume,
// and resume APIs without a profile_id use it.

export interface ResumeProfileSummary {
  id: number;
  role: string;
  is_default: boolean;
  name: string;
  skills: string[];
  has_resume_file: boolean;
  generated_resume_count: number;
  created_at: string;
  updated_at: string;
}

export interface ResumeProfilesResponse {
  profiles: ResumeProfileSummary[];
  default_profile_id: number | null;
  /** null means no limit. */
  limit: number | null;
  used: number;
  can_create: boolean;
}

export interface ResumeProfile extends SavedResume {
  id: number;
  role: string;
  is_default: boolean;
  generated_resume_urls?: unknown;
}

export interface ExtractedResume extends ResumeInfo {
  uploaded_resume_urls?: unknown;
  profile_id: number;
  role: string;
  is_default: boolean;
}

export function listResumeProfiles() {
  return apiFetch<ResumeProfilesResponse>(
    '/resume/profiles/',
    { method: 'GET', cache: 'no-store' },
    true
  );
}

export function getResumeProfile(id: number) {
  return apiFetch<ResumeProfile>(
    `/resume/profiles/${id}/`,
    { method: 'GET', cache: 'no-store' },
    true
  );
}

export function deleteResumeProfile(id: number) {
  return apiFetch<{ deleted: boolean; default_profile_id: number | null }>(
    `/resume/profiles/${id}/`,
    { method: 'DELETE' },
    true
  );
}

/**
 * Uploads a resume. With `role` it creates that role's profile, with `profileId` it replaces that
 * profile's resume, and with neither it updates the default profile.
 */
export function extractResume(file: File, target: { role?: string; profileId?: number } = {}) {
  const formData = new FormData();
  formData.append('resume', file);
  if (target.role) formData.append('role', target.role);
  if (target.profileId) formData.append('profile_id', String(target.profileId));
  return apiFetch<ExtractedResume>('/resume/extract/', { method: 'POST', body: formData }, true);
}

/** The extracted resume details without the profile fields the upload response adds. */
export function resumeInfoOf(extracted: ExtractedResume): ResumeInfo {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { profile_id, role, is_default, ...info } = extracted;
  return info;
}

export function getResume() {
  return apiFetch<SavedResume>('/resume/', { method: 'GET', cache: 'no-store' }, true);
}

export function isResumeNotFoundError(error: unknown): boolean {
  return error instanceof Error && /^resume data not found\.?$/i.test(error.message.trim());
}

interface ResumePayload {
  /** The profile to edit; the default profile when left out. name and phone are shared. */
  profile_id?: number;
  name?: string;
  phone_number?: string;
  resume_information?: Partial<ResumeInfo>;
}

export function updateResume(payload: ResumePayload) {
  return apiFetch<SavedResume>('/resume/', { method: 'PUT', body: JSON.stringify(payload) }, true);
}

export async function saveResume(payload: ResumePayload) {
  try {
    return await updateResume(payload);
  } catch (error) {
    if (!isResumeNotFoundError(error)) throw error;
    return apiFetch<SavedResume>(
      '/resume/',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    );
  }
}

export type MatchStatus = 'strong_match' | 'possible_match' | 'not_suitable' | 'needs_review';

export interface MatchInfo {
  job_id: string;
  score: number | null;
  status: MatchStatus;
}

export interface MatchableJob {
  job_id: string;
  match?: MatchInfo | null;
  [key: string]: unknown;
}

/**
 * Scores jobs against a resume; the default profile when nothing is passed.
 * Pass tailoredResumeId (from a tailorResume() response) to score against that tailored resume
 * instead — it takes precedence over profileId. 1–100 jobs per call; each needs a unique job_id.
 */
export async function matchJobs(
  jobs: MatchableJob[],
  profileId?: number | null,
  tailoredResumeId?: number | null
) {
  const payload =
    tailoredResumeId != null
      ? { tailored_resume_id: tailoredResumeId, jobs }
      : profileId
        ? { profile_id: profileId, jobs }
        : { jobs };
  const body = JSON.stringify(payload);
  const call = () =>
    apiFetch<{ jobs: MatchableJob[] }>('/jobs/match/', { method: 'POST', body }, true);
  try {
    return await call();
  } catch (e) {
    // 503 means the matching service is busy; its Retry-After header says how long to wait.
    // Retry once after that delay (capped so the UI never hangs too long) before surfacing it.
    if (e instanceof ApiError && e.status === 503) {
      const waitSeconds = Math.min(e.retryAfter ?? 2, 10);
      await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
      return call();
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Server-side job search: GET /jobs/search/. Unlike the extension flow, these jobs come from the
// backend's configured providers (not the Chrome extension) and are mostly external career-page
// URLs. A `job_id` here can be sent to /jobs/match/ and /jobs/applied/ like any other job.

export interface JobCompanyDetails {
  domain?: string;
  website?: string;
  logo?: string;
  linkedin_url?: string;
  industry?: string;
}

export interface JobSalary {
  min: number | null;
  max: number | null;
  currency: string | null;
  period: string | null;
}

export interface JobSource {
  source: string;
  provider: string;
  url: string;
}

export interface SearchedJob {
  job_id: string;
  title: string;
  company: string;
  company_details?: JobCompanyDetails;
  location: string;
  city?: string;
  state?: string;
  country_code?: string;
  url: string;
  description?: string;
  salary?: JobSalary | null;
  seniority?: string;
  /** Usually [min, max] years of experience. */
  experience?: number[] | null;
  employment_types?: string[];
  is_remote?: boolean;
  is_hybrid?: boolean;
  technologies?: string[];
  status?: string;
  posted_at?: string | null;
  sources?: JobSource[];
  /** Added by /jobs/match/ after scoring against a resume. */
  match?: MatchInfo | null;
  [key: string]: unknown;
}

export interface JobSearchMeta {
  role: string;
  city: string;
  country: string;
  /** true when answered from the 24h cache rather than freshly fetched from providers. */
  cached: boolean;
  fetched_at: string | null;
}

export interface JobSearchResponse {
  search: JobSearchMeta;
  jobs: SearchedJob[];
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
}

export interface JobSearchParams {
  /** Required. */
  role: string;
  city?: string;
  /** 2-letter country code; the backend defaults to 'in'. */
  country?: string;
  page?: number;
  /** 1 to 100; the backend defaults to 20. */
  page_size?: number;
}

/**
 * Searches jobs across the backend's configured providers. The first search for a role + city
 * fetches and saves the jobs; repeats within JOB_SEARCH_CACHE_HOURS are served from the database.
 */
export function searchJobs(params: JobSearchParams) {
  const query = new URLSearchParams();
  query.set('role', params.role.trim());
  if (params.city?.trim()) query.set('city', params.city.trim());
  if (params.country?.trim()) query.set('country', params.country.trim().toLowerCase());
  if (params.page && params.page > 0) query.set('page', String(params.page));
  if (params.page_size && params.page_size > 0) query.set('page_size', String(params.page_size));
  return apiFetch<JobSearchResponse>(
    `/jobs/search/?${query.toString()}`,
    { method: 'GET', cache: 'no-store' },
    true
  );
}

export interface CoverLetterJob {
  title?: string;
  company?: string;
  location?: string;
  description?: string;
}

export interface CoverLetterResponse {
  message: string;
  /** The letter as a PDF. */
  file_url: string;
  profile_id: number;
  cover_letter: {
    date: string;
    subject: string;
    greeting: string;
    paragraphs: string[];
    text: string;
  };
}

/** Writes a cover letter from a resume profile; without `job` it is a general letter for the role. */
export function generateCoverLetter(payload: {
  profile_id?: number;
  job?: CoverLetterJob;
  /** Tone, emphasis or details to mention; up to 1000 characters. */
  instructions?: string;
  style?: 'modern' | 'classic';
}) {
  return apiFetch<CoverLetterResponse>(
    '/resume/cover-letter/',
    { method: 'POST', body: JSON.stringify(payload) },
    true
  );
}

export function healthCheck() {
  return apiFetch<{ application: string; status: string }>('/test/app/', { method: 'GET' });
}

// A job to tailor the resume for. The backend sends the whole object to the AI, so send as much
// as is known; job_id is recommended (it names the file and is echoed back for multi-job requests).
export interface TailorResumeJob {
  job_id?: string;
  [key: string]: unknown;
}

export interface TailorResumeResponse {
  message: string;
  /** Single-job request: a direct, time-limited link to the tailored PDF. */
  file_url?: string;
  /** Single-job request: the new resume's id — pass to matchJobs() to re-score all jobs. */
  tailored_resume_id?: number;
  /** Multi-job request: one entry per job, each with its own tailored_resume_id. */
  files?: { job_id: string; file_url: string; tailored_resume_id?: number }[];
}

/** The tailored_resume_id for the first (or only) job in a tailor response, if present. */
export function tailoredResumeIdOf(result: TailorResumeResponse): number | undefined {
  return result.tailored_resume_id ?? result.files?.[0]?.tailored_resume_id;
}

/**
 * Backend: POST /resume/tailor/ — generate a tailored resume PDF for 1–20 jobs, using the user's
 * already-uploaded resume. Requires a resume (404 otherwise). Can be slow (AI + PDF per job), so
 * callers must show a loading state and not set a short timeout.
 *
 * Each job uses 1 from the monthly tailored-resume quota. The quota is enforced all-or-nothing:
 * if the batch exceeds what's left, the API returns 429 and generates nothing. So a multi-job /
 * "tailor all" caller must first cap its batch with tailorableCount() (see src/lib/subscription).
 */
export async function tailorResume(payload: {
  job: TailorResumeJob | TailorResumeJob[];
  profile_id?: number;
}) {
  const body = JSON.stringify(payload);
  const call = () =>
    apiFetch<TailorResumeResponse>('/resume/tailor/', { method: 'POST', body }, true);
  try {
    return await call();
  } catch (e) {
    // The tailor step (an AI call + a PDF build) fails transiently often enough that the backend
    // itself says "Please try again" on 500/502. Retry once after a short pause before surfacing it.
    // 503 ("not configured") is a persistent config error — don't retry that.
    if (e instanceof ApiError && (e.status === 500 || e.status === 502)) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return call();
    }
    throw e;
  }
}

export type ProfileAnswer = string | number | boolean;

// The job platform the user applies on. Saved on the profile so the whole app (profile links,
// the dashboard job board) agrees on one choice; changeable at any time.
export type SelectedProfile = 'linkedin' | 'indeed';

export interface ProfileDetails {
  id?: number;
  user_id: number;
  linkedin_profile_url: string | null;
  // The user's Indeed profile link. Like LinkedIn's, it cannot be changed or cleared once saved.
  indeed_profile_url: string | null;
  // Which platform the user picked, or null when they haven't chosen yet.
  selected_profile: SelectedProfile | null;
  application_answers: Record<string, ProfileAnswer>;
  created_at?: string;
  updated_at?: string;
}

export function getProfileDetails() {
  return apiFetch<ProfileDetails>('/profile/details/', { method: 'GET', cache: 'no-store' }, true);
}

export function saveProfileDetails(payload: {
  linkedin_profile_url?: string | null;
  indeed_profile_url?: string | null;
  selected_profile?: SelectedProfile | null;
  questions?: { question: string; answer: ProfileAnswer | null }[];
}) {
  return apiFetch<ProfileDetails>(
    '/profile/details/',
    { method: 'POST', body: JSON.stringify(payload) },
    true
  );
}

export interface AppliedJobRecord {
  job_id: string;
  title?: string;
  company?: string;
  location?: string;
  url?: string;
  applied_status?: boolean;
  applied_at?: string;
  [key: string]: unknown;
}

export interface AppliedJobsResponse {
  id?: number;
  user_id?: number;
  applied: Record<string, AppliedJobRecord>;
  applied_count: number;
  created_at?: string;
  updated_at?: string;
  usage?: SubscriptionUsage;
}

export async function getAppliedJobs(): Promise<AppliedJobsResponse> {
  try {
    return await apiFetch<AppliedJobsResponse>(
      '/jobs/applied/',
      { method: 'GET', cache: 'no-store' },
      true
    );
  } catch (error) {
    // No resource yet: the first POST creates it. Keep auth/server errors visible.
    if (error instanceof ApiError && error.status === 404) {
      return { applied: {}, applied_count: 0 };
    }
    throw error;
  }
}

export function addAppliedJobs(jobs: AppliedJobRecord[]) {
  return apiFetch<AppliedJobsResponse>(
    '/jobs/applied/',
    { method: 'POST', body: JSON.stringify({ jobs }) },
    true
  );
}

export function updateAppliedJobs(jobs: AppliedJobRecord[]) {
  return apiFetch<AppliedJobsResponse>(
    '/jobs/applied/',
    { method: 'PUT', body: JSON.stringify({ jobs }) },
    true
  );
}

export interface SubscriptionInfo {
  plan_name: string;
  credits: number;
  order_id: string;
  payment_id: string;
  created_at: string;
}

/** Razorpay order, exactly as the backend received it from Razorpay. `amount` is in paise. */
export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  status: string;
  [key: string]: unknown;
}

export interface SubscriptionOrder {
  message: string;
  key_id: string;
  order: RazorpayOrder;
}

export interface RazorpayPaymentResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** Plan catalog prices are rupees; Razorpay order amounts are paise. */
export interface SubscriptionPlan {
  id: number;
  subscription_plan_name: string;
  subscription_amount: number;
  subscription_currency: string;
  subscription_billing_type: string;
  subscription_duration_days: number;
  subscription_monthly_limit: number | null;
  subscription_day_limit: number | null;
  subscription_weekly_limit: number | null;
  subscription_resume_profile_limit: number | null;
  // Tailored resumes allowed per month. null means unlimited.
  subscription_tailor_resume_limit: number | null;
  subscription_status: 'active' | 'inactive';
  subscription_features: string[];
}

/** Public: no token needed. */
export function getSubscriptionPlans() {
  return apiFetch<{ plans: SubscriptionPlan[] }>('/subscription/plans/?status=active', {
    method: 'GET',
    cache: 'no-store',
  });
}

/** Creates/reuses an order for the selected paid plan. Free has no checkout. */
export function createSubscriptionOrder(planId: number) {
  return apiFetch<SubscriptionOrder>(
    '/subscription/order/',
    { method: 'POST', body: JSON.stringify({ plan_id: planId }) },
    true
  );
}

/** Verifies the Razorpay payment on the backend and activates the subscription. */
export function activateSubscription(payment: RazorpayPaymentResult) {
  return apiFetch<{ message: string; subscription: SubscriptionInfo }>(
    '/subscription/subscribe/',
    { method: 'POST', body: JSON.stringify(payment) },
    true
  );
}

// ---------------------------------------------------------------------------------------------
// Gmail tracking: read-only access to surface the user's job-related emails. The OAuth consent
// happens as a full-page redirect to Google and back to the settings page (see /settings); the
// frontend never receives or stores Google tokens. 401 means the JobBuddy login expired (handled
// by apiFetch); Gmail-specific problems use 403 (reconnect), 404 (not connected), 502 (Gmail
// failed) and 503 (not configured), surfaced as ApiError.status for the caller to branch on.

export interface GmailStatus {
  connected: boolean;
  email: string | null;
  connected_at: string | null;
}

export interface GmailMessage {
  id: string;
  subject: string;
  sender: string;
  /** Raw Date header, as the sender wrote it; for display only. */
  date: string;
  /** When Gmail received it; use for sorting/formatting. */
  received_at: string | null;
  /** Short plain-text preview — render as text, never as HTML. */
  snippet: string;
}

export interface GmailMessagesResponse {
  email: string;
  messages: GmailMessage[];
  count: number;
}

/** Returns Google's consent-page URL; the frontend then does window.location.href = it. */
export function connectGmail() {
  return apiFetch<{ authorization_url: string }>('/gmail/connect/', { method: 'POST' }, true);
}

export function getGmailStatus() {
  return apiFetch<GmailStatus>('/gmail/status/', { method: 'GET', cache: 'no-store' }, true);
}

/** Up to 10 job-related emails from the last 30 days, newest first. Can take a few seconds. */
export function getGmailMessages() {
  return apiFetch<GmailMessagesResponse>(
    '/gmail/messages/',
    { method: 'GET', cache: 'no-store' },
    true
  );
}

export function disconnectGmail() {
  return apiFetch<{ connected: boolean; message: string }>(
    '/gmail/disconnect/',
    { method: 'POST' },
    true
  );
}
