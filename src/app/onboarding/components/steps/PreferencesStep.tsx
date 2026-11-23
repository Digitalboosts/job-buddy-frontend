'use client';

import React, { useState } from 'react';
import { X, ArrowRight, ListChecks, Loader2 } from 'lucide-react';
import JobTitleCombobox from '@/components/ui/JobTitleCombobox';
import LocationCombobox from '@/components/ui/LocationCombobox';
import { hasRequiredPreferences } from '@/lib/searchPreferences';

export interface PreferencesData {
  titles: string[];
  locations: string[];
  workStyles: string[];
  experienceLevel: string;
  jobStatus: string;
  salaryRange: string;
  jobTypes: string[];
}

interface PreferencesStepProps {
  preferences: PreferencesData;
  onChange: (preferences: PreferencesData) => void;
  saving: boolean;
  error: string;
  /** Shown before typing, e.g. titles from the resume. */
  titleSuggestions: string[];
  onNext: () => void;
}

const WORK_STYLES = ['Remote', 'Hybrid', 'On-site'];
const JOB_TYPES = ['Full-time', 'Contract', 'Internship'];
const EXPERIENCE_LEVELS = ['Entry-level', 'Mid-level', 'Senior', 'Staff+'];
export const JOB_STATUSES = [
  'Actively Looking',
  'Open To New Opportunities',
  'Not Actively Looking',
];
const SALARY_RANGES = [
  {
    label: 'India (INR, per year)',
    options: [
      'Up to ₹3 LPA',
      '₹3 – ₹6 LPA',
      '₹6 – ₹10 LPA',
      '₹10 – ₹15 LPA',
      '₹15 – ₹25 LPA',
      '₹25 – ₹40 LPA',
      '₹40 – ₹60 LPA',
      '₹60 LPA+',
    ],
  },
  {
    label: 'International (USD, per year)',
    options: [
      '$10,000 – $24,999 USD',
      '$25,000 – $49,999 USD',
      '$50,000 – $74,999 USD',
      '$75,000 – $99,999 USD',
      '$100,000 – $149,999 USD',
      '$150,000 – $199,999 USD',
      '$200,000+ USD',
    ],
  },
];

function TagList({ values, onRemove }: { values: string[]; onRemove: (value: string) => void }) {
  if (values.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mb-2">
      {values.map((value) => (
        <span
          key={value}
          className="badge-base bg-primary/10 text-primary border border-primary/25"
        >
          {value}
          <button
            type="button"
            onClick={() => onRemove(value)}
            className="ml-1.5 hover:text-danger transition-colors"
            aria-label={`Remove ${value}`}
          >
            <X size={11} />
          </button>
        </span>
      ))}
    </div>
  );
}

function ToggleGroup({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = selected.includes(opt);
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onToggle(opt)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-all duration-150
              ${active ? 'bg-primary/10 text-primary border-primary/40' : 'bg-muted text-muted-foreground border-border hover:text-foreground'}
            `}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

export default function PreferencesStep({
  preferences,
  onChange,
  saving,
  error,
  titleSuggestions,
  onNext,
}: PreferencesStepProps) {
  const [titleDraft, setTitleDraft] = useState('');
  const [locationDraft, setLocationDraft] = useState('');

  const toggle = (key: 'workStyles' | 'jobTypes', value: string) => {
    const set = preferences[key];
    onChange({
      ...preferences,
      [key]: set.includes(value) ? set.filter((v) => v !== value) : [...set, value],
    });
  };

  const canContinue = hasRequiredPreferences(preferences) && !saving;

  return (
    <div className="card p-8 sm:p-10 fade-in">
      <h2 className="text-lg font-semibold text-foreground text-center">Set Job Preferences</h2>
      <p className="text-sm text-muted-foreground mt-1.5 text-center max-w-md mx-auto">
        Tell JobBuddy what you&apos;re looking for — it&apos;ll only apply to jobs that match.
      </p>

      <div className="mt-6 max-w-lg mx-auto space-y-5">
        <div>
          <label htmlFor="job-titles" className="text-xs font-medium text-muted-foreground">
            Job Titles
          </label>
          <div className="mt-1">
            <TagList
              values={preferences.titles}
              onRemove={(title) =>
                onChange({ ...preferences, titles: preferences.titles.filter((t) => t !== title) })
              }
            />
            <JobTitleCombobox
              id="job-titles"
              value={titleDraft}
              onChange={setTitleDraft}
              onPick={(title) => {
                if (!preferences.titles.includes(title)) {
                  onChange({ ...preferences, titles: [...preferences.titles, title] });
                }
              }}
              defaults={titleSuggestions}
              exclude={preferences.titles}
              placeholder="Type a role or tech, e.g. react, python, k8s"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="preferred-locations"
            className="text-xs font-medium text-muted-foreground"
          >
            Preferred Locations
          </label>
          <div className="mt-1">
            <TagList
              values={preferences.locations}
              onRemove={(location) =>
                onChange({
                  ...preferences,
                  locations: preferences.locations.filter((l) => l !== location),
                })
              }
            />
            <LocationCombobox
              id="preferred-locations"
              value={locationDraft}
              onChange={setLocationDraft}
              onPick={(location) => {
                if (!preferences.locations.includes(location)) {
                  onChange({ ...preferences, locations: [...preferences.locations, location] });
                }
              }}
              exclude={preferences.locations}
              placeholder="Search a city, country or region, e.g. blr, pune, usa"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground">Work Style</label>
          <div className="mt-1.5">
            <ToggleGroup
              options={WORK_STYLES}
              selected={preferences.workStyles}
              onToggle={(v) => toggle('workStyles', v)}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground">Job Type</label>
          <div className="mt-1.5">
            <ToggleGroup
              options={JOB_TYPES}
              selected={preferences.jobTypes}
              onToggle={(v) => toggle('jobTypes', v)}
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground">Experience Level</label>
          <select
            value={preferences.experienceLevel}
            onChange={(e) => onChange({ ...preferences, experienceLevel: e.target.value })}
            className="select-base w-full mt-1.5"
          >
            {EXPERIENCE_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="job-status" className="text-xs font-medium text-muted-foreground">
            Job Status <span className="text-danger">*</span>
          </label>
          <select
            id="job-status"
            value={preferences.jobStatus}
            onChange={(e) => onChange({ ...preferences, jobStatus: e.target.value })}
            className="select-base w-full mt-1.5"
            required
          >
            {JOB_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="salary-range" className="text-xs font-medium text-muted-foreground">
            Preferred Salary Range <span className="text-danger">*</span>
          </label>
          <select
            id="salary-range"
            value={preferences.salaryRange}
            onChange={(e) => onChange({ ...preferences, salaryRange: e.target.value })}
            className={`select-base w-full mt-1.5 ${preferences.salaryRange ? '' : 'text-muted-foreground'}`}
            required
          >
            <option value="" disabled>
              Preferred Salary Range
            </option>
            <option value="Prefer not to share">Prefer not to share</option>
            {SALARY_RANGES.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((range) => (
                  <option key={range} value={range}>
                    {range}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="mt-4 text-center text-xs text-danger">{error}</p>}

      <div className="mt-8 flex flex-col items-center gap-2">
        <button
          onClick={onNext}
          disabled={!canContinue}
          className="btn-primary glow-primary px-5 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <ListChecks size={15} />}
          {saving ? 'Saving preferences…' : 'Continue to Application Questions'}
          <ArrowRight size={15} />
        </button>
        <p className="text-2xs text-muted-foreground">
          Next: answer a few common application questions, then add the browser extension.
        </p>
      </div>
    </div>
  );
}
