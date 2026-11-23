const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const normalize = (value) => JSON.parse(JSON.stringify(value));
const job = (id, status = 'submitted') => ({
  job_id: id,
  title: 'Engineer',
  company: 'Test company',
  location: 'Remote',
  url: `https://www.linkedin.com/jobs/view/${id}/`,
  application_status: status,
  match: { score: 87 },
});

function harness({
  storage = new Map(),
  getStatus = 404,
  postStatus = 201,
  existing = {},
  onFetch,
} = {}) {
  if (!storage.has('jobbuddy_token')) storage.set('jobbuddy_token', 'token-A');
  if (!storage.has('jobbuddy_session')) storage.set('jobbuddy_session', JSON.stringify({ id: 1 }));
  const requests = [],
    events = [],
    redirects = [];
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  const settings = { getStatus, postStatus, existing };
  const window = {
    localStorage,
    dispatchEvent: (event) => events.push(event.type),
    location: { pathname: '/dashboard', replace: (url) => redirects.push(url) },
  };
  const context = vm.createContext({
    window,
    Headers,
    Response,
    FormData,
    Event,
    console,
    process: { env: {} },
    fetch: async (url, options) => {
      const req = {
        url,
        method: options.method,
        token: options.headers.get('Authorization'),
        body: options.body ? JSON.parse(options.body) : null,
      };
      requests.push(req);
      if (onFetch) await onFetch(req);
      const status = options.method === 'GET' ? settings.getStatus : settings.postStatus;
      if (status >= 400)
        return new Response(
          JSON.stringify({
            error: status === 404 ? 'Applied jobs data not found.' : 'Temporary API failure.',
          }),
          { status }
        );
      const applied = { ...settings.existing };
      for (const record of req.body?.jobs ?? []) applied[record.job_id] = record;
      return new Response(
        JSON.stringify({ user_id: 1, applied, applied_count: Object.keys(applied).length }),
        { status }
      );
    },
  });
  const modules = {};
  function load(relative) {
    const filename = path.join(root, 'src/lib', `${relative}.ts`);
    const source = fs.readFileSync(filename, 'utf8');
    const code = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const exports = {};
    vm.runInContext(`(function(exports, require) {${code}\n})`, context)(exports, (name) => {
      if (name === './auth')
        return { getSession: () => JSON.parse(storage.get('jobbuddy_session') || 'null') };
      if (name === './api') return modules.api;
      throw new Error(`Unexpected import ${name}`);
    });
    modules[relative] = exports;
    return exports;
  }
  const api = load('api'),
    sync = load('appliedJobsSync');
  return {
    api,
    sync: sync.syncSubmittedJobs,
    requests,
    events,
    redirects,
    storage,
    settings,
    context,
  };
}

test('first GET 404 no longer blocks POST; only confirmed submissions are saved with Bearer auth', async () => {
  const h = harness();
  await h.sync([job('1'), job('2', 'error'), job('3', 'submitting')]);
  assert.deepEqual(
    h.requests.map((r) => [r.method, r.url, r.token]),
    [
      ['GET', '/api/jobpilot/jobs/applied/', 'Bearer token-A'],
      ['POST', '/api/jobpilot/jobs/applied/', 'Bearer token-A'],
    ]
  );
  const record = h.requests[1].body.jobs[0];
  assert.equal(h.requests[1].body.jobs.length, 1);
  assert.equal(record.job_id, '1');
  assert.equal(record.applied_status, true);
  assert.equal(record.match_score, 87);
  assert(!Number.isNaN(Date.parse(record.applied_at)));
  assert.deepEqual(h.events, ['jobbuddy:applied-jobs-updated']);
  assert.equal(h.storage.has('jobbuddy_pending_applied_jobs:1'), false);
  await h.sync([job('1')]);
  assert.equal(h.requests.length, 2, 'Already saved job must not repost');
});

test('retry after GET server failure preserves the queue and original timestamp', async () => {
  const h = harness({ getStatus: 503 });
  await assert.rejects(h.sync([job('1')]), /Temporary API failure/);
  assert.equal(h.requests.filter((r) => r.method === 'POST').length, 0);
  const pending = JSON.parse(h.storage.get('jobbuddy_pending_applied_jobs:1'))[0];
  h.settings.getStatus = 404;
  await h.sync([]);
  assert.deepEqual(h.requests.at(-1).body.jobs[0], pending);
});

test('failed POST is retried after reload even when collected jobs were cleared', async () => {
  const h = harness({ postStatus: 503 });
  await assert.rejects(h.sync([job('1')]), /Temporary API failure/);
  const original = h.requests.at(-1).body.jobs[0];
  const reload = harness({ storage: h.storage });
  await reload.sync([]);
  assert.deepEqual(reload.requests.at(-1).body.jobs[0], original);
  assert.equal(reload.storage.has('jobbuddy_pending_applied_jobs:1'), false);
});

