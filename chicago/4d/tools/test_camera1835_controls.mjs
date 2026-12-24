#!/usr/bin/env node
// T-4515, T-4539. Real keyboard, touch and DOM, synthetic Standard Gamepad. Run with Node + Playwright.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const executablePath = process.env.PW_EXECUTABLE || process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 780 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('https://camera.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html',
      body: '<meta name="viewport" content="width=device-width"><canvas id="view"></canvas><div id="hud"></div><input id="search">' });
    if (!/^\/[a-z0-9/-]+\.js$/.test(path)) return route.abort();
    return route.fulfill({ path: fileURLToPath(new URL('../renderers/web/js' + path, import.meta.url)), contentType: 'text/javascript' });
  });
  await page.goto('https://camera.test/');
  await page.evaluate(async () => {
    const { createCameraControls } = await import('/camera1835-controls.js');
    const { controller } = await import('/controls/controller-profile.js');
    const { createGamepadBackend } = await import('/controls/gamepad.js');
    const { createIntent, createBackendSwitch } = await import('/controls/intent.js');
    const { mountRing } = await import('/instrument-ring.js');
    const hud = document.getElementById('hud');
    hud.innerHTML = '<div id="hud-instrument" style="position:fixed;top:0;right:0"><div id="overview-map"></div><div class="instrument-keys"></div></div>';
    const cycle = () => window.cam ? cam.cycle() : setup('shoulder');
    window.ring = mountRing({ cameraAvailable: true, act: id => { if (id === 'camera') cycle(); } });
    window.setup = initialMode => {
      window.cam = createCameraControls({
        initialMode,
        onMode: camera => ring.paint({ camera }),
        onDisable: () => { cam.dispose(); window.cam = null; ring.paint({ camera: 'first' }); },
        onRetry: () => { window.retried = true; return 'loading'; },
      });
    };
    window.pad = { id: 'test', index: 0, connected: true, mapping: 'standard', buttons: [] };
    navigator.getGamepads = () => [pad];
    const intent = createIntent();
    window.backend = createGamepadBackend({ intent, backends: createBackendSwitch(intent), onCamera: cycle });
    localStorage.setItem('chicago4d.dev.1835.camera.v1', JSON.stringify({ zoom: 1.2 }));
  });
  const read = (paused = false) => page.evaluate(pause => cam.read(1 / 60, pause), paused);
  const key = page.locator('#ring-camera');
  assert.match(await key.getAttribute('aria-label'), /First person.*Shoulder/);
  assert.equal(await page.locator('#camera1835').count(), 0);
  // A held press starts the camera in Shoulder and cannot cycle a second
  // time on either the first camera frame or the next backend poll.
  await page.evaluate(() => {
    pad.buttons[15] = { pressed: true };
    backend.poll();
    cam.read(1 / 60);
    backend.poll();
  });
  assert.equal((await read()).mode, 'shoulder');
  assert.equal((await read()).zoom, 1.2, 'the previous 1835 preferences still work');
  await page.evaluate(() => { pad.buttons[15].pressed = false; backend.poll(); });
  assert.match(await key.getAttribute('aria-label'), /Shoulder.*Close/);
  for (const mode of ['close', 'follow', 'high', 'orbit', 'first', 'shoulder']) {
    await key.tap();
    assert.equal((await read()).mode, mode);
    assert.equal(await key.getAttribute('data-camera-mode'), mode);
  }
  await page.evaluate(() => { cam.dispose(); localStorage.clear(); setup(); });
  const button = name => page.locator('[data-' + name + ']');
  assert.equal((await read()).mode, 'follow');
  assert(await page.evaluate(() => cam.wantsVisitor));
  await page.evaluate(() => cam.visitorStatus('loading'));
  assert(await button('visitor').isVisible());
  assert(!(await button('retry').isVisible()));
  await page.evaluate(() => cam.visitorStatus('failed'));
  await button('retry').tap();
  assert(await page.evaluate(() => window.retried));
  assert(!(await button('retry').isVisible()));
  await button('open').tap();
  assert(!(await button('visitor').isVisible()));
  await button('done').tap();
  assert(await button('visitor').isVisible());
  await page.evaluate(() => cam.visitorStatus('ready'));
  assert(!(await button('visitor').isVisible()));
  await page.keyboard.press('j');
  assert.equal((await read()).mode, 'high');
  await page.keyboard.press('o');
  assert((await read()).orbit);
  await page.keyboard.down('i');
  const tilt = await read();
  assert(!tilt.orbit && tilt.pitchDelta > 0);
  await page.keyboard.up('i');
  await page.keyboard.press('u');
  assert((await read()).recenter);
  assert.equal((await read()).angle, null);
  await page.keyboard.down('l');
  assert((await read()).focus);
  assert(!(await read(true)).focus);
  assert(!(await read()).focus);
  await page.keyboard.up('l');
  await page.locator('#search').fill('search');
  await page.keyboard.press('j');
  assert.equal((await read()).mode, 'orbit');
  await button('open').tap();
  await button('mode').selectOption('close');
  await button('sensitivity').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal((await read()).sensitivity, 1.1);
  await page.locator('[data-angle="180"]').tap();
  assert.equal((await read()).angle, Math.PI);
  const { x, y } = await button('focus').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 8, y: y + 8 }] });
  assert((await read()).focus);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  // Chromium can acknowledge a touch cancellation before dispatching pointercancel.
  await page.waitForFunction(() => !cam.read(1/60).focus);
  assert(!(await read()).focus);
  await page.evaluate(() => {
    pad.buttons[15] = { pressed: true };
    pad.buttons[6] = { pressed: true };
    backend.poll();
  });
  const padState = await read();
  assert.equal(padState.mode, 'first');
  assert(padState.focus);
  assert.equal((await read()).mode, 'first', 'single edge');
  await page.evaluate(() => {
    pad.buttons[15].pressed = pad.buttons[6].pressed = false;
    backend.poll();
    cam.read(1 / 60);
    pad.buttons[14] = { pressed: true };
    pad.buttons[4] = { pressed: true };
    backend.poll();
  });
  assert((await read()).recenter);
  assert(!(await read()).recenter, 'hold left to recenter only once');
  await page.evaluate(() => { pad.connected = false; });
  assert(!(await read()).focus);
  await page.keyboard.press('j');
  await page.keyboard.press('BracketLeft');
  assert.equal((await read()).zoom, .9);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.mouse.move(50, 20);
  await page.mouse.wheel(0, 100);
  await page.waitForFunction(() => cam.read(1 / 60).zoom === 1);
  await page.keyboard.press('o');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('[data-orbit]').disabled);
  assert(!(await read()).orbit);
  await page.setViewportSize({ width: 390, height: 780 });
  await button('open').tap();
  const panel = await page.locator('#camera1835-settings').boundingBox();
  assert(panel.x >= 0 && panel.x + panel.width <= 390 && panel.y + panel.height <= 780);
  await button('off').tap();
  assert.equal(await page.locator('#camera1835').count(), 0);
  assert.equal(await key.getAttribute('data-camera-mode'), 'first');
  await page.keyboard.press('j');
  await page.evaluate(() => setup());
  const restored = await read();
  assert.equal(restored.mode, 'orbit');
  assert.equal(restored.zoom, 1);
  assert.equal(restored.sensitivity, 1.1);
  assert(!restored.orbit);
  assert.deepEqual(errors, []);
  console.log('Walk camera controls OK · keyboard, touch, gamepad, suspension, reduced motion and teardown');
} finally {
  await browser.close();
}
