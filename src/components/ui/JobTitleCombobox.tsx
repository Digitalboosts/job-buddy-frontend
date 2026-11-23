'use client';

import React from 'react';
import { Briefcase } from 'lucide-react';
import SuggestCombobox, { type SuggestComboboxProps } from './SuggestCombobox';
import { suggestJobTitles } from '@/lib/jobTitles';

type Props = Omit<SuggestComboboxProps, 'suggest' | 'icon'>;

const suggest = (query: string) => suggestJobTitles(query, 8);

export default function JobTitleCombobox(props: Props) {
  return <SuggestCombobox suggest={suggest} icon={Briefcase} {...props} />;
}
