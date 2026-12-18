#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// T-4283. Draw the real water shader twice, changing only the visibility
// of the selected boat. A passing check needs a *local* difference.
const {chromium} = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM || '/usr/bin/chromium',
    args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if(msg.type()==='error') errors.push(msg.text()); });
    await page.route('http://fair.test/**', route => {
      const rel = new URL(route.request().url()).pathname;
      if (rel==='/') return route.fulfill({contentType:'text/html', body:
        '<script type="importmap">{"imports":{"three":"/vendor/three-0.185.1/three.module.js","three/addons/":"/vendor/three-0.185.1/addons/"}}</script>'});
      return route.fulfill({path:path.join(root,/^\/(assets|data)\//.test(rel) ? '' : 'renderers/web',rel)});
    });
    await page.goto('http://fair.test/?assets=/assets/');
    const result = await page.evaluate(async () => {
      const T = await import('three');
      const {createTerrain} = await import('/js/terrain.js');
      const {reflectFairBoats} = await import('/js/fair-hull-reflections.js');
      const {nightSurfaces} = await import('/js/fair-lighting-1933.js');
      const {lagoonBoats} = await import('/js/lagoon-boats-1933.js');
      const {inlandBoats} = await import('/js/water-transport-1893.js');
      const dataBase = new URL('/data/',location.href), assetBase = new URL('/assets/',location.href);
      const read = file => fetch(new URL(file+'.json',dataBase)).then(r => r.json());
      const renderer = new T.WebGLRenderer(), target = new T.WebGLRenderTarget(256,144);
      renderer.setRenderTarget(target);
      const results = [];
      for (const sceneId of ['1893','1933']) {
        const modern = sceneId==='1933', scene = new T.Scene();
        const doc = await read('context/'+sceneId), epochId = (await read('scenes/'+sceneId)).terrain_epoch;
        const terrain = await createTerrain({sceneId, dataBase, assetBase, epochId, substrateBase:null, problems:[]});
        const water = terrain.waterMaterial, ground = terrain.surfaceHeight;
        const level = (await read('terrain/epochs/'+epochId+'/heightfield')).water_surface_m;
        const hidden = new T.Vector3(), confidence = {uniforms:{uHideLevel:{value:hidden}}};
        if (modern) nightSurfaces([],water,doc.fair_districts.flatMap(d=>d.buildings),ground,confidence);
        const plane = new T.Mesh(new T.PlaneGeometry(100,100),water);
        plane.rotation.x = -Math.PI/2;
        scene.add(plane,new T.HemisphereLight(0xfffaff,0x909584,2));
        // Broadside with the same eye and frame for both banks.
        const camera = new T.PerspectiveCamera(48,256/144,.05,150);
        function draw() {
          renderer.render(scene,camera);
          const out = new Uint8Array(256*144*4);
          renderer.readRenderTargetPixels(target,0,0,256,144,out);
          return out;
        }
        for (const detail of ['full','light']) {
          const fleet = modern ? lagoonBoats(ground,null,detail) : inlandBoats(doc.fair_boats,level,detail);
          const boat = fleet.pieces.find(p => modern ? p.record.id==='lagoon_launch_0' : p.site.id==='horticulture_landing');
          const group = new T.Group();
          const update = reflectFairBoats(water,[boat],group,confidence);
          const x = modern ? boat.mesh.position.x : boat.site.e;
          const z = modern ? boat.mesh.position.z : -boat.site.n;
          camera.position.set(x+(modern?0:14),level+2.25,z+(modern?14:0));
          camera.lookAt(x,level-1,z);
          plane.position.set(x,level,z);
          group.visible = false;
          update(camera);
          const empty = draw();
          group.visible = true;
          update(camera);
          const reflected = draw();
          let changed = 0;
          for (let i=0;i<empty.length;i+=4) if (empty[i]-reflected[i]>2) changed++;
          hidden.set(0,+modern,+!modern);
          update(camera);
          if (!draw().every((v,i)=>v===empty[i])) throw Error('Hidden hull has a reflection');
          hidden.set(0,0,0);
          if (modern) {
            // The launch has moved well beyond its starting position.
            for (let i=0;i<85;i++) fleet.update(.25);
            update(camera);
            if (!draw().every((v,i)=>v===empty[i])) throw Error('Wake left at the original launch position');
          }
          results.push({sceneId,detail,changed});
        }
        terrain.dispose();
        plane.geometry.dispose();
      }
      renderer.dispose();
      return results;
    });
    assert.deepEqual(errors,[]);
    for (const row of result) {
      console.log(row);
      assert.ok(row.changed>50 && row.changed<256*144/2, 'Local reflection for '+row.sceneId+' '+row.detail);
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
