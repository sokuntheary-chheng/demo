// Queues many analyses at once against a running API and measures how the worker copes.
// Needs the dev mail transport (accounts are confirmed through the dev inbox) and a database with data loaded.
// Do not point it at a shared or hosted database. It creates users named it-load-<time>-<n>@where2open.test.
//   API_URL=http://localhost:4100 USERS=8 DISTRICT="Daun Penh" node scripts/load-runs.mjs
const API = (process.env.API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
const USERS = Number(process.env.USERS ?? 8);
const DISTRICT = process.env.DISTRICT ?? 'Daun Penh';
const TIMEOUT_S = Number(process.env.TIMEOUT_S ?? 600);
const PASSWORD = 'load-password-123';
const stamp = Date.now();

async function call(path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

async function signUp(n) {
  const email = `it-load-${stamp}-${n}@where2open.test`;
  const registered = await call('/auth/register', { method: 'POST', body: { fullName: `Load ${n}`, email, password: PASSWORD, acceptTerms: true } });
  if (registered.status !== 202) throw new Error(`register answered ${registered.status}`);
  const inbox = await call(`/dev/inbox?email=${encodeURIComponent(email)}`);
  const token = new URL(inbox.body.items[0].link).searchParams.get('token');
  await call('/auth/verify-email', { method: 'POST', body: { token } });
  const login = await call('/auth/login', { method: 'POST', body: { email, password: PASSWORD } });
  if (login.status !== 200) throw new Error(`login answered ${login.status}`);
  return login.headers.get('set-cookie').split(';')[0];
}

const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] : 0;
};

const areas = (await call('/areas')).body;
const districtId = areas.districts.find((d) => d.name === DISTRICT)?.id;
if (!districtId) throw new Error(`district "${DISTRICT}" not found`);

console.log(`Signing up ${USERS} users against ${API} ...`);
const cookies = await Promise.all(Array.from({ length: USERS }, (_, n) => signUp(n)));

const started = Date.now();
const runs = [];
for (const [n, cookie] of cookies.entries()) {
  const created = await call('/analysis-runs', { method: 'POST', cookie, body: { name: `Load run ${n}`, businessTypeId: 'specialty-cafe' } });
  const id = created.body.id;
  await call(`/analysis-runs/${id}`, {
    method: 'PATCH',
    cookie,
    body: { step: 6, inputs: { targetCustomers: ['students'], area: { city: 'phnom-penh', districtId }, preferences: { radiusM: 1000 } } },
  });
  runs.push({ id, cookie, n });
}
const queuedAt = Date.now();
const accepted = await Promise.all(runs.map((r) => call(`/analysis-runs/${r.id}/generate`, { method: 'POST', cookie: r.cookie })));
const refused = accepted.filter((a) => a.status !== 202).length;

const state = new Map(runs.map((r) => [r.id, { status: 'queued', firstRunning: null, doneAt: null }]));
let maxRunning = 0;
while (Date.now() - queuedAt < TIMEOUT_S * 1000) {
  let running = 0;
  let open = 0;
  for (const r of runs) {
    const s = state.get(r.id);
    if (s.doneAt) continue;
    const view = (await call(`/analysis-runs/${r.id}`, { cookie: r.cookie })).body;
    s.status = view.status;
    if (view.status === 'running') {
      running++;
      s.firstRunning ??= Date.now();
    }
    if (['done', 'failed', 'cancelled'].includes(view.status)) s.doneAt = Date.now();
    else open++;
  }
  maxRunning = Math.max(maxRunning, running);
  if (open === 0) break;
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

const finished = [...state.values()].filter((s) => s.doneAt);
const done = [...state.values()].filter((s) => s.status === 'done');
const failed = [...state.values()].filter((s) => s.status === 'failed').length;
const total = finished.map((s) => (s.doneAt - queuedAt) / 1000);
const execution = finished.filter((s) => s.firstRunning).map((s) => (s.doneAt - s.firstRunning) / 1000);
const stuck = runs.length - finished.length;
console.log(`
Queued ${runs.length} analyses (${refused} refused at submit) in ${((queuedAt - started) / 1000).toFixed(1)} s of setup.
Done ${done.length}, failed ${failed}, still open after ${TIMEOUT_S} s: ${stuck}.
Most analyses running at once: ${maxRunning}.
Time from submit to finish: median ${percentile(total, 50).toFixed(1)} s, p95 ${percentile(total, 95).toFixed(1)} s, longest ${Math.max(0, ...total).toFixed(1)} s.
Time spent running: median ${percentile(execution, 50).toFixed(1)} s, p95 ${percentile(execution, 95).toFixed(1)} s.
Throughput: ${(done.length / Math.max(1, (Date.now() - queuedAt) / 60000)).toFixed(1)} analyses per minute.
Clean up the test users with the e2e cleanup SQL (emails starting it-).`);
process.exit(refused || failed || stuck ? 1 : 0);
