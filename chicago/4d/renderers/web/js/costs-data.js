/**
 * Console phase 3 (owner, 2026-11-30), the data behind Cost and keys (js/console-costs.js):
 * the cloud starter's admin calls (tools/stream/starter/admin.mjs), the key and tool register
 * (Firestore register/<id>) and the month's hand-entered bills (Firestore costs/<YYYY-MM>), and the
 * invented rows `?demo` draws. No page in here, so tools/test_console_costs.mjs tests it.
 *
 * The register holds names, places and dates only. Nothing here reads, keeps or shows a key's
 * value: the rules (docs/SIGN-IN.md) refuse any field not in its list, and looksSecret() refuses
 * text that looks like a key before it is sent.
 */

const API = 'https://firestore.googleapis.com/v1';
const DAY = 86400000;
const root = (projectId) => `projects/${projectId}/databases/(default)/documents`;
const emailId = (e) => String(e ?? '').trim().toLowerCase();

// ---- the register: names and dates, never a value ----------------------------------------
/** Each register field and its longest length (the rules hold the same). */
export const KEY_LIMITS = Object.freeze({ name: 80, kind: 40, where: 160, rotatedBy: 120, lastRotated: 10, expires: 10, note: 200 });
export const KEY_FIELDS = Object.freeze([...Object.keys(KEY_LIMITS), 'by', 'at']);
/** A month (YYYY-MM) or a day (YYYY-MM-DD), or nothing. */
export const DATE_RE = /^(\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
/** The days before an expiry that the console starts saying so. */
export const SOON_DAYS = 60;

/**
 * Text that looks like a key, token or private key, with why; '' when it does not. The same
 * long-run test is in the rules (docs/SIGN-IN.md, plainWords), so a value cannot be stored even
 * by a page that skips this.
 */
export function looksSecret(text) {
  const t = String(text ?? '');
  if (/-----BEGIN/.test(t) || /"private_key"/.test(t)) return 'a private key';
  if (/AIza[0-9A-Za-z_-]{20,}/.test(t)) return 'a Google key';
  if (/\bsk[-_][A-Za-z0-9_-]{16,}/.test(t)) return 'an API key (sk-…)';
  if (/\bre_[A-Za-z0-9_]{16,}/.test(t)) return 'a Resend key (re_…)';
  if (/\b(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{16,}/.test(t)) return 'a GitHub token';
  if (/\bAKIA[0-9A-Z]{12,}/.test(t)) return 'an AWS key';
  if (/\bxox[abposr]-[A-Za-z0-9-]{10,}/.test(t)) return 'a Slack token';
  if (/[A-Za-z0-9+/=_]{32,}/.test(t)) return 'a long run of letters and digits';
  if (/[0-9a-fA-F]{24,}/.test(t.replace(/[-:]/g, ''))) return 'a long hex string';
  return '';
}

/** A register row from a form: trimmed, held to its lengths, dates checked, refused if any text
 * looks like a secret. → { ok, key, why } */
export function cleanKey(input = {}) {
  const key = {};
  for (const [f, max] of Object.entries(KEY_LIMITS)) key[f] = String(input[f] ?? '').replace(/\s+/g, ' ').trim();
  const long = Object.entries(KEY_LIMITS).filter(([f, max]) => key[f].length > max).map(([f]) => f);
  if (!key.name) return { ok: false, key, why: 'Give it a name.' };
  if (long.length) return { ok: false, key, why: `Too long: ${long.join(', ')}.` };
  for (const f of ['lastRotated', 'expires']) if (!DATE_RE.test(key[f])) return { ok: false, key, why: `${f === 'expires' ? 'Expires' : 'Last rotated'} is a month (2028-11) or a day (2028-11-30).` };
  for (const f of Object.keys(KEY_LIMITS)) {
    const s = looksSecret(input[f]);
    if (s) return { ok: false, key, why: `That looks like ${s}. The register keeps names and dates only: never paste a key’s value here.` };
  }
  return { ok: true, key, why: '' };
}
/** The register row's document id, from its name: the same name is the same row. */
export const keyId = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'key';

/** A date in the register as a moment: a month counts from its first day, so the console says
 * so early rather than late. */
export const dateOf = (s) => (DATE_RE.test(s || '') && s ? Date.parse(s.length === 7 ? `${s}-01T00:00:00Z` : `${s}T00:00:00Z`) : NaN);
/** → { state: 'none' | 'ok' | 'soon' | 'past', days } */
export function expiryState(expires, now = Date.now()) {
  const t = dateOf(expires);
  if (!Number.isFinite(t)) return { state: 'none', days: null };
  const days = Math.floor((t - now) / DAY);
  return { state: t <= now ? 'past' : days <= SOON_DAYS ? 'soon' : 'ok', days };
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2028-11 → Nov 2028; 2028-11-30 → Nov 30, 2028; '' → ''. */
export function dateWords(s) {
  if (!s || !DATE_RE.test(s)) return '';
  const [y, m, d] = s.split('-');
  return d ? `${MONTHS[Number(m) - 1]} ${Number(d)}, ${y}` : `${MONTHS[Number(m) - 1]} ${y}`;
}
export function expiryWords(expires, now = Date.now()) {
  const { state, days } = expiryState(expires, now);
  if (state === 'none') return 'No expiry recorded';
  if (state === 'past') return `Expired ${dateWords(expires)}`;
  if (state === 'soon') return days <= 1 ? 'Expires within a day' : `Expires in ${days} days`;
  return `Expires ${dateWords(expires)}`;
}

/** The project's keys and accounts, by name (the owner, 2026-11-30). "Load the starting list"
 * writes these; dates the owner did not give are left blank for him to fill in. */
export const STARTING_KEYS = Object.freeze([
  { name: 'FIREBASE_SERVICE_ACCOUNT', kind: 'GitHub secret', where: 'GitHub, kevinrhaas/chicago › Settings › Secrets', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'A Firebase service-account key; publishes the Firestore rules (chicago-4d-firestore-rules.yml).' },
  { name: 'Microsoft sign-in client secret', kind: 'Azure app secret', where: 'Azure portal › App registrations › 4D Chicago; pasted into Firebase › Microsoft', rotatedBy: 'The owner', lastRotated: '', expires: '2028-11', note: 'Renew before it expires or Microsoft sign-in stops (docs/SIGN-IN.md § Microsoft).' },
  { name: 'stream-deploy service account key', kind: 'Google Cloud key', where: 'Google Cloud, project chicago-stream › IAM › Service accounts', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'Deploys the cloud play starter.' },
  { name: 'FAL_KEY', kind: 'GitHub secret', where: 'GitHub, kevinrhaas/chicago › Settings › Secrets', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'fal, for the music (chicago-4d-music.yml).' },
  { name: 'ELEVENLABS_API_KEY', kind: 'GitHub secret', where: 'GitHub, kevinrhaas/chicago › Settings › Secrets', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'ElevenLabs, for the narration voices (chicago-4d-narration.yml).' },
  { name: 'RESEND_API_KEY', kind: 'Firebase secret', where: 'Firebase project chicago-61643 › functions secrets', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'Resend, for the site’s email (firebase/functions).' },
  { name: 'STEWARD_PAT', kind: 'GitHub secret', where: 'GitHub, kevinrhaas/chicago › Settings › Secrets', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'The steward’s GitHub token: laps, merges and the changelog fold.' },
  { name: 'GitHub token for Manager', kind: 'GitHub token', where: 'Manager’s vault (manager.polecat.live)', rotatedBy: 'The owner', lastRotated: '', expires: '', note: 'Manager’s Fleet Ops read the repositories with it.' },
]);

// ---- the month's hand-entered bills ------------------------------------------------------
/** The paid tools a month's bill lists by hand, beside the starter's cloud play. */
export const COST_LINES = Object.freeze([
  ['fal', 'Music (fal)'], ['elevenlabs', 'Voices (ElevenLabs)'], ['resend', 'Mail (Resend)'], ['hosting', 'Hosting'], ['other', 'Other'],
]);
export const COST_MAX = 10000;
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
/** → { ok, bill, why }: each line a number of dollars from 0 to 10,000, to the cent. */
export function cleanBill(input = {}) {
  const bill = {};
  for (const [k, label] of COST_LINES) {
    const raw = String(input[k] ?? '').replace(/[$,\s]/g, '');
    const x = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(x) || x < 0 || x > COST_MAX) return { ok: false, bill, why: `${label} is a number of dollars from 0 to ${COST_MAX.toLocaleString('en-US')}.` };
    bill[k] = Math.round(x * 100) / 100;
  }
  bill.note = String(input.note ?? '').replace(/\s+/g, ' ').trim();
  if (bill.note.length > 200) return { ok: false, bill, why: 'The note is 200 letters at most.' };
  const s = looksSecret(bill.note);
  if (s) return { ok: false, bill, why: `The note looks like ${s}. Never paste a key here.` };
  return { ok: true, bill, why: '' };
}
export const handTotal = (bill) => COST_LINES.reduce((a, [k]) => a + (Number(bill?.[k]) || 0), 0);

/** One row a month: the starter's cloud play beside the hand lines, and the total. Newest first.
 * A month whose ledger could not be read counts its cloud play as unknown, never as zero. */
export function monthRows({ ledgers = [], bills = [] } = {}) {
  const byMonth = new Map();
  const row = (month) => { if (!byMonth.has(month)) byMonth.set(month, { month, cloud: null, hours: null, sessions: null, stopped: false, bill: null }); return byMonth.get(month); };
  for (const l of ledgers) {
    const r = row(l.month);
    if (!l.unread) Object.assign(r, { cloud: l.dollars, hours: l.hours, sessions: l.sessions, stopped: !!l.stopped });
  }
  for (const b of bills) if (MONTH_RE.test(b.id || b.month || '')) row(b.id || b.month).bill = b;
  return [...byMonth.values()].map((r) => {
    const hand = r.bill ? handTotal(r.bill) : 0;
    return { ...r, hand: Math.round(hand * 100) / 100, total: Math.round(((r.cloud || 0) + hand) * 100) / 100 };
  }).sort((a, b) => b.month.localeCompare(a.month));
}
export const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);
export function lastMonths(n = 6, now = new Date()) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
  return out;
}
export const monthWords = (m) => (MONTH_RE.test(m || '') ? `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` : m || '');

