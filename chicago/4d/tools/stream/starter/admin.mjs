/**
 * Console phase 3 (owner, 2026-11-30): the starter's admin calls for the console's Cost and keys
 * page (renderers/web/js/console-costs.js). Kept apart from server.mjs, which registers them with
 * a few lines; the logic is pure where it can be, so tools/test_console_costs.mjs drives it with
 * a fake Google.
 *
 *   GET  /admin/machines        every live machine on every cloud the starter runs: cloud, name,
 *                               year, GPU, zone and region, status, stage, Spot or on demand,
 *                               whose session (the ledger's uid), when it was made
 *   POST /admin/stop-all        stop every one: delete it, take its play name away, close its
 *                               ledger session as ended by an admin
 *   GET  /admin/ledgers?months=6
 *                               the month ledgers side by side: sessions, people, hours, dollars,
 *                               whether the spending limit stopped it
 *   GET  /admin/settings        the starter's settings, as stored and as in force
 *   POST /admin/settings        change them (an admin; each value held to its range)
 *
 * The settings are an object in the ledger bucket, settings.json, written with a generation
 * match like the probe's log. The starter reads them at most once a minute and falls back to its
 * environment (MAX_MACHINES, GPUS) and lib.mjs (SPEND_CAP, two hours, ten idle minutes).
 *
 * Clouds are a list of providers, { cloud, list(), remove(m) }: Google's today; the AWS client
 * (draft PR 2492, starter/aws.mjs) slots in as a second one with no change here.
 */
import { usage, sessionsReport, gpusFrom, monthKey, MONTHLY_BUDGET, SPEND_CAP, MAX_RUN_SECONDS } from './lib.mjs';

export const SETTINGS_PATH = 'settings.json';
/** Each setting's range. The cap's floor keeps one session startable; its ceiling is far past the
 * Google budget on purpose, because going over that budget needs the owner's own yes. */
export const LIMITS = Object.freeze({
  maxMachines: Object.freeze([1, 4]),
  spendCap: Object.freeze([10, 500]),
  maxHours: Object.freeze([1, 2]),
  idleMinutes: Object.freeze([5, 30]),
});
export const GPU_CHOICES = Object.freeze(['l4', 'l4,t4']);
/** Above this the cap is past what the Google budget allows (95 % of it): saving it needs
 * `confirmBudget: true`, which the console asks for in its own words. */
export const BUDGET_EDGE = MONTHLY_BUDGET * 0.95;
export const SETTINGS_TTL_MS = 60e3;

const clamp = (x, [lo, hi]) => Math.min(hi, Math.max(lo, x));
const num = (v) => (v === '' || v == null ? NaN : Number(v));

/** What the starter runs with when nothing is stored: its environment and lib.mjs. */
export function defaultsFrom(env = {}) {
  const gpus = gpusFrom(env.GPUS).map((x) => x.gpu).join(',');
  return {
    maxMachines: clamp(Math.round(num(env.MAX_MACHINES)) || 1, LIMITS.maxMachines),
    gpus: GPU_CHOICES.includes(gpus) ? gpus : 'l4',
    spendCap: SPEND_CAP,
    maxHours: MAX_RUN_SECONDS / 3600,
    idleMinutes: 10,
  };
}

/**
 * Hold a change to the ranges. → { ok, settings, why } where settings holds only what was asked
 * for (the rest stays as it was) and `why` names anything refused. A value out of range is
 * clamped and said; one that is not a number is refused; a cap past the Google budget is refused
 * unless confirmBudget is true.
 */
export function cleanSettings(input = {}, { confirmBudget = false } = {}) {
  const out = {};
  const why = [];
  const whole = (key, step = 1) => {
    if (!(key in input)) return;
    const x = num(input[key]);
    if (!Number.isFinite(x)) { why.push(`${key} is not a number`); return; }
    const v = clamp(Math.round(x / step) * step, LIMITS[key]);
    if (v !== x) why.push(`${key} held to ${v}`);
    out[key] = v;
  };
  whole('maxMachines');
  whole('maxHours', 0.5);
  whole('idleMinutes');
  if ('spendCap' in input) {
    const x = num(input.spendCap);
    if (!Number.isFinite(x)) why.push('spendCap is not a number');
    else {
      const v = clamp(Math.round(x), LIMITS.spendCap);
      if (v !== x) why.push(`spendCap held to ${v}`);
      if (v > BUDGET_EDGE && !confirmBudget) why.push(`spendCap past the $${MONTHLY_BUDGET} Google budget needs the owner's yes`);
      else out.spendCap = v;
    }
  }
  if ('gpus' in input) {
    const g = String(input.gpus || '').replace(/\s+/g, '');
    if (GPU_CHOICES.includes(g)) out.gpus = g; else why.push('gpus is l4 or l4,t4');
  }
  const refused = why.some((w) => !/held to/.test(w));
  return { ok: !refused, settings: out, why };
}

