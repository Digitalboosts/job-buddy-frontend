// Job title suggestions: common titles plus titles generated from tech stacks and their
// short names (e.g. "js" → JavaScript Developer, "k8s" → Kubernetes Engineer).

import Fuse from 'fuse.js';

type Kind = 'frontend' | 'backend' | 'fullstack' | 'mobile' | 'data' | 'ml' | 'devops' | 'qa' | 'design';

interface Tech {
  name: string;
  aliases: string[];
  kind: Kind;
  /** Replaces the kind's templates when they would read oddly (e.g. "DevOps Engineer (DevOps)"). */
  titles?: string[];
}

const TECHS: Tech[] = [
  // Frontend
  { name: 'React', aliases: ['react', 'reactjs', 'react.js', 'rjs'], kind: 'frontend' },
  { name: 'Angular', aliases: ['angular', 'angularjs', 'ng'], kind: 'frontend' },
  { name: 'Vue.js', aliases: ['vue', 'vuejs', 'vue.js'], kind: 'frontend' },
  { name: 'Next.js', aliases: ['next', 'nextjs', 'next.js'], kind: 'frontend' },
  { name: 'Svelte', aliases: ['svelte', 'sveltekit'], kind: 'frontend' },
  { name: 'JavaScript', aliases: ['js', 'javascript', 'es6', 'ecmascript'], kind: 'frontend' },
  { name: 'TypeScript', aliases: ['ts', 'typescript'], kind: 'frontend' },
  { name: 'HTML/CSS', aliases: ['html', 'css', 'html5', 'css3', 'tailwind', 'sass'], kind: 'frontend' },
  // Backend / languages
  { name: 'Node.js', aliases: ['node', 'nodejs', 'node.js', 'express', 'expressjs', 'nestjs'], kind: 'backend' },
  { name: 'Python', aliases: ['py', 'python', 'python3'], kind: 'backend' },
  { name: 'Django', aliases: ['django', 'drf'], kind: 'backend' },
  { name: 'Flask', aliases: ['flask'], kind: 'backend' },
  { name: 'FastAPI', aliases: ['fastapi', 'fast api'], kind: 'backend' },
  { name: 'Java', aliases: ['java', 'j2ee', 'jee'], kind: 'backend' },
  { name: 'Spring Boot', aliases: ['spring', 'springboot', 'spring boot'], kind: 'backend' },
  { name: 'Go', aliases: ['go', 'golang'], kind: 'backend' },
  { name: 'Rust', aliases: ['rust', 'rs'], kind: 'backend' },
  { name: 'C++', aliases: ['cpp', 'c++', 'cplusplus'], kind: 'backend' },
  { name: 'C', aliases: ['c', 'embedded c'], kind: 'backend', titles: ['C Developer', 'Embedded C Developer', 'Systems Programmer (C)'] },
  { name: 'C#', aliases: ['c#', 'csharp', 'c sharp'], kind: 'backend' },
  { name: '.NET', aliases: ['dotnet', '.net', 'asp.net', 'aspnet', 'net core'], kind: 'backend' },
  { name: 'PHP', aliases: ['php', 'laravel', 'symfony'], kind: 'backend' },
  { name: 'Ruby on Rails', aliases: ['ruby', 'rails', 'ror', 'ruby on rails'], kind: 'backend' },
  { name: 'Scala', aliases: ['scala'], kind: 'backend' },
  { name: 'GraphQL', aliases: ['graphql', 'gql'], kind: 'backend' },
  // Full stack
  { name: 'MERN', aliases: ['mern', 'mern stack'], kind: 'fullstack' },
  { name: 'MEAN', aliases: ['mean', 'mean stack'], kind: 'fullstack' },
  // Mobile
  { name: 'React Native', aliases: ['rn', 'react native', 'reactnative'], kind: 'mobile' },
  { name: 'Flutter', aliases: ['flutter', 'dart'], kind: 'mobile' },
  { name: 'Android', aliases: ['android', 'kotlin'], kind: 'mobile' },
  { name: 'iOS', aliases: ['ios', 'swift', 'swiftui', 'objective-c'], kind: 'mobile' },
  // Data
  { name: 'SQL', aliases: ['sql', 'mysql', 'postgres', 'postgresql', 'plsql'], kind: 'data' },
  { name: 'MongoDB', aliases: ['mongo', 'mongodb', 'nosql'], kind: 'data' },
  { name: 'Spark', aliases: ['spark', 'pyspark', 'apache spark'], kind: 'data' },
  { name: 'Snowflake', aliases: ['snowflake'], kind: 'data' },
  { name: 'Power BI', aliases: ['powerbi', 'power bi', 'pbi'], kind: 'data' },
  { name: 'Tableau', aliases: ['tableau'], kind: 'data' },
  // ML / AI
  { name: 'Machine Learning', aliases: ['ml', 'machine learning'], kind: 'ml', titles: ['Machine Learning Engineer', 'Senior Machine Learning Engineer', 'Machine Learning Researcher'] },
  { name: 'AI', aliases: ['ai', 'artificial intelligence', 'genai', 'gen ai', 'llm'], kind: 'ml' },
  { name: 'Deep Learning', aliases: ['dl', 'deep learning', 'pytorch', 'tensorflow', 'tf'], kind: 'ml' },
  { name: 'NLP', aliases: ['nlp', 'natural language processing'], kind: 'ml' },
  { name: 'Computer Vision', aliases: ['cv', 'computer vision', 'opencv'], kind: 'ml' },
  // DevOps / Cloud
  { name: 'DevOps', aliases: ['devops', 'ci/cd', 'cicd'], kind: 'devops', titles: ['DevOps Engineer', 'Senior DevOps Engineer', 'DevOps Architect'] },
  { name: 'AWS', aliases: ['aws', 'amazon web services'], kind: 'devops' },
  { name: 'Azure', aliases: ['azure', 'microsoft azure'], kind: 'devops' },
  { name: 'GCP', aliases: ['gcp', 'google cloud'], kind: 'devops' },
  { name: 'Kubernetes', aliases: ['k8s', 'kubernetes', 'kube'], kind: 'devops' },
  { name: 'Docker', aliases: ['docker', 'containers'], kind: 'devops' },
  { name: 'Terraform', aliases: ['terraform', 'tf', 'iac'], kind: 'devops' },
  { name: 'Linux', aliases: ['linux', 'unix', 'bash'], kind: 'devops' },
  // QA
  { name: 'Selenium', aliases: ['selenium'], kind: 'qa' },
  { name: 'Cypress', aliases: ['cypress'], kind: 'qa' },
  { name: 'Playwright', aliases: ['playwright'], kind: 'qa' },
  // Design
  { name: 'Figma', aliases: ['figma'], kind: 'design' },
];

