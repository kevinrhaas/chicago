// SPDX-License-Identifier: GPL-3.0-or-later
// T-4710. From chicago/4d, run node tools/test_cloud_rims.mjs with Playwright.
// SKY_DIR=/path saves each pair. Real sky, isolated from the town, with ACES
// held fixed so realism=0 changes only the cloud light in these views.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url);
const out = process.env.SKY_DIR;
if (out) await mkdir(out, {recursive: true});
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const views = [
  {name: 'west', time: '18:55', az: 270, el: 14, fov: 24, sample: [485,469,92,32]},
  {name: 'east', time: '18:30', az: 90, el: 16, fov: 26, sample: [743,258,121,53]},
];
async function sky(mode, query, count = 2) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = new URL('.' + url.pathname, root);
    if (url.hostname !== 'localhost' || !path.href.startsWith(root.href)) return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:
      '<!doctype html><script type="importmap">{"imports":{"three":"/renderers/web/vendor/three-0.185.1/three.module.js","three/addons/":"/renderers/web/vendor/three-0.185.1/addons/"}}</script>'});
    return route.fulfill({ path:fileURLToPath(path) });
  });
  await page.goto('http://localhost/?' + query);
  const result = await page.evaluate(async ({mode, views}) => {
    const T = await import('three');
    const {createWorld} = await import('/renderers/web/js/world.js');
    const {resolveStreetRealism} = await import('/renderers/web/js/street-realism.js');
    window.__chicago4d = {streetRealism:resolveStreetRealism(new URLSearchParams(location.search),
      { eligible:true, detail:'full', touch:false, year:'1835' })};
    const renderer = new T.WebGLRenderer({preserveDrawingBuffer:true});
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(40, 1.6, 1, 95000);
    renderer.setSize(1120, 700);
    const get = async name => (await fetch('/data/'+name+'.json')).json();
    const datum = await get('datum'), sceneJson = await get('scenes/1835');
    const problems = [];
    const world = createWorld({renderer, scene, datum, sceneJson, problems, lowSpec:mode==='low'});
    camera.position.set(sceneJson.spawn.local_e, 1.7, -sceneJson.spawn.local_n);
    const cost = () => [renderer.info.render.calls, renderer.info.render.triangles];
    const records = {};
    for (const {time,az,el,fov,name,sample} of views) {
      world.setSunTime(time);
      renderer.info.autoReset = false;
      renderer.info.reset();
      world.updateClouds(camera,0);
      const bake = cost();
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.rotation.set(el*Math.PI/180, -az*Math.PI/180, 0, 'YXZ');
      renderer.info.reset();
      renderer.render(scene,camera);
      const ctx = new OffscreenCanvas(1120,700).getContext('2d');
      ctx.drawImage(renderer.domElement,0,0);
      function rgb(x,y,w,h) {
        const p = ctx.getImageData(x,y,w,h).data, sum = [0,0,0];
        for (let i=0; i<p.length; i+=4) for (let k=0; k<3; k++) sum[k]+=p[i+k];
        return sum.map(c => Math.round(c/(w*h)));
      }
      records[name] = {
        cost:{bake, draw:cost(), textures:renderer.info.memory.textures},
        gain:world.clouds.uniforms.uCloudRims.value,
        cloud:rgb(...sample), clear:rgb(60,40,150,110),
        image:renderer.domElement.toDataURL('image/png').split(',')[1],
      };
    }
    return {records, problems};
  }, {mode, views:views.slice(0,count)});
  await page.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(result.problems, []);
  for (const [name,{image,...info}] of Object.entries(result.records)) {
    console.log(mode, name, JSON.stringify(info));
    if (out) await writeFile(out+'/'+name+'-'+mode+'.png', Buffer.from(image,'base64'));
  }
  return result.records;
}
try {
  const off = await sky('off','cloudRims=0');
  const on = await sky('on','');
  for (const {name} of views) {
    assert.deepEqual(on[name].cost, off[name].cost);
    assert.equal(off[name].gain, 0);
    assert.ok(on[name].gain > 0);
    assert.deepEqual(on[name].clear, off[name].clear);
  }
  const warm = rgb => rgb[0] - rgb[2];
  assert.ok(warm(on.east.cloud) > warm(off.east.cloud) + 15, 'warmer sun-facing cloud');
  assert.ok(on.west.cloud[1] < off.west.cloud[1] - 10, 'cooler shadow has depth');
  assert.ok(warm(on.west.cloud) < warm(off.west.cloud), 'blue fill remains in shadow');
  const zero = await sky('zero', 'realism=0', 1);
  assert.ok(zero.west.image === off.west.image, 'rollback renders the original sky');
  const low = await sky('low', 'cloudRims=1', 1);
  assert.equal(low.west.gain, 0, 'low-spec sky keeps its original march');
  console.log('PASS T-4710: cloud light, haze patch, clear sky, cost, rollback and low spec');
} finally {
  await browser.close();
}
