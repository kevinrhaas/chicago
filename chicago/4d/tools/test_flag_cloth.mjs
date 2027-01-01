// SPDX-License-Identifier: GPL-3.0-or-later
// T-4713. Exercise the production flag material on a single study staff.
// FLAG_BEFORE can be the original flags.js. FLAG_OUT saves matched studies.
// Add FLAG_MOTION=1 for a six-second synchronized sequence at 24 fps.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.env.FLAG_OUT;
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
    if (pathname === '/js/before.js' && process.env.FLAG_BEFORE)
      return route.fulfill({ path: process.env.FLAG_BEFORE, contentType: 'text/javascript' });
    const path = new URL('.' + pathname, web);
    if (!path.href.startsWith(web.href)) return route.abort();
    return route.fulfill({ path:fileURLToPath(path) });
  });
  await page.goto('http://localhost/');
  await page.evaluate(async baseline => {
    const T = await import('three');
    const current = await import('./js/flags.js');
    const original = baseline ? await import('./js/before.js') : current;
    const { createConfidenceView } = await import('./js/confidence.js');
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
    // A roof flag barely clears its mounting foot. The shader may let
    // the lowest corner drop only as far as the available gap.
    window.__chicago4d = { streetRealism:{flagCloth:true} };
    const short = current.createFlags({ registry:new Map([[id, {
      id, node:{userData:{flags:[{
        pattern:'us_flag_37_star', head:[0,0,1.3], foot:[0,0,0], radius_m:.04, fly_m:2, hoist_m:1,
      }]}},
    }]]), buildings });
    const shader = { vertexShader:T.ShaderLib.physical.vertexShader, uniforms:{} };
    short.group.children[0].children[0].material.onBeforeCompile(shader);
    const drop = 2 * Math.sin(shader.uniforms.uFlagClearance.value);
    if (Math.abs(drop - .12) > 1e-6) throw Error('short staff clearance');
    short.dispose();
    // T-4887. The wind backs across the yaw seam, then reverses partway
    // through the turn. Use the real holder and two lengths of cloth.
    const turn = (hz, flagCloth, sharedGusts) => {
      window.__chicago4d = { streetRealism:{flagCloth, sharedGusts} };
      const flags = current.createFlags({ registry:new Map([[id, {
        id, node:{userData:{flags:[2,4].map(fly => ({
          pattern:'us_flag_37_star', head:[fly,0,10], foot:[fly,0,0],
          radius_m:.04, fly_m:fly, hoist_m:fly/2,
        }))}},
      }]]), buildings });
      const [small, large] = flags.group.children;
      const wind = (fromDeg, mps = 4) => flags.setWind({ fromDeg, mps });
      wind(100);
      flags.update(0); // The arrival screen starts with the animation held.
      const start = large.rotation.y;
      if (Math.abs(start - 170*Math.PI/180) > 1e-9) throw Error('initial bearing');
      if (flagCloth) {
        wind(230, 0);
        flags.update(0);
        if (large.rotation.y !== start) throw Error('arrival calm turned a held flag');
      }
      wind(80);
      if (!flagCloth) {
        if (Math.abs(large.rotation.y + start) > 1e-9) throw Error('legacy bearing');
        flags.dispose();
        return;
      }
      flags.update(0);
      if (large.rotation.y !== start) throw Error('turn during hold');
      for (let i = 0; i < hz/5; ++i) flags.update(1/hz);
      const mid = large.rotation.y;
      if (!(start < mid && mid < small.rotation.y && small.rotation.y < 2*Math.PI-start))
        throw Error('expected short arc and slower turn for longer cloth');
      wind(230, 0);
      flags.update(1);
      if (large.rotation.y !== mid) throw Error('turn in calm');
      wind(100);
      flags.update(1/hz);
      if (!(start < large.rotation.y && large.rotation.y < mid)) throw Error('interrupted turn');
      flags.update(5);
      if (Math.abs(large.rotation.y - start) > 1e-9) throw Error('turn did not settle');
      flags.dispose();
      return mid;
    };
    turn(30, false, false);
    for (const gusts of [false,true]) {
      const ref = turn(30, true, gusts);
      for (const hz of [60,120]) {
        if (Math.abs(turn(hz, true, gusts) - ref) > 1e-9) throw Error('frame-dependent turn');
      }
    }
    window.study = (pattern, speed, oblique, w) => {
      renderer.setSize(w, w*5/8, false);
      const drop = speed === 0 ? 2.66 : speed < 2 ? 2.22 : 1.72;
      camera.position.set(...(oblique ? [4.5,-2.35,5.25] : [1.6,-2.5,drop*4.14]));
      camera.lookAt(...(oblique ? [1.68,-1.37,0] : [1.65,-drop,0]));
      const registry = new Map([[id, {id, sidecar:{attributes:{flag:pattern, flag_flying:true}}}]]);
      const variants = {};
      for (const name of ['before','off','after']) {
        window.__chicago4d = { streetRealism: { flagCloth:name === 'after' } };
        const mod = name === 'before' ? original : current;
        const flags = mod.createFlags({ registry, buildings, confidence:createConfidenceView() });
        flags.setWind({mps:speed,fromDeg:270});
        if (flags.drawn.length !== 1) throw Error('expected one study flag');
        scene.add(flags.group);
        variants[name] = flags;
      }
      const keyFor = name => variants[name].group.children[0].children[0].material.customProgramCacheKey();
      if (keyFor('off') === keyFor('after')) throw Error('flag programs alias');
      window.setWind = mps => variants.after.setWind({mps, fromDeg:270});
      window.frame = (name, dt) => {
        for (const [k,f] of Object.entries(variants)) f.group.visible = name === k;
        const flags = variants[name], holder = flags.group.children[0];
        flags.update(dt);
        renderer.render(scene,camera);
        const { calls, triangles } = renderer.info.render;
        return { image:renderer.domElement.toDataURL().split(',')[1],
          anchor:holder.matrixWorld.toArray(), drawn:flags.drawn,
          cost:{calls, triangles, maps:holder.children.filter(o => o.material.map).length},
          resident:renderer.info.memory.textures };
      };
      window.done = () => {
        for (const flags of Object.values(variants)) {
          scene.remove(flags.group);
          flags.dispose();
        }
      };
      // Warm all variants before comparing GPU allocation counts.
      for (const name of Object.keys(variants)) window.frame(name,0);
    };
  }, !!process.env.FLAG_BEFORE);
  const draw = (name,dt) => page.evaluate(([n,d]) => window.frame(n,d),[name,dt]);
  if (out) await mkdir(out,{recursive:true});
  for (const [view,pattern,speed,angle] of [
    ['lull','us_flag_24_star',1.8,false],
    ['breeze','us_flag_37_star',5.4,true],
    ['still','us_flag_15_star_15_stripe',0,false],
  ]) {
    await page.evaluate(args => window.study(...args),[pattern,speed,angle,1120]);
    const before = await draw('before',2), off = await draw('off',2), after = await draw('after',2);
    assert.ok(off.image === before.image, 'disabled matches baseline');
    assert.ok(after.image !== before.image, 'the cloth changes');
    assert.deepEqual(after.cost,before.cost);
    assert.equal(after.cost.maps,1);
    assert.equal(after.resident,before.resident);
    assert.deepEqual(after.drawn,before.drawn);
    assert.deepEqual(after.anchor,before.anchor);
    assert.ok((await draw('after',0)).image === after.image, 'animation hold');
    assert.equal((await draw('after',0.3)).image === after.image, speed === 0, 'wind response');
    if (speed === 0) {
      await page.evaluate(() => window.setWind(6));
      const raised = await draw('after',0);
      assert.ok(raised.image !== after.image, 'pressure changes shape even at fixed phase');
      assert.deepEqual(raised.anchor, after.anchor);
      await page.evaluate(() => window.setWind(0));
      assert.ok((await draw('after',0)).image === after.image, 'calm returns to held pose');
    }
    console.log(view, after.cost);
    if (out) for (const [name,result] of Object.entries({before,after}))
      await writeFile(out+'/'+view+'-'+name+'.png',Buffer.from(result.image,'base64'));
    await page.evaluate(() => window.done());
  }
  if (out && process.env.FLAG_MOTION) {
    await mkdir(out+'/animation',{recursive:true});
    await page.evaluate(() => window.study('us_flag_24_star',3.2,false,768));
    for (let i=0;i<144;i++) for (const name of ['before','after']) {
      const result = await draw(name, i === 0 ? 2 : 1/24);
      await writeFile(out+'/animation/'+name+'-'+String(i).padStart(3,'0')+'.png',Buffer.from(result.image,'base64'));
    }
    await page.evaluate(() => window.done());
  }
  assert.deepEqual(errors,[]);
  console.log('PASS T-4713. Flag shape, motion, calm, hold, anchor, render cost and rollback.');
} finally {
  await browser.close();
}
