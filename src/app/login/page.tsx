'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Instrument_Serif } from 'next/font/google';
import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowUpRight,
  Sun,
  Moon,
  Check,
  Sparkles,
  AlertCircle,
  LoaderCircle,
} from 'lucide-react';
import { login, postAuthDestination } from '@/lib/auth';
import { useTheme } from '@/lib/theme';
import LoginIllustration from './LoginIllustration';
import styles from './LoginPage.module.css';

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic' });

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = Boolean(email.trim() && password.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await login(email.trim(), password);
      router.push(postAuthDestination());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand} aria-label="JobBuddy home">
          <Image
            src="/assets/images/app_logo.png"
            alt=""
            width={36}
            height={36}
            sizes="36px"
            priority
          />
          JobBuddy
        </Link>
        <div className={styles.headerActions}>
          <p>
            New here?
            <Link href="/register" className={styles.signupLink}>
              Start for free
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </p>
          <button
            type="button"
            onClick={toggleTheme}
            className={styles.themeButton}
            aria-label="Toggle theme"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <Sun size={17} aria-hidden="true" />
            ) : (
              <Moon size={17} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>
      <main className={styles.layout}>
        <section className={styles.formPanel} aria-labelledby="login-heading">
          <div className={styles.formInner}>
            <div className={styles.welcomeIcon} aria-hidden="true">
              <Sparkles size={23} strokeWidth={1.6} />
            </div>
            <div className={styles.formHeader}>
              <h1 id="login-heading">Welcome back.</h1>
              <p>Your next move is waiting. Log in to pick up where you left off.</p>
            </div>
            <form onSubmit={handleSubmit} className={styles.form} aria-labelledby="login-heading">
              <div className={styles.field}>
                <label htmlFor="email">Email address</label>
                <div className={styles.inputWrap}>
                  <Mail size={17} aria-hidden="true" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    aria-describedby={error ? 'login-error' : undefined}
                  />
                </div>
              </div>
              <div className={styles.field}>
                <label htmlFor="password">Password</label>
                <div className={styles.inputWrap}>
                  <LockKeyhole size={17} aria-hidden="true" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    aria-describedby={error ? 'login-error' : undefined}
                  />
                  <button
                    type="button"
                    className={styles.passwordToggle}
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <EyeOff size={17} aria-hidden="true" />
                    ) : (
                      <Eye size={17} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              <div className={styles.formOptions}>
                <label className={styles.remember}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  className={styles.forgot}
                  onClick={() => setError('Password reset is currently unavailable.')}
                >
                  Forgot password?
                </button>
              </div>
              {error && (
                <div id="login-error" role="alert" className={styles.error}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className={styles.submit}
                aria-busy={submitting}
              >
                {submitting ? (
                  <>
                    <LoaderCircle size={17} aria-hidden="true" className={styles.spinner} />
                    Logging in…
                  </>
                ) : (
                  <>
                    Log in
                    <ArrowRight size={17} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>
            <div className={styles.divider}>New to JobBuddy?</div>
            <Link href="/register" className={styles.createAccount}>
              Create your free account
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
            <p className={styles.freeNote}>
              Start with your free application allowance. No card needed.
            </p>
            <div className={styles.formFooter}>
              <Link href="/">Back to home</Link>
              <span aria-hidden="true">·</span>
              <Link href="/privacy-policy">Privacy policy</Link>
              <span aria-hidden="true">·</span>
              <Link href="/terms">Terms of service</Link>
            </div>
          </div>
        </section>
        <aside className={styles.visualPanel} aria-labelledby="login-visual-heading">
          <div className={styles.visualInner}>
            <div className={styles.eyebrow}>
              <span /> A LITTLE BACKUP FOR YOUR NEXT MOVE
            </div>
            <h2 id="login-visual-heading" className={styles.visualHeading}>
              Your next chapter.<span className={serif.className}>Starts right here.</span>
            </h2>
            <p className={styles.visualDescription}>
              Less time on applications. More room for what’s next. Your AI job-search assistant is
              ready when you are.
            </p>
            <LoginIllustration />
            <div className={styles.visualFeatures}>
              <span>
                <Check size={13} aria-hidden="true" />
                Matching roles
              </span>
              <span>
                <Check size={13} aria-hidden="true" />
                Tailored resumes
              </span>
              <span>
                <Check size={13} aria-hidden="true" />
                One clear dashboard
              </span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
