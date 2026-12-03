/**
 * test_cloud_boot.mjs — the wait for a cloud machine (portal/cloud-boot.js), in a browser.
 *
 *   node tools/test_cloud_boot.mjs [--shots DIR]
 *
 * Serves the launch page in its published shape and runs the launch page's own startCloud
 * (portal/launch-access.js) against a fake starter that walks a machine through Google's statuses
 * and the machine's stages, at 1280x800 and 390x780. Holds: the screen opens at once over the
 * page, every step the starter reports ticks in order, the meter only rises and reaches 100 % only
 * when the machine is ready, the tunnel draws, nothing scrolls sideways, a failure says so on its
 * step and the screen goes, and a starter from before stages still reaches ready. --shots saves
 * pictures at each phase.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HERE, '../renderers/web');
const PORTAL = path.join(WEB, 'portal');
const shotsAt = process.argv.indexOf('--shots');
const SHOTS = shotsAt > 0 ? process.argv[shotsAt + 1] : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const server = createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = rel === '/' ? path.join(PORTAL, 'index.html') : rel.startsWith('/walk/') ? path.join(WEB, rel.slice(6)) : null;
  try { const body = fs.readFileSync(file); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
let ns;
try { ns = await import('playwright'); } catch { ns = await import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.js')); }
const { chromium } = ns.chromium ? ns : ns.default;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });

// In the page: the launch page's startCloud, against a starter that answers from a script of
// statuses, one per poll; `hold` keeps the run paused on a step for a picture.
const RUN = async ({ script, fail, year }) => {
  const access = await import('/walk/portal/launch-access.js');
  window.__seen = [];
  window.__hold = false;
  window.__readyMeter = null;
  let poll = 0;
  const fetchFn = async (url) => {
    const u = String(url);
    if (u.endsWith('/start')) {
      if (fail) return { status: 429, json: async () => ({ ok: false, why: 'busy', message: 'All 1 cloud machine is in use.' }) };
      return { status: 200, json: async () => ({ ok: true, name: 'stream-1904-7f3a', status: 'STARTING', spot: true, gpu: 'l4', zone: 'us-central1-a' }) };
    }
    const s = script[Math.min(poll++, script.length - 1)];
    return { status: 200, json: async () => ({ ok: true, name: 'stream-1904-7f3a', gpu: 'l4', zone: 'us-central1-a', ...s }) };
  };
  const wait = async () => {
    await new Promise((r) => setTimeout(r, 350));
    while (window.__hold) await new Promise((r) => setTimeout(r, 50));
    const pct = document.querySelector('.cboot-pct');
    if (pct) window.__seen.push({ pct: parseInt(pct.textContent, 10), live: document.querySelectorAll('.cboot-steps li[data-state="done"]').length });
  };
  const account = { idToken: async () => 'T' };
  window.__result = await access.startCloud({ year, account, config: { streamStarter: 'https://starter.example' }, fetchFn, wait });
  if (window.__result.ok) {
    window.__readyMeter = {
      text: document.querySelector('.cboot-pct').textContent,
      value: document.querySelector('.cboot [role="progressbar"]').getAttribute('aria-valuenow'),
    };
  }
  return window.__result;
};
const LINK = `https://34-1-2-3.sslip.io/?k=${'ab'.repeat(24)}`;
const FULL = [
  { status: 'PROVISIONING' }, { status: 'PROVISIONING' }, { status: 'STAGING' }, { status: 'RUNNING' }, { status: 'RUNNING', stage: 'boot' },
  { status: 'RUNNING', stage: 'gate' }, { status: 'RUNNING', stage: 'gpu' }, { status: 'RUNNING', stage: 'streamer' },
  { status: 'RUNNING', stage: 'cert' }, { status: 'RUNNING', stage: 'browser' }, { status: 'RUNNING', stage: 'stream' },
  { status: 'RUNNING', stage: 'stream', ready: true, link: LINK },
];
const OLD = [{ status: 'PROVISIONING' }, { status: 'STAGING' }, ...Array(30).fill({ status: 'RUNNING' }), { status: 'RUNNING', ready: true, link: LINK }];

let passed = 0;
const ok = (c, what) => { assert.ok(c, what); passed++; };
try {
  for (const [name, viewport, phone] of [['desktop', { width: 1280, height: 800 }, false], ['phone', { width: 390, height: 780 }, true]]) {
    const ctx = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(base);
    await page.waitForTimeout(400);

    // The whole start-up, with pictures on the way.
    const run = page.evaluate(RUN, { script: FULL, year: '1904' });
    // If a UI assertion fails first, closing the browser must leave that error visible.
    void run.catch(() => {});
    await page.waitForSelector('.cboot', { timeout: 5000 });
    const shot = async (tag, at) => {
      if (at) await page.waitForFunction((n) => document.querySelectorAll('.cboot-steps li[data-state="done"]').length >= n, at, { timeout: 15000 });
      await page.evaluate(() => { window.__hold = true; });
      await page.waitForTimeout(900);
      if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-${tag}.jpg`), quality: 86, type: 'jpeg' });
      const look = await page.evaluate(() => ({
        sideways: document.documentElement.scrollWidth - innerWidth,
        term: (() => { const r = document.querySelector('.cboot-term').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })(),
        lit: (() => { const c = document.querySelector('.cboot-tunnel'); return c.width > 0 && !document.querySelector('.cboot--flat'); })(),
      }));
      ok(look.sideways <= 1, `${name} ${tag}: scrolls sideways by ${look.sideways}px`);
      ok(look.term.left >= 0 && look.term.right <= viewport.width && look.term.top >= 0 && look.term.bottom <= viewport.height, `${name} ${tag}: the terminal leaves the screen ${JSON.stringify(look.term)}`);
      ok(look.lit, `${name} ${tag}: the tunnel did not draw`);
      await page.evaluate(() => { window.__hold = false; });
    };
    await shot('1-reserving', 2);
    await shot('2-booting', 5);
    await shot('3-securing', 8);
    await page.waitForSelector('.cboot.is-ready', { timeout: 20000 });
    await page.waitForTimeout(500);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}-4-ready.jpg`), quality: 86, type: 'jpeg' });
    const r = await run;
    ok(r.ok && r.link === LINK, `${name}: startCloud did not hand back the link`);
    assert.deepEqual(await page.evaluate(() => window.__readyMeter), { text: '100%', value: '100' },
      `${name}: the accessible meter must be complete when startCloud returns`);
    const seen = await page.evaluate(() => window.__seen);
    ok(seen.every((s, i) => i === 0 || (s.pct >= seen[i - 1].pct && s.live >= seen[i - 1].live)), `${name}: the meter or the ticks went backwards ${JSON.stringify(seen)}`);
    ok(seen.every((s) => s.pct < 100), `${name}: the meter said 100 % before ready`);
    const end = await page.evaluate(() => ({ pct: document.querySelector('.cboot-pct').textContent, done: [...document.querySelectorAll('.cboot-steps li')].every((li) => li.dataset.state === 'done'),
      note: document.querySelector('.cboot-steps li:last-child .cboot-note').textContent }));
    ok(end.pct === '100%' && end.done, `${name}: ready, yet ${end.pct} and not every step ticked`);
    ok(/NVIDIA L4/.test(end.note), `${name}: the machine is not named at the end (${end.note})`);
    await page.evaluate(() => document.querySelector('.cboot')?.remove());

    // A starter before stages: booting carries the machine's steps, and ready still ticks all.
    const old = await page.evaluate(RUN, { script: OLD, year: '1871' });
    ok(old.ok, `${name}: an old starter's machine did not reach ready`);
    ok(await page.evaluate(() => document.querySelectorAll('.cboot-steps li[data-state="done"]').length === document.querySelectorAll('.cboot-steps li').length), `${name}: old starter: not every step ticked at ready`);
    await page.evaluate(() => document.querySelector('.cboot')?.remove());

    // A refusal fails its step, then the screen goes and the launch page says why.
    const failing = page.evaluate(RUN, { script: FULL, fail: true, year: '1835' });
    void failing.catch(() => {});
    await page.waitForSelector('.cboot.is-failed', { timeout: 5000 });
    if (SHOTS && !phone) await page.screenshot({ path: path.join(SHOTS, `${name}-5-busy.jpg`), quality: 86, type: 'jpeg' });
    ok(await page.evaluate(() => /FAIL/.test(document.querySelector('.cboot-steps li[data-state="fail"] .cboot-tag')?.textContent || '')), `${name}: the refused step does not say FAIL`);
    const f = await failing;
    ok(!f.ok && f.title === 'Every cloud machine is in use', `${name}: the refusal's words were lost`);
    ok(await page.evaluate(() => !document.querySelector('.cboot')), `${name}: the screen stayed up after a refusal`);
    ok(!errors.length, `${name}: page errors: ${errors.join(' | ')}`);
    console.log(`PASS cloud start-up screen, ${name}`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
console.log(`PASS cloud start-up screen: ${passed} checks (steps in order, meter only rises, ready at 100 %, old starter, refusal)`);
