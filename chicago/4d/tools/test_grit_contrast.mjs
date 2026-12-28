// SPDX-License-Identifier: GPL-3.0-or-later
// T-4702. From chicago/4d, node tools/test_grit_contrast.mjs with Playwright.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const web = new URL('../', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const target = new URL('.' + url.pathname, web);
    if (url.hostname !== 'localhost' || !target.href.startsWith(web.href)) return route.abort();
    return route.fulfill({ path: fileURLToPath(target) });
  });
  async function measure(mode) {
    await page.goto('http://localhost/tools/street_surface_study.html?overhead=1&hexGrit=' + mode);
    await page.waitForFunction(() => window.study);
    assert.deepEqual(errors, []);
    return page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      const {width:w, height:h} = canvas;
      const ctx = new OffscreenCanvas(w,h).getContext('2d');
      ctx.drawImage(canvas,0,0);
      const p = ctx.getImageData(0,0,w,h).data;
      const light = new Uint8Array(w*h);
      let sum=0, squares=0;
      for (let i=0; i<light.length; i++) {
        const v = Math.round(.299*p[4*i]+.587*p[4*i+1]+.114*p[4*i+2]);
        light[i]=v; sum+=v; squares+=v*v;
      }
      const mean = sum/light.length;
      // Pearson correlation between the frame and its one-tile translation.
      function repeat(dx,dy) {
        let a=0,b=0,aa=0,bb=0,ab=0;
        const n=(w-dx)*(h-dy);
        for (let y=0; y<h-dy; y++) for (let x=0; x<w-dx; x++) {
          const v=light[y*w+x], u=light[(y+dy)*w+x+dx];
          a+=v; b+=u; aa+=v*v; bb+=u*u; ab+=v*u;
        }
        return (n*ab-a*b) / Math.sqrt((n*aa-a*a)*(n*bb-b*b));
      }
      const {calls,triangles,textures} = window.study;
      return {mean,sd:Math.sqrt(squares/light.length-mean*mean),
        x:repeat(240,0),y:repeat(0,240),cost:{calls,triangles,textures}};
    });
  }
  const plain=await measure(0), rotated=await measure(1);
  console.log({plain,rotated});
  assert.deepEqual(rotated.cost,plain.cost);
  assert.ok(plain.x>.7 && plain.y>.7, 'the original repeat is visible in the control');
  assert.ok(Math.abs(rotated.x)<.35 && Math.abs(rotated.y)<.35, 'break both repeats');
  assert.ok(Math.abs(rotated.mean-plain.mean)<2, 'keep average brightness');
  assert.ok(Math.abs(rotated.sd/plain.sd-1)<.05, 'keep luminance contrast within 5%');
  console.log('PASS T-4702. Road contrast and repeat at 1.6 m.');
} finally {
  await browser.close();
}
