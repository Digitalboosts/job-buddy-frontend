import React from 'react';

type BadgeVariant =
  | 'applied' |'pending' |'approved' |'failed' |'captcha' |'timeout' |'rate-limit' |'parse-error' |'already-applied' |'session-expired' |'remote' |'hybrid' |'onsite' |'contract' |'fulltime' |'parttime' |'internship' |'default';

const VARIANT_STYLES: Record<BadgeVariant, string> = {
  applied: 'bg-success/10 text-success border-success/25',
  pending: 'bg-warning/10 text-warning border-warning/25',
  approved: 'bg-info/10 text-info border-info/25',
  failed: 'bg-danger/10 text-danger border-danger/25',
  captcha: 'bg-danger/10 text-danger border-danger/25',
  timeout: 'bg-warning/10 text-warning border-warning/25',
  'rate-limit': 'bg-orange-500/10 text-orange-400 border-orange-500/25',
  'parse-error': 'bg-purple-500/10 text-purple-400 border-purple-500/25',
  'already-applied': 'bg-muted-foreground/10 text-muted-foreground border-muted-foreground/25',
  'session-expired': 'bg-danger/10 text-danger border-danger/25',
  remote: 'bg-info/10 text-info border-info/25',
  hybrid: 'bg-accent/10 text-accent border-accent/25',
  onsite: 'bg-warning/10 text-warning border-warning/25',
  contract: 'bg-orange-500/10 text-orange-400 border-orange-500/25',
  fulltime: 'bg-success/10 text-success border-success/25',
  parttime: 'bg-muted-foreground/10 text-muted-foreground border-muted-foreground/25',
  internship: 'bg-purple-500/10 text-purple-400 border-purple-500/25',
  default: 'bg-muted text-muted-foreground border-border',
};

interface StatusBadgeProps {
  label: string;
  variant?: BadgeVariant;
  className?: string;
}

export default function StatusBadge({ label, variant = 'default', className = '' }: StatusBadgeProps) {
  const styles = VARIANT_STYLES[variant] ?? VARIANT_STYLES.default;
  return (
    <span className={`badge-base border ${styles} ${className}`}>
      {label}
    </span>
  );
}