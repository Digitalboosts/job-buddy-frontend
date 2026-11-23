'use client';

import React, { useMemo } from 'react';
import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions } from '@headlessui/react';
import type { LucideIcon } from 'lucide-react';
import { Plus, Sparkles } from 'lucide-react';

export interface SuggestComboboxProps {
  id?: string;
  /** Returns suggestions for the typed text. */
  suggest: (query: string) => string[];
  /** Icon inside the input and next to each option. */
  icon: LucideIcon;
  /** Heading above the suggestions shown before typing. */
  defaultsLabel?: string;
  /** Text in the input. */
  value: string;
  onChange: (value: string) => void;
  /**
   * Tag mode: called with the chosen value, and the input is cleared for the next one.
   * Without it, choosing a suggestion just fills the input.
   */
  onPick?: (value: string) => void;
  /** Shown when the input is empty. */
  defaults?: string[];
  /** Values to leave out, e.g. ones already added as tags. */
  exclude?: string[];
  placeholder?: string;
  disabled?: boolean;
  inputClassName?: string;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const index = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <span className="font-semibold text-primary">{text.slice(index, index + q.length)}</span>
      {text.slice(index + q.length)}
    </>
  );
}

export default function SuggestCombobox({
  suggest,
  icon: Icon,
  defaultsLabel = 'Suggested for you',
  id,
  value,
  onChange,
  onPick,
  defaults = [],
  exclude = [],
  placeholder,
  disabled,
  inputClassName = 'input-base w-full pl-9',
}: SuggestComboboxProps) {
  const query = value.trim();
  const excluded = useMemo(() => new Set(exclude.map((item) => item.toLowerCase())), [exclude]);

  const suggestions = useMemo(() => {
    const list = query ? suggest(query) : defaults;
    return list.filter((item) => !excluded.has(item.toLowerCase()));
  }, [query, defaults, excluded, suggest]);

  // In tag mode, let the user add exactly what they typed.
  const customOption =
    onPick && query && !suggestions.some((item) => item.toLowerCase() === query.toLowerCase())
      ? query
      : null;

  const handleSelect = (item: string | null) => {
    if (!item) return;
    if (onPick) {
      onPick(item);
      onChange('');
    } else {
      onChange(item);
    }
  };

  const hasOptions = Boolean(customOption) || suggestions.length > 0;

  return (
    // `as="div"`: the dev component tagger adds data-* props, which a Fragment root cannot take.
    <Combobox as="div" value={onPick ? null : value} onChange={handleSelect} disabled={disabled} immediate>
      <div className="relative">
        <Icon
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
        />
        <ComboboxInput
          id={id}
          className={inputClassName}
          placeholder={placeholder}
          autoComplete="off"
          displayValue={() => value}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>

      {hasOptions && (
        <ComboboxOptions
          anchor="bottom start"
          transition
          className="z-50 mt-1 w-[var(--input-width)] max-h-72 overflow-y-auto scrollbar-thin rounded-lg border border-border bg-card p-1 shadow-lg empty:invisible transition duration-100 ease-out data-[closed]:opacity-0 data-[closed]:-translate-y-1"
        >
          <p className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-1 text-2xs font-medium uppercase tracking-wider text-muted-foreground">
            <Sparkles size={11} className="text-primary" />
            {query ? 'Suggestions' : defaultsLabel}
          </p>
          {customOption && (
            <ComboboxOption
              value={customOption}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground data-[focus]:bg-primary/10"
            >
              <Plus size={14} className="text-primary flex-shrink-0" />
              <span className="truncate">
                Add &ldquo;<span className="font-medium">{customOption}</span>&rdquo;
              </span>
            </ComboboxOption>
          )}
          {suggestions.map((item) => (
            <ComboboxOption
              key={item}
              value={item}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground data-[focus]:bg-primary/10 data-[selected]:text-primary"
            >
              <Icon size={13} className="text-muted-foreground flex-shrink-0" />
              <span className="truncate">
                <Highlight text={item} query={query} />
              </span>
            </ComboboxOption>
          ))}
        </ComboboxOptions>
      )}
    </Combobox>
  );
}