const TEMPLATES: Record<Kind, (name: string) => string[]> = {
  frontend: (n) => [`${n} Developer`, `Senior ${n} Developer`, `Frontend Engineer (${n})`],
  backend: (n) => [`${n} Developer`, `${n} Backend Developer`, `Senior ${n} Developer`],
  fullstack: (n) => [`${n} Stack Developer`, `Full Stack Developer (${n})`],
  mobile: (n) => [`${n} Developer`, `Mobile App Developer (${n})`],
  data: (n) => [`${n} Developer`, `Data Engineer (${n})`, `Data Analyst (${n})`],
  ml: (n) => [`${n} Engineer`, `Senior ${n} Engineer`, `${n} Researcher`],
  devops: (n) => [`${n} Engineer`, `DevOps Engineer (${n})`, `Cloud Engineer (${n})`],
  qa: (n) => [`QA Automation Engineer (${n})`, `SDET (${n})`],
  design: (n) => [`UI/UX Designer (${n})`, `Product Designer (${n})`],
};

const COMMON_TITLES = [
  'Software Engineer', 'Senior Software Engineer', 'Staff Software Engineer', 'Principal Software Engineer',
  'Software Development Engineer I (SDE-1)', 'Software Development Engineer II (SDE-2)',
  'Software Development Engineer III (SDE-3)', 'Associate Software Engineer', 'Software Engineer Intern',
  'Frontend Developer', 'Frontend Engineer', 'Backend Developer', 'Backend Engineer',
  'Full Stack Developer', 'Full Stack Engineer', 'Web Developer', 'Mobile App Developer',
  'Data Engineer', 'Data Analyst', 'Data Scientist', 'Business Analyst', 'Business Intelligence Analyst',
  'Machine Learning Engineer', 'AI Engineer', 'MLOps Engineer', 'Research Scientist',
  'DevOps Engineer', 'Site Reliability Engineer (SRE)', 'Cloud Engineer', 'Cloud Architect',
  'Platform Engineer', 'Solutions Architect', 'Software Architect', 'Database Administrator',
  'QA Engineer', 'QA Automation Engineer', 'SDET', 'Test Engineer',
  'Security Engineer', 'Cybersecurity Analyst', 'Network Engineer', 'Systems Engineer',
  'Embedded Software Engineer', 'Firmware Engineer', 'Game Developer',
  'Engineering Manager', 'Technical Lead', 'Tech Lead', 'Product Manager', 'Technical Product Manager',
  'Project Manager', 'Scrum Master', 'UI/UX Designer', 'Product Designer', 'Technical Writer',
  'Developer Advocate', 'Support Engineer', 'Forward Deployed Engineer', 'Solutions Engineer',
];

