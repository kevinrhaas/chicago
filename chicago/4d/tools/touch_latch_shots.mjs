#!/usr/bin/env node
// T-3899: the phone's stick at 390x780 in a real browser, with real touches, when the
// browser swallows the thumb's pointer end (the iPhone latch Kevin hit, 2026-11-30).
// A diagnostic with pictures, not a gate step; tools/test_touch_release.mjs is the gate.
//
//   node tools/touch_latch_shots.mjs <out-dir> [--module <path-to-touch.js>] [--label before|after]
//
// The page is the real stick markup (index.html #touch-layer) and walk.css over a plain
// backdrop, run by the real touch backend. Touches go in through CDP, as a finger's do.
// "Swallowed" means a listener that runs before every other one stops the pointerup,
// pointercancel and lostpointercapture from reaching anything on the page — what a lost lift looks like from
// inside it. Two scenes, each pictured after the thumb has gone:
//   A  the pointer end is swallowed, the touch end still arrives;
//   B  everything about the lift is swallowed, then the visitor touches the stick again.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const argv = process.argv.slice(2);
const flag = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const out = path.resolve(argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--')) ?? '/tmp/touch-latch');
const label = flag('--label') ?? 'after';
const web = path.resolve(new URL('../renderers/web', import.meta.url).pathname);
const moduleFile = path.resolve(flag('--module') ?? path.join(web, 'js/controls/touch.js'));
fs.mkdirSync(out, { recursive: true });

const index = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const layer = index.match(/<div id="touch-layer"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/)[0];
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/') {
    res.setHeader('Content-Type', 'text/html');
    res.end(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
      <link rel="stylesheet" href="/css/walk.css">
      <style>#view{background:linear-gradient(#5d7f9e 0 45%,#8a8170 45% 100%)}
      #readout{position:fixed;top:14px;left:14px;right:14px;padding:10px 14px;border-radius:12px;
      font:600 15px/1.35 ui-monospace,Menlo,monospace;color:#e8f3ec;background:rgba(10,20,34,.82);z-index:9}
      #readout b{color:#ffcf6e}</style></head>
      <body><canvas id="view" width="390" height="780"></canvas><div id="readout"></div>${layer}</body></html>`);
    return;
  }
  const file = url.pathname === '/js/controls/touch-under-test.js' ? moduleFile : path.resolve(web, `.${url.pathname}`);
  if (file !== moduleFile && !file.startsWith(`${web}/`)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, bytes) => {
    res.writeHead(err ? 404 : 200, { 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/javascript' });
    res.end(err ? '' : bytes);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE, args: ['--no-sandbox'] });
const results = {};
try {
  for (const scene of ['A', 'B']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Registered before any page script, so it runs first and nothing after it hears the end.
    await page.addInitScript(() => {
      window.__swallow = { pointer: false, touch: false };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        window.addEventListener(t, (e) => { if (window.__swallow.pointer) e.stopImmediatePropagation(); }, { capture: true });
      }
      for (const t of ['touchend', 'touchcancel']) {
        window.addEventListener(t, (e) => { if (window.__swallow.touch) e.stopImmediatePropagation(); }, { capture: true });
      }
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      document.body.classList.add('is-touch');
      // Mirrors .rise-pad's own module path imports; the backend under test is served apart.
      const { createIntent } = await import('/js/controls/intent.js');
      const { createTouchBackend } = await import('/js/controls/touch-under-test.js');
      const intent = window.intent = createIntent();
      const touch = createTouchBackend({ intent, domElement: document.getElementById('view'), ui: {
        layer: document.getElementById('touch-layer'), stick: document.getElementById('stick'),
        knob: document.getElementById('stick-knob') } });
      touch.enable();
      const readout = document.getElementById('readout');
      const draw = () => {
        const walking = intent.forward > 0.01;
        readout.innerHTML = `${document.title}<br>walk <b>${intent.forward.toFixed(2)}</b>${intent.sprint ? ' · <b>running</b>' : ''}`
          + ` — ${walking ? 'still walking, no thumb on the glass' : 'stopped'}`;
        requestAnimationFrame(draw);
      };
      draw();
    });
    const cdp = await context.newCDPSession(page);
    const touchAt = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
    const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const state = () => page.evaluate(() => ({ forward: intent.forward, sprint: intent.sprint,
      stick: document.getElementById('stick').classList.contains('on') }));

    // The thumb goes down and pushes the stick all the way up.
    await touchAt('touchStart', [[100, 600]]);
    for (let y = 590; y >= 520; y -= 10) await touchAt('touchMove', [[100, y]]);
    const pushed = await state();
    await page.evaluate((s) => { window.__swallow.pointer = true; window.__swallow.touch = s === 'B'; }, scene);
    await touchAt('touchEnd', []);
    await page.evaluate(() => { window.__swallow = { pointer: false, touch: false }; });
    await frame();
    const lifted = await state();
    let retouched = null;
    if (scene === 'B') {
      // The visitor puts a thumb back on the stick and lifts it, as one does to stop.
      await touchAt('touchStart', [[110, 620]]);
      await touchAt('touchEnd', []);
      await frame();
      retouched = await state();
    }
    await page.evaluate((t) => { document.title = t; },
      `${label === 'before' ? 'BEFORE' : 'AFTER'} · ${scene === 'A' ? 'thumb lifted, its pointer end lost' : 'end lost, then the stick touched again'}`);
    await page.waitForTimeout(400);   // the stick's fade-out finishes
    await page.screenshot({ path: path.join(out, `${label}-${scene}.png`) });
    results[scene] = { pushed, lifted, retouched, errors };
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify({ label, module: path.relative(process.cwd(), moduleFile), results }, null, 1));
