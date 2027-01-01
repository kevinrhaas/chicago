// Test a running Architecture build. From chicago/4d run
// node tools/measure_architecture_loading.mjs https://dev.chicago.polecat.live/4d/dev/walk/architecture/
// Append --mobile for a 390×780 viewport or --replay to serve local GLBs.
// Replay disables HTTP caching. Neither simulation measures a physical phone.
// For a real device open the same page on hardware, run the printed hash sequence
// ten times and record a browser performance trace (cold, then warm). After each
// settled view read window.__architecture.viewer.stats() in the device inspector.
// Record device, browser, network profile, rendered frames, peak process memory and
// transfer bytes separately. Geometry/texture counts alone cannot measure bytes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { standInFurnitureMedia } from './furniture_media_stand_in.mjs';

const [url, ...flags] = process.argv.slice(2);
if (!url) throw Error('Supply an Architecture URL, optionally --mobile and --replay');
const fridge = 'piece/ice_box_gice_box_d1933';
const kitchen = 'inside/house_of_tomorrow_1933?room=3&view=3d';
const parlor = 'inside/state_new_jersey_1893?room=0&view=3d';
const mobile = flags.includes('--mobile');
const replay = flags.includes('--replay');
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({
    viewport: mobile ? { width:390, height:780 } : { width:1280, height:800 },
    isMobile: mobile, hasTouch: mobile,
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  if (replay) await standInFurnitureMedia(page.context());
  let glbs = 0;
  page.on('request', request => { if (request.url().endsWith('.glb')) glbs++; });
  await page.goto(url.split('#')[0] + '#furniture?year=1933');
  await page.waitForSelector('.card');
  assert.equal(glbs, 0, 'Browsing cards downloaded full-size models');
  console.log(JSON.stringify({ browser:browser.version(), url, mobile, replay, glbs }));

  // Wait for hashchange before reading quality. Wait two frames so an old
  // scene or its loading frame cannot contribute the next model's counters.
  async function open(hash) {
    return page.evaluate(async hash => {
      const start = performance.now();
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      const changed = new Promise(resolve => window.addEventListener('hashchange', resolve, {once:true}));
      location.hash = hash;
      await changed;
      const status = document.querySelector('#quality, #room-quality');
      while (!status.textContent) {
        if (performance.now() - start > 30000) throw Error('No model status for ' + hash);
        await frame();
      }
      if (!status.textContent.startsWith('Detailed model')) throw Error(hash + ' ' + status.textContent);
      await frame(); await frame();
      const msToDetailed = Math.round(performance.now() - start);
      const canvas = document.querySelector('.viewer canvas');
      const intervals = [];
      let last = await frame();
      for (let i = 0; i < 30; i++) {
        canvas.dispatchEvent(new WheelEvent('wheel', {deltaY:i%2 ? -4 : 4, cancelable:true}));
        const now = await frame();
        intervals.push(now - last);
        last = now;
      }
      const frames = intervals.sort((a,b) => a-b);
      return { hash, msToDetailed, zoomFrameP95Ms:Math.round(frames[28]), ...window.__architecture.viewer.stats() };
    }, hash);
  }
  const steady = new Map();
  for (let trip=1; trip<=10; trip++) {
    for (const hash of [kitchen, fridge, parlor, fridge]) {
      const sample = await open(hash);
      console.log(JSON.stringify({trip,...sample}));
      assert.ok(sample.draws > 0 && !sample.lost, 'No rendered model');
      const counts = [sample.geometries, sample.textures];
      if (steady.has(hash)) assert.deepEqual(counts, steady.get(hash), hash + ' resource counts changed');
      steady.set(hash, counts);
    }
  }

  // Failure injection occurs after timing so the real media and browser cache
  // remain in use above. Both URL modes use the same production model loader.
  await page.evaluate(() => {
    const real = window.fetch.bind(window);
    window.probe = { mode:'404', pending:0, aborted:0 };
    window.fetch = (url, options) => {
      if (String(url).endsWith('.glb')) {
        const p = window.probe;
        if (p.mode === '404') return Promise.resolve(new Response(null, {status:404}));
        if (p.mode === 'stall') return new Promise((resolve, reject) => {
          p.pending++;
          options.signal.addEventListener('abort', () => {
            p.aborted++;
            reject(options.signal.reason);
          }, {once:true});
        });
      }
      return real(url, options);
    };
  });
  for (const [hash, kind, status] of [[kitchen,'room','#room-quality'], [fridge,'piece','#quality']]) {
    await page.evaluate(hash => { window.probe.mode = '404'; location.hash = hash; }, hash);
    const retry = page.locator('#' + kind + '-retry button');
    await retry.waitFor();
    const fallback = kind === 'room' ? 'Some detailed models unavailable' : 'Detailed file unavailable';
    assert.ok((await page.locator(status).innerText()).startsWith(fallback));
    await page.evaluate(() => { window.probe.mode = 'normal'; });
    await retry.click();
    await page.waitForFunction(s => document.querySelector(s)?.textContent.startsWith('Detailed model'), status);
    assert.ok(await retry.isHidden());
  }

  await page.evaluate(hash => { window.probe.mode = 'stall'; location.hash = hash; }, kitchen);
  await page.waitForFunction(() => window.probe.pending > 0);
  await page.evaluate(() => { window.probe.mode = 'normal'; });
  await open(fridge);
  const { pending, aborted } = await page.evaluate(() => window.probe);
  assert.equal(aborted, pending, 'The abandoned room kept loading');
  await page.evaluate(hash => { window.probe.mode = 'stall'; location.hash = hash; }, kitchen);
  await page.locator('#room-retry button').waitFor({timeout:25000});
  await page.evaluate(() => { window.probe.mode = 'normal'; });
  await open(fridge);
  await page.evaluate(() => {
    const gl = document.querySelector('.viewer canvas').getContext('webgl2');
    const extension = gl.getExtension('WEBGL_lose_context');
    if (!extension) throw Error('WEBGL_lose_context unavailable');
    window.probe.restore = () => extension.restoreContext();
    extension.loseContext();
  });
  await page.waitForFunction(() => window.__architecture.viewer.stats().lost);
  await page.evaluate(() => window.probe.restore());
  await page.waitForFunction(() => {
    const s = window.__architecture.viewer.stats();
    return !s.lost && s.draws > 0 && document.querySelector('.viewer .msg').hidden;
  });
  assert.deepEqual(errors, []);
  console.log('Passed timeout and 404 recovery, request cancellation, context restoration and ten round trips');
} finally {
  await browser.close();
}
