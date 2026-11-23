'use client';

import { useId } from 'react';
import styles from './LoginPage.module.css';

export default function LoginIllustration() {
  const id = useId().replace(/:/g, '');
  return (
    <div className={styles.scene}>
      <svg viewBox="0 0 560 350" role="img" aria-labelledby={`${id}-title ${id}-description`}>
        <title id={`${id}-title`}>Your next career move, coming together</title>
        <desc id={`${id}-description`}>
          A resume, a matching role and an application confirmation connect to an organized
          job-search workspace. Floating cards, moving signals and progress indicators animate the
          workflow.
        </desc>
        <defs>
          <radialGradient id={`${id}-glow`}>
            <stop stopColor="var(--auth-mint)" stopOpacity="0.16" />
            <stop offset="1" stopColor="var(--auth-mint)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-path`} x1="0" y1="0" x2="1" y2="0">
            <stop stopColor="var(--auth-mint)" stopOpacity="0.1" />
            <stop offset="0.5" stopColor="var(--auth-accent)" stopOpacity="0.4" />
            <stop offset="1" stopColor="var(--auth-violet)" stopOpacity="0.1" />
          </linearGradient>
          <pattern id={`${id}-dots`} width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="var(--auth-dot)" />
          </pattern>
          <clipPath id={`${id}-resume`}>
            <rect x="49" y="149" width="105" height="85" />
          </clipPath>
        </defs>
        <rect
          x="26"
          y="16"
          width="508"
          height="310"
          rx="55"
          fill={`url(#${id}-dots)`}
          opacity="0.6"
        />
        <circle cx="280" cy="195" r="176" fill={`url(#${id}-glow)`} />
        <ellipse
          cx="280"
          cy="195"
          rx="218"
          ry="112"
          fill="none"
          stroke="var(--auth-line)"
          transform="rotate(-19 280 195)"
        />
        <circle
          cx="280"
          cy="195"
          r="143"
          fill="none"
          stroke="var(--auth-line)"
          strokeDasharray="3 8"
        />
        <g className={styles.orbit}>
          <circle cx="280" cy="52" r="4" fill="var(--auth-accent)" />
          <circle cx="280" cy="338" r="4" fill="var(--auth-violet)" />
        </g>
        <path
          d="M86 261C122 315 411 338 476 223M121 111C223 23 410 21 443 82"
          fill="none"
          stroke={`url(#${id}-path)`}
          strokeWidth="2"
        />
        <path
          d="M86 261C122 315 411 338 476 223M121 111C223 23 410 21 443 82"
          fill="none"
          stroke="var(--auth-accent)"
          strokeWidth="1.5"
          className={styles.flow}
        />
        <g className={styles.float}>
          <rect x="141" y="108" width="285" height="180" rx="21" className={styles.svgCard} />
          <path d="M141 148h285" stroke="var(--auth-line)" />
          {[159, 171, 183].map((x) => (
            <circle key={x} cx={x} cy="128" r="3" fill="var(--auth-dot)" />
          ))}
          <text x="203" y="132" fontSize="9" className={`${styles.svgMuted} ${styles.svgMono}`}>
            YOUR NEXT MOVE
          </text>
          <rect x="166" y="170" width="41" height="41" rx="13" fill="var(--auth-mint-wash)" />
          <path
            d="m186 180 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"
            stroke="var(--auth-accent)"
            strokeWidth="1.5"
            fill="none"
            className={styles.spark}
          />
          <text x="221" y="186" fontSize="15" fontWeight="600" className={styles.svgInk}>
            A more focused search.
          </text>
          <text x="221" y="203" fontSize="10" className={styles.svgMuted}>
            Find. Tailor. Apply.
          </text>
          <path d="M167 229h232" stroke="var(--auth-line)" />
          <text x="167" y="251" fontSize="9" className={`${styles.svgMuted} ${styles.svgMono}`}>
            APPLICATION PROGRESS
          </text>
          <rect x="167" y="264" width="230" height="5" rx="2.5" fill="var(--auth-mint-wash)" />
          <rect
            x="167"
            y="264"
            width="177"
            height="5"
            rx="2.5"
            fill="var(--auth-accent)"
            className={styles.progress}
          />
        </g>
        <g className={`${styles.float} ${styles.floatLater}`}>
          <rect x="28" y="108" width="137" height="155" rx="15" className={styles.svgCard} />
          <rect x="43" y="123" width="27" height="27" rx="9" fill="var(--auth-violet-wash)" />
          <path
            d="M51 130h8l4 4v10H51Zm8 0v4h4M54 138h6M54 141h4"
            stroke="var(--auth-violet)"
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
          <text x="79" y="140" fontSize="10" fontWeight="500" className={styles.svgInk}>
            Your resume
          </text>
          {[165, 179, 193, 220, 234].map((y, index) => (
            <rect
              key={y}
              x="44"
              y={y}
              width={[94, 76, 86, 92, 65][index]}
              height="4"
              rx="2"
              fill={index > 2 ? 'var(--auth-mint-wash)' : 'var(--auth-dot)'}
            />
          ))}
          <rect
            x="44"
            y="207"
            width="55"
            height="4"
            rx="2"
            fill="var(--auth-accent)"
            opacity="0.6"
          />
          <g clipPath={`url(#${id}-resume)`}>
            <rect
              x="39"
              y="158"
              width="115"
              height="13"
              rx="3"
              fill="var(--auth-mint)"
              opacity="0.15"
              className={styles.scan}
            />
          </g>
        </g>
        <g className={`${styles.float} ${styles.floatLater}`}>
          <rect x="300" y="39" width="223" height="82" rx="16" className={styles.svgCard} />
          <rect x="315" y="56" width="34" height="34" rx="11" fill="var(--auth-violet-wash)" />
          <path
            d="M325 65h14v14h-14Zm4-3h6v3M325 70h14M330 69v3h4v-3"
            stroke="var(--auth-violet)"
            strokeWidth="1.3"
            fill="none"
            strokeLinejoin="round"
          />
          <text x="362" y="65" fontSize="9" className={`${styles.svgMuted} ${styles.svgMono}`}>
            MATCHED TO YOU
          </text>
          <text x="362" y="84" fontSize="13" fontWeight="550" className={styles.svgInk}>
            Product designer
          </text>
          <text x="362" y="102" fontSize="9" className={styles.svgMuted}>
            Your skills. Your next opportunity.
          </text>
        </g>
        <g className={styles.float}>
          <rect x="341" y="275" width="185" height="51" rx="14" className={styles.svgCard} />
          <circle cx="365" cy="301" r="12" fill="var(--auth-mint-wash)" />
          <path
            d="m360 301 4 4 7-8"
            stroke="var(--auth-accent)"
            strokeWidth="1.7"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x="386" y="306" fontSize="12" fontWeight="500" className={styles.svgInk}>
            One more step forward.
          </text>
        </g>
        <g className={styles.spark}>
          <path
            d="m221 45 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"
            stroke="var(--auth-accent)"
            strokeWidth="1.3"
            fill="none"
          />
        </g>
        <g className={styles.spark}>
          <path
            d="m493 193 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"
            stroke="var(--auth-violet)"
            strokeWidth="1.3"
            fill="none"
          />
        </g>
      </svg>
    </div>
  );
}
