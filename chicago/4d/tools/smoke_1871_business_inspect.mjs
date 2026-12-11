#!/usr/bin/env node
// T-3968: published 1871, real batched sign quads and the visitor's input routes.
// The injected Gamepad API is a deterministic standard-pad stand-in, not a
// physical-controller or physical-phone measurement. No keep-geometry override.
import assert from 'node:assert/strict';
import { splitTitle } from '../renderers/web/js/nearby-menu.js';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../site/4d');
const mode=process.argv[2], out=process.argv[3];
assert.ok(['desktop','mobile'].includes(mode) && out, 'usage: smoke_1871_business_inspect.mjs desktop|mobile OUT');
fs.mkdirSync(out,{recursive:true});
const {chromium}=createRequire(import.meta.url)('playwright');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{
  try {
    let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));
    if (file!==root && !file.startsWith(root+path.sep)) throw Error('outside mirror');
    if (fs.statSync(file).isDirectory()) file=path.join(file,'index.html');
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
  } catch {res.writeHead(404);res.end('missing');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const report={mode,tiers:[],inputs:[],errors:[],failures:[]};
let browser;
try {
  browser=await chromium.launch({args:['--no-sandbox','--enable-unsafe-swiftshader'],...(process.env.PW_EXECUTABLE?{executablePath:process.env.PW_EXECUTABLE}:{})});
  const mobile=mode==='mobile';
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:780}:{width:1280,height:800},deviceScaleFactor:1,isMobile:false,hasTouch:mobile,reducedMotion:'reduce'});
  const page=await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror',error=>report.errors.push(error.message));
  if (!mobile) await page.addInitScript(()=>{
    window.__businessPadButtons=[];
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{id:'Standard test controller',mapping:'standard',index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:window.__businessPadButtons.includes(i),value:window.__businessPadButtons.includes(i)?1:0}))}]});
  });
  await page.goto('http://127.0.0.1:'+server.address().port+'/1871/?detail=light&seed=3654&look=drag',{waitUntil:'domcontentloaded'});
  console.log(mode+' boot: waiting for ready');
  await page.waitForFunction(()=>window.__chicago4d?.ready||window.__chicago4d?.error,null,{timeout:240000,polling:1000});
  console.log(mode+' boot: ready');
  await page.waitForFunction(()=>['welcome','world'].includes(window.__chicago4d?.welcome?.state),null,{polling:1000});
  await page.evaluate(()=>{
    const a=window.__chicago4d;
    if(a.error) throw Error(a.error);
    if(a.welcome.state==='welcome') a.welcome.enter('spawn');
    document.exitPointerLock?.();
    document.getElementById('control-help-gotit')?.click();
    a.setAnimationHold(true);
    a.navigator.dock();document.activeElement?.blur?.();
  });
  await page.waitForFunction(()=>document.getElementById('gate')?.hidden===true,null,{polling:1000});
  await page.evaluate(()=>window.__chicago4d.renderer.setAnimationLoop(null));
  console.log(mode+' entered town');
  // Locate actual sign quads from their existing batch metadata, not guessed
  // historical parcel coordinates. Point the real walker at a quad and confirm
  // the live pick returns its own row and kind (not the roof behind it).
  async function aim(kind, origin=null) {
    return page.evaluate(({kind,origin})=>{
      const a=window.__chicago4d,c=a.contextCity,choices=[],diagnostics={choices:0,blocked:0,attempts:0,misses:{},examples:[]};
      a.navigator.dock();document.activeElement?.blur?.();
      // Same camera-only draw hold as smoke_renderer.mjs: candidate search reads no pixels.
      // Restore and draw before recording actual renderer statistics or screenshots.
      const render=a.renderer.render;
      a.renderer.render=(scene,camera)=>camera?.updateMatrixWorld?.();
      const deadline=Date.now()+90000;
      let found=null;
      try {
      c.group.updateMatrixWorld(true);
      c.group.traverse(m=>{
        const pos=m.geometry?.attributes?.position;
        if(!pos?.array)return;
        const far=m.name.includes(':far-signs:');
        for(const range of m.userData?.signRanges??[]){
          if(range.burnt)continue;
          if(['far','named','generic'].includes(kind) ? ['upper','wall','landmark'].includes(range.kind) : range.kind!==kind)continue;
          if(kind==='far'?!far:far)continue;
          const point=a.camera.position.clone().set(0,0,0);
          const end=Math.min(range.v0+3,range.v1);
          for(let i=range.v0;i<=end;i++)point.add(a.camera.position.clone().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld));
          point.divideScalar(end-range.v0+1);
          const normal=m.geometry.attributes.normal;
          const outward=normal?.array ? point.clone().fromBufferAttribute(normal,range.v0).transformDirection(m.matrixWorld) : point.clone().set(-range.row.sin,0,-range.row.cos);
          choices.push({point,range,far,outward,mesh:m});
        }
      });
      const distanceFromOrigin=x=>Math.hypot(x.point.x-(origin?.x??650),x.point.z-(origin?.z??250));
      choices.sort((x,y)=>distanceFromOrigin(x)-distanceFromOrigin(y));
      diagnostics.choices=choices.length;
      search: for(const {point,range,far,outward,mesh} of choices.slice(0,120)){
        if(Date.now()>deadline || (origin && Math.hypot(point.x-origin.x,point.z-origin.z)>100))break;
        const r=range.row;
        // Front normal as used by city-fronts and city-signs. Try modest
        // offsets on either side for a projecting or painted side board.
        for(const [along,distance] of [[0,9],[4,12],[-4,12],[0,18],[0,5]]){
          const e=point.x+outward.x*distance-outward.z*along,n=-point.z-outward.z*distance-outward.x*along;
          if(c.containsBuilding(e,n,0.5)||a.terrain.isWater(e,n)){diagnostics.blocked++;continue;}
          // teleport without altitude lands the walker. Keep both aim passes on foot,
          // so the second pass uses the same eye height as the first (visitor reach).
          a.setFly(false);
          a.walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(point.x-e,-point.z-n)*180/Math.PI,pitch_deg:0});
          a.step();
          const eye=a.camera.position.clone();
          a.walker.teleport({local_e:e,local_n:n,yaw_deg:Math.atan2(point.x-eye.x,-point.z+eye.z)*180/Math.PI,pitch_deg:Math.atan2(point.y-eye.y,Math.hypot(point.x-eye.x,point.z-eye.z))*180/Math.PI});
          a.step();a.step();
          const hit=c.pickAt(null,a.camera),side=hit?.record?.sidecar,attrs=side?.attributes??{};
          diagnostics.attempts++;
          if(!hit?.id?.startsWith('context:1871:'+r.id)||hit.signKind!==range.kind){
            const why=!mesh.visible?'hidden':!hit?'no hit':hit.id.startsWith('context:1871:'+r.id)?'own hull or other sign':'other building';
            diagnostics.misses[why]=(diagnostics.misses[why]??0)+1;
            if(diagnostics.examples.length<4)diagnostics.examples.push({wanted:r.id,kind:range.kind,got:hit?.id,gotKind:hit?.signKind,visible:mesh.visible,point:point.toArray(),eye:a.camera.position.toArray(),ndc:point.clone().project(a.camera).toArray()});
            continue;
          }
          if(kind==='named'&&!attrs.firm||kind==='generic'&&!attrs.trade||kind==='upper'&&!attrs.upstairs||kind==='wall'&&!attrs.advertiser)continue;
          found={id:hit.id,name:side.name,kind:hit.signKind,far,attrs};break search;
        }
      }
      } finally {a.renderer.render=render;}
      if(!found)return {missing:true,diagnostics};
      a.step();
      return {...found,caseKind:kind,diagnostics,stats:a.stats(),census:c.census};
    },{kind,origin});
  }
  async function step(){await page.evaluate(()=>{window.__chicago4d.step();window.__chicago4d.step();});}
  async function openBy(input,hit,tier,context='free'){
    const touchUI=mobile&&(input==='touch'||input==='nearby');
    let nearbyChoice=null;
    await page.evaluate(()=>{document.activeElement?.blur?.();});
    if(input==='nearby'){
      const trigger=page.locator('#btn-interact');
      assert.ok(await trigger.isVisible(),'Nearby control is discoverable');
      if(mobile)await trigger.tap();else await page.keyboard.press('r');
      await step();
      // T-3978: the menu is on the right; what is in front of the visitor leads, then Examine.
      const ahead=page.locator('#nearby-panel .nearby-row',{hasText:'In front of you'}).first();
      await ahead.waitFor({state:'visible'});
      assert.equal(await ahead.locator('.nearby-name').innerText(),splitTitle(hit.name)[0],'Nearby names the actual aimed business');
      await page.screenshot({path:path.join(out,context+'-'+tier+'-'+hit.kind+'-nearby.png')});
      // T-4118: a row with one thing to do (a business's card) opens it at once; one with
      // several opens its page, and Examine there. Back comes to whichever was chosen.
      nearbyChoice=await ahead.getAttribute('data-choice');
      if(mobile)await ahead.tap();else await ahead.click();
      await step();
      await page.waitForFunction(()=>window.__chicago4d.navigator.app==='inspect'
        ||!!document.querySelector('#nearby-panel [data-choice="examine"]')?.offsetParent,null,{polling:250});
      if(await page.evaluate(()=>window.__chicago4d.navigator.app!=='inspect')){
        const examine=page.locator('#nearby-panel [data-choice="examine"]');
        nearbyChoice='examine';
        if(mobile)await examine.tap();else await examine.click();
      }
    } else if(input==='keyboard')await page.keyboard.press('e');
    else if(input==='controller'){
      await page.evaluate(()=>{window.__businessPadButtons=[0];window.__chicago4d.step();window.__businessPadButtons=[];});
    } else {
      const bounds=await page.evaluate(()=>{const r=window.__chicago4d.renderer.domElement.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
      if(input==='touch')await page.touchscreen.tap(bounds.x,bounds.y);
      else await page.mouse.click(bounds.x,bounds.y);
    }
    await step();
    await page.waitForFunction(name=>window.__chicago4d.navigator.app==='inspect'&&document.getElementById('nav-app-inspect')?.textContent?.includes(name),hit.name,{polling:1000});
    const panel=page.locator('#nav-app-inspect');
    assert.ok(await panel.isVisible(),'Inspect panel actually visible');
    // Inspect deliberately remembers the last tab for the same building/record
    // (inspect-view.js). The named mobile sign repeats across tiers, so the
    // Sources tab from the preceding check may be active. Return via the real
    // visible Overview control, never by opening Inspect programmatically.
    const overview=panel.locator('[data-insp-tab="overview"]');
    assert.ok(await overview.isVisible(),'Overview tab is discoverable');
    if(await overview.getAttribute('aria-selected')!=='true'){
      if(touchUI)await overview.tap();else await overview.click();
    }
    await page.waitForFunction(name=>{
      const p=document.getElementById('nav-app-inspect');
      return p?.querySelector('[data-insp-tab="overview"]')?.getAttribute('aria-selected')==='true'&&p.innerText.includes(name);
    },hit.name,{polling:1000});
    const visible=await panel.innerText();
    assert.ok(visible.includes(hit.name),'Inspect shows selected '+hit.name);
    const suffix=context+'-'+tier+'-'+input+'-'+hit.caseKind;
    await page.screenshot({path:path.join(out,suffix+'.png')});
    const result={context,tier,input,id:hit.id,name:hit.name,kind:hit.kind,caseKind:hit.caseKind,visible};
    if(hit.attrs.firm||hit.attrs.upstairs||hit.attrs.advertiser){
      const sources=panel.locator('[data-insp-tab="sources"]');
      assert.ok(await sources.isVisible(),'Sources tab is discoverable');
      if(touchUI)await sources.tap();else await sources.click();
      await page.waitForFunction(()=>[...document.querySelectorAll('#nav-app-inspect a[href]')].some(a=>a.href.includes('archive.org/details/edwardsannualdir141871chic')));
      result.sourceLink=true;
      await page.screenshot({path:path.join(out,suffix+'-sources.png')});
      if (mobile && context === 'jaunt') {
        // The collapsed outing bar must leave both the source title and its citation readable.
        const rows = panel.locator('[data-insp-pane="sources"] .src-source');
        assert.ok(await rows.count() >= 2, 'two source disclosures in this business record');
        for (let index = 0; index < 2; index++) {
          const row = rows.nth(index);
          const title = row.locator(':scope > summary');
          await title.tap();
          assert.ok(await row.evaluate(el => el.open), 'source disclosure opened');
          const disclosure = row.locator('.src-cites > summary');
          await disclosure.tap();
          const citation = row.locator('.cites li').first();
          const readable = await citation.evaluate(el => {
            el.scrollIntoView({block:'center'});
            const r = el.getBoundingClientRect();
            const screen = el.closest('.nav-screen').getBoundingClientRect();
            const y = (Math.max(r.top, screen.top) + Math.min(r.bottom, screen.bottom)) / 2;
            const x = r.left + r.width / 2;
            const top = document.elementFromPoint(x, y);
            return {text:el.innerText, x, y, hit:el.contains(top), top:top?.outerHTML?.slice(0,150)};
          });
          assert.ok(readable.text && readable.hit, 'citation text covered: '+JSON.stringify(readable));
          (result.citations ??= []).push(readable);
          await page.screenshot({path:path.join(out,suffix+'-source-'+(index+1)+'.png')});
        }
      }
    }
    if (mobile && input === 'nearby') {
      await panel.getByRole('button',{name:'Back to Nearby'}).tap();
    } else await page.keyboard.press('Escape');
    await step();
    if(input==='nearby'){
      const chosen=page.locator(`#nearby-panel [data-choice="${nearbyChoice}"]`);
      await chosen.waitFor({state:'visible'});
      assert.ok(await page.evaluate(id=>document.activeElement?.dataset?.choice===id,nearbyChoice),'Back restores the same Nearby choice');
      result.nearbyBack=true;
      await page.keyboard.press('Escape');await step();
      await page.keyboard.press('Escape');await step();
    }
    report.inputs.push(result);
    await page.evaluate(()=>{window.__chicago4d.navigator.dock();document.activeElement?.blur?.();});
  }
  const cdp=await ctx.newCDPSession(page),observed=new Set();
  for(const tier of ['light','balanced','full']){
    console.log(mode+' tier '+tier);
    await page.evaluate(async tier=>{const a=window.__chicago4d,r=a.renderer,draw=r.render;try{r.render=(scene,camera)=>camera?.updateMatrixWorld?.();await a.setDetail(tier);}finally{r.render=draw;}a.step();},tier);
    const row={tier,signs:[]};
    report.tiers.push(row);
    for(const kind of ['named','generic','upper','wall','far','landmark']){
      console.log(mode+' '+tier+' seeking '+kind);
      const hit=await aim(kind);
      console.log(mode+' '+tier+' '+kind+': '+(hit?.name??'not found'));
      if(!hit||hit.missing){console.log('search diagnostics '+JSON.stringify(hit?.diagnostics));row.signs.push({kind,missing:true,diagnostics:hit?.diagnostics});continue;}
      observed.add(kind);row.signs.push({kind,...hit});
      // Keep the absolute budget failure red, but collect independent input
      // and memory evidence before ending the job. Dev also exceeds the
      // light triangle ceiling at some storefront stands (T-3969 comparison).
      if(!hit.stats.withinBudget)report.failures.push('draw/triangle budget '+tier+'/'+kind+' '+JSON.stringify(hit.stats));
      // Diagnose one actually failing stand per tier without hiding objects or
      // changing the camera, tier, threshold or original measurement. Charge
      // renderer.info deltas to top-level scene layers, following the actual
      // renderBufferDirect accounting in qa_t3312_alley_corner.mjs.
      if(!hit.stats.withinBudget&&!row.layerDiagnostic){
        try {
          row.layerDiagnostic=await page.evaluate(()=>{
            const a=window.__chicago4d,R=a.renderer,original=R.renderBufferDirect,by=new Map(),subgroups=new Map(),objects=new Map();
            // Diagnostic only: classify real draw submissions, including shadow/other
            // passes, without changing visibility, LOD, or the renderer's result.
            const classify=(layer,o)=>{
              const name=o.name||'';
              if(layer==='context:1871'){
                if(o.userData?.contextTier)return o.userData.contextTier;
                if(name.includes(':far-signs:'))return 'far-signs';
                if(name.endsWith(':aprons'))return 'aprons';
                if(o.userData?.layer==='infrastructure')return 'infrastructure';
                if(o.userData?.signRanges?.length)return 'detailed-signs';
              }
              // Strip cell-coordinate suffixes for the same mesh family.
              return name.replace(/:-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?(?=:|$)/g,':cell')||o.type;
            };
            const before=a.stats();
            R.renderBufferDirect=function(camera,scene,geometry,material,object,group){
              const start=R.info.render.triangles;
              const result=original.call(this,camera,scene,geometry,material,object,group);
              const delta=R.info.render.triangles-start;
              if(delta>0){
                let top=object;
                while(top.parent&&top.parent!==a.scene3d)top=top.parent;
                const key=top.name||top.type;
                const charge=by.get(key)||{layer:key,view:0,other:0};
                charge[camera===a.camera?'view':'other']+=delta;
                by.set(key,charge);
                if(['context:1871','railway','fleet-1871','street-trees'].includes(key)){
                  const pass=camera===a.camera?'view':'other',family=classify(key,object),subkey=key+' / '+family;
                  const sub=subgroups.get(subkey)||{layer:key,family,view:0,other:0,viewDraws:0,otherDraws:0};
                  sub[pass]+=delta;sub[pass+'Draws']++;subgroups.set(subkey,sub);
                  const obj=objects.get(object)||{layer:key,family,name:object.name,type:object.type,instances:object.isInstancedMesh?object.count:null,view:0,other:0};
                  obj[pass]+=delta;objects.set(object,obj);
                }
              }
              return result;
            };
            try{R.render(a.scene3d,a.camera);}finally{R.renderBufferDirect=original;}
            const after=a.stats();
            const layers=[...by.values()].sort((x,y)=>(y.view+y.other)-(x.view+x.other));
            const accounted=layers.reduce((sum,x)=>sum+x.view+x.other,0);
            return {camera:a.camera.position.toArray(),before:before.triangles,after:after.triangles,
              budget:after.budget,accounted,unaccounted:after.triangles-accounted,layers,
              subgroups:[...subgroups.values()].sort((x,y)=>(y.view+y.other)-(x.view+x.other)),
              largestObjects:[...objects.values()].sort((x,y)=>(y.view+y.other)-(x.view+x.other)).slice(0,16)};
          });
          row.layerDiagnostic.caseKind=kind;
          console.log('T3968_LAYER_DIAGNOSTIC '+mode+' '+tier+' '+JSON.stringify(row.layerDiagnostic));
        }catch(error){
          row.layerDiagnostic={caseKind:kind,error:String(error)};
          console.log('T3968_LAYER_DIAGNOSTIC unavailable '+mode+' '+tier+' '+String(error));
        }
      }
      fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
      const input=kind==='named'?(mobile?'touch':'mouse'):!mobile&&kind==='generic'?'keyboard':!mobile&&kind==='upper'?'controller':tier==='light'?(mobile?'touch':'mouse'):null;
      if(input)try{await openBy(input,hit,tier);}catch(error){
        report.failures.push(tier+'/'+input+'/'+kind+': '+String(error.stack??error));
        await page.screenshot({path:path.join(out,tier+'-'+input+'-failure.png')}).catch(()=>{});
        await page.evaluate(()=>{window.__businessPadButtons=[];window.__chicago4d.navigator.dock();document.activeElement?.blur?.();});
      }
    }
    await cdp.send('HeapProfiler.collectGarbage');
    row.heap=await cdp.send('Runtime.getHeapUsage');
    row.stats=await page.evaluate(()=>({stats:window.__chicago4d.stats(),uploadRelease:window.__chicago4d.uploadRelease,census:window.__chicago4d.contextCity.census}));
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));
  }
  // A real jaunt session (instant arrival is an existing visitor option), with
  // controlled camera placement at a visible sign within 100m of the first stop.
  // This does not simulate the walk to the sign: all inspection and Nearby UI
  // actions after positioning are real browser input, with the outing still active.
  try {
    const outing='a-message-for-the-opera-house';
    await page.waitForFunction(()=>typeof window.__chicago4d?.jaunts?.start==='function',null,{polling:1000});
    assert.ok(await page.evaluate(id=>window.__chicago4d.jaunts.start(id,{mode:'instantly'}),outing),'Jaunt starts');
    await step();
    await page.waitForFunction(id=>{
      const app=window.__chicago4d;
      // The renderer loop is paused for this smoke; advance the outing through its arrival.
      app.step();
      return app.jaunts.state?.jaunt?.id===id&&app.jaunts.state.phase==='atStop';
    },outing,{polling:1000,timeout:180000});
    const origin=await page.evaluate(()=>{const p=window.__chicago4d.camera.position;return {x:p.x,z:p.z};});
    for(const kind of ['named','upper']) {
      // On a phone the expanded story deliberately covers the street. Use the
      // existing visitor-facing collapse button to explore without ending the outing.
      if(mobile) {
        const collapse=page.getByRole('button',{name:'Collapse the outing panel'});
        if(await collapse.isVisible())await collapse.tap();
        await page.waitForFunction(()=>document.getElementById('jaunt-panel')?.classList.contains('jaunt-collapsed'));
      }
      const hit=await aim(kind,origin);
      assert.ok(hit&&!hit.missing,'No actual '+kind+' sign within 100m of first jaunt stop: '+JSON.stringify(hit?.diagnostics));
      if(!hit.stats.withinBudget)report.failures.push('draw/triangle budget jaunt/'+kind+' '+JSON.stringify(hit.stats));
      await openBy('nearby',hit,'full','jaunt');
      assert.ok(await page.evaluate(id=>window.__chicago4d.jaunts.state?.jaunt?.id===id&&window.__chicago4d.jaunts.state.phase==='atStop',outing),'Inspect and Back preserve the active jaunt stop');
    }
  } catch(error) {report.failures.push('jaunt Nearby: '+String(error.stack??error));await page.screenshot({path:path.join(out,'jaunt-nearby-failure.png')}).catch(()=>{});}
  finally {await page.evaluate(()=>window.__chicago4d.jaunts?.end?.()).catch(()=>{});fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
  for(const kind of ['named','generic','upper','wall','far','landmark'])assert.ok(observed.has(kind),'No real visible '+kind+' sign inspected in any tier');
  for(const tier of ['light','balanced','full']) for(const input of mobile?['touch']:['mouse','keyboard','controller'])assert.ok(report.inputs.some(x=>x.input===input&&x.tier===tier),'Missing visitor input: '+tier+'/'+input);
  for(const kind of ['named','generic','upper','wall','far','landmark'])assert.ok(report.inputs.some(x=>x.context==='free'&&x.caseKind===kind),'Missing free exploration Inspect UI: '+kind);
  assert.equal(report.inputs.filter(x=>x.context==='jaunt'&&x.input==='nearby'&&x.nearbyBack).length,2,'Missing named and upstairs Nearby/Back evidence during active jaunt');
  assert.equal(report.errors.length,0,'Browser page errors: '+report.errors.join('; '));
  await ctx.close();
  assert.equal(report.failures.length,0,report.failures.join('\n'));
} catch(error) {report.failures.push(String(error.stack??error));console.error(error);process.exitCode=1;}
finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));}
console.log('T-3968 '+mode+' evidence: '+JSON.stringify({inputs:report.inputs.map(x=>[x.tier,x.input,x.name]),tiers:report.tiers.map(x=>({tier:x.tier,heap:x.heap,signs:x.signs.map(y=>[y.kind,y.name??'missing'])})),failures:report.failures,errors:report.errors}));
