// Load test of the public demo pool (D-56) against a running API with DEMO_MODE=true and a provisioned pool.
// Each visitor signs in with POST /auth/demo (no password), runs analyses one after another, and signs out.
// With WAVES > 1 the same accounts are handed to a second group, which proves the previous group's data is gone.
// Never point it at a shared or hosted database you care about: it fills the pool accounts with analyses.
//   API_URL=http://localhost:4100 VISITORS=10 RUNS_PER_VISITOR=2 WAVES=2 POOL=6 node scripts/load-demo.mjs
// RUNS_PER_VISITOR=11 checks the cap: the 11th analysis of every visitor must be refused with quota_exceeded.
const API = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
const VISITORS = Number(process.env.VISITORS ?? 10);
const RUNS = Number(process.env.RUNS_PER_VISITOR ?? 2);
const WAVES = Number(process.env.WAVES ?? 1);
const POOL = process.env.POOL ? Number(process.env.POOL) : null;
const DISTRICT = process.env.DISTRICT ?? 'Daun Penh';
const TIMEOUT_S = Number(process.env.TIMEOUT_S ?? 900);
const CAP = Number(process.env.CAP ?? 10);

async function call(path, { method = 'GET', body, cookie } = {}) {
  const started = performance.now();
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { status: res.status, headers: res.headers, body: parsed, ms: performance.now() - started };
}

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] : 0;
};
const fmt = (n) => n.toFixed(n < 10 ? 2 : 1);

const features = await call('/features');
if (features.status !== 200 || features.body?.demo !== true) {
  throw new Error('The API does not have DEMO_MODE=true. Start it with DEMO_MODE=true and a provisioned pool.');
}
const areas = (await call('/areas')).body;
const districtId = areas.districts.find((d) => d.name === DISTRICT)?.id;
if (!districtId) throw new Error(`district "${DISTRICT}" not found`);

const health = [];
let monitoring = true;
const monitor = (async () => {
  while (monitoring) {
    health.push((await call('/health')).ms);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
})();

const stats = {
  signIn: [],
  busy: 0,
  signInOther: 0,
  dirty: 0,
  quotaWrong: 0,
  accepted: 0,
  refused: {},
  done: 0,
  failed: 0,
  stuck: 0,
  total: [],
  exec: [],
};

async function visitor(wave, n) {
  const login = await call('/auth/demo', { method: 'POST' });
  stats.signIn.push(login.ms);
  if (login.status === 503) {
    stats.busy++;
    return;
  }
  if (login.status !== 200) {
    stats.signInOther++;
    return;
  }
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const existing = (await call('/analysis-runs', { cookie })).body;
  const items = Array.isArray(existing) ? existing : (existing?.items ?? []);
  if (items.length > 0) stats.dirty++;
  const sub = (await call('/me/subscription', { cookie })).body;
  if (sub?.usage?.quota !== CAP || sub?.usage?.used !== 0) stats.quotaWrong++;

  for (let r = 0; r < RUNS; r++) {
    const created = await call('/analysis-runs', { method: 'POST', cookie, body: { name: `Wave ${wave} visitor ${n} run ${r}`, businessTypeId: 'specialty-cafe' } });
    if (created.status !== 201 && created.status !== 200) {
      stats.refused[`create_${created.status}`] = (stats.refused[`create_${created.status}`] ?? 0) + 1;
      break;
    }
    const id = created.body.id;
    await call(`/analysis-runs/${id}`, {
      method: 'PATCH',
      cookie,
      body: { step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId }, preferences: { radiusM: 1000 } } },
    });
    const queuedAt = Date.now();
    const generated = await call(`/analysis-runs/${id}/generate`, { method: 'POST', cookie });
    if (generated.status !== 202) {
      const code = generated.body?.error?.code ?? generated.status;
      stats.refused[code] = (stats.refused[code] ?? 0) + 1;
      continue;
    }
    stats.accepted++;
    let firstRunning = null;
    let finished = false;
    while (Date.now() - queuedAt < TIMEOUT_S * 1000) {
      const view = (await call(`/analysis-runs/${id}`, { cookie })).body;
      if (view.status === 'running') firstRunning ??= Date.now();
      if (['done', 'failed', 'cancelled'].includes(view.status)) {
        finished = true;
        if (view.status === 'done') stats.done++;
        else stats.failed++;
        stats.total.push((Date.now() - queuedAt) / 1000);
        if (firstRunning) stats.exec.push((Date.now() - firstRunning) / 1000);
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    if (!finished) stats.stuck++;
  }
  await call('/auth/logout', { method: 'POST', cookie });
}

const began = Date.now();
for (let wave = 1; wave <= WAVES; wave++) {
  console.log(`Wave ${wave}: ${VISITORS} visitors sign in at once against ${API} ...`);
  await Promise.all(Array.from({ length: VISITORS }, (_, n) => visitor(wave, n)));
}
monitoring = false;
await monitor;

const minutes = Math.max(1, (Date.now() - began) / 60000);
const expectedBusy = POOL === null ? null : Math.max(0, VISITORS - POOL) * WAVES;
const expectedRefused = RUNS > CAP ? (RUNS - CAP) * (VISITORS * WAVES - stats.busy - stats.signInOther) : 0;
const refusedTotal = Object.values(stats.refused).reduce((a, b) => a + b, 0);
console.log(`
Sign-in (POST /auth/demo): median ${fmt(percentile(stats.signIn, 50))} ms, p95 ${fmt(percentile(stats.signIn, 95))} ms.
Answered "all accounts busy": ${stats.busy}${expectedBusy === null ? '' : ` (expected about ${expectedBusy} with a pool of ${POOL})`}. Other sign-in failures: ${stats.signInOther}.
Accounts handed out with old data still in them: ${stats.dirty} (must be 0). Accounts without a clean quota of ${CAP}: ${stats.quotaWrong} (must be 0).
Analyses accepted ${stats.accepted}, done ${stats.done}, failed ${stats.failed}, still open after ${TIMEOUT_S} s: ${stats.stuck}.
Refused at submit: ${refusedTotal} ${JSON.stringify(stats.refused)}${RUNS > CAP ? ` (expected ${expectedRefused} quota_exceeded)` : ''}.
Time from submit to finish: median ${fmt(percentile(stats.total, 50))} s, p95 ${fmt(percentile(stats.total, 95))} s, longest ${fmt(Math.max(0, ...stats.total))} s.
Time spent running: median ${fmt(percentile(stats.exec, 50))} s, p95 ${fmt(percentile(stats.exec, 95))} s.
Throughput: ${(stats.done / minutes).toFixed(1)} analyses per minute.
GET /health while loaded (${health.length} probes): median ${fmt(percentile(health, 50))} ms, p95 ${fmt(percentile(health, 95))} ms, worst ${fmt(Math.max(0, ...health))} ms.
Clean up the test pool with: DATABASE_URL=... pnpm --filter @where2open/api demo:pool -- --remove --yes --domain <the pool domain>`);

const quotaOk = RUNS <= CAP || stats.refused.quota_exceeded === expectedRefused;
const failed = stats.failed || stats.stuck || stats.dirty || stats.quotaWrong || stats.signInOther || !quotaOk;
process.exit(failed ? 1 : 0);
