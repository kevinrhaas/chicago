// T-2163: walk the whole 1904 Prairie Avenue draft. Both sidewalks from 16th to 22nd Street,
// every 40 m, each looking across at the far frontage, and each of the seven alleys behind the
// lots, every 60 m, looking along it; plus the two lots this ticket gives grounds (1635, 2126).
// Renders the published /1904/ app at 390x780 light (the phone) and, with QA_VIEWPORT=desktop,
// 1280x800 full. Writes one still per stand and <tag>-walk.json (page errors, problems, what the eye
// stood over) to QA_OUT, /tmp/prairie-walk-2163 by default (stills go to chicago-evidence, never here).
//   node tools/qa_prairie_walk_t2163.mjs                                   (after tools/publish.sh)
//   QA_TAG=before QA_ONLY=lots QA_VIEWPORT=desktop node tools/qa_prairie_walk_t2163.mjs
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
const root=process.cwd(),require=createRequire(path.join(root,'tools/qa.mjs'));
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=await import('/opt/node-tools/node_modules/playwright/index.mjs'));}
const site=path.resolve(root,process.env.QA_SITE||'../../site/4d'),out=process.env.QA_OUT||'/tmp/prairie-walk-2163',TAG=process.env.QA_TAG||'after';
fs.mkdirSync(out,{recursive:true});
const grid=JSON.parse(fs.readFileSync(path.join(root,'data/street_grid/1904.json'),'utf8'));
// Prairie's roadway centre from its three carriageway polygons (16-18, 18-20, 20-22)
const cw=grid.carriageways.filter(c=>c.street==='prairie');
const centreE=n=>{for(const c of cw){const p=c.polygon_local_m,nA=p[0][1],nB=p[1][1];
 if(n<=nA+1&&n>=nB-1){const t=(n-nA)/(nB-nA);return ((p[0][0]+(p[1][0]-p[0][0])*t)+(p[3][0]+(p[2][0]-p[3][0])*t))/2;}}return 1402;};
const STANDS=[];
// the two lots given grounds here: 1635 (east side, 16th-18th) and 2126 (west side, 20th-22nd)
STANDS.push(['lot-1635-from-street',[centreE(-3041),-3041,1.6],[1424,-3041,1.4],'lots']);
STANDS.push(['lot-1635-oblique',[centreE(-3025)-2,-3025,1.6],[1424,-3043,1.2],'lots']);
STANDS.push(['lot-1635-above',[centreE(-3016),-3016,30],[1424,-3043,0],'lots']);
STANDS.push(['lot-2126-from-street',[centreE(-3696),-3696,1.6],[1386,-3696,1.6],'lots']);
STANDS.push(['lot-2126-oblique',[centreE(-3712)+2,-3712,1.6],[1388,-3694,1.6],'lots']);
STANDS.push(['lot-2126-above',[centreE(-3722),-3722,30],[1388,-3696,0],'lots']);
for(let n=-2955;n>=-3755;n-=40){const e=centreE(n),k=String(-n);
 STANDS.push([`east-walk-${k}`,[e+8.3,n,1.6],[e-30,n-18,2.5],'walks']);
 STANDS.push([`west-walk-${k}`,[e-8.3,n,1.6],[e+30,n-18,2.5],'walks']);}
for(const al of grid.alleys){const p=al.polygon_local_m,ns=p.map(q=>q[1]),n0=Math.max(...ns)-4,n1=Math.min(...ns)+4;
 // the alley's middle at n: halfway between the polygon's westmost and eastmost crossings of n
 const eAt=n=>{const xs=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];
  if((a[1]-n)*(b[1]-n)<=0&&a[1]!==b[1])xs.push(a[0]+(b[0]-a[0])*(n-a[1])/(b[1]-a[1]));}
  return xs.length?(Math.min(...xs)+Math.max(...xs))/2:p.reduce((s,q)=>s+q[0],0)/p.length;};
 for(let n=n0;n>n1;n-=60)STANDS.push([`${al.id}-${String(-Math.round(n))}`,[eAt(n),n,1.7],[eAt(n-30),n-30,1.2],'alleys']);}
