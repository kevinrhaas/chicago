// Two fresh Firebase Auth emulators only. Never read a real account or accept a cloud URL.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const projects = ['demo-places-canonical', 'demo-places-isolated'];
const hosts = process.argv.slice(2);
if (hosts.length !== 2 || hosts[0] === hosts[1] || hosts.some(h => !/^127\.0\.0\.1:\d+$/.test(h)))
  throw new Error('Supply two distinct loopback Firebase Auth emulator addresses.');

async function call(i, action, body, admin = false) {
  const base = 'http://' + hosts[i] + '/identitytoolkit.googleapis.com/v1/';
  const path = (admin ? 'projects/' + projects[i] + '/' : '') + 'accounts:' + action;
  const res = await fetch(base + path + '?key=fixture', { method:'POST', redirect:'error',
    headers:{ 'Content-Type':'application/json', ...(admin ? { Authorization:'Bearer owner' } : {}) },
    body:JSON.stringify(body) });
  const result = await res.json();
  if (!res.ok) throw new Error(action + ': ' + result.error?.message);
  return result;
}
const run = randomUUID();
const fixture = label => ({ sub: 'places-' + run + '-' + label, email: label + '-' + run + '@example.invalid', email_verified: true });
async function login(i, identity) {
  // The official emulator's simulated Google provider accepts a JSON credential.
  const result = await call(i, 'signInWithIdp', { requestUri:'http://localhost',
    postBody:new URLSearchParams({ providerId:'google.com', id_token:JSON.stringify(identity) }).toString(),
    returnSecureToken:true });
  const claims = JSON.parse(Buffer.from(result.idToken.split('.')[1], 'base64url'));
  assert.equal(claims.aud, projects[i]); assert.equal(claims.iss, 'https://securetoken.google.com/' + projects[i]);
  assert.equal(claims.sub, result.localId); assert.equal(claims.firebase.sign_in_provider, 'google.com');
  return result.localId;
}
async function reserve(uid, identity) {
  const provider = { providerId:'google.com', rawId:identity.sub };
  const { users = [] } = await call(1,'lookup',{localId:[uid],email:[identity.email],federatedUserId:[provider]},true);
  if (users.length) {
    const same = users.length === 1 && users[0].localId === uid && users[0].email === identity.email
      && users[0].providerUserInfo?.some(p => p.providerId === provider.providerId && p.rawId === provider.rawId);
    if (!same) throw new Error('Identity conflict. Leave the existing account untouched.');
    return;
  }
  const result = await call(1,'batchCreate',{users:[{localId:uid,email:identity.email,emailVerified:true,
    providerUserInfo:[{...provider,email:identity.email}]}]},true);
  assert.deepEqual(result.error ?? [], []);
}

const alice=fixture('a'), bob=fixture('b'), conflict=fixture('conflict');
const uidA=await login(0,alice), uidB=await login(0,bob);
assert.notEqual(uidA,uidB);
await reserve(uidA,alice); await reserve(uidB,bob); await reserve(uidA,alice);
assert.equal(await login(1,alice),uidA); assert.equal(await login(1,bob),uidB);
assert.equal(await login(0,alice),uidA);
await assert.rejects(reserve(uidB,alice),/Identity conflict/);
await assert.rejects(reserve(uidA,{...alice,sub:conflict.sub}),/Identity conflict/);
const canonical=await login(0,conflict), independent=await login(1,conflict);
assert.notEqual(canonical,independent,'independent first sign-ins can allocate different UIDs');
await assert.rejects(reserve(canonical,conflict),/Identity conflict/);
assert.equal(await login(1,conflict),independent);
console.log('Two emulator issuers, two preserved UIDs, returning provider identity, repeat enrollment, independent UID and collision refusals passed.');
