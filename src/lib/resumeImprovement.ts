import type { ResumeInfo } from '@/lib/api';

// Resume improvement, reviewed in onboarding before any job is applied to. improveResume() and
// chooseResumeVersion() return demo data in the shape the backend will send; replace their bodies
// with apiFetch calls when the endpoints exist.

// The "Improve your resume before you apply" step is hidden for now (it's still a frontend-only
// mock, with no backend). Flip this to true to show it again once its backend is wired up.
export const RESUME_IMPROVEMENT_ENABLED: boolean = false;

export type ScoreCategory = 'keywords' | 'impact' | 'ats' | 'structure' | 'clarity';

export type CategoryScores = Record<ScoreCategory, number>;

export const SCORE_CATEGORIES: {
  key: ScoreCategory;
  label: string;
  hint: string;
  weight: number;
}[] = [
  { key: 'keywords', label: 'Keywords', hint: 'Skills recruiters and ATS search for', weight: 30 },
  { key: 'impact', label: 'Impact', hint: 'Achievements, not just duties', weight: 25 },
  { key: 'ats', label: 'ATS', hint: 'A layout applicant tracking systems can read', weight: 20 },
  {
    key: 'structure',
    label: 'Structure',
    hint: 'Standard sections in the right order',
    weight: 15,
  },
  { key: 'clarity', label: 'Clarity', hint: 'Short, specific wording', weight: 10 },
];

export function overallScore(scores: CategoryScores) {
  return Math.round(
    SCORE_CATEGORIES.reduce((sum, category) => sum + scores[category.key] * category.weight, 0) /
      100
  );
}

export interface ResumeDocument {
  name: string;
  headline: string;
  contact: string[];
  summary: string;
  highlights: string[];
  skills: string[];
  education: string[];
}

// ---------------------------------------------------------------------------------------------
// Whether the current resume was already reviewed, so continuing with it does not reopen the popup.

const REVIEWED_KEY = 'jobbuddy-resume-reviewed';

export function isResumeReviewed(signature: string) {
  try {
    return localStorage.getItem(REVIEWED_KEY) === signature;
  } catch {
    return false;
  }
}

export function markResumeReviewed(signature: string) {
  try {
    localStorage.setItem(REVIEWED_KEY, signature);
  } catch {
    // Without storage the popup simply shows again next time.
  }
}

// ---------------------------------------------------------------------------------------------
// Demo services

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const clamp = (value: number, min: number, max: number) =>
  Math.round(Math.min(max, Math.max(min, value)));

