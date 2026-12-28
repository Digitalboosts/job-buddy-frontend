// Which required onboarding step is still open: job preferences, the required application
// questions, then the Chrome extension and a connected LinkedIn (both on the extension step).
// The dashboard needs all of them.

import { getProfileDetails, getToken, type ProfileDetails } from './api';
import { missingRequiredQuestions } from './applicationQuestions';
import { isExtensionConfigured, pingExtension } from './extensionBridge';
import { hasRequiredPreferences, parsePreferencesMap } from './searchPreferences';

export type SetupStep = 'preferences' | 'questions' | 'extension';

// Login token whose setup was found complete, so later page switches skip the checks.
let completeFor: string | null = null;

export function isSetupKnownComplete() {
  const token = getToken();
  return Boolean(token) && completeFor === token;
}

export function markSetupComplete() {
  completeFor = getToken();
}

async function loadProfileDetails(): Promise<ProfileDetails | null> {
  try {
    return await getProfileDetails();
  } catch (error) {
    // Nothing saved yet; other failures are shown with a retry instead of guessing.
    if (error instanceof Error && /not found/i.test(error.message)) return null;
    throw error;
  }
}

/** The first required step that is not done yet, or null once setup is complete. */
export async function firstIncompleteSetupStep(): Promise<SetupStep | null> {
  if (isSetupKnownComplete()) return null;
  const [extension, details] = await Promise.all([
    isExtensionConfigured() ? pingExtension() : Promise.resolve(false),
    loadProfileDetails(),
  ]);
  // Preferences live on the backend profile now; "done" means at least one profile has them.
  const prefsMap = parsePreferencesMap(details?.application_answers);
  if (!Object.values(prefsMap).some(hasRequiredPreferences)) return 'preferences';
  if (missingRequiredQuestions(details?.application_answers).length) return 'questions';
  // Either job platform counts: the extension plus a connected LinkedIn or Indeed.
  if (!extension || !(details?.linkedin_profile_url || details?.indeed_profile_url))
    return 'extension';
  markSetupComplete();
  return null;
}
