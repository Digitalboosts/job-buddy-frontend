// The single source of truth for the job platforms the user can pick. Everything that lists or
// brands a platform — the profile picker, its connect card, the dashboard job board — reads this
// registry, so adding a platform later is one entry here (plus its backend support), not edits
// scattered across the UI.
//
// To add a platform: extend SelectedProfile in api.ts with its id, give ProfileDetails its
// `<id>_profile_url` field, then add a PLATFORMS entry and a case in the two switches below. The
// compiler flags every spot that still needs attention.

import type { ComponentType, SVGProps } from 'react';
import { type ProfileDetails, type SelectedProfile, saveProfileDetails } from './api';

export type PlatformId = SelectedProfile;

// A pasted-link connect: the URL is validated against `host` (e.g. 'indeed.com') before saving.
export interface ManualConnect {
  host: string;
  placeholder: string;
}

// How the user links their profile on a platform.
export type PlatformConnect =
  // Read automatically by the browser extension. `manual` is an optional fallback for when the
  // installed extension can't read this platform yet — the user pastes the link instead.
  | { kind: 'extension'; manual?: ManualConnect }
  // Pasted by hand only.
  | ({ kind: 'manual-url' } & ManualConnect);

export interface PlatformConfig {
  id: PlatformId;
  label: string;
  /** Brand colour for the logo tile and accents. */
  brandColor: string;
  /** One-line note shown under the name in the picker. */
  tagline: string;
  Mark: ComponentType<SVGProps<SVGSVGElement>>;
  connect: PlatformConnect;
}

function LinkedInMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45Z" />
    </svg>
  );
}

function IndeedMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path d="M12 2C7.9 2 4.3 4.3 2.4 7.7c-.2.4.3.8.6.5C5.5 6 8.7 4.8 12 4.8c3 0 5.9 1 8.2 2.8.3.3.8-.1.6-.5C18.9 4 15.6 2 12 2Z" />
      <path d="M13.9 9.6c-1.2.6-2.6.9-4 .9v9.2c0 .9.3 1.6.8 2 .5.4 1.1.3 1.6.1.6-.2 1-.7 1.3-1.3.3-.7.4-1.5.4-2.3V9.6Z" />
      <circle cx="12.6" cy="6.6" r="2.3" />
    </svg>
  );
}

// Order here is the order shown everywhere.
export const PLATFORMS: PlatformConfig[] = [
  {
    id: 'linkedin',
    label: 'LinkedIn',
    brandColor: '#0a66c2',
    tagline: 'Easy Apply + auto-apply',
    Mark: LinkedInMark,
    connect: { kind: 'extension' },
  },
  {
    id: 'indeed',
    label: 'Indeed',
    brandColor: '#2557a7',
    tagline: 'Collect jobs for review',
    Mark: IndeedMark,
    // Tries the extension first; if that build can't read Indeed yet, the user pastes the link.
    connect: {
      kind: 'extension',
      manual: { host: 'indeed.com', placeholder: 'https://profile.indeed.com/p/your-id' },
    },
  },
];

export function getPlatform(id: PlatformId): PlatformConfig {
  const found = PLATFORMS.find((platform) => platform.id === id);
  if (!found) throw new Error(`Unknown platform: ${id}`);
  return found;
}

// The ProfileDetails field that stores a platform's profile link. A Record keyed by PlatformId, so
// the compiler requires an entry for every platform.
const URL_FIELD: Record<PlatformId, 'linkedin_profile_url' | 'indeed_profile_url'> = {
  linkedin: 'linkedin_profile_url',
  indeed: 'indeed_profile_url',
};

/** The saved profile link for a platform, or '' when none is saved. */
export function platformProfileUrl(details: ProfileDetails, id: PlatformId): string {
  return details[URL_FIELD[id]] ?? '';
}

/** Which platforms already have a saved profile link, keyed by id. */
export function connectedMap(details: ProfileDetails): Record<PlatformId, boolean> {
  return PLATFORMS.reduce(
    (map, platform) => {
      map[platform.id] = Boolean(platformProfileUrl(details, platform.id));
      return map;
    },
    {} as Record<PlatformId, boolean>
  );
}

/** Save a platform's profile link to its own field. Exhaustive, so a new platform must be added. */
export function savePlatformUrl(id: PlatformId, url: string) {
  switch (id) {
    case 'linkedin':
      return saveProfileDetails({ linkedin_profile_url: url });
    case 'indeed':
      return saveProfileDetails({ indeed_profile_url: url });
  }
}
