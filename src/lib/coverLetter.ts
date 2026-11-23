import { generateCoverLetter, type CoverLetterResponse } from '@/lib/api';

// How applications handle cover letters, chosen in onboarding for each resume profile. The
// choice is kept in this browser (there is no settings API yet); letters are written by the
// backend's cover letter API from the selected profile.

export type CoverLetterMode = 'ai' | 'own' | 'none';
export type CoverLetterTone = 'professional' | 'friendly' | 'confident';
export type CoverLetterStyle = 'modern' | 'classic';

export interface CoverLetterSettings {
  mode: CoverLetterMode;
  tone: CoverLetterTone;
  /** Something every AI letter should mention, e.g. notice period or relocation. */
  note: string;
  /** Layout of the PDF the API makes. */
  style: CoverLetterStyle;
  /** The candidate's own letter; {company} and {role} are filled in per job. */
  ownText: string;
}

export const DEFAULT_COVER_LETTER: CoverLetterSettings = {
  mode: 'ai',
  tone: 'professional',
  note: '',
  style: 'modern',
  ownText: '',
};

export const OWN_LETTER_MIN_LENGTH = 100;
/** Leaves room in the API's 1000-character instructions for the tone and role-switch lines. */
export const NOTE_MAX_LENGTH = 600;

// Settings saved before profiles existed belong to the main (default) profile.
const LEGACY_KEY = 'jobbuddy_cover_letter';
const KEY = 'jobbuddy_profile_cover_letters';

function readAll(): Record<string, CoverLetterSettings> {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, CoverLetterSettings>) : {};
  } catch {
    return {};
  }
}

export function loadCoverLetterSettings(profileId?: number | null): CoverLetterSettings {
  try {
    const saved = profileId ? readAll()[profileId] : undefined;
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    const value = saved ?? (legacy && !profileId ? JSON.parse(legacy) : null);
    return value ? { ...DEFAULT_COVER_LETTER, ...value } : DEFAULT_COVER_LETTER;
  } catch {
    return DEFAULT_COVER_LETTER;
  }
}

export function saveCoverLetterSettings(settings: CoverLetterSettings, profileId?: number | null) {
  try {
    if (profileId) {
      window.localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [profileId]: settings }));
    } else {
      window.localStorage.setItem(LEGACY_KEY, JSON.stringify(settings));
    }
  } catch {
    // Storage can be blocked; applications then use the default (AI letter per job).
  }
}

export function fillTemplate(text: string, job: { company: string; role: string }) {
  return text.replace(/\{company\}/gi, job.company).replace(/\{role\}/gi, job.role);
}

const TONE_INSTRUCTIONS: Record<CoverLetterTone, string> = {
  professional: 'Use a professional, polished tone.',
  friendly: 'Use a warm, friendly tone.',
  confident: 'Use a confident, direct tone.',
};

/** The `instructions` text for the cover letter API. */
export function coverLetterInstructions(settings: CoverLetterSettings, switchFrom?: string) {
  return [
    TONE_INSTRUCTIONS[settings.tone],
    switchFrom
      ? `The candidate is moving from ${switchFrom} work into this role; explain the move and lead with the skills that carry over.`
      : '',
    settings.note.trim().slice(0, NOTE_MAX_LENGTH),
  ]
    .filter(Boolean)
    .join(' ');
}

/** A sample letter for the role, written by the cover letter API from the given profile. */
export function previewCoverLetter(
  settings: CoverLetterSettings,
  role: string,
  profileId?: number | null,
  switchFrom?: string
): Promise<CoverLetterResponse> {
  return generateCoverLetter({
    ...(profileId ? { profile_id: profileId } : {}),
    job: { title: role },
    instructions: coverLetterInstructions(settings, switchFrom),
    style: settings.style,
  });
}