function uniqueSkills(skills: string[]) {
  const seen = new Set<string>();
  return skills
    .map((skill) => skill.trim())
    .filter((skill) => {
      const key = skill.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const WEAK_OPENERS: [RegExp, string][] = [
  [/^(i was )?responsible for /i, 'Owned '],
  [/^worked on /i, 'Delivered '],
  [/^worked with /i, 'Collaborated with '],
  [/^helped (to )?/i, 'Supported '],
  [/^involved in /i, 'Contributed to '],
  [/^did /i, 'Completed '],
];

function strengthen(line: string) {
  let text = line.trim().replace(/^[-•*]\s*/, '');
  for (const [pattern, verb] of WEAK_OPENERS) {
    if (pattern.test(text)) {
      text = text.replace(pattern, verb);
      break;
    }
  }
  text = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function contactOf(info: ResumeInfo, phone?: string) {
  return [info.email, phone || info.phone, info.linkedin, info.github, info.portfolio].filter(
    (value): value is string => Boolean(value)
  );
}

// ---------------------------------------------------------------------------------------------
// Target role: the role the candidate applies for, which can differ from the one on the resume.

/** The role the resume shows today. */
export function currentRoleOf(info?: ResumeInfo) {
  return info?.job_titles?.[0] || info?.target_role || '';
}

// Skills job posts for a role usually ask for. The backend returns these with the improvement.
const ROLE_SKILLS: [RegExp, string[]][] = [
  [
    /react native|mobile (app|developer|engineer)/i,
    [
      'React Native',
      'JavaScript',
      'TypeScript',
      'React',
      'Redux',
      'Expo',
      'iOS',
      'Android',
      'REST APIs',
      'Jest',
    ],
  ],
  [
    /android/i,
    ['Kotlin', 'Java', 'Android SDK', 'Jetpack Compose', 'REST APIs', 'Firebase', 'Git'],
  ],
  [/\bios\b|swift/i, ['Swift', 'SwiftUI', 'UIKit', 'Xcode', 'REST APIs', 'Git']],
  [
    /full.?stack/i,
    [
      'React',
      'Node.js',
      'JavaScript',
      'TypeScript',
      'SQL',
      'MongoDB',
      'REST APIs',
      'Docker',
      'AWS',
      'Git',
    ],
  ],
  [
    /back.?end|node/i,
    [
      'Node.js',
      'Express',
      'TypeScript',
      'SQL',
      'MongoDB',
      'REST APIs',
      'Redis',
      'Docker',
      'AWS',
      'Git',
    ],
  ],
  [
    /front.?end|react|next\.?js|ui developer/i,
    [
      'React',
      'JavaScript',
      'TypeScript',
      'HTML',
      'CSS',
      'Redux',
      'Next.js',
      'REST APIs',
      'Jest',
      'Git',
    ],
  ],
  [
    /data analyst|business analyst/i,
    ['SQL', 'Excel', 'Python', 'Power BI', 'Tableau', 'Statistics'],
  ],
  [
    /data scien|machine learning|\bml\b|\bai\b/i,
    [
      'Python',
      'Machine Learning',
      'Pandas',
      'NumPy',
      'Scikit-learn',
      'SQL',
      'Statistics',
      'PyTorch',
    ],
  ],
  [/devops|cloud|\bsre\b/i, ['AWS', 'Docker', 'Kubernetes', 'CI/CD', 'Terraform', 'Linux', 'Git']],
];

const RELATED_ROLES: [RegExp, string[]][] = [
  [
    /react native|mobile/i,
    ['React Developer', 'Flutter Developer', 'Android Developer', 'iOS Developer'],
  ],
  [
    /front.?end|react|next\.?js|ui developer/i,
    ['React Native Developer', 'Full Stack Developer', 'Next.js Developer', 'Frontend Engineer'],
  ],
  [/back.?end|node/i, ['Full Stack Developer', 'DevOps Engineer', 'Cloud Engineer']],
  [/full.?stack/i, ['Backend Developer', 'React Native Developer', 'DevOps Engineer']],
  [/data analyst/i, ['Data Scientist', 'Business Analyst', 'Data Engineer']],
  [/data scien|machine learning/i, ['ML Engineer', 'AI Engineer', 'Data Engineer']],
];

/** Roles people with this role often move into, offered as one-tap choices. */
export function relatedRoles(role: string) {
  return RELATED_ROLES.find(([pattern]) => pattern.test(role))?.[1] ?? [];
}

const normalizeSkill = (skill: string) =>
  skill
    .toLowerCase()
    .replace(/\.?js$/, '')
    .replace(/[^a-z0-9+#]/g, '');

export interface RoleTarget {
  role: string;
  currentRole: string;
  /** Applying for a different role than the resume shows. */
  switching: boolean;
  /** Skills the role asks for that are already on the resume. */
  matched: string[];
  /** Skills the role asks for that are not on the resume. */
  missing: string[];
}

export interface ResumeImprovement {
  original: { document: ResumeDocument; scores: CategoryScores };
  improved: { document: ResumeDocument; scores: CategoryScores };
  /** Parts of the improved document that differ: headline, summary, skills, highlight-<n>. */
  changed: string[];
  /** One line per improvement, shown above the improved resume. */
  notes: string[];
  target: RoleTarget;
}

function scoreOriginal(info: ResumeInfo, target: RoleTarget): CategoryScores {
  const skills = info.skills?.length ?? 0;
  const highlights = info.key_experience ?? [];
  const measured = highlights.filter((line) => /\d/.test(line)).length;
  const sections = [highlights.length, skills, info.education, info.email].filter(Boolean).length;
  const asked = target.matched.length + target.missing.length;
  return {
    // A resume written for another role is scored on how many of the new role's skills it shows.
    keywords: target.switching
      ? clamp(22 + (asked ? (target.matched.length / asked) * 50 : 0), 20, 70)
      : clamp(34 + skills * 3, 30, 74),
    impact: clamp(36 + (highlights.length ? (measured / highlights.length) * 34 : 0), 30, 72),
    ats: 64,
    structure: clamp(46 + sections * 7, 40, 78),
    clarity: target.switching ? 52 : 58,
  };
}

function listText(items: string[]) {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Backend: POST /resume/improve/ { target_role } → ResumeImprovement */
export async function improveResume(
  info: ResumeInfo,
  name: string,
  phone?: string,
  targetRole?: string
): Promise<ResumeImprovement> {
  await wait(3200);
  const currentRole = currentRoleOf(info) || 'Professional';
  const role = targetRole?.trim() || currentRole;
  const switching = normalizeSkill(role) !== normalizeSkill(currentRole);
  const skills = uniqueSkills(info.skills ?? []);
  const years = info.experience_years;
  const highlights = info.key_experience ?? [];

  const asked = ROLE_SKILLS.find(([pattern]) => pattern.test(role))?.[1] ?? [];
  const have = new Map(skills.map((skill) => [normalizeSkill(skill), skill]));
  const matched = asked
    .filter((skill) => have.has(normalizeSkill(skill)))
    .map((skill) => have.get(normalizeSkill(skill))!);
  const missing = asked.filter((skill) => !have.has(normalizeSkill(skill)));
  const target: RoleTarget = { role, currentRole, switching, matched, missing };

  // Skills the target role asks for go first, then the rest of the candidate's skills.
  const orderedSkills = uniqueSkills([...matched, ...skills]);
  const top = (matched.length ? matched : skills).slice(0, 3);

  const original: ResumeDocument = {
    name,
    headline: currentRole,
    contact: contactOf(info, phone),
    summary: '',
    highlights,
    skills: info.skills ?? [],
    education: info.education ? [info.education] : [],
  };

  const experience = years ? ` with ${years}+ years of experience` : '';
  const improvedHighlights = highlights.map(strengthen);
  const improved: ResumeDocument = {
    ...original,
    headline: switching
      ? `${currentRole} → ${role}${top.length ? ` | ${top.join(' · ')}` : ''}`
      : top.length
        ? `${role} | ${top.join(' · ')}`
        : role,
    summary: switching
      ? `${currentRole}${experience}${top.length ? ` in ${listText(top)}` : ''}, now focused on ${role} roles.${
          top.length
            ? ` Brings hands-on ${top[0]} experience that carries over directly to ${role} work.`
            : ''
        }`
      : `${role}${experience}${top.length ? ` working with ${listText(top)}` : ''}. Focused on delivering reliable, high-quality work and growing with every role.`,
    highlights: improvedHighlights,
    skills: orderedSkills,
  };

  const changed = ['headline', 'summary'];
  improvedHighlights.forEach((line, index) => {
    if (line !== highlights[index]) changed.push(`highlight-${index}`);
  });
  if (orderedSkills.join('|') !== original.skills.join('|')) changed.push('skills');

  const rewritten = changed.filter((key) => key.startsWith('highlight-')).length;
  const notes = [
    switching ? `Headline shows your move to ${role}` : 'Added a headline with your core skills',
    switching
      ? `Summary leads with skills that carry over to ${role}`
      : 'Wrote a short professional summary',
    matched.length ? `Moved ${matched.length} skills ${role} jobs ask for to the top` : '',
    rewritten ? `Rewrote ${rewritten} experience points to start with action verbs` : '',
    'Single-column, ATS-friendly layout',
  ].filter(Boolean);

  const before = scoreOriginal(info, target);
  const after: CategoryScores = {
    keywords: clamp(before.keywords + (switching ? 26 : 22), 0, switching ? 86 : 94),
    impact: clamp(before.impact + (rewritten ? 24 : 10), 0, 86),
    ats: 92,
    structure: 93,
    clarity: 87,
  };

  return {
    original: { document: original, scores: before },
    improved: { document: improved, scores: after },
    changed,
    notes,
    target,
  };
}

/** The improved resume plus the missing skills the candidate confirmed they really have. */
export function withConfirmedSkills(result: ResumeImprovement, confirmed: string[]) {
  const { document, scores } = result.improved;
  if (!confirmed.length) return { document, scores, changed: result.changed, notes: result.notes };
  const matchedCount = result.target.matched.length;
  const skills = uniqueSkills([
    ...document.skills.slice(0, matchedCount),
    ...confirmed,
    ...document.skills.slice(matchedCount),
  ]);
  return {
    document: { ...document, skills },
    scores: { ...scores, keywords: clamp(scores.keywords + confirmed.length * 4, 0, 96) },
    changed: result.changed.includes('skills') ? result.changed : [...result.changed, 'skills'],
    notes: [
      ...result.notes,
      `Added ${confirmed.length} ${confirmed.length === 1 ? 'skill' : 'skills'} you confirmed`,
    ],
  };
}

/** Backend: PUT /resume/active-version/ { version, added_skills } — the resume applications use. */
export async function chooseResumeVersion(version: 'improved' | 'original', addedSkills: string[]) {
  await wait(500);
  return { version, addedSkills };
}

// ---------------------------------------------------------------------------------------------
// PDF export through the browser's print dialog ("Save as PDF").

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PRINT_CSS = `
  @page { margin: 18mm; }
  body { font-family: Georgia, 'Times New Roman', serif; color: #111; font-size: 11pt; line-height: 1.45; margin: 0; }
  h1 { font-size: 20pt; margin: 0; }
  h2 { font-size: 10pt; letter-spacing: .08em; text-transform: uppercase; border-bottom: 1px solid #999; padding-bottom: 2px; margin: 16px 0 6px; }
  .headline { margin: 2px 0 4px; }
  .contact { font-size: 9pt; color: #444; }
  ul { margin: 4px 0 0 18px; padding: 0; }
  li { margin: 2px 0; }
  p { margin: 0 0 8px; }
`;

export function downloadResumePdf(doc: ResumeDocument) {
  const section = (title: string, body: string) => (body ? `<h2>${title}</h2>${body}` : '');
  const html = [
    `<h1>${escapeHtml(doc.name)}</h1>`,
    `<div class="headline">${escapeHtml(doc.headline)}</div>`,
    `<div class="contact">${doc.contact.map(escapeHtml).join(' · ')}</div>`,
    section('Summary', doc.summary ? `<p>${escapeHtml(doc.summary)}</p>` : ''),
    section(
      'Experience',
      doc.highlights.length
        ? `<ul>${doc.highlights.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`
        : ''
    ),
    section('Skills', doc.skills.length ? `<p>${escapeHtml(doc.skills.join(', '))}</p>` : ''),
    section('Education', doc.education.map((line) => `<p>${escapeHtml(line)}</p>`).join('')),
  ].join('');

  const win = window.open('', '_blank', 'width=900,height=1100');
  if (!win) return false;
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(doc.name)} — Resume</title><style>${PRINT_CSS}</style></head><body>${html}</body></html>`
  );
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 300);
  return true;
}
