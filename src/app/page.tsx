import type { Metadata } from 'next';
import LandingPage from './components/LandingPage';

export const metadata: Metadata = {
  title: 'JobBuddy — Your AI agent that applies for you',
  description:
    'JobBuddy finds matching roles on LinkedIn, tailors your resume and cover letter to each one, and submits the application.',
};

export default function Page() {
  return <LandingPage />;
}
