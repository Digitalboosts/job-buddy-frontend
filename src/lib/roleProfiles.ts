'use client';

import { useEffect, useState } from 'react';
import { useSavedResume } from '@/components/AppLayout';
import {
  getProfileDetails,
  getResumeProfile,
  getToken,
  listResumeProfiles,
  saveProfileDetails,
  type ResumeProfile,
  type ResumeProfileSummary,
  type ResumeProfilesResponse,
  type SavedResume,
} from '@/lib/api';
import {
  hasRequiredPreferences,
  parsePreferencesMap,
  PREF_ANSWER_KEY,
  type ProfilePreferencesMap,
  type SearchPreferences,
} from '@/lib/searchPreferences';

// Resume profiles come from the backend: one per role, and the default one is the main resume.
// Each profile's job preferences live on the backend profile too (one namespaced answer key holds
// a { "<profileId>": preferences } map); only *which* profile is active is kept in this browser.
// The active profile's preferences are the ones the dashboard search reads.

const ACTIVE_KEY = 'jobbuddy_active_resume_profile';
const CHANGE_EVENT = 'jobbuddy:resume-profiles';

let cache: { token: string | null; data: ResumeProfilesResponse } | null = null;

function cachedProfiles() {
  return cache && cache.token === getToken() ? cache.data : null;
}

function notify() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function refreshResumeProfiles() {
  const data = await listResumeProfiles();
  cache = { token: getToken(), data };
  notify();
  return data;
}

// Every profile's preferences, read once from the backend profile and kept in memory (keyed by the
// login token, like the resume-profile cache). Writes update this and re-save the whole blob.
let prefsCache: { token: string | null; map: ProfilePreferencesMap } | null = null;
let prefsHydrating: Promise<void> | null = null;
// Preferences saved without a known profile id land here (rare: before the default profile loads).
const DEFAULT_PREF_KEY = 'default';

function cachedPrefsMap(): ProfilePreferencesMap | null {
  return prefsCache && prefsCache.token === getToken() ? prefsCache.map : null;
}

/** Loads every profile's preferences from the backend into memory, once per login. */
export async function hydratePreferences(force = false): Promise<void> {
  if (!force && cachedPrefsMap()) return;
  if (prefsHydrating) return prefsHydrating;
  prefsHydrating = (async () => {
    try {
      const details = await getProfileDetails();
      prefsCache = { token: getToken(), map: parsePreferencesMap(details.application_answers) };
    } catch (error) {
      // No profile saved yet means no preferences yet — an empty map, not a failure. Any other
      // error leaves the cache empty; a later save re-reads the server copy before writing.
      if (error instanceof Error && /not found/i.test(error.message)) {
        prefsCache = { token: getToken(), map: {} };
      } else {
        prefsCache = null;
      }
    } finally {
      prefsHydrating = null;
      notify();
    }
  })();
  return prefsHydrating;
}

// Persists the whole preferences map under the one namespaced answer key (merges on the backend,
// so it never disturbs the real application answers saved alongside it).
async function persistPreferences(map: ProfilePreferencesMap) {
  await saveProfileDetails({
    questions: [{ question: PREF_ANSWER_KEY, answer: JSON.stringify(map) }],
  });
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be blocked; the default profile is then used.
  }
}

/** The selected profile, or the default one when nothing valid is selected. */
export function activeProfileIdOf(data: ResumeProfilesResponse | null): number | null {
  if (!data) return null;
  const stored = readJson<number | null>(ACTIVE_KEY, null);
  return stored && data.profiles.some((profile) => profile.id === stored)
    ? stored
    : data.default_profile_id;
}

/** Switches profiles. Each profile's preferences are keyed by id on the backend, so there is
 *  nothing to copy — the dashboard just reads the newly active profile's preferences. */
export function setActiveProfileId(id: number) {
  if (activeProfileIdOf(cachedProfiles()) === id) return;
  writeJson(ACTIVE_KEY, id);
  notify();
}