// ---- what needs the owner (the Overview's list) ------------------------------------------
/** → [[tone, text]] for keys past or near their expiry, soonest first. */
export function keyAlerts(keys = [], now = Date.now()) {
  return keys.map((k) => ({ k, e: expiryState(k.expires, now) })).filter(({ e }) => e.state === 'past' || e.state === 'soon')
    .sort((a, b) => a.e.days - b.e.days)
    .map(({ k, e }) => (e.state === 'past' ? ['bad', `${k.name} expired (${dateWords(k.expires)}).`] : ['warn', `${k.name} expires in ${e.days} day${e.days === 1 ? '' : 's'}.`]));
}

// ---- sign-in -----------------------------------------------------------------------------
export const PROVIDER_WORDS = Object.freeze({ google: 'Google', microsoft: 'Microsoft', password: 'Email and password', email: 'Email only' });
/** The ways in, the domains Firebase must keep authorized, and the people who came in by each
 * (the visitor list: one row a person who has entered a year). */
export function signInSummary(config = {}, visitors = null) {
  const providers = (config.providers || []).map((p) => ({ key: p, label: PROVIDER_WORDS[p] || p }));
  const hosts = [...(config.hosts || []), config.firebase?.authDomain].filter(Boolean);
  if (!visitors) return { providers, hosts, byMethod: null, emailOnly: null, total: null };
  const counts = new Map();
  for (const v of visitors) counts.set(v.method || 'unknown', (counts.get(v.method || 'unknown') || 0) + 1);
  const byMethod = [...counts].sort((a, b) => b[1] - a[1]);
  return { providers, hosts, byMethod, emailOnly: counts.get('email') || 0, total: visitors.length };
}

