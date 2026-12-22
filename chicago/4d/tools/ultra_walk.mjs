/**
 * T-4532. Compare three Ultra treatments on a held street and time an
 * out-and-back walk in Chrome. Serve a published site locally, then run
 * node tools/ultra_walk.mjs http://127.0.0.1:8000/walk/ /tmp/ultra 1812 1835
 * Leave Chrome in front. Closing the browser or hiding the page invalidates timing.
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { standInFurnitureMedia } from './furniture_media_stand_in.mjs';

const [url, out, ...years] = process.argv.slice(2);
const routes = {
  '1812': ['first_fort_gate', 'first_fort_inside_gate', 'kinzie_house_across_river'],
  '1835': ['sauganash', 'green_tree', 'forks'],
  '1871': ['sunday_lake_street', 'river_crossing', 'north_residential'],
  '1893_downtown': ['palmer', 'congress_alley_elevated_approach', 'state_south_water'],
  '1893': ['grand_basin_west_bank', 'midway_at_woodlawn', 'france_portico'],
  '1904': ['glessner_house', 'kimball_house'],
  '1933': ['start_avenue_of_flags', 'mainland_lagoon_bank', 'northerly_island_dry', 'chrysler'],
};
const extra = {
  palmer: [832, -747, 48, 10],
  chrysler: [2422.9, -5430.25, 168.4, 13.8],
};
const modes = ['original', 'shadows', 'combined'];
function positions(year) {
  const { anchors } = JSON.parse(readFileSync(new URL('../data/scenes/' + year + '.json', import.meta.url)));
  return routes[year].map(name => {
    if (extra[name]) return [name, ...extra[name]];
    const a = anchors.find(a => a.id === name);
    return [name, a.local_e, a.local_n, a.yaw_deg, a.pitch_deg ?? 5];
  });
}

function start(year) {
  const a = window.__chicago4d, r = a.renderer, gl = r.getContext();
  a.welcome?.enter?.('spawn');
  document.exitPointerLock?.();
  r.setAnimationLoop(null);
  a.setAnimationHold(true);
  a.setHeldStreets(true);
  a.setFly(false);
  a.setFloraSpread(true);
  a.setUltra(true);
  const gates = [];
  if (year === '1812') for (const g of a.fortGates.gates) {
    if (!/^first_fort_dearborn_pickets_(outer|inner):s$/.test(g.id)) continue;
    g.actions.closed[0].steps[0].run(1);
    g.state = 'open';
    gates.push(g.at);
  }
  window.draw = ([local_e, local_n, yaw_deg, pitch_deg]) => {
    a.walker.teleport({ local_e, local_n, yaw_deg, pitch_deg });
    a.step();
  };
  window.state = () => ({
    hour: a.world.sunTime, exposure: r.toneMappingExposure,
    size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    mode: a.ultraState.streetMode, detail: a.detail, drawn: a.ultraState.drawn,
    close: a.scene3d.getObjectByName('prairie-close-shadow')?.shadow.map?.width || 0,
    wide: a.ultraState.shadowMap, targetBytes: a.ultraState.bytes,
    textures: r.info.memory.textures, geometries: r.info.memory.geometries,
    driverDraws: a.stats().drawCalls, fullBudget: a.budget,
    error: gl.getError(), lost: gl.isContextLost(),
  });
  window.settle = async (mode, pose) => {
    if (!a.setStreetLighting(mode)) throw Error('Disabled lighting mode ' + mode);
    // Streets and individual residents have separate queues. In particular,
    // the fort can still be dressing soldiers after the street reports ready.
    const until = performance.now() + 150000;
    let previous, stable = 0;
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame);
      window.draw(pose);
      const busy = a.heldStreetsPending() || a.textureResidency?.state?.pending ||
        a.humans?.actors?.some(actor => actor.pending || actor.buildJobs?.size);
      const key = [r.info.memory.textures, r.info.memory.geometries].join('/');
      stable = !busy && key === previous ? stable + 1 : 0;
      if (stable >= 10) return window.state();
      previous = key;
    }
    throw Error('Street still loading');
  };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return { year: a.year, eligible: a.ultraState.eligible, gates,
    gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), browser: navigator.userAgent,
    azimuth: a.world.sun.azimuthDeg };
}

function walk(year, sun, gates) {
  const [, x, y, yaw, pitch] = positions(year)[0];
  const start = [x, y, yaw, pitch];
  const end = {
    '1812': [1146, 227, 19, 6], '1835': [64, -103, 207, 6],
    '1871': [637, -110, 120, 8], '1893_downtown': [832, -695, 122, 13],
    '1893': [4800.2, -11974, 146, 6], '1904': [1404, -3250, 308, 6],
    '1933': [1985, -2325, 202, 8],
  }[year];
  const points = [start, ...gates.sort((a,b) => a[1]-b[1]).map(([e,n]) => [e,n,0,8]), end];
  const path = [];
  function segment(a, b, count) {
    const delta = b.map((v, j) => v - a[j]);
    delta[2] = ((delta[2] + 540) % 360) - 180;
    for (let i = 0; i < count; i++) path.push(a.map((v, j) => v + delta[j] * i / count));
  }
  const back = p => [p[0], p[1], p[2] + 180, p[3]];
  const walkTo = (a,b) => segment(a,b,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1]) * 4));
  for (let i=1; i<points.length; i++) walkTo(points[i-1],points[i]);
  const turn = [end[0], end[1], sun, 14];
  segment(end, turn, 40);
  segment(turn, back(end), 40);
  for (let i=points.length-1; i>0; i--) walkTo(back(points[i]),back(points[i-1]));
  return path;
}

async function timed(poses) {
  const a = window.__chicago4d, rows = [];
  const next = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())));
  let t = await next();
  for (const pose of poses) {
    if (document.hidden) throw Error('Window hidden');
    window.draw(pose);
    const { calls, triangles } = a.renderer.info.render;
    const time = await next();
    rows.push([time-t, calls, triangles, ...a.camera.position.toArray(), ...a.camera.quaternion.toArray()]);
    t = time;
  }
  return { rows, state: window.state() };
}

function check(s, mode) {
  assert.equal(s.error, 0);
  assert(!s.lost && s.drawn && s.detail === 'full');
  assert.equal(s.mode, mode);
  assert.equal(s.close, mode === 'original' ? 0 : 2048);
}
async function run(browser, year) {
  const dir = out + '/' + year;
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: {width:1280,height:800}, deviceScaleFactor:1, serviceWorkers:'block' });
  try {
    await standInFurnitureMedia(context, {});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type()==='error' && /shader|webgl|program/i.test(m.text())) errors.push(m.text().slice(0,500)); });
    await page.addInitScript(() => {
      localStorage.setItem('chicago4d.entered','1');
      localStorage.setItem('chicago4d.settings', JSON.stringify({ detail:'full', quality:1, ultra:true }));
    });
    await page.goto(url + '?year=' + year, {waitUntil:'domcontentloaded', timeout:90000});
    await page.waitForFunction(() => window.__chicago4d?.ready,null,{timeout:420000,polling:500});
    const report = { ...await page.evaluate(start,year), errors, runs:[], views:[] };
    const save = () => writeFileSync(dir + '/report.json', JSON.stringify(report,null,2));
    console.log(year, report.gpu, report.gates);
    save();
    assert.equal(report.year, year);
    assert(report.eligible && report.gpu && !/swiftshader|software|llvmpipe|lavapipe/i.test(report.gpu));
    if (year === '1812') assert.equal(report.gates.length, 2);
    assert(Number.isFinite(report.azimuth));
    const path = walk(year, report.azimuth, report.gates);
    const settle = async (mode, pose) => {
      const state = await page.evaluate(([m,p]) => window.settle(m,p),[mode,pose]);
      check(state, mode);
      return state;
    };
    for (const mode of modes) {
      await settle(mode,path[0]);
      await page.evaluate(timed,path.filter((_,i) => i%10===0));
    }
    let reference, fixed;
    for (const mode of [...modes,...modes.slice().reverse()]) {
      await settle(mode,path[0]);
      const {rows, state} = await page.evaluate(timed,path);
      check(state,mode);
      const frame = [state.size,state.hour,state.exposure,state.wide];
      fixed ??= frame;
      assert.deepEqual(frame,fixed);
      reference ??= rows;
      assert(rows.every((r,i) => r[0]>0 && r.slice(3).every((v,j) => Math.abs(v-reference[i][j+3])<0.001)));
      const quantile = (column,q) => rows.map(row=>row[column]).sort((a,b)=>a-b)[Math.ceil(rows.length*q)-1];
      const summary = { mode, frames:rows.length, median:quantile(0,.5), p80:quantile(0,.8), p95:quantile(0,.95),
        calls:quantile(1,.5), triangles:quantile(2,.5), state };
      console.log(year,mode,summary.median,summary.p80,summary.p95,state.textures);
      writeFileSync(dir + '/frames-' + report.runs.length + '.json', JSON.stringify(rows));
      report.runs.push(summary);
      save();
    }
    const stands = positions(year);
    const views = stands.map(s => ['daytime',s]);
    views.push(['dusk',stands[0]],['night',stands[1]]);
    if (year === '1933') views.push(['night',['havoline',2095,-3797,47,23]]);
    for (const [time,[name,...pose]] of views) {
      await page.evaluate(t => window.__chicago4d.timeOfDay.set(t,{transient:true}),time);
      const view = {name, time, pose, states:[]};
      for (const mode of modes) {
        const state = await settle(mode,pose);
        const png = await page.evaluate(() => {
          const a = window.__chicago4d;
          a.step();
          return a.renderer.domElement.toDataURL().split(',')[1];
        });
        writeFileSync(dir+'/'+name+'-'+time+'-'+mode+'.png',Buffer.from(png,'base64'));
        view.states.push(state);
        assert.equal(state.hour, view.states[0].hour);
        assert.equal(state.exposure, view.states[0].exposure);
      }
      report.views.push(view);
      save();
    }
    if (year==='1835' || year==='1871') {
      await page.evaluate(async () => {
        const a=window.__chicago4d;
        await a.timeOfDay.restore();
        a.setConfidenceView(true);
      });
      await settle('combined',path[0]);
      check((await page.evaluate(timed,path)).state,'combined');
      await page.evaluate(() => window.__chicago4d.setConfidenceView(false));
    }
    report.releases = await page.evaluate(() => {
      const a=window.__chicago4d, states=[];
      for (let i=0;i<4;i++) {
        a.setUltra(true); a.step(); a.step();
        a.setUltra(false); a.step(); a.step();
        states.push(window.state());
      }
      return states;
    });
    report.problems = await page.evaluate(() => window.__chicago4d.problems);
    save();
    assert(report.releases.every(s=>!s.close && !s.drawn && !s.targetBytes && !s.error && !s.lost));
    assert.deepEqual(errors,[]);
    assert(report.releases.slice(1).every(s => s.textures === report.releases.at(-1).textures),
      'Textures changed across repeated Ultra releases. Check pending resources.');
    console.log(year,'complete',report.releases.map(s=>s.textures));
  } finally { await context.close(); }
}

const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  channel: process.env.PW_EXECUTABLE ? undefined : 'chrome',
  headless: false
});
try {
  for (const year of years.length ? years : Object.keys(routes)) {
    try { await run(browser,year); }
    catch (e) { console.error(year,e); process.exitCode=1; }
  }
} finally { await browser.close(); }
