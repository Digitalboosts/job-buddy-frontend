// Job preferences picked during onboarding, used to prefill the dashboard's job search.
// Persisted on the backend profile (see roleProfiles), never in browser storage. The helpers here
// only shape, read and validate the serialized blob — the actual read/write lives in roleProfiles.

export interface SearchPreferences {
  titles: string[];
  locations: string[];
  workStyles: string[];
  jobTypes: string[];
  experienceLevel: string;
  jobStatus?: string;
  salaryRange?: string;
}

// A single namespaced key under the profile's `application_answers` holds every profile's
// preferences as a JSON map { "<profileId>": SearchPreferences }. It is deliberately not a real
// application question, so the form-filler never mistakes it for one to answer on a job form.
export const PREF_ANSWER_KEY = 'jobbuddy_preferences';

export type ProfilePreferencesMap = Record<string, SearchPreferences>;

/** Reads the preferences map out of a profile's saved application answers. */
export function parsePreferencesMap(
  answers: Record<string, unknown> | null | undefined
): ProfilePreferencesMap {
  const raw = answers?.[PREF_ANSWER_KEY];
  if (typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as ProfilePreferencesMap)
      : {};
  } catch {
    return {};
  }
}

/** The fields the preferences step requires before continuing. */
export function hasRequiredPreferences(preferences: SearchPreferences | null) {
  return Boolean(
    preferences &&
    preferences.titles?.length > 0 &&
    preferences.salaryRange &&
    preferences.workStyles?.length > 0
  );
}

// LinkedIn search URL filter codes.
export const JOB_TYPE_CODES: Record<string, string> = {
  'Full-time': 'F',
  'Part-time': 'P',
  Contract: 'C',
  Internship: 'I',
};
export const WORK_STYLE_CODES: Record<string, string> = {
  'On-site': '1',
  Remote: '2',
  Hybrid: '3',
};
export const EXPERIENCE_CODES: Record<string, string[]> = {
  'Entry-level': ['2'],
  'Mid-level': ['3', '4'],
  Senior: ['4', '5'],
  'Staff+': ['5', '6'],
};
