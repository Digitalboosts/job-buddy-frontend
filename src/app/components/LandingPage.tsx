'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  MessageCircle,
  Plus,
  Sparkles,
  Check,
  Search,
  FileCheck2,
  ChartNoAxesCombined,
  Clock3,
  Files,
  ScanText,
  Send,
  UserRound,
  Layers,
  Sun,
  Moon,
  ShieldCheck,
  CircleCheck,
  type LucideIcon,
} from 'lucide-react';
import styles from './LandingPage.module.css';
import faqStyles from './FaqSection.module.css';
import {
  AgentIllustration,
  ResumeIllustration,
  TrackingIllustration,
  StepIllustration,
} from './LandingIllustrations';
import { Instrument_Serif } from 'next/font/google';
import { useTheme } from '@/lib/theme';
import { isAuthenticated } from '@/lib/auth';
import { usePlans } from '@/lib/usePlans';
import { formatPlanPrice } from '@/lib/billing';
import { formatLimit, planFeatureLabel } from '@/lib/subscription';

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic' });

const START_URL = '/dashboard';

const MONO = 'font-mono text-xs tracking-[0.14em]';
const H2 =
  'text-[clamp(34px,4vw,52px)] leading-[1.1] tracking-[-0.03em] font-semibold text-balance';
const STEPS = [
  {
    n: '01',
    t: 'Upload your resume',
    d: 'Add your base resume and the roles, locations and seniority you want.',
  },
  {
    n: '02',
    t: 'Connect LinkedIn',
    d: 'JobBuddy searches LinkedIn for openings that match your preferences.',
  },
  {
    n: '03',
    t: 'It tailors each application',
    d: 'A resume and cover letter are rewritten for every job description.',
  },
  {
    n: '04',
    t: 'Track results',
    d: 'See every application as applied or failed on your dashboard.',
  },
];

const FEATURES: { t: string; d: string; icon: LucideIcon }[] = [
  {
    t: 'The right roles, found for you',
    d: 'LinkedIn openings matched to the roles and locations you actually want.',
    icon: Search,
  },
  {
    t: 'A resume made for each role',
    d: 'Your real experience, reworded for the requirements of each job description.',
    icon: FileCheck2,
  },
  {
    t: 'Forms filled, with you in control',
    d: 'Easy Apply forms filled with your saved details. Pause on LinkedIn to edit any form before it goes.',
    icon: Send,
  },
  {
    t: 'Cover letters with context',
    d: 'A letter written for the role and company, instead of another copy-paste.',
    icon: ScanText,
  },
  {
    t: 'Different roles. Different profiles.',
    d: 'Keep separate resume profiles for the different paths you’re exploring.',
    icon: Layers,
  },
  {
    t: 'A profile that tells your story',
    d: 'Refine your LinkedIn headline, summary and skills. Included in paid plans.',
    icon: UserRound,
  },
];

const PROBLEMS = [
  {
    t: 'The same forms. Again.',
    d: 'Your name, notice period and salary expectations. Typed into another application.',
    solution: 'Your saved answers do the heavy lifting.',
    icon: Files,
  },
  {
    t: 'A resume that feels generic.',
    d: 'Different jobs ask for different strengths. One resume can’t emphasize everything.',
    solution: 'Each application is tailored to its job.',
    icon: ScanText,
  },
  {
    t: 'Another evening spent scrolling.',
    d: 'Finding relevant openings shouldn’t take over the time you have to prepare.',
    solution: 'Matching roles are found from your preferences.',
    icon: Clock3,
  },
];

const COMPARISON = [
  {
    task: 'Finding matching roles',
    manual: 'Scroll LinkedIn every day',
    buddy: 'Searched for you from your preferences',
  },
  {
    task: 'Choosing where to apply',
    manual: 'Apply to everything and hope',
    buddy: 'Match score against your resume',
  },
  { task: 'Resume', manual: 'Same file for every job', buddy: 'Reworded for each job description' },
  {
    task: 'Cover letter',
    manual: 'Skipped, or copy-pasted',
    buddy: 'Written for the role and company',
  },
  {
    task: 'Easy Apply forms',
    manual: 'Filled in one by one',
    buddy: 'Filled with your saved answers',
  },
  {
    task: 'Tracking',
    manual: 'A spreadsheet, if you remember',
    buddy: 'Applied and failed, on one dashboard',
  },
];