/** The preferences saved for a profile (null when none saved yet). Reads the in-memory cache. */
export function profilePreferences(id: number): SearchPreferences | null {
  return cachedPrefsMap()?.[String(id)] ?? null;
}

/** The active profile's preferences — what the dashboard search reads. */
export function activePreferences(): SearchPreferences | null {
  const map = cachedPrefsMap();
  if (!map) return null;
  const activeId = activeProfileIdOf(cachedProfiles());
  return (activeId != null ? map[String(activeId)] : undefined) ?? map[DEFAULT_PREF_KEY] ?? null;
}

/** Saves one profile's preferences to the backend and updates the cache. */
export async function saveProfilePreferences(
  id: number | null,
  preferences: SearchPreferences
): Promise<void> {
  const key = id != null ? String(id) : DEFAULT_PREF_KEY;
  const map = { ...(cachedPrefsMap() ?? {}), [key]: preferences };
  prefsCache = { token: getToken(), map };
  notify();
  await persistPreferences(map);
}

/** Saves preferences for the active profile (used when no explicit profile id is at hand). */
export function saveActivePreferences(preferences: SearchPreferences): Promise<void> {
  return saveProfilePreferences(activeProfileIdOf(cachedProfiles()), preferences);
}

/** Drops a deleted profile's preferences from the backend and the active-profile selection. */
export async function forgetProfile(id: number): Promise<void> {
  const map = cachedPrefsMap();
  if (map && map[String(id)] !== undefined) {
    const next = { ...map };
    delete next[String(id)];
    prefsCache = { token: getToken(), map: next };
    notify();
    await persistPreferences(next);
  }
  if (readJson<number | null>(ACTIVE_KEY, null) === id) writeJson(ACTIVE_KEY, undefined);
}

/** A role is ready to search once it has a resume and its job preferences. */
export function isProfileReady(profile: ResumeProfileSummary) {
  if (profile.is_default) return true;
  return profile.has_resume_file && hasRequiredPreferences(profilePreferences(profile.id));
}

/** The user's resume profiles and the active one, kept in sync across components. */
export function useResumeProfiles() {
  const [data, setData] = useState<ResumeProfilesResponse | null>(cachedProfiles);
  const [error, setError] = useState('');
  const [, setVersion] = useState(0);

  useEffect(() => {
    const sync = () => {
      setData(cachedProfiles());
      // Re-render for active-profile changes, which live outside the cached list.
      setVersion((version) => version + 1);
    };
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    if (!cachedProfiles()) {
      refreshResumeProfiles().catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load your resume profiles.')
      );
    }
    // Load this user's saved preferences too, so isProfileReady and the search prefill have them.
    void hydratePreferences();
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    data,
    profiles: data?.profiles ?? [],
    defaultId: data?.default_profile_id ?? null,
    activeId: activeProfileIdOf(data),
    ready: Boolean(data) || Boolean(error),
    error,
  };
}

/** The active profile's job preferences, loaded from the backend and kept in sync. Re-renders when
 *  preferences hydrate, the active profile changes, or preferences are saved. */
export function useActivePreferences(): SearchPreferences | null {
  // Riding on useResumeProfiles ties this to the same cache, hydration and re-render signal.
  useResumeProfiles();
  return activePreferences();
}

/** The active profile's full resume: the layout's main resume, or the selected role's. */
export function useActiveResume(): SavedResume | null {
  const main = useSavedResume();
  const { activeId, defaultId } = useResumeProfiles();
  const [profile, setProfile] = useState<ResumeProfile | null>(null);
  const usesMain = !activeId || activeId === defaultId;

  useEffect(() => {
    if (usesMain || !activeId) {
      setProfile(null);
      return;
    }
    let active = true;
    getResumeProfile(activeId)
      .then((result) => active && setProfile(result))
      .catch(() => active && setProfile(null));
    return () => {
      active = false;
    };
  }, [activeId, usesMain]);

  return usesMain ? main : profile;
}
