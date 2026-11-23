'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { Briefcase, CircleAlert, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import JobTitleCombobox from '@/components/ui/JobTitleCombobox';
import type { ResumeProfileSummary } from '@/lib/api';
import { relatedRoles } from '@/lib/resumeImprovement';
import { isProfileReady } from '@/lib/roleProfiles';

interface RoleProfileTabsProps {
  /** The default profile: the main resume. */
  mainProfile: ResumeProfileSummary | null;
  /** Shown when the main profile has no role name. */
  mainRole: string;
  /** The other profiles, one per added role. */
  profiles: ResumeProfileSummary[];
  /** The open profile; 'draft' is a new role waiting for its first resume. */
  selected: number | 'draft' | null;
  draftRole: string | null;
  limit: number | null;
  used: number;
  canCreate: boolean;
  removing: boolean;
  onSelect: (id: number | null) => void;
  onAdd: (role: string) => void;
  onDiscardDraft: () => void;
  onRemove: (profile: ResumeProfileSummary) => void;
}

/** One tab per role: the main resume first, then each added role with its own setup. */
export default function RoleProfileTabs({
  mainProfile,
  mainRole,
  profiles,
  selected,
  draftRole,
  limit,
  used,
  canCreate,
  removing,
  onSelect,
  onAdd,
  onDiscardDraft,
  onRemove,
}: RoleProfileTabsProps) {
  const [adding, setAdding] = useState(false);
  const active = typeof selected === 'number' ? profiles.find((p) => p.id === selected) : undefined;
  const mainSelected = selected === null || selected === mainProfile?.id;
  const mainLabel = mainProfile?.role || mainRole || 'Main resume';

  const tabClass = (on: boolean) =>
    `inline-flex flex-shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
      on
        ? 'border-primary bg-primary/10 text-foreground'
        : 'border-border bg-card text-muted-foreground hover:text-foreground'
    }`;

  return (
    <div className="mb-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-muted-foreground">
          Your roles
          {limit !== null && (
            <span className="ml-1.5 font-normal">
              · {used} of {limit} used
            </span>
          )}
        </p>
        {active && (
          <button
            type="button"
            disabled={removing}
            onClick={() => {
              if (window.confirm(`Remove the ${active.role} role and its resume?`)) {
                onRemove(active);
              }
            }}
            className="btn-ghost px-2 py-1 text-xs text-muted-foreground hover:text-danger"
          >
            {removing ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
            Remove this role
          </button>
        )}
      </div>
      <div
        className="mt-2 flex gap-2 overflow-x-auto pb-1 scrollbar-thin"
        role="tablist"
        aria-label="Roles"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mainSelected}
          onClick={() => onSelect(mainProfile?.id ?? null)}
          className={tabClass(mainSelected)}
        >
          <Star size={14} className={mainSelected ? 'text-primary' : ''} />
          {mainLabel}
          <span className="badge-base bg-muted text-2xs text-muted-foreground">Main</span>
        </button>
        {profiles.map((profile) => {
          const on = selected === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onSelect(profile.id)}
              className={tabClass(on)}
            >
              <Briefcase size={14} className={on ? 'text-primary' : ''} />
              {profile.role}
              {!isProfileReady(profile) && (
                <span className="inline-flex items-center gap-1 text-2xs text-warning">
                  <CircleAlert size={12} />
                  Setup
                </span>
              )}
            </button>
          );
        })}
        {draftRole && (
          <span
            className={tabClass(selected === 'draft')}
            role="tab"
            aria-selected={selected === 'draft'}
          >
            <Briefcase size={14} className="text-primary" />
            {draftRole}
            <span className="text-2xs text-warning">Not saved</span>
            <button
              type="button"
              onClick={onDiscardDraft}
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              aria-label={`Discard ${draftRole}`}
            >
              <X size={12} />
            </button>
          </span>
        )}
        {!draftRole && canCreate && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
          >
            <Plus size={14} />
            Add role
          </button>
        )}
      </div>
      {!canCreate && (
        <p className="mt-1.5 text-2xs text-muted-foreground">
          Your plan&apos;s role limit is reached.{' '}
          <Link
            href="/billing"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Upgrade to add more roles
          </Link>
        </p>
      )}

      {adding && (
        <AddRoleDialog
          taken={[mainLabel, ...profiles.map((profile) => profile.role)]}
          suggestions={relatedRoles(mainLabel)}
          onClose={() => setAdding(false)}
          onCreate={(role) => {
            setAdding(false);
            onAdd(role);
          }}
        />
      )}
    </div>
  );
}

function AddRoleDialog({
  taken,
  suggestions,
  onClose,
  onCreate,
}: {
  taken: string[];
  suggestions: string[];
  onClose: () => void;
  onCreate: (role: string) => void;
}) {
  const [role, setRole] = useState('');
  const takenSet = new Set(taken.filter(Boolean).map((item) => item.toLowerCase()));
  const trimmed = role.trim();
  const duplicate = takenSet.has(trimmed.toLowerCase());
  const open = suggestions.filter((item) => !takenSet.has(item.toLowerCase()));

  return (
    <Dialog open onClose={onClose} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={onClose}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground hover:text-foreground"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <DialogTitle className="text-base font-semibold text-foreground">
            Add a new role
          </DialogTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            A new role gets its own resume, cover letter and job preferences. Your main resume and
            other roles stay as they are. The role is saved when you upload its resume.
          </p>

          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault();
              if (trimmed && !duplicate) onCreate(trimmed);
            }}
          >
            <label htmlFor="new-role" className="text-xs font-medium text-foreground">
              Role you want to apply for
            </label>
            <div className="mt-1">
              <JobTitleCombobox
                id="new-role"
                value={role}
                onChange={setRole}
                placeholder="e.g. React Native Developer"
                inputClassName="input-base h-10 w-full pl-9 text-sm"
              />
            </div>
            {duplicate && (
              <p className="mt-1.5 text-xs text-danger">You already have a {trimmed} role.</p>
            )}
            {open.length > 0 && (
              <div className="mt-3">
                <p className="text-2xs text-muted-foreground">Common next roles</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {open.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setRole(item)}
                      className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        role === item
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-ghost px-4 py-2">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!trimmed || duplicate}
                className="btn-primary px-4 py-2"
              >
                <Plus size={14} />
                Add role
              </button>
            </div>
          </form>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
