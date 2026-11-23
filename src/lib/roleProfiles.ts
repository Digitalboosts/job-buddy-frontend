'use client';

import { useEffect, useState } from 'react';
import { useSavedResume } from '@/components/AppLayout';
import {
  getResumeProfile,
  getToken,
  listResumeProfiles,
  type ResumeProfile,
  type ResumeProfileSummary,
  type ResumeProfilesResponse,
  type SavedResume,
} from '@/lib/api';
import {
  clearSearchPreferences,
  hasRequiredPreferences,
  loadSearchPreferences,
  saveSearchPreferences,
  type SearchPreferences,
} from '@/lib/searchPreferences';

// Resume profiles come from the backend: one per role, and the default one is the main resume.
// Which profile is active, and each profile's job preferences, are kept in this browser; the
// active profile's preferences are the ones the dashboard search reads.

const ACTIVE_KEY = 'jobbuddy_active_resume_profile';
const PREFERENCES_KEY = 'jobbuddy_profile_preferences';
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

function preferencesMap() {
  return readJson<Record<string, SearchPreferences>>(PREFERENCES_KEY, {});
}

/** The selected profile, or the default one when nothing valid is selected. */
export function activeProfileIdOf(data: ResumeProfilesResponse | null): number | null {
  if (!data) return null;
  const stored = readJson<number | null>(ACTIVE_KEY, null);
  return stored && data.profiles.some((profile) => profile.id === stored)
    ? stored
    : data.default_profile_id;
}

/** Switches profiles, swapping in that profile's job preferences for the dashboard search. */
export function setActiveProfileId(id: number) {
  const current = activeProfileIdOf(cachedProfiles());
  if (current === id) return;
  const map = preferencesMap();
  if (current) {
    const preferences = loadSearchPreferences();
    if (preferences) map[current] = preferences;
  }
  writeJson(PREFERENCES_KEY, map);
  if (map[id]) saveSearchPreferences(map[id]);
  else clearSearchPreferences();
  writeJson(ACTIVE_KEY, id);
  notify();
}

export function saveProfilePreferences(id: number, preferences: SearchPreferences) {
  writeJson(PREFERENCES_KEY, { ...preferencesMap(), [id]: preferences });
  if (activeProfileIdOf(cachedProfiles()) === id) saveSearchPreferences(preferences);
  notify();
}

export function profilePreferences(id: number): SearchPreferences | null {
  if (activeProfileIdOf(cachedProfiles()) === id) return loadSearchPreferences();
  return preferencesMap()[id] ?? null;
}

/** Drops what this browser keeps for a deleted profile. */
export function forgetProfile(id: number) {
  const map = preferencesMap();
  delete map[id];
  writeJson(PREFERENCES_KEY, map);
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
