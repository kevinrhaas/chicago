#!/usr/bin/env node
// Capture the same camera poses in the original scan, the draft, and the cleared room.
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  url: { type: 'string' }, views: { type: 'string' }, output: { type: 'string' },
  viewport: { type: 'string', default: 'desktop' },
} });
if (!values.url || !values.views || !values.output || !['desktop', 'phone', 'both'].includes(values.viewport)) {
  throw new Error('Use --url http://127.0.0.1:PORT/4d/places/SLUG/ --views poses.json --output new-directory [--viewport both]');
}
const url = new URL(values.url);
if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname)) {
  throw new Error('Host the published Places copy on loopback for this walkthrough');
}
url.searchParams.set('signin', 'preview');
url.searchParams.set('look', 'drag');
const views = JSON.parse(await readFile(values.views, 'utf8'));
const ids = new Set();
if (!Array.isArray(views) || !views.length) throw new Error('Add at least one named camera pose');
for (const pose of views) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pose?.id ?? '') || ids.has(pose.id)
      || ![pose.local_e, pose.local_n, pose.yaw_deg, pose.pitch_deg].every(Number.isFinite)) {
    throw new Error('Each pose needs a unique id and finite local_e, local_n, yaw_deg and pitch_deg');
  }
  ids.add(pose.id);
}

const client = process.env.PLAYWRIGHT_NODEJS_PATH
  ? await import(pathToFileURL(join(process.env.PLAYWRIGHT_NODEJS_PATH, 'index.mjs')).href)
  : await import('playwright');
const browser = await client.chromium.launch({
  executablePath: process.env.PW_EXECUTABLE || undefined,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
try {
  await mkdir(values.output);
  const devices = values.viewport === 'both' ? ['desktop', 'phone'] : [values.viewport];
  for (const device of devices) {
    const phone = device === 'phone';
    const context = await browser.newContext({
      viewport: phone ? { width: 390, height: 780 } : { width: 1280, height: 800 },
      isMobile: phone, hasTouch: phone, locale: 'en-US',
    });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(url.href);
      await page.getByRole('button', { name: 'Continue with Google' }).click();
      await page.getByRole('button', { name: /^Enter / }).click({ timeout: 90000 });
      await page.locator('#year-badge').click();
      await page.getByRole('tab', { name: 'Edit place', exact: true }).click();
      const editor = page.locator('#nav-app-place-cleanup');
      for (const pose of views) {
        const actual = await page.evaluate((camera) => {
          const { terrain, walker } = window.__chicago4d;
          if (!Number.isFinite(terrain.walkHeight(camera.local_e, camera.local_n))) return null;
          walker.teleport(camera);
          return { east: walker.enu.e, north: walker.enu.n, yaw: walker.bearingDeg,
            pitch: walker.state.pitch * 180 / Math.PI, eye: walker.state.eyeY };
        }, pose);
        if (!actual) throw new Error('Camera pose is outside the walkable floor: ' + pose.id);
        const modes = [['original', 'compare'], ['tidied', 'tidied'], ['empty', 'empty']];
        for (const [mode, action] of modes) {
          const button = editor.locator(`[data-action="${action}"]`);
          if (await button.getAttribute('aria-pressed') !== 'true') await button.click({ timeout: 90000 });
          await page.waitForFunction(({ action, expected }) => {
            const editor = document.getElementById('nav-app-place-cleanup');
            const button = editor.querySelector(`[data-action="${action}"]`);
            const replay = editor.querySelector('[data-action="replay"]');
            const { walker } = window.__chicago4d;
            return button.getAttribute('aria-pressed') === 'true' && !replay.disabled
              && Math.hypot(walker.enu.e - expected.east, walker.enu.n - expected.north) < 0.005
              && Math.abs(walker.bearingDeg - expected.yaw) < 0.01
              && Math.abs(walker.state.pitch * 180 / Math.PI - expected.pitch) < 0.01
              && Math.abs(walker.state.eyeY - expected.eye) < 0.005;
          }, { action, expected: actual });
          if (await editor.locator('[data-action="replay"]').textContent() !== 'Replay cleanup') {
            throw new Error('Could not open ' + mode + ' at ' + pose.id);
          }
          // Let the new scene reach the display and keep the same unobstructed camera for each capture.
          const sheet = await page.addStyleTag({ content: '#hud, #navigator, #nav-hint { visibility: hidden !important; }' });
          try {
            await page.evaluate(() => new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
            await page.locator('#view').screenshot({ path: join(values.output, device + '-' + pose.id + '-' + mode + '.png') });
          } finally {
            await sheet.evaluate((element) => element.remove());
          }
        }
      }
      if (errors.length) throw new Error(errors.join('\n'));
      console.log(device + ' captured ' + views.length + ' matched before, draft and cleared views');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
