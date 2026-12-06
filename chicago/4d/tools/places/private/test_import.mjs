/** Browser and private API integration, offline, with two test identities and real CPU conversion. */
import assert from 'node:assert/strict';
import { testGeometry } from './test_geometry.mjs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { importService } from './server.mjs';
import { writePlaces } from '../../write_places.mjs';
import { checkMatterPak } from '../../../renderers/web/portal/places-preflight.js';

import { blockWrite } from '../../../renderers/web/js/control-store.js';
import { projectId, emulator, fetchFn, fixtureToken, fixtureAccount, emailOf } from './fixture_accounts.mjs';
import { firestoreClient, grant } from '../../../renderers/web/js/launch-rights.js';

const cwd = fileURLToPath(new URL('../../../', import.meta.url));
const root = await mkdtemp(path.join(tmpdir(), 'places-import-test-'));
const site = process.env.PLACES_PUBLISHED_SITE || path.join(root, 'public/4d');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function signedToken(uid, audience = projectId) {
  const payload = JSON.parse(Buffer.from(fixtureToken(uid).split('.')[1], 'base64url'));
  payload.aud = audience;
  payload.iss = 'https://securetoken.google.com/' + audience;
  const claims = encode({ alg: 'RS256', kid: 'fixture' }) + '.' + encode(payload);
  return claims + '.' + sign('RSA-SHA256', Buffer.from(claims), privateKey).toString('base64url');
}
const headers = uid => ({ Authorization: 'Bearer ' + signedToken(uid) });
const listen = async server => { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return 'http://127.0.0.1:' + server.address().port; };
let web, api, starter, browser;
try {
  if (!process.env.PLACES_PUBLISHED_SITE) {
    await mkdir(site, { recursive: true });
    await symlink(path.join(cwd, 'renderers/web'), path.join(site, 'walk'));
    assert.deepEqual(writePlaces(site).sort(), ['aon-lobby','wine-store']);
  }
  const catalog = await readFile(path.join(site, 'places/index.html'));
  const historicalSource = await readFile(path.join(site, 'walk/index.html'));
  execFileSync('python3', ['-B', path.join(cwd, 'tools/places/private/test_fixture.py'), root]);
  const archive = await readFile(path.join(root, 'cedar.zip'));
  const invalid = await readFile(path.join(root, 'incomplete.zip'));
  assert.equal((await checkMatterPak(new Blob([archive]))).textures, 5);
  const mime = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html', '.css':'text/css', '.webp':'image/webp', '.json':'application/json' };
  web = http.createServer(async (req, res) => {
    try {
      let relative = new URL(req.url, 'http://local').pathname;
      if (relative.endsWith('/')) relative += 'index.html';
      const filename = path.join(path.dirname(site), relative);
      const bytes = await readFile(filename);
      res.writeHead(200, { 'content-type': mime[path.extname(filename)] || 'application/octet-stream' }); res.end(bytes);
    } catch { res.writeHead(404); res.end(); }
  });
  const origin = await listen(web);
  const storage = path.join(root, 'private');
  const dbFor = uid => firestoreClient({ projectId, account: fixtureAccount(uid), fetchFn });
  const adminDb = dbFor('admin');
  // Limit the reset to this test's isolated emulator project and synthetic addresses.
  for (const uid of ['alice', 'bob', 'blocked', 'cloud', 'preview']) {
    for (const collection of ['placesImportAccess', 'placesImportWaitlist', 'blocks', 'access']) {
      await adminDb.commit([{ delete: adminDb.root + '/' + collection + '/' + emailOf(uid) }]);
    }
  }
  const row = (collection, uid) => ({ update: { name: adminDb.root + '/' + collection + '/' + emailOf(uid),
    fields: { email: { stringValue: emailOf(uid) } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] });
  for (const uid of ['bob', 'blocked']) {
    assert((await dbFor(uid).commit([row('placesImportWaitlist', uid)])).ok);
    assert((await adminDb.commit([row('placesImportAccess', uid),
      { delete: adminDb.root + '/placesImportWaitlist/' + emailOf(uid) }])).ok);
  }
  for (const uid of ['cloud', 'preview']) assert((await grant({ projectId, account: fixtureAccount('admin'), fetchFn, email: emailOf(uid), rights: [uid] })).ok);
  assert((await adminDb.commit([blockWrite(adminDb.root, { email: emailOf('blocked'), by: emailOf('admin'), reason: 'Fixture restriction' })])).ok);
  let rightsReads = 0;
  const privateFetch = (url, init) => {
    if (new URL(url).hostname === 'www.googleapis.com') {
      return Response.json({ fixture: publicKey.export({ type: 'spki', format: 'pem' }) });
    }
    assert.equal(new URL(url).origin, 'https://firestore.googleapis.com');
    assert(new URL(url).pathname.startsWith('/v1/projects/' + projectId + '/'));
    rightsReads++;
    return fetchFn(url, init);
  };
  const makeService = () => importService({ root: storage, origins: [origin], projectId, fetchFn: privateFetch });
  for (const invalidProject of [undefined, 'chicago-61643', '../another-project']) {
    await assert.rejects(importService({ root: storage, origins: [origin], projectId: invalidProject }), /isolated development/);
  }
  api = await makeService();
  let uploadRequests = 0;
  api.prependListener('request', req => { if (req.method === 'POST' && req.url === '/places') uploadRequests++; });
  const cpu = await listen(api);
  const mismatch = await fetch(cpu + '/places/ready', { headers: { Authorization: 'Bearer ' + signedToken('bob', 'another-fixture') } });
  assert.equal(mismatch.status, 401);
  assert.equal(rightsReads, 0, 'wrong-project tokens never reach a rights database');
  // The gateway runs from exactly the directory deployed by stream/setup.sh.
  const reserve = http.createServer(); const endpoint = await listen(reserve);
  await new Promise(resolve => reserve.close(resolve));
  starter = spawn(process.execPath, [path.join(cwd, 'tools/stream/starter/server.mjs')], {
    env: { PATH: process.env.PATH, PORT: new URL(endpoint).port, ALLOWED_ORIGINS: origin, PLACES_CPU_ORIGIN: cpu }, stdio:'ignore',
  });
  const base = endpoint + '/places';
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await fetch(endpoint + '/health').then(r => r.ok).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  const submit = async (token, bytes) => {
    const form = new FormData();
    form.set('archive', new Blob([bytes]), 'cedar.zip'); form.set('title', 'Cedar room');
    form.set('credit', 'Fixture authors'); form.set('license', 'Original synthetic test fixture');
    return fetch(base, { method: 'POST', headers: headers(token), body: form });
  };
  assert.equal((await fetch(base)).status, 401);
  assert.equal((await submit('blocked', archive)).status, 403);
  for (const uid of ['alice', 'cloud', 'preview', 'admin']) {
    const before = uploadRequests;
    assert.equal((await submit(uid, archive)).status, 403);
    assert.equal(uploadRequests, before, 'a rejected gateway upload never reaches the private service');
    assert.equal((await fetch(cpu + '/places', { method: 'POST', headers: headers(uid), body: archive })).status, 403);
    assert.equal((await fetch(base, {headers:headers(uid)})).status, 403);
  }
  const auditDb = new DatabaseSync(path.join(storage, 'library.sqlite'), { readOnly: true });
  assert.equal(auditDb.prepare('SELECT count(*) AS n FROM places').get().n, 0);
  let playwright;
  try { playwright = await import('playwright'); }
  catch (err) {
    if (!process.env.PLAYWRIGHT_NODEJS_PATH) throw err;
    playwright = await import(pathToFileURL(path.join(process.env.PLAYWRIGHT_NODEJS_PATH, 'index.mjs')));
  }
  browser = await playwright.chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const phone = process.env.PLACES_TEST_VIEWPORT === 'phone';
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 } });
  const activate = control => phone ? control.tap() : control.click();
  const page = await context.newPage();
  let enabled = false;
  const identities = Object.fromEntries(['alice', 'admin'].map(uid => [uid, { uid, email: emailOf(uid), token: signedToken(uid) }]));
  await context.route('https://firestore.googleapis.com/**', async route => {
    const response = await route.fetch({ url: route.request().url().replace('https://firestore.googleapis.com', emulator) });
    await route.fulfill({ response });
  });
  await context.route('**/places-import-config.js', route => route.fulfill({contentType:'text/javascript', body:'export const privateImportsEnabled=' + enabled + ';'}));
  await context.route('**/sign-in-config.js', route => route.fulfill({contentType:'text/javascript',
    body: 'export const SIGN_IN=' + JSON.stringify({streamStarter:endpoint, firebase:{projectId}})}));
  await context.route('**/sign-in.js', route => route.fulfill({contentType:'text/javascript', body:
    'const accounts=' + JSON.stringify(identities) + `; const account = () => {
      const user=accounts[sessionStorage.fixtureUid]; return user && {...user, method:'google', idToken:async()=>user.token, signOut:async()=>{delete sessionStorage.fixtureUid}}; };
      export const gateMode=()=>'on'; export const recordSignedInVisitor=()=>{};
      export const signedInUser=async()=>({account:account()});
      export const signInGate=async()=>{sessionStorage.fixtureUid='alice';return {account:account()}};`}));
  const pageErrors = [];
  context.on('weberror', event => pageErrors.push(event.error().message));
  const posts = [];
  page.on('request', req => { if (req.url() === base && req.method() === 'POST') posts.push(req); });
  await page.goto(origin + '/4d/places/');
  const join = page.getByRole('button', {name:'Join the import waitlist'});
  await activate(join);
  await page.getByRole('button', {name:'Import request pending'}).waitFor().catch(async error => {
    console.error('Invitation state:', await page.locator('#import-open').textContent(), await page.locator('#import-invitation').textContent()); throw error;
  });
  assert.equal(await page.locator('input[type=file]').count(), 0);
  assert.equal(posts.length, 0);
  await page.reload();
  await page.getByRole('button', {name:'Import request pending'}).waitFor();
  assert.equal((await submit('alice', archive)).status, 403);
  assert.equal((await dbFor('alice').list('placesImportWaitlist')).why, 'refused');
  assert.equal((await dbFor('alice').commit([row('placesImportAccess', 'alice')])).why, 'refused');
  assert.equal((await dbFor('bob').get('placesImportWaitlist/' + emailOf('alice'))).why, 'refused');
  const adminPage = await context.newPage();
  await adminPage.addInitScript(() => { sessionStorage.fixtureUid = 'admin'; });
  await adminPage.goto(origin + '/4d/places/');
  await activate(adminPage.locator('#admin-open'));
  await activate(adminPage.getByRole('button', {name:'Approve import'}));
  await adminPage.getByText('No pending import requests.').waitFor();
  await adminPage.close();
  await page.reload();
  await page.getByText('Approved. The private importer is currently unavailable.').waitFor();
  assert.equal(await page.locator('input[type=file]').count(), 0);
  assert((await dbFor('alice').get('waitlist/' + emailOf('alice'))).why === 'missing');
  assert((await dbFor('alice').get('previewlist/' + emailOf('alice'))).why === 'missing');
  assert.equal((await submit('alice', invalid)).status, 422);
  assert.equal(auditDb.prepare('SELECT count(*) AS n FROM places').get().n, 0, 'rejected files allocate no job');
  assert.deepEqual((await (await fetch(base, {headers:headers('alice')})).json()).places, []);
  enabled = true; await page.reload();
  await activate(page.getByRole('button', {name:'Import Model',exact:true}));
  await page.locator('#places-import[open]').waitFor();
  const pick = page.locator('#import-archive'), start = page.locator('#import-start');
  await pick.setInputFiles({ name:'bad.zip', mimeType:'application/zip', buffer: Buffer.from('bad zip') });
  await page.waitForFunction(() => /ZIP/.test(document.querySelector('#import-check').textContent));
  assert(await start.isDisabled());
  await pick.setInputFiles(path.join(root, 'incomplete.zip'));
  await page.waitForFunction(() => document.querySelector('#import-check').textContent.includes('floor.jpg'));
  assert(await start.isDisabled()); assert.equal(posts.length, 0);
  await pick.setInputFiles(path.join(root, 'cedar.zip'));
  await page.locator('#import-credit').fill('Fixture authors');
  await page.locator('#import-license').fill('Original synthetic test fixture');
  await page.waitForFunction(() => !document.querySelector('#import-start').disabled);
  assert.equal(posts.length, 0);
  await activate(start);
  await page.locator('#import-render canvas').waitFor({timeout:125000});
  await page.locator('#import-fragment').selectOption({index:1});
  await page.locator('#import-flag').check();
  await page.locator('#import-angle').fill('120');
  await activate(page.locator('#import-save'));
  await page.waitForFunction(() => document.querySelector('#import-status').textContent.includes('Saved to your private library'));
  if (process.env.PLACES_SCREENSHOT) await page.locator('#import-review').screenshot({path:process.env.PLACES_SCREENSHOT});
  const list = async (token, url = base) => (await (await fetch(url, {headers:headers(token)})).json()).places;
  const [saved] = await list('alice');
  const events = auditDb.prepare('SELECT created, previewed_at, saved_at FROM places WHERE id=?').get(saved.id);
  assert(events.created <= events.previewed_at && events.previewed_at <= events.saved_at);
  auditDb.close();
  assert.equal(saved.state, 'saved'); assert.equal(saved.flags.length, 1);
  assert.equal(saved.credit, 'Fixture authors'); assert.equal(saved.license, 'Original synthetic test fixture');
  assert.equal(saved.inventory.triangles, 17); assert.equal(saved.inventory.textures, 5);
  const model = await fetch(base + '/' + saved.id + '/model', {headers:headers('alice')});
  assert.match(model.headers.get('cache-control'), /no-store/);
  await writeFile(path.join(root,'received.glb'),Buffer.from(await model.arrayBuffer()));
  execFileSync('python3',['-c', `import json,struct,zipfile,sys
from pathlib import Path
root=Path(sys.argv[1]); b=(root/'received.glb').read_bytes(); size=struct.unpack_from('<I',b,12)[0]; g=json.loads(b[20:20+size]); data=b[28+size:]
images=set()
for image in g['images']:
 v=g['bufferViews'][image['bufferView']]; start=v.get('byteOffset',0); images.add(data[start:start+v['byteLength']])
with zipfile.ZipFile(root/'cedar.zip') as z: assert images=={z.read(n) for n in z.namelist() if n.endswith('.jpg')}`, root]);
  assert.deepEqual(await list('bob'), []);
  for (const [method, suffix] of [['GET',''],['GET','/model'],['POST','/save'],['DELETE','']]) {
    assert.equal((await fetch(base + '/' + saved.id + suffix, {method,headers:headers('bob')})).status, 404);
  }
  assert.equal((await fetch(base + '/' + saved.id + '/source.zip', {headers:headers('alice')})).status,404);
  await testGeometry({page,base,headers,id:saved.id,root,storage,archive});
  const duplicate = await submit('alice',archive); assert.equal((await duplicate.json()).id,saved.id);
  assert.equal((await list('alice')).length,1);
  await page.locator('#import-close').click();
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto(origin + '/places/'); await page.waitForFunction(() => document.querySelector('#account-label').textContent.includes('alice'));
  await activate(page.getByRole('button', {name:'Import Model',exact:true}));
  await page.getByRole('button',{name:'cedar · saved'}).click();
  await page.locator('#import-render canvas').waitFor();
  await page.locator('#import-fragment').selectOption(saved.flags[0]);
  assert(await page.locator('#import-flag').isChecked());
  assert.deepEqual(await readFile(path.join(site,'places/index.html')),catalog);
  assert.deepEqual(await readFile(path.join(site,'walk/index.html')),historicalSource);
  assert.equal(await page.locator('[data-place-entry]').count(),2);
  assert.equal(posts.length,1);
  await page.locator('#import-close').click();
  await page.locator('#account-open').click();
  await page.locator('#account-sign-out').click();
  await page.getByRole('button', {name:'Join the import waitlist'}).waitFor();
  assert.equal(await page.locator('input[type=file], #import-render').count(), 0, 'sign-out removes the private controls and preview');
  // Same input, independently admitted and converted for another owner, with its own review.
  const second = await submit('bob', archive);
  assert.equal(second.status, 202);
  const secondId = (await second.json()).id;
  assert.notEqual(secondId, saved.id);
  const until = Date.now() + 125000;
  let other;
  do {
    await new Promise(resolve => setTimeout(resolve, 300));
    [other] = await list('bob');
  } while (['scanning','converting'].includes(other.state) && Date.now() < until);
  assert.equal(other.state, 'ready');
  assert.equal(other.inventory.sha256, saved.inventory.sha256);
  assert.deepEqual(other.flags, []);
  assert.equal((await fetch(base + '/' + secondId + '/model', {headers:headers('alice')})).status, 404);
  assert.equal((await fetch(base + '/' + secondId, {method:'DELETE',headers:headers('bob')})).status, 200);
  if (process.env.PLACES_PUBLISHED_SITE) {
    const historic = await page.request.get(origin + '/4d/1871/');
    assert.equal(historic.status(), 200);
    assert.doesNotMatch(await historic.text(), /id="import-open"/);
  }
  await new Promise(resolve => api.close(resolve));
  api = await makeService(); const afterRestart = await listen(api);
  assert.equal((await list('alice',afterRestart+'/places'))[0].id,saved.id);
  assert.deepEqual(await list('bob',afterRestart+'/places'),[]);
  assert.deepEqual(pageErrors, []);
  console.log((phone ? 'Phone' : 'Desktop') + ': both Places doors passed. Invalid files sent zero POSTs. Real import: 17 triangles, five original textures, ' + saved.inventory.candidates.length
    + ' fragment candidates, one persisted review flag. Independent second import, owner isolation, retry, restart, public catalog and historical source checks passed.');
} finally {
  await browser?.close(); starter?.kill(); api?.close(); web?.close(); await rm(root,{recursive:true,force:true});
}
