'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { Briefcase, Check, ChevronDown, CircleAlert, Plus, Star } from 'lucide-react';
import { isProfileReady, setActiveProfileId, useResumeProfiles } from '@/lib/roleProfiles';

/** Picks the resume profile the dashboard matches and applies with. */
export default function RoleSwitcher() {
  const router = useRouter();
  const { profiles, activeId } = useResumeProfiles();
  const active = profiles.find((profile) => profile.id === activeId);

  // Nothing to show until the profiles load (or when the user has none yet).
  if (!active) return null;

  const ordered = [...profiles].sort((a, b) => Number(b.is_default) - Number(a.is_default));

  const itemClass =
    'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground data-[focus]:bg-muted';

  return (
    // Real elements, not Headless UI's default Fragments: the dev component tagger adds data-*
    // props to every element, and a Fragment cannot take them.
    <Menu as="div" className="relative">
      <MenuButton className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm hover:bg-muted">
        <span className="text-xs text-muted-foreground">Applying as</span>
        <span className="max-w-[180px] truncate font-medium text-foreground">{active.role}</span>
        <ChevronDown size={14} className="text-muted-foreground" />
      </MenuButton>
      <MenuItems
        anchor="bottom start"
        className="z-50 mt-1 w-64 rounded-xl border border-border bg-card p-1 shadow-xl outline-none"
      >
        {ordered.map((profile) => {
          const ready = isProfileReady(profile);
          const Icon = profile.is_default ? Star : Briefcase;
          return (
            <MenuItem
              key={profile.id}
              as="button"
              onClick={() => {
                setActiveProfileId(profile.id);
                if (!ready) router.push('/onboarding?new=1');
              }}
              className={itemClass}
            >
              <Icon size={14} className="text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{profile.role}</span>
              {!ready ? (
                <span className="inline-flex items-center gap-1 text-2xs text-warning">
                  <CircleAlert size={12} />
                  Finish setup
                </span>
              ) : (
                activeId === profile.id && <Check size={14} className="text-primary" />
              )}
            </MenuItem>
          );
        })}
        <div className="my-1 border-t border-border" />
        <MenuItem
          as="button"
          onClick={() => router.push('/onboarding?new=1')}
          className={itemClass}
        >
          <Plus size={14} className="text-muted-foreground" />
          Add or manage roles
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}

/** Remounts its children when the active profile changes, so they read that profile's settings. */
export function ActiveRoleScope({ children }: { children: React.ReactNode }) {
  const { activeId, ready } = useResumeProfiles();
  if (!ready) return null;
  // A div, not a Fragment, so the component tagger's data-* props have an element to land on.
  return (
    <div key={activeId ?? 'main'} className="contents">
      {children}
    </div>
  );
}
