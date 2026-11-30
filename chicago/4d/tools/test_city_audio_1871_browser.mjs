// T-3865: 1871 heard in a real browser, independent of the costly 3D boot: the five new recordings
// decode in Chromium, the fire, crowd, bell and gale voices start on the fire night by a building
// alight, each 1871 roam streams its own bed, and the burnt district smoulders. Both widths.
// PW_EXECUTABLE=/path/to/chrome node tools/test_city_audio_1871_browser.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../renderers/web');
let pw; try { pw = await import('playwright'); } catch { pw = await import(path.join(process.env.NODE_PATH, 'playwright/index.mjs')); }
const fixture = `<!doctype html><button id="on">Enable audio</button><script type="module">
import {createSound} from '/js/sound.js';
let ctx; window.levels = { soundMaster: 0, soundAmbience: 1, soundMusic: .4, soundEffects: 1 };
window.roam = { kind: 'fire', at: '1871-10-09T01:00' };
const src = (d) => ({ x: d, y: 6, z: 0, heat: 1, area: 300, d });
window.city = { fire: { minute: 1500, sources: [src(10), src(30)], far: 1, nearest: 10, smoulder: [] }, heaps: [], ruins: false,
  crowd: { people: 9, runners: 3, frontM: 10, minute: 1500 } };
window.sound = createSound({ audio: () => ctx, settings: () => levels, scene: () => '1871', roam: () => roam,
  environment: () => ({ season: 'fall', time: { date: '1871-10-09' }, camera: { position: { x: 0, y: 2, z: 0 } }, terrain: { loaded: false },
    groundAt: () => 3, city1871: city }) });
document.getElementById('on').onclick = () => { ctx ??= new AudioContext(); ctx.resume(); levels.soundMaster = 1; sound.sync(); };
</script>`;
const types = { '.js': 'text/javascript', '.json': 'application/json', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/fixture') { res.setHeader('Content-Type', 'text/html'); res.end(fixture); return; }
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    const data = await fs.readFile(file);
    res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream');
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
    if (m) { const a = +m[1], b = m[2] ? Math.min(+m[2], data.length - 1) : data.length - 1;
      res.writeHead(206, { 'Content-Range': `bytes ${a}-${b}/${data.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1 }); res.end(data.subarray(a, b + 1)); }
    else { res.setHeader('Content-Length', data.length); res.end(data); }
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, headless: true,
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 780 : 800 } }), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '/fixture'); await page.waitForFunction(() => !!window.sound);
    await page.click('#on');
    const voices = () => page.evaluate(() => sound.state.recorded?.city?.voices ?? []);
    await page.waitForFunction(() => ['fire-roar', 'fire-crackle', 'fire-crowd', 'open-wind'].every((v) => sound.state.recorded?.city?.voices.includes(v)), null, { timeout: 30000 });
    await page.waitForFunction(() => sound.state.recorded?.score === 'score-fire-2-inferno', null, { timeout: 30000 });
    await page.waitForFunction(() => sound.state.recorded?.city?.voices.includes('struck-bell'), null, { timeout: 15000 });
    const s = await page.evaluate(() => sound.state.recorded);
    assert.deepEqual(s.city.errors, [], 'every city recording decoded');
    assert(s.city.decodedBytes > 0 && s.city.decodedBytes <= 16 * 1024 * 1024);
    // Early on the fire night: the rising cue.
    await page.evaluate(() => { roam = { kind: 'fire', at: '1871-10-08T21:40' }; });
    await page.waitForFunction(() => sound.state.recorded?.score === 'score-fire-1-rising', null, { timeout: 15000 });
    // The burnt district: smoulder, wind, sightseers; the ruins bed.
    await page.evaluate(() => { roam = { kind: 'ruins', at: '1871-10-11T10:00' };
      city = { fire: { minute: 4920, sources: [], far: 0, nearest: Infinity, smoulder: [{ x: 6, y: 4, z: 0, glow: .8, d: 6 }] }, heaps: [], ruins: true,
        crowd: { people: 6, runners: 0, frontM: Infinity, minute: null } }; });
    await page.waitForFunction(() => ['smoulder', 'open-wind', 'crowd-talk'].every((v) => sound.state.recorded?.city?.voices.includes(v))
      && !sound.state.recorded.city.voices.includes('fire-roar'), null, { timeout: 15000 });
    await page.waitForFunction(() => sound.state.recorded?.score === 'score-fire-3-ruins', null, { timeout: 15000 });
    // The city before the fire: talk only, and the city bed.
    await page.evaluate(() => { roam = { kind: 'city', at: null };
      city = { fire: null, heaps: [], ruins: false, crowd: { people: 6, runners: 0, frontM: Infinity, minute: null } }; });
    await page.waitForFunction(() => sound.state.recorded?.score === 'score-bed-1871-city'
      && JSON.stringify(sound.state.recorded.city.voices) === '["crowd-talk"]', null, { timeout: 15000 });
    assert.deepEqual(errors, []);
    console.log(`CITY AUDIO 1871 BROWSER PASS — ${width}px: fire, crowd, bell and gale decode and sound on the fire night; ruins smoulder; each roam's bed streams; no page errors (${(await voices()).join(', ')})`);
    await page.close();
  }
} finally { await browser.close(); await new Promise((r) => server.close(r)); }
