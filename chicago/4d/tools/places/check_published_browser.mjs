/** Walk the actual published Wine Store on both control layouts. */
import assert from 'node:assert/strict';
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../../../../site/', import.meta.url));
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
  '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = path.resolve(site, '.' + pathname);
    if (!file.startsWith(site)) throw new Error('Outside site');
    if (statSync(file).isDirectory()) file = path.join(file, 'index.html');
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      'Content-Length': statSync(file).size });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  let client;
  try {
    client = await import('playwright');
  } catch (error) {
    if (!process.env.PLAYWRIGHT_NODEJS_PATH) throw error;
    client = await import(path.join(process.env.PLAYWRIGHT_NODEJS_PATH, 'index.mjs'));
  }
  browser = await client.chromium.launch({
    executablePath: process.env.PW_EXECUTABLE || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  for (const [name, viewport, phone, route] of [
    ['desktop', { width: 1280, height: 800 }, false, '/places/'],
    ['phone', { width: 390, height: 780 }, true, '/4d/places/'],
  ]) {
    const ctx = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript(() => {
      const pad = { index: 0, id: 'Wireless Controller', mapping: 'standard', connected: true,
        axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      window.testPad = pad;
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    });
    const page = await ctx.newPage();
    const errors = [];
    try {
      const models = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('request', (request) => { if (request.url().endsWith('.glb')) models.push(request.url()); });
      await page.goto(origin + route + '?signin=preview');
      assert.equal(await page.locator('#preview, #early-cloud, #preview-mac, #preview-pc').count(), 0);
      await page.evaluate(() => localStorage.setItem('chicago4d.settings', JSON.stringify({ fov: 63, units: 'metric' })));
      const card = page.getByRole('link', { name: /Wine Store/ });
      const href = new URL(await card.evaluate((link) => link.href));
      href.searchParams.set('signin', 'preview');
      href.searchParams.set('look', 'drag');
      await page.goto(href.href);
      const signIn = page.getByRole('button', { name: 'Continue with Google' });
      await signIn.waitFor();
      assert.deepEqual(models, []);
      await signIn.click();
      await page.getByRole('button', { name: 'First time? Take the tour' }).waitFor();
      await page.getByRole('button', { name: 'Enter Wine Store' }).click({ timeout: 90000 });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'view');
      const snapshot = () => page.evaluate(() => ({ pose: window.__chicago4d.walker.enu, fov: window.__chicago4d.hud.settings.fov }));
      const initial = await snapshot();
      assert.equal(initial.fov, 63);
      assert.ok(models.some((url) => /place(-mobile)?\.glb$/.test(url)));
      if (phone) {
        const stick = await page.locator('#stick').boundingBox();
        assert.ok(stick);
        const touch = await ctx.newCDPSession(page);
        const x = Math.round(stick.x + stick.width / 2);
        const y = Math.round(stick.y + stick.height / 2);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 40 }] });
        await page.waitForFunction((e) => Math.abs(window.__chicago4d.walker.enu.e - e) > 0.1, initial.pose.e);
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const beforeWindow = await snapshot();
        await page.getByRole('button', { name: 'Open Window view' }).tap();
        await page.getByRole('button', { name: 'Close Window view' }).waitFor();
        const beforeLook = await page.evaluate(() => window.__chicago4d.walker.state.yaw);
        await page.evaluate(() => {
          for (const alpha of [30, 60]) {
            dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha, beta: 90, gamma: 0 }));
          }
        });
        await page.waitForFunction((yaw) => Math.abs(window.__chicago4d.walker.state.yaw - yaw) > 0.2, beforeLook);
        const afterWindow = await snapshot();
        assert.equal(afterWindow.pose.e, beforeWindow.pose.e);
        assert.equal(afterWindow.pose.n, beforeWindow.pose.n);
        await page.getByRole('button', { name: 'Recenter the window' }).tap();
        await page.getByRole('button', { name: 'Close Window view' }).tap();
        await page.getByRole('button', { name: 'Open Window view' }).waitFor();
      } else {
        await page.keyboard.down('w');
        await page.waitForFunction((e) => Math.abs(window.__chicago4d.walker.enu.e - e) > 0.1, initial.pose.e);
        await page.keyboard.up('w');
        // T-3972: these are the two reported layouts. The real Home panel uses the whole
        // content pane, its two actions use both columns, and Settings has no sideways overflow.
        for (const viewport of [{ width: 630, height: 412 }, { width: 760, height: 1024 }]) {
          await page.setViewportSize(viewport);
          await page.locator('#year-badge').click();
          await page.getByRole('tab', { name: 'Home', exact: true }).click();
          await page.waitForTimeout(400);
          const layout = await page.evaluate(() => {
            const width = (selector) => document.querySelector(selector)?.getBoundingClientRect().width;
            return { innerWidth, compact: matchMedia('(min-width: 621px) and (max-width: 900px)').matches,
              place: document.documentElement.dataset.places, navigator: width('#navigator'), body: width('#navigator .nav-body'),
              rail: width('#navigator .nav-rail'), home: width('#nav-home'), choices: width('#nav-home .nav-choices'),
              detent: document.querySelector('#navigator').dataset.detent };
          });
          const widths = await page.locator('#nav-home .nav-choice').evaluateAll((items) => items.map((item) => item.getBoundingClientRect().width));
          assert.equal(widths.length, 2);
          assert.ok(layout.home >= 300 && widths.every((width) => width >= 145),
            `${viewport.width}px Home actions stay readable: ${widths.join(', ')} ${JSON.stringify(layout)}`);
          await page.getByRole('tab', { name: 'Settings', exact: true }).first().click();
          const fit = await page.locator('.nav-screen:not([hidden])').evaluate((item) => ({ client: item.clientWidth, scroll: item.scrollWidth }));
          assert.ok(fit.client >= 300 && fit.scroll <= fit.client + 1,
            `${viewport.width}px Settings fits its panel: ${JSON.stringify(fit)}`);
          await page.getByRole('tab', { name: 'Home', exact: true }).click();
          const before = page.url();
          await page.getByRole('link', { name: 'All places', exact: true }).click();
          await page.getByRole('heading', { name: 'Leave this place?' }).waitFor();
          await page.getByRole('button', { name: 'Stay here', exact: true }).click();
          assert.equal(page.url(), before, 'Stay here keeps the active walkthrough');
        }
        await page.setViewportSize(viewport);
      }
      await page.locator('#year-badge').click();
      await page.getByRole('tab', { name: 'Guide', exact: true }).click();
      await page.getByRole('button', { name: 'Take the tour' }).click();
      await page.getByText('Task · Look around', { exact: true }).waitFor();
      await page.evaluate(() => { window.testPad.axes[2] = 0.8; });
      await page.getByText('Task · Walk', { exact: true }).waitFor();
      await page.evaluate(() => { window.testPad.axes[2] = 0; });
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      assert.equal(await page.locator('#tour').isVisible(), false);
      const askToLeave = async () => {
        await page.locator('#year-badge').click();
        await page.getByRole('tab', { name: 'Home', exact: true }).click();
        await page.getByRole('link', { name: 'All places', exact: true }).click();
        await page.getByRole('dialog', { name: 'Leave this place?' }).waitFor();
      };
      const placeUrl = page.url();
      await askToLeave();
      assert.equal(await page.evaluate(() => document.activeElement.id), 'place-exit-stay');
      await page.keyboard.press('Escape');
      await page.getByRole('dialog', { name: 'Leave this place?' }).waitFor({ state: 'hidden' });
      assert.equal(page.url(), placeUrl);
      await page.locator('#year-badge').click();
      await page.getByRole('tab', { name: 'Settings', exact: true }).first().click();
      await page.locator('[data-set-tab="you"]').click();
      assert.match(await page.locator('#s-account-how').textContent(), /Google/i);
      await page.locator('#s-sign-out').click();
      await signIn.waitFor();
      await signIn.click();
      await page.getByRole('button', { name: 'Enter Wine Store' }).click({ timeout: 90000 });
      await askToLeave();
      await Promise.all([
        page.waitForURL(new URL(route, origin).href),
        page.getByRole('dialog').getByRole('button', { name: 'All places', exact: true }).click(),
      ]);
      assert.equal(await page.locator('#preview, #early-cloud, #preview-mac, #preview-pc').count(), 0);
      assert.deepEqual(errors, []);
      console.log('Published Wine Store browser passed (' + name + ')');
    } catch (error) {
      console.error(`Wine Store ${name} ${new URL(page.url()).pathname}:`, errors);
      throw error;
    } finally {
      await ctx.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
