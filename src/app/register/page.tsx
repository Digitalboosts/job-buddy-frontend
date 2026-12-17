'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Instrument_Serif } from 'next/font/google';
import {
  User,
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
import { register } from '@/lib/auth';
import { useTheme } from '@/lib/theme';
import RegisterIllustration from './RegisterIllustration';
import auth from '../login/LoginPage.module.css';
import styles from './RegisterPage.module.css';

const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', style: 'italic' });

export default function RegisterPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [passwordMismatch, setPasswordMismatch] = useState(false);

  const canSubmit = Boolean(
    name.trim() && email.trim() && password.trim() && confirmPassword.trim()
  );
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    if (password !== confirmPassword) {
      setPasswordMismatch(true);
      setError('Passwords do not match.');
      return;
    }
    setPasswordMismatch(false);
    setSubmitting(true);
    setError('');
    try {
      await register(name.trim(), email.trim(), password, confirmPassword);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the account.');
    } finally {
      setSubmitting(false);
    }
  };

  const clearPasswordMismatch = () => {
    if (passwordMismatch) {
      setPasswordMismatch(false);
      setError('');
    }
  };

  return (
    <div className={auth.page}>
      <header className={auth.header}>
        <Link href="/" className={auth.brand} aria-label="JobBuddy home">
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
        <div className={auth.headerActions}>
          <p>
            Already a member?
            <Link href="/login" className={auth.signupLink}>
              Log in <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </p>
          <button
            type="button"
            onClick={toggleTheme}
            className={auth.themeButton}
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
      <main className={auth.layout}>
        <section
          className={`${auth.formPanel} ${styles.formPanel}`}
          aria-labelledby="register-heading"
        >
          <div className={`${auth.formInner} ${styles.formInner}`}>
            <div className={styles.formIntro}>
              <div className={`${auth.welcomeIcon} ${styles.welcomeIcon}`} aria-hidden="true">
                <Sparkles size={23} strokeWidth={1.6} />
              </div>
              <span className={styles.freeBadge}>
                <span /> FREE TO GET STARTED
              </span>
            </div>
            <div className={`${auth.formHeader} ${styles.formHeader}`}>
              <h1 id="register-heading">Make your next move.</h1>
              <p>Create your free account. Give your job search a little backup.</p>
            </div>
            <form
              onSubmit={handleSubmit}
              className={`${auth.form} ${styles.form}`}
              aria-labelledby="register-heading"
            >
              <div className={auth.field}>
                <label htmlFor="name">Full name</label>
                <div className={auth.inputWrap}>
                  <User size={17} aria-hidden="true" />
                  <input
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Lee"
                  />
                </div>
              </div>
              <div className={auth.field}>
                <label htmlFor="email">Email address</label>
                <div className={auth.inputWrap}>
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
                  />
                </div>
              </div>
              <div className={styles.passwordFields}>
                <div className={auth.field}>
                  <label htmlFor="password">Password</label>
                  <div className={auth.inputWrap}>
                    <LockKeyhole size={16} aria-hidden="true" />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearPasswordMismatch();
                      }}
                      placeholder="Create password"
                      aria-invalid={passwordMismatch || undefined}
                      aria-describedby={passwordMismatch ? 'register-error' : undefined}
                    />
                    <button
                      type="button"
                      className={auth.passwordToggle}
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? (
                        <EyeOff size={16} aria-hidden="true" />
                      ) : (
                        <Eye size={16} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <div className={auth.field}>
                  <label htmlFor="confirmPassword">Confirm password</label>
                  <div className={auth.inputWrap}>
                    <LockKeyhole size={16} aria-hidden="true" />
                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearPasswordMismatch();
                      }}
                      placeholder="Repeat password"
                      aria-invalid={passwordMismatch || undefined}
                      aria-describedby={passwordMismatch ? 'register-error' : undefined}
                    />
                    <button
                      type="button"
                      className={auth.passwordToggle}
                      onClick={() => setShowConfirmPassword((value) => !value)}
                      aria-label={
                        showConfirmPassword
                          ? 'Hide confirmation password'
                          : 'Show confirmation password'
                      }
                      aria-pressed={showConfirmPassword}
                    >
                      {showConfirmPassword ? (
                        <EyeOff size={16} aria-hidden="true" />
                      ) : (
                        <Eye size={16} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
              {passwordsMatch && (
                <p className={styles.passwordMatch} role="status">
                  <Check size={13} aria-hidden="true" /> Passwords match
                </p>
              )}
              {error && (
                <div id="register-error" role="alert" className={auth.error}>
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className={auth.submit}
                aria-busy={submitting}
              >
                {submitting ? (
                  <>
                    <LoaderCircle size={17} aria-hidden="true" className={auth.spinner} /> Creating
                    account…
                  </>
                ) : (
                  <>
                    Create free account <ArrowRight size={17} aria-hidden="true" />
                  </>
                )}
              </button>
              <p className={styles.signupNote}>
                Start with your free allowance. No credit card needed.
              </p>
            </form>
            <p className={styles.alternateAccount}>
              Already have an account?{' '}
              <Link href="/login">
                Log in <ArrowUpRight size={13} aria-hidden="true" />
              </Link>
            </p>
            <div className={`${auth.formFooter} ${styles.formFooter}`}>
              <Link href="/">Back to home</Link>
              <span aria-hidden="true">·</span>
              <Link href="/privacy-policy">Privacy policy</Link>
              <span aria-hidden="true">·</span>
              <Link href="/terms">Terms of service</Link>
            </div>
          </div>
        </section>
        <aside className={auth.visualPanel} aria-labelledby="register-visual-heading">
          <div className={auth.visualInner}>
            <div className={auth.eyebrow}>
              <span /> A FRESH START, WITH A LITTLE HELP
            </div>
            <h2 id="register-visual-heading" className={auth.visualHeading}>
              Big plans.<span className={serif.className}>One small first step.</span>
            </h2>
            <p className={auth.visualDescription}>
              Bring your ambition. We’ll help with the applications. Build your profile, find
              matching roles and keep your next move in sight.
            </p>
            <RegisterIllustration />
            <div className={auth.visualFeatures}>
              <span>
                <Check size={13} aria-hidden="true" /> Your own profile
              </span>
              <span>
                <Check size={13} aria-hidden="true" /> Tailored resumes
              </span>
              <span>
                <Check size={13} aria-hidden="true" /> A clearer job search
              </span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
