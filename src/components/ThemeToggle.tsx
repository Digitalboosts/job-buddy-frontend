'use client';

import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/lib/theme';

interface ThemeToggleProps {
  variant?: 'nav' | 'icon';
  collapsed?: boolean;
  className?: string;
}

export default function ThemeToggle({
  variant = 'nav',
  collapsed = false,
  className = '',
}: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Light mode' : 'Dark mode';

  if (variant === 'icon') {
    return (
      <button
        onClick={toggleTheme}
        title={label}
        className={`w-8 h-8 rounded-full flex items-center justify-center bg-muted border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all duration-150 ${className}`}
      >
        {isDark ? <Sun size={15} /> : <Moon size={15} />}
      </button>
    );
  }

  return (
    <button
      onClick={toggleTheme}
      title={label}
      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-secondary transition-all duration-150 ${className}`}
    >
      <span className="flex-shrink-0">{isDark ? <Sun size={16} /> : <Moon size={16} />}</span>
      {!collapsed && <span className="text-xs">{label}</span>}
    </button>
  );
}
