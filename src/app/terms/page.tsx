import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import ThemeToggle from '@/components/ThemeToggle';

export const metadata: Metadata = {
  title: 'Terms of Service — JobBuddy',
  description: 'The terms that govern your use of JobBuddy and the JobBuddy Chrome extension.',
};

const LAST_UPDATED = '17 December 2026';
// TODO: replace with the real support / grievance email before publishing.
const CONTACT_EMAIL = 'support@your-domain.com';

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: 'acceptance',
    title: 'Acceptance of these terms',
    body: (
      <>
        <p>
          These Terms of Service (&quot;Terms&quot;) govern your use of JobBuddy — the web dashboard and the JobBuddy
          Chrome extension (together, the &quot;Service&quot;). By creating an account, installing the extension or
          using the Service in any way, you agree to these Terms. If you do not agree, do not use the Service.
        </p>
        <p>
          These Terms work together with our{' '}
          <Link href="/privacy-policy">Privacy Policy</Link>, which explains what data we collect and how we use it.
        </p>
      </>
    ),
  },
  {
    id: 'eligibility',
    title: 'Who can use JobBuddy',
    body: (
      <p>
        You must be at least 18 years old and able to enter into a binding agreement to use JobBuddy. By using the
        Service you confirm that you meet these requirements and that the information you give us is accurate.
      </p>
    ),
  },
  {
    id: 'account',
    title: 'Your account',
    body: (
      <>
        <p>
          You are responsible for the activity that happens under your account and for keeping your login details
          secure. Do not share your account or let anyone else use it. Tell us promptly if you believe your account has
          been accessed without your permission.
        </p>
        <p>One person may hold one account. We may refuse, suspend or remove accounts that break these Terms.</p>
      </>
    ),
  },
  {
    id: 'service',
    title: 'What the Service does',
    body: (
      <>
        <p>JobBuddy helps you find and apply to jobs. When you ask it to, the Service:</p>
        <ul>
          <li>Reads the resume and details you provide and uses them to score how well jobs match you.</li>
          <li>
            Collects LinkedIn job listings through the Chrome extension and shows you the best fits in the dashboard.
          </li>
          <li>
            Prepares answers to application questions and fills and submits LinkedIn Easy Apply forms on your behalf when
            you start an application.
          </li>
          <li>Tracks the jobs you have applied to and applies the limits of your plan.</li>
        </ul>
        <p>
          The extension only acts when you start an action from the dashboard and only runs on LinkedIn and JobBuddy.
          How it works in detail is described in our <Link href="/privacy-policy">Privacy Policy</Link>.
        </p>
      </>
    ),
  },
  {
    id: 'responsibilities',
    title: 'Your responsibilities',
    body: (
      <>
        <p>When you use JobBuddy, you agree to:</p>
        <ul>
          <li>Give accurate, up-to-date information in your resume, profile and saved answers.</li>
          <li>Review the applications and answers JobBuddy prepares — you are responsible for what is submitted in your name.</li>
          <li>
            Use the Service in line with LinkedIn&apos;s User Agreement and the terms of any other site you apply
            through. LinkedIn restricts third-party tools that automate activity and may limit accounts it believes break
            its rules; you accept that risk when you use the extension.
          </li>
          <li>Comply with all laws that apply to your use of the Service and to your job search.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>Use the Service for any unlawful, misleading or fraudulent purpose.</li>
          <li>Submit false information or impersonate another person in an application.</li>
          <li>Reverse engineer, scrape, resell or build a competing service from JobBuddy.</li>
          <li>Interfere with, overload or try to gain unauthorised access to the Service or its systems.</li>
          <li>Use the Service to send spam or to collect data about other people without a lawful basis.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'plans',
    title: 'Plans, allowances and payments',
    body: (
      <>
        <p>
          JobBuddy offers a free allowance and paid plans. Paid plans unlock a larger application allowance and
          additional features, as described at checkout.
        </p>
        <ul>
          <li>Payments are processed by Razorpay. Card, UPI and bank details are entered directly with Razorpay and never reach our servers.</li>
          <li>Prices and plan limits may change; any change applies to future purchases, not to a plan you have already paid for.</li>
          <li>Unless the law requires otherwise or we say so in writing, payments for a plan or allowance are non-refundable once applications have been used.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'ip',
    title: 'Intellectual property',
    body: (
      <>
        <p>
          JobBuddy, including its software, design, logos and content, belongs to us and is protected by law. We grant
          you a limited, personal, non-transferable licence to use the Service while these Terms are in force.
        </p>
        <p>
          You keep ownership of the content you provide, such as your resume and answers. You grant us the licence we
          need to process that content to provide the Service to you.
        </p>
      </>
    ),
  },
  {
    id: 'third-parties',
    title: 'Third-party sites and services',
    body: (
      <p>
        The Service works with third parties such as LinkedIn, Razorpay and the AI providers that process your content.
        We do not control those services, and your use of them is subject to their own terms. We are not responsible for
        the availability, content or actions of any third-party site or service.
      </p>
    ),
  },
  {
    id: 'disclaimer',
    title: 'Disclaimers',
    body: (
      <>
        <p>
          JobBuddy helps you apply to jobs — it does not guarantee any job, interview, response or outcome. Match
          scores and prepared answers are suggestions generated with AI and may contain mistakes; you should review them
          before they are used.
        </p>
        <p>
          The Service is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind to the
          extent allowed by law. We do not promise that the Service will be uninterrupted, error-free or that it will
          meet your requirements.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Limitation of liability',
    body: (
      <p>
        To the fullest extent permitted by law, JobBuddy will not be liable for any indirect, incidental or
        consequential loss, or for lost opportunities, jobs, data or profits, arising from your use of the Service. Our
        total liability for any claim relating to the Service is limited to the amount you paid us for the Service in the
        12 months before the claim.
      </p>
    ),
  },
  {
    id: 'termination',
    title: 'Suspension and termination',
    body: (
      <>
        <p>
          You can stop using JobBuddy at any time and ask us to delete your account. We may suspend or end your access
          if you break these Terms, if we are required to by law, or if we stop offering the Service.
        </p>
        <p>Sections that by their nature should survive — such as intellectual property, disclaimers and limitation of liability — continue to apply after your account ends.</p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these Terms from time to time. We will change the &quot;Last updated&quot; date above and, for
        significant changes, let you know in the dashboard or by email. Continuing to use the Service after a change
        means you accept the updated Terms.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact us',
    body: (
      <p>
        Questions about these Terms? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    ),
  },
];

export default function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <AppLogo size={22} /> JobBuddy
          </Link>
          <ThemeToggle variant="icon" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft size={13} /> Back to JobBuddy
        </Link>

        <div className="mt-6 flex items-start gap-3">
          <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
            <FileText size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Terms of Service</h1>
            <p className="mt-1 text-xs text-muted-foreground">Last updated: {LAST_UPDATED}</p>
          </div>
        </div>

        <nav aria-label="On this page" className="card mt-8 p-4">
          <p className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">On this page</p>
          <ol className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            {SECTIONS.map((section, i) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="text-muted-foreground hover:text-primary">
                  {i + 1}. {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-8 space-y-8">
          {SECTIONS.map((section, i) => (
            <section key={section.id} id={section.id} className="scroll-mt-20">
              <h2 className="text-base font-semibold text-foreground">
                {i + 1}. {section.title}
              </h2>
              <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground [&_a]:text-primary [&_a]:underline-offset-2 hover:[&_a]:underline [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                {section.body}
              </div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
