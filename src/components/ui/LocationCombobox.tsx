'use client';

import React from 'react';
import { MapPin } from 'lucide-react';
import SuggestCombobox, { type SuggestComboboxProps } from './SuggestCombobox';
import { POPULAR_LOCATIONS, suggestLocations } from '@/lib/locations';

type Props = Omit<SuggestComboboxProps, 'suggest' | 'icon'>;

const suggest = (query: string) => suggestLocations(query, 8);

export default function LocationCombobox(props: Props) {
  return (
    <SuggestCombobox
      suggest={suggest}
      icon={MapPin}
      defaults={POPULAR_LOCATIONS}
      defaultsLabel="Popular locations"
      {...props}
    />
  );
}
