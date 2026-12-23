'use client';

// LinkedIn's connect card. Kept as a named component for existing callers (onboarding); the
// extension-based connect flow itself lives in ExtensionProfileConnect, driven by the platform
// registry, so LinkedIn and Indeed share one implementation.

import ExtensionProfileConnect from '@/components/ExtensionProfileConnect';
import { getPlatform } from '@/lib/platforms';

export default function LinkedInConnect({
  value,
  onConnected,
  disabledReason,
}: {
  /** The saved linkedin_profile_url, or '' when none is saved. */
  value: string;
  onConnected: (url: string) => void;
  /** Shown instead of allowing a connect, e.g. while the extension is missing. */
  disabledReason?: string;
}) {
  return (
    <ExtensionProfileConnect
      platform={getPlatform('linkedin')}
      value={value}
      onConnected={onConnected}
      disabledReason={disabledReason}
    />
  );
}
