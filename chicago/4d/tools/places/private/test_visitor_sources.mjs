// Run against two fresh loopback Auth/Firestore pairs. Fixture records never leave these emulators.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {entryWrites} from '../../../renderers/web/js/visitor-store.js';
import {deleteMyData} from '../../../renderers/web/js/student-data.js';
import {toCsv} from '../../../renderers/web/js/visitors.js';
import {chromium} from 'playwright';

const hosts=process.argv.slice(2);
assert.equal(new Set(hosts).size,4);
assert(hosts.every(h=>/^127\.0\.0\.1:\d+$/.test(h)));
const projects=['demo-places-canonical','demo-places-isolated'];
const app=projects.map((projectId,i)=>({projectId,authDomain:projectId+'.firebaseapp.com',appId:'1:123:web:fixture'+i,apiKey:'fixture-key-'+i}));
const root=i=>'projects/'+projects[i]+'/databases/(default)/documents';
const request=(i,token,suffix,body)=>fetch('http://'+hosts[i*2+1]+'/v1/'+root(i)+suffix,{method:body?'POST':'GET',redirect:'error',
  headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
const provider=name=>({sub:'test-'+name,email:name+'@example.invalid',email_verified:true});
async function login(i,name){
  const res=await fetch('http://'+hosts[i*2]+'/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key='+app[i].apiKey,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({requestUri:'http://localhost',
      postBody:new URLSearchParams({providerId:'google.com',id_token:JSON.stringify(provider(name))}).toString(),returnSecureToken:true})});
  assert.equal(res.status,200);return res.json();
}
async function seed(i,collection,id,fields,token='owner'){
  return (await request(i,token,':commit',{writes:[{update:{name:root(i)+'/'+collection+'/'+id,fields}}]})).status;
}
const ids=[];
for(const i of [0,1]){
  assert.equal((await (await request(i,'owner','/visits')).json()).documents?.length||0,0,'fresh fixture database required');
  for(const name of ['both', 'devstaff'])await login(i,name);
  // An authenticated profile with no destination entry must contribute zero people to these counts.
  assert.equal(await seed(i,'visitors','fixture-login-only',{
    name:{stringValue:'Fixture login only'}, sites:{arrayValue:{values:[{stringValue:i?'dev':'live'}]}}}),200);
  for(const name of ['linked','unlinked']){
    const user=await login(i,name),id=user.localId;
    const e=entryWrites({projectId:i?projects[i]:'chicago-61643',uid:id,email:provider(name).email,name,method:'google',
      ...(i?{place:'wine-store'}:{year:'1835'}),device:'desktop',site:i?'dev':'live',visitId:name});
    const writes=JSON.parse(JSON.stringify(e.first).replaceAll('projects/chicago-61643/', 'projects/'+projects[i]+'/'));
    assert.equal((await request(i,user.idToken,':commit',{writes})).status,200);
    if(name==='linked')ids[i]=id;
  }
}
const role={rights:{arrayValue:{values:[{stringValue:'viewer'}]}}};
for(const i of [0,1])assert.equal(await seed(i,'access',provider('both').email,role),200);
assert.equal(await seed(1,'access',provider('devstaff').email,role),200);
const fields={canonicalProject:{stringValue:projects[0]},canonicalUid:{stringValue:ids[0]}};
assert.equal(await seed(1,'visitorIdentityLinks',ids[1],fields,(await login(1,'both')).idToken),403);
assert.equal(await seed(1,'visitorIdentityLinks',ids[1],fields),200);

const web=path.resolve(fileURLToPath(new URL('../../../renderers/web/',import.meta.url)));
const server=http.createServer(async(req,res)=>{
  try{
    const f=path.resolve(web,'.'+new URL(req.url,'http://local').pathname);
    assert(f.startsWith(web+path.sep));
    res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(f)]||'application/octet-stream');
    res.end(await readFile(f));
  }catch{res.writeHead(404);res.end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE||undefined});
  for(const name of ['both','devstaff']){
    const authorized=name==='both',context=await browser.newContext({acceptDownloads:true}),page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const authApp='/vendor/firebase-13.3.0/firebase-app.js',authSdk='/vendor/firebase-13.3.0/firebase-auth.js';
    const bootstrap=`import {initializeApp} from "${authApp}";import {getAuth,connectAuthEmulator,signInWithCredential,GoogleAuthProvider} from "${authSdk}";
      const firstSession=!sessionStorage.getItem('fixture-signed-in'); const apps=${JSON.stringify(app)};for(const [i,cfg] of apps.entries()){
        const auth=getAuth(initializeApp(cfg,'visitors-'+cfg.projectId));connectAuthEmulator(auth,'http://'+${JSON.stringify([hosts[0],hosts[2]])}[i],{disableWarnings:true});
        if(firstSession)await signInWithCredential(auth,GoogleAuthProvider.credential(JSON.stringify(${JSON.stringify(provider(name))})));
      }
      sessionStorage.setItem('fixture-signed-in','1'); export const SIGN_IN={firebase:apps[1],visitorSources:{canonical:apps[0],dev:apps[1]}};`;
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==='firestore.googleapis.com'){
        const i=projects.indexOf(url.pathname.split('/')[3]);assert(i>=0);
        const claims=JSON.parse(Buffer.from(route.request().headers().authorization.slice(7).split('.')[1],'base64url'));
        assert.equal(claims.aud,projects[i]);
        const response=await route.fetch({url:'http://'+hosts[i*2+1]+url.pathname+url.search});return route.fulfill({response});
      }
      if(url.origin===origin && url.pathname.endsWith('/js/sign-in-config.js'))return route.fulfill({contentType:'text/javascript',body:bootstrap});
      if(url.origin===origin||[hosts[0],hosts[2]].includes(url.host))return route.continue();
      return route.abort();
    });
    await page.goto(origin+'/visitors.html');
    await page.getByText(authorized?'Both sources available.':'Staff access denied',{exact:false}).waitFor({timeout:15000});
    await page.waitForFunction(()=>document.querySelector('[aria-label="Person"]')?.options.length>=3);
    async function exported(format){
      // Pace repeated real downloads below Chromium's per-second download limit.
      await delay(250);
      const button = page.getByRole('button',{name:format.toUpperCase(),exact:true});
      await button.click({trial:true});
      const [dl]=await Promise.all([page.waitForEvent('download'),button.click()]);
      return readFile(await dl.path(),'utf8');
    }
    for(const site of ['both','live','dev'])for(const surface of ['all','years','places']){
      await page.getByLabel('Environment',{exact:true}).selectOption(site);await page.getByLabel('Visitor surface').selectOption(surface);
      const rows=JSON.parse(await exported('json'));
      assert.equal(await exported('csv'),toCsv(rows,Object.keys(rows[0])));
      const count=2*(Number(authorized&&site!=='dev'&&surface!=='places')+Number(site!=='live'&&surface!=='years'));
      const entries=rows.filter(r=>r.type==='entry'),people=rows.filter(r=>r.type==='person');
      assert.equal(entries.length,count);assert.equal(new Set(entries.map(r=>r.document)).size,count);
      assert.equal(people.length,count===4?3:count);
      assert.equal(rows.filter(r=>r.type==='source').length,2);
      assert.equal(await page.locator('summary').count(),count);
      await page.getByText(people.length+' people · '+count+' entries',{exact:true}).waitFor();
    }
    await page.getByLabel('Environment',{exact:true}).selectOption('both');await page.getByLabel('Visitor surface').selectOption('all');
    if(authorized){
      const person=root(0)+'/visitors/'+ids[0];
      await page.getByLabel('Person',{exact:true}).selectOption(person);
      const data=JSON.parse(await exported('json'));assert.equal(data.filter(r=>r.type==='entry').length,2);
      assert.equal(await page.locator('summary').count(),2);
      for(const detail of await page.locator('details').all())await detail.locator('summary').click();
      for(const i of [0,1])await page.getByText(root(i)+'/visits/linked',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Sign out of '+projects[0]}).click();await page.getByRole('button',{name:'Sign in to '+projects[0]}).waitFor();
      const signedOut=JSON.parse(await exported('json'));assert(signedOut.filter(r=>r.type==='entry').every(r=>r.project===projects[1]));
      await page.reload();
      await page.getByRole('button',{name:'Sign in to '+projects[0]}).waitFor();
      await page.getByRole('button',{name:'Sign out of '+projects[1]}).waitFor();
      await page.waitForFunction(()=>document.querySelectorAll('summary').length===2);
      const persisted=JSON.parse(await exported('json'));
      assert.equal(persisted.find(r=>r.type==='source'&&r.project===projects[0]).status,'Signed out');
      // Sign back into the canonical emulator with this disposable provider credential.
      await page.evaluate(async ({project,claims})=>{
        const {getApp}=await import('/vendor/firebase-13.3.0/firebase-app.js');
        const {getAuth,signInWithCredential,GoogleAuthProvider}=await import('/vendor/firebase-13.3.0/firebase-auth.js');
        await signInWithCredential(getAuth(getApp('visitors-'+project)),GoogleAuthProvider.credential(JSON.stringify(claims)));
      },{project:projects[0],claims:provider(name)});
      await page.getByText('Both sources available.',{exact:true}).waitFor();
      assert.equal((await request(0,'owner',':commit',{writes:[{delete:root(0)+'/access/'+provider('both').email}]})).status,200);
      await page.getByRole('button',{name:'Refresh sources'}).click();
      await page.getByText(/Staff access denied/).waitFor();
      const after=JSON.parse(await exported('json'));
      assert(after.filter(r=>r.type==='entry').every(r=>r.project===projects[1]));
    }else{
      const records=JSON.parse(await exported('json'));
      assert.equal(records.find(r=>r.type==='source'&&r.project===projects[0]).status,'Staff access denied');
      assert(records.filter(r=>r.type==='entry').every(r=>r.project===projects[1]));
      assert(!records.some(r=>r.person.startsWith(root(0))));
    }
    assert.deepEqual(errors,[]);await context.close();
  }
  const linkedOwner=await login(1,'linked'), other=await login(1,'unlinked');
  const link='/visitorIdentityLinks/'+ids[1];
  assert.equal((await request(1,linkedOwner.idToken,link)).status,200);
  assert.equal((await request(1,other.idToken,link)).status,403);
  assert.equal(await seed(1,'visitorIdentityLinks',ids[1],fields,linkedOwner.idToken),403);
  assert.equal((await request(1,other.idToken,':commit',{writes:[{delete:root(1)+link}]})).status,403);
  const result=await deleteMyData({projectId:projects[1],account:{uid:ids[1],idToken:async()=>linkedOwner.idToken},
    fetchFn:(url,options)=>{
      const target=new URL(url);
      assert.equal(target.hostname,'firestore.googleapis.com');
      assert(target.pathname.startsWith('/v1/projects/'+projects[1]+'/'));
      return fetch('http://'+hosts[3]+target.pathname+target.search,{...options,redirect:'error'});
    }});
  assert(!result.failed.includes('visitorIdentityLinks'));
  assert.equal((await request(1,'owner',link)).status,404);
  assert.equal((await request(0,'owner','/visitors/'+ids[0])).status,200);
  console.log('Isolated account erasure removed its own identity link. Cross-account read/delete and client issuance were denied.');
  console.log('PASS Visitors console: two named Firebase SDK sessions, independent staff rules and sign-out, all nine scoped views, verified links only, row details and CSV/JSON equality.');
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
