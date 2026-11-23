'use client';

import { useId } from 'react';
import auth from '../login/LoginPage.module.css';
import styles from './RegisterPage.module.css';

export default function RegisterIllustration() {
  const id = useId().replace(/:/g, '');

  return (
    <div className={auth.scene}>
      <svg viewBox="0 0 560 350" role="img" aria-labelledby={`${id}-title ${id}-description`}>
        <title id={`${id}-title`}>A fresh start for your job search</title>
        <desc id={`${id}-description`}>
          A personal profile connects to a tailored resume and matching roles. Floating cards,
          orbiting dots and flowing connections illustrate the first steps of your job search.
        </desc>
        <defs>
          <radialGradient id={`${id}-glow`}>
            <stop stopColor="var(--auth-mint)" stopOpacity="0.2" />
            <stop offset="1" stopColor="var(--auth-mint)" stopOpacity="0" />
          </radialGradient>
          <pattern id={`${id}-dots`} width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="var(--auth-dot)" />
          </pattern>
        </defs>
        <rect
          x="23"
          y="17"
          width="514"
          height="316"
          rx="50"
          fill={`url(#${id}-dots)`}
          opacity="0.65"
        />
        <circle cx="280" cy="175" r="175" fill={`url(#${id}-glow)`} />
        <ellipse
          cx="280"
          cy="175"
          rx="221"
          ry="104"
          transform="rotate(-24 280 175)"
          fill="none"
          stroke="var(--auth-line)"
        />
        <circle
          cx="280"
          cy="175"
          r="145"
          fill="none"
          stroke="var(--auth-line)"
          strokeDasharray="3 8"
        />
        <g className={styles.orbit}>
          <circle cx="280" cy="30" r="4" fill="var(--auth-accent)" />
          <circle cx="280" cy="320" r="4" fill="var(--auth-violet)" />
        </g>
        <path
          d="M155 96C253 28 372 35 427 81M429 187C467 214 488 249 456 276M95 255C137 312 234 333 316 292"
          fill="none"
          stroke="var(--auth-accent)"
          strokeWidth="1.5"
          className={auth.flow}
        />
        <g className={auth.float}>
          <rect x="133" y="81" width="282" height="224" rx="22" className={auth.svgCard} />
          <path d="M133 123h282" stroke="var(--auth-line)" />
          {[151, 163, 175].map((x) => (
            <circle key={x} cx={x} cy="102" r="3" fill="var(--auth-dot)" />
          ))}
          <text x="202" y="106" fontSize="9" className={`${auth.svgMuted} ${auth.svgMono}`}>
            YOUR NEXT CHAPTER
          </text>
          <rect x="250" y="140" width="48" height="48" rx="17" fill="var(--auth-mint-wash)" />
          <circle
            cx="274"
            cy="157"
            r="6"
            fill="none"
            stroke="var(--auth-accent)"
            strokeWidth="1.6"
          />
          <path
            d="M263 177c0-12 22-12 22 0"
            fill="none"
            stroke="var(--auth-accent)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <text
            x="274"
            y="211"
            textAnchor="middle"
            fontSize="17"
            fontWeight="550"
            className={auth.svgInk}
          >
            A profile. Full of potential.
          </text>
          <text x="274" y="230" textAnchor="middle" fontSize="10" className={auth.svgMuted}>
            Your experience opens the door.
          </text>
          <rect x="176" y="249" width="196" height="33" rx="10" fill="var(--auth-mint-wash)" />
          <text x="199" y="270" fontSize="11" fontWeight="550" className={auth.svgAccent}>
            Let’s find your next move
          </text>
          <path
            d="M349 261h9m-4-4 4 4-4 4"
            fill="none"
            stroke="var(--auth-accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        <g className={`${auth.float} ${auth.floatLater}`}>
          <rect x="28" y="122" width="141" height="145" rx="17" className={auth.svgCard} />
          <rect x="43" y="136" width="27" height="27" rx="9" fill="var(--auth-violet-wash)" />
          <path
            d="M51 142h8l4 4v11H51Zm8 0v5h4m-9 4h6m-6 3h4"
            fill="none"
            stroke="var(--auth-violet)"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          <text x="79" y="153" fontSize="10" fontWeight="550" className={auth.svgInk}>
            Your resume
          </text>
          <path
            d="M44 183h94M44 193h73M44 211h94M44 221h80"
            stroke="var(--auth-line)"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <rect x="43" y="236" width="110" height="18" rx="6" fill="var(--auth-violet-wash)" />
          <text x="98" y="248" textAnchor="middle" fontSize="8" className={auth.svgMuted}>
            MADE FOR THE ROLE
          </text>
        </g>
        <g className={`${auth.float} ${auth.floatLater}`}>
          <rect x="353" y="39" width="184" height="100" rx="17" className={auth.svgCard} />
          <circle cx="378" cy="65" r="12" fill="var(--auth-mint-wash)" />
          <path
            d="M371 62h14v10h-14Zm4-4h6v4m-10 5h14m-8-2v4h2v-4"
            fill="none"
            stroke="var(--auth-accent)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <text x="398" y="68" fontSize="9" className={`${auth.svgMuted} ${auth.svgMono}`}>
            NEXT OPPORTUNITY
          </text>
          <text x="369" y="95" fontSize="14" fontWeight="550" className={auth.svgInk}>
            Roles that fit you.
          </text>
          <text x="369" y="115" fontSize="10" className={auth.svgMuted}>
            Skills, goals and a fresh start.
          </text>
        </g>
        <g className={auth.float}>
          <rect x="344" y="262" width="183" height="58" rx="16" className={auth.svgCard} />
          <circle cx="369" cy="291" r="12" fill="var(--auth-mint-wash)" />
          <path
            d="m364 291 4 4 7-8"
            fill="none"
            stroke="var(--auth-accent)"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={styles.signal}
          />
          <text x="390" y="288" fontSize="11" fontWeight="550" className={auth.svgInk}>
            Start small. Aim high.
          </text>
          <text x="390" y="303" fontSize="9" className={auth.svgMuted}>
            Your free plan is waiting.
          </text>
        </g>
        <g className={auth.spark}>
          <path
            d="m217 35 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"
            fill="none"
            stroke="var(--auth-accent)"
            strokeWidth="1.3"
          />
        </g>
        <g className={auth.spark}>
          <path
            d="m478 189 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"
            fill="none"
            stroke="var(--auth-violet)"
            strokeWidth="1.3"
          />
        </g>
      </svg>
    </div>
  );
}
