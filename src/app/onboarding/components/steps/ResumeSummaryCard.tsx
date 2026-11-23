'use client';

import React, { useState, type ReactNode } from 'react';
import {
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  Mail,
  Phone,
} from 'lucide-react';
import type { ResumeInfo } from '@/lib/api';

const VISIBLE_SKILLS = 8;

interface ResumeSummaryCardProps {
  fileName: string;
  /** Size, upload date or progress shown under the file name. */
  meta: ReactNode;
  badge?: 'Current' | 'New';
  info?: ResumeInfo;
  name?: string;
  phone?: string;
  fileUrl?: string | null;
  loading?: boolean;
  action?: ReactNode;
}

function fileExtension(fileName: string) {
  return fileName.match(/\.([a-z0-9]{2,4})$/i)?.[1]?.toUpperCase() || 'FILE';
}

function Detail({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <span className="flex-shrink-0 text-muted-foreground/80" aria-hidden="true">
        {icon}
      </span>
      <span className="truncate">{children}</span>
    </span>
  );
}

export default function ResumeSummaryCard({
  fileName,
  meta,
  badge,
  info,
  name,
  phone,
  fileUrl,
  loading = false,
  action,
}: ResumeSummaryCardProps) {
  const [showAllSkills, setShowAllSkills] = useState(false);
  const skills = Array.isArray(info?.skills) ? info.skills.filter(Boolean) : [];
  const shownSkills = showAllSkills ? skills : skills.slice(0, VISIBLE_SKILLS);
  const displayName = name || info?.name;
  const role = info?.target_role || info?.job_titles?.[0];
  const years = typeof info?.experience_years === 'number' ? info.experience_years : null;
  const contact = [info?.email, phone || info?.phone].filter(Boolean);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-3 px-4 py-3.5">
        <div className="relative flex h-11 w-9 flex-shrink-0 items-center justify-center rounded-md border border-primary/30 bg-primary/10">
          {loading ? (
            <Loader2 size={16} className="animate-spin text-primary" />
          ) : (
            <FileText size={16} className="text-primary" />
          )}
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-primary px-1 text-[9px] font-bold leading-[14px] text-primary-foreground">
            {fileExtension(fileName)}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate text-sm font-medium text-foreground">{fileName}</p>
            {badge && !loading && (
              <span
                className={`inline-flex flex-shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium ${
                  badge === 'Current' ? 'bg-primary/15 text-primary' : 'bg-success/15 text-success'
                }`}
              >
                <CheckCircle2 size={10} aria-hidden="true" />
                {badge}
              </span>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span>{meta}</span>
            {fileUrl && !loading && (
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
              >
                View file <ExternalLink size={11} aria-hidden="true" />
              </a>
            )}
          </p>
        </div>
        {action}
      </div>

      {info && !loading && (
        <div className="space-y-3 border-t border-border bg-muted/40 px-4 py-3.5">
          {(displayName || role || years !== null) && (
            <div>
              {displayName && (
                <p className="text-sm font-semibold text-foreground">{displayName}</p>
              )}
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {role && <Detail icon={<Briefcase size={12} />}>{role}</Detail>}
                {years !== null && (
                  <Detail icon={<CalendarClock size={12} />}>
                    {years} {years === 1 ? 'year' : 'years'} experience
                  </Detail>
                )}
                {info.education && (
                  <Detail icon={<GraduationCap size={12} />}>{info.education}</Detail>
                )}
              </div>
            </div>
          )}
          {contact.length > 0 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {info.email && <Detail icon={<Mail size={12} />}>{info.email}</Detail>}
              {(phone || info.phone) && (
                <Detail icon={<Phone size={12} />}>{phone || info.phone}</Detail>
              )}
            </div>
          )}
          {skills.length > 0 && (
            <div>
              <p className="mb-1.5 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
                {skills.length} {skills.length === 1 ? 'skill' : 'skills'} found
              </p>
              <div className="flex flex-wrap gap-1.5">
                {shownSkills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-border bg-card px-2 py-0.5 text-2xs text-foreground"
                  >
                    {skill}
                  </span>
                ))}
                {skills.length > VISIBLE_SKILLS && (
                  <button
                    type="button"
                    onClick={() => setShowAllSkills((all) => !all)}
                    className="rounded-md px-2 py-0.5 text-2xs font-medium text-primary hover:bg-primary/10"
                  >
                    {showAllSkills ? 'Show less' : `+${skills.length - VISIBLE_SKILLS} more`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
