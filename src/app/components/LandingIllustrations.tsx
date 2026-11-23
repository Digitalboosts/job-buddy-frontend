'use client';

import { useId } from 'react';
import styles from './LandingIllustrations.module.css';

type GlyphKind = 'spark' | 'file' | 'check' | 'search' | 'chart' | 'send';

function Glyph({
  kind,
  x = 0,
  y = 0,
  size = 24,
  color = 'var(--lp-accent-text)',
}: {
  kind: GlyphKind;
  x?: number;
  y?: number;
  size?: number;
  color?: string;
}) {
  const paths: Record<GlyphKind, string> = {
    spark: 'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6M8 12h8M8 16h6',
    check: 'm5 12 4 4L19 6',
    search: 'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
    chart: 'M4 3v17h17M8 15v-4M13 15V7M18 15V4',
    send: 'm22 2-7 20-4-9-9-4 20-7ZM22 2 11 13',
  };
  return (
    <svg
      x={x}
      y={y}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  );
}

function DocumentLines({ x, y, accent = false }: { x: number; y: number; accent?: boolean }) {
  return (
    <g fill={accent ? 'var(--lp-mint-line)' : 'var(--lp-dot)'}>
      <rect x={x} y={y} width="96" height="5" rx="2.5" />
      <rect x={x} y={y + 13} width="126" height="5" rx="2.5" />
      <rect x={x} y={y + 26} width="78" height="5" rx="2.5" />
    </g>
  );
}

