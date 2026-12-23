'use client';

import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSavedResume } from '@/components/AppLayout';
import PlanUsageSummary from '@/components/PlanUsageSummary';
import { Skeleton } from '@/components/ui/LoadingSkeleton';
import { getSession } from '@/lib/auth';
import {
  ApiError,
  createSubscriptionOrder,
  type SubscriptionPlan,
  type SubscriptionInfo,
  type SubscriptionOrder,
} from '@/lib/api';
import {
  refreshSubscription,
  useSubscription,
  formatLimit,
  planFeatureLabel,
} from '@/lib/subscription';
import { usePlans } from '@/lib/usePlans';
import {
  PaymentCancelledError,
  formatMoney,
  formatPlanPrice,
  lastPaymentFailure,
  loadRazorpay,
  payWithRazorpay,
} from '@/lib/billing';

type CheckoutStep = 'idle' | 'preparing' | 'review' | 'paying' | 'verifying' | 'success' | 'failed';

export default function BillingView() {
  const resume = useSavedResume();
  const subscription = useSubscription();
  const { plans, loading, error, reload } = usePlans();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<CheckoutStep>('idle');
  const [selected, setSelected] = useState<SubscriptionPlan | null>(null);
  const [order, setOrder] = useState<SubscriptionOrder | null>(null);
  const [payError, setPayError] = useState('');
  const [receipt, setReceipt] = useState<SubscriptionInfo | null>(null);
  const busy = useRef(false);
  useEffect(() => {
    const requestedId = Number(new URLSearchParams(window.location.search).get('plan_id'));
    const requested = plans.find((plan) => plan.id === requestedId);
    if (requested) setSelected((previous) => previous || requested);
  }, [plans]);
  const current = 'usage' in subscription ? subscription.usage : null;
  const currentPlan = plans.find((plan) => plan.id === current?.plan.id);
  const processing = ['preparing', 'paying', 'verifying'].includes(step);

  async function prepareCheckout(plan: SubscriptionPlan) {
    if (busy.current || plan.subscription_billing_type === 'free') return;
    busy.current = true;
    setSelected(plan);
    setOpen(true);
    setStep('preparing');
    setPayError('');
    setOrder(null);
    try {
      const fresh = await refreshSubscription();
      if (!('usage' in fresh))
        throw new Error(fresh.status === 'unknown' ? fresh.error : 'Please refresh your plan.');
      const existing = plans.find((item) => item.id === fresh.usage.plan.id);
      if (
        !plans.some((item) => item.id === plan.id) ||
        (fresh.status === 'active' &&
          (!existing || plan.subscription_amount <= existing.subscription_amount))
      ) {
        throw new Error(
          'Only a higher-priced active paid plan can be purchased. Refresh plans and choose an upgrade.'
        );
      }
      const [created] = await Promise.all([createSubscriptionOrder(plan.id), loadRazorpay()]);
      setOrder(created);
      setStep('review');
    } catch (err) {
      if (err instanceof ApiError && [404, 409].includes(err.status)) {
        reload();
        void refreshSubscription();
      }
      setPayError(
        err instanceof ApiError && err.status === 503
          ? 'Payments are unavailable right now.'
          : err instanceof Error
            ? err.message
            : 'Could not start checkout.'
      );
      setStep('failed');
    } finally {
      busy.current = false;
    }
  }

  async function handlePay() {
    if (!order || busy.current) return;
    busy.current = true;
    setStep('paying');
    setOpen(false);
    setPayError('');
    const session = getSession();
    try {
      const activated = await payWithRazorpay({
        keyId: order.key_id,
        order: order.order,
        description: selected?.subscription_plan_name,
        prefill: {
          name: session?.name || resume?.name,
          email: session?.email || resume?.resume_information?.email,
          contact: resume?.phone_number || resume?.resume_information?.phone,
        },
        onVerifying: () => {
          setStep('verifying');
          setOpen(true);
        },
      });
      setReceipt(activated);
      await refreshSubscription();
      setStep('success');
      setOpen(true);
    } catch (err) {
      setOpen(true);
      if (err instanceof PaymentCancelledError && !lastPaymentFailure()) {
        setStep('review');
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        const fresh = await refreshSubscription();
        if (fresh.status === 'active') {
          setStep('success');
          return;
        }
      }
      setPayError(
        err instanceof PaymentCancelledError
          ? lastPaymentFailure()
          : err instanceof Error
            ? err.message
            : 'Payment failed. Please retry.'
      );
      setStep('failed');
    } finally {
      busy.current = false;
    }
  }

  function close() {
    if (!processing) {
      setOpen(false);
      setStep('idle');
    }
  }

  return (
    <>
      <PlanUsageSummary showManageLink={false} />
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Choose your next plan</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Free is included. Upgrade when you need more applications.
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          className="btn-ghost p-2"
          aria-label="Refresh available plans"
        >
          <RefreshCw size={15} />
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {error}{' '}
          <button onClick={reload} className="underline">
            Retry plans
          </button>
        </p>
      )}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const free = plan.subscription_billing_type === 'free';
            const isCurrent = current?.plan.id === plan.id;
            const eligible = Boolean(
              current &&
              !free &&
              !isCurrent &&
              (!current.has_subscription ||
                (currentPlan && plan.subscription_amount > currentPlan.subscription_amount))
            );
            return (
              <section
                key={plan.id}
                className={`card flex min-w-0 flex-col p-5 ${isCurrent || selected?.id === plan.id ? 'border-primary/40' : ''}`}
                aria-label={`${plan.subscription_plan_name} plan`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-foreground">{plan.subscription_plan_name}</h3>
                  {isCurrent && (
                    <span className="text-2xs font-medium text-primary">Current plan</span>
                  )}
                  {!isCurrent && selected?.id === plan.id && (
                    <span className="text-2xs font-medium text-primary">Selected</span>
                  )}
                </div>
                <p className="mt-4 text-3xl font-bold tracking-tight text-foreground">
                  {formatPlanPrice(plan.subscription_amount, plan.subscription_currency)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {free
                    ? 'Included automatically'
                    : `${plan.subscription_duration_days} days · ${plan.subscription_billing_type}`}
                </p>
                <dl className="my-5 space-y-2 text-xs text-muted-foreground">
                  {[
                    ['day', 'Daily', plan.subscription_day_limit],
                    ['week', 'Weekly', plan.subscription_weekly_limit],
                    ['month', 'Monthly', plan.subscription_monthly_limit],
                    ['profiles', 'Resume profiles', plan.subscription_resume_profile_limit],
                    ['tailor', 'Tailored resumes / mo', plan.subscription_tailor_resume_limit],
                  ].map(([key, label, value]) => (
                    <div key={String(key)} className="flex justify-between gap-2">
                      <dt>{label}</dt>
                      <dd className="font-medium text-foreground">
                        {formatLimit(value as number | null)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <ul className="mb-5 space-y-2 text-xs text-muted-foreground">
                  {plan.subscription_features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check size={13} className="shrink-0 text-primary" />
                      <span>{planFeatureLabel(feature)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  {free ? (
                    <p className="rounded-lg bg-muted px-3 py-2 text-center text-xs text-muted-foreground">
                      No payment needed
                    </p>
                  ) : eligible ? (
                    <button
                      onClick={() => void prepareCheckout(plan)}
                      disabled={processing}
                      className="btn-primary w-full justify-center py-2.5 text-xs disabled:opacity-50"
                    >
                      <Crown size={14} />
                      {current?.has_subscription ? 'Upgrade to' : 'Choose'}{' '}
                      {plan.subscription_plan_name}
                    </button>
                  ) : (
                    <p className="rounded-lg bg-muted px-3 py-2 text-center text-xs text-muted-foreground">
                      {isCurrent
                        ? 'Your active plan'
                        : !current
                          ? 'Refresh usage to choose a plan'
                          : 'Only higher-priced plans can be purchased as upgrades'}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {!loading && !error && !plans.length && (
        <p className="card p-5 text-sm text-muted-foreground">
          No active plans are available right now.
        </p>
      )}
      {current?.has_subscription && (
        <p className="mt-4 text-xs text-muted-foreground">
          Upgrading starts a new plan period immediately. Unused days are not refunded.
        </p>
      )}
      {receipt?.payment_id && (
        <p className="mt-4 text-xs text-muted-foreground">
          Payment receipt: <span className="font-mono">{receipt.payment_id}</span> · Order{' '}
          <span className="font-mono">{receipt.order_id}</span>
        </p>
      )}
      <CheckoutDialog
        open={open}
        step={step}
        error={payError}
        order={order}
        plan={selected}
        onClose={close}
        onPay={() => void handlePay()}
        onRetry={() => selected && void prepareCheckout(selected)}
      />
    </>
  );
}

function CheckoutDialog({
  open,
  step,
  error,
  order,
  plan,
  onClose,
  onPay,
  onRetry,
}: {
  open: boolean;
  step: CheckoutStep;
  error: string;
  order: SubscriptionOrder | null;
  plan: SubscriptionPlan | null;
  onClose: () => void;
  onPay: () => void;
  onRetry: () => void;
}) {
  const [agreed, setAgreed] = useState(false);
  useEffect(() => {
    setAgreed(false);
  }, [order?.order.id]);
  const amount = order ? formatMoney(order.order.amount, order.order.currency) : '';
  return (
    <Dialog open={open} onClose={onClose} className="fixed inset-0 z-50">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 flex items-center justify-center p-4">
        <DialogPanel className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
          {['preparing', 'verifying'].includes(step) ? (
            <div className="py-6 text-center" aria-live="polite">
              <Loader2 size={30} className="mx-auto animate-spin text-primary" />
              <DialogTitle className="mt-4 text-lg font-semibold text-foreground">
                {step === 'preparing' ? 'Preparing secure checkout…' : 'Confirming your payment…'}
              </DialogTitle>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <DialogTitle className="text-lg font-semibold text-foreground">
                  {step === 'success'
                    ? 'Payment successful'
                    : step === 'failed'
                      ? 'Checkout unavailable'
                      : 'Checkout'}
                </DialogTitle>
                <button onClick={onClose} aria-label="Close" className="btn-ghost p-1">
                  <X size={17} />
                </button>
              </div>
              {step === 'review' && order && (
                <>
                  <div className="my-5 rounded-xl border border-primary/25 bg-primary/5 p-4">
                    <p className="font-semibold text-foreground">{plan?.subscription_plan_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {plan?.subscription_duration_days} days
                    </p>
                    <p className="mt-3 text-2xl font-bold text-foreground">{amount}</p>
                  </div>
                  <p className="mb-4 text-xs text-muted-foreground">
                    Order <span className="font-mono">{order.order.id}</span>
                  </p>
                  <label className="flex items-start gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 accent-primary"
                    />
                    I agree to the terms of service and refund policy.
                  </label>
                  <button
                    onClick={onPay}
                    disabled={!agreed}
                    className="btn-primary mt-5 w-full justify-center py-2.5 disabled:opacity-50"
                  >
                    <Lock size={14} />
                    Pay {amount}
                  </button>
                  <p className="mt-3 flex items-center justify-center gap-1 text-2xs text-muted-foreground">
                    <ShieldCheck size={12} />
                    Secured by Razorpay
                  </p>
                </>
              )}
              {step === 'success' && (
                <div className="pt-5 text-center">
                  <CheckCircle2 size={40} className="mx-auto text-success" />
                  <p className="mt-4 text-sm text-muted-foreground">
                    Payment verified. Check your updated plan and allowance above.
                  </p>
                  <button
                    onClick={onClose}
                    className="btn-primary mt-5 w-full justify-center py-2.5"
                  >
                    Done
                  </button>
                </div>
              )}
              {step === 'failed' && (
                <div className="pt-5">
                  <AlertCircle size={28} className="text-danger" />
                  <p className="mt-3 text-sm text-muted-foreground" role="alert">
                    {error}
                  </p>
                  <button
                    onClick={onRetry}
                    className="btn-primary mt-5 w-full justify-center py-2.5"
                  >
                    <RefreshCw size={14} />
                    Try again
                  </button>
                </div>
              )}
            </>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
