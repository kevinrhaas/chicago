// Watch a local Pixel Streaming page in a separate Chrome and measure what arrives (T-1359).
//
//   node watch_stream.mjs --url http://127.0.0.1:8931 --out <dir> --seconds 30 [--drive walk|turn|still|resize|reconnect|focus|full]
//
// Every decoded frame is read on a worker, before it is drawn, and checked by
// frame_faults.js. Faulty frames are saved as pictures; WebRTC counters are sampled
// each second. `--console "a;b"` sends console commands to a game that allows them.
// `--drive full` walks, turns fast, resizes the page and reconnects. still, resize, reconnect
// and focus (another tab in front and back) never touch the camera.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
const has = (name) => process.argv.includes(`--${name}`);
const url = opt('url', 'http://127.0.0.1:8931');
const out = path.resolve(opt('out', 'stream-watch'));
const seconds = Number(opt('seconds', 30));
const drive = opt('drive', 'walk');
const burst = Number(opt('burst', 0));       // save this many consecutive frames, faulty or not
const burstAt = Number(opt('burst-at', 5));  // … starting this many seconds in
const maxSaved = Number(opt('max-saved', 40));
fs.mkdirSync(out, { recursive: true });

const detector = fs.readFileSync(path.join(here, 'frame_faults.js'), 'utf8').replace(/^export /gm, '');
const worker = `${detector}
let judge = null, n = 0, saved = 0, burstLeft = 0, y = null, held = null, maxSaved = 0;
const log = [];
async function picture(frame, id, kind) {
  const c = new OffscreenCanvas(frame.displayWidth, frame.displayHeight); c.getContext('2d').drawImage(frame, 0, 0);
  const blob = await c.convertToBlob({ type: 'image/png' });
  postMessage({ picture: await blob.arrayBuffer(), id, kind });
}
// The judge answers for the frame before, so that frame is held until then.
async function settle(verdict) {
  if (!held) return;
  const { frame, row, burst } = held;
  if (verdict) {
    log.push([...row, verdict]);
    if (burst) await picture(frame, row[0], 'burst' + (verdict.fault ? '-' + verdict.fault : ''));
    else if (verdict.fault && saved < maxSaved) { saved++; await picture(frame, row[0], verdict.fault); }
  }
  frame.close(); held = null;
}
onmessage = async (e) => {
  if (e.data.burst) { burstLeft = e.data.burst; return; }
  if (e.data.flush) { postMessage({ log: log.splice(0) }); return; }
  const reader = e.data.readable.getReader(); maxSaved = e.data.maxSaved;
  for (;;) {
    const { value: frame, done } = await reader.read();
    if (done) break;
    const { width: w, height: h } = frame.visibleRect, id = n++;
    try {
      const size = frame.allocationSize();
      if (!y || y.length !== size) y = new Uint8Array(size);
      const layout = await frame.copyTo(y);
      if (!judge || judge.width !== w || judge.height !== h) { await settle(judge?.finish()); judge = new FrameJudge(w, h); }
      await settle(judge.push(y.subarray(layout[0].offset), layout[0].stride));
      held = { frame, row: [id, Math.round(performance.now()), frame.timestamp, w, h], burst: burstLeft > 0 };
      if (burstLeft > 0) burstLeft--;
    } catch (err) { postMessage({ error: String(err) }); frame.close(); }
  }
};`;