const ONLY=process.env.QA_ONLY?process.env.QA_ONLY.split(','):null;
const stands=STANDS.filter(s=>!ONLY||ONLY.includes(s[3]));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.svg':'image/svg+xml','.ktx2':'image/ktx2','.wasm':'application/wasm','.webp':'image/webp'};
const server=http.createServer((req,res)=>{let p=path.join(site,decodeURIComponent(req.url.split('?')[0]));
 try{if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(p).pipe(res)}catch{res.writeHead(404);res.end('missing')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.PW_EXECUTABLE||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const results=[];let failed=null;
try{
for(const [label,viewport,detail] of [['mobile',{width:390,height:780},'light'],['desktop',{width:1280,height:800},'full']]){
 if((process.env.QA_VIEWPORT||'mobile')!==label)continue;
 const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:label==='mobile',hasTouch:label==='mobile'});
 const page=await context.newPage();page.setDefaultTimeout(400000);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 const t0=Date.now();
 await page.goto(`http://127.0.0.1:${server.address().port}/1904/`,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__chicago4d?.ready||window.__chicago4d?.error,null,{timeout:1500000,polling:1000});
 await page.waitForFunction(()=>window.__chicago4d?.welcome.state==='welcome',null,{timeout:400000,polling:1000});
 const bootS=Math.round((Date.now()-t0)/1000);console.log(TAG,label,'booted in',bootS,'s');
 await page.evaluate(async detail=>{const a=__chicago4d;if(!a.welcome.enter('spawn'))throw Error('welcome entry failed');document.exitPointerLock?.();document.getElementById('control-help-gotit')?.click();a.renderer.setAnimationLoop(null);await a.setDetail(detail);a.step();},detail);
 await page.waitForFunction(()=>document.getElementById('gate').hidden);
 const frame=(pos,target)=>page.evaluate(({pos,target})=>{const a=__chicago4d;
  const p=[pos[0],pos[1],a.terrain.surfaceHeight(pos[0],pos[1])+pos[2]],t=[target[0],target[1],a.terrain.surfaceHeight(target[0],target[1])+target[2]];
  a.setFly(true);a.walker.teleport({local_e:p[0],local_n:p[1],altitude_m:pos[2],yaw_deg:Math.atan2(t[0]-p[0],t[1]-p[1])*180/Math.PI,pitch_deg:Math.atan2(t[2]-p[2],Math.hypot(t[0]-p[0],t[1]-p[1]))*180/Math.PI});a.step();
  a.camera.position.set(p[0],p[2],-p[1]);a.camera.lookAt(t[0],t[2],-t[1]);a.camera.updateMatrixWorld();a.world.follow(a.camera.position);a.world.aim(a.camera);
  a.streetTrees?.update?.(0,a.camera);a.streetTrees?.settle?.();a.contextCity?.update?.(a.camera);a.renderer.render(a.scene3d,a.camera);
  const mem=performance.memory?{heap_mb:Math.round(performance.memory.usedJSHeapSize/1048576)}:{};
  return {problems:a.problems.slice(-3),...mem};
 },{pos,target});
 const shots=[];
 for(const [name,pos,target] of stands){
  await frame(pos,target);const o=await frame(pos,target);
  await page.screenshot({path:path.join(out,`${TAG}-${label}-${name}.jpg`),type:'jpeg',quality:80,timeout:400000});
  shots.push({name,pos,target,...o});console.log(TAG,label,name,JSON.stringify(o).slice(0,120));
 }
 results.push({label,detail,boot_s:bootS,errors,shots});
 console.log(`${TAG} ${label}: errors ${errors.length}`,errors.slice(0,3));
 await context.close();
}
}catch(e){failed=e;}
finally{await browser.close();server.close();fs.writeFileSync(path.join(out,`${TAG}-walk.json`),JSON.stringify(results,null,1));}
if(failed){console.error(String(failed).slice(0,3000));process.exit(1);}
