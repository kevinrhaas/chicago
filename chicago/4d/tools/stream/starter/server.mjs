/**
 * T-3794 / T-3795: the stream starter, a Cloud Run service in chicago-stream (deployed by
 * tools/stream/setup.sh). Plain node:http, no dependencies.
 *
 *   POST /start   { year }     a signed-in player with cloud play asks for a machine
 *   GET  /status?name=…        is it ready yet; when it is, the link (only for that player)
 *   POST /stop    { name }     end it now (the player, or an admin)
 *   POST /ended   { name, token, reason, connected }
 *                              the machine itself, just before it deletes itself: when and why
 *                              (its own session token proves it)
 *   GET  /sessions?month=YYYY-MM
 *                              an admin's view of the month's sessions (the visitors page, T-3795)
 *   POST /budget?secret=…      the budget's Pub/Sub push: at 100 % every machine stops and the
 *                              starter refuses until next month or until the owner resumes it
 *   POST /resume               an admin turns the starter back on after a budget stop
 *   POST /probe?secret=…       Cloud Scheduler, hourly for a week: is a GPU machine to be had?
 *   GET  /probe                that week's tally (no names, no addresses)
 *   POST /sweep?secret=…       Cloud Scheduler, every five minutes: sessions whose machine went early
 *                              are closed and filed as bugs/machine-<name> (the console's inbox, and
 *                              an email to the owner through the chicagoBug function)
 *   GET  /health
 *   GET  /admin/machines, POST /admin/stop-all, GET /admin/ledgers, GET|POST /admin/settings
 *                              the console's Cost and keys page, admins only (admin.mjs)
 *
 * With AWS_ROLE set (tools/stream/aws/setup-aws.sh), a player whom Google cannot give a GPU near
 * Chicago gets one from AWS in Ohio instead (aws.mjs): the same machine, the same steps, the same
 * ledger and cap.
 *
 * Every player call carries `Authorization: Bearer <Firebase ID token>`.
 */
import http from 'node:http';
import { privatePlacesGateway } from './places.mjs';
import { verifyIdToken, rightsOf, google, usage, sessionsReport, goneEnding, starterURL, sameToken, startMachine, gpusFrom, signInPass, siteFor, DEV_ORIGIN, playerLabel, emailId, monthKey, playHost, streamHost, staleRecords, reportLost, probe, probeRow, probeSummary, PROBE_DAYS, SPEND_CAP, HOUR_COST, YEARS, stageOf, townURL } from './lib.mjs';
import { adminRoutes, settingsReader, defaultsFrom, withCap, SETTINGS_PATH } from './admin.mjs';
import { amazon, startOnAws, cloudRunIdToken, AWS_REGION } from './aws.mjs';

const env = process.env;
const PROJECT = env.GOOGLE_CLOUD_PROJECT || env.PROJECT || 'chicago-stream';
const BUCKET = env.LEDGER_BUCKET || `${PROJECT}-ledger`;
const MACHINE_SA = env.MACHINE_SA || `stream-machine@${PROJECT}.iam.gserviceaccount.com`;
const MAX_MACHINES = Number(env.MAX_MACHINES || 1);
const PLAYER_GPUS = gpusFrom(env.GPUS);
// The Firebase project's admin account, which IAM signs the one-hour sign-in pass as. Empty: the
// player signs in again inside the stream.
const FIREBASE_SA = env.FIREBASE_SA || '';
const SITE = env.SITE || 'https://chicago.polecat.live/4d/';
const ORIGINS = (env.ALLOWED_ORIGINS || 'https://chicago.polecat.live,https://dev.chicago.polecat.live').split(',');
// Clean addresses (the owner, 2026-11-28): the Cloud DNS zone sessions are named in. Empty: the
// sslip.io names only.
const PLAY_ZONE = env.PLAY_ZONE || '';
const PLAY_DOMAIN = PLAY_ZONE ? (env.PLAY_DOMAIN || 'play.chicago.polecat.live') : '';
const g = google({ project: PROJECT });
// Console phase 3: the console's settings (settings.json in the ledger bucket) over the
// environment's, read at most once a minute; and the clouds the console lists.
const settings = settingsReader(g, BUCKET, defaultsFrom(env));
// The second cloud: on only once setup-aws.sh has made its role (and build-ami.sh its image).
// AWS_DEMAND=1: players may have an on-demand machine on AWS too (Spot first), as admins always may.
const AWS_DEMAND = env.AWS_DEMAND === '1';
// AWS_GPUS: the GPUs an AWS machine may have, when it differs from Google's list (the owner,
// 2026-11-30: the T4 may stand in on AWS, whose account is held to Ohio, while Google stays L4 only).
// Unset: the same list as Google's.
const AWS_GPU_LIST = env.AWS_GPUS ? gpusFrom(env.AWS_GPUS) : null;
const a = env.AWS_ROLE ? amazon({ role: env.AWS_ROLE, region: env.AWS_REGION || AWS_REGION, sg: env.AWS_SG, profile: env.AWS_PROFILE || 'chicago-stream-machine', idToken: cloudRunIdToken }) : null;
const providers = [{ cloud: 'google', list: () => g.machines(), remove: (m) => g.remove(m.zone, m.name) },
  ...(a ? [{ cloud: 'aws', list: () => a.machines(), remove: (m) => a.remove(m) }] : [])];
