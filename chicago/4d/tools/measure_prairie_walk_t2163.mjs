// T-2163: what walking the whole 1904 Prairie Avenue draft costs, on the phone and on a desktop,
// at each Scene detail tier. Boots the published /1904/ (390x780 DPR 3 touch, as the owner's
// iPhone, and 1280x800), enters at spawn, then for light, balanced and full in turn walks
// Prairie Avenue's roadway centre from 16th to 22nd Street every 80 m, looking south, plus a
// stand in each of the three alley pairs. At every stand three frames are stepped and read:
//   heap / arraybuffers  CDP Runtime.getHeapUsage (usedSize, backingStorageSize), MiB
//   frame / js / render  ms for the page's whole step(), and the renderer.render share of it.
//                        SwiftShader draws on the CPU, so `render` is NOT a phone GPU's time;
//                        `js` (the step less the render) is real main-thread work.
//   tris / calls         renderer.info.render after the frame.
// The GL-side resident total is the standard meter's job: `node tools/measure_memory.mjs
// --walk prairie-street --only mobile|desktop`, run beside this.
//   node tools/measure_prairie_walk_t2163.mjs [--only mobile|desktop] [--json out.json]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const root=process.cwd(),require=createRequire(path.join(root,'tools/qa.mjs'));
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=await import('/opt/node-tools/node_modules/playwright/index.mjs'));}
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const site=path.resolve(root,arg('--root')||'../../site/4d');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.svg':'image/svg+xml','.ktx2':'image/ktx2','.wasm':'application/wasm','.webp':'image/webp'};
const server=http.createServer((req,res)=>{let p=path.join(site,decodeURIComponent(req.url.split('?')[0]));
 try{if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(p).pipe(res)}catch{res.writeHead(404);res.end('missing')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const grid=JSON.parse(fs.readFileSync(path.join(root,'data/street_grid/1904.json'),'utf8'));
const cw=grid.carriageways.filter(c=>c.street==='prairie');
const centreE=n=>{for(const c of cw){const p=c.polygon_local_m,nA=p[0][1],nB=p[1][1];
 if(n<=nA+1&&n>=nB-1){const t=(n-nA)/(nB-nA);return ((p[0][0]+(p[1][0]-p[0][0])*t)+(p[3][0]+(p[2][0]-p[3][0])*t))/2;}}return 1402;};
const STANDS=[];
for(let n=-2950;n>=-3750;n-=80)STANDS.push({id:`prairie-${-n}`,e:centreE(n),n,yaw:180});
// the middle of each alley pair's run (west alleys E ~1333, east ~1470), looking south
for(const [id,e,n] of [['alley-w-16-18',1331,-3080],['alley-w-18-20',1335,-3340],['alley-w-20-22',1337,-3600],
 ['alley-e-18-20',1470,-3400],['alley-e-20-22',1472,-3560]])STANDS.push({id,e,n,yaw:180});
const VPS=[{id:'mobile',viewport:{width:390,height:780},dsf:3,mobile:true},{id:'desktop',viewport:{width:1280,height:800},dsf:1,mobile:false}];
const browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const out=[];
try{
for(const vp of VPS){
 if(arg('--only')&&arg('--only')!==vp.id)continue;
 const ctx=await browser.newContext({viewport:vp.viewport,deviceScaleFactor:vp.dsf,isMobile:vp.mobile,hasTouch:vp.mobile});
 const page=await ctx.newPage();page.setDefaultTimeout(900000);
 const cdp=await ctx.newCDPSession(page);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const t0=Date.now();
 await page.goto(`http://127.0.0.1:${server.address().port}/1904/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__chicago4d?.ready||window.__chicago4d?.error,null,{timeout:1500000,polling:500});
 const ready_s=(Date.now()-t0)/1000;
 await page.waitForFunction(()=>window.__chicago4d?.welcome.state==='welcome',null,{timeout:400000,polling:500});
 const bootTier=await page.evaluate(()=>{const a=__chicago4d;if(!a.welcome.enter('spawn'))throw Error('welcome entry failed');
  document.exitPointerLock?.();document.getElementById('control-help-gotit')?.click();a.renderer.setAnimationLoop(null);
  const r=a.renderer;if(!r.__t2163){const orig=r.render.bind(r);r.__ms=0;r.render=(s,c)=>{const t=performance.now();orig(s,c);r.__ms+=performance.now()-t;};r.__t2163=1;}
  return a.detail;});
 await page.waitForFunction(()=>document.getElementById('gate').hidden);
 const entered_s=(Date.now()-t0)/1000;
 console.log(vp.id,'ready',ready_s.toFixed(0),'s, entered',entered_s.toFixed(0),'s, boot tier',bootTier);
 const tiers=[];
 for(const tier of ['light','balanced','full']){
  const ts=Date.now();
  await page.evaluate(async t=>{await __chicago4d.setDetail(t);__chicago4d.step();},tier);
  const switch_s=(Date.now()-ts)/1000;
  const rows=[];
  for(const st of STANDS){
   const r=await page.evaluate(({e,n,yaw})=>{const a=__chicago4d;a.setFly(false);
    a.walker.teleport({local_e:e,local_n:n,yaw_deg:yaw,pitch_deg:0});
    const fr=[];for(let k=0;k<3;k++){a.renderer.__ms=0;const t=performance.now();a.step();const f=performance.now()-t;fr.push([f,a.renderer.__ms]);}
    const info=a.renderer.info.render;return {frames:fr,tris:info.triangles,calls:info.calls,problems:a.problems.length};},st);
   const h=await cdp.send('Runtime.getHeapUsage');
   const last=r.frames.at(-1);
   rows.push({stand:st.id,heap_mb:+(h.usedSize/1048576).toFixed(1),arraybuffers_mb:+((h.backingStorageSize||0)/1048576).toFixed(1),
    frame_ms:+last[0].toFixed(1),render_ms:+last[1].toFixed(1),js_ms:+(last[0]-last[1]).toFixed(1),tris:r.tris,calls:r.calls});
  }
  const med=k=>{const v=rows.map(x=>x[k]).sort((a,b)=>a-b);return v[v.length>>1];},max=k=>Math.max(...rows.map(x=>x[k]));
  const sum={tier,switch_s,heap_mb_max:max('heap_mb'),arraybuffers_mb_max:max('arraybuffers_mb'),js_ms_median:med('js_ms'),js_ms_max:max('js_ms'),
   render_ms_median:med('render_ms'),tris_max:max('tris'),calls_max:max('calls')};
  console.log(vp.id,JSON.stringify(sum));
  tiers.push({...sum,rows});
 }
 out.push({viewport:vp.id,size:`${vp.viewport.width}x${vp.viewport.height}`,dpr:vp.dsf,ready_s,entered_s,boot_tier:bootTier,errors,tiers});
 await ctx.close();
}
}finally{await browser.close();server.close();
 const j=arg('--json');if(j)fs.writeFileSync(j,JSON.stringify({ticket:'T-2163',on:new Date().toISOString(),machine:'cloud container, SwiftShader (no GPU)',readings:out},null,1));}
