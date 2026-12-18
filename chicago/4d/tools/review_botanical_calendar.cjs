#!/usr/bin/env node
// From chicago/4d, with Playwright available. OUT=/tmp/calendar node
// tools/review_botanical_calendar.cjs [year ...]. Comma lists in MONTHS,
// HOURS (HH:MM), WEATHER (auto,none,rain,snow), TIERS and DISTANCES
// (camera distance multipliers) restrict or expand the review.
// VIEWPORT=mobile uses the touch viewport. Keep its OUT separate from
// desktop. RESUME=1 continues an interrupted sweep in the same build.
// BASELINE=/path/to/previous/out requires identical cameras, conditions
// and a bounded total scene cost for each pair. CANOPY=1 looks upward.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const out = path.resolve(process.env.OUT || '/tmp/chicago-plant-calendar');
const baseline = process.env.BASELINE && path.resolve(process.env.BASELINE);
assert(!baseline || baseline!==out,'Use separate directories for the two builds');
function checkFrame(key,data) {
  const {activityTriangles,weather,season,census} = data;
  assert(census.triangles>0 && census.calls>0,key+' empty render');
  assert(activityTriangles<=144,key+' visitor budget');
  if (season==='winter' || weather!=='none') assert.equal(activityTriangles,0,key+' inactive season or weather');
  if (!baseline) return;
  const old=JSON.parse(fs.readFileSync(path.join(baseline,key+'.json'),'utf8'));
  for (const field of ['camera','orientation','fov','viewport','pose','distance','weather','date','season','tier','time'])
    assert.deepEqual(data[field],old[field],key+' mismatch in '+field);
  // Traffic and streaming change the total even at a fixed camera.
  // Flag large excursions for a fresh matched review. The renderer's
  // own worst-case gate still enforces the device-specific ceilings.
  assert(census.triangles<=1.10*old.census.triangles,key+' scene triangle count grew by over 10%');
}
const list = (key, def) => (process.env[key] || def).split(',');
const mobile = process.env.VIEWPORT === 'mobile';
const viewport = mobile ? {width:390,height:780} : {width:990,height:660};
// ELMS=street or ELMS=side frames the same two street trees across
// the seasons. ELMS=avenue backs away along the street at 1904
// or over the shore at 1871. Use a separate OUT for each profile.
const elms = process.env.ELMS;
if (elms) assert(['street','side','avenue'].includes(elms) && process.env.SPECIMENS!=='1');
const poses = elms==='avenue' ? {
  1871:[1153,-814,4.2,1103.28,-797.27,9.3],
  1904:[1265,-3369,3.5,1274.01,-3316.99,9.5],
} : elms ? {
  1871:[...(elms==='street' ? [1106,-817] : [1120,-805]),1.6,1103.28,-797.27,9.3],
  1904:[...(elms==='street' ? [1261,-3325] : [1265,-3303]),1.6,1274.01,-3316.99,8.8],
} : {
  1812:[1151,315,1.6,1156,323,5],
  1835:[-186,692,1.55,-179,692,2],
  1871:[1099,-800,1.6,1103.28,-797.27,1],
  1893:[4825.1,-12087.4,1.55,4826.858,-12086.147,1.23],
  1904:[1283.18,-3313.72,1.34,1284.43,-3313.59,.91],
  1933:[2015.8,-2723,1.22,2018.79,-2721.18,.33],
};
// SPECIMENS=1 uses the matched botanical review poses. Keep those
// captures separate from the default wider landscape camera set.
const specimens = process.env.SPECIMENS === '1';
if (specimens) for (const [year,row] of Object.entries(require('./flora_references.json')))
  poses[year] = row.pose;
