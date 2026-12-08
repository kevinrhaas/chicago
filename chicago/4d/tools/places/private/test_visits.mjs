// Exercise the published public Place, its real sign-in gate and the staff console.
// Only Firebase Auth's provider SDK is substituted. All Firestore requests go to loopback.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { fixtureAccount, fixtureToken, emailOf, fetchFn, emulator, projectId } from './fixture_accounts.mjs';
import { listVisits, listVisitors } from '../../../renderers/web/js/visitor-store.js';
import { toCsv } from '../../../renderers/web/js/visitors.js';
import { firestoreClient, grant } from '../../../renderers/web/js/launch-rights.js';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const dev = 'https://dev.chicago.polecat.live', prod = 'https://chicago.polecat.live';
const account = fixtureAccount('admin');
const admin = firestoreClient({ projectId, fetchFn, account });
const query = { projectId, fetchFn, idToken: await account.idToken(), since: new Date(Date.now() - 86400000) };
const ours = row => ['newplace', 'returnplace'].includes(row.uid);
const visits = async () => (await listVisits(query)).filter(ours);
for (const row of await visits()) await admin.commit([{ delete: admin.root + '/visits/' + row.id }]);
for (const uid of ['newplace', 'returnplace']) await admin.commit([{ delete: admin.root + '/visitors/' + uid }]);
const viewer = fixtureAccount('readonly');
assert((await grant({ projectId, fetchFn, account, email: viewer.email, rights: ['viewer'] })).ok);
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const types = { '.mjs':'text/javascript', '.js':'text/javascript', '.html':'text/html', '.css':'text/css', '.json':'application/json',
  '.wasm':'application/wasm', '.webp':'image/webp', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
async function openPage(uid, returning) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const js = body => route.fulfill({ contentType: 'text/javascript', headers: {'Access-Control-Allow-Origin':'*'}, body });
    if (url.origin === 'https://firestore.googleapis.com') {
      const response = await route.fetch({ url: emulator + url.pathname + url.search });
      return route.fulfill({ response });
    }
    if (url.hostname === 'www.gstatic.com' || url.pathname.includes('/vendor/firebase-')) {
      if (url.pathname.endsWith('/firebase-app.js')) return js('export const initializeApp = () => ({});');
      if (url.pathname.endsWith('/firebase-auth.js')) return js(`
        const user = {uid:${JSON.stringify(uid)}, email:${JSON.stringify(emailOf(uid))}, providerData:[{providerId:'google.com'}], getIdToken:async()=>${JSON.stringify(fixtureToken(uid))}};
        const auth={currentUser:${returning} || sessionStorage.fixtureLogin ? user : null,authStateReady:async()=>{}};
        export const getAuth=()=>auth, getRedirectResult=async()=>null, signInWithPopup=async()=>{auth.currentUser=user;sessionStorage.fixtureLogin='yes'};
        export class GoogleAuthProvider { setCustomParameters(){} }`);
      return route.abort();
    }
    if (url.pathname.endsWith('/sign-in-config.js')) return js('export const SIGN_IN=' + JSON.stringify({ enabled:true, hosts:[new URL(dev).hostname,new URL(prod).hostname],
      providers:['google'], firebase:{apiKey:'fixture', authDomain:'fixture.invalid',projectId,appId:'fixture'}}));
    let file;
    if ([prod,dev].includes(url.origin)) file = path.join(root, 'site', url.pathname);
    else if (url.hostname === 'raw.githubusercontent.com' && /^\/kevinrhaas\/chicago\/[a-f0-9]{40}\/chicago\/4d\/places\/packages\/(wine-store|aon-lobby)\/[\w.-]+$/.test(url.pathname))
      file = path.join(root, url.pathname.split('/').slice(4).join('/'));
    else return route.abort();
    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      await route.fulfill({path:file, headers:{'access-control-allow-origin':'*'}, contentType:types[path.extname(file)] || 'application/octet-stream'});
    } catch { await route.fulfill({status:404, body:''}); }
  });
  page.on('pageerror', error => console.error('Browser:', error.message));
  page.on('console', msg => { if (msg.text().includes('[Chicago 4D Places]') || msg.text().includes('[4D Chicago] sign-in:')) console.error(msg.text()); });
  return page;
}
try {
  for (const [uid, host, returning] of [['newplace', dev, false], ['returnplace', prod, true]]) {
    const page = await openPage(uid, returning);
    console.log('Opening public Places for fixture', uid);
    await page.goto(host + '/places/');
    await page.getByRole('link', {name:/Wine Store/}).click();
    console.log('Opened viewer', new URL(page.url()).pathname);
    if (!returning) await page.getByRole('button', {name:'Continue with Google'}).click();
    const enter = page.getByRole('button', {name:'Enter Wine Store'});
    await enter.waitFor({timeout:120000}).catch(async error => { console.error(await page.locator('#gate').innerText()); throw error; });
    assert.equal((await visits()).filter(row => row.uid === uid).length, 0, 'login did not enter a Place');
    await enter.evaluate(button => { button.click(); button.click(); });
    await page.waitForFunction(() => document.querySelector('#gate')?.hidden);
    let rows = [];
    for (let i=0; i<40 && !rows.length; i++) {
      rows = (await visits()).filter(row => row.uid === uid);
      if (!rows.length) await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(rows.length, 1); assert.equal(rows[0].destination, 'wine-store');
    assert.equal(rows[0].surface,'places'); assert.equal(rows[0].site, returning ? 'live':'dev');
    assert(!('year' in rows[0]));
    await page.context().close();
  }
  const yearPage = await openPage('newplace', true);
  await yearPage.goto(dev + '/4d/1835/');
  let yearEntry;
  for (let i = 0; i < 100 && !yearEntry; i++) {
    yearEntry = (await visits()).find(row => row.uid === 'newplace' && row.surface === 'years');
    if (!yearEntry) await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.equal(yearEntry?.year, '1835', 'the existing historical year door records its entry');
  assert.equal(yearEntry.destination, '1835'); assert.equal(yearEntry.site, 'dev');
  await yearPage.context().close();
  const rows = await visits();
  assert.equal(rows.length,3);
  const profiles = (await listVisitors(query)).filter(row => ['newplace','returnplace'].includes(row.id));
  assert.equal(profiles.length,2); assert.equal(profiles.find(p=>p.id==='newplace').visits,2);
  const self = firestoreClient({projectId,fetchFn,account:fixtureAccount('newplace')});
  assert.equal((await self.list('visits')).why,'refused');
  assert.equal((await self.get('visitors/returnplace')).why,'refused');
  const valid = rows.find(row => row.surface==='places');
  const privateRow = { ...valid, uid:'newplace', destination:'private-room' };
  const fields = Object.fromEntries(Object.entries(privateRow).filter(([k]) => k !== 'id').map(([k,v]) => [k,{stringValue:v}]));
  assert.equal((await self.commit([{update:{name:self.root+'/visits/private-fixture',fields}}])).why,'refused');
  const consolePage = await openPage('readonly', true);
  await consolePage.goto(dev + '/4d/walk/visitors.html#export');
  const surface = consolePage.getByLabel('Visitor surface'), site = consolePage.getByRole('group', {name:'Which site the numbers are for'});
  const entries = consolePage.locator('section.card').filter({has:consolePage.getByRole('heading',{name:'Entries',exact:true})});
  async function download(format) {
    const button = entries.getByRole('button', {name:format, exact:true});
    await button.click({trial:true});
    const [file] = await Promise.all([consolePage.waitForEvent('download'), button.click()]);
    return readFile(await file.path(), 'utf8');
  }
  for (const [env,label] of [['dev','Dev'],['live','Prod'],['both','All']]) {
    await site.getByRole('button',{name:label,exact:true}).click();
    for (const kind of ['years','places','all']) {
      await surface.selectOption(kind);
      const expected = rows.filter(row => (env==='both' || row.site===env) && (kind==='all' || row.surface===kind));
      const count = entries.locator('.count').filter({hasText:/^\d+ rows?$/});
      await count.waitFor();
      const exported = JSON.parse(await download('JSON'));
      assert.equal(await count.innerText(), exported.length + (exported.length === 1 ? ' row' : ' rows'));
      assert.deepEqual(exported.filter(ours).map(row=>row.id).sort(), expected.map(row=>row.id).sort());
      const csv = await download('CSV');
      const columns = ['uid', 'email', 'method', 'surface', 'destination', 'year', 'device', 'site', 'at'];
      assert.equal(csv, toCsv(exported, columns), 'CSV and JSON export the same scoped entries and destination fields');
    }
  }
  await site.getByRole('button',{name:'Dev'}).click(); await surface.selectOption('places');
  await consolePage.getByRole('button',{name:'People',exact:true}).first().click();
  const row = consolePage.getByRole('row').filter({hasText:emailOf('newplace')});
  await row.click();
  await consolePage.getByText('Entries · 30 days · 1').waitFor();
  await consolePage.getByText('wine-store',{exact:true}).waitFor();
  assert.equal(await consolePage.getByRole('row').filter({hasText:emailOf('returnplace')}).count(),0);
  assert.equal((await firestoreClient({projectId,fetchFn,account:viewer}).list('placesImportWaitlist')).why,'refused');
  console.log('Published public Place entry, fixture new and returning sign-in, double-click deduplication, shared identity, year entry, 9 filter combinations, CSV/JSON, scoped detail and emulator role checks passed.');
} finally { await browser.close(); }
