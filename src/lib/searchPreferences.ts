// Job preferences picked during onboarding, used to prefill the dashboard's LinkedIn search.
// Stored per browser; the dashboard falls back to the saved resume when nothing is stored.

export interface SearchPreferences {
  titles: string[];
  locations: string[];
  workStyles: string[];
  jobTypes: string[];
  experienceLevel: string;
  jobStatus?: string;
  salaryRange?: string;
}

const KEY = 'jobbuddy_search_preferences';

export function loadSearchPreferences(): SearchPreferences | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SearchPreferences) : null;
  } catch {
    return null;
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

export function saveSearchPreferences(preferences: SearchPreferences) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(preferences));
  } catch {
    // Storage can be blocked; the dashboard still works with resume defaults.
  }
}

export function clearSearchPreferences() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing stored, or storage is blocked.
  }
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
