'use client';

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Check, ExternalLink, Loader2, Puzzle } from 'lucide-react';
import ExtensionProfileConnect from '@/components/ExtensionProfileConnect';
import { getProfileDetails } from '@/lib/api';
import { pingExtension } from '@/lib/extensionBridge';
import { markSetupComplete } from '@/lib/setupStatus';
import { getPlatform } from '@/lib/platforms';
import { EXTENSION_STORE_URL } from '@/lib/extensionConfig';
import styles from './ExtensionStep.module.css';

interface ExtensionStepProps {
  onBack: () => void;
  onContinue: () => void;
}

const CONFETTI = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

function ChromeMark({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#ea4335" />
      <path d="M12 12H23a11 11 0 0 1-16.5 9.53Z" fill="#fbbc05" />
      <path d="M12 12 6.5 21.53A11 11 0 0 1 2.47 6.5Z" fill="#34a853" />
      <circle cx="12" cy="12" r="5" fill="#4285f4" stroke="#fff" strokeWidth="1.4" />
    </svg>
  );
}

export default function ExtensionStep({ onBack, onContinue }: ExtensionStepProps) {
  const [connected, setConnected] = useState(false);
  const [checking, setChecking] = useState(true);
  const [waiting, setWaiting] = useState(false);
  // True when the extension was just added from this page's Web Store flow.
  const [justAdded, setJustAdded] = useState(false);
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [indeedUrl, setIndeedUrl] = useState('');
  const waitingRef = useRef(false);
  const checkNow = useRef<(() => void) | null>(null);

  useEffect(() => {
    let active = true;
    getProfileDetails()
      .then((details) => {
        if (!active) return;
        setLinkedinUrl((current) => current || details.linkedin_profile_url || '');
        setIndeedUrl((current) => current || details.indeed_profile_url || '');
      })
      .catch(() => {
        // Nothing saved yet.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let detected = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    waitingRef.current = Boolean(new URL(window.location.href).searchParams.get('install_flow'));
    setWaiting(waitingRef.current);

    async function checkConnection() {
      if (!active || inFlight || detected) return;
      clearTimeout(timer);
      inFlight = true;
      try {
        const available = await pingExtension();
        if (!active) return;
        setChecking(false);
        if (available) {
          detected = true;
          setConnected(true);
          const page = new URL(window.location.href);
          if (page.searchParams.has('install_flow')) {
            setJustAdded(true);
            // The flow is complete; a refresh should not replay the celebration.
            page.searchParams.delete('install_flow');
            window.history.replaceState(window.history.state, '', page.href);
          }
        }
      } finally {
        inFlight = false;
        if (active && !detected) {
          timer = setTimeout(checkConnection, waitingRef.current ? 1500 : 3000);
        }
      }
    }
    function onVisible() {
      if (document.visibilityState === 'visible') void checkConnection();
    }
    checkNow.current = () => void checkConnection();
    void checkConnection();
    window.addEventListener('focus', checkConnection);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      checkNow.current = null;
      clearTimeout(timer);
      window.removeEventListener('focus', checkConnection);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Either job platform counts: the user can finish once the extension is connected and at least
  // one of LinkedIn or Indeed is linked.
  const anyPlatform = Boolean(linkedinUrl || indeedUrl);
  const setupDone = connected && anyPlatform;

  function startInstall(event: MouseEvent<HTMLAnchorElement>) {
    const target = new URL(window.location.href);
    const existing = target.searchParams.get('install_flow');
    const flowId =
      existing && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(existing)
        ? existing
        : crypto.randomUUID();
    target.searchParams.set('new', '1');
    target.searchParams.set('step', 'extension');
    target.searchParams.set('install_flow', flowId);
    window.history.replaceState(window.history.state, '', target.href);
    const store = new URL(EXTENSION_STORE_URL);
    store.searchParams.set('jobbuddy_install_id', flowId);
    store.searchParams.set('jobbuddy_return_to', target.href);
    // Keep native link behavior: Chrome's store tab has no usable opener after navigation.
    event.currentTarget.href = store.href;
    waitingRef.current = true;
    setWaiting(true);
    checkNow.current?.();
  }

  return (
    <section className={`card ${styles.card}`} aria-labelledby="extension-heading">
      {connected ? (
        <div className={styles.success} role="status">
          <div
            className={`${styles.successArt} ${justAdded ? styles.justAdded : ''}`}
            aria-hidden="true"
          >
            {justAdded && (
              <span className={styles.confetti}>
                {CONFETTI.map((angle, index) => (
                  <i
                    key={angle}
                    style={
                      {
                        '--angle': `${angle}deg`,
                        '--delay': `${(index % 3) * 60}ms`,
                      } as CSSProperties
                    }
                  />
                ))}
              </span>
            )}
            <svg viewBox="0 0 240 120" fill="none">
              <circle cx="120" cy="60" r="49" className={styles.halo} />
              <circle cx="120" cy="60" r="35" className={styles.checkCircle} />
              <path d="m105 60 10 10 21-23" className={styles.checkPath} />
              <g className={styles.sparkles}>
                <path d="M48 30v10m-5-5h10M185 78v10m-5-5h10" />
                <circle cx="62" cy="85" r="3" />
                <circle cx="183" cy="30" r="3" />
                <path d="m73 19 4 5m84 74 4 5" />
              </g>
            </svg>
            <span className={styles.browserBadge}>
              <ChromeMark size={20} />
            </span>
          </div>
          <span className={styles.eyebrow}>
            {justAdded ? 'EXTENSION ADDED' : 'BROWSER CONNECTED'}
          </span>
          <h2 id="extension-heading">
            {justAdded ? 'JobBuddy is added to Chrome!' : 'You’re all set.'}
          </h2>
          <p>Your profile, preferences, and browser are ready. Let’s find your next opportunity.</p>
          <div className={styles.readyItems}>
            {[
              'Profile ready',
              'Preferences saved',
              'Chrome connected',
              ...(linkedinUrl ? ['LinkedIn connected'] : []),
              ...(indeedUrl ? ['Indeed connected'] : []),
            ].map((label) => (
              <span key={label}>
                <Check size={13} aria-hidden="true" />
                {label}
              </span>
            ))}
          </div>
          <div className={styles.linkedin}>
            <ExtensionProfileConnect
              platform={getPlatform('linkedin')}
              value={linkedinUrl}
              onConnected={setLinkedinUrl}
            />
            <ExtensionProfileConnect
              platform={getPlatform('indeed')}
              value={indeedUrl}
              onConnected={setIndeedUrl}
            />
          </div>
          <div className={styles.nextHint}>
            <Puzzle size={15} aria-hidden="true" />
            <span>Tip: pin JobBuddy in Chrome’s Extensions menu for quick access.</span>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.header}>
            <span className={styles.icon} aria-hidden="true">
              <Puzzle size={21} />
            </span>
            <div>
              <h2 id="extension-heading">One last step. Connect Chrome.</h2>
              <p>Bring LinkedIn and Indeed jobs straight into your JobBuddy dashboard.</p>
            </div>
          </div>
          <div className={styles.setup}>
            <div className={styles.storeCard}>
              <div className={styles.storeHeader}>
                <ChromeMark size={14} /> Chrome Web Store
              </div>
              <div className={styles.extensionIdentity}>
                <Image
                  src="/assets/images/app_logo.png"
                  alt=""
                  width={42}
                  height={42}
                  sizes="42px"
                />
                <div>
                  <strong>JobBuddy</strong>
                  <span>LinkedIn &amp; Indeed job collector</span>
                </div>
              </div>
              <a
                href={EXTENSION_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={startInstall}
                className={styles.install}
              >
                <ChromeMark /> Add to Chrome <ExternalLink size={13} aria-hidden="true" />
              </a>
              <p className={styles.storeNote}>Free extension · Opens Chrome Web Store</p>
            </div>
            <ol className={styles.steps}>
              <li>
                <span>1</span>
                <p>
                  Click <strong>Add to Chrome</strong> in the store.
                </p>
              </li>
              <li>
                <span>2</span>
                <p>
                  Confirm <strong>Add extension.</strong>
                </p>
              </li>
              <li>
                <span>3</span>
                <p>
                  <strong>We’ll connect automatically.</strong> Your dashboard is next.
                </p>
              </li>
            </ol>
          </div>
          <div className={`${styles.connection} ${waiting ? styles.waiting : ''}`} role="status">
            {checking || waiting ? (
              <Loader2 size={17} className={styles.spinner} aria-hidden="true" />
            ) : (
              <Puzzle size={17} aria-hidden="true" />
            )}
            <div>
              <strong>
                {checking
                  ? 'Looking for JobBuddy…'
                  : waiting
                    ? 'Waiting for installation…'
                    : 'Ready when you are'}
              </strong>
              <p>
                {waiting
                  ? 'Finish in Chrome Web Store. We’ll detect your extension automatically.'
                  : 'Already installed? We’ll pick it up automatically.'}
              </p>
            </div>
          </div>
          <div className={styles.linkedin}>
            <ExtensionProfileConnect
              platform={getPlatform('linkedin')}
              value={linkedinUrl}
              onConnected={setLinkedinUrl}
              disabledReason={
                linkedinUrl
                  ? undefined
                  : 'Add the JobBuddy extension above first. LinkedIn connects through it.'
              }
            />
            <ExtensionProfileConnect
              platform={getPlatform('indeed')}
              value={indeedUrl}
              onConnected={setIndeedUrl}
              disabledReason={
                indeedUrl
                  ? undefined
                  : 'Add the JobBuddy extension above first. Indeed connects through it.'
              }
            />
          </div>
          <p className={styles.desktopNote}>
            Use desktop Chrome. JobBuddy needs the extension and a connected LinkedIn or Indeed to
            apply for you.
          </p>
        </>
      )}
      <div className={styles.footer}>
        <button type="button" onClick={onBack} className={styles.back}>
          <ArrowLeft size={14} aria-hidden="true" /> Back
        </button>
        <button
          type="button"
          onClick={() => {
            markSetupComplete();
            onContinue();
          }}
          disabled={!setupDone}
          className="btn-primary px-4 py-2.5"
        >
          {!connected
            ? 'Add the extension to continue'
            : !anyPlatform
              ? 'Connect LinkedIn or Indeed to continue'
              : 'Go to Dashboard'}{' '}
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
