import assert from 'node:assert/strict';
import { checkDevRules, devRulesTarget } from './deploy-dev-rules.mjs';
import { invitation } from '../../../renderers/web/portal/places-invitations.js';
import { placesDevRules } from './dev-rules.mjs';

const project = 'demo-places-isolated', number = '123456789000';
const base = 'projects/' + project;
const release = base + '/releases/cloud.firestore';
const old = base + '/rulesets/original', next = base + '/rulesets/candidate';
const email = 'owner@example.com';
function fixture(options = {}) {
  const writes = [];
  let live = old, reads = 0;
  async function request(method, url, body) {
    assert.ok(url.includes('/' + base));
    const path = new URL(url).pathname.split('/' + base)[1];
    if (method !== 'GET') writes.push(method);
    if (path === '') return { projectId: project, projectNumber: options.number || number, state: 'ACTIVE' };
    if (path === '/billingInfo') return { projectId: project, billingEnabled: options.billed ?? false };
    if (path === '/databases/(default)') return { name: base + path, type: 'FIRESTORE_NATIVE', locationId: 'us-central1' };
    if (path === '/releases/cloud.firestore' && method === 'GET') {
      if (options.race && ++reads === 2) live = base + '/rulesets/concurrent';
      return { name: release, rulesetName: live };
    }
    if (path === '/rulesets/original') return { source: { files: [{ content: options.source || 'service cloud.firestore { match /databases/{database}/documents { allow read, write: if false; } }' }] } };
    if (path === '/rulesets' && method === 'POST') {
      assert.match(body.source.files[0].content, /match \/placesImportAccess/);
      assert.ok(!body.source.files[0].content.includes('OWNER_EMAIL'));
      return { name: next };
    }
    if (path === '/releases/cloud.firestore' && method === 'PATCH') {
      assert.deepEqual(body.release, { name: release, rulesetName: next });
      live = next;
      return {};
    }
    assert.fail('Unexpected request ' + method + ' ' + path);
  }
  return { request, writes };
}

for (const [id, num] of [['chicago-61643', number], [project, '317737441172'], ['', number], ['dev', number]])
  assert.throws(() => devRulesTarget(id, num));
for (const [options, pattern] of [[{ number: '100000' }, /identity/], [{ billed: true }, /unbilled/],
  [{ source: 'match /otherCollection/{x} { allow read: if false; }' }, /omits/]]) {
  const { request, writes } = fixture(options);
  await assert.rejects(checkDevRules({ project, number, request, email, apply: true }), pattern);
  assert.deepEqual(writes, []);
}
const review = fixture();
assert.equal((await checkDevRules({ project, number, email, request: review.request })).status, 'reviewed');
assert.deepEqual(review.writes, []);
const apply = fixture();
assert.equal((await checkDevRules({ project, number, email, apply: true, request: apply.request })).status, 'applied');
assert.deepEqual(apply.writes, ['POST', 'PATCH']);
const current = fixture({ source: placesDevRules().replaceAll('OWNER_EMAIL', email) });
assert.equal((await checkDevRules({ project, number, email, apply: true, request: current.request })).status, 'current');
assert.deepEqual(current.writes, []);
const race = fixture({ race: true });
await assert.rejects(checkDevRules({ project, number, email, apply: true, request: race.request }), /changed during review/);
assert.deepEqual(race.writes, ['POST']);
console.log('Dev rules publisher fixture checks passed for target, billing, read-only review, apply, readback, repeat and concurrent release.');

assert.equal(await invitation({ projectId: 'chicago-61643', account: { get idToken() { assert.fail('shared account token requested'); } } }, true), 'setup');
assert.equal(await invitation({ projectId: '', account: null }, true), 'setup');

// Only a staged dev or loopback build may use the isolated web app. In particular,
// neither the public hostname nor a lookalike receives any Firebase configuration.
const { previewConfigSource } = await import('./dev-preview-config.mjs');
const firebase = { projectId:'chicago-places-dev-t4003', appId:'1:650369308307:web:0007d531c68c83120b9f66',
  authDomain:'chicago-places-dev-t4003.firebaseapp.com', apiKey:'AIza' + '0'.repeat(35) };
for (const property of ['projectId','appId','apiKey','authDomain'])
  assert.throws(() => previewConfigSource({ ...firebase, [property]:'wrong' }));
const source = previewConfigSource({ ...firebase, databaseURL:'unexpected' });
for (const hostname of ['dev.chicago.polecat.live','localhost','127.0.0.1','chicago.polecat.live','dev.chicago.polecat.live.example']) {
  globalThis.location = { hostname };
  const { SIGN_IN } = await import('data:text/javascript,' + encodeURIComponent(source) + '#' + hostname);
  const allowed = ['dev.chicago.polecat.live','localhost','127.0.0.1'].includes(hostname);
  assert.equal(SIGN_IN.enabled, allowed);
  assert.equal(SIGN_IN.firebase.projectId, allowed ? firebase.projectId : undefined);
  assert.equal(SIGN_IN.firebase.databaseURL, undefined);
  assert.equal(SIGN_IN.streamStarter, '');
}
const canonical = { projectId: 'chicago-61643', appId: '1:317737441172:web:8c54d8aaa876cdd424e181',
  authDomain: 'chicago-61643.firebaseapp.com', apiKey: 'AIza' + '1'.repeat(35) };
for (const key of Object.keys(canonical))
  assert.throws(() => previewConfigSource(firebase, { ...canonical, [key]: 'wrong-' + canonical[key] }));
assert.throws(() => previewConfigSource(firebase, { ...canonical, appId: canonical.appId + 'a' }));
assert.throws(() => previewConfigSource(canonical, firebase));
for (const [hostname, enabled] of [['localhost',true],['chicago.polecat.live',false]]) {
  globalThis.location = { hostname };
  const dual = await import('data:text/javascript,' + encodeURIComponent(previewConfigSource(firebase, canonical)) + '#' + hostname);
  if (enabled) assert.deepEqual(dual.SIGN_IN.visitorSources, { canonical, dev: firebase });
  else assert.equal(dual.SIGN_IN.visitorSources, undefined);
}
delete globalThis.location;
console.log('Isolated web app, exact preview hosts, disabled shared services and public host refusal pass.');
