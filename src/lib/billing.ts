// Billing: Razorpay orders use paise; the public plan catalog uses rupees.
//
// Flow: POST /subscription/order/ → open Razorpay Checkout with that order → Checkout's handler
// returns the payment id and signature → POST /subscription/subscribe/ verifies and activates.

import {
  activateSubscription,
  type RazorpayOrder,
  type RazorpayPaymentResult,
  type SubscriptionInfo,
} from './api';

const CHECKOUT_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayFailure {
  error?: { description?: string; reason?: string; code?: string };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', handler: (response: RazorpayFailure) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let scriptPromise: Promise<RazorpayConstructor> | null = null;
let lastFailure = '';

/** Loads Razorpay Checkout once per page. */
export function loadRazorpay(): Promise<RazorpayConstructor> {
  const existing = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
  if (existing) return Promise.resolve(existing);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = CHECKOUT_SCRIPT;
      script.async = true;
      script.onload = () => {
        const Razorpay = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
        if (Razorpay) resolve(Razorpay);
        else reject(new Error('Razorpay Checkout did not load.'));
      };
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error('Could not load Razorpay Checkout. Check your connection and try again.'));
      };
      document.body.appendChild(script);
    });
  }
  return scriptPromise;
}

export class PaymentCancelledError extends Error {
  constructor() {
    super('Payment was cancelled.');
    this.name = 'PaymentCancelledError';
  }
}

export interface CheckoutOptions {
  keyId: string;
  order: RazorpayOrder;
  prefill?: { name?: string; email?: string; contact?: string };
  /** Shown in Checkout; the plan name from the backend. */
  description?: string;
  /** Called once Razorpay reports success, while the backend verifies the payment. */
  onVerifying?: () => void;
}

/**
 * Opens Razorpay Checkout for the order and, after a successful payment, activates the
 * subscription on the backend. Rejects with PaymentCancelledError if the user closes Checkout.
 */
export async function payWithRazorpay({
  keyId,
  order,
  prefill,
  description,
  onVerifying,
}: CheckoutOptions): Promise<SubscriptionInfo> {
  const Razorpay = await loadRazorpay();
  const payment = await new Promise<RazorpayPaymentResult>((resolve, reject) => {
    let settled = false;
    const checkout = new Razorpay({
      key: keyId,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      name: 'JobBuddy',
      description,
      prefill,
      theme: { color: '#059669' },
      handler: (response: RazorpayPaymentResult) => {
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (!settled) reject(new PaymentCancelledError());
        },
      },
    });
    checkout.on('payment.failed', (response) => {
      // Checkout stays open so the user can retry; remember why it failed in case they close it.
      const reason = response.error?.description || response.error?.reason;
      if (reason) lastFailure = reason;
    });
    lastFailure = '';
    checkout.open();
  });
  onVerifying?.();
  const result = await activateSubscription(payment);
  return result.subscription;
}

/** The reason of the last failed attempt inside Checkout, if the user then closed it. */
export function lastPaymentFailure() {
  return lastFailure;
}

export function formatMoney(amountInPaise: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: amountInPaise % 100 === 0 ? 0 : 2,
  }).format(amountInPaise / 100);
}

export function formatPlanPrice(amountInRupees: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amountInRupees);
}

export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
}
