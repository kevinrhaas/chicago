#!/usr/bin/env node
/**
 * Console phase 2, Control (owner, 2026-11-30): blocks, roles beyond cloud play and admin,
 * deleting a person's data everywhere, how long reports and entries are kept, and the audit log.
 *
 * Holds: what js/control-store.js writes to the rules' field lists in docs/SIGN-IN.md; the rules
 * themselves (nobody blocks the owner or themself, only the owner blocks an admin, only the owner
 * deletes a person's data or sets retention, the audit log is add-only, staff only READ the four
 * lists); the sign-in gate's and the cloud starter's refusal of a blocked address (both fail
 * open); the function's decisions (firebase/functions/control-plan.js) and that its erasure
 * covers every collection Delete my saved data does; and that every console change asks first
 * and writes the audit log, which never blocks the change.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

const store = await import('../renderers/web/js/control-store.js');
const blocks = await import('../renderers/web/js/blocks.js');
const plan = await import('../firebase/functions/control-plan.js');
const starter = await import('./stream/starter/lib.mjs');
const { RIGHTS, RIGHT_WORD } = await import('../renderers/web/js/launch-rights.js');
const { ACCOUNT_DOCS, ACCOUNT_ROWS, ACCOUNT_TREES, ACCOUNT_CLASSES, ACCOUNT_BY_EMAIL } = await import('../renderers/web/js/student-data.js');

// ---- the rules' text ---------------------------------------------------------------------------
const doc = read('docs/SIGN-IN.md');
const block = (marker) => { const at = doc.indexOf(marker); assert.ok(at > 0, marker); return doc.slice(at, doc.indexOf('\n    }\n', at)); };
const listIn = (text) => /hasOnly\(\[([^\]]*)\]\)/.exec(text)[1].match(/'([^']+)'/g).map((s) => s.slice(1, -1)).sort();
const R = 'projects/p/databases/(default)/documents';
const sent = (w) => [...Object.keys(w.update.fields), ...(w.updateTransforms || []).map((t) => t.fieldPath)].sort();

{
  const fn = block('function blockFields(d, email)');
  ok(JSON.stringify(sent(store.blockWrite(R, { email: 'A@X.org', reason: 'r', until: '2026-12-01T00:00:00Z', disable: true, by: 'o@x.org' }))) === JSON.stringify(listIn(fn)), 'a block sends exactly its rule\'s fields');
  ok(!('until' in store.blockWrite(R, { email: 'a@x.org' }).update.fields), 'no end date: no until (the rule allows it absent)');
  ok(store.blockWrite(R, { email: 'A@X.org ' }).update.name.endsWith('/blocks/a@x.org'), 'named by the address in lower case');
  ok(/d\.by == myEmail\(\) && d\.at == request\.time/.test(fn) && /words\(d\.reason, 300\)/.test(fn) && store.REASON_MAX === 300, 'by the writer themself, at the server\'s time, a short reason');
  const rule = block('match /blocks/{email}');
  ok(/allow get: if \(verified\(\) && myEmail\(\) == email\) \|\| isAdmin\(\) \|\| isSupport\(\);/.test(rule), 'the blocked person reads only their own row (the gate and the starter read it)');
  ok(/allow list: if isAdmin\(\) \|\| isSupport\(\);/.test(rule) && /allow create, update: if \(isAdmin\(\) \|\| isSupport\(\)\) && blockable\(email\)/.test(rule) && /allow delete: if \(isAdmin\(\) \|\| isSupport\(\)\) && blockable\(email\);/.test(rule), 'admins and support list, write and lift blocks');
  const able = block('function blockable(email)');
  ok(/email != 'OWNER_EMAIL'/.test(able) && /email != myEmail\(\)/.test(able) && /\(!heldAdmin\(email\) \|\| isOwner\(\)\)/.test(able), 'nobody blocks the owner or themself; only the owner blocks an admin');

  const er = block('match /erasures/{id}');
  ok(JSON.stringify(sent(store.erasureWrite(R, { email: 'a@x.org', uid: 'u', account: true, by: 'o@x.org' }))) === JSON.stringify(listIn(er)), 'an erasure sends exactly its rule\'s fields');
  ok(/allow create: if isOwner\(\)/.test(er) && /allow get, list: if isAdmin\(\);/.test(er) && !/allow (update|delete|write)/.test(er), 'only the owner asks for one; admins read; nobody changes one');

  const set = block('match /settings/{doc}');
  ok(JSON.stringify(sent(store.retentionWrite(R, { bugsDays: 180, visitsDays: 0, by: 'o@x.org' }))) === JSON.stringify(listIn(set)), 'the retention setting sends exactly its rule\'s fields');
  ok(/allow create, update: if isOwner\(\) && doc == 'retention'/.test(set) && /allow get: if isStaff\(\);/.test(set) && !/delete/.test(set), 'only the owner sets it; staff read it');
  ok(store.retentionWrite(R, { bugsDays: 180, visitsDays: 0 }).update.fields.bugsDays.integerValue === '180', 'days are integers, as `is int` wants');
  ok(/v == 0 \|\| \(v >= 30 && v <= 3650\)/.test(doc) && store.RETENTION_MIN === 30 && store.RETENTION_MAX === 3650, 'the rules and the page agree: 0, or 30 to 3650 days');

  const au = block('match /audit/{id}');
  ok(JSON.stringify(sent(store.auditWrite(R, { by: 'o@x.org', action: 'block', target: 't', detail: 'd' }))) === JSON.stringify(listIn(au)), 'an audit row sends exactly its rule\'s fields');
  ok(/allow get, list: if isAdmin\(\);/.test(au) && !/allow (update|delete|write)/.test(au) && /request\.resource\.data\.by == myEmail\(\)/.test(au), 'add-only, by the writer themself; admins read');
  const actions = JSON.parse(`[${/action in \[([^\]]*)\]/.exec(au)[1].replace(/'/g, '"')}]`);
  ok(JSON.stringify(actions) === JSON.stringify(store.ACTIONS), 'the rules accept exactly the actions the console writes');
  ok(store.auditWrite(R, { by: 'o', action: 'grant' }).currentDocument.exists === false, 'a new row, never over another');

  // Roles.
  ok(JSON.stringify(RIGHTS) === '["cloud","admin","support","viewer","preview","teacher"]' && RIGHT_WORD.support === 'support' && RIGHT_WORD.viewer === 'viewer', 'support and viewer beside cloud play and admin');
  ok(/d\.rights\.size\(\) <= 6\n\s+&& d\.rights\.hasOnly\(\['cloud', 'admin', 'support', 'viewer', 'preview', 'teacher'\]\)/.test(doc), 'the rules take the six rights (T-3956 preview, T-3934 teacher)');
  const staff = block('function isStaff()');
  ok(/isOwner\(\) \|\| hasRight\('admin'\) \|\| hasRight\('support'\) \|\| hasRight\('viewer'\)/.test(staff), 'staff: the owner, admins, support and viewers');
  ok(doc.indexOf('function hasRight(r)') < doc.indexOf('match /visitors/{uid}') && /email_verified == true/.test(block('function hasRight(r)')), 'a role is read from a verified address, defined before the reads that use it');
  for (const c of ['visitors/{uid}', 'visits/{id}', 'messages/{id}', 'bugs/{id}']) {
    const m = block(`match /${c}`);
    ok(/\n\s+allow read: if isStaff\(\);/.test(m) && !/isStaff\(\)[^\n]*(delete|create|update)|(delete|create|update)[^\n]*isStaff\(\)/.test(m), `staff read ${c.split('/')[0]}, and write nothing new there`);
  }
  ok(!/allow list: if isAdmin\(\) \|\| isStaff|match \/access\/\{email\} \{[^}]*isStaff/.test(doc), 'the rights list stays admins\' (the starter reads "may list access" as admin)');
  ok(!/@/.test(doc.slice(doc.indexOf('// Console phase 2 (Control, owner'), doc.indexOf('match /launch/{doc}')).replace(/OWNER_EMAIL/g, '')), 'no address in the new rules but the owner placeholder');
}

// ---- pure helpers ------------------------------------------------------------------------------
{
  const now = Date.parse('2026-11-30T12:00:00Z');
  ok(store.blockActive({ until: '' }, now) && store.blockActive({ until: '2026-12-01T00:00:00Z' }, now) && !store.blockActive({ until: '2026-11-29T00:00:00Z' }, now) && !store.blockActive(null), 'a block stands with no end, or before its end');
  ok(store.cleanDays('0') === 0 && store.cleanDays('180') === 180 && store.cleanDays('7') === null && store.cleanDays('4000') === null && store.cleanDays('1.5') === null && store.cleanDays('') === null, 'days: 0 or 30 to 3650, whole');
  ok(store.untilFromDate('2026-12-05').startsWith('2026-12-06T05:59:59') && store.untilFromDate('soon') === '', 'an end date is the end of that day in Chicago');
  const soon = store.expiringSoon([{ email: 'a', until: '2026-12-03T00:00:00Z' }, { email: 'b', until: '2027-01-30T00:00:00Z' }, { email: 'c', until: '' }, { email: 'd', until: '2026-11-01T00:00:00Z' }], now);
  ok(soon.map((b) => b.email).join() === 'a', 'Needs attention: blocks ending within a week, not open-ended or ended ones');
  const rows = [{ action: 'grant', by: 'o', target: 'x@y', at: '2026-11-01T00:00:00Z' }, { action: 'block', by: 'o', target: 'z@y', detail: 'spam', at: '2026-11-02T00:00:00Z' }];
  ok(store.auditShown(rows).map((r) => r.action).join() === 'block,grant' && store.auditShown(rows, { action: 'grant' }).length === 1 && store.auditShown(rows, { q: 'SPAM' }).length === 1, 'the audit log: newest first, by action, by search');
}

// ---- the gate refuses a blocked address (and fails open) ----------------------------------------
{
  const now = Date.parse('2026-11-30T12:00:00Z');
  const fake = (res) => async (url, init) => { assert.equal(init.headers.Authorization, 'Bearer T'); assert.ok(String(url).endsWith('/blocks/ann%40school.org')); if (res instanceof Error) throw res; return res; };
  const row = (until) => ({ ok: true, status: 200, json: async () => ({ fields: { email: { stringValue: 'ann@school.org' }, ...(until ? { until: { timestampValue: until } } : {}) } }) });
  const r1 = await blocks.readOwnBlock({ projectId: 'p', idToken: 'T', email: 'Ann@School.org', fetchFn: fake(row('')), now });
  ok(r1.blocked, 'a standing block is read with the person\'s own token');
  ok(!(await blocks.readOwnBlock({ projectId: 'p', idToken: 'T', email: 'ann@school.org', fetchFn: fake(row('2026-11-01T00:00:00Z')), now })).blocked, 'an ended block lets them in');
  for (const [res, why] of [[{ ok: false, status: 404, json: async () => ({}) }, 'no block'], [{ ok: false, status: 403, json: async () => ({}) }, 'an unverified address or rules not yet published'], [new Error('offline'), 'offline']]) {
    ok(!(await blocks.readOwnBlock({ projectId: 'p', idToken: 'T', email: 'ann@school.org', fetchFn: fake(res), now })).blocked, `fails open: ${why}`);
  }
  ok(await blocks.blockedOut({ gate: {}, user: { isAnonymous: true, email: '' }, projectId: 'p' }) === false, 'an email-only sign-in is not looked up');
  const signIn = read('renderers/web/js/sign-in.js');
  const calls = [...signIn.matchAll(/await blockedOut\(/g)].map((m) => m.index);
  ok(calls.length === 2, 'the gate checks after a returning sign-in and after a new one');
  ok(calls.every((at) => signIn.indexOf('enter(', at) - at < 260), 'each check comes before the visit is recorded and the year entered');
  ok(blocks.BLOCKED_TEXT === 'This account cannot enter 4D Chicago. If you think this is a mistake, use the contact page.', 'the refusal says it plainly and points to the contact page');
}

// ---- the cloud starter refuses a blocked address --------------------------------------------------
{
  const now = Date.parse('2026-11-30T12:00:00Z');
  const fs2 = ({ blocked = false, cloud = true } = {}) => async (url) => {
    const u = String(url);
    if (u.endsWith(':runQuery')) return { ok: false, json: async () => [] };
    if (u.includes('/blocks/')) return blocked ? { ok: true, json: async () => ({ fields: { email: { stringValue: 'ann@school.org' } } }) } : { ok: false, status: 404, json: async () => ({}) };
    if (u.includes('/access/')) return { ok: cloud, json: async () => ({ fields: { rights: { arrayValue: { values: [{ stringValue: 'cloud' }] } } } }) };
    return { ok: true, json: async () => ({ fields: { ready: { booleanValue: true } } }) };
  };
  ok((await starter.rightsOf({ token: 'T', email: 'ann@school.org', fetchFn: fs2({ blocked: true }) })).blocked === true, 'the starter reads the block as the player');
  ok(!('blocked' in (await starter.rightsOf({ token: 'T', email: 'ann@school.org', fetchFn: fs2() }))), 'no block, no flag');
  ok(starter.blockStands({}, now) && !starter.blockStands({ until: { timestampValue: '2026-11-01T00:00:00Z' } }, now) && !starter.blockStands(null), 'an ended block no longer stands');
  ok(!(await starter.blockedOf({ token: 'T', email: 'a@b.co', fetchFn: async () => { throw new Error('x'); } })), 'a failed read is not a block');
  const server = read('tools/stream/starter/server.mjs');
  const start = server.slice(server.indexOf("'POST /start'"));
  ok(/if \(p\.blocked\) return \[403, \{ ok: false, why: 'blocked'/.test(start) && start.indexOf('p.blocked') < start.indexOf('startMachine('), '/start answers 403 blocked before a machine is asked for');
  ok(/blocked: \{ title: 'This account cannot use cloud play'/.test(read('renderers/web/portal/launch-access.js')), 'the launch page says so in words');
}

// ---- the function's decisions ----------------------------------------------------------------------
{
  const now = Date.parse('2026-11-30T12:00:00Z');
  const on = { disable: true }; const off = { disable: false };
  ok(plan.accountMove(null, on, now) === 'disable' && plan.accountMove(off, on, now) === 'disable', 'a block that says disable disables the account');
  ok(plan.accountMove(on, null, now) === 'enable' && plan.accountMove(on, off, now) === 'enable' && plan.accountMove(on, { disable: true, until: '2026-11-01T00:00:00Z' }, now) === 'enable', 'lifted, ended or softened: enabled again');
  ok(plan.accountMove(null, off, now) === 'none' && plan.accountMove(off, null, now) === 'none', 'an account this never disabled is left alone');
  const c = plan.cutoffs({ bugsDays: 180, visitsDays: 0 }, now);
  ok(c.bugs === now - 180 * 86400000 && c.visits === 0 && plan.cutoffs({ bugsDays: 3 }, now).bugs === 0 && plan.cutoffs(undefined, now).visits === 0, 'retention: 0, unset or out of range keeps everything');
  ok(ACCOUNT_DOCS.every((x) => plan.ERASE.uidDocs.includes(x)) && ACCOUNT_ROWS.every((x) => plan.ERASE.uidRows.includes(x))
    && Object.keys(ACCOUNT_TREES).every((x) => plan.ERASE.trees.includes(x)) && ACCOUNT_CLASSES.every((x) => plan.ERASE.classes.includes(x))
    && ACCOUNT_BY_EMAIL.every((x) => plan.ERASE.emailDocs.includes(x)), 'erasing covers every collection Delete my saved data does');
  ok(plan.ERASE.emailRows.includes('messages') && plan.ERASE.emailRows.includes('invites') && plan.ERASE.kept.includes('blocks') && plan.ERASE.kept.includes('audit'), 'and their messages and invitations; the block and the audit log stay');
  ok(JSON.stringify(plan.erasureResult({ visits: 3, bugs: 0 })) === '{"status":"done","counts":{"visits":3},"error":""}' && plan.erasureResult({}, 'x').status === 'failed', 'the erasure row says done or failed, with what went');
  const fn = read('firebase/functions/control.js');
  const triggers = [...fn.matchAll(/document: '([a-z]+)\/\{[a-z]+\}'/g)].map((m) => m[1]).sort();
  ok(triggers.join() === 'blocks,erasures' && /onSchedule\(\{[^}]*schedule: 'every day 04:00', timeZone: 'America\/Chicago'/.test(fn), 'triggers on blocks and erasures, and a daily sweep');
  ok(/updateUser\(uid, \{ disabled: move === 'disable' \}\)/.test(fn) && /revokeRefreshTokens\(uid\)/.test(fn), 'disabling signs them out everywhere');
  ok(/export \{ chicagoBlock, chicagoErase, chicagoRetention \} from '\.\/control\.js';/.test(read('firebase/functions/index.js')), 'index.js exports them');
  ok(!/@[a-z0-9-]+\.[a-z]/i.test(fn) && !/defineSecret|RESEND/.test(fn), 'no address and no secret in the function');
}

// ---- the console: asks first, writes the audit log, never blocks on it -----------------------------
{
  const js = read('renderers/web/js/console-control.js');
  const body = (name) => js.slice(js.indexOf(`async function ${name}(`), js.indexOf('\n}\n', js.indexOf(`async function ${name}(`)));
  for (const [name, call, action] of [['doBlock', 'setBlock(', 'block'], ['doUnblock', 'removeBlock(', 'unblock'], ['doErase', 'startErasure(', 'erase']]) {
    const b = body(name);
    ok(/await ctx\.ui\.confirmDialog\(\{[\s\S]*danger: true/.test(b) && b.indexOf('confirmDialog') < b.indexOf(call), `${name} asks first (danger), naming who`);
    ok(b.includes(`audit('${action}'`), `${name} writes the audit log`);
  }
  ok(/f\.matches\(\)/.test(js) && /emailId\(addr\.value\) === emailId\(again\.value\)/.test(js) && /go\.disabled = true;\n\s+f\.addr\.oninput = f\.again\.oninput/.test(js), 'deleting a person\'s data needs the address typed again');
  const keep = js.slice(js.indexOf('function keepTab('), js.indexOf('function auditTab('));
  ok(keep.indexOf('confirmDialog') < keep.indexOf('setRetention(') && keep.includes("audit('retention'"), 'the keep-for setting asks first and is logged');
  const con = read('renderers/web/js/console.js');
  for (const [fn, action] of [['saveRights', 'grant'], ['letPersonIn', 'let-in'], ['dropWaiting', 'waitlist-remove'], ['endSession', 'stop'], ['resume', 'resume'], ['toggleCloud', 'cloud-open']]) {
    const b = con.slice(con.indexOf(`async function ${fn}(`), con.indexOf('\n}\n', con.indexOf(`async function ${fn}(`)));
    ok(b.includes(`audit(${action === 'cloud-open' ? "ready ? 'cloud-open'" : `'${action}'`}`), `console.js ${fn} writes the audit log`);
  }
  ok(/RIGHTS\.map\(box\)/.test(con) && /RIGHTS\.filter\(\(r, i\) => boxes\[i\]/.test(con), 'the rights form offers every role');
  // Best effort: a refused write says so and returns; it never throws.
  const { bindAudit, audit } = await import('../renderers/web/js/console-audit.js');
  const toasts = [];
  bindAudit({ projectId: 'p', account: { email: 'o@x.org', idToken: async () => { throw new Error('no'); } }, toast: (t) => toasts.push(t) });
  ok((await audit('block', 'a@b.co')) === false && toasts[0] === 'Not written to the audit log', 'a failed audit write is said, and the change stands');
  ok((await audit('not-an-action')) === false && toasts.length === 1, 'an unknown action is never written');
  const demo = [];
  bindAudit({ demo: true, account: { email: 'owner@example.com' }, onDemoRow: (r) => demo.push(r) });
  ok((await audit('grant', 'x@example.com', 'cloud')) && demo[0].action === 'grant', '?demo adds the row to the sample log');
  for (const f of ['renderers/web/js/console-control.js', 'renderers/web/js/control-store.js', 'renderers/web/js/console-audit.js', 'renderers/web/js/blocks.js']) {
    ok(!/apiKey|private_?key|FAL_KEY|ELEVENLABS|RESEND_|BUDGET_SECRET/i.test(read(f)), `${path.basename(f)} reads no key or secret`);
  }
  ok(!/[A-Za-z0-9._%+-]+@(?!example\.(com|org))[A-Za-z0-9-]+\.[a-z]{2,}/.test(js.replace(/name@example\.com/g, '')), 'demo rows use example.com and example.org only');
}

// ---- docs ---------------------------------------------------------------------------------------------
{
  const policy = read('docs/STUDENT-DATA.md');
  for (const c of ['blocks', 'erasures', 'audit', 'settings']) ok(policy.includes(`| \`${c}/`), `docs/STUDENT-DATA.md lists ${c}`);
  ok(/Control \(phase 2/.test(doc), 'docs/SIGN-IN.md describes phase 2');
}

console.log(`test_console_control: ${n} checks passed`);
