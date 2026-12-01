/**
 * test_console_costs_emulator.mjs: console phase 3's rules (register/<id> and costs/<month> in
 * docs/SIGN-IN.md), run for real against the Firestore emulator through js/costs-data.js.
 *
 * NOT a gate step (the gate has no Java). tools/test_console_costs.mjs holds the writes to the
 * rules' text in the gate. Set up as tools/test_classes_emulator.mjs says, then:
 *
 *   (cd /tmp/fb && npx firebase emulators:exec --only firestore --project demo-test \
 *     "node $PWD/tools/test_console_costs_emulator.mjs")
 */
import assert from 'node:assert/strict';
const D = await import('../renderers/web/js/costs-data.js');
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const PROJECT = 'demo-test';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (uid, email, { provider = 'google.com', verified = true } = {}) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, sub: uid, user_id: uid,
  iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600, auth_time: Math.floor(Date.now() / 1000),
  ...(email ? { email, email_verified: verified } : {}), firebase: { sign_in_provider: provider, identities: {} } })}.`;
const fetchFn = (url, init) => fetch(String(url).replace('https://firestore.googleapis.com', `http://${HOST}`), init);
const who = (uid, email) => ({ uid, email, method: 'google', idToken: async () => tokenFor(uid, email) });
const as = (account) => ({ projectId: PROJECT, account, fetchFn });
const root = `projects/${PROJECT}/databases/(default)/documents`;
const commitAs = (account, writes) => account.idToken().then((t) => fetchFn(`https://firestore.googleapis.com/v1/${root}:commit`, {
  method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) }));
await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
const owner = who('o1', 'owner@example.com'), ann = who('a1', 'ann@school.org');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok((await D.saveStartingKeys(as(owner))).ok, 'the owner loads the starting list');
const keys = await D.listKeys(as(owner));
ok(keys.length === D.STARTING_KEYS.length, `and reads it back (${keys.length})`);
await assert.rejects(D.listKeys(as(ann)), /denied/); n++;
ok(!(await D.saveKey({ ...as(ann), input: { name: 'x' } })).ok, 'nor write it');
ok((await D.saveKey({ ...as(owner), id: 'fal-key', input: { ...keys.find((k) => k.id === 'fal-key'), expires: '2027-01-31' } })).ok, 'the owner edits a row');
// What the page refuses, the rules refuse too, sent raw.
const raw = (fields) => commitAs(owner, [{ update: { name: `${root}/register/raw`, fields }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }]);
const S = (v) => ({ stringValue: v });
const good = { name: S('X'), kind: S(''), where: S(''), rotatedBy: S(''), lastRotated: S(''), expires: S(''), note: S(''), by: S('owner@example.com') };
ok((await raw(good)).ok, 'a plain raw row passes');
ok(!(await raw({ ...good, value: S('abc') })).ok, 'a field not in the list is refused');
ok(!(await raw({ ...good, note: S('key ' + 'a1B2'.repeat(10)) })).ok, 'a long run of letters and digits is refused');
ok(!(await raw({ ...good, note: S('line\n-----BEGIN PRIVATE KEY-----') })).ok, 'a private key header is refused, even after a newline');
ok(!(await raw({ ...good, expires: S('soon') })).ok, 'an expiry that is not a date is refused');
ok(!(await raw({ ...good, by: S('someone@else.org') })).ok, 'by is the writer');
ok((await D.deleteKey({ ...as(owner), id: 'raw' })).ok, 'the owner removes a row');
// Bills.
ok((await D.saveBill({ ...as(owner), month: '2026-11', input: { fal: '12.5', elevenlabs: 22, hosting: 1 } })).ok, 'the owner saves a month');
const bills = await D.listBills(as(owner));
ok(bills.length === 1 && bills[0].fal === 12.5 && bills[0].other === 0, 'and reads it back');
await assert.rejects(D.listBills(as(ann)), /denied/); n++;
const rawBill = (id, fields) => commitAs(owner, [{ update: { name: `${root}/costs/${id}`, fields }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }]);
const N = (v) => ({ doubleValue: v });
const bill = { fal: N(1), elevenlabs: N(0), resend: N(0), hosting: N(0), other: N(0), note: S(''), by: S('owner@example.com') };
ok(!(await rawBill('2026-11', { ...bill, fal: N(-1) })).ok, 'a negative bill is refused');
ok(!(await rawBill('nov', bill)).ok, 'a month id that is not YYYY-MM is refused');
ok(!(await rawBill('2026-11', { ...bill, key: S('x') })).ok, 'an extra field is refused');
console.log(`PASS console costs rules on the emulator: ${n} checks`);