test('existing applied dates are preserved; a not-applied record can become applied', async () => {
  const h = harness({
    getStatus: 200,
    existing: {
      1: { job_id: '1', applied_status: true, applied_at: '2025-01-01T00:00:00Z' },
      2: { job_id: '2', applied_status: false },
    },
  });
  await h.sync([job('1'), job('2')]);
  assert.deepEqual(
    h.requests[1].body.jobs.map((j) => j.job_id),
    ['2']
  );
});

test('success in applicationState alone is saved, retaining collection match and submission time', async () => {
  const h = harness();
  await h.sync([job('1', 'opening')], {
    status: 'submitted',
    job: job('1'),
    updatedAt: '2026-10-08T11:30:00.000Z',
  });
  assert.equal(h.requests[1].body.jobs[0].applied_at, '2026-10-08T11:30:00.000Z');
  assert.equal(h.requests[1].body.jobs[0].match_score, 87);
});

test('new submissions arriving during a POST are queued without overlapping or duplicate requests', async () => {
  let release, started;
  const posting = new Promise((resolve) => {
    started = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let blocked = false,
    activePosts = 0,
    maxActive = 0;
  const h = harness({
    onFetch: async (req) => {
      if (req.method === 'POST') {
        activePosts++;
        maxActive = Math.max(maxActive, activePosts);
        if (!blocked) {
          blocked = true;
          started();
          await gate;
        }
        activePosts--;
      }
    },
  });
  const first = h.sync([job('1')]);
  await posting;
  const second = h.sync([job('1'), job('2')]);
  assert.equal(first, second);
  release();
  await Promise.all([first, second]);
  assert.equal(maxActive, 1);
  assert.deepEqual(
    h.requests.filter((r) => r.method === 'POST').map((r) => r.body.jobs.map((j) => j.job_id)),
    [['1'], ['2']]
  );
});

test('account cache is reset on login change and pending queues stay scoped to their user', async () => {
  const h = harness();
  await h.sync([job('1')]);
  h.storage.set('jobbuddy_token', 'token-B');
  h.storage.set('jobbuddy_session', JSON.stringify({ id: 2 }));
  await h.sync([job('1')]);
  assert.equal(h.requests.filter((r) => r.method === 'POST').length, 2);
  assert.equal(h.requests.at(-1).token, 'Bearer token-B');
});

test('changing account during GET cannot post the old queue using the new token', async () => {
  let h;
  h = harness({
    onFetch: async (req) => {
      if (req.method === 'GET') {
        h.storage.set('jobbuddy_token', 'token-B');
        h.storage.set('jobbuddy_session', JSON.stringify({ id: 2 }));
      }
    },
  });
  await h.sync([job('1')]);
  assert.equal(h.requests.filter((r) => r.method === 'POST').length, 0);
  assert(h.storage.has('jobbuddy_pending_applied_jobs:1'));
});

test('401 is not treated as empty; session expires and no POST is attempted', async () => {
  const h = harness({ getStatus: 401 });
  await assert.rejects(h.sync([job('1')]), /session has expired/);
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.redirects, ['/login']);
  assert.equal(h.storage.has('jobbuddy_token'), false);
});

test('backend fallback is jobbuddy and the proxy forwards POST method, payload and auth unchanged', async () => {
  const h = harness();
  assert.equal(h.api.JOBPILOT_API_BASE_URL, 'http://20.244.10.52:9090/ehatech/jobbuddy');
  const { NextRequest, NextResponse } = require('next/server');
  const calls = [];
  const context = vm.createContext({
    Headers,
    URL,
    console,
    fetch: async (url, options) => {
      calls.push({
        url,
        method: options.method,
        auth: options.headers.get('authorization'),
        body: JSON.parse(Buffer.from(options.body).toString()),
      });
      return new Response(
        JSON.stringify({ applied: { 1: { job_id: '1', applied_status: true } }, applied_count: 1 }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });
  const source = fs.readFileSync(
    path.join(root, 'src/app/api/jobpilot/[...path]/route.ts'),
    'utf8'
  );
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInContext(`(function(exports, require) {${code}\n})`, context)(exports, (name) =>
    name === 'next/server' ? { NextRequest, NextResponse } : h.api
  );
  const payload = { jobs: [{ job_id: '1', applied_status: true }] };
  const request = new NextRequest('http://localhost:4028/api/jobpilot/jobs/applied', {
    method: 'POST',
    headers: { Authorization: 'Bearer test-only', 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const response = await exports.POST(request);
  assert.equal(response.status, 201);
  assert.deepEqual(calls[0], {
    url: 'http://20.244.10.52:9090/ehatech/jobbuddy/jobs/applied/',
    method: 'POST',
    auth: 'Bearer test-only',
    body: payload,
  });
});