/** Every session machine, Google's and Amazon's. Amazon not answering only hides its machines
 * for that call (the sweep's two-hour stop on AWS waits for the next). */
async function machines() {
  const [gm, am] = await Promise.all([g.machines(), a ? a.machines().catch((err) => { console.error(JSON.stringify({ severity: 'WARNING', message: `aws: ${err.message}` })); return []; }) : []]);
  return [...gm, ...am];
}
const removeMachine = (m) => (m.cloud === 'aws' ? a.remove(m) : g.remove(m.zone, m.name));
/** A machine's own report: guest attributes on Google, its tags on AWS. */
const saidBy = (m) => (m.cloud === 'aws' ? m.said : g.guest(m.zone, m.name));

const send = (res, origin, status, body) => {
  const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin' };
  if (ORIGINS.includes(origin)) Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
  res.writeHead(status, h); res.end(JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 1e5) req.destroy(); }); req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch { resolve({}); } }); });

/** Read-modify-write the month's ledger, retrying a lost race. */
async function withLedger(fn) {
  const month = monthKey();
  for (let i = 0; i < 5; i++) {
    const { generation, data } = await g.ledger(BUCKET, month);
    const next = fn(structuredClone(data));
    if (!next) return data;
    if (await g.saveLedger(BUCKET, month, generation, next)) return next;
  }
  throw new Error('ledger busy');
}
/** Name a machine in the play zone once it has its address. A failure only means the sslip.io
 * name: the machine waits a minute for its record, then serves on that instead. */
const named = new Set();
async function nameMachine(m) {
  if (!PLAY_ZONE || !m.play || !m.ip || named.has(m.name)) return;
  if (await g.addRecord(PLAY_ZONE, m.play, m.ip).catch(() => false)) named.add(m.name);
}
const unname = (m) => (PLAY_ZONE && m?.play ? g.removeRecord(PLAY_ZONE, m.play).catch(() => false) : null);
/** Delete the zone's records that no live machine holds. */
async function tidyNames(live) {
  if (!PLAY_ZONE) return;
  const records = await g.records(PLAY_ZONE).catch(() => []);
  for (const r of staleRecords(records, live)) await g.removeRecord(PLAY_ZONE, r.host).catch(() => false);
}
/** Delete stopped machines and close the ledger's sessions whose machine is gone. */
async function sweep() {
  const all = await machines();
  // AWS has no run limit of its own (the machine schedules its own power-off at two hours): one
  // past it by five minutes is ended here.
  const over = (m) => m.cloud === 'aws' && Date.now() - Date.parse(m.created) > 7500e3;
  for (const m of all) if (m.status === 'TERMINATED' || m.status === 'STOPPED' || over(m)) { await removeMachine(m); m.status = 'TERMINATED'; }
  const live = new Set(all.filter((m) => m.status !== 'TERMINATED' && m.status !== 'STOPPED').map((m) => m.name));
  // The sessions this sweep closed as gone early (not at the two-hour limit): each becomes a
  // report in the console's inbox and an email to the owner (reportLost). Reset on each try,
  // since withLedger runs again when another write got there first.
  let lost = [];
  await withLedger((d) => {
    let changed = false;
    lost = [];
    for (const [name, s] of Object.entries(d.sessions ?? {})) {
      if (!s.end && !live.has(name)) {
        s.end = new Date(Math.min(Date.now(), Date.parse(s.start) + 7200e3)).toISOString(); s.ended = goneEnding(s); changed = true;
        if (s.ended === 'gone') lost.push({ name, s: { ...s } });
      }
    }
    return changed ? d : null;
  });
  if (lost.length) await reportLost(g, { sa: FIREBASE_SA, lost });
  const running = all.filter((m) => live.has(m.name));
  await tidyNames(running);
  return running;
}

