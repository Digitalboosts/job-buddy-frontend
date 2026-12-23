// The applicant profile the extension uses to fill apply forms, derived from the active resume.
// Shared by every page that starts an application through the extension (dashboard + search), so
// the forms are filled the same way wherever "Apply" is pressed.
import type { SavedResume } from './api';
import type { ApplicationProfile } from './extensionBridge';

export function buildApplicationProfile(resume: SavedResume | null): ApplicationProfile {
  const info = resume?.resume_information;
  const name = resume?.name || info?.name || '';
  const [firstName, ...restName] = name.split(/\s+/).filter(Boolean);
  return {
    name,
    fullName: name,
    firstName,
    lastName: restName.join(' '),
    email: info?.email || '',
    phone: resume?.phone_number || info?.phone || '',
    linkedin: info?.linkedin || '',
    github: info?.github || '',
    portfolio: info?.portfolio || '',
    targetRole: info?.target_role || info?.job_titles?.[0] || '',
    experienceYears: info?.experience_years,
    skills: Array.isArray(info?.skills) ? info.skills : [],
    summary: Array.isArray(info?.key_experience) ? info.key_experience.join('\n') : '',
    raw: info ? { ...info } : undefined,
  };
}