export function AgentIllustration({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const id = useId().replace(/:/g, '');
  return (
    <div className={`${styles.scene} ${styles.hero}`}>
      <svg viewBox="0 0 640 558" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
        <title id={`${id}-title`}>Your AI career agent, in motion</title>
        <desc id={`${id}-desc`}>
          Matching roles, a tailored resume, and a submitted application orbit a central AI agent.
          Animated signals connect each stage.
        </desc>
        <defs>
          <pattern id={`${id}-grid`} width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M32 0H0V32" fill="none" stroke="var(--art-grid)" strokeWidth="0.6" />
          </pattern>
          <radialGradient id={`${id}-halo`}>
            <stop stopColor="var(--lp-mint)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--lp-mint)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-core`} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--art-core-line)" />
            <stop offset="1" stopColor="var(--art-core)" />
          </linearGradient>
        </defs>
        <rect
          x="38"
          y="35"
          width="568"
          height="485"
          rx="80"
          fill={`url(#${id}-grid)`}
          opacity="0.45"
        />
        <circle cx="320" cy="278" r="235" fill={`url(#${id}-halo)`} />
        <g fill="none" stroke="var(--art-grid)">
          <circle cx="320" cy="278" r="148" />
          <circle cx="320" cy="278" r="201" strokeDasharray="3 9" />
          <ellipse cx="320" cy="278" rx="249" ry="105" transform="rotate(-31 320 278)" />
        </g>
        <g className={styles.orbit}>
          <circle cx="320" cy="130" r="6" fill="var(--lp-mint)" />
          <circle cx="320" cy="426" r="4" fill="var(--art-violet)" />
          <circle cx="320" cy="130" r="12" fill="var(--lp-mint)" opacity="0.12" />
        </g>
        <g className={`${styles.orbit} ${styles.orbitReverse}`}>
          <circle cx="119" cy="278" r="5" fill="var(--art-violet)" />
          <circle cx="521" cy="278" r="3" fill="var(--lp-accent-text)" />
        </g>
        <path
          d="M181 168C236 168 207 239 254 251M447 193C389 193 437 248 391 257M183 388C233 388 206 323 254 310M447 395C393 395 435 321 389 313"
          stroke="var(--lp-mint-line)"
          strokeWidth="1.5"
          fill="none"
        />
        <path
          d="M181 168C236 168 207 239 254 251M447 193C389 193 437 248 391 257M183 388C233 388 206 323 254 310M447 395C393 395 435 321 389 313"
          className={styles.signal}
        />
        <g className={styles.float}>
          <rect x="24" y="98" width="199" height="109" rx="18" className={styles.card} />
          <rect x="40" y="114" width="34" height="34" rx="11" fill="var(--art-violet-wash)" />
          <Glyph kind="search" x={48} y={122} size={18} color="var(--art-violet)" />
          <text x="86" y="128" fontSize="11" className={`${styles.muted} ${styles.mono}`}>
            01 / DISCOVER
          </text>
          <text x="40" y="173" fontSize="17" fontWeight="600" className={styles.ink}>
            The right role.
          </text>
          <circle cx="184" cy="171" r="11" fill="var(--lp-mint-wash)" />
          <Glyph kind="check" x={176} y={163} size={16} />
          <text x="40" y="191" fontSize="10" className={styles.muted}>
            Matched to your preferences
          </text>
        </g>
        <g className={`${styles.float} ${styles.floatSlow}`}>
          <rect x="420" y="129" width="196" height="112" rx="18" className={styles.card} />
          <rect x="436" y="145" width="34" height="34" rx="11" fill="var(--lp-mint-wash)" />
          <Glyph kind="file" x={444} y={153} size={18} />
          <text x="482" y="160" fontSize="11" className={`${styles.muted} ${styles.mono}`}>
            02 / TAILOR
          </text>
          <text x="436" y="204" fontSize="17" fontWeight="600" className={styles.ink}>
            Made for the job.
          </text>
          <text x="436" y="224" fontSize="10" className={styles.muted}>
            Your experience. Better wording.
          </text>
        </g>
        <g className={`${styles.float} ${styles.floatLater}`}>
          <rect x="18" y="354" width="206" height="119" rx="18" className={styles.card} />
          <text x="35" y="378" fontSize="10" className={`${styles.muted} ${styles.mono}`}>
            YOUR RESUME
          </text>
          <DocumentLines x={35} y={395} accent />
          <rect x="35" y="443" width="116" height="17" rx="8" fill="var(--art-violet-wash)" />
          <text x="47" y="455" fontSize="9" className={styles.violet}>
            Personalized for this role
          </text>
          <Glyph kind="spark" x={182} y={371} size={21} color="var(--art-violet)" />
        </g>
        <g className={`${styles.float} ${styles.floatSlow}`}>
          <rect x="419" y="361" width="201" height="100" rx="18" className={styles.card} />
          <circle cx="448" cy="390" r="14" fill="var(--lp-mint-wash)" />
          <Glyph kind="check" x={438} y={380} size={20} />
          <text x="474" y="390" fontSize="11" className={`${styles.muted} ${styles.mono}`}>
            03 / APPLY
          </text>
          <text x="435" y="422" fontSize="17" fontWeight="600" className={styles.ink}>
            Application sent.
          </text>
          <text x="435" y="443" fontSize="10" className={styles.muted}>
            One less form. One more possibility.
          </text>
        </g>
        <g className={styles.float}>
          <rect
            x="239"
            y="197"
            width="162"
            height="162"
            rx="44"
            fill={`url(#${id}-core)`}
            stroke="var(--art-core-line)"
            strokeWidth="1.5"
          />
          <rect
            x="250"
            y="208"
            width="140"
            height="140"
            rx="35"
            fill="var(--art-core)"
            stroke="var(--art-core-line)"
          />
          <g className={styles.spark}>
            <Glyph kind="spark" x={290} y={239} size={60} color="var(--lp-mint)" />
          </g>
          <text x="320" y="325" textAnchor="middle" fill="#c7f6df" fontSize="12" letterSpacing="2">
            JOBBUDDY
          </text>
          <circle cx="377" cy="213" r="6" fill="var(--lp-mint)" className={styles.pulse} />
        </g>
        <g className={styles.spark}>
          <Glyph kind="spark" x={393} y={63} size={19} color="var(--art-violet)" />
        </g>
        <g className={styles.spark}>
          <Glyph kind="spark" x={268} y={461} size={15} />
        </g>
        <text
          x="320"
          y="528"
          textAnchor="middle"
          fontSize="11"
          className={`${styles.muted} ${styles.mono}`}
        >
          YOU BRING THE AMBITION. WE HANDLE THE APPLY.
        </text>
      </svg>
      <div className={styles.footer}>
        <span>Illustrative application flow</span>
        <button
          type="button"
          className={styles.motionButton}
          onClick={onToggle}
          aria-pressed={paused}
          aria-label={paused ? 'Resume illustration animations' : 'Pause illustration animations'}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            {paused ? (
              <path d="m3 1 8 5-8 5Z" fill="currentColor" />
            ) : (
              <path d="M3 2v8M9 2v8" stroke="currentColor" strokeWidth="2" />
            )}
          </svg>
          {paused ? 'Resume motion' : 'Pause motion'}
        </button>
      </div>
    </div>
  );
}

export function ResumeIllustration() {
  const id = useId().replace(/:/g, '');
  return (
    <div className={`${styles.scene} ${styles.panel}`}>
      <svg viewBox="0 0 640 420" role="img" aria-labelledby={`${id}-title`}>
        <title id={`${id}-title`}>AI tailors your resume to a job description</title>
        <defs>
          <pattern id={`${id}-dots`} width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="var(--art-grid)" />
          </pattern>
          <clipPath id={`${id}-paper`}>
            <rect x="351" y="92" width="192" height="218" rx="14" />
          </clipPath>
        </defs>
        <rect width="640" height="420" fill={`url(#${id}-dots)`} opacity="0.7" />
        <circle
          cx="320"
          cy="207"
          r="137"
          stroke="var(--lp-mint-line)"
          fill="none"
          strokeDasharray="3 7"
        />
        <g className={`${styles.float} ${styles.floatSlow}`}>
          <rect x="55" y="93" width="204" height="224" rx="18" className={styles.card} />
          <text x="75" y="121" fontSize="10" className={`${styles.muted} ${styles.mono}`}>
            JOB DESCRIPTION
          </text>
          <rect x="75" y="138" width="38" height="38" rx="12" fill="var(--art-violet-wash)" />
          <Glyph kind="search" x={85} y={148} size={18} color="var(--art-violet)" />
          <text x="75" y="205" fontSize="19" fontWeight="600" className={styles.ink}>
            Product designer
          </text>
          <DocumentLines x={75} y={223} />
          <rect x="75" y="276" width="66" height="23" rx="6" fill="var(--art-violet-wash)" />
          <text x="86" y="292" fontSize="10" className={styles.violet}>
            Research
          </text>
          <rect x="149" y="276" width="74" height="23" rx="6" fill="var(--lp-mint-wash)" />
          <text x="160" y="292" fontSize="10" className={styles.accent}>
            Prototyping
          </text>
        </g>
        <path d="M259 205h92" fill="none" stroke="var(--lp-mint-line)" strokeWidth="2" />
        <path d="M259 205h92" className={styles.signal} />
        <circle cx="304" cy="205" r="25" fill="var(--art-core)" stroke="var(--art-core-line)" />
        <g className={styles.spark}>
          <Glyph kind="spark" x={291} y={192} size={26} color="var(--lp-mint)" />
        </g>
        <g className={styles.float}>
          <rect x="351" y="74" width="218" height="258" rx="18" className={styles.card} />
          <text x="373" y="105" fontSize="10" className={`${styles.muted} ${styles.mono}`}>
            YOUR TAILORED RESUME
          </text>
          <circle cx="390" cy="135" r="12" fill="var(--lp-mint-wash)" />
          <path
            d="M384 135a6 6 0 0 1 12 0M381 143q9-9 18 0"
            stroke="var(--lp-accent-text)"
            strokeWidth="1.4"
            fill="none"
          />
          <rect x="412" y="130" width="108" height="5" rx="2.5" fill="var(--lp-fg)" opacity="0.7" />
          <rect x="412" y="141" width="77" height="4" rx="2" fill="var(--lp-dot)" />
          <path d="M373 164h171" stroke="var(--lp-line)" />
          <text x="373" y="188" fontSize="10" className={styles.accent}>
            EXPERIENCE, REFRAMED
          </text>
          <DocumentLines x={373} y={204} accent />
          <text x="373" y="263" fontSize="10" className={styles.accent}>
            SKILLS THAT MATCH
          </text>
          <DocumentLines x={373} y={278} accent />
          <g clipPath={`url(#${id}-paper)`}>
            <rect
              x="363"
              y="178"
              width="190"
              height="24"
              rx="4"
              fill="var(--lp-mint)"
              opacity="0.15"
              className={styles.scan}
            />
          </g>
        </g>
        <g className={`${styles.float} ${styles.floatLater}`}>
          <rect x="374" y="317" width="189" height="47" rx="13" className={styles.card} />
          <circle cx="398" cy="341" r="12" fill="var(--lp-mint-wash)" />
          <Glyph kind="check" x={390} y={333} size={16} />
          <text x="420" y="346" fontSize="12" fontWeight="500" className={styles.ink}>
            Experience preserved.
          </text>
        </g>
        <text x="63" y="374" fontSize="10" className={`${styles.muted} ${styles.mono}`}>
          SAME YOU. A BETTER FIT.
        </text>
      </svg>
    </div>
  );
}

export function TrackingIllustration() {
  const id = useId().replace(/:/g, '');
  return (
    <div className={`${styles.scene} ${styles.panel}`}>
      <svg viewBox="0 0 640 420" role="img" aria-labelledby={`${id}-title`}>
        <title id={`${id}-title`}>
          Application tracking dashboard with an animated activity chart and application statuses
        </title>
        <defs>
          <linearGradient id={`${id}-area`} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="var(--lp-mint)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--lp-mint)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <circle
          cx="324"
          cy="211"
          r="155"
          fill="none"
          stroke="var(--lp-mint-line)"
          strokeDasharray="3 9"
        />
        <g className={styles.float}>
          <rect x="55" y="64" width="488" height="281" rx="19" className={styles.card} />
          <path d="M55 103h488" stroke="var(--lp-line)" />
          {[75, 88, 101].map((x) => (
            <circle key={x} cx={x} cy="84" r="3.5" fill="var(--lp-dot)" />
          ))}
          <text x="125" y="88" fontSize="10" className={`${styles.muted} ${styles.mono}`}>
            YOUR APPLICATIONS
          </text>
          <rect x="448" y="75" width="75" height="18" rx="9" fill="var(--lp-mint-wash)" />
          <text x="461" y="88" fontSize="9" className={styles.accent}>
            OVERVIEW
          </text>
          <text x="77" y="135" fontSize="10" className={`${styles.muted} ${styles.mono}`}>
            APPLICATION ACTIVITY
          </text>
          {[168, 191, 214].map((y) => (
            <path key={y} d={`M78 ${y}H519`} stroke="var(--lp-line)" strokeDasharray="3 5" />
          ))}
          <path
            d="M79 213 138 197 188 204 252 174 310 185 368 151 420 161 475 133 519 139V228H79Z"
            fill={`url(#${id}-area)`}
          />
          <path
            d="m79 213 59-16 50 7 64-30 58 11 58-34 52 10 55-28 44 6"
            stroke="var(--lp-accent-text)"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
            className={styles.draw}
          />
          <circle cx="475" cy="133" r="4" fill="var(--lp-accent-text)" />
          <circle
            cx="475"
            cy="133"
            r="9"
            fill="var(--lp-accent-text)"
            opacity="0.1"
            className={styles.pulse}
          />
          <path d="M77 240h444" stroke="var(--lp-line)" />
          <circle cx="90" cy="266" r="11" fill="var(--art-violet-wash)" />
          <Glyph kind="file" x={83} y={259} size={14} color="var(--art-violet)" />
          <text x="112" y="271" fontSize="12" className={styles.ink}>
            Product Designer
          </text>
          <rect x="421" y="255" width="97" height="22" rx="11" fill="var(--lp-mint-wash)" />
          <Glyph kind="check" x={430} y={260} size={12} />
          <text x="451" y="270" fontSize="10" className={styles.accent}>
            Applied
          </text>
          <path d="M77 285h444" stroke="var(--lp-line)" />
          <circle cx="90" cy="308" r="11" fill="var(--lp-mint-wash)" />
          <Glyph kind="file" x={83} y={301} size={14} />
          <text x="112" y="313" fontSize="12" className={styles.ink}>
            Frontend Engineer
          </text>
          <rect x="421" y="297" width="97" height="22" rx="11" fill="var(--art-violet-wash)" />
          <Glyph kind="spark" x={430} y={302} size={12} color="var(--art-violet)" />
          <text x="451" y="312" fontSize="10" className={styles.violet}>
            Tailoring
          </text>
        </g>
        <g className={`${styles.float} ${styles.floatSlow}`}>
          <rect x="377" y="337" width="212" height="47" rx="13" className={styles.card} />
          <circle cx="402" cy="360" r="12" fill="var(--lp-mint-wash)" />
          <Glyph kind="check" x={394} y={352} size={16} />
          <text x="424" y="365" fontSize="12" fontWeight="500" className={styles.ink}>
            All applications, tracked.
          </text>
        </g>
        <g className={`${styles.float} ${styles.floatLater}`}>
          <rect
            x="25"
            y="282"
            width="52"
            height="65"
            rx="12"
            fill="var(--art-core)"
            stroke="var(--art-core-line)"
          />
          <rect
            x="36"
            y="317"
            width="7"
            height="18"
            rx="2"
            fill="var(--lp-mint)"
            className={styles.bar}
          />
          <rect
            x="47"
            y="307"
            width="7"
            height="28"
            rx="2"
            fill="var(--lp-mint)"
            className={`${styles.bar} ${styles.barLater}`}
          />
          <rect
            x="58"
            y="295"
            width="7"
            height="40"
            rx="2"
            fill="var(--lp-mint)"
            className={`${styles.bar} ${styles.barLast}`}
          />
        </g>
        <g className={styles.spark}>
          <Glyph kind="spark" x={565} y={122} size={23} color="var(--art-violet)" />
        </g>
      </svg>
    </div>
  );
}

export function StepIllustration({ step }: { step: number }) {
  const kinds: GlyphKind[] = ['file', 'search', 'spark', 'chart'];
  return (
    <div className={`${styles.scene} ${styles.step}`}>
      <svg viewBox="0 0 180 64" aria-hidden="true">
        <path d="M44 32h93" stroke="var(--lp-mint-line)" strokeDasharray="3 5" fill="none" />
        <path d="M44 32h93" className={styles.signal} />
        <rect
          x="3"
          y="9"
          width="46"
          height="46"
          rx="14"
          fill={step === 1 ? 'var(--art-violet-wash)' : 'var(--lp-mint-wash)'}
          stroke="var(--lp-mint-line)"
        />
        <g className={styles.float}>
          <Glyph
            kind={kinds[step]}
            x={15}
            y={21}
            size={22}
            color={step === 1 ? 'var(--art-violet)' : 'var(--lp-accent-text)'}
          />
        </g>
        <circle cx="147" cy="32" r="13" fill="var(--lp-surface)" stroke="var(--lp-mint-line)" />
        <Glyph kind="check" x={139} y={24} size={16} />
      </svg>
    </div>
  );
}