async function player(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const claims = await verifyIdToken(token);
  const rights = await rightsOf({ token, email: claims.email });
  return { token, uid: claims.sub, email: emailId(claims.email), label: playerLabel(claims.email), ...rights };
}
const describe = async (m) => {
  if (m.ip) await nameMachine(m);
  const said = m.status === 'RUNNING' && m.ip ? await saidBy(m) : {};
  const ready = said.ready === '1';
  const host = ready ? streamHost({ said: said.host, ip: m.ip, play: m.play, domain: PLAY_DOMAIN }) : '';
  return { name: m.name, year: m.labels.year, gpu: m.labels.gpu || 'l4', zone: m.zone, cloud: m.cloud || 'google', status: m.status, stage: stageOf(said), ready, link: ready ? `https://${host}/?k=${m.token}` : '' };
};

const routes = {
  'GET /health': async () => [200, { ok: true }],
  'POST /start': async (req) => {
    const p = await player(req);
    if (p.blocked) return [403, { ok: false, why: 'blocked', message: 'This account cannot start a cloud machine.' }];
    if (!p.cloud) return [403, { ok: false, why: 'no cloud play' }];
    if (!p.open && !p.admin) return [409, { ok: false, why: 'closed' }];
    const body = await readBody(req);
    const year = YEARS.includes(String(body.year)) ? String(body.year) : '1904';
    const { data } = await g.ledger(BUCKET, monthKey());
    if (data.stopped) return [503, { ok: false, why: 'budget', message: 'Cloud play has stopped for this month: the spending limit was reached.' }];
    const used = usage(data);
    // The console's settings (cap, machines, GPUs, hours, idle minutes) over the defaults.
    const set = await settings.get();
    // A new session may run its full length: start one only if that still fits under the cap.
    if (used.dollars + (set.maxSeconds / 3600) * HOUR_COST.spot > set.spendCap) return [503, { ok: false, why: 'hours', message: `This month's cloud hours are used ($${used.dollars.toFixed(0)} of $${set.spendCap}).` }];
    const live = await sweep();
    const mine = live.find((m) => m.labels.player === p.label);
    if (mine) return [200, { ok: true, already: true, ...(await describe(mine)) }];
    if (live.length >= set.maxMachines) return [429, { ok: false, why: 'busy', message: `All ${set.maxMachines} cloud machine${set.maxMachines === 1 ? ' is' : 's are'} in use. Try again in a few minutes.` }];
    const t0 = Date.now();
    // A pass that cannot be made only means signing in once more, inside the stream.
    const pass = await signInPass(g, { sa: FIREBASE_SA, uid: p.uid }).catch(() => '');
    const site = siteFor(req.headers.origin, SITE);
    const play = playHost(year, PLAY_DOMAIN);
    // An admin may ask for Amazon straight away ({ cloud: 'aws' }), to try the second cloud.
    const awsOnly = !!(a && p.admin && body.cloud === 'aws');
    let out = awsOnly ? { ok: false, why: 'no capacity', detail: 'aws asked for' }
      : await startMachine(g, { year, player: p.label, machineSA: MACHINE_SA, admin: p.admin, site, gpus: set.gpuList, maxSeconds: set.maxSeconds, idleSeconds: set.idleSeconds, pass, starter: starterURL(req.headers.host), play });
    // No GPU free from Google near Chicago, or its one GPU already holds a session: Amazon's turn.
    if (!out.ok && a) {
      const aws = await startOnAws(a, { year, player: p.label, admin: p.admin, demand: AWS_DEMAND, gpus: AWS_GPU_LIST || set.gpuList, url: townURL(year, site), pass, starter: starterURL(req.headers.host), play })
        .catch((err) => ({ ok: false, why: 'no capacity', detail: `aws: ${err.message}` }));
      if (aws.ok) out = aws;
      else console.error(JSON.stringify({ severity: 'WARNING', message: `no machine: google ${out.why} (${out.detail}); aws ${aws.why} (${aws.detail})` }));
    }
    if (!out.ok) return [503, { ok: false, why: out.why, message: out.why === 'quota' && !a ? 'Google has not given this project the graphics capacity yet.' : 'No cloud has a free graphics machine near Chicago just now. Try again in a few minutes.' }];
    // Its address is usually known once the insert is done: name it now, so the record is there
    // well before the machine has booted and asks for its certificate.
    const made = (await machines().catch(() => [])).find((m) => m.name === out.name);
    if (made) await nameMachine(made);
    await withLedger((d) => { d.sessions ??= {}; d.sessions[out.name] = { start: new Date(t0).toISOString(), year, spot: out.spot, gpu: out.gpu, zone: out.zone, cloud: out.cloud || 'google', uid: p.uid, by: p.admin ? 'admin' : 'player', site: req.headers.origin === DEV_ORIGIN ? 'dev' : 'live' }; return d; });
    return [200, { ok: true, name: out.name, year, status: 'STARTING', ready: false, spot: out.spot, gpu: out.gpu, zone: out.zone, cloud: out.cloud || 'google', spentThisMonth: Number(used.dollars.toFixed(2)) }];
  },
  'GET /status': async (req, url) => {
    const p = await player(req);
    const m = (await machines()).find((x) => x.name === url.searchParams.get('name'));
    if (!m || (m.labels.player !== p.label && !p.admin)) return [404, { ok: false, why: 'gone' }];
    const d = await describe(m);
    // How long the player waited: the first time the starter sees it ready.
    if (d.ready) await withLedger((l) => { const s = l.sessions?.[m.name]; if (!s || s.ready) return null; s.ready = new Date().toISOString(); return l; }).catch(() => null);
    return [200, { ok: true, ...d }];
  },
  'POST /stop': async (req) => {
    const p = await player(req);
    const { name } = await readBody(req);
    const m = (await machines()).find((x) => x.name === name);
    if (!m || (m.labels.player !== p.label && !p.admin)) return [404, { ok: false, why: 'gone' }];
    await removeMachine(m);
    await unname(m);
    const ended = m.labels.player === p.label ? 'player' : 'admin';
    await withLedger((d) => { const s = d.sessions?.[m.name]; if (!s || s.end) return null; s.end = new Date().toISOString(); s.ended = ended; return d; });
    return [200, { ok: true }];
  },
  'POST /ended': async (req) => {
    const { name, token, reason, connected } = await readBody(req);
    const m = (await machines()).find((x) => x.name === name);
    if (!m || !sameToken(token, m.token)) return [404, { ok: false, why: 'gone' }];
    await unname(m);
    const mins = Number(connected) / 60;
    await withLedger((d) => {
      const s = d.sessions?.[m.name];
      if (!s || s.end) return null;
      s.end = new Date().toISOString();
      s.ended = reason === 'limit' ? 'limit' : 'idle';
      if (Number.isFinite(mins) && mins >= 0) s.connected = Math.round(mins);
      return d;
    });
    return [200, { ok: true }];
  },
  'GET /sessions': async (req, url) => {
    const p = await player(req);
    if (!p.admin) return [403, { ok: false, why: 'admin only' }];
    const month = /^\d{4}-\d{2}$/.test(url.searchParams.get('month') || '') ? url.searchParams.get('month') : monthKey();
    // This month's open sessions whose machine is gone are closed first, so "live" is live.
    if (month === monthKey()) await sweep();
    const { data } = await g.ledger(BUCKET, month);
    return [200, { ok: true, ...withCap(sessionsReport(data), await settings.get()) }];
  },
  'POST /budget': async (req, url) => {
    if (!env.BUDGET_SECRET || url.searchParams.get('secret') !== env.BUDGET_SECRET) return [403, { ok: false }];
    const body = await readBody(req);
    let note = {};
    try { note = JSON.parse(Buffer.from(body.message?.data || '', 'base64').toString('utf8')); } catch { /* not a budget note */ }
    if (!(Number(note.costAmount) >= Number(note.budgetAmount) && Number(note.budgetAmount) > 0)) return [200, { ok: true, stopped: false }];
    for (const m of await machines()) { await removeMachine(m); await unname(m); }
    await withLedger((d) => {
      d.stopped = true; d.stoppedAt = new Date().toISOString(); d.stoppedCost = Number(note.costAmount);
      for (const s of Object.values(d.sessions ?? {})) if (!s.end) { s.end = d.stoppedAt; s.ended = 'budget'; }
      return d;
    });
    return [200, { ok: true, stopped: true }];
  },
  'POST /probe': async (req, url) => {
    if (!env.BUDGET_SECRET || url.searchParams.get('secret') !== env.BUDGET_SECRET) return [403, { ok: false }];
    const now = new Date();
    const { data: log } = await g.object(BUCKET, 'probe/log.json', { rows: [] });
    if (log.until && now.toISOString() > log.until) return [200, { ok: true, done: true }];
    const { data } = await g.ledger(BUCKET, monthKey());
    if (data.stopped) return [200, { ok: true, skipped: 'budget' }];
    // A player's machine holds the project's one GPU: count the hour as busy, try nothing.
    const live = (await g.machines()).filter((m) => m.status !== 'TERMINATED' && m.status !== 'STOPPED');
    const out = live.length ? { spot: null, demand: 'not tried', busy: true, tries: [] } : await probe(g);
    const row = probeRow(now.toISOString(), out);
    for (let i = 0; i < 5; i++) {
      const { generation, data: cur } = await g.object(BUCKET, 'probe/log.json', { rows: [] });
      cur.started ??= now.toISOString();
      cur.until ??= new Date(now.getTime() + PROBE_DAYS * 86400e3).toISOString();
      cur.rows = [...(cur.rows ?? []), row];
      if (await g.saveObject(BUCKET, 'probe/log.json', generation, cur)) break;
    }
    return [200, { ok: true, ...row }];
  },
  // Every five minutes (Cloud Scheduler, setup.sh): close the sessions whose machine is gone, so
  // a machine that dies is reported within minutes even when nobody opens the console.
  'POST /sweep': async (req, url) => {
    if (!env.BUDGET_SECRET || url.searchParams.get('secret') !== env.BUDGET_SECRET) return [403, { ok: false }];
    const live = await sweep();
    return [200, { ok: true, live: live.length }];
  },
  'GET /probe': async () => {
    const { data: log } = await g.object(BUCKET, 'probe/log.json', { rows: [] });
    return [200, { ok: true, ...probeSummary(log), last: (log.rows ?? []).slice(-6) }];
  },
  'POST /resume': async (req) => {
    const p = await player(req);
    if (!p.admin) return [403, { ok: false, why: 'admin only' }];
    await withLedger((d) => { if (!d.stopped) return null; d.stopped = false; d.resumedAt = new Date().toISOString(); return d; });
    return [200, { ok: true }];
  },
};
// Console phase 3: the Cost and keys page's calls (admin.mjs), each answering admins only.
Object.assign(routes, adminRoutes({
  player, readBody, providers, describe, unname, withLedger, settings,
  ledger: (month) => g.ledger(BUCKET, month),
  readSettings: () => g.object(BUCKET, SETTINGS_PATH, {}),
  saveSettings: (generation, data) => g.saveObject(BUCKET, SETTINGS_PATH, generation, data),
}));

const privatePlaces = privatePlacesGateway({ address: env.PLACES_CPU_ORIGIN, origins: ORIGINS });
http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  const url = new URL(req.url, 'http://x');
  if (await privatePlaces(req, res, url)) return;
  if (req.method === 'OPTIONS') return send(res, origin, 204, {});
  const route = routes[`${req.method} ${url.pathname}`];
  if (!route) return send(res, origin, 404, { ok: false, why: 'no such call' });
  try {
    const [status, body] = await route(req, url);
    send(res, origin, status, body);
  } catch (err) {
    const auth = /token|signature|expired|project|algorithm|key|unverified|email-only/.test(err.message);
    console.error(JSON.stringify({ severity: auth ? 'WARNING' : 'ERROR', message: err.message, path: url.pathname }));
    send(res, origin, auth ? 401 : 500, { ok: false, why: auth ? 'sign in' : 'failed' });
  }
}).listen(Number(env.PORT || 8080));
