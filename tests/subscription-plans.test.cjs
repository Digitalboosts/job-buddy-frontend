const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const usage = (count = 1, paid = false) => ({
  has_subscription: paid,
  plan: {
    id: paid ? 2 : 1,
    name: paid ? 'Starter' : 'Free',
    expires_at: paid ? '2026-11-09T10:00:00Z' : null,
  },
  limits: { day: 1, week: 3, month: 12, resume_profiles: 1 },
  used: { day: 0, week: 0, month: 0, resume_profiles: 1 },
  remaining: { day: count, week: 3, month: 12, resume_profiles: 0 },
  resets_at: {
    day: '2099-10-10T00:00:00+05:30',
    week: '2099-10-12T00:00:00+05:30',
    month: '2099-11-09T10:00:00Z',
  },
  can_apply: count,
});
const submitted = (id) => ({
  job_id: id,
  title: 'Engineer',
  company: 'Test',
  location: 'Remote',
  url: `https://www.linkedin.com/jobs/view/${id}/`,
  application_status: 'submitted',
});
class TestCustomEvent extends Event {
  constructor(type, options) {
    super(type);
    this.detail = options.detail;
  }
}

function harness(handler) {
  const storage = new Map([
    ['jobbuddy_token', 'token-A'],
    ['jobbuddy_session', JSON.stringify({ id: 1, name: 'Test user', email: 'test@example.test' })],
  ]);
  const window = new EventTarget();
  window.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  window.location = { pathname: '/dashboard', replace() {} };
  const requests = [],
    events = [],
    modules = {};
  const context = vm.createContext({
    window,
    Headers,
    URLSearchParams,
    Response,
    FormData,
    Event,
    CustomEvent: TestCustomEvent,
    console,
    process: { env: {} },
    setTimeout,
    clearTimeout,
    fetch: async (url, options) => {
      const req = {
        url,
        method: options.method,
        token: options.headers.get('Authorization'),
        body: options.body ? JSON.parse(options.body) : null,
      };
      requests.push(req);
      const reply = await handler(req);
      return new Response(JSON.stringify(reply.body), { status: reply.status || 200 });
    },
  });
  function load(name) {
    if (modules[name]) return modules[name];
    const exports = {};
    modules[name] = exports;
    const source = fs.readFileSync(path.join(root, 'src/lib', name + '.ts'), 'utf8');
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    vm.runInContext(`(function(exports, require) {${code}\n})`, context)(exports, (name) =>
      name === 'react' ? require('react') : load(name.replace('./', ''))
    );
    return exports;
  }
  const api = load('api'),
    store = load('subscription'),
    sync = load('appliedJobsSync'),
    billing = load('billing'),
    auth = load('auth');
  window.addEventListener(api.SUBSCRIPTION_USAGE_EVENT, (event) => {
    events.push(event.detail);
    store.updateSubscriptionUsage(event.detail.usage, event.detail.token);
  });
  return {
    api,
    store,
    sync: sync.syncSubmittedJobs,
    billing,
    auth,
    requests,
    events,
    storage,
    window,
  };
}

test('login refreshes profile and Free becomes a usable plan, not no-subscription', async () => {
  const h = harness((req) =>
    req.url.endsWith('/login/')
      ? {
          body: {
            token: 'signed-in',
            user: { id: 1, full_name: 'Test', email: 'test@example.test' },
          },
        }
      : { body: { user: { id: 1 }, has_subscription: false, subscription: usage(1) } }
  );
  await h.auth.login('test@example.test', 'test-only');
  assert.deepEqual(
    h.requests.map((req) => req.url),
    ['/api/jobpilot/login/', '/api/jobpilot/profile/']
  );
  assert.equal(h.requests[1].token, 'Bearer signed-in');
  assert.equal(h.store.getSubscriptionSnapshot().status, 'free');
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 1);
});

