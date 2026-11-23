'use client';

import Link from 'next/link';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import { Crown, X } from 'lucide-react';
import { useSubscription, limitReachedMessage } from '@/lib/subscription';

export default function SubscribeDialog({
  open,
  onClose,
  reason,
}: {
  open: boolean;
  onClose: () => void;
  reason?: string;
}) {
  const state = useSubscription();
  return (
    <Dialog open={open} onClose={onClose} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-2xl">
          <button
            onClick={onClose}
            className="absolute right-3 top-3 rounded-md p-1 text-muted-foreground"
            aria-label="Close"
          >
            <X size={16} />
          </button>
          <Crown size={26} className="mb-4 text-primary" />
          <DialogTitle className="text-lg font-semibold text-foreground">
            Application limit reached
          </DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">
            {'usage' in state
              ? limitReachedMessage(state.usage)
              : reason || 'Check your plan allowance to continue.'}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Your plan stays active. Wait for your allowance to reset or explore a higher plan.
          </p>
          <Link
            href="/billing"
            onClick={onClose}
            className="btn-primary mt-5 w-full justify-center py-2.5"
          >
            View upgrade options
          </Link>
          <button
            onClick={onClose}
            className="mt-3 w-full text-center text-xs text-muted-foreground"
          >
            Not now
          </button>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