interface Entry {
  title: string;
  aliases: string[];
}

function buildCatalog(): Entry[] {
  const byTitle = new Map<string, Entry>();
  const add = (title: string, aliases: string[] = []) => {
    const existing = byTitle.get(title.toLowerCase());
    if (existing) existing.aliases.push(...aliases);
    else byTitle.set(title.toLowerCase(), { title, aliases: [...aliases] });
  };
  COMMON_TITLES.forEach((title) => add(title));
  for (const tech of TECHS) {
    (tech.titles ?? TEMPLATES[tech.kind](tech.name)).forEach((title) => add(title, [tech.name, ...tech.aliases]));
  }
  // Common abbreviations for generic titles.
  add('Site Reliability Engineer (SRE)', ['sre']);
  add('Full Stack Developer', ['fullstack', 'full stack', 'fsd']);
  add('Software Development Engineer I (SDE-1)', ['sde', 'sde1', 'sde 1', 'sde-1']);
  add('Software Development Engineer II (SDE-2)', ['sde', 'sde2', 'sde 2', 'sde-2']);
  add('Software Development Engineer III (SDE-3)', ['sde', 'sde3', 'sde 3', 'sde-3']);
  add('Software Engineer', ['swe', 'se', 'sde']);
  add('Machine Learning Engineer', ['mle']);
  add('UI/UX Designer', ['ui', 'ux', 'uiux']);
  return [...byTitle.values()];
}

const CATALOG = buildCatalog();

const fuse = new Fuse(CATALOG, {
  keys: [
    { name: 'aliases', weight: 0.6 },
    { name: 'title', weight: 0.4 },
  ],
  threshold: 0.4,
  ignoreLocation: true,
  includeScore: true,
});

function normalize(value: string) {
  return value.trim().toLowerCase();
}

/**
 * Titles matching what the user typed. An exact tech alias ("js", "k8s") ranks its titles first,
 * then fuzzy matches on titles and aliases (typos like "pythn" still match).
 */
export function suggestJobTitles(query: string, limit = 8): string[] {
  const q = normalize(query);
  if (!q) return [];
  const exact = CATALOG.filter((entry) => entry.aliases.some((alias) => normalize(alias) === q));
  const prefix = CATALOG.filter((entry) => normalize(entry.title).startsWith(q));
  // Very short queries ("ml", "rn") are abbreviations; fuzzy matching them only adds noise.
  // Once there are direct matches, keep only near-exact fuzzy hits so unrelated titles don't trail in.
  const maxScore = exact.length || prefix.length ? 0.05 : 0.4;
  const fuzzy =
    q.length <= 3
      ? []
      : fuse
          .search(q, { limit: limit * 2 })
          .filter((result) => (result.score ?? 1) <= maxScore)
          .map((result) => result.item);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of [...exact, ...prefix, ...fuzzy]) {
    if (seen.has(entry.title)) continue;
    seen.add(entry.title);
    out.push(entry.title);
    if (out.length >= limit) break;
  }
  return out;
}

/** Titles to show before the user types: the resume's titles, then titles for their top skills. */
export function prefilledJobTitles(input: { titles?: string[]; skills?: string[] }, limit = 8): string[] {
  const out: string[] = [];
  const push = (title?: string) => {
    const clean = title?.trim();
    if (clean && !out.some((item) => item.toLowerCase() === clean.toLowerCase())) out.push(clean);
  };
  input.titles?.forEach(push);
  for (const skill of input.skills ?? []) {
    if (out.length >= limit) break;
    // Short skills ("C", "Go") must match an alias exactly, never fuzzily.
    const match = suggestJobTitles(skill, 1)[0];
    if (skill.trim().length > 3 || CATALOG.some((entry) => entry.aliases.some((alias) => normalize(alias) === normalize(skill)))) {
      push(match);
    }
  }
  if (out.length < 3) ['Software Engineer', 'Full Stack Developer', 'Backend Developer'].forEach(push);
  return out.slice(0, limit);
}
