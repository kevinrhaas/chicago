// SPDX-License-Identifier: GPL-3.0-or-later
// T-4704. Run node tools/test_rain_pools.mjs from chicago/4d with Playwright.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || process.env.CHROMIUM_PATH || undefined, args:['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const target = new URL('.' + url.pathname, root);
    if (url.hostname !== 'localhost' || !target.href.startsWith(root.href)) return route.abort();
    return route.fulfill({path:fileURLToPath(target)});
  });
  async function capture(query) {
    await page.goto('http://localhost/tools/rain_pool_study.html?' + query);
    assert.deepEqual(errors, []);
    await page.waitForFunction(() => window.study);
    const data = await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const {width:w,height:h} = canvas;
      const ctx = new OffscreenCanvas(w,h).getContext('2d');
      function read(...args) {
        window.draw(...args);
        ctx.drawImage(canvas,0,0);
        return ctx.getImageData(0,0,w,h).data;
      }
      // Stable digest for identical controls within one browser session.
      const digest = p => p.reduce((x,n) => Math.imul(x ^ n, 16777619),2166136261);
      const rain = read(.38), later = read(.52), still = read(.38,1,0);
      const left = read(599.999), right = read(0);
      let moved=0, step=0, seam=0, rough=0, samples=0;
      for (let i=0; i<rain.length; i+=4) {
        const d = Math.abs(rain[i]-later[i]);
        if (d>3) moved++;
        step += d;
        seam += Math.abs(left[i]-right[i]);
        // Compare neighbouring samples in the foreground pool after rain.
        const x=i/4%w, y=Math.floor(i/4/w);
        if (x>=205 && x<430 && y>=368 && y<417) {
          rough += Math.abs(still[i]-still[i+4]);
          samples++;
        }
      }
      return { cost:window.study, moved, step, seam, grit:rough/samples,
        rain:digest(rain), reset:digest(read(.38)), dry:digest(read(.38,0)),
        confidence:digest(read(.38,1,1,true)) };
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(data.cost.problems,[]);
    assert.equal(data.rain,data.reset,'revisit a frozen frame');
    return data;
  }
  const a=await capture('poolSurface=0'), b=await capture('');
  console.log({before:a,after:b});
  assert.deepEqual(await capture('touch'),a,'touch profile keeps earlier pool surface');
  assert.deepEqual(a.cost,b.cost);
  assert.equal(a.dry,b.dry);
  assert.equal(a.confidence,b.confidence);
  assert.ok(b.grit < a.grit * .5, 'fewer flecks on flat water');
  assert.ok(b.moved > 2000, 'rain still moves');
  assert.ok(b.seam < b.step * .1, 'no clock jump at ten minutes');
  const sheltered=await capture('shelter');
  assert.equal(sheltered.moved,0);
  assert.equal(sheltered.rain,sheltered.dry,'keepDry overrides standing water');
  console.log('PASS T-4704. Rain rings, waterline, clock wrap, dry and confidence controls.');
} finally {
  await browser.close();
}