// ---- Firestore: register/<id> and costs/<YYYY-MM>, admins only --------------------------------
const S = (v) => ({ stringValue: String(v ?? '') });
const N = (v) => ({ doubleValue: Number(v) || 0 });
const serverTime = (field) => ({ fieldPath: field, setToServerValue: 'REQUEST_TIME' });
function plainValue(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('booleanValue' in v) return v.booleanValue;
  return null;
}
export const plain = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, plainValue(v)]));

/** The write for one register row: exactly KEY_FIELDS, the time the server's own. */
export function keyWrite(r, { id, key, by }) {
  return {
    update: { name: `${r}/register/${id}`, fields: { ...Object.fromEntries(Object.keys(KEY_LIMITS).map((f) => [f, S(key[f])])), by: S(emailId(by)) } },
    updateTransforms: [serverTime('at')],
  };
}
export function billWrite(r, { month, bill, by }) {
  return {
    update: { name: `${r}/costs/${month}`, fields: { ...Object.fromEntries(COST_LINES.map(([k]) => [k, N(bill[k])])), note: S(bill.note), by: S(emailId(by)) } },
    updateTransforms: [serverTime('at')],
  };
}

function client({ projectId, account, fetchFn = globalThis.fetch?.bind(globalThis) }) {
  const r = root(projectId);
  const call = async (url, init = {}) => {
    let token;
    try { token = await account.idToken(); } catch { return { ok: false, why: 'not signed in' }; }
    let res;
    try { res = await fetchFn(url, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } }); } catch { return { ok: false, why: 'offline' }; }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!res.ok) return { ok: false, why: res.status === 403 ? 'denied' : res.status === 404 ? 'missing' : `failed (${res.status})`, status: res.status };
    return { ok: true, body };
  };
  return {
    root: r,
    commit: (writes) => call(`${API}/${r}:commit`, { method: 'POST', body: JSON.stringify({ writes }) }),
    list: async (collectionId, limit = 200) => {
      const q = await call(`${API}/${r}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId }], limit } }) });
      if (!q.ok) return q;
      return { ok: true, docs: (Array.isArray(q.body) ? q.body : []).map((row) => row.document).filter(Boolean)
        .map((d) => ({ ...plain(d.fields), id: decodeURIComponent(String(d.name).slice(String(d.name).lastIndexOf('/') + 1)) })) };
    },
  };
}
const fail = (r) => { throw Object.assign(new Error(r.why), { code: r.why === 'denied' ? 'denied' : '' }); };

/** The register, by name. Only the fields in its list are kept, whatever a row holds. */
export async function listKeys({ projectId, account, fetchFn }) {
  const r = await client({ projectId, account, fetchFn }).list('register');
  if (!r.ok) fail(r);
  return r.docs.map((d) => ({ id: d.id, ...Object.fromEntries(KEY_FIELDS.map((f) => [f, d[f] ?? ''])) })).sort((a, b) => a.name.localeCompare(b.name));
}
export async function saveKey({ projectId, account, fetchFn, id, input }) {
  const { ok, key, why } = cleanKey(input);
  if (!ok) return { ok: false, why };
  const c = client({ projectId, account, fetchFn });
  return c.commit([keyWrite(c.root, { id: id || keyId(key.name), key, by: account.email })]);
}
export async function deleteKey({ projectId, account, fetchFn, id }) {
  const c = client({ projectId, account, fetchFn });
  return c.commit([{ delete: `${c.root}/register/${id}` }]);
}
/** "Load the starting list": every name in STARTING_KEYS, in one commit, never over a row
 * already there (currentDocument exists: false). */
export async function saveStartingKeys({ projectId, account, fetchFn, have = [] }) {
  const c = client({ projectId, account, fetchFn });
  const taken = new Set(have.map((k) => k.id));
  const writes = STARTING_KEYS.filter((k) => !taken.has(keyId(k.name))).map((k) => ({ ...keyWrite(c.root, { id: keyId(k.name), key: k, by: account.email }), currentDocument: { exists: false } }));
  if (!writes.length) return { ok: true, added: 0 };
  const r = await c.commit(writes);
  return r.ok ? { ok: true, added: writes.length } : r;
}
export async function listBills({ projectId, account, fetchFn }) {
  const r = await client({ projectId, account, fetchFn }).list('costs', 60);
  if (!r.ok) fail(r);
  return r.docs.filter((d) => MONTH_RE.test(d.id));
}
export async function saveBill({ projectId, account, fetchFn, month, input }) {
  if (!MONTH_RE.test(month || '')) return { ok: false, why: 'Pick a month.' };
  const { ok, bill, why } = cleanBill(input);
  if (!ok) return { ok: false, why };
  const c = client({ projectId, account, fetchFn });
  return c.commit([billWrite(c.root, { month, bill, by: account.email })]);
}

// ---- the cloud starter's admin calls -----------------------------------------------------
/**
 * One call to the starter. → { ok, body } or { ok: false, why }, where why is 'older' (the
 * starter has not been redeployed with this call), 'denied' (not an admin there), 'offline' or
 * 'failed (status)'.
 */
export async function starter({ base, idToken, path, method = 'GET', body, fetchFn = globalThis.fetch?.bind(globalThis) }) {
  if (!base) return { ok: false, why: 'no starter' };
  let r;
  try {
    r = await fetchFn(`${base.replace(/\/$/, '')}${path}`, { method, headers: { Authorization: `Bearer ${idToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  } catch { return { ok: false, why: 'offline' }; }
  const out = await r.json().catch(() => null);
  if (r.status === 404 && out?.why === 'no such call') return { ok: false, why: 'older' };
  if (r.status === 403 || r.status === 401) return { ok: false, why: 'denied' };
  if (r.status !== 200 || !out?.ok) return { ok: false, why: out?.why || `failed (${r.status})` };
  return { ok: true, body: out };
}
export const adminMachines = (o) => starter({ ...o, path: '/admin/machines' });
export const stopAll = (o) => starter({ ...o, path: '/admin/stop-all', method: 'POST', body: {} });
export const stopOne = (o) => starter({ ...o, path: '/stop', method: 'POST', body: { name: o.name } });
export const adminLedgers = (o) => starter({ ...o, path: `/admin/ledgers?months=${Number(o.months) || 6}` });
export const getSettings = (o) => starter({ ...o, path: '/admin/settings' });
export const putSettings = (o) => starter({ ...o, path: '/admin/settings', method: 'POST', body: { settings: o.settings, confirmBudget: o.confirmBudget === true } });

/** The starter's ranges, as admin.mjs holds them (the console shows these before it has asked). */
export const SETTING_LIMITS = Object.freeze({ maxMachines: [1, 4], spendCap: [10, 500], maxHours: [1, 2], idleMinutes: [5, 30] });
export const GPU_WORDS = Object.freeze({ l4: 'L4 only', 'l4,t4': 'L4, then T4 when no L4 is free' });
/** The changes a settings form makes, in words, for its confirmation. */
export function settingsChanges(before = {}, after = {}) {
  const words = {
    maxMachines: (v) => `${v} machine${v === 1 ? '' : 's'} at once`, gpus: (v) => GPU_WORDS[v] || v,
    spendCap: (v) => `a $${v} monthly cap`, maxHours: (v) => `sessions of ${v} hour${v === 1 ? '' : 's'} at most`, idleMinutes: (v) => `${v} idle minutes end a session`,
  };
  return Object.keys(words).filter((k) => k in after && after[k] !== before[k]).map((k) => words[k](after[k]));
}
/** Minutes since an ISO time, in words. */
export function ageWords(iso, now = Date.now()) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return '';
  const m = Math.max(0, Math.round((now - t) / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
export const STAGE_WORDS = Object.freeze({ boot: 'Booting', gate: 'Gate up', gpu: 'Graphics card found', streamer: 'Streamer started', cert: 'HTTPS answering', browser: 'Town open', stream: 'Streaming' });
export const CLOUD_WORDS = Object.freeze({ google: 'Google', aws: 'AWS' });

// ---- ?demo: invented rows, nothing real --------------------------------------------------
export function demoCosts(now = Date.now()) {
  const at = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
  const day = (d) => new Date(now + d * DAY).toISOString().slice(0, 10);
  const months = lastMonths(6, new Date(now));
  const ledgers = months.map((month, i) => ({ month, sessions: [9, 4, 0, 0, 0, 0][i], people: [5, 3, 0, 0, 0, 0][i], hours: [7.4, 3.1, 0, 0, 0, 0][i], dollars: [5.62, 2.36, 0, 0, 0, 0][i], stopped: false }));
  const bills = months.map((id, i) => ({ id, fal: [12, 30, 8, 0, 0, 0][i], elevenlabs: [22, 22, 22, 11, 5, 0][i], resend: [0, 0, 0, 0, 0, 0][i], hosting: [1, 1, 1, 1, 1, 1][i], other: [0, 4, 0, 0, 0, 0][i], note: i === 1 ? 'Sample: a domain renewal (invented)' : '', by: 'owner@example.com', at: at(i * 30 * 1440 + 60) })).slice(0, 5);
  const keys = STARTING_KEYS.map((k, i) => ({ id: keyId(k.name), ...k, by: 'owner@example.com', at: at(1440 * 3),
    lastRotated: ['2026-09-02', '2026-11', '2025-12-10', '2026-08-14', '', '2026-11-20', '2026-10-01', ''][i],
    expires: ['', '2028-11', day(-4), '', '', '', day(41), day(150)][i] }));
  return {
    machines: {
      clouds: ['aws', 'google'], unread: [], at: new Date(now).toISOString(),
      machines: [
        { cloud: 'google', name: 'stream-demo1', year: '1904', gpu: 'l4', zone: 'us-central1-a', region: 'us-central1', status: 'RUNNING', stage: 'stream', ready: true, created: at(12), spot: true, uid: 'demo0', by: 'player', start: at(12) },
        { cloud: 'google', name: 'stream-demo2', year: '1871', gpu: 'l4', zone: 'us-east4-c', region: 'us-east4', status: 'RUNNING', stage: 'gpu', ready: false, created: at(2), spot: true, uid: 'demo3', by: 'player', start: at(2) },
        { cloud: 'aws', name: 'stream-demo3', year: '1835', gpu: 'l4', zone: 'us-east-2a', region: 'us-east-2', status: 'RUNNING', stage: 'browser', ready: false, created: at(4), spot: false, uid: '', by: 'admin', start: at(4) },
      ],
      settings: { maxMachines: 3, gpus: 'l4', spendCap: 90, maxHours: 2, idleMinutes: 10 },
    },
    ledgers: { months: ledgers, cap: 90, budget: 100 },
    settings: { stored: { maxMachines: 3 }, effective: { maxMachines: 3, gpus: 'l4', spendCap: 90, maxHours: 2, idleMinutes: 10 }, defaults: { maxMachines: 1, gpus: 'l4', spendCap: 90, maxHours: 2, idleMinutes: 10 }, limits: SETTING_LIMITS, budget: 100, budgetEdge: 95 },
    keys, bills,
  };
}