test('public active catalog and numeric plan_id replace removed endpoints', async () => {
  const h = harness((req) => ({
    body:
      req.method === 'GET'
        ? { plans: [] }
        : {
            message: 'Order created.',
            key_id: 'test',
            order: { id: 'order-test', amount: 299900, currency: 'INR' },
          },
  }));
  await h.api.getSubscriptionPlans();
  await h.api.createSubscriptionOrder(2);
  assert.equal(h.requests[0].url, '/api/jobpilot/subscription/plans/?status=active');
  assert.equal(h.requests[0].token, null);
  assert.deepEqual(h.requests[1].body, { plan_id: 2 });
  assert.equal(typeof h.requests[1].body.plan_id, 'number');
});

test('plan rupees and checkout paise display the same amount without a 100x pricing error', () => {
  const h = harness(() => ({ body: {} }));
  assert.equal(h.billing.formatPlanPrice(2999), '₹2,999');
  assert.equal(h.billing.formatMoney(299900), '₹2,999');
  assert.equal(h.store.formatLimit(null), 'Unlimited');
});

test('multiple confirmed jobs are POSTed sequentially, one job per request, with server usage', async () => {
  let count = 3;
  const h = harness((req) =>
    req.method === 'GET'
      ? { body: { applied: {}, applied_count: 0 } }
      : { body: { applied: {}, usage: usage(--count) } }
  );
  await h.sync([submitted('1'), submitted('2'), submitted('3')]);
  assert.deepEqual(
    h.requests
      .filter((req) => req.method === 'POST')
      .map((req) => req.body.jobs.map((job) => job.job_id)),
    [['1'], ['2'], ['3']]
  );
  assert.deepEqual(
    h.events.map((event) => event.usage.can_apply),
    [2, 1, 0]
  );
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 0);
});

test('server allowance zero after a save stops the next POST and retains the unsaved record', async () => {
  const h = harness((req) =>
    req.method === 'GET' ? { body: { applied: {} } } : { body: { applied: {}, usage: usage(0) } }
  );
  await assert.rejects(
    h.sync([submitted('1'), submitted('2')]),
    (error) => error.status === 429 && error.usage.can_apply === 0
  );
  assert.equal(h.requests.filter((req) => req.method === 'POST').length, 1);
  const pending = JSON.parse(h.storage.get('jobbuddy_pending_applied_jobs:1'));
  assert.deepEqual(
    pending.map((job) => job.job_id),
    ['2']
  );
  await assert.rejects(h.sync([]), (error) => error.status === 429);
  assert.equal(
    h.requests.filter((req) => req.method === 'POST').length,
    1,
    'Do not hammer API until reset'
  );
});

test('429 preserves error and usage, saves nothing, and resumes after a fresh positive allowance', async () => {
  let blocked = true;
  const zero = usage(0);
  const h = harness((req) =>
    req.method === 'GET'
      ? { body: { applied: {} } }
      : blocked
        ? {
            status: 429,
            body: { error: 'You have reached the application limit of your plan.', usage: zero },
          }
        : { body: { applied: {}, usage: usage(17, true) } }
  );
  await assert.rejects(
    h.sync([submitted('1')]),
    (error) =>
      error.status === 429 &&
      error.message === 'You have reached the application limit of your plan.' &&
      error.usage.can_apply === 0
  );
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 0);
  assert(h.storage.get('jobbuddy_pending_applied_jobs:1'));
  blocked = false;
  await h.sync([], undefined, usage(18, true));
  assert.equal(h.store.getSubscriptionSnapshot().status, 'active');
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 17);
  assert.equal(h.storage.get('jobbuddy_pending_applied_jobs:1'), undefined);
});

test('matching 429 updates usage as well as surfacing the exact backend error', async () => {
  const h = harness(() => ({
    status: 429,
    body: {
      error: 'Your plan allows 1 more application(s) right now, but 2 were sent.',
      usage: usage(1),
    },
  }));
  await assert.rejects(
    h.api.matchJobs([{ job_id: '1' }, { job_id: '2' }]),
    (error) => error.status === 429 && error.usage.can_apply === 1
  );
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 1);
});

