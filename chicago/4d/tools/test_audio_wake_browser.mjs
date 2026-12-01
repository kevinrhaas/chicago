// T-3922 (the owner, 2026-11-30, iPhone, the 18+ Fort Dearborn jaunt: "if I move to an app and back
// the audio ends … I can click listen and it still does not work"). Real media in a real browser:
// the gesture gate, js/sound.js and the narration player wired as main.js wires them. The page goes
// out of sight mid-voice, its AudioContext is left stuck as iOS leaves it ("interrupted", resume()
// never settling), and one tap on Listen (not the scene, not the Navigator) must bring the voice
// back, audible, on a new context, at the moment it had reached. Playwright's WebKit does not
// reproduce an iPhone's interruption, so the stuck context is made by hand here; the real-device
// check is in the PR (T-3922).
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { narrationScripts, textKey } from '../renderers/web/js/narration.js';
let pw;
try { pw = await import('playwright'); }
catch { pw = await import(path.join(process.env.NODE_PATH, 'playwright/index.mjs')); }
const { chromium } = pw;

const root = fileURLToPath(new URL('../renderers/web/', import.meta.url)).replace(/\/$/, '');
const data = fileURLToPath(new URL('../data/', import.meta.url));
const origin = 'https://chicago.polecat.live';
const jaunt = JSON.parse(await fs.readFile(path.join(data, 'sidecars/1904/jaunts/glessner-household-tour.json'), 'utf8'));
const script = narrationScripts(jaunt).find(s => s.part === 'stop' && s.id === 'john');
const sha = await textKey(script.text);
const index = { version: 1, clips: { [sha]: { text_sha256: sha, file: 'narration/john.wav' } } };

// Twelve seconds of a 220 Hz tone, 16-bit mono 8 kHz: the "voice".
function tone(seconds = 12, rate = 8000) {
  const n = seconds * rate, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 220 * i / rate) * 12000), 44 + i * 2);
  return b;
}

const fixture = `<!doctype html><div id="view" style="width:200px;height:80px;background:#234">scene</div>
<section id="jaunt-panel"><button id="listen">Listen</button></section><script type="module">
import { createGestureGate } from '/js/gesture-gate.js';
import { createSound } from '/js/sound.js';
import { createNarration } from '/js/narration.js';
const jaunt = await (await fetch('/fixture/jaunt.json')).json();
let sound = null;
const levels = { soundMaster: 1, soundMusic: 0, soundAmbience: 0, soundEffects: 0, soundNarration: 1 };
const quiet = () => ({ sync() {}, setSpeechActive() {}, unblock() {}, dispose() {} });
const narration = createNarration({ location: Promise.resolve(new URL('/media/narration/index.json', location.href)),
  speech: () => sound?.speech ?? null,
  wake: () => { gate.unlockAudio(); sound?.sync(); } });
const gate = createGestureGate({ journey: null,
  onGesture: () => { sound = createSound({ audio: () => gate.audio, settings: () => levels, storage: null, recordings: quiet }); },
  onRenew: () => { sound?.sync(); narration.renew(); },
  onWake: () => { sound?.wake(); } });
await narration.prepare(jaunt);
document.getElementById('listen').onclick = () => { void narration.toggle(jaunt, 'stop', 'john'); };
let hidden = false;
Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true });
window.t = { gate, narration, jaunt, contexts: () => gate.state.renewals,
  away() { hidden = true; document.dispatchEvent(new Event('visibilitychange')); },
  back() { hidden = false; document.dispatchEvent(new Event('visibilitychange')); },
  // iOS's stuck context: suspended underneath, reporting "interrupted", its resume() never settling.
  async stick() { const c = gate.audio; await c.suspend(); Object.defineProperty(c, 'state', { get: () => 'interrupted', configurable: true }); c.resume = () => new Promise(() => {}); return c.state; },
  level() { return narration.voice()?.level ?? 0; },
  at() { return narration.position(jaunt, 'stop', 'john')?.t ?? 0; } };
window.ready = true;
</script>`;