// Answers describe the product as it works today; review before launch.
const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: 'What does JobBuddy actually do?',
    a: 'It works as your AI job search agent. It finds LinkedIn jobs that match the roles and locations you choose, scores each one against your resume so you can focus on the best fits, tailors your resume and a cover letter for each one, fills the Easy Apply form with your saved details, and logs every application on your dashboard.',
  },
  {
    q: 'Which job sites does it work with?',
    a: 'LinkedIn Easy Apply today. Naukri and Indeed are next, and Unlimited users get early access when they ship.',
  },
  {
    q: 'Is my LinkedIn account safe?',
    a: 'We can’t guarantee that. LinkedIn’s User Agreement restricts third-party tools and browser extensions that automate activity on its site, and LinkedIn may limit or restrict accounts it believes break those rules. The JobBuddy extension only acts when you start it from the dashboard, never reads your messages, connections or password, and stays within your plan’s daily cap. Whether to use it on your account is your decision.',
  },
  {
    q: 'Will a tailored resume get past applicant tracking systems?',
    a: 'Each resume is reworded to use the language of the job description, which is what applicant tracking systems and recruiters look for. Your real experience stays the same; only the wording and emphasis change.',
  },
  {
    q: 'What happens if an application fails?',
    a: 'It is marked as Failed on your dashboard, so you always know which jobs did not go through.',
  },
  {
    q: 'Is there a free plan?',
    a: 'Yes. The Free plan includes a limited application allowance with a tailored resume and dashboard tracking. No card needed.',
  },
  {
    q: 'What data do you store?',
    a: (
      <>
        Your account details, resume, saved answers and application history. The{' '}
        <Link
          href="/privacy-policy"
          className="text-[var(--lp-accent-text)] underline-offset-2 hover:underline"
        >
          privacy policy
        </Link>{' '}
        covers exactly what is collected and how to delete it.
      </>
    ),
  },
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div className={`${MONO} text-[var(--lp-accent-text)]`}>{children}</div>;
}

function Accent({ children, mint = true }: { children: React.ReactNode; mint?: boolean }) {
  return (
    <span
      className={`${serif.className} font-normal tracking-[-0.01em] ${mint ? 'text-[var(--lp-accent-text)]' : ''}`}
    >
      {children}
    </span>
  );
}

function StartFreeLink({
  children = 'Start for free',
  placement,
  className = styles.primary,
}: {
  children?: React.ReactNode;
  placement: string;
  className?: string;
}) {
  return (
    <Link href={START_URL} className={className} data-cta-placement={placement}>
      {children}
      <ArrowRight size={17} aria-hidden="true" />
    </Link>
  );
}

function Brand({ priority = false }: { priority?: boolean }) {
  return (
    <Link href="/" className={styles.brand}>
      <span className={styles.brandMark}>
        <Image
          src="/assets/images/app_logo.png"
          alt=""
          width={36}
          height={36}
          sizes="36px"
          priority={priority}
          className={styles.brandLogo}
        />
      </span>
      JobBuddy
    </Link>
  );
}

function Nav() {
  const { theme, toggleTheme } = useTheme();
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    setSignedIn(isAuthenticated());
  }, []);
  return (
    <nav className={styles.nav} aria-label="Main navigation">
      <div className={styles.navInner}>
        <Brand priority />
        <div className={styles.navLinks}>
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className={styles.navActions}>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className={styles.themeButton}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <Link href={signedIn ? '/dashboard' : '/login'}>{signedIn ? 'Dashboard' : 'Log in'}</Link>
          <StartFreeLink placement="navigation" className={`${styles.primary} ${styles.navCta}`} />
        </div>
      </div>
    </nav>
  );
}

function Hero({ paused, onToggleMotion }: { paused: boolean; onToggleMotion: () => void }) {
  return (
    <header className={styles.hero}>
      <div className={styles.heroCopy}>
        <div className={styles.beta}>
          <span /> YOUR AI CAREER AGENT
        </div>
        <h1>
          Less applying.
          <br />
          <Accent>More possibility.</Accent>
        </h1>
        <p className={styles.heroDescription}>
          Meet the AI agent that finds LinkedIn roles that fit you, scores each one against your
          resume and tailors every application. Apply to fewer, better-matched jobs, and spend more
          time preparing for interviews.
        </p>
        <div className={styles.heroTags}>
          <span>
            <Check size={14} />
            Matching roles
          </span>
          <span>
            <Check size={14} />
            Tailored resumes
          </span>
          <span>
            <Check size={14} />
            Match scores
          </span>
        </div>
        <div className={styles.actions}>
          <StartFreeLink placement="hero" />
          <a href="#how" className={styles.secondary}>
            See how it works
            <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <p className={styles.microCopy}>
          <FileCheck2 size={14} aria-hidden="true" />
          Free applications, with a tailored resume for each.
        </p>
        <p className={styles.microCopy}>
          <ShieldCheck size={14} aria-hidden="true" />
          Start with the free plan. No card needed.
        </p>
      </div>
      <AgentIllustration paused={paused} onToggle={onToggleMotion} />
    </header>
  );
}

