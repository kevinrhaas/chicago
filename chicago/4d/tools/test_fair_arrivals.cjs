#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Serve chicago/4d and run node tools/test_fair_arrivals.cjs http://localhost:8000/
// Or serve site/ and run node tools/test_fair_arrivals.cjs http://localhost:8000/4d/ --published
// Set SMOKE_VIEWPORT to mobile or desktop. Extra scene names narrow a repeat run.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const [, , root, ...args] = process.argv;
const years = args.filter(x => x !== '--published');
const base = new URL(args.includes('--published') ? 'walk/' : 'renderers/web/', root.replace(/\/?$/, '/'));
const profiles = {
  mobile: { width: 390, height: 780, detail: 'light' },
  desktop: { width: 1280, height: 800, detail: 'full' },
  compact: { width: 390, height: 240, detail: 'full' }
};
const profile = process.env.SMOKE_VIEWPORT || 'compact';
assert.ok(Object.hasOwn(profiles, profile), 'Unknown SMOKE_VIEWPORT');
const { width, height, detail } = profiles[profile];

async function check(browser, year) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('response', r => {
    const url = new URL(r.url());
    // Optional inventories use HEAD to discover whether a sidecar exists.
    if (r.request().method() === 'GET' && url.origin === base.origin && r.status() >= 400) {
      errors.push(r.status() + ' ' + url.pathname);
    }
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && /WebGL|shader|THREE\./i.test(m.text())) errors.push(m.text());
  });
  try {
    await page.goto(base + '?year=' + year + '&detail=' + detail, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__chicago4d?.ready, null, { timeout: 540000, polling: 1000 });
    const report = await page.evaluate(async year => {
      const { scene, walker, camera, renderer, scene3d, terrain, streetTrees } = window.__chicago4d;
      const { WATER_STEP_M } = await import('./js/terrain.js');
      if (scene.id !== year) throw Error('Wrong scene: ' + scene.id);
      const sites = [scene.spawn, ...scene.anchors];
      const at = id => sites.find(s => s.id === id);
      // Deliberately submit immediately, without yielding to the animation loop
      // or refreshing any reach manually. The second draw has the same clock.
      const [start, end] = year === '1933'
        ? [at('northerly_island_dry'), at('burnham_park_south_dry')]
        : year === '1893'
          ? [at('midway_at_woodlawn'), at('grand_basin_west_bank')]
          : [sites[0], sites.at(-1)];
      if (!start || !end) throw Error('Missing arrival control');
      walker.teleport(start);
      walker.teleport(end);
      renderer.setRenderTarget(null);
      const gl = renderer.getContext();
      function read() {
        renderer.render(scene3d, camera);
        const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      }
      const first = read(), image = renderer.domElement.toDataURL('image/png');
      const second = read();
      function difference(other) {
        let count = 0;
        for (let i = 0; i < first.length; i += 4) {
          if ([0,1,2].some(c => Math.abs(first[i+c] - other[i+c]) > 20)) count++;
        }
        return 4 * count / first.length;
      }
      const changed = difference(second);
      let gridShift = null;
      if (year === '1893') {
        // Stale and correct frames can both be stable. Check the exact
        // east-facing lattice line against a 1 mm offset on the same path.
        const x = camera.position.x;
        camera.position.x += .001;
        gridShift = difference(read());
        camera.position.x = x;
        camera.updateMatrixWorld();
      }
      if (gl.isContextLost() || !first.some((v, i) => i % 4 !== 3 && Math.abs(v - first[i % 4]) > 10)) throw Error('No WebGL frame');

      // Compare the actual per-piece selection, since equal counts can cover
      // entirely different ground. Repeat in reverse to catch stale returns.
      function selection() {
        const bits = [];
        for (const mesh of terrain.group.children) {
          bits.push(+mesh.visible);
          const n = mesh.userData.spatialBatch?.pieces ?? 0;
          for (let i = 0; i < n; i++) bits.push(+mesh.getVisibleAt(i));
        }
        return bits.join('') + '/' + streetTrees.stats.triangles;
      }
      const selections = new Set();
      for (const stop of [...sites, ...sites.slice().reverse()]) {
        walker.teleport(stop);
        const before = selection();
        const { waterFollow: grid, water } = terrain;
        if (grid && (Math.abs(camera.position.x - water.position.x - grid.cx) > WATER_STEP_M / 2 ||
                     Math.abs(camera.position.z - water.position.z - grid.cz) > WATER_STEP_M / 2)) {
          throw Error('Stale water grid at ' + (stop.id ?? 'spawn'));
        }
        terrain.updateGroundReach(camera.position);
        streetTrees.update(0, camera);
        if (before !== selection()) throw Error('Stale terrain or trees at ' + (stop.id ?? 'spawn'));
        selections.add(before);
      }
      return { sites: sites.length, selections: selections.size, changed, gridShift, image };
    }, year);
    const { image, ...summary } = report;
    console.log(year, profile, summary);
    if (process.env.FAIR_SHOTS) {
      fs.writeFileSync(path.join(process.env.FAIR_SHOTS, year + '-' + profile + '-arrival.png'), Buffer.from(image.split(',')[1], 'base64'));
    }
    assert.deepEqual(errors, []);
    assert.ok(report.changed < 0.03, 'First and second frame visibly differ');
    if (year === '1893') assert.ok(report.gridShift < .03, 'Path obscured at Grand Basin grid line');
    if (year !== '1893_downtown') assert.ok(report.selections > 1, 'No reach changes');
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'] });
  try {
    for (const year of years.length ? years : ['1933', '1893', '1893_downtown']) await check(browser, year);
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
