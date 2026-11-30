#!/usr/bin/env node
/**
 * test_console_costs.mjs: console phase 3, Services, cost and keys (owner, 2026-11-30).
 *
 *   node tools/test_console_costs.mjs
 *
 * Holds: the cloud starter's admin calls (tools/stream/starter/admin.mjs) answer admins only,
 * list every machine on every cloud (a cloud that does not answer is named, not fatal), stop
 * them all and close their ledger sessions as an admin's, sum the month ledgers, and keep the
 * settings in range (a cap past the Google budget needs an explicit yes); the starter uses the
 * settings where it used its constants; the register keeps names and dates only (the page and
 * the rules both refuse a field not in the list and text that looks like a key); the bills and
 * the month totals; every stop, removal and save in the page asks first. No network.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as A from './stream/starter/admin.mjs';
import * as lib from './stream/starter/lib.mjs';
import * as D from '../renderers/web/js/costs-data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// ---- the starter's settings ----------------------------------------------------------------
{
  const d = A.defaultsFrom({});
  ok(d.maxMachines === 1 && d.gpus === 'l4' && d.spendCap === lib.SPEND_CAP && d.maxHours === 2 && d.idleMinutes === 10, 'with nothing stored the starter runs as before: 1 machine, L4, the $90 cap, two hours, ten idle minutes');
  ok(A.defaultsFrom({ MAX_MACHINES: '3', GPUS: 'l4,t4' }).maxMachines === 3 && A.defaultsFrom({ GPUS: 'l4,t4' }).gpus === 'l4,t4' && A.defaultsFrom({ MAX_MACHINES: '9' }).maxMachines === 4, 'its environment still sets the defaults, held to range');
  let c = A.cleanSettings({ maxMachines: 9, maxHours: 0.2, idleMinutes: 99, gpus: 'l4,t4', spendCap: 50 });
  ok(c.ok && c.settings.maxMachines === 4 && c.settings.maxHours === 1 && c.settings.idleMinutes === 30 && c.settings.gpus === 'l4,t4' && c.settings.spendCap === 50 && c.why.length === 3, 'each value is held to its range and the holding is said');
  c = A.cleanSettings({ spendCap: 120 });
  ok(!c.ok && !('spendCap' in c.settings) && /owner's yes/.test(c.why.join()), 'a cap past the $100 Google budget is refused without the owner\'s yes');
  c = A.cleanSettings({ spendCap: 120 }, { confirmBudget: true });
  ok(c.ok && c.settings.spendCap === 120, 'and taken with it');
  ok(A.cleanSettings({ spendCap: 1e6 }, { confirmBudget: true }).settings.spendCap === 500 && A.cleanSettings({ spendCap: 1 }).settings.spendCap === 10, 'the cap stays $10 to $500');
  ok(!A.cleanSettings({ gpus: 'a100' }).ok && !A.cleanSettings({ maxMachines: 'many' }).ok, 'an unknown GPU or a word for a number is refused');
  const e = A.effective({ spendCap: 300, maxHours: 1.5, idleMinutes: 20, maxMachines: 2 });
  ok(e.spendCap === lib.SPEND_CAP && e.maxSeconds === 5400 && e.idleSeconds === 1200 && e.maxMachines === 2 && e.gpuList[0].gpu === 'l4', 'a stored cap past the budget without its yes is not used (a hand-edited object never escapes)');
  ok(A.effective({ spendCap: 300, aboveBudget: true }).spendCap === 300, 'with the yes it is');
  ok(A.withCap({ rows: [], totals: { cap: 90, sessions: 0 } }, { spendCap: 60 }).totals.cap === 60, 'the sessions report shows the cap in force');
  // The reader asks once a minute.
  let clock = 0, reads = 0;
  const g = { object: async () => { reads++; return { generation: '1', data: { maxMachines: 2 } }; } };
  const r = A.settingsReader(g, 'b', A.defaultsFrom({}), { now: () => clock });
  ok((await r.get()).maxMachines === 2 && (await r.get()).maxMachines === 2 && reads === 1, 'the settings are read once a minute');
  clock = 61e3; await r.get();
  ok(reads === 2, 'and again after it');
  const broken = A.settingsReader({ object: async () => { throw new Error('object 500'); } }, 'b', A.defaultsFrom({}));
  ok((await broken.get()).maxMachines === 1, 'an unreadable settings object never stops a start: the defaults stand');
}

// ---- the machine the settings make ----------------------------------------------------------
{
  const body = lib.machineBody({ project: 'p', zone: 'us-central1-a', name: 'x', year: '1904', token: 'ab'.repeat(24), player: 'x', maxSeconds: 3600, idleSeconds: 900 });
  ok(body.scheduling.maxRunDuration.seconds === '3600' && body.metadata.items.find((m) => m.key === 'idle-seconds')?.value === '900', 'a shorter session is Google\'s own run limit; the idle minutes ride in the metadata');
  const plain = lib.machineBody({ project: 'p', zone: 'us-central1-a', name: 'x', year: '1904', token: 'ab'.repeat(24), player: 'x' });
  ok(plain.scheduling.maxRunDuration.seconds === '7200' && !plain.metadata.items.some((m) => m.key === 'idle-seconds'), 'without settings, two hours and no idle key (the machine keeps its ten minutes)');
  ok(lib.machineBody({ project: 'p', zone: 'z', name: 'x', year: '1904', token: 't', player: 'x', maxSeconds: 99999, idleSeconds: 5 }).scheduling.maxRunDuration.seconds === '7200', 'never longer than two hours');
  const sess = read('tools/stream/machine/session.sh');
  ok(/IDLE=\$\(md instance\/attributes\/idle-seconds/.test(sess) && /"\$idle" -ge "\$IDLE"/.test(sess), 'the machine reads its idle limit and ends at it');
  const srv = read('tools/stream/starter/server.mjs');
  ok(/const set = await settings\.get\(\)/.test(srv) && /> set\.spendCap\)/.test(srv) && /live\.length >= set\.maxMachines/.test(srv) && /gpus: set\.gpuList, maxSeconds: set\.maxSeconds, idleSeconds: set\.idleSeconds/.test(srv), 'the starter starts machines by the settings in force');
  ok(/Object\.assign\(routes, adminRoutes\(/.test(srv) && /withCap\(sessionsReport\(data\), await settings\.get\(\)\)/.test(srv), 'it registers the admin calls and reports the cap in force');
}

// ---- the admin routes, against a fake Google ------------------------------------------------
{
  const month = lib.monthKey();
  const t0 = Date.now();
  const iso = (min) => new Date(t0 + min * 60000).toISOString();
  const ledgers = {
    [month]: { month, sessions: { 'stream-a': { start: iso(-30), year: '1904', spot: true, uid: 'U1', by: 'player' }, 'stream-b': { start: iso(-5), year: '1871', spot: false, uid: '', by: 'admin' }, old: { start: iso(-300), end: iso(-240), year: '1835' } }, stopped: false },
  };
  let saved = null;
  const removed = [], unnamed = [];
  const gm = [{ name: 'stream-a', zone: 'us-central1-a', status: 'RUNNING', labels: { year: '1904', gpu: 'l4' }, created: iso(-30) }, { name: 'gone', zone: 'us-east4-c', status: 'TERMINATED', labels: {}, created: iso(-90) }];
  const am = [{ cloud: 'aws', name: 'stream-b', zone: 'us-east-2a', status: 'RUNNING', labels: { year: '1871', gpu: 'l4' }, created: iso(-5) }];
  const providers = [
    { cloud: 'google', list: async () => gm, remove: async (m) => removed.push(m.name) },
    { cloud: 'aws', list: async () => am, remove: async (m) => removed.push(m.name) },
  ];
  let isAdmin = false;
  const settingsObj = { generation: '0', data: {} };
  const settings = A.settingsReader({ object: async () => settingsObj }, 'b', A.defaultsFrom({}));
  const routes = A.adminRoutes({
    player: async () => ({ admin: isAdmin, email: 'owner@example.com' }), readBody: async (req) => req.body || {}, providers,
    describe: async (m) => ({ stage: m.name === 'stream-a' ? 'stream' : 'gpu', ready: m.name === 'stream-a', link: 'https://secret.example/?k=abc' }),
    unname: async (m) => unnamed.push(m.name),
    ledger: async (m) => ({ generation: '1', data: ledgers[m] ?? { month: m, sessions: {}, stopped: false } }),
    withLedger: async (fn) => { const next = fn(structuredClone(ledgers[month])); if (next) ledgers[month] = next; return next; },
    settings, readSettings: async () => settingsObj, saveSettings: async (gen, data) => { saved = data; settingsObj.data = data; settingsObj.generation = String(Number(gen) + 1); return true; },
  });
  const url = (q = '') => new URL(`http://x/${q}`);
  for (const key of ['GET /admin/machines', 'POST /admin/stop-all', 'GET /admin/ledgers', 'GET /admin/settings', 'POST /admin/settings']) {
    const [status] = await routes[key]({ body: { maxMachines: 4 } }, url());
    ok(status === 403, `${key} answers 403 to anyone but an admin`);
  }
  ok(removed.length === 0 && saved === null, 'and a refused call changes nothing');
  isAdmin = true;
  let [status, body] = await routes['GET /admin/machines']({}, url());
  ok(status === 200 && body.machines.length === 2 && body.clouds.join() === 'aws,google', 'an admin sees every live machine on both clouds (a stopped one is left out)');
  const a = body.machines.find((m) => m.name === 'stream-a'), b = body.machines.find((m) => m.name === 'stream-b');
  ok(a.cloud === 'google' && a.region === 'us-central1' && a.stage === 'stream' && a.ready && a.spot === true && a.uid === 'U1', 'with its cloud, region, stage, Spot and whose session it is');
  ok(b.cloud === 'aws' && b.region === 'us-east-2' && b.spot === false && b.by === 'admin', 'an AWS machine slots in the same way');
  ok(!JSON.stringify(body.machines).includes('secret.example') && !JSON.stringify(body.machines).includes('?k='), 'the list carries no link and no session token');
  const flaky = A.adminRoutes({ player: async () => ({ admin: true }), providers: [providers[0], { cloud: 'aws', list: async () => { throw new Error('aws list 503'); } }], describe: async () => ({}), ledger: async () => ({ data: {} }), settings });
  [status, body] = await flaky['GET /admin/machines']({}, url());
  ok(status === 200 && body.machines.length === 1 && body.unread[0].cloud === 'aws', 'a cloud that does not answer is named, and the other still listed');
  [status, body] = await routes['POST /admin/stop-all']({}, url());
  ok(status === 200 && removed.sort().join() === 'gone,stream-a,stream-b' && unnamed.length === 3, 'stop all deletes every machine on every cloud and takes its name away');
  ok(ledgers[month].sessions['stream-a'].ended === 'admin' && ledgers[month].sessions['stream-b'].ended === 'admin' && ledgers[month].sessions.old.ended === undefined, 'and closes their ledger sessions as an admin\'s, leaving ended ones alone');
  [status, body] = await routes['GET /admin/ledgers']({}, url('admin/ledgers?months=3'));
  ok(status === 200 && body.months.length === 3 && body.months[0].month === month && body.months[0].sessions === 3 && body.months[0].dollars > 0 && body.months[1].sessions === 0, 'the ledgers side by side, newest first');
  ok(A.monthsBack(99).length === 12 && A.monthsBack('x').length === 6 && A.monthsBack(2, new Date('2026-01-10T00:00:00Z')).join() === '2026-01,2025-12', 'months: six by default, twelve at most, across a new year');
  const sum = A.ledgerSummary('2026-11', { sessions: { s: { start: '2026-11-01T00:00:00Z', end: '2026-11-01T02:00:00Z', spot: true } }, stopped: true });
  ok(sum.hours === 2 && sum.dollars === 1.5 && sum.sessions === 1 && sum.stopped, 'one month summed: hours, dollars at the Spot rate, stopped');
  [status, body] = await routes['POST /admin/settings']({ body: { settings: { spendCap: 150 } } }, url());
  ok(status === 400 && saved === null, 'a cap past the budget without the yes is refused, nothing saved');
  [status, body] = await routes['POST /admin/settings']({ body: { settings: { spendCap: 150, maxMachines: 2 }, confirmBudget: true } }, url());
  ok(status === 200 && saved.spendCap === 150 && saved.aboveBudget === true && saved.maxMachines === 2 && saved.by === 'owner@example.com' && body.effective.spendCap === 150, 'with it, saved with who and when, in force at once');
  [status, body] = await routes['GET /admin/settings']({}, url());
  ok(status === 200 && body.stored.maxMachines === 2 && body.defaults.maxMachines === 1 && body.budget === lib.MONTHLY_BUDGET && body.limits.spendCap[1] === 500, 'the settings read back with their defaults, ranges and the budget');
}

// ---- the register: names and dates, never a value ---------------------------------------------
{
  for (const s of ['sk-proj-abcdefghijklmnop1234', 're_AbCdEf1234567890xyz', 'AIzaSyBxCJiD-E2s72C5WV8J101WtjCqDxGztDw', '-----BEGIN PRIVATE KEY-----', '{"private_key": "x"}',
    'ghp_abcdefghijklmnop1234567890', 'AKIAIOSFODNN7EXAMPLE', '0123456789abcdef0123456789abcdef', 'a1b2c3d4-e5f6-7890-abcd-ef1234567890:0123456789abcdef0123456789abcdef', 'xoxb-1234567890-abcdef']) ok(D.looksSecret(s), `refused as a secret: ${s.slice(0, 12)}…`);
  for (const s of ['FIREBASE_SERVICE_ACCOUNT', 'GitHub, kevinrhaas/chicago › Settings › Secrets', 'stream-deploy@chicago-stream.iam.gserviceaccount.com', 'chicago-stream-starter-1018543092614', '2028-11-30', 'Renew before it expires or Microsoft sign-in stops.']) ok(!D.looksSecret(s), `a name or place passes: ${s.slice(0, 24)}`);
  for (const k of D.STARTING_KEYS) ok(D.cleanKey(k).ok, `the starting list's ${k.name} is a valid row`);
  const names = D.STARTING_KEYS.map((k) => k.name).join(' | ');
  ok(['FIREBASE_SERVICE_ACCOUNT', 'Microsoft sign-in client secret', 'stream-deploy service account key', 'FAL_KEY', 'ELEVENLABS_API_KEY', 'RESEND_API_KEY', 'GitHub token for Manager'].every((x) => names.includes(x)), 'the starting list names every key the owner listed');
  ok(D.STARTING_KEYS.find((k) => /Microsoft/.test(k.name)).expires === '2028-11' && D.STARTING_KEYS.filter((k) => k.expires).length === 1, 'only the Microsoft secret\'s expiry is given; the rest are left for the owner');
  ok(!D.cleanKey({ name: 'X', note: 'sk-abcdefghijklmnopqrstuvwx' }).ok && /never paste/.test(D.cleanKey({ name: 'X', where: 're_abcdefghijklmnopqrs' }).why), 'a row with a key in it is refused, in plain words');
  ok(!D.cleanKey({ name: '' }).ok && !D.cleanKey({ name: 'X', expires: 'soon' }).ok && !D.cleanKey({ name: 'x'.repeat(81) }).ok && D.cleanKey({ name: 'X', expires: '2028-11', lastRotated: '2026-11-30' }).ok, 'a name, real dates, short fields');
  ok(D.keyId('Microsoft sign-in client secret') === 'microsoft-sign-in-client-secret' && D.keyId('FAL_KEY') === 'fal-key', 'a row\'s id is its name');
  const now = Date.parse('2026-11-30T12:00:00Z');
  ok(D.expiryState('', now).state === 'none' && D.expiryState('2028-11', now).state === 'ok' && D.expiryState('2027-01-15', now).state === 'soon' && D.expiryState('2026-11-29', now).state === 'past', 'expiry: none, fine, within 60 days, past');
  ok(D.expiryState('2027-01', now).state === 'soon' && D.expiryState('2027-01', now).days === 31, 'a month alone counts from its first day');
  const alerts = D.keyAlerts([{ name: 'A', expires: '2027-01-20' }, { name: 'B', expires: '2026-11-01' }, { name: 'C', expires: '2029-01' }, { name: 'D', expires: '' }], now);
  ok(alerts.length === 2 && alerts[0][0] === 'bad' && /B expired/.test(alerts[0][1]) && alerts[1][0] === 'warn' && /A expires in 50 days/.test(alerts[1][1]), 'the Overview is told of expired keys first, then those within 60 days');
  ok(D.dateWords('2028-11') === 'Nov 2028' && D.dateWords('2028-11-30') === 'Nov 30, 2028' && D.dateWords('x') === '', 'dates in words');
  // What the page writes is exactly what the rules allow.
  const doc = read('docs/SIGN-IN.md');
  const block = doc.slice(doc.indexOf('match /register/{id}'), doc.indexOf('// T-3850: an admin ticked'));
  ok(doc.indexOf('match /costs/{month}') < doc.indexOf('// T-3850: an admin ticked') && doc.indexOf('match /register/{id}') > 0, 'the rules sit before the invitations block');
  const hasOnly = (re) => re.exec(block)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1)).sort();
  const keyRule = hasOnly(/match \/register[\s\S]*?hasOnly\(\[([^\]]*)\]\)/);
  const r = 'projects/p/databases/(default)/documents';
  const kw = D.keyWrite(r, { id: 'fal-key', key: D.cleanKey(D.STARTING_KEYS[3]).key, by: 'Owner@Example.com' });
  ok(JSON.stringify([...Object.keys(kw.update.fields), ...kw.updateTransforms.map((t) => t.fieldPath)].sort()) === JSON.stringify(keyRule), 'register/<id> writes exactly the fields its rule allows');
  ok(JSON.stringify(D.KEY_FIELDS.slice().sort()) === JSON.stringify(keyRule) && !keyRule.some((f) => /value|secret|token|key$/i.test(f)), 'and no field could hold a value');
  ok(kw.update.fields.by.stringValue === 'owner@example.com', 'by is the writer\'s address, as the rule checks');
  const costRule = hasOnly(/match \/costs[\s\S]*?hasOnly\(\[([^\]]*)\]\)/);
  const bw = D.billWrite(r, { month: '2026-11', bill: D.cleanBill({ fal: 3 }).bill, by: 'o@example.com' });
  ok(JSON.stringify([...Object.keys(bw.update.fields), ...bw.updateTransforms.map((t) => t.fieldPath)].sort()) === JSON.stringify(costRule) && bw.update.fields.fal.doubleValue === 3, 'costs/<month> writes exactly the fields its rule allows, numbers as numbers');
  ok(/match \/register\/\{id\} \{\n\s+allow get, list, delete: if isAdmin\(\);/.test(block) && /match \/costs\/\{month\} \{\n\s+allow get, list: if isAdmin\(\);/.test(block), 'only admins read the register and the bills');
  ok(/function plainWords[\s\S]*?\[A-Za-z0-9\+=_\]\{32,\}\|-----BEGIN/.test(doc) && (block.match(/plainWords\(request\.resource\.data\./g) || []).length === 6, 'the rules refuse long runs and private keys in every text field');
}

// ---- the bills and the month totals ----------------------------------------------------------
{
  const b = D.cleanBill({ fal: '$12.50', elevenlabs: '22', hosting: '1,000', note: ' renewal ' });
  ok(b.ok && b.bill.fal === 12.5 && b.bill.hosting === 1000 && b.bill.resend === 0 && b.bill.note === 'renewal' && D.handTotal(b.bill) === 1034.5, 'a month\'s lines: dollars, empty is zero, a note');
  ok(!D.cleanBill({ fal: -1 }).ok && !D.cleanBill({ fal: 'lots' }).ok && !D.cleanBill({ other: 20000 }).ok && !D.cleanBill({ note: 're_abcdefghijklmnopqrstu' }).ok, 'negative, words, too much, or a key in the note: refused');
  const rows = D.monthRows({ ledgers: [{ month: '2026-11', dollars: 5.5, hours: 7, sessions: 9 }, { month: '2026-10', unread: true }], bills: [{ id: '2026-11', fal: 10, elevenlabs: 2, resend: 0, hosting: 1, other: 0 }, { id: '2026-10', fal: 4 }, { id: 'junk', fal: 99 }] });
  ok(rows.length === 2 && rows[0].month === '2026-11' && rows[0].total === 18.5 && rows[0].hand === 13, 'cloud play and the tools add up to the month');
  ok(rows[1].cloud === null && rows[1].total === 4, 'a ledger not read is unknown, never zero; a bad month id is ignored');
  ok(D.lastMonths(6, new Date('2026-02-15T00:00:00Z')).join() === '2026-02,2026-01,2025-12,2025-11,2025-10,2025-09' && D.monthWords('2026-11') === 'Nov 2026', 'the six months the page shows');
}

// ---- sign-in, the starter's answers, the settings in words ------------------------------------
{
  const { SIGN_IN } = await import('../renderers/web/js/sign-in-config.js');
  const s = D.signInSummary(SIGN_IN, [{ method: 'google' }, { method: 'email' }, { method: 'email' }, { method: 'microsoft' }]);
  ok(s.providers.map((p) => p.key).join() === SIGN_IN.providers.join() && s.hosts.includes('chicago.polecat.live') && s.hosts.includes('dev.chicago.polecat.live') && s.hosts.includes(SIGN_IN.firebase.authDomain), 'the ways in and every domain Firebase must keep authorized');
  ok(s.byMethod[0][0] === 'email' && s.byMethod[0][1] === 2 && s.emailOnly === 2 && s.total === 4, 'people by sign-in, and the email-only ones');
  ok(D.signInSummary(SIGN_IN, null).byMethod === null, 'no visitor list, no counts (never zero)');
  const fake = (status, body) => async () => ({ status, json: async () => body });
  ok((await D.starter({ base: 'https://s.run.app', idToken: 'T', path: '/admin/machines', fetchFn: fake(404, { ok: false, why: 'no such call' }) })).why === 'older', 'a starter without the calls is "older": the page says to redeploy it');
  ok((await D.starter({ base: 'https://s.run.app', idToken: 'T', path: '/x', fetchFn: fake(403, { ok: false }) })).why === 'denied' && (await D.starter({ base: '', path: '/x' })).why === 'no starter', 'refused, or no starter set');
  ok((await D.starter({ base: 'https://s.run.app', idToken: 'T', path: '/x', fetchFn: async () => { throw new Error('net'); } })).why === 'offline', 'no answer is offline');
  let sent = null;
  await D.putSettings({ base: 'https://s.run.app/', idToken: 'T', settings: { spendCap: 120 }, confirmBudget: true, fetchFn: async (u, init) => { sent = [u, init]; return { status: 200, json: async () => ({ ok: true }) }; } });
  ok(sent[0] === 'https://s.run.app/admin/settings' && sent[1].headers.Authorization === 'Bearer T' && JSON.parse(sent[1].body).confirmBudget === true, 'the page sends the settings with the admin\'s token and the yes');
  ok(D.settingsChanges({ maxMachines: 1, spendCap: 90, gpus: 'l4' }, { maxMachines: 2, spendCap: 90, gpus: 'l4,t4' }).join('; ') === '2 machines at once; L4, then T4 when no L4 is free', 'a confirmation names only what changes');
  ok(D.ageWords(new Date(Date.now() - 75 * 60000).toISOString()) === '1 h 15 min', 'a machine\'s age');
  const demo = D.demoCosts();
  ok(demo.machines.machines.length && demo.keys.length === D.STARTING_KEYS.length && demo.ledgers.months.length === 6 && JSON.stringify(demo).match(/@[a-z.]+/g).every((x) => /@example\.(com|org)/.test(x)), '?demo draws invented rows on example.com addresses');
}

// ---- the page: every change asks first, nothing secret ----------------------------------------
{
  const js = read('renderers/web/js/console-costs.js');
  const fn = (name) => { const at = js.indexOf(`function ${name}(`); return js.slice(at, js.indexOf('\n}\n', at)); };
  const asks = (body, call) => body.indexOf('confirmDialog(') >= 0 && body.indexOf('confirmDialog(') < body.indexOf(call);
  ok(asks(fn('stopMachine'), 'D.stopOne(') && /danger: true/.test(fn('stopMachine')), 'stopping a machine asks first, as a danger, naming it');
  ok(asks(fn('stopEvery'), 'D.stopAll(') && /danger: true/.test(fn('stopEvery')) && /names/.test(fn('stopEvery')), 'stop all asks first, naming every machine');
  ok(asks(fn('saveSettings'), 'D.putSettings(') && /confirmBudget = await ctx\.ui\.confirmDialog\([\s\S]*?danger: true/.test(fn('saveSettings')), 'settings ask first, and a cap past the budget asks again');
  ok(asks(fn('loadStarting'), 'D.saveStartingKeys(') && asks(fn('billCard'), 'D.saveBill('), 'the starting list and the bills ask first');
  const kf = fn('keyForm');
  ok(asks(kf, 'D.saveKey(') && kf.indexOf('confirmDialog', kf.indexOf('remove.onclick')) < kf.indexOf('D.deleteKey(') && /Remove \$\{k\.name\} from the register\?[\s\S]*?danger: true/.test(kf), 'a register row asks before it is saved or removed (danger, by name)');
  ok(/import \{ audit \} from '\.\/console-audit\.js'/.test(js) && /audit\('stop'/.test(js), 'stops go in the audit log');
  ok(!/\.value\b[^;]*(apiKey|secret)|private_key|BUDGET_SECRET/.test(js) && !/FAL_KEY|ELEVENLABS_API_KEY|RESEND_API_KEY/.test(js), 'the page names no key itself and reads no secret (the names live in the data module\'s starting list)');
  ok(/tiles\(ctx\)/.test(js) && /\.\.\.PHASES\.flatMap\(ph => ph\.tiles\?\.\(ctx\) \|\| \[\]\)/.test(read('renderers/web/js/console.js')), 'the Overview carries the Keys tile');
}

console.log(`PASS console costs: ${n} checks (starter admin calls and settings, the register, bills, sign-in, confirmations)`);
