/**
 * test_stream_starter.mjs — T-3793..T-3795: cloud play's starter, machine scripts and the launch
 * page's cloud button, against a fake Google (no network, no keys).
 *
 *   node tools/test_stream_starter.mjs
 *
 * Holds: a Firebase ID token is checked by signature, project, expiry, provider and verified
 * address; rights come from Firestore read as the player; a machine is a Spot L4 with Google's
 * own two-hour end, tagged for the firewall, with the session in its metadata; Spot tries each
 * zone and only an admin falls back to on demand; the month's hours count a vanished session at
 * most two hours; the scripts parse, hold no key and gate the stream by the session's token;
 * the launch page's startCloud waits for ready and hands back only an sslip.io link.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as lib from './stream/starter/lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STREAM = path.join(HERE, 'stream');
let passed = 0;
const ok = (cond, what) => { assert.ok(cond, what); passed++; };

// ---- ID tokens ---------------------------------------------------------------------------
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const sign = (claims, { kid = 'k1', key = privateKey, alg = 'RS256' } = {}) => {
  const head = b64({ alg, kid, typ: 'JWT' }), body = b64(claims);
  return `${head}.${body}.${crypto.createSign('RSA-SHA256').update(`${head}.${body}`).sign(key).toString('base64url')}`;
};
const good = { aud: 'chicago-61643', iss: 'https://securetoken.google.com/chicago-61643', sub: 'u1', iat: now - 10, exp: now + 3000, email: 'Ann@School.org', email_verified: true, firebase: { sign_in_provider: 'google.com' } };
const certFetch = async (url) => { assert.match(String(url), /securetoken@system/); return { ok: true, json: async () => ({ k1: pem }) }; };
lib.resetCertCache();
const claims = await lib.verifyIdToken(sign(good), { fetchFn: certFetch });
ok(claims.email === 'Ann@School.org', 'a good token passes');
const refuses = async (token, why) => { await assert.rejects(lib.verifyIdToken(token, { fetchFn: certFetch }), undefined, why); passed++; };
await refuses(sign({ ...good, aud: 'other' }), 'another project');
await refuses(sign({ ...good, exp: now - 5 }), 'expired');
await refuses(sign({ ...good, email_verified: false }), 'an unverified address');
await refuses(sign({ ...good, firebase: { sign_in_provider: 'anonymous' } }), 'an email-only sign-in');
await refuses(sign(good, { key: crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey }), 'a forged signature');
await refuses(sign(good, { kid: 'nope' }), 'an unknown key');
await refuses(`${b64({ alg: 'none', kid: 'k1' })}.${b64(good)}.`, 'alg none');
await assert.rejects(lib.verifyIdToken('x.y.z', { fetchFn: certFetch }), /not a token/, 'garbage is "not a token" (a 401, not a 500)'); passed++;

// ---- Rights, as the player ---------------------------------------------------------------
const fsFake = ({ cloud = false, admin = false, open = false }) => async (url, init = {}) => {
  assert.equal(init.headers.Authorization, 'Bearer T', 'Firestore is read with the player\'s own token');
  const u = String(url);
  if (u.endsWith(':runQuery')) return { ok: admin, json: async () => [] };
  if (u.includes('/access/')) { assert.ok(u.endsWith('/access/ann%40school.org')); return cloud ? { ok: true, json: async () => ({ fields: { rights: { arrayValue: { values: [{ stringValue: 'cloud' }] } } } }) } : { ok: false, status: 404, json: async () => ({}) }; }
  if (u.endsWith('/launch/cloud')) return { ok: true, json: async () => ({ fields: { ready: { booleanValue: open } } }) };
  throw new Error(u);
};
ok(JSON.stringify(await lib.rightsOf({ token: 'T', email: 'Ann@School.org', fetchFn: fsFake({}) })) === '{"admin":false,"cloud":false,"open":false}', 'a stranger has nothing');
ok((await lib.rightsOf({ token: 'T', email: 'ann@school.org', fetchFn: fsFake({ cloud: true, open: true }) })).cloud, 'a grant gives cloud play');
const adm = await lib.rightsOf({ token: 'T', email: 'ann@school.org', fetchFn: fsFake({ admin: true }) });
ok(adm.admin && adm.cloud && !adm.open, 'an admin has cloud play, even while it is closed');

// ---- The machine -------------------------------------------------------------------------
const body = lib.machineBody({ project: 'p', zone: 'us-central1-b', name: 'stream-x', year: '1871', token: 'ab'.repeat(24), player: lib.playerLabel('ann@school.org'), spot: true, machineSA: 'm@p.iam.gserviceaccount.com' });
ok(body.machineType.endsWith('/g2-standard-4') && body.scheduling.provisioningModel === 'SPOT', 'a Spot g2-standard-4');
ok(body.scheduling.maxRunDuration.seconds === '7200' && body.scheduling.instanceTerminationAction === 'DELETE', 'Google itself deletes it after two hours');
ok(body.disks[0].initializeParams.sourceImage === 'projects/p/global/images/family/chicago-stream' && body.disks[0].autoDelete, 'from the image family, its disk going with it');
ok(body.tags.items.includes('chicago-stream') && body.labels.app === 'chicago-stream', 'tagged for the firewall and labelled for the starter');
ok(body.networkInterfaces[0].accessConfigs[0].networkTier === 'STANDARD', 'Standard network tier (the cheaper egress)');
const meta = Object.fromEntries(body.metadata.items.map((m) => [m.key, m.value]));
ok(meta['chicago-url'] === 'https://chicago.polecat.live/4d/1871/' && meta['enable-guest-attributes'] === 'TRUE', 'opens the chosen year');
ok(!/@/.test(body.labels.player) && body.labels.player.length === 20, 'the player label holds no address');
ok(lib.townURL('9999') === 'https://chicago.polecat.live/4d/1904/', 'an unknown year opens 1904');
ok(lib.sslipHost('34.1.2.3') === '34-1-2-3.sslip.io', 'the sslip.io host');

// Spot in each zone, then (admin only) on demand.
const fakeG = (outcomes) => {
  const tried = [];
  return { tried, project: 'p',
    insert: async (zone, b) => { tried.push(`${zone}:${b.scheduling.provisioningModel}`); return { ok: true, body: { name: `op-${tried.length}`, status: 'RUNNING' } }; },
    operation: async () => { const o = outcomes.shift(); return { body: o ? { status: 'DONE', error: { errors: [o] } } : { status: 'DONE' } }; } };
};
const noWait = async () => {};
const stockout = { code: 'ZONE_RESOURCE_POOL_EXHAUSTED', message: 'no L4' };
let g = fakeG([stockout, stockout]);
let r = await lib.startMachine(g, { year: '1904', player: 'x', wait: noWait });
ok(r.ok && r.zone === 'us-central1-c' && r.spot && /^[0-9a-f]{48}$/.test(r.token), `Spot moves on to the next zone (${g.tried})`);
const SPOT_TRIES = lib.GPUS.reduce((n, x) => n + x.zones.length, 0);
const everywhere = () => Array.from({ length: SPOT_TRIES }, () => stockout);
ok(lib.ZONES[0].startsWith('us-central1') && lib.ZONES.every((z) => /^(us-|northamerica-northeast)/.test(z)) && lib.ZONES.some((z) => z.startsWith('northamerica-northeast2')), 'L4 zones: Iowa first, then the rest of the US and Canada');
ok(new Set(lib.ZONES).size === lib.ZONES.length && new Set(lib.T4_ZONES).size === lib.T4_ZONES.length, 'no zone is tried twice');
{
  // The image build looks in the starter's own zones, Spot first, so the two never drift apart.
  const build = fs.readFileSync(path.join(STREAM, 'build-image.sh'), 'utf8');
  const list = (name) => (build.match(new RegExp(`^${name}="([^"]*)"`, 'm'))?.[1] ?? '').split(' ');
  ok(list('L4_ZONES').join() === lib.ZONES.join() && list('T4_ZONES').join() === lib.T4_ZONES.join(), 'build-image.sh tries the starter\'s zones in the starter\'s order');
  ok(/try "\$z" g2-standard-4 SPOT/.test(build) && /n1-standard-4 SPOT type=nvidia-tesla-t4/.test(build) && !/g2-standard-4 STANDARD/.test(build), 'the build asks for Spot GPUs, never an on-demand one');
}
g = fakeG(everywhere());
r = await lib.startMachine(g, { year: '1904', player: 'x', wait: noWait });
ok(!r.ok && r.why === 'no capacity' && g.tried.length === SPOT_TRIES && g.tried.every((t) => t.endsWith('SPOT')), 'a player never gets an on-demand machine');
g = fakeG(everywhere());
r = await lib.startMachine(g, { year: '1904', player: 'x', admin: true, wait: noWait });
ok(r.ok && !r.spot && r.gpu === 'l4' && g.tried[SPOT_TRIES] === 'us-central1-a:STANDARD', 'an admin falls back to on demand');
g = fakeG(lib.ZONES.map(() => stockout));
r = await lib.startMachine(g, { year: '1904', player: 'x', wait: noWait });
ok(r.ok && r.spot && r.gpu === 't4' && r.zone === lib.T4_ZONES[0], `no L4 anywhere: a Spot T4 next (${r.gpu} ${r.zone})`);
const t4 = lib.machineBody({ project: 'p', zone: 'us-east4-b', name: 'x', year: '1904', token: 'ab'.repeat(24), player: 'x', gpu: lib.GPUS[1] });
ok(t4.machineType.endsWith('/n1-standard-4') && t4.guestAccelerators[0].acceleratorType === 'zones/us-east4-b/acceleratorTypes/nvidia-tesla-t4' && t4.scheduling.onHostMaintenance === 'TERMINATE' && t4.labels.gpu === 't4', 'a T4 machine carries its accelerator');
ok(!body.guestAccelerators && body.labels.gpu === 'l4', 'an L4 machine has its GPU built in');
g = fakeG([{ code: 'QUOTA_EXCEEDED', message: 'GPUS_ALL_REGIONS' }]);
r = await lib.startMachine(g, { year: '1904', player: 'x', wait: noWait });
ok(!r.ok && r.why === 'quota' && g.tried.length === 1, 'a quota refusal stops at once');
g = fakeG([{ code: 'QUOTA_EXCEEDED', message: "Quota 'NVIDIA_L4_GPUS' exceeded. Limit: 0.0 in region us-east4." }]);
r = await lib.startMachine(g, { year: '1904', player: 'x', wait: noWait });
ok(r.ok && g.tried.length === 2, 'a region\'s own quota only rules out that region');

{
  // One sign-in: a one-hour custom token for the player's own uid, signed through IAM as the
  // Firebase admin account; no account set, or IAM refusing, means no pass (sign in in the stream).
  const c = lib.passClaims({ sa: 'firebase-adminsdk-x@p.iam.gserviceaccount.com', uid: 'U1', now: 1000 });
  ok(c.uid === 'U1' && c.iss === c.sub && c.aud === lib.CUSTOM_TOKEN_AUD && c.exp - c.iat === 3600, 'the pass is the player\'s own account for one hour');
  let asked = '';
  const gi = { call: async (url, init) => { asked = url + ' ' + init.body; return { ok: true, body: { signedJwt: 'aa.bb.cc' } }; } };
  ok(await lib.signInPass(gi, { sa: 'firebase-adminsdk-x@p.iam.gserviceaccount.com', uid: 'U1' }) === 'aa.bb.cc' && /iamcredentials.*signJwt/.test(asked) && /\\"uid\\":\\"U1\\"/.test(asked), 'IAM signs it as the Firebase admin account');
  ok(await lib.signInPass(gi, { sa: '', uid: 'U1' }) === '', 'no Firebase account set: no pass');
  ok(await lib.signInPass({ call: async () => ({ ok: false, status: 403, body: {} }) }, { sa: 's', uid: 'U1' }) === '', 'IAM refusing: no pass');
  const withPass = lib.machineBody({ project: 'p', zone: 'us-central1-a', name: 'n', year: '1904', token: 't', player: 'x', pass: 'aa.bb.cc' });
  const noPass = lib.machineBody({ project: 'p', zone: 'us-central1-a', name: 'n', year: '1904', token: 't', player: 'x' });
  ok(withPass.metadata.items.some((m) => m.key === 'sign-in-pass' && m.value === 'aa.bb.cc') && !noPass.metadata.items.some((m) => m.key === 'sign-in-pass'), 'the pass rides on the machine only when there is one');
  const sess = fs.readFileSync(path.join(STREAM, 'machine/session.sh'), 'utf8');
  ok(/sign-in-pass/.test(sess) && /URL="\$URL#cloud-signin=\$PASS"/.test(sess), 'the machine opens the year with the pass');
  const srv = fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8');
  ok(/signInPass\(g, \{ sa: FIREBASE_SA, uid: p\.uid \}\)/.test(srv) && /uid: claims\.sub/.test(srv), 'the starter makes the pass for the player who pressed the button');
  const setup = fs.readFileSync(path.join(STREAM, 'setup.sh'), 'utf8');
  ok(/roles\/iam\.serviceAccountTokenCreator/.test(setup) && /FIREBASE_SA=\$FIREBASE_SA/.test(setup) && /iamcredentials\.googleapis\.com/.test(setup), 'setup grants the signing and hands the account to the starter');
}
ok(lib.siteFor('https://dev.chicago.polecat.live') === 'https://dev.chicago.polecat.live/4d/dev/' && lib.siteFor('https://chicago.polecat.live') === 'https://chicago.polecat.live/4d/' && lib.siteFor('https://evil.example') === 'https://chicago.polecat.live/4d/'
  && /^https:\/\/dev\.chicago\.polecat\.live\/4d\/dev\/1904\/$/.test(lib.townURL('1904', lib.siteFor(lib.DEV_ORIGIN))), 'the dev preview streams the dev build; anything else the site');
ok(/site: siteFor\(req\.headers\.origin, SITE\)/.test(fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8')), 'the starter opens the town of the page that asked');
ok(lib.gpusFrom('').length === 1 && lib.gpusFrom('')[0].gpu === 'l4' && lib.gpusFrom('l4,t4').length === 2 && lib.gpusFrom('nonsense')[0].gpu === 'l4', 'players get the measured L4 only unless GPUS=l4,t4; a bad setting never leaves them without an L4');
ok(/GPUS=\$\{GPUS:-l4\}/.test(fs.readFileSync(path.join(STREAM, 'setup.sh'), 'utf8')), 'setup deploys L4 only by default');
g = fakeG(lib.ZONES.map(() => stockout));
r = await lib.startMachine(g, { year: '1904', player: 'x', gpus: lib.gpusFrom('l4'), wait: noWait });
ok(!r.ok && g.tried.length === lib.ZONES.length, 'with the T4 dropped, no L4 means no machine');

// ---- The availability probe ----------------------------------------------------------------
ok(lib.refusal("ZONE_RESOURCE_POOL_EXHAUSTED The zone does not have enough resources") === 'stockout'
  && lib.refusal("QUOTA_EXCEEDED Quota 'GPUS_ALL_REGIONS' exceeded") === 'busy'
  && lib.refusal("QUOTA_EXCEEDED Quota 'NVIDIA_T4_GPUS' exceeded. Limit: 0.0 in region northamerica-northeast1") === 'quota'
  && lib.refusal("Invalid value for field 'resource.machineType': does not exist in zone") === 'not offered', 'refusals read as stockout, busy, quota, not offered');
const probeG = (outcomes) => {
  const made = [], removed = [];
  return { made, removed, project: 'p',
    insert: async (zone, b) => { made.push(`${b.labels.gpu}@${zone}:${b.scheduling.provisioningModel}`); return { ok: true, body: { name: 'op', status: 'RUNNING' } }; },
    operation: async () => { const o = outcomes.shift(); return { body: o ? { status: 'DONE', error: { errors: [o] } } : { status: 'DONE' } }; },
    remove: async (zone, name) => { removed.push(name); return { ok: true }; } };
};
const pb = lib.probeBody({ zone: 'us-east4-a', name: 'probe-x', gpu: lib.GPUS[1], spot: true });
ok(pb.labels.app === 'chicago-stream-probe' && pb.scheduling.maxRunDuration.seconds === '600' && pb.scheduling.instanceTerminationAction === 'DELETE'
  && !pb.networkInterfaces[0].accessConfigs && pb.disks[0].initializeParams.diskSizeGb === '10', 'a probe machine: no address, a small disk, gone by itself in ten minutes');
let pg = probeG([stockout, stockout]);
let po = await lib.probe(pg, { wait: noWait });
ok(po.spot?.gpu === 'l4' && po.spot.zone === 'us-central1-c' && po.demand === 'not tried' && pg.removed.length === 1 && pg.made.length === 3, `a free Spot L4 ends the probe, deleted at once (${pg.made})`);
const allSpot = lib.PROBE_ZONES.l4.length + lib.PROBE_ZONES.t4.length;
ok(lib.PROBE_ZONES.l4 === lib.ZONES && lib.PROBE_ZONES.t4 === lib.T4_ZONES && lib.ZONES.some((z) => z.startsWith('northamerica-')), 'the probe looks where the starter looks, Canada included');
pg = probeG(Array.from({ length: allSpot }, () => stockout));
po = await lib.probe(pg, { wait: noWait });
ok(po.spot === null && po.demand?.gpu === 'l4' && pg.made[allSpot].endsWith(':STANDARD') && pg.removed.length === 1, 'no Spot anywhere: on demand is tried, and that machine deleted');
pg = probeG([{ code: 'QUOTA_EXCEEDED', message: "Quota 'GPUS_ALL_REGIONS' exceeded" }]);
po = await lib.probe(pg, { wait: noWait });
ok(po.busy && pg.made.length === 1, 'the project\'s GPU in use: the probe stops and says busy');
const row = lib.probeRow('2026-11-28T00:07:00Z', { spot: { gpu: 't4', zone: 'us-east4-b' }, demand: 'not tried', busy: false, tries: [{ gpu: 'l4', zone: 'us-central1-a', spot: true, outcome: 'stockout' }, { gpu: 't4', zone: 'us-east4-b', spot: true, outcome: 'ok' }] });
ok(row.spot === 't4@us-east4-b' && row.refused.stockout[0] === 'l4@us-central1-a', 'a log row names what was found and what refused');
const sum = lib.probeSummary({ rows: [row, { ...row, spot: 'none', demand: 'none' }, { ...row, busy: true, spot: 'none' }] });
ok(sum.probes === 3 && sum.busy === 1 && sum.spot === 1 && sum.anyMachine === 1 && sum.byZone['t4@us-east4-b'] === 1, `the week's tally (${JSON.stringify(sum)})`);

// ---- Hours -------------------------------------------------------------------------------
const t = Date.parse('2026-12-10T12:00:00Z');
const ledger = { sessions: {
  a: { start: '2026-12-10T09:00:00Z', end: '2026-12-10T09:30:00Z' },
  b: { start: '2026-12-01T00:00:00Z' },
  c: { start: '2026-12-10T11:00:00Z' },
} };
ok(Math.abs(lib.hoursUsed(ledger, t) - 3.5) < 1e-9, `hours: 0.5 closed + 2 capped + 1 running = 3.5 (${lib.hoursUsed(ledger, t)})`);
ledger.sessions.c.spot = false;
ok(Math.abs(lib.usage(ledger, t).dollars - (2.5 * 0.75 + 1 * 1.05)) < 1e-9, `dollars count on-demand hours at their own price (${lib.usage(ledger, t).dollars})`);
ok(lib.SPEND_CAP === 90, `the starter stops at 90 % of the $100 budget (${lib.SPEND_CAP})`);

// ---- The scripts -------------------------------------------------------------------------
for (const f of ['setup.sh', 'build-image.sh', 'machine/provision.sh', 'machine/session.sh']) {
  execFileSync('bash', ['-n', path.join(STREAM, f)]);
  passed++;
}
const all = ['setup.sh', 'build-image.sh', 'machine/provision.sh', 'machine/session.sh', 'starter/lib.mjs', 'starter/server.mjs', 'README.md']
  .map((f) => fs.readFileSync(path.join(STREAM, f), 'utf8')).join('\n');
ok(!/BEGIN (RSA )?PRIVATE KEY|"private_key"|AIza[0-9A-Za-z_-]{30}/.test(all), 'no key in tools/stream');
const session = fs.readFileSync(path.join(STREAM, 'machine/session.sh'), 'utf8');
// Caddy reads a first argument starting with / as a path matcher: `redir / 302` sent players to
// "302" (seen on the first test machine, 2026-11-27). Every redir names its matcher.
ok(/redir \* \/ 302/.test(session) && !/redir \/ /.test(session), 'the link sends the player to / (redir names its matcher)');
// The GPU draws and encodes (2026-11-27: Google's driver lacked GL and NVENC, and a stale CDI list
// hid them from the container, so the town was drawn and encoded by the CPU).
const provision = fs.readFileSync(path.join(STREAM, 'machine/provision.sh'), 'utf8');
ok(/libnvidia-gl-\$DRV-server/.test(provision) && /libnvidia-encode-\$DRV-server/.test(provision), 'the image adds the driver\'s graphics and encoder parts');
ok(/nvidia-ctk cdi generate/.test(session) && /--device \/dev\/nvidia-modeset/.test(session) && /DRI_NODE=\/dev\/dri\/renderD128/.test(session), 'the town container gets the GPU to draw and encode');
ok(/SELKIES_ENABLE_CLIPBOARD=false\|locked/.test(session) && /SELKIES_UI_SHOW_SIDEBAR=false\|locked/.test(session) && /SELKIES_FILE_TRANSFERS=none/.test(session), 'the player gets the town only: no clipboard, side panel or file transfer');
ok(/@ok header_regexp session Cookie chicago_stream=\$TOKEN/.test(session) && /respond "This cloud machine belongs to another session\." 403/.test(session), 'the stream answers only the session cookie');
ok(/-p 127\.0\.0\.1:3000:3000/.test(session), 'the streamer listens only behind Caddy');
ok(/\[\[ "\$TOKEN" =~ \^\[0-9a-f\]\{32,\}\$ \]\]/.test(session), 'the token is checked before it goes into the Caddyfile');
ok(/"\$idle" -ge "\$IDLE"/.test(session) && /\|\| IDLE=600\n/.test(session) && /-ge 300 \] && \[ "\$IDLE" -le 1800 \]/.test(session), 'ten idle minutes end a session, or the five to thirty the console set');
const server = fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8');
ok(/'POST \/probe'[\s\S]*BUDGET_SECRET/.test(server) && /scheduler jobs create http chicago-stream-probe/.test(fs.readFileSync(path.join(STREAM, 'setup.sh'), 'utf8')), 'the probe answers only the scheduler, which setup.sh makes');
ok(/BUDGET_SECRET/.test(server) && /costAmount\) >= Number\(note\.budgetAmount\)/.test(server), 'the budget push stops machines at 100 %');
ok(/usage\(data\)/.test(server) && /SPEND_CAP/.test(server), 'the starter checks the month\'s spending before it starts one');
{
  // Setup's one touch of the Firebase project: Token Creator on its admin account, for the pass.
  const setupSrc = fs.readFileSync(path.join(STREAM, 'setup.sh'), 'utf8');
  const firebaseLines = setupSrc.split('\n').filter((l) => /FIREBASE_PROJECT"/.test(l));
  ok(firebaseLines.length === 2 && /service-accounts list/.test(firebaseLines[0]) && /add-iam-policy-binding "\$FIREBASE_SA"/.test(firebaseLines[1])
    && !/projects add-iam-policy-binding[^\n]*FIREBASE_PROJECT/.test(setupSrc), 'setup touches the Firebase project only to let the starter sign the pass');
}

// ---- T-3795: the owner's list of sessions (the visitors page) ---------------------------
{
  const t0 = Date.parse('2026-11-28T10:00:00Z');
  const iso = (min) => new Date(t0 + min * 60000).toISOString();
  const ledger = { month: '2026-11', sessions: {
    a: { start: iso(0), ready: iso(1), end: iso(30), ended: 'idle', connected: 18, year: '1904', spot: true, gpu: 'l4', zone: 'us-central1-a', uid: 'u1', by: 'player' },
    b: { start: iso(40), ready: iso(41), year: '1871', spot: true, gpu: 'l4', uid: 'u2', by: 'player' },
    c: { start: iso(-300), end: iso(-180), ended: 'nonsense', year: '1835', spot: false, by: 'admin' },
  } };
  const now = t0 + 70 * 60000;
  const rep = lib.sessionsReport(ledger, now);
  ok(rep.rows.map((x) => x.name).join() === 'b,a,c', 'sessions are listed newest first');
  const [b, a, c] = rep.rows;
  ok(a.hours === 0.5 && a.cost === 0.38 && a.waitSeconds === 60 && a.connectedMinutes === 18 && a.ended === 'idle' && !a.live, 'an ended session: length, cost, wait, time connected, how it ended');
  ok(b.live && b.ended === '' && Math.abs(b.hours - 0.5) < 1e-9, 'a live session runs to now');
  ok(c.cost === 2.1 && c.ended === '' && c.uid === '', 'on demand at its own rate; an unknown ending is left blank; no uid before names were kept');
  ok(rep.totals.sessions === 3 && rep.totals.live === 1 && rep.totals.people === 2 && rep.totals.cap === lib.SPEND_CAP, 'the month\'s totals');
  ok(Math.abs(rep.totals.dollars - lib.usage(ledger, now).dollars) < 0.01, 'the report\'s cost is the cost the cap is checked against');
  ok(lib.goneEnding({ start: iso(0) }, t0 + 7200e3) === 'limit' && lib.goneEnding({ start: iso(0) }, t0 + 3600e3) === 'gone', 'a machine found gone at two hours hit the limit; earlier, it went early');
  ok(lib.sameToken('ab'.repeat(24), 'ab'.repeat(24)) && !lib.sameToken('ab'.repeat(24), 'ac'.repeat(24)) && !lib.sameToken('', '') && !lib.sameToken('ab', 'abc'), 'the machine\'s token is checked whole');
  ok(lib.starterURL('chicago-stream-starter-1018543092614.us-central1.run.app') === 'https://chicago-stream-starter-1018543092614.us-central1.run.app'
    && lib.starterURL('evil.example') === '' && lib.starterURL('x.run.app.evil.example') === '', 'only a Cloud Run host is handed to the machine');
  const body = lib.machineBody({ project: 'p', zone: 'us-central1-a', name: 'n', year: '1904', token: 't', player: 'x', starter: 'https://s.run.app' });
  ok(body.metadata.items.some((i) => i.key === 'starter-url' && i.value === 'https://s.run.app'), 'the machine is told where to report its end');
  const srv = fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8');
  ok(/'GET \/sessions'[\s\S]*?if \(!p\.admin\) return \[403/.test(srv), 'only an admin reads the sessions');
  ok(/'POST \/ended'[\s\S]*?sameToken\(token, m\.token\)/.test(srv), 'a machine reports only its own end, by its session token');
  ok(/uid: p\.uid, by:/.test(srv) && !/email: p\.email[^\n]*by:/.test(srv), 'the ledger keeps the player\'s account id, not their address');
  const sess = fs.readFileSync(path.join(STREAM, 'machine/session.sh'), 'utf8');
  ok(/connected=\$\(\(connected \+ 30\)\)/.test(sess) && /"\$STARTER\/ended"/.test(sess) && sess.indexOf('$STARTER/ended') < sess.indexOf('-X DELETE'), 'the machine counts time connected and reports before it deletes itself');
  const vis = fs.readFileSync(path.join(STREAM, '../../renderers/web/js/visitors.js'), 'utf8');
  ok(/fetchSessions\(/.test(vis) && /\/sessions/.test(vis) && Object.keys(lib.ENDINGS).length === 6 && lib.ENDINGS.every((k) => new RegExp(`\\b${k}:`).test(vis)), 'the visitors page shows the sessions and words every ending');
}

// ---- The start-up screen's steps (T-3853) ------------------------------------------------
{
  const boot = await import('../renderers/web/portal/cloud-boot.js');
  ok(JSON.stringify(boot.STAGES) === JSON.stringify(lib.STAGES), 'the start-up screen knows the machine\'s stages in the starter\'s order');
  const sess = fs.readFileSync(path.join(STREAM, 'machine/session.sh'), 'utf8');
  const at = lib.STAGES.map((st) => sess.search(new RegExp(`(guest stage|say) ${st}\\b`)));
  ok(at.every((i) => i > 0), `session.sh reports every stage (${lib.STAGES.filter((_, i) => at[i] < 0).join(', ') || 'all'})`);
  ok(at.slice(0, 4).every((i, k) => k === 0 || i > at[k - 1]), 'session.sh reports its first stages in order');
  ok(/Upgrade: websocket/.test(sess) && /\/websocket"/.test(sess) && /since" -ge 90/.test(sess), 'the machine is ready only once the stream\'s encoder answers, or after 90 s as before');
  const fr = [{ phase: 'auth' }, { phase: 'signed' }, { status: 'STARTING' }, { status: 'PROVISIONING' }, { status: 'STAGING' }, { status: 'RUNNING' },
    ...lib.STAGES.map((stage) => ({ status: 'RUNNING', stage })), { status: 'RUNNING', stage: 'stream', ready: true }].map(boot.frontierOf);
  ok(fr.every((f, i) => i === 0 || f >= fr[i - 1]) && fr.at(-1) === boot.STEPS.length && fr.at(-2) < boot.STEPS.length, `the steps tick in order and finish only at ready (${fr.join(' ')})`);
  ok(fr.every((f) => boot.meterOf(f, 999) < 1 || f === boot.STEPS.length), 'the meter reaches 100 % only at ready');
  ok(boot.meterOf(boot.STEPS.findIndex((x) => x.id === 'boot'), 60, { folded: true }) > boot.meterOf(boot.STEPS.findIndex((x) => x.id === 'boot'), 60), 'a starter without stages: booting carries the machine\'s steps');
  const guestOf = (items) => lib.google({ project: 'p', tokenFn: async () => 'x', fetchFn: async (u) => {
    assert.match(String(u), /getGuestAttributes\?queryPath=chicago%2F$/);
    return { ok: true, status: 200, text: async () => JSON.stringify({ queryValue: { items } }) };
  } });
  ok((await guestOf([{ key: 'ready', value: '0' }, { key: 'stage', value: 'cert' }]).guest('z', 'n')).stage === 'cert' && lib.stageOf({ stage: 'cert' }) === 'cert', 'the starter reads the machine\'s stage');
  ok(lib.stageOf({ stage: '<b>' }) === '' && lib.stageOf({}) === '' && lib.stageOf(undefined) === '', 'a stage the starter does not know is not passed on');
  ok(await guestOf([{ key: 'ready', value: '1' }, { key: 'stage', value: 'stream' }]).ready('z', 'n') === true, 'ready still reads ready=1');
  const srv = fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8');
  ok(/await g\.guest\(m\.zone, m\.name\)/.test(srv) && /zone: m\.zone, status: m\.status, stage: stageOf\(said\), ready/.test(srv), 'GET /status names the machine\'s zone and stage');
}

// ---- Clean addresses: <year>-<four letters>.play.chicago.polecat.live (the owner, 2026-11-28) ---
{
  const D = 'play.chicago.polecat.live';
  const h = lib.playHost('1871', D, Buffer.from([0, 1, 31, 32]));
  ok(h === '1871-ab9a.play.chicago.polecat.live' && /^1904-[a-z0-9]{4}\.play\./.test(lib.playHost('nonsense', D)) && lib.playHost('1904', '') === '', `a session's name: its year and four letters (${h}); none without a zone`);
  ok(!/[lo01]/.test(Array.from({ length: 40 }, () => lib.playHost('1904', D).slice(5, 9)).join('')), 'the letters never mix up l, o, 0 and 1');
  ok(lib.streamHost({ said: h, ip: '34.1.2.3', play: h, domain: D }) === h, 'a machine serving on its clean name is linked by it');
  ok(lib.streamHost({ said: '34-1-2-3.sslip.io', ip: '34.1.2.3', play: h, domain: D }) === '34-1-2-3.sslip.io'
    && lib.streamHost({ said: '', ip: '34.1.2.3', play: h, domain: D }) === '34-1-2-3.sslip.io', 'one that fell back (or an older image saying nothing) is linked by sslip.io');
  ok(lib.streamHost({ said: 'evil.example', ip: '34.1.2.3', play: 'evil.example', domain: D }) === '34-1-2-3.sslip.io'
    && lib.streamHost({ said: '1904-zzzz.play.chicago.polecat.live', ip: '34.1.2.3', play: h, domain: D }) === '34-1-2-3.sslip.io', 'a name that is not this machine\'s own clean name is never handed out');
  const body = lib.machineBody({ project: 'p', zone: 'us-central1-a', name: 'n', year: '1871', token: 't', player: 'x', play: h });
  ok(body.metadata.items.some((i) => i.key === 'play-host' && i.value === h), 'the machine is told its clean name');
  const live = [{ name: 'a', play: h, ip: '34.1.2.3' }, { name: 'b', play: '', ip: '34.9.9.9' }];
  const stale = lib.staleRecords([{ host: h, ip: '34.1.2.3' }, { host: '1904-gone.' + D, ip: '34.5.5.5' }, { host: h, ip: '34.7.7.7' }], live);
  ok(stale.length === 2 && stale.every((r) => r.ip !== '34.1.2.3'), 'records of gone machines (or a moved address) are tidied away, a live one kept');
  const calls = [];
  const gz = lib.google({ project: 'p', tokenFn: async () => 'T', fetchFn: async (url, init = {}) => { calls.push([init.method || 'GET', String(url), init.body || '']); return { ok: true, status: 200, text: async () => '{"rrsets":[{"name":"' + h + '.","rrdatas":["34.1.2.3"]}]}' }; } });
  await gz.addRecord('play-chicago', h, '34.1.2.3');
  await gz.removeRecord('play-chicago', h);
  const recs = await gz.records('play-chicago');
  ok(calls[0][0] === 'POST' && calls[0][1] === 'https://dns.googleapis.com/dns/v1/projects/p/managedZones/play-chicago/rrsets'
    && JSON.parse(calls[0][2]).ttl === 60 && JSON.parse(calls[0][2]).name === `${h}.` && JSON.parse(calls[0][2]).rrdatas[0] === '34.1.2.3', 'one A record a machine, a minute\'s TTL');
  ok(calls[1][0] === 'DELETE' && calls[1][1].endsWith(`/rrsets/${encodeURIComponent(h + '.')}/A`) && recs[0].host === h && recs[0].ip === '34.1.2.3', 'and it is deleted by name; the zone lists back');
  const srv = fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8');
  ok(/play: playHost\(year, PLAY_DOMAIN\)/.test(srv) && /'POST \/stop'[\s\S]*?unname\(m\)/.test(srv) && /'POST \/ended'[\s\S]*?unname\(m\)/.test(srv) && /await tidyNames\(running\)/.test(srv), 'the starter names each machine and takes the name away when it ends');
  ok(/streamHost\(\{ said: said\.host/.test(srv) && !/sslipHost\(m\.ip\)/.test(srv), 'the link is the host the machine said answered');
  const sess = fs.readFileSync(path.join(STREAM, 'machine/session.sh'), 'utf8');
  ok(/dig \+short \+norecurse @"\$ns" "\$PLAY" A/.test(sess) && /SITES="\$PLAY, \$SSLIP"/.test(sess) && /https_ok=1; guest host "\$HOST"/.test(sess) && /guest ready 1/.test(sess), 'the machine serves its clean name once the zone says it is out, and says which name answered');
  ok(/"\$i" -ge 40 \] && answers "\$SSLIP"/.test(sess), 'no certificate for the clean name in two minutes: the sslip.io name');
  const setup = fs.readFileSync(path.join(STREAM, 'setup.sh'), 'utf8');
  ok(/roles\/dns\.admin/.test(setup) && /PLAY_ZONE=\$PLAY_ZONE/.test(setup) && /dns\.googleapis\.com/.test(setup), 'setup lets the starter write the zone and tells it the zone');
  ok(/dnsutils/.test(fs.readFileSync(path.join(STREAM, 'machine/provision.sh'), 'utf8')), 'the image has dig');
}

// ---- The launch page's cloud button ------------------------------------------------------
const { startCloud } = await import('../renderers/web/portal/launch-access.js');
const account = { idToken: async () => 'T' };
r = await startCloud({ year: '1904', account, config: {} });
ok(!r.ok && /opening soon/.test(r.title), 'no starter configured: opening soon');
let polls = 0;
const starter = async (url, init) => {
  assert.equal(init.headers.Authorization, 'Bearer T');
  if (String(url).endsWith('/start')) { assert.equal(JSON.parse(init.body).year, '1835'); return { status: 200, json: async () => ({ ok: true, name: 'stream-1', status: 'STARTING' }) }; }
  polls++;
  return { status: 200, json: async () => (polls < 3 ? { ok: true, status: 'RUNNING', ready: false } : { ok: true, status: 'RUNNING', ready: true, link: `https://34-1-2-3.sslip.io/?k=${'ab'.repeat(24)}` }) };
};
const seen = [];
r = await startCloud({ year: '1835', account, config: { streamStarter: 'https://s.run.app/' }, fetchFn: starter, wait: noWait, progress: (s, st) => seen.push(st) });
ok(r.ok && r.link.startsWith('https://34-1-2-3.sslip.io/?k=') && polls === 3 && seen.length === 3, 'it waits for ready and hands back the link');
ok(r.gpu === 'l4' && /L4 GRAPHICS · FULL DETAIL/.test(r.machine), `the player is told what machine they got (${r.machine})`);
r = await startCloud({ year: '1835', account, config: { streamStarter: 'https://s.run.app' }, wait: noWait,
  fetchFn: async (url) => (String(url).endsWith('/start') ? { status: 200, json: async () => ({ ok: true, name: 'n', gpu: 't4' }) } : { status: 200, json: async () => ({ ok: true, ready: true, gpu: 't4', link: `https://34-1-2-3.sslip.io/?k=${'ab'.repeat(24)}` }) }) });
ok(r.ok && /T4 GRAPHICS · AN OLDER CARD/.test(r.machine), 'a T4 is named as the older card');
ok(/CLOUD MACHINE READY · \$\{r\.machine/.test(fs.readFileSync(path.join(STREAM, '../../renderers/web/portal/launch.js'), 'utf8')), 'the launch page shows it before the stream opens');
r = await startCloud({ year: '1835', account, config: { streamStarter: 'https://s.run.app' }, wait: noWait,
  fetchFn: async (url) => (String(url).endsWith('/start') ? { status: 200, json: async () => ({ ok: true, name: 'n' }) } : { status: 200, json: async () => ({ ok: true, ready: true, link: 'https://evil.example/' }) }) });
ok(!r.ok, 'a link that is not an sslip.io stream is never followed');
{
  const { STREAM_LINK } = await import('../renderers/web/portal/launch-access.js');
  const k = `?k=${'ab'.repeat(24)}`;
  ok(STREAM_LINK.test(`https://1904-k7m2.play.chicago.polecat.live/${k}`) && STREAM_LINK.test(`https://34-1-2-3.sslip.io/${k}`)
    && !STREAM_LINK.test(`https://1904-k7m2.play.chicago.polecat.live.evil.example/${k}`) && !STREAM_LINK.test(`https://evil.play.chicago.polecat.live/${k}`), 'a clean play.chicago.polecat.live name is followed; look-alikes are not');
}
r = await startCloud({ year: '1835', account, config: { streamStarter: 'https://s.run.app' }, fetchFn: async () => ({ status: 429, json: async () => ({ ok: false, why: 'busy', message: 'All 1 cloud machine is in use.' }) }) });
ok(!r.ok && r.title === 'Every cloud machine is in use', 'busy is said plainly');

// ---- a machine that went early is reported (the owner, 2026-11-30) ------------------------
{
  const s = { start: '2026-11-30T17:00:00Z', end: '2026-11-30T17:34:10Z', year: '1904', spot: true, gpu: 'l4', zone: 'us-central1-a', uid: 'u-bill', by: 'player', site: 'live', ended: 'gone' };
  const w = lib.lostMachineWrite({ name: 'stream-1904-ab12', s });
  const { BUG_FIELDS, BUG_LIMITS } = await import('../renderers/web/js/bug-report.js');
  const keys = [...Object.keys(w.update.fields), ...w.updateTransforms.map((t) => t.fieldPath)];
  ok(JSON.stringify(keys.slice().sort()) === JSON.stringify(BUG_FIELDS.slice().sort()), 'a lost machine is a bug row with exactly the browser report\'s fields, so the console reads it the same');
  ok(Object.entries(w.update.fields).every(([k, v]) => v.stringValue.length <= BUG_LIMITS[k]), 'every field within the report\'s limits');
  ok(w.update.name.endsWith('/documents/bugs/machine-stream-1904-ab12') && w.currentDocument.exists === false, 'one row per machine, never written twice');
  ok(w.update.fields.kind.stringValue === 'machine' && w.update.fields.uid.stringValue === 'u-bill' && w.update.fields.year.stringValue === '1904', 'kind machine, the player\'s account and the year');
  ok(/34 minutes into the session/.test(w.update.fields.comment.stringValue) && /L4 · us-central1-a/.test(w.update.fields.device.stringValue), 'it says how long it ran and where');
  ok(w.update.fields.site.stringValue === 'live' && lib.lostMachineWrite({ name: 'n', s: { ...s, site: 'dev' } }).update.fields.site.stringValue === 'dev', 'live or dev, as the player started it');
  // Filed as the Firebase admin account through the sign-in pass's own grant; best effort.
  const calls = [];
  const g = { call: async (url, init) => { calls.push(url); return { ok: true, body: { accessToken: 'tok' } }; } };
  const sent = [];
  const n = await lib.reportLost(g, { sa: 'firebase-adminsdk@p.iam.gserviceaccount.com', lost: [{ name: 'm1', s }, { name: 'm2', s }], fetchFn: async (url, init) => { sent.push({ url, init }); return { ok: true }; } });
  ok(n === 2 && /:generateAccessToken$/.test(calls[0]) && sent.every((x) => x.init.headers.Authorization === 'Bearer tok' && /documents:commit$/.test(x.url)), 'reportLost files each one with a five-minute Firestore token');
  ok(await lib.reportLost(g, { sa: '', lost: [{ name: 'm1', s }], fetchFn: async () => { throw new Error('no'); } }) === 0
    && await lib.reportLost({ call: async () => { throw new Error('down'); } }, { sa: 'x', lost: [{ name: 'm1', s }] }) === 0, 'and never throws');
  const server = fs.readFileSync(path.join(STREAM, 'starter/server.mjs'), 'utf8');
  const sweep = server.slice(server.indexOf('async function sweep()'), server.indexOf('\n}\n', server.indexOf('async function sweep()')));
  ok(/lost = \[\];/.test(sweep) && /s\.ended === 'gone'\) lost\.push/.test(sweep) && /reportLost\(g, \{ sa: FIREBASE_SA, lost \}\)/.test(sweep), 'the sweep reports only sessions gone early, not the two-hour limit');
  ok(/'POST \/sweep': async \(req, url\) => \{\n\s+if \(!env\.BUDGET_SECRET \|\| url\.searchParams\.get\('secret'\) !== env\.BUDGET_SECRET\) return \[403/.test(server), '/sweep answers only the scheduler\'s secret');
  ok(/chicago-stream-sweep[\s\S]*--schedule "\*\/5 \* \* \* \*"[\s\S]*\/sweep\?secret=/.test(fs.readFileSync(path.join(STREAM, 'setup.sh'), 'utf8')), 'setup.sh calls it every five minutes');
  const fn = fs.readFileSync(path.join(HERE, '../firebase/functions/index.js'), 'utf8');
  ok(/\['bug', 'crash', 'context', 'machine'\]\.includes\(report\.kind\)/.test(fn) && /k === 'machine'/.test(fn) && /visitors\/\$\{report\.uid\}/.test(fn), 'the function emails it like a crash (the automatic cap), naming the player');
}

console.log(`PASS stream starter: ${passed} checks (tokens, rights as the player, the machine, zones and on demand, hours and dollars, scripts, the cloud button)`);
