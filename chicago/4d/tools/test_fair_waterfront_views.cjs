#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Serve site/ and run with SMOKE_VIEWPORT=desktop or mobile:
// FAIR_SHOTS=/tmp/water node tools/test_fair_waterfront_views.cjs http://localhost:8000/4d/ --published
// For a source server at chicago/4d, use http://localhost:8000/ without --published.
// Append 1893 or 1933 to repeat one scene. Omit FAIR_SHOTS to run without writing PNGs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

// T-4283. Fixed inspection views in local east/north metres and degrees.
// Each pose stands on the named walking deck. Both launches are seen from
// the waterward ends of the floats, looking along the exposed side of the hull.
const views = {
  '1893': [
    ['crossing:stone:electricity_basin_bridge', 4814.89, -11892.65, 60, -5],
    ['crossing:iron:island_marine_cafe', 4480, -11012, 119, -5],
    ['boat:horticulture_landing', 4422.57, -11377.12, 159, -13],
    ['lake:great_landing_pier', 5521.37, -11781.30, 34.60, -3],
    ['lake:moving_sidewalk', 5350.66, -11895.46, 67, -3, 'great_landing_pier']
  ],
  '1933': [
    ['north_bridge_1933', 2119, -2288.45, 92, -6],
    ['science_bridge_1933', 2123, -2931.1, 85, -5],
    ['venetian_bridge_1933', 2267, -3796, 58, -5],
    ['lagoon_landing_north', 2121.55, -2297.85, 159, -13],
    ['lagoon_byrd_1933', 2101.99, -3645.48, 118.25, 9]
  ]
};

async function capture([view, save]) {
  const [mesh, local_e, local_n, yaw_deg, pitch_deg, deck = mesh.split(':').pop()] = view;
  const { walker, camera, renderer, scene3d, contextCity } = window.__chicago4d;
  const { insideDeck, deckHeightAt } = await import('./js/deck-surface.js');
  const { WALK } = await import('./js/walker.js');
  walker.teleport({ local_e, local_n, yaw_deg, pitch_deg });
  const { e, n, groundY, flying } = walker.state;
  const supported = contextCity.decks.some(d =>
    (d.id === deck || d.id?.startsWith(deck + ':')) && insideDeck(e, n, d.pts) &&
    Math.abs(deckHeightAt(d, e, n) - groundY) < .01);
  if (flying || !supported || Math.hypot(e - local_e, n - local_n) > .01 ||
      Math.abs(camera.position.y - groundY - WALK.eyeHeight) > .01) throw Error('Off deck at ' + mesh);

  const subjects = contextCity.group.children.filter(m => m.name === 'context:fair:' + mesh && m.visible);
  if (!subjects.length) throw Error('Missing subject ' + mesh);
  renderer.setRenderTarget(null);
  const gl = renderer.getContext();
  const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
  function draw() {
    renderer.render(scene3d, camera);
    const bytes = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('WebGL error at ' + mesh);
    return bytes;
  }

  // Count pixels actually contributed by the subject. A loaded mesh behind
  // a wall, under the path or just out of shot must fail. Keep the original
  // shadows through the second draw so a cast shadow alone cannot count.
  const before = draw();
  const png = save && renderer.domElement.toDataURL('image/png').split(',')[1];
  const auto = renderer.shadowMap.autoUpdate;
  let after;
  try {
    renderer.shadowMap.autoUpdate = false;
    for (const m of subjects) m.visible = false;
    after = draw();
  } finally {
    for (const m of subjects) m.visible = true;
    renderer.shadowMap.autoUpdate = auto;
  }
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 1] - after[i + 1]) +
        Math.abs(before[i + 2] - after[i + 2]) > 48) changed++;
  }
  return { png, fraction: changed / (w * h) };
}

async function run() {
  const [, , root, ...args] = process.argv;
  const years = args.filter(arg => arg !== '--published');
  const base = new URL(args.includes('--published') ? 'walk/' : 'renderers/web/', root.replace(/\/?$/, '/'));
  const profile = process.env.SMOKE_VIEWPORT || 'desktop';
  assert.ok(['mobile', 'desktop'].includes(profile));
  const mobile = profile === 'mobile';
  const viewport = mobile ? { width: 390, height: 780 } : { width: 1280, height: 800 };
  const out = process.env.FAIR_SHOTS;
  if (out) fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.PW_EXECUTABLE || process.env.CHROMIUM || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage']
  });
  try {
    for (const year of years.length ? years : Object.keys(views)) {
      assert.ok(Object.hasOwn(views, year), year);
      const page = await browser.newPage({ viewport, hasTouch: mobile });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => {
        if (m.type() === 'error' && /WebGL|shader|THREE\./i.test(m.text())) errors.push(m.text());
      });
      page.on('response', r => {
        if (r.request().method() === 'GET' && r.status() >= 400 && new URL(r.url()).origin === base.origin)
          errors.push(r.status() + ' ' + r.url());
      });
      await page.goto(base + '?year=' + year + '&detail=' + (mobile ? 'light' : 'full'), { waitUntil: 'commit' });
      await page.waitForFunction(() => window.__chicago4d?.ready, null, { timeout: 600000, polling: 1000 });
      assert.equal(await page.evaluate(() => {
        window.__chicago4d.setAnimationHold(true);
        return window.__chicago4d.scene.id;
      }), year);
      for (const view of views[year]) {
        const name = year + '-' + profile + '-' + view[0].split(':').pop();
        const { png, fraction } = await page.evaluate(capture, [view, !!out]);
        if (out) fs.writeFileSync(path.join(out, name + '.png'), Buffer.from(png, 'base64'));
        console.log(name, (100 * fraction).toFixed(2) + '% of pixels');
        assert.ok(fraction > .005, 'Subject covers less than half a percent of the view at ' + name);
      }
      await page.close();
      assert.deepEqual(errors, []);
    }
  } finally {
    await browser.close();
  }
}

run().catch(e => { console.error(e); process.exitCode = 1; });
