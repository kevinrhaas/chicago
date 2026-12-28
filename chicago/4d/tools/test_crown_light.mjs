// SPDX-License-Identifier: GPL-3.0-or-later
// T-4705. Run from chicago/4d using the repository Playwright installation.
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
  await page.goto('http://localhost/tools/crown_light_study.html');
  await page.waitForFunction(() => window.study);
  for (const key of ['day','reverse','grade','low','night']) {
    const result = await page.evaluate(key => {
      const canvas = document.querySelector('canvas');
      const ctx = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d');
      const sample = on => {
        const cost = window.draw(on,{[key]:true});
        ctx.drawImage(canvas,0,0);
        return [cost,ctx.getImageData(0,0,canvas.width,canvas.height).data];
      };
      const [cost,a]=sample(false), [after,b]=sample(true);
      let changes=0, strong=0, left=0, right=0;
      for (let i=0;i<a.length;i+=4) {
        const d=b[i+1]-a[i+1];
        if (Math.abs(d)>6) strong++;
        if (Math.abs(d)>1) changes++;
        if ((i/4)%canvas.width<canvas.width/2) left+=d;
        else right+=d;
      }
      return {cost,after,changes,strong,left,right};
    },key);
    console.log(key, JSON.stringify(result));
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.cost,result.after);
    if (key==='day' || key==='reverse') {
      assert.ok(result.strong>2000);
      assert.ok(key==='day' ? result.left>result.right : result.left<result.right);
    } else {
      // Allow isolated depth ties at a leaf edge on software rasterizers.
      assert.ok(result.changes<500);
    }
  }
} finally {
  await browser.close();
}