test('a late profile response cannot overwrite newer usage from a successful save', async () => {
  let resolve;
  const gate = new Promise((done) => (resolve = done));
  const h = harness(async () => {
    await gate;
    return { body: { user: { id: 1 }, has_subscription: false, subscription: usage(1) } };
  });
  const request = h.store.refreshSubscription();
  h.store.updateSubscriptionUsage(usage(0));
  resolve();
  await request;
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 0);
});

test('unlimited stays null and a failed profile fetch never becomes unlimited', async () => {
  let fail = false;
  const h = harness(() =>
    fail
      ? { status: 503, body: { error: 'Profile unavailable.' } }
      : { body: { user: { id: 1 }, has_subscription: true, subscription: usage(null, true) } }
  );
  await h.store.refreshSubscription();
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, null);
  fail = true;
  const result = await h.store.refreshSubscription();
  assert.equal(result.status, 'unknown');
  assert.equal(result.error, 'Profile unavailable.');
});

test('a paid plan that expired is replaced with Free using profile response', async () => {
  let paid = true;
  const h = harness(() => ({
    body: { user: { id: 1 }, has_subscription: paid, subscription: usage(paid ? 18 : 1, paid) },
  }));
  await h.store.refreshSubscription();
  assert.equal(h.store.getSubscriptionSnapshot().status, 'active');
  paid = false;
  await h.store.refreshSubscription();
  assert.equal(h.store.getSubscriptionSnapshot().status, 'free');
});

test('Razorpay receives returned order amount unchanged and verifies payment once', async () => {
  const h = harness((req) => ({
    body: {
      message: 'Subscribed.',
      subscription: {
        plan_name: 'Starter',
        credits: 750,
        order_id: req.body.razorpay_order_id,
        payment_id: req.body.razorpay_payment_id,
        created_at: '2026-10-09T10:00:00Z',
      },
    },
  }));
  let options;
  h.window.Razorpay = class {
    constructor(value) {
      options = value;
    }
    on() {}
    open() {
      options.handler({
        razorpay_order_id: 'order-test',
        razorpay_payment_id: 'payment-test',
        razorpay_signature: 'signature-test',
      });
    }
  };
  await h.billing.payWithRazorpay({
    keyId: 'rzp_test',
    order: { id: 'order-test', amount: 299900, currency: 'INR' },
    description: 'Starter',
  });
  assert.equal(options.amount, 299900);
  assert.equal(options.key, 'rzp_test');
  assert.equal(options.order_id, 'order-test');
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].url, '/api/jobpilot/subscription/subscribe/');
  assert.deepEqual(h.requests[0].body, {
    razorpay_order_id: 'order-test',
    razorpay_payment_id: 'payment-test',
    razorpay_signature: 'signature-test',
  });
});

test('selected billing plan survives login and external redirect values are ignored', () => {
  const h = harness(() => ({ body: {} }));
  h.window.location.search = '?next=' + encodeURIComponent('/billing?plan_id=3');
  assert.equal(h.auth.postAuthDestination(), '/billing?plan_id=3');
  for (const target of [
    'https://evil.example/',
    '//evil.example/',
    '/billing/../../evil',
    '/dashboard',
  ]) {
    h.window.location.search = '?next=' + encodeURIComponent(target);
    assert.equal(h.auth.postAuthDestination(), '/dashboard');
  }
});

test('save response replaces allowance exactly; the client never subtracts locally', async () => {
  const h = harness((req) =>
    req.method === 'GET'
      ? { body: { applied: {} } }
      : { body: { applied: {}, usage: usage(18, true) } }
  );
  h.store.updateSubscriptionUsage(usage(25, true));
  await h.sync([submitted('1')]);
  assert.equal(h.store.getSubscriptionSnapshot().usage.can_apply, 18);
});
