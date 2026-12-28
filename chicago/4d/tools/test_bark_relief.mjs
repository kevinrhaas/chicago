// SPDX-License-Identifier: GPL-3.0-or-later
// T-4708. Run from chicago/4d using the repository Playwright installation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = new URL('../',import.meta.url);
const browser = await chromium.launch({
  executablePath:process.env.PW_EXECUTABLE || process.env.CHROMIUM_PATH || undefined,
  args:['--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.route('**/*', route => {
    const u = new URL(route.request().url()), file = new URL('.'+u.pathname,base);
    if (u.hostname !== 'localhost' || !file.href.startsWith(base.href)) return route.abort();
    return route.fulfill({path:fileURLToPath(file)});
  });
  await page.goto('http://localhost/tools/bark_relief_study.html');
  await page.waitForFunction(() => window.study);
  for (const key of ['trunk','close','wet','low','grade','far']) {
    const result = await page.evaluate(key => {
      const canvas = document.querySelector('canvas');
      const ctx = new OffscreenCanvas(canvas.width,canvas.height).getContext('2d');
      const sample = on => {
        const cost = window.draw(on,{[key]:true,reverse:key==='close'});
        ctx.drawImage(canvas,0,0);
        return [cost,ctx.getImageData(0,0,canvas.width,canvas.height).data];
      };
      const [cost,a]=sample(false), [after,b]=sample(true);
      let changes=0, darker=0, lighter=0;
      for (let i=1;i<a.length;i+=4) {
        const d=b[i]-a[i];
        if (Math.abs(d)>1) changes++;
        if (d>5) lighter++;
        if (d< -5) darker++;
      }
      return {cost,after,changes,darker,lighter};
    },key);
    console.log(key, JSON.stringify(result));
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.cost,result.after);
    if (['low','grade','far'].includes(key)) assert.equal(result.changes,0);
    else assert.ok(result.darker>1000 && result.lighter>1000);
  }
} finally {
  await browser.close();
}