const browser = await chromium.launch({
  channel: opt('channel', 'chrome'), headless: !has('headed'),
  args: ['--ignore-gpu-blocklist', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.exposeFunction('__savePicture', (name, b64) => fs.writeFileSync(path.join(out, name), Buffer.from(b64, 'base64')));
await page.addInitScript(({ workerSource, maxSaved }) => {
  window.__pcs = []; window.__log = []; window.__werr = []; window.__stats = [];
  const Real = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Real { constructor(...a) {
    super(...a); window.__pcs.push(this);
    // Check from the first frame of every connection.
    this.addEventListener('track', (e) => { if (e.track.kind === 'video') window.__tap(this, e.track); });
  } };
  const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  window.__tap = (pc, track) => {
    const readable = new MediaStreamTrackProcessor({ track: track.clone(), maxBufferSize: 30 }).readable;
    const w = window.__worker = new Worker(URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' })));
    const session = pc.__session = window.__session = (window.__session ?? -1) + 1;
    w.onmessage = (e) => {
      if (e.data.log) window.__log.push(...e.data.log.map((r) => [session, ...r]));
      else if (e.data.error) window.__werr.push(e.data.error);
      else window.__savePicture(`${e.data.kind}-s${session}-${String(e.data.id).padStart(6, '0')}.png`, b64(e.data.picture));
    };
    w.postMessage({ readable, maxSaved }, [readable]);
  };
  window.__sample = async () => {
    window.__worker?.postMessage({ flush: 1 });
    const pc = window.__pcs.at(-1); if (pc?.__session == null) return;
    const row = { at: Math.round(performance.now()), session: pc.__session, state: pc.connectionState };
    const all = await pc.getStats();
    for (const s of all.values()) {
      if (s.type === 'inbound-rtp' && s.kind === 'video') {
        for (const k of ['framesReceived', 'framesDecoded', 'framesDropped', 'keyFramesDecoded', 'framesPerSecond', 'frameWidth', 'frameHeight', 'packetsReceived', 'packetsLost', 'bytesReceived', 'nackCount', 'pliCount', 'firCount', 'freezeCount', 'totalFreezesDuration', 'jitter', 'jitterBufferDelay', 'jitterBufferEmittedCount', 'totalDecodeTime', 'totalProcessingDelay', 'decoderImplementation', 'powerEfficientDecoder', 'qpSum']) row[k] = s[k];
        row.codec = all.get(s.codecId)?.mimeType; row.fmtp = all.get(s.codecId)?.sdpFmtpLine;
      }
      if (s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') {
        row.rtt = s.currentRoundTripTime;
        const l = all.get(s.localCandidateId), r = all.get(s.remoteCandidateId);
        row.path = `${l?.candidateType}/${l?.protocol} -> ${r?.candidateType}/${r?.protocol}`;
      }
    }
    window.__stats.push(row);
  };
}, { workerSource: worker, maxSaved });

const events = [];
const t0 = Date.now();
const note = (what) => { events.push([((Date.now() - t0) / 1000).toFixed(1), what]); };
const query = `?AutoConnect=true&AutoPlayVideo=true&StartVideoMuted=true&MatchViewportRes=false&TimeoutIfIdle=false&WaitForStreamer=true&HoveringMouse=${has('hover')}`;
async function connected(patience = 25000) {
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return v && v.videoWidth > 0 && window.__pcs.at(-1)?.connectionState === 'connected';
  }, null, { timeout: patience });
}
// The page gives up looking for a game after a few tries, so load it again until one is there.
for (let tries = 0; ; tries++) {
  try { await page.goto(url + '/' + query); await connected(); break; }
  catch (e) { if (tries >= 24) throw e; }
}
note('connected');
const wait = (ms) => page.waitForTimeout(ms);
const box = async () => (await page.locator('video').boundingBox()) ?? { x: 0, y: 0, width: 1600, height: 900 };
let b = await box(), mx = 0, my = 0, dir = 1;
for (const cmd of opt('console', '').split(';').filter(Boolean)) { await page.evaluate((c) => window.pixelStreaming.emitConsoleCommand(c), cmd); note(`console: ${cmd}`); }
const handsOff = ['still', 'resize', 'reconnect', 'focus'].includes(drive); // the camera stays put
if (!handsOff) await level();
let stop = false;
const sampler = (async () => { while (!stop) { await page.evaluate(() => window.__sample()).catch(() => {}); await page.waitForTimeout(1000); } })();

// Take the mouse, then look straight down (the view stops there) and back up to level.
async function level() {
  b = await box(); mx = b.x + b.width / 2; my = b.y + b.height / 2;
  await page.mouse.click(mx, my); await wait(300);
  my = b.y + b.height * 0.98; await page.mouse.move(mx, b.y + 5); await page.mouse.move(mx, my, { steps: 20 }); await wait(200);
  my -= b.height * Number(opt('level', 0.117)); await page.mouse.move(mx, my, { steps: 5 }); await wait(100);
}
async function turn(ms, stepPx) {          // sweep the view left and right
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (mx + dir * stepPx > b.x + b.width * 0.9 || mx + dir * stepPx < b.x + b.width * 0.1) dir = -dir;
    await page.mouse.move(mx += dir * stepPx, my);
    await wait(8);
  }
}
async function walk(ms, keys = ['w'], stepPx = 4) {
  for (const k of keys) await page.keyboard.down(k);
  await turn(ms, stepPx);
  for (const k of keys) await page.keyboard.up(k);
}
async function reconnect() {
  note('reconnect'); await page.evaluate(() => window.__sample());
  await page.evaluate(() => window.pixelStreaming.reconnect()); await wait(2500); await connected(60000); note('reconnected');
}
// Another tab of this browser comes to the front and leaves again; the desktop is not touched.
let other = null;
async function loseFocus() {
  if (!other) {
    other = await context.newPage();
    await (await context.newCDPSession(page)).send('Emulation.setFocusEmulationEnabled', { enabled: false });
  }
  const say = async (what) => note(`${what}: ${await page.evaluate(() => `${document.visibilityState}, ${document.hasFocus() ? 'focused' : 'not focused'}`)}`);
  await other.bringToFront(); await wait(300); await say('other tab'); await wait(2700);
  await page.bringToFront(); await wait(300); await say('back'); await wait(1700);
}
const deadline = Date.now() + seconds * 1000;
let burstAsked = !burst;
const maybeBurst = () => { if (!burstAsked && Date.now() - t0 > burstAt * 1000) { burstAsked = true; return page.evaluate((k) => window.__worker.postMessage({ burst: k }), burst); } };
let lap = 0;
while (Date.now() < deadline) {
  await maybeBurst();
  const left = Math.max(200, deadline - Date.now());
  if (drive === 'still') await wait(Math.min(1000, left));
  else if (drive === 'resize') { const [w, h] = [[1024, 700], [1900, 1000], [820, 1100], [1600, 900]][lap % 4]; note(`page ${w}x${h}`); await page.setViewportSize({ width: w, height: h }); await wait(1000); }
  else if (drive === 'reconnect') { await wait(3000); await reconnect(); }
  else if (drive === 'focus') await loseFocus();
  else if (drive === 'turn') await turn(Math.min(2000, left), 40);
  else if (drive === 'walk') await walk(Math.min(2000, left), [['w'], ['w', 'd'], ['s'], ['a', 's']][lap % 4], 6);
  else {
    const step = lap % 6;
    if (step === 0) { note('walk'); await walk(12000, ['w'], 4); }
    else if (step === 1) { note('fast turn'); await turn(8000, 60); }
    else if (step === 2) { note('walk back and sideways'); await walk(8000, ['s', 'a'], 8); }
    else if (step === 3) {
      for (const [w, h] of [[1024, 700], [1900, 1000], [820, 1100], [1600, 900]]) { note(`page ${w}x${h}`); await page.setViewportSize({ width: w, height: h }); await wait(400); await level(); await turn(1200, 30); }
    } else if (step === 4) { note('run and turn'); await walk(8000, ['Shift', 'w'], 40); }
    else {
      await reconnect();
      await level();
    }
  }
  lap++;
}
await wait(300);
await page.evaluate(() => window.__sample()); await wait(500);
stop = true; await sampler;
await page.screenshot({ path: path.join(out, 'page.png') });
const got = await page.evaluate(() => ({ log: window.__log, stats: window.__stats, workerErrors: window.__werr, agent: navigator.userAgent }));
const chromeVersion = browser.version();
await browser.close();

// Summary
const rows = got.log, faults = {};
for (const r of rows) if (r[6].fault) faults[r[6].fault] = (faults[r[6].fault] ?? 0) + 1;
const faulty = rows.filter((r) => r[6].fault).length;
const bySession = Object.values(Object.groupBy(got.stats.filter((s) => s.framesDecoded != null), (s) => s.session));
const sum = (k) => bySession.reduce((a, s) => a + (s.at(-1)[k] ?? 0), 0);
const fps = got.stats.map((s) => s.framesPerSecond).filter((v) => v != null).sort((a, z) => a - z);
const at = (arr, q) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * q))] : null;
const span = bySession.reduce((a, s) => a + (s.at(-1).at - s[0].at) / 1000, 0);
const bytes = bySession.reduce((a, s) => a + s.at(-1).bytesReceived - s[0].bytesReceived, 0);
const rtts = got.stats.map((s) => s.rtt).filter((v) => v != null).sort((a, z) => a - z);
const last = got.stats.filter((s) => s.codec).at(-1) ?? {};
const summary = {
  url, drive, chrome: chromeVersion, seconds: +((Date.now() - t0) / 1000).toFixed(1), sessions: bySession.length,
  framesChecked: rows.length, faultyFrames: faulty, faultyPercent: rows.length ? +(100 * faulty / rows.length).toFixed(3) : null, faults,
  letterbox: [...new Set(rows.map((r) => JSON.stringify(r[6].letterbox ?? null)))].slice(0, 6).map((s) => JSON.parse(s)),
  sizes: [...new Set(rows.map((r) => `${r[4]}x${r[5]}`))],
  fps: { median: at(fps, 0.5), p5: at(fps, 0.05), min: fps[0] ?? null },
  decoded: sum('framesDecoded'), dropped: sum('framesDropped'), keyFrames: sum('keyFramesDecoded'),
  packets: sum('packetsReceived'), packetsLost: sum('packetsLost'), nack: sum('nackCount'), pli: sum('pliCount'),
  freezes: sum('freezeCount'), freezeSeconds: +sum('totalFreezesDuration').toFixed(2),
  mbps: span ? +(bytes * 8 / span / 1e6).toFixed(2) : null,
  rttMs: { median: at(rtts, 0.5) * 1000, p95: at(rtts, 0.95) * 1000 },
  jitterBufferMs: +(1000 * sum('jitterBufferDelay') / Math.max(1, sum('jitterBufferEmittedCount'))).toFixed(2),
  receiveToDecodedMs: +(1000 * sum('totalProcessingDelay') / Math.max(1, sum('framesDecoded'))).toFixed(2),
  codec: last.codec, fmtp: last.fmtp, decoder: last.decoderImplementation, path: last.path,
  events, workerErrors: got.workerErrors.slice(0, 5), pageErrors: errors.slice(0, 5),
};
fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 1));
fs.writeFileSync(path.join(out, 'frames.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n'));
fs.writeFileSync(path.join(out, 'stats.jsonl'), got.stats.map((r) => JSON.stringify(r)).join('\n'));
console.log(JSON.stringify(summary, null, 1));
