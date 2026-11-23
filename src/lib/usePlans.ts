'use client';

import { useCallback, useEffect, useState } from 'react';
import { getSubscriptionPlans, type SubscriptionPlan } from './api';

export function usePlans() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    getSubscriptionPlans()
      .then((response) => {
        if (!Array.isArray(response.plans)) throw new Error('Could not read available plans.');
        if (active)
          setPlans(
            response.plans
              .filter((plan) => plan.subscription_status === 'active')
              .sort((a, b) => a.subscription_amount - b.subscription_amount)
          );
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Plans are unavailable right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  return { plans, loading, error, reload };
}