/** The stored overrides over the defaults, each re-checked (a hand-edited object never escapes
 * its range), and what the starter's calls use. */
export function effective(stored = {}, defaults = defaultsFrom()) {
  const merged = { ...defaults };
  const { settings } = cleanSettings(stored, { confirmBudget: stored?.aboveBudget === true });
  Object.assign(merged, settings);
  return {
    ...merged,
    gpuList: gpusFrom(merged.gpus),
    maxSeconds: Math.round(merged.maxHours * 3600),
    idleSeconds: Math.round(merged.idleMinutes * 60),
  };
}

/** The settings object, read at most once a minute. */
export function settingsReader(g, bucket, defaults, { ttl = SETTINGS_TTL_MS, now = Date.now } = {}) {
  let cache = { at: -Infinity, stored: {} };
  const read = async () => {
    if (now() - cache.at < ttl) return cache.stored;
    // An unreadable object never stops a start: the defaults stand until it reads again.
    const stored = await g.object(bucket, SETTINGS_PATH, {}).then((r) => r.data || {}).catch(() => cache.stored);
    cache = { at: now(), stored: stored && typeof stored === 'object' ? stored : {} };
    return cache.stored;
  };
  return {
    defaults,
    stored: read,
    get: async () => effective(await read(), defaults),
    forget: () => { cache = { at: -Infinity, stored: {} }; },
  };
}

/** The /sessions report with the cap in force (the stored one, not lib.mjs's default). */
export const withCap = (report, eff) => ({ ...report, totals: { ...report.totals, cap: eff.spendCap } });

/** The months to read: this one and the n - 1 before it, newest first. */
export function monthsBack(n = 6, now = new Date()) {
  const out = [];
  const k = Math.min(12, Math.max(1, Math.round(Number(n)) || 6));
  for (let i = 0; i < k; i++) out.push(monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))));
  return out;
}
/** One row a month from its ledger: sessions, people, hours, dollars, stopped. */
export function ledgerSummary(month, ledger, now = Date.now()) {
  const { totals } = sessionsReport(ledger ?? { month, sessions: {} }, now);
  const { hours, dollars } = usage(ledger, now);
  return { month, sessions: totals.sessions, people: totals.people, hours: Number(hours.toFixed(2)), dollars: Number(dollars.toFixed(2)), stopped: !!ledger?.stopped };
}

/** zone → region (us-central1-a → us-central1; AWS's us-east-2a → us-east-2). */
export const regionOf = (zone = '') => String(zone).replace(/-[a-z]$/, '').replace(/(\d)[a-z]$/, '$1');

/** A machine as the console's table shows it. `said` is describe()'s answer; `session` the
 * month ledger's row for it, if any. Nothing in it opens the machine: no link, no token, no
 * address. */
export function machineRow(m, said = {}, session = null) {
  return {
    cloud: m.cloud || 'google', name: m.name, year: m.labels?.year || said.year || '', gpu: m.labels?.gpu || said.gpu || 'l4',
    zone: m.zone || '', region: regionOf(m.zone), status: m.status || '', stage: said.stage || '', ready: !!said.ready,
    created: m.created || '', spot: session ? session.spot !== false : null, uid: session?.uid || '', by: session?.by || '',
    start: session?.start || '',
  };
}

/** Every machine on every cloud. A cloud that does not answer is named, never fatal. */
export async function allMachines(providers) {
  const out = { machines: [], clouds: [], unread: [] };
  await Promise.all(providers.map(async (p) => {
    try {
      const list = await p.list();
      out.clouds.push(p.cloud);
      for (const m of list) out.machines.push({ ...m, cloud: m.cloud || p.cloud });
    } catch (err) { out.unread.push({ cloud: p.cloud, why: String(err?.message || err).slice(0, 120) }); }
  }));
  out.clouds.sort();
  return out;
}
export const providerOf = (providers, m) => providers.find((p) => p.cloud === (m.cloud || 'google'));

