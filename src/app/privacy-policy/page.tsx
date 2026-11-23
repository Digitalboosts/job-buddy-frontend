import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import AppLogo from '@/components/ui/AppLogo';
import ThemeToggle from '@/components/ThemeToggle';

export const metadata: Metadata = {
  title: 'Privacy Policy — JobBuddy',
  description: 'How JobBuddy collects, uses and protects your data.',
};

const LAST_UPDATED = '5 October 2026';
// TODO: replace with the real support / grievance email before publishing.
const CONTACT_EMAIL = 'support@your-domain.com';

const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: 'about',
    title: 'About this policy',
    body: (
      <>
        <p>
          This policy explains what data JobBuddy (the web dashboard and the JobBuddy Chrome extension) collects, why we
          collect it, who we share it with and the choices you have. By creating an account or using the extension you
          agree to this policy.
        </p>
      </>
    ),
  },
  {
    id: 'collect',
    title: 'Data we collect',
    body: (
      <>
        <p>We only collect what we need to find jobs for you and apply on your behalf:</p>
        <ul>
          <li>
            <strong>Account details</strong>: your full name, email address and password. Passwords are stored by our
            backend in hashed form.
          </li>
          <li>
            <strong>Resume</strong>: the file you upload and the details we extract from it, such as name, phone,
            email, links (LinkedIn, GitHub, portfolio), skills, job titles, experience and education.
          </li>
          <li>
            <strong>Profile details</strong>: your LinkedIn profile URL and the answers you save for common application
            questions (for example notice period or expected salary).
          </li>
          <li>
            <strong>Job search preferences</strong>: titles, locations, work style, experience level and salary range.
            These are stored in your browser.
          </li>
          <li>
            <strong>Jobs and applications</strong>: LinkedIn job listings collected by the extension (title, company,
            location, link, description), match scores, and a record of the jobs you applied to.
          </li>
          <li>
            <strong>Application forms</strong>: when you start an application, the extension reads the questions in the
            LinkedIn Easy Apply form and may take a screenshot of that LinkedIn tab, so our service can prepare answers.
          </li>
          <li>
            <strong>Payments</strong>: your plan, order ID, payment ID and payment date. Card, UPI and bank details are
            entered directly with Razorpay and never reach our servers.
          </li>
          <li>
            <strong>Usage data</strong>: basic technical and usage information (browser, pages visited, errors) used
            to keep the service running and improve it.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'use',
    title: 'How we use your data',
    body: (
      <ul>
        <li>To create and secure your account and keep you logged in.</li>
        <li>To match collected jobs against your resume and show you the best fits.</li>
        <li>To answer application questions and fill LinkedIn Easy Apply forms when you ask us to apply.</li>
        <li>To track your applications and apply the limits of your plan.</li>
        <li>To process payments and send payment confirmations.</li>
        <li>To fix problems, prevent abuse and improve JobBuddy.</li>
      </ul>
    ),
  },
  {
    id: 'extension',
    title: 'The Chrome extension',
    body: (
      <>
        <p>The extension works only when you start an action from the JobBuddy dashboard. It:</p>
        <ul>
          <li>Opens LinkedIn job search pages and reads the job listings shown there.</li>
          <li>
            Opens a job you choose, reads the Easy Apply questions, fills them with your saved details and answers, and
            submits the application.
          </li>
          <li>
            Stores collected jobs and its settings in your browser&apos;s extension storage. You can clear them from the
            dashboard at any time.
          </li>
        </ul>
        <p>
          The extension does not read your LinkedIn messages, connections or password, and it does not run on websites
          other than LinkedIn and JobBuddy. LinkedIn&apos;s User Agreement restricts third-party tools that automate
          activity on its site, and LinkedIn may restrict accounts it believes break those rules. You are responsible
          for using the extension in line with LinkedIn&apos;s terms.
        </p>
      </>
    ),
  },
  {
    id: 'share',
    title: 'Who we share data with',
    body: (
      <>
        <p>We do not sell your personal data. We share it only with service providers who help us run JobBuddy:</p>
        <ul>
          <li>
            <strong>AI providers</strong>: to extract resume details, score job matches and prepare application
            answers.
          </li>
          <li>
            <strong>Razorpay</strong>: to process payments.
          </li>
          <li>
            <strong>Hosting and analytics providers</strong>: to host the service and understand how it is used.
          </li>
          <li>
            <strong>LinkedIn</strong>: the answers and details you choose to submit in a job application are sent to
            LinkedIn and the employer.
          </li>
        </ul>
        <p>We may also disclose data when required by law or to protect the rights and safety of our users.</p>
      </>
    ),
  },
  {
    id: 'storage',
    title: 'Storage, security and retention',
    body: (
      <>
        <p>
          Your data is sent over encrypted connections where available and access to it is restricted. Your login token,
          session and preferences are kept in your browser&apos;s local storage until you log out or clear it.
        </p>
        <p>
          We keep your account data for as long as your account is active. When you ask us to delete your account, we
          delete or anonymise your data, except records we must keep by law (such as payment records).
        </p>
      </>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights',
    body: (
      <>
        <p>You can:</p>
        <ul>
          <li>Access and update your resume, profile details and saved answers in the dashboard.</li>
          <li>Clear collected jobs from the dashboard or remove the extension at any time.</li>
          <li>Ask us for a copy of your data, to correct it, or to delete your account.</li>
          <li>Withdraw your consent, which may stop parts of JobBuddy from working.</li>
          <li>Raise a complaint with us, and with the relevant data protection authority.</li>
        </ul>
        <p>
          To make a request, email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. We respond within 30
          days.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: <p>JobBuddy is meant for job seekers aged 18 and over. We do not knowingly collect data from children.</p>,
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <p>
        We may update this policy from time to time. We will change the &quot;Last updated&quot; date above and, for
        significant changes, let you know in the dashboard or by email.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact us',
    body: (
      <p>
        Questions or concerns about your privacy? Email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    ),
  },
];

export default function PrivacyPolicyPage() {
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
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Privacy Policy</h1>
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
