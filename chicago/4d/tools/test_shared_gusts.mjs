// SPDX-License-Identifier: GPL-3.0-or-later
// T-4796. Sample the shared front on cloth and foliage. Run from chicago/4d.
// GUST_BEFORE can be the original flags.js. GUST_OUT saves matched studies.
// Add GUST_MOTION=1 for a six-second synchronized sequence at 24 fps.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.env.GUST_OUT;
const web = new URL('../renderers/web/', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname !== 'localhost') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js"}}</script>' });
    if (pathname === '/js/before.js' && process.env.GUST_BEFORE)
      return route.fulfill({ path: process.env.GUST_BEFORE, contentType: 'text/javascript' });
    const path = new URL('.' + pathname, web);
    if (!path.href.startsWith(web.href)) return route.abort();
    return route.fulfill({ path:fileURLToPath(path) });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async baseline => {
    const T = await import('three');
    const current = await import('./js/flags.js');
    const original = baseline ? await import('./js/before.js') : current;
    const { buildTreeTemplate } = await import('./js/tree-model.js');
    const { createTreeAtlas, patchTreeWind, TREE_ALPHA_CUTOFF } = await import('./js/tree-surface.js');
    const { setTownWind, setGustClock, advanceGust, syncGustUniform, gustAtScene,
      clothWindAt, setHemWind, windGustGain } = await import('./js/wind-gust.js');
    const renderer = new T.WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const sky = document.createElement('canvas');
    sky.width = 2;
    sky.height = 256;
    const ctx = sky.getContext('2d'), wash = ctx.createLinearGradient(0,0,0,256);
    wash.addColorStop(0, '#557faa');
    wash.addColorStop(1, '#afcade');
    ctx.fillStyle = wash;
    ctx.fillRect(0,0,2,256);
    const scene = new T.Scene();
    scene.background = new T.CanvasTexture(sky);
    scene.background.colorSpace = T.SRGBColorSpace;
    const pole = new T.Mesh(new T.CylinderGeometry(0.06,0.10,10,16), new T.MeshStandardMaterial({color:0x9c815f}));
    pole.position.y = -5;
    const key = new T.DirectionalLight(0xffe4ba, 3.85);
    key.position.set(-4,3,2);
    scene.add(pole, key, new T.HemisphereLight(0xdaecff,0x887a67,1.68));
    const camera = new T.PerspectiveCamera(31, 1.6, .1, 50);
    const id = 'study-staff';
    const buildings = {
      matrixOf: () => new T.Matrix4(),
      instanceBounds: () => ({ [id]: {min:[-.1,-10,-.1],max:[.1,0,.1]} }),
    };

    const elm = buildTreeTemplate({
      speciesId:'ulmus_americana', arch:'ulmus_americana_vase', form:'gallery',
      conf:.5, h:[12,13], dbh:[.35,.45], spreadK:.84, boleK:.48,
      puffs:8, lean:.05, dark:0x34502b, light:0x6f8b46, bark:0x4e4638,
    }, 22, 'mid');
    const time = { value:0 };
    const atlas = createTreeAtlas();
    for (const part of ['wood','leaves']) {
      const leaves = part === 'leaves';
      const m = new T.MeshStandardMaterial({ map:atlas, vertexColors:true,
        alphaTest:leaves ? TREE_ALPHA_CUTOFF : 0, side:T.DoubleSide });
      patchTreeWind(m, time, { leaves });
      const tree = new T.Mesh(elm[part], m);
      tree.position.set(-5.4, -12.4, -5);
      scene.add(tree);
    }
    camera.position.set(1.45,-2.8,9.3);
    camera.lookAt(1.1,-2.11,0);
    const registry = new Map([[id, {id, sidecar:{attributes:{flag:'us_flag_24_star', flag_flying:true}}}]]);
    const variants = {};
    const wind = { mps:2.5, fromDeg:270 };
    setTownWind(wind);
    for (const name of ['before','off','after']) {
      window.__chicago4d = { streetRealism:{flagCloth:true, sharedGusts:name === 'after'} };
      const mod = name === 'before' ? original : current;
      const flags = mod.createFlags({ registry, buildings });
      flags.setWind(wind);
      scene.add(flags.group);
      variants[name] = flags;
    }
    // The staff and the listener are at (0,0). A second staff, seven metres
    // farther east, receives exactly the first one's load a second later.
    const pair = current.createFlags({ registry:new Map([[id,{ id,node:{userData:{
      flags:[0,7].map(x=>({pattern:'us_flag_24_star',head:[x,0,10],foot:[x,0,0],
        radius_m:.04,fly_m:2,hoist_m:1}))} }}]]), buildings });
    const controls = pair.group.children.map(holder=>{
      const sh = { vertexShader:T.ShaderLib.physical.vertexShader, uniforms:{} };
      holder.children[0].material.onBeforeCompile(sh);
      return sh.uniforms;
    });
    pair.setWind(wind);
    setGustClock(145);
    pair.update(1/24);
    const load = controls[0].uFlagLoad.value;
    if (load === controls[1].uFlagLoad.value) throw Error('staffs should have distinct pressures');
    advanceGust(1);
    pair.update(1/24);
    if (load !== controls[1].uFlagLoad.value) throw Error('wrong front speed');
    const held = controls[0].uFlagTime.value;
    pair.update(0);
    if (held !== controls[0].uFlagTime.value) throw Error('held phase');
    pair.setWind({mps:0});
    pair.update(.1);
    if (held !== controls[0].uFlagTime.value || controls[0].uFlagLoad.value !== 0) throw Error('calm');
    pair.dispose();
    const actor = { distance:1, tier:'full', root:pole }, hem = {};
    const checkDry = props => {
      setHemWind(hem,{...actor,...props});
      if (hem.windX || hem.windZ) throw Error('sheltered or calm cloth');
    };
    for (const name of ['indoors','sheltered','posture','roomLight']) checkDry({[name]:true});
    checkDry({ distance:12 });
    checkDry({ tier:'light' });
    window.__chicago4d.streetRealism.sharedGusts = false;
    checkDry({});
    window.__chicago4d.streetRealism.sharedGusts = true;
    setHemWind(hem,actor);
    const close = hem.windX;
    setHemWind(hem,{...actor,distance:10});
    if (!(close > 0 && hem.windX === close / 2)) throw Error('near hem fade');
    setTownWind({mps:0});
    checkDry({});
    setTownWind(wind);
    setGustClock(143);
    for (const v of Object.values(variants)) v.setWind(wind);
    window.tick = () => {
      advanceGust(1/24);
      for (const variant of Object.values(variants)) variant.update(1/24);
    };
    window.frame = (i, w, snap) => {
      if (renderer.domElement.width !== w) renderer.setSize(w,w*5/8,false);
      if (i) advanceGust(1/24);
      time.value = syncGustUniform().value;
      const data = {};
      for (const [name,variant] of Object.entries(variants)) {
        variant.update(i ? 1/24 : 0);
        if (!snap && name === 'off') continue;
        for (const v of Object.values(variants)) v.group.visible = v === variant;
        renderer.render(scene,camera);
        const {calls,triangles} = renderer.info.render;
        data[name] = { png:renderer.domElement.toDataURL().split(',')[1], cost:{calls,triangles} };
      }
      const gust = gustAtScene(0,0);
      setHemWind(hem,actor);
      if (!(hem.windX>0 && hem.windX<.02 && Math.abs(hem.windZ)<1e-9)) throw Error('hem direction or limit');
      return { data, metrics:{gust, speed:clothWindAt(0,0), sound:windGustGain(gust), hem:hem.windX} };
    };
  }, !!process.env.GUST_BEFORE);
  const animate = out && process.env.GUST_MOTION;
  if (out) await mkdir(out+'/animation',{recursive:true});
  const samples = [];
  for (let i=0;i<144;i++) {
    const view = i===0 ? 'lull' : i===143 ? 'gust' : null;
    if (!view && !animate) { await page.evaluate(() => window.tick()); continue; }
    const {data,metrics} = await page.evaluate(([i,snap]) => window.frame(i,snap?1120:768,snap),[i,!!view]);
    assert.deepEqual(errors, []);
    assert.deepEqual(data.before.cost,data.after.cost);
    if (view) {
      assert.ok(data.before.png === data.off.png, 'disabled matches prior flag');
      assert.ok(data.before.png !== data.after.png, 'wind changes the fly');
      samples.push(metrics);
      console.log(view, data.after.cost, metrics);
      if (out) for (const key of ['before','after'])
        await writeFile(out+'/'+view+'-'+key+'.png',Buffer.from(data[key].png,'base64'));
    }
    if (animate) {
      const frames = view ? (await page.evaluate(() => window.frame(0,768,false))).data : data;
      for (const key of ['before','after'])
        await writeFile(out+'/animation/'+key+'-'+String(i).padStart(3,'0')+'.png',Buffer.from(frames[key].png,'base64'));
    }
  }
  for (const key of ['speed','hem','sound']) assert.ok(samples[1][key] > samples[0][key], key);
  console.log('PASS T-4796. Shared gust direction, timing, pressure, calm, shelter, render cost and rollback.');
} finally {
  await browser.close();
}
