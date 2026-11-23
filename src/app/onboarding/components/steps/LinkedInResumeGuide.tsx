'use client';

import { useId } from 'react';
import { ChevronDown, ExternalLink, Upload } from 'lucide-react';
import styles from './LinkedInResumeGuide.module.css';

interface LinkedInResumeGuideProps {
  onUpload: () => void;
  disabled: boolean;
}

export default function LinkedInResumeGuide({ onUpload, disabled }: LinkedInResumeGuideProps) {
  const id = useId();

  return (
    <div className={styles.container}>
      <div className={styles.divider}>
        <span>OR</span>
      </div>
      <details className={styles.guide}>
        <summary className={styles.summary}>
          <span className={styles.logo} aria-hidden="true">
            in
          </span>
          <span className={styles.heading}>
            <strong>Use your LinkedIn profile</strong>
            <span>No resume? Save your profile as a PDF.</span>
          </span>
          <ChevronDown size={17} className={styles.chevron} aria-hidden="true" />
        </summary>
        <div className={styles.body}>
          <svg
            viewBox="0 0 260 190"
            className={styles.preview}
            role="img"
            aria-labelledby={`${id}-title ${id}-desc`}
          >
            <title id={`${id}-title`}>Where to find Save to PDF on LinkedIn</title>
            <desc id={`${id}-desc`}>
              An example profile with the More or Resources menu open and Save to PDF highlighted.
            </desc>
            <rect
              x="1"
              y="1"
              width="258"
              height="188"
              rx="13"
              fill="var(--card)"
              stroke="var(--border)"
            />
            <path d="M14 1h232a13 13 0 0 1 13 13v46H1V14A13 13 0 0 1 14 1Z" fill="var(--li-blue)" />
            <circle
              cx="45"
              cy="64"
              r="25"
              fill="var(--muted)"
              stroke="var(--card)"
              strokeWidth="4"
            />
            <circle cx="45" cy="57" r="7" fill="var(--muted-foreground)" opacity="0.6" />
            <path d="M31 77c0-17 28-17 28 0" fill="var(--muted-foreground)" opacity="0.6" />
            <text x="19" y="108" fontSize="13" fontWeight="600" fill="var(--foreground)">
              Your name
            </text>
            <text x="19" y="125" fontSize="10" fill="var(--muted-foreground)">
              Your role · Your experience
            </text>
            <rect
              x="19"
              y="139"
              width="91"
              height="25"
              rx="12.5"
              fill="var(--muted)"
              stroke="var(--border)"
            />
            <text
              x="64"
              y="155"
              textAnchor="middle"
              fontSize="9"
              fontWeight="500"
              fill="var(--foreground)"
            >
              More / Resources
            </text>
            <path
              d="M103 151h13v-14"
              fill="none"
              stroke="var(--li-blue)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <rect
              x="116"
              y="84"
              width="132"
              height="81"
              rx="9"
              fill="var(--card)"
              stroke="var(--border)"
            />
            <text x="129" y="106" fontSize="9" fill="var(--muted-foreground)">
              Share profile
            </text>
            <rect x="122" y="114" width="120" height="24" rx="5" fill="var(--li-wash)" />
            <path
              d="M134 119v9m-3-3 3 3 3-3m-7 6h8"
              fill="none"
              stroke="var(--li-ink)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <text x="144" y="130" fontSize="10" fontWeight="600" fill="var(--li-ink)">
              Save to PDF
            </text>
            <text x="129" y="154" fontSize="9" fill="var(--muted-foreground)">
              About this profile
            </text>
          </svg>
          <div className={styles.instructions}>
            <ol className={styles.steps}>
              <li>
                <span>1</span>
                <p>
                  On desktop: <strong>Me → View profile.</strong>
                </p>
              </li>
              <li>
                <span>2</span>
                <p>
                  <strong>More / Resources → Save to PDF.</strong>
                </p>
              </li>
              <li>
                <span>3</span>
                <p>
                  <strong>Upload the PDF here.</strong>
                </p>
              </li>
            </ol>
            <div className={styles.actions}>
              <button
                type="button"
                onClick={onUpload}
                disabled={disabled}
                className={styles.upload}
              >
                Upload LinkedIn PDF <Upload size={14} aria-hidden="true" />
              </button>
              <a
                href="https://www.linkedin.com/"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.openLink}
              >
                Open LinkedIn <ExternalLink size={12} aria-hidden="true" />
              </a>
            </div>
          </div>
          <p className={styles.note}>
            Desktop browser only.{' '}
            <a
              href="https://www.linkedin.com/help/linkedin/answer/a541960/"
              target="_blank"
              rel="noopener noreferrer"
            >
              Need help?
            </a>
          </p>
        </div>
      </details>
    </div>
  );
}
