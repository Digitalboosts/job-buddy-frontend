'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

// Global counter so several loaders (layout check, page data) share one bar.
let pending = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Shows the top loading bar while `active` is true. */
export function useTopLoading(active: boolean) {
  useEffect(() => {
    if (!active) return;
    pending++;
    emit();
    return () => {
      pending--;
      emit();
    };
  }, [active]);
}

type Phase = 'idle' | 'loading' | 'done';

export default function TopLoadingBar() {
  const loading = useSyncExternalStore(subscribe, () => pending > 0, () => false);
  const [phase, setPhase] = useState<Phase>('idle');

  useEffect(() => {
    if (loading) {
      setPhase('loading');
      return;
    }
    // Finish the bar, then fade it out.
    setPhase((current) => (current === 'loading' ? 'done' : current));
    const timer = setTimeout(() => setPhase('idle'), 450);
    return () => clearTimeout(timer);
  }, [loading]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      role="progressbar"
      aria-label="Page loading"
      aria-busy={loading}
      aria-hidden={phase === 'idle'}
    >
      {phase !== 'idle' && (
        <div
          key={phase === 'loading' ? 'loading' : 'done'}
          className={`top-bar h-full bg-primary ${phase === 'loading' ? 'top-bar-loading' : 'top-bar-done'}`}
        />
      )}
    </div>
  );
}