// Under the same trees, looking up through the sunlit branches.
const canopy = process.env.CANOPY==='1';
if (canopy) {
  assert(!elms && !specimens);
  for (const year of Object.keys(poses)) delete poses[year];
  Object.assign(poses,{
    1812:[1142.4,350.6,1.55,1146,352.5,10],
    1871:[1103,-801.5,1.62,1103.28,-797.27,12],
    1904:[1272,-3320,1.63,1274.01,-3316.99,12],
  });
}
const years = process.argv.length>2 ? process.argv.slice(2) : Object.keys(poses);
const types = {'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm',
  '.json':'application/json','.html':'text/html','.css':'text/css','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const server = http.createServer((req,res) => {
  try {
    const file = path.resolve(root, '.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if (!file.startsWith(root+path.sep) || !fs.statSync(file).isFile()) throw Error();
    res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch { res.writeHead(404).end(); }
});

async function capture({alongStreet,pose, distance, tier, weather, hour, date}) {
  const a = window.__chicago4d;
  const change = (id,value) => {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const delay = ms => new Promise(r=>setTimeout(r,ms));
  if (a.season.date!==date) {
    change('s-view-day',date);
    if (a.season.date!==date) throw Error('Date control did not select '+date);
    // Await completion of the same scene rebuild started by Settings.
    await a.season.plantingReady;
  }
  if (hour!=='scene') await a.timeOfDay.set(hour);
  const mode=weather==='auto'?'auto':'manual';
  change('s-weather',mode);
  if (weather!=='auto') {
    change('s-weather-precip',weather);
    change('s-weather-cloud',weather==='none'?'clear':'overcast');
    change('s-weather-wind',weather==='none'?'1':'7');
    change('s-weather-intensity','.7');
    const w=a.weather.current;
    a.weather.wetness.set({...w,rain:weather==='rain'?w.intensity:0,snap:true});
  }
  const [e,n,h,x,y,k]=pose;
  const u=alongStreet ? e : x+(e-x)*distance, v=y+(n-y)*distance;
  a.walker.teleport({local_e:u,local_n:v,altitude_m:h,yaw_deg:Math.atan2(x-u,y-v)*180/Math.PI,
    pitch_deg:Math.atan2(k-h,Math.hypot(x-u,y-v))*180/Math.PI});
  await delay(950);
  if (a.welcome.state!=='world') throw Error('Planting review needs an active walk');
  const {camera,renderer,terrain,world}=a;
  renderer.setPixelRatio(1);
  camera.position.set(u,terrain.surfaceHeight(u,v)+h,-v);
  camera.lookAt(x,terrain.surfaceHeight(x,y)+k,-y);
  camera.updateMatrixWorld();
  world.follow(camera.position);
  world.aim(camera);
  for(const layer of [a.trees,a.streetTrees,a.frontYards,a.contextCity,a.lots1871]) {
    layer?.update?.(.25,camera);
    layer?.settle?.();
  }
  const gl=renderer.getContext();
  const draw=()=>{
    renderer.info.reset();
    const ultra=tier==='ultra' && a.ultra.begin();
    if (tier==='ultra' && !ultra) throw Error('Ultra unavailable');
    renderer.render(a.scene3d,camera);
    const census={...renderer.info.render};
    if (ultra) a.ultra.end(camera);
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    return census;
  };
  const census=draw(), renderMs=[];
  for(let i=0;i<3;i++) {
    const start=performance.now();
    draw();
    renderMs.push(performance.now()-start);
  }
  const code = gl.getError();
  if(gl.isContextLost() || code!==gl.NO_ERROR) throw Error('WebGL '+code+' on '+date+' at '+tier);
  const activity=a.scene3d.getObjectByName('plant-visitors');
  return { activityTriangles:activity?.visible ? activity.geometry.drawRange.count/3 : 0,
    date:world.sunDate, season:a.season.current, time:world.sunTime, tier, weather:a.weather.current.precip,
    camera:camera.position.toArray(), pose, distance, census, renderMs,
    orientation:camera.quaternion.toArray(), fov:camera.fov,
    jpg:renderer.domElement.toDataURL('image/jpeg',.93).split(',')[1] };
}

async function review(browser, year) {
  const page = await browser.newPage({viewport, hasTouch:mobile, deviceScaleFactor:mobile?2:1});
  const errors=[];
  page.on('console',m=>{if(m.type()==='warning' && /INVALID_|GL_ERROR/.test(m.text())) console.error(m.text().slice(0,400));});
  page.on('pageerror', e=>errors.push(String(e)));
  page.on('console', m=>{if(m.type()==='error' && !m.text().includes('Failed to load resource')) errors.push(m.text().slice(0,1400));});
  try {
    await page.addInitScript(tier=>{
      localStorage.setItem('chicago4d.detail',tier==='ultra'?'full':tier);
      localStorage.setItem('chicago4d.entered','1');
    },list('TIERS','full')[0]);
    await page.goto('http://127.0.0.1:'+server.address().port+'/renderers/web/index.html?year='+year+'&device=standard',
      {waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__chicago4d?.ready||window.__chicago4d?.error,null,{timeout:180000});
    await page.evaluate(async()=>{
      const a=window.__chicago4d;
      if(a.error) throw Error(a.error);
      // The renderer can be ready several frames before the welcome
      // screen accepts entry. A locked preview suppresses local activity.
      const until=Date.now()+90000;
      while (a.welcome.state!=='world') {
        if (Date.now()>until) throw Error('Failed to enter the walk');
        if (a.welcome.state==='welcome') a.welcome.enter('spawn');
        await new Promise(r=>setTimeout(r,120));
      }
      document.exitPointerLock?.();
      document.getElementById('control-help-gotit')?.click();
      a.setFly(true);
    });
    for(const tier of list('TIERS','full')) {
      await page.evaluate(async t=>{
        const a=window.__chicago4d;
        const detail=t==='ultra'?'full':t;
        // Release Ultra's render targets before rebuilding a lower tier.
        if (t!=='ultra') a.setUltra(false);
        if(a.detail!==detail) await a.setDetail(detail);
        if(a.detail!==detail) throw Error('Wrong detail level');
        if (t==='ultra') a.setUltra(true);
      },tier);
      for(const m of list('MONTHS','1,2,3,4,5,6,7,8,9,10,11,12'))
        for(const hour of list('HOURS','scene'))
          for(const weather of list('WEATHER','auto'))
            for(const distance of list('DISTANCES','1').map(Number)) {
              const date=year+'-'+m.padStart(2,'0')+'-15';
              const key=(canopy ? 'canopy-' : elms ? 'elm-'+elms+'-' : specimens ? 'plant-' : '')+[date,tier,hour.replace(':',''),weather,distance].join('_');
              const record = path.join(out,key+'.json');
              if (process.env.RESUME==='1' && fs.existsSync(record) && fs.existsSync(path.join(out,key+'.jpg'))) {
                const previous=JSON.parse(fs.readFileSync(record));
                assert.deepEqual(previous.viewport,viewport);
                assert.equal(previous.date,date);
                checkFrame(key,previous);
                continue;
              }
              const {jpg,...data}=await page.evaluate(capture,{alongStreet:elms==='avenue' && +year===1904,date,tier,hour,weather,distance,pose:poses[year]});
              assert.equal(data.date,date);
              if(weather!=='auto') assert.equal(data.weather,weather);
              checkFrame(key,{...data,viewport});
              assert.ok(jpg.length>16000);
              assert.deepEqual(errors.slice(0,3),[]);
              fs.writeFileSync(path.join(out,key+'.jpg'),Buffer.from(jpg,'base64'));
              fs.writeFileSync(record,JSON.stringify({...data,viewport}));
              console.log(key,data.season,data.census.triangles);
            }
    }
  } finally {
    if(errors.length) console.error(errors.slice(0,3));
    await page.close();
  }
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({args:['--use-gl=angle',...(process.platform==='darwin'?['--use-angle=metal']:[]),
    '--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try {
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    for(const year of years) {
      assert(Object.hasOwn(poses,year));
      try {await review(browser,year);}
      catch(e){console.error(year,e);process.exitCode=1;}
    }
  } finally {await browser.close(); server.close();}
})();