/**
 * The routes, for server.mjs to merge into its own. Every one asks the caller's rights first
 * and answers 403 to anyone but an admin.
 *   player(req)       the server's: { admin, email, … } from the Firebase ID token
 *   providers         [{ cloud, list(), remove(m) }]
 *   describe(m)       the server's: stage and ready from the machine's own report
 *   unname(m)         take the machine's play name away
 *   ledger(month)     → { generation, data }
 *   withLedger(fn)    read-modify-write this month's ledger
 *   settings          settingsReader(...)
 *   saveSettings(generation, data) → bool;  readSettings() → { generation, data }
 */
export function adminRoutes({ player, readBody, providers, describe, unname, ledger, withLedger, settings, readSettings, saveSettings, now = () => new Date() }) {
  const admin = async (req) => { const p = await player(req); return p.admin ? p : null; };
  const no = [403, { ok: false, why: 'admin only' }];
  return {
    'GET /admin/machines': async (req) => {
      if (!(await admin(req))) return no;
      const { machines, clouds, unread } = await allMachines(providers);
      const { data } = await ledger(monthKey(now())).catch(() => ({ data: {} }));
      const live = machines.filter((m) => m.status !== 'TERMINATED' && m.status !== 'STOPPED');
      const rows = await Promise.all(live.map(async (m) => machineRow(m, await describe(m).catch(() => ({})), data?.sessions?.[m.name] || null)));
      rows.sort((a, b) => String(b.created).localeCompare(String(a.created)));
      return [200, { ok: true, clouds, unread, machines: rows, settings: await settings.get(), at: now().toISOString() }];
    },
    'POST /admin/stop-all': async (req) => {
      if (!(await admin(req))) return no;
      const { machines } = await allMachines(providers);
      const stopped = [];
      for (const m of machines) {
        const p = providerOf(providers, m);
        if (!p) continue;
        await p.remove(m);
        await unname(m);
        stopped.push(m.name);
      }
      const at = now().toISOString();
      if (stopped.length) {
        await withLedger((d) => {
          let changed = false;
          for (const name of stopped) { const s = d.sessions?.[name]; if (s && !s.end) { s.end = at; s.ended = 'admin'; changed = true; } }
          return changed ? d : null;
        });
      }
      return [200, { ok: true, stopped }];
    },
    'GET /admin/ledgers': async (req, url) => {
      if (!(await admin(req))) return no;
      const months = monthsBack(url.searchParams.get('months') || 6, now());
      const at = now().getTime();
      const rows = await Promise.all(months.map(async (month) => {
        const r = await ledger(month).catch(() => null);
        return r ? ledgerSummary(month, r.data, at) : { month, unread: true };
      }));
      const eff = await settings.get();
      return [200, { ok: true, months: rows, cap: eff.spendCap, budget: MONTHLY_BUDGET }];
    },
    'GET /admin/settings': async (req) => {
      if (!(await admin(req))) return no;
      settings.forget();
      return [200, { ok: true, stored: await settings.stored(), effective: await settings.get(), defaults: settings.defaults, limits: LIMITS, gpuChoices: GPU_CHOICES, budget: MONTHLY_BUDGET, budgetEdge: BUDGET_EDGE }];
    },
    'POST /admin/settings': async (req) => {
      const p = await admin(req);
      if (!p) return no;
      const body = await readBody(req);
      const { ok, settings: clean, why } = cleanSettings(body?.settings ?? body, { confirmBudget: body?.confirmBudget === true });
      if (!ok) return [400, { ok: false, why: why.join('; ') }];
      for (let i = 0; i < 5; i++) {
        const { generation, data } = await readSettings();
        const next = { ...(data && typeof data === 'object' ? data : {}), ...clean, by: p.email || '', at: now().toISOString() };
        if ('spendCap' in clean) next.aboveBudget = clean.spendCap > BUDGET_EDGE;
        if (await saveSettings(generation, next)) { settings.forget(); return [200, { ok: true, stored: next, effective: await settings.get(), held: why }]; }
      }
      return [409, { ok: false, why: 'settings busy' }];
    },
  };
}