function Benefits() {
  const benefits = [
    { icon: Search, t: 'Your AI career agent', d: 'Find, match, tailor and track in one place' },
    { icon: FileCheck2, t: 'Your experience, personalized', d: 'A tailored resume for each role' },
    {
      icon: ChartNoAxesCombined,
      t: 'Every application, visible',
      d: 'Know what was sent and where',
    },
  ];
  return (
    <section className={styles.benefitStrip} aria-label="What JobBuddy helps with">
      <div className={styles.benefitInner}>
        {benefits.map(({ icon: Icon, t, d }) => (
          <div key={t} className={styles.benefit}>
            <span className={styles.icon}>
              <Icon size={19} aria-hidden="true" />
            </span>
            <div>
              <strong>{t}</strong>
              <p>{d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Problem() {
  return (
    <section className={styles.section} aria-labelledby="problem-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeading}>
          <Eyebrow>SOUND FAMILIAR?</Eyebrow>
          <h2 id="problem-heading" className={H2}>
            Job searching is work.
            <br />
            <Accent>The busywork doesn’t have to be.</Accent>
          </h2>
        </div>
      </div>
      <div className={styles.threeGrid}>
        {PROBLEMS.map(({ t, d, solution, icon: Icon }) => (
          <article key={t} className={styles.problemCard}>
            <div className={styles.problemBody}>
              <Icon size={25} strokeWidth={1.5} aria-hidden="true" />
              <h3 className={styles.cardTitle}>{t}</h3>
              <p className={styles.cardDescription}>{d}</p>
            </div>
            <div className={styles.solution}>
              <CircleCheck size={17} aria-hidden="true" />
              <span>{solution}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how" className={styles.howSection} aria-labelledby="how-heading">
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionHeading}>
            <Eyebrow>FROM RESUME TO APPLICATION</Eyebrow>
            <h2 id="how-heading" className={H2}>
              You set the direction.
              <br />
              <Accent>JobBuddy does the legwork.</Accent>
            </h2>
            <p className={styles.sectionDescription}>
              Your preferences guide the search. Your experience shapes every application.
            </p>
          </div>
        </div>
        <div className={styles.stepGrid}>
          {STEPS.map((step, index) => (
            <article key={step.n} className={styles.step}>
              <div className={styles.stepNumber}>
                <span>STEP {step.n}</span>
                {index < 3 ? (
                  <ArrowRight size={15} aria-hidden="true" />
                ) : (
                  <Check size={15} aria-hidden="true" />
                )}
              </div>
              <StepIllustration step={index} />
              <h3 className={styles.cardTitle}>{step.t}</h3>
              <p className={styles.cardDescription}>{step.d}</p>
            </article>
          ))}
        </div>
        <div className={styles.inlineCta}>
          <div>
            <h3>Your next move starts with your resume.</h3>
            <p>Add your resume, choose your target roles and start with the free plan.</p>
          </div>
          <StartFreeLink placement="how-it-works" />
        </div>
      </div>
    </section>
  );
}

function Product() {
  const visuals = [
    {
      key: 'resume',
      illustration: <ResumeIllustration />,
      t: 'Same experience. A better fit.',
      d: 'A resume and cover letter shaped around the role, while keeping your experience intact.',
    },
    {
      key: 'tracking',
      illustration: <TrackingIllustration />,
      t: 'A clear view of your next move.',
      d: 'See applied, failed and queued applications together. No spreadsheet to keep up with.',
    },
  ];
  return (
    <section id="product" className={styles.section} aria-labelledby="product-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeading}>
          <Eyebrow>A CLOSER LOOK</Eyebrow>
          <h2 id="product-heading" className={H2}>
            Personalized applications.
            <br />
            <Accent>One organized search.</Accent>
          </h2>
          <p className={styles.sectionDescription}>
            See how your resume and application history come together. Start with the included
            application allowance on the free plan.
          </p>
        </div>
        <StartFreeLink placement="product" className={styles.textLink}>
          Try the free plan
        </StartFreeLink>
      </div>
      <div className={styles.productGrid}>
        {visuals.map((v) => (
          <figure key={v.key} className={styles.productCard}>
            {v.illustration}
            <figcaption>
              <h3 className={styles.cardTitle}>{v.t}</h3>
              <p className={styles.cardDescription}>{v.d}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className={styles.featuresSection} aria-labelledby="features-heading">
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={styles.sectionHeading}>
            <Eyebrow>BUILT AROUND YOUR NEXT MOVE</Eyebrow>
            <h2 id="features-heading" className={H2}>
              Every part of applying,
              <br />
              <Accent>a little more effortless.</Accent>
            </h2>
          </div>
        </div>
        <div className={styles.threeGrid}>
          {FEATURES.map(({ t, d, icon: Icon }) => (
            <article key={t} className={styles.featureCard}>
              <span className={styles.icon}>
                <Icon size={21} aria-hidden="true" />
              </span>
              <h3 className={styles.cardTitle}>{t}</h3>
              <p className={styles.cardDescription}>{d}</p>
            </article>
          ))}
        </div>
        <div className={styles.roadmap}>
          <Sparkles size={15} aria-hidden="true" />
          <span>Coming next</span>Naukri & Indeed · LinkedIn referrals · Daily posting
        </div>
      </div>
    </section>
  );
}

function Comparison() {
  return (
    <section className={styles.section} aria-labelledby="comparison-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeading}>
          <Eyebrow>MAKE ROOM FOR WHAT’S NEXT</Eyebrow>
          <h2 id="comparison-heading" className={H2}>
            A different way
            <br />
            <Accent>to spend your job-search time.</Accent>
          </h2>
        </div>
      </div>
      <div className={styles.comparison}>
        <div className={styles.comparisonHeader} aria-hidden="true">
          <span>THE TASK</span>
          <span>ON YOUR OWN</span>
          <span>WITH JOBBUDDY</span>
        </div>
        {COMPARISON.map((row) => (
          <article key={row.task} className={styles.comparisonRow}>
            <h3>{row.task}</h3>
            <p>
              <span className={styles.mobileLabel}>ON YOUR OWN</span>
              {row.manual}
            </p>
            <div>
              <Check size={16} aria-hidden="true" />
              <span className={styles.mobileLabel}>WITH JOBBUDDY</span>
              <span>{row.buddy}</span>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function StartPreview() {
  const agenda = [
    {
      t: 'Start with your goals',
      d: 'Choose the roles, locations and experience levels you’re looking for.',
    },
    {
      t: 'Add your resume',
      d: 'Use your experience to create a tailored resume for each application.',
    },
    {
      t: 'Start with the free plan',
      d: 'Use your free application allowance and track results from your dashboard.',
    },
  ];
  return (
    <section className={styles.section} aria-labelledby="preview-heading">
      <div className={styles.startPreview}>
        <div className={styles.previewHeader}>
          <div className={styles.sectionHeading}>
            <Eyebrow>YOUR SEARCH, YOUR PACE</Eyebrow>
            <h2 id="preview-heading" className={H2}>
              Start with free.
              <br />
              <Accent>Grow when you’re ready.</Accent>
            </h2>
          </div>
          <StartFreeLink placement="getting-started" />
        </div>
        <div className={styles.threeGrid}>
          {agenda.map((item, index) => (
            <div key={item.t} className={styles.agenda}>
              <span className={styles.agendaNumber}>0{index + 1}</span>
              <div>
                <h3>{item.t}</h3>
                <p>{item.d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  const { plans, loading, error, reload } = usePlans();
  const [selectedPlan, setSelectedPlan] = useState<number | null>(null);
  const visiblePlan = plans.some((plan) => plan.id === selectedPlan) ? selectedPlan : plans[0]?.id;
  return (
    <section id="pricing" className={styles.section} aria-labelledby="pricing-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeading}>
          <Eyebrow>A PLAN FOR YOUR PACE</Eyebrow>
          <h2 id="pricing-heading" className={H2}>
            Start small.
            <br />
            <Accent>Scale your search.</Accent>
          </h2>
          <p className={styles.sectionDescription}>
            Try the workflow for free, or choose a plan for a more active search.
          </p>
        </div>
      </div>
      {loading && (
        <p role="status" className="py-6 text-sm text-muted-foreground">
          Loading plans…
        </p>
      )}
      {error && (
        <p role="alert" className="py-6 text-sm text-danger">
          {error}{' '}
          <button onClick={reload} className="underline">
            Retry plans
          </button>
        </p>
      )}
      {!loading && !error && !plans.length && (
        <p className="py-6 text-sm text-muted-foreground">
          Plans are unavailable right now. Please check back shortly.
        </p>
      )}
      <div className={styles.mobilePlanPicker} role="group" aria-label="Choose a plan to compare">
        {plans.map((plan) => (
          <button
            type="button"
            key={plan.id}
            aria-pressed={visiblePlan === plan.id}
            onClick={() => setSelectedPlan(plan.id)}
          >
            {plan.subscription_plan_name}
          </button>
        ))}
      </div>
      <div className={styles.pricingGrid}>
        {plans.map((plan) => {
          const free = plan.subscription_billing_type === 'free';
          return (
            <article
              key={plan.id}
              className={styles.tier}
              data-mobile-selected={visiblePlan === plan.id}
            >
              <div className={styles.tierTitle}>
                <h3>{plan.subscription_plan_name}</h3>
              </div>
              <div>
                <div className={styles.price}>
                  {formatPlanPrice(plan.subscription_amount, plan.subscription_currency)}
                  {!free && <span> / {plan.subscription_duration_days} days</span>}
                </div>
                <p className={styles.priceNote}>
                  {free
                    ? 'Included automatically. No card needed.'
                    : `${plan.subscription_billing_type} plan`}
                </p>
              </div>
              <div className={styles.cap}>
                <strong>{formatLimit(plan.subscription_day_limit)} applications / day</strong>
                <p>
                  {formatLimit(plan.subscription_weekly_limit)} / week ·{' '}
                  {formatLimit(plan.subscription_monthly_limit)} / month
                </p>
                <p>{formatLimit(plan.subscription_resume_profile_limit)} resume profiles</p>
                <p>{formatLimit(plan.subscription_tailor_resume_limit)} tailored resumes / month</p>
              </div>
              <ul>
                {plan.subscription_features.map((feature) => (
                  <li key={feature}>
                    <Check size={14} aria-hidden="true" />
                    <span>{planFeatureLabel(feature)}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={free ? START_URL : `/billing?plan_id=${plan.id}`}
                className={free ? styles.secondary : styles.primary}
              >
                {free ? 'Start for free' : `Choose ${plan.subscription_plan_name}`}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </article>
          );
        })}
      </div>
      <p className={styles.pricingNote}>
        Not sure where to start?{' '}
        <StartFreeLink placement="pricing" className={styles.textLink}>
          Start with the free plan
        </StartFreeLink>
      </p>
    </section>
  );
}

function Faq() {
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);

  return (
    <section id="faq" aria-labelledby="faq-heading" className={faqStyles.section}>
      <div className={faqStyles.layout}>
        <div className={faqStyles.intro}>
          <div className={faqStyles.eyebrow}>
            <span /> GOOD QUESTIONS. CLEAR ANSWERS.
          </div>
          <h2 id="faq-heading" className={`${H2} ${faqStyles.heading}`}>
            Questions,
            <br />
            <Accent>answered.</Accent>
          </h2>
          <p className={faqStyles.description}>
            From your first application to your account details. Here&apos;s what you need to know.
          </p>
          <div className={faqStyles.startCard}>
            <div className={faqStyles.chatArt} aria-hidden="true">
              <div className={faqStyles.chatBubble}>
                <MessageCircle size={19} />
                <span>Ready for your next move?</span>
              </div>
              <div className={faqStyles.replyBubble}>
                <Sparkles size={15} />
                <span>Start with free.</span>
                <span className={faqStyles.chatDots}>
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            </div>
            <h3>Try it with your own resume.</h3>
            <p>
              Start with free applications, a tailored resume for each job and one dashboard to
              track it all.
            </p>
            <StartFreeLink placement="faq" className={faqStyles.startLink} />
            <span className={faqStyles.startNote}>Free plan · No card needed</span>
          </div>
        </div>
        <div className={faqStyles.questions}>
          <div className={faqStyles.listHeader}>
            <span>THE ESSENTIALS</span>
            <span>{FAQS.length} questions, covered</span>
          </div>
          {FAQS.map((f, index) => {
            const open = openQuestion === index;
            return (
              <article key={f.q} className={faqStyles.question} data-open={open}>
                <h3>
                  <button
                    type="button"
                    id={`faq-question-${index}`}
                    className={faqStyles.trigger}
                    aria-expanded={open}
                    aria-controls={`faq-answer-${index}`}
                    onClick={() => setOpenQuestion(open ? null : index)}
                  >
                    <span className={faqStyles.number} aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className={faqStyles.questionText}>{f.q}</span>
                    <span className={faqStyles.toggle} aria-hidden="true">
                      <Plus size={17} />
                    </span>
                  </button>
                </h3>
                <div
                  id={`faq-answer-${index}`}
                  role="region"
                  aria-labelledby={`faq-question-${index}`}
                  aria-hidden={!open}
                  inert={!open}
                  className={faqStyles.answer}
                >
                  <div className={faqStyles.answerInner}>
                    <div className={faqStyles.answerContent}>{f.a}</div>
                  </div>
                </div>
              </article>
            );
          })}
          <div className={faqStyles.bottomNote}>
            <MessageCircle size={15} aria-hidden="true" />
            <span>
              Ready to try it?{' '}
              <Link href={START_URL}>
                Start with the free plan
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section id="get-started" className={styles.section} aria-labelledby="get-started-heading">
      <div className={styles.getStarted}>
        <div className={styles.getStartedCopy}>
          <Eyebrow>YOUR NEXT MOVE STARTS HERE</Eyebrow>
          <h2 id="get-started-heading" className={H2}>
            Less busywork.
            <br />
            <Accent>A fresh start, for free.</Accent>
          </h2>
          <p className={styles.sectionDescription}>
            Bring your resume and choose the roles you want. Start with the free plan, keep your
            applications organized and upgrade when you need a more active search.
          </p>
          <p className={styles.microCopy}>
            <ShieldCheck size={15} aria-hidden="true" />
            No card needed. You choose your application limits.
          </p>
        </div>
        <div className={styles.getStartedCard}>
          <span className={`${styles.icon} ${styles.getStartedIcon}`}>
            <Sparkles size={22} aria-hidden="true" />
          </span>
          <h3>Your free plan includes</h3>
          <p>A simple way to put JobBuddy to work for your next career move.</p>
          <div className={styles.getStartedBenefits}>
            <span>
              <Check size={15} aria-hidden="true" />
              Free application allowance
            </span>
            <span>
              <Check size={15} aria-hidden="true" />A tailored resume for each job
            </span>
            <span>
              <Check size={15} aria-hidden="true" />1 resume profile and dashboard tracking
            </span>
          </div>
          <StartFreeLink placement="final-cta" />
          <span className={styles.getStartedFinePrint}>Start free. Upgrade when you’re ready.</span>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <Brand />
          <p>
            Your AI agent for matching roles, tailored resumes and a more organized LinkedIn job
            search.
          </p>
        </div>
        <div className={styles.footerGroup}>
          <strong>Explore</strong>
          <a href="#how">How it works</a>
          <a href="#product">The workflow</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className={styles.footerGroup}>
          <strong>Your next move</strong>
          <Link href={START_URL}>Start for free</Link>
          <Link href="/login">Log in</Link>
          <Link href="/privacy-policy">Privacy policy</Link>
          <Link href="/terms">Terms of service</Link>
        </div>
      </div>
      <div className={styles.footerBottom}>
        <span>© 2026 JobBuddy</span>
        <span>Built for your next career move.</span>
      </div>
    </footer>
  );
}

function MobileStartCta() {
  return (
    <aside className={styles.mobileCta} aria-label="Start with the free plan">
      <div className={styles.mobileCtaCopy}>
        <strong>Your next move, for free.</strong>
        <span>Free plan · No card needed</span>
      </div>
      <StartFreeLink placement="mobile-sticky" />
    </aside>
  );
}

export default function LandingPage() {
  const [motionPaused, setMotionPaused] = useState(false);
  return (
    <div
      data-motion={motionPaused ? 'paused' : 'playing'}
      className={`landing min-h-screen bg-[var(--lp-bg)] text-[var(--lp-fg)] transition-colors ${styles.page}`}
    >
      <Nav />
      <main>
        <Hero paused={motionPaused} onToggleMotion={() => setMotionPaused((paused) => !paused)} />
        <Benefits />
        <Problem />
        <HowItWorks />
        <Product />
        <Features />
        <Comparison />
        <StartPreview />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
      <MobileStartCta />
    </div>
  );
}
