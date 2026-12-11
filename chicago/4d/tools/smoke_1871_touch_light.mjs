// Browser regression for touch Light city batching, using the published app.
// node tools/smoke_1871_touch_light.mjs /path/to/site/4d /tmp/1871-touch-light
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const [, , mirror, output] = process.argv;
assert.ok(mirror && output, 'usage: smoke_1871_touch_light.mjs MIRROR OUT');
const root = path.resolve(mirror);
fs.mkdirSync(output, { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((req, res) => {
  try {
    let file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local').pathname));
    if (!file.startsWith(root + path.sep)) throw Error('outside mirror');
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': type[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'] });
const report = {};
async function inspect(page, pose) {
  return page.evaluate(spec => {
    const a = window.__chicago4d, c = a.contextCity;
    a.setFly(false);
    a.walker.teleport({ local_e: spec.e, local_n: spec.n, yaw_deg: spec.yaw, pitch_deg: spec.pitch });
    a.camera.updateMatrixWorld(true);
    c.update(0, a.camera);
    let nearMeshes = 0, nearInstances = 0;
    c.group.traverse(obj => {
      if (!obj.isInstancedMesh || !/^context:1871:.*:near$/.test(obj.name)) return;
      nearMeshes++; nearInstances += obj.count;
    });
    a.step(); a.step();
    const hit = c.pickAt(null, a.camera);
    return { detail: a.detail, nearMeshes, nearInstances, buildings: c.census.buildings,
      viewport: [innerWidth, innerHeight], coarse: matchMedia('(pointer: coarse)').matches,
      hit: hit ? { id: hit.id, signKind: hit.signKind } : null,
      stats: a.stats(), problems: a.problems.slice() };
  }, pose);
}
try {
  const pose = { e: 648.9517, n: -257.0868, yaw: 179.29, pitch: 20.536 };
  for (const tier of ['light', 'full']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1,
      isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/1871/?detail=${tier}&seed=3654`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__chicago4d?.ready || window.__chicago4d?.error, null, { timeout: 240000, polling: 250 });
    await page.evaluate(() => {
      const a = window.__chicago4d;
      if (a.error) throw Error(a.error);
      a.renderer.setAnimationLoop(null);
      a.setAnimationHold(true);
    });
    await page.waitForFunction(() => ['welcome', 'world'].includes(window.__chicago4d?.welcome?.state), null, { timeout: 90000 });
    await page.evaluate(() => {
      const a = window.__chicago4d;
      if (a.welcome.state === 'welcome') a.welcome.enter('spawn');
      document.exitPointerLock?.();
      document.getElementById('control-help-gotit')?.click();
    });
    await page.waitForFunction(() => document.getElementById('gate')?.hidden === true);
    const bootDetail = await page.evaluate(() => window.__chicago4d.detail);
    if (tier === 'light') {
      assert.equal(bootDetail, 'light', 'true cold Light tier');
    } else {
      await page.evaluate(async () => {
        const a = window.__chicago4d;
        // The phone guard can select Light at boot despite a Full URL hint.
        // Enter Full through the same transition Settings uses in that case.
        if (a.detail !== 'full') await a.setDetail('full');
        if (a.detail !== 'full') throw Error('the Full city was not loaded before switching');
        const old = a.contextCity.group;
        await a.setDetail('light');
        if (a.contextCity.group === old || old.parent) throw Error('old city group still attached after detail change');
      });
    }
    report[tier === 'light' ? 'cold' : 'switched'] = { ...await inspect(page, pose), bootDetail, errors };
    fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({ pose, ...report }, null, 2));
    await ctx.close();
  }
  const { cold, switched } = report;
  for (const row of [cold, switched]) {
    assert.deepEqual(row.viewport, [390, 780]);
    assert.equal(row.coarse, true);
    assert.equal(row.detail, 'light');
    assert.ok(row.nearMeshes > 0 && row.nearInstances > 0 && row.buildings > 0);
    assert.deepEqual(row.errors, []);
  }
  for (const key of ['nearMeshes', 'nearInstances', 'buildings']) {
    assert.equal(switched[key], cold[key], `switched Light matches cold Light in ${key}`);
  }
  assert.equal(cold.hit?.id, 'context:1871:context1871_core_0165_010_s_r04', 'known storefront pick');
  assert.equal(cold.hit?.signKind, 'fascia', 'cold Light hits the actual storefront sign');
  assert.deepEqual(switched.hit, cold.hit, 'the storefront sign remains pickable after switching');
  console.log(`1871 touch Light PASS — ${cold.nearMeshes} near meshes, ${cold.nearInstances} instances and same fascia pick on cold and switched Light`);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