const proxyURL = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || process.env.https_proxy || process.env.http_proxy;
const proxyInfo = proxyURL ? new URL(proxyURL) : null;
const proxy = proxyInfo ? { server: proxyInfo.origin, ...(proxyInfo.username ? { username: decodeURIComponent(proxyInfo.username), password: decodeURIComponent(proxyInfo.password) } : {}) } : undefined;
const browser = await chromium.launch({ proxy, ...(process.env.PW_EXECUTABLE ? { executablePath: process.env.PW_EXECUTABLE } : {}), headless: true, args: ['--no-sandbox'] });
try {
  for (const [name, viewport] of [['phone', { width: 390, height: 780 }], ['desktop', { width: 1280, height: 800 }]]) {
    const page = await browser.newPage({ viewport, hasTouch: name === 'phone' }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route(origin + '/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/fixture') return route.fulfill({ contentType: 'text/html', body: fixture });
      if (url.pathname === '/fixture/jaunt.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(jaunt) });
      if (url.pathname === '/media/narration/index.json') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(index) });
      if (url.pathname === '/media/narration/john.wav') {
        // Served in ranges, as the media host serves it, so the voice can be put back where it was.
        const body = tone(), range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '');
        const headers = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
        if (!range) return route.fulfill({ contentType: 'audio/wav', body, headers });
        const from = Number(range[1]), to = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        return route.fulfill({ status: 206, contentType: 'audio/wav', body: body.subarray(from, to + 1),
          headers: { ...headers, 'content-range': `bytes ${from}-${to}/${body.length}` } });
      }
      const file = path.resolve(root, '.' + url.pathname);
      if (!file.startsWith(root + path.sep)) return route.abort();
      try { return route.fulfill({ contentType: 'text/javascript', body: await fs.readFile(file) }); } catch { return route.fulfill({ status: 404, body: 'Missing' }); }
    });
    await page.goto(origin + '/fixture');
    await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
    const tap = sel => (name === 'phone' ? page.tap(sel) : page.click(sel));
    await tap('#view');
    await page.waitForFunction(() => t.gate.audio?.state === 'running', null, { timeout: 10000 });
    await tap('#listen');
    await page.waitForFunction(() => t.level() > 0.02, null, { timeout: 15000 });
    await page.waitForFunction(() => t.at() > 1, null, { timeout: 15000 });
    // Another app: the voice is held where it was.
    const before = await page.evaluate(() => { t.away(); return t.at(); });
    assert.equal(await page.evaluate(() => t.narration.state.held), true, `${name}: out of sight the voice is held`);
    assert.equal(await page.evaluate(() => t.narration.state.playing), `${(await page.evaluate(() => t.jaunt.id))}:stop:john`);
    // Back, with the context stuck as an iPhone leaves it: the voice is silent and says so.
    assert.equal(await page.evaluate(() => t.stick()), 'interrupted');
    await page.evaluate(() => t.back());
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => t.narration.state.sounding), false, `${name}: on a stuck context the voice is not counted as heard`);
    // One tap on Listen: a new context, the voice on it, audible, from where it was.
    await tap('#listen');
    await page.waitForFunction(() => t.narration.state.sounding && t.level() > 0.02, null, { timeout: 15000 });
    const after = await page.evaluate(() => ({ renewals: t.gate.state.renewals, state: t.gate.audio.state, at: t.at(), playing: t.narration.state.playing }));
    assert.equal(after.renewals, 1, `${name}: the tap made one new context`);
    assert.equal(after.state, 'running');
    assert.ok(after.at >= before - 0.5, `${name}: the voice goes on from ${before.toFixed(1)} s (now ${after.at.toFixed(1)} s)`);
    assert.ok(after.playing, `${name}: Listen did not stop the voice it brought back`);
    // And Listen on a voice being heard still stops it.
    await page.waitForTimeout(900);
    await tap('#listen');
    await page.waitForFunction(() => t.narration.state.playing === null, null, { timeout: 5000 });
    assert.deepEqual(errors, [], `${name}: no page errors`);
    console.log(`  ${name}: held at ${before.toFixed(1)} s, back on a new context at ${after.at.toFixed(1)} s`);
    await page.close();
  }
} finally { await browser.close(); }
console.log('AUDIO WAKE BROWSER PASS — out of sight the voice is held; a stuck context is replaced by one Listen tap and the voice goes on, audible, from where it was');
