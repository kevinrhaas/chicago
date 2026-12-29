// SPDX-License-Identifier: GPL-3.0-or-later
// T-4797. Ultra puddle reflection study. Fixed layout, real lamp and rain modules.
// Run from chicago/4d. WET_OUT writes PNGs. WET_BEFORE points to a prior js directory.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.env.WET_OUT;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const base = new URL('../renderers/web/', import.meta.url);
  const items = [];
  for (let row = 0; row < 2; row++) for (const side of [-1, 1]) {
    items.push({ id: 'gas' + items.length, kind: 'gas_lamp', e: side * 3.1, n: 1.54 + row * 10 });
  }
  const compare = !!process.env.WET_BEFORE;
  let prior = false;
  await page.route('**/*', route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname !== 'localhost') return route.abort();
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body:
      '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js"}}</script>' });
    if (pathname.startsWith('/street_furniture/')) return route.fulfill({ json: { items } });
    if (prior && ['/js/rain-wet.js', '/js/ultra.js'].includes(pathname))
      return route.fulfill({ path: process.env.WET_BEFORE + pathname.slice(3), contentType: 'text/javascript' });
    if (!pathname.startsWith('/js/') && !pathname.startsWith('/vendor/')) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL('.' + pathname, base)) });
  });
  const setup = async (enabled, msaa) => {
    await page.goto('http://localhost/');
    await page.evaluate(async ({ enabled, msaa }) => {
      const T = await import('three');
      const { publishDaylight, gradeAt } = await import('/js/time-of-day.js');

      const { createStreetFurniture } = await import('/js/street-furniture.js');
      const { createUltra } = await import('/js/ultra.js');
      const { installRainWet, createWetness, puddleGround } = await import('/js/rain-wet.js');
      const problems = [];
      window.__chicago4d = {
        device:{ultraEligible:true}, bootDetail:'full', streetRealism:{wetReflections:enabled,lampFalloff:true},
        confidence:{enabled:false},
      };
      installRainWet(problems);
      const wet = createWetness();
      const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true });
      renderer.toneMapping = T.NeutralToneMapping;
      const ultra = createUltra(renderer, { multisample:msaa, prairieLight:true });
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(42,1.6,0.08,100);
      const fill = new T.HemisphereLight(0xadc6ff,0x997f70,0.6);
      const key = new T.DirectionalLight(0xffddbe,0.45);
      key.position.set(4,6,-7);
      scene.add(fill,key);
      const layer = await createStreetFurniture({
        dataBase: location.href, sceneId:'1871', terrain:{ surfaceHeight:()=>0 }, problems,
      });
      if (problems.length) throw new Error(problems.join(', '));
      scene.add(layer.group);
      // The test shop and moving silhouette are targets for the reflection,
      // not reconstructions of a particular storefront or historical person.
      const slab = (w,h,d,x,y,z,m) => {
        const obj = new T.Mesh(new T.BoxGeometry(w,h,d),m);
        obj.position.set(x,y,z);
        scene.add(obj);
        return obj;
      };
      const stone = new T.MeshStandardMaterial({ color:0xaba69e,roughness:0.95 });
      const road = puddleGround(new T.MeshStandardMaterial({ color:0x777879,roughness:0.96 }));
      const wood = new T.MeshStandardMaterial({color:0x54382a});
      const trim = new T.MeshStandardMaterial({color:0x2a2826});
      const brick = new T.MeshStandardMaterial({color:0x795248});
      const hot = new T.MeshBasicMaterial({color:0xffce7e});
      const warm = new T.MeshBasicMaterial({color:0xd88a55});
      slab(55,0.15,56,0,-0.075,-7,road);
      slab(32,0.1,3,0,0.05,-3.45,stone);
      for(let i=-2;i<=2;i++) {
        const x=i*6;
        slab(5.96,11,2,x,5.5,-5.3,brick);
        slab(6.02,0.3,0.52,x,3.65,-4.04,wood);
        slab(6.07,0.085,0.62,x,3.88,-4.04,trim);
        slab(5.95,3.38,0.4,x,1.8,-4.15,wood);
        for(const k of [-1,1]){
          slab(2.05,2.45,0.24,x+1.73*k,1.86,-3.87,trim);
          slab(1.9,2.26,0.05,x+1.73*k,1.87,-3.71,i===0?hot:warm);
          for(const j of [-1,1]) slab(0.053,2.28,0.07,x+1.73*k+j*0.31,1.87,-3.65,wood);
          slab(1.95,0.063,0.07,x+1.73*k,2.46,-3.65,wood);
        }
        slab(1.18,3.07,0.14,x,1.59,-3.86,trim);
        slab(0.91,1.16,0.055,x,1.82,-3.74,warm);
        slab(1.0,0.37,0.055,x,2.87,-3.74,hot);
        for (let j=-1;j<=1;++j){
          slab(1.34,2.14,0.2,x+1.83*j,5.73,-4.18,trim);
          slab(1.08,1.88,0.07,x+1.83*j,5.73,-4.03,(i+j)%2===0?warm:wood);
          slab(1.14,0.07,0.07,x+1.83*j,5.76,-3.97,trim);
        }
      }
      scene.position.x=1.6;
      const walker = new T.Group();
      scene.add(walker);
      const shape = (a,b,h,y) => {
        const mesh = new T.Mesh(new T.CylinderGeometry(a,b,h,16), trim);
        mesh.position.y=y;
        walker.add(mesh);
        return mesh;
      };
      shape(0.184,0.215,0.77,1.06);
      const arms=[shape(.072,.059,.59,1.14),shape(.072,.059,.59,1.14)];
      arms.forEach((m,i)=>m.position.z=i===0?-.139:.139);
      shape(.164,.19,.17,1.37);
      shape(0.11,0.095,0.25,1.573);
      shape(0.19,0.19,0.03,1.69);
      shape(0.124,0.124,0.126,1.764);
      const nose=shape(0.018,0.026,0.048,1.57); nose.position.x=0.11;
      const shoes=[shape(.086,.102,.107,.06),shape(.086,.102,.107,.06)];
      const legs=[shape(0.095,0.067,0.82,0.41),shape(0.095,0.067,0.82,0.41)];
      window.frame = (view,t,w,control) => {
        renderer.setSize(w,w*5/8,false);
        const night=view==='night';
        camera.position.set(...(night?[1.6,1.45,8.3]:[0.25,1.42,8.32]));
        camera.lookAt(1.6,0.44,-2.1);
        scene.background = new T.Color(night ? 0x172348 : 0x667ba2);
        scene.fog = new T.FogExp2(scene.background, night ? 0.035 : 0.028);
        fill.intensity=night?0.6:1.8;
        publishDaylight({grade:gradeAt(night?-13:-2),sunTime:'20:00'});
        layer.settle(camera);
        walker.position.set(-1.5+t,0,-0.84);
        legs.forEach((leg,k)=>{
          const a=(2*k-1)*0.43*Math.sin(5*t);
          arms[k].rotation.z=-a;
          arms[k].position.x=-0.28*Math.sin(a);
          leg.rotation.z=a;
          leg.position.x=0.41*Math.sin(a);
          leg.position.y=0.41+0.41*(1-Math.cos(a));
          shoes[k].scale.x=1.32;
          shoes[k].position.x=2*leg.position.x+0.042;
          shoes[k].position.y=0.06+0.13*(1-Math.cos(a));
        });
        window.__chicago4d.confidence.enabled=control==='confidence';
        const wetLevel=control==='dry'?0:1;
        wet.set({wet:wetLevel,puddles:control==='drained'?0:wetLevel,rain:night?0:0.45,snap:true});
        wet.update(0);
        wet.uniforms.chiWetP.value.z=t;
        const frame=control!=='full' && ultra.begin();
        renderer.render(scene,camera);
        if(frame) ultra.end(camera,t,{});
        const { calls,triangles,points }= renderer.info.render;
        const cost={calls,triangles,points,textures:renderer.info.memory.textures,bytes:ultra.stats.bytes};
        return {png:renderer.domElement.toDataURL().split(',')[1],cost};
      };
    }, {enabled,msaa});
  };
  const render = (...args) => page.evaluate(a => window.frame(...a),args);
  const run=async (key,enabled,msaa=!!process.env.WET_MSAA)=>{
    prior=key==='before' && compare;
    await setup(enabled,msaa);
    const frames={};
    for(const view of ['night','dusk']){
      const f=frames[view]=await render(view,view==='night'?0.84:2.38,1120);
      if(out)await writeFile(out+'/'+view+'-'+key+'.png',Buffer.from(f.png,'base64'));
      console.log(view,key,f.cost);
    }
    if (out && process.env.WET_MOTION) {
      const dir = out+'/animation';
      await mkdir(dir,{recursive:true});
      for (let i=0;i<48;i++) {
        const f=await render('dusk',0.48+i/24,512);
        await writeFile(dir+'/'+key+'-'+String(i).padStart(3,'0')+'.png',Buffer.from(f.png,'base64'));
      }
    }
    for(const c of ['full','dry','drained','confidence']) frames[c]=await render('night',1.7,384,c);
    assert.deepEqual(errors,[]);
    return frames;
  };
  const before=await run('before',false);
  const after=await run('after',true);
  for(const [k,v] of Object.entries(before)){
    assert.deepEqual(v.cost,after[k].cost);
    assert.equal(v.png===after[k].png,!['night','dusk'].includes(k),k);
  }
  console.log('PASS T-4797. Night and dusk reflected at unchanged cost counts. Full, dry, drained and Confidence images match.');
}finally{await browser.close()}
