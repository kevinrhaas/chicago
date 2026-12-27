// Prove watch_stream.mjs end to end without Unreal: a local page streams a moving
// drawing to itself over real WebRTC H.264 and spoils known frames on the way in.
//   node test_watch_stream.mjs [out-dir]
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? fs.mkdtempSync(path.join(os.tmpdir(), 'watch-stream-'));
const html = `<!doctype html><body style="margin:0"><video autoplay muted style="width:100vw;height:100vh"></video><script>
const W = 1280, H = 720, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
const spoil = new URLSearchParams(location.search).get('AutoConnect') && location.pathname.startsWith('/bad');
const track = c.captureStream(0).getVideoTracks()[0]; let n = 0;
setInterval(() => {
  g.fillStyle = '#bcd'; g.fillRect(0, 0, W, H); g.fillStyle = '#675'; g.fillRect(0, 520, W, 200);
  for (let i = 0; i < 24; i++) { const x = ((i * 173 - n * 23) % 2100 + 2100) % 2100 - 300, h = 150 + i * 37 % 220; g.fillStyle = 'hsl(' + i * 47 + ' 30% ' + (35 + i % 5 * 8) + '%)'; g.fillRect(x, 540 - h, 150, h); g.fillStyle = '#111'; g.fillRect(x + 60, 490, 26, 50); }
  if (spoil && n > 90 && n % 45 === 0) { g.fillStyle = '#000'; if (n % 90) g.fillRect(0, 0, W, 96); else g.fillRect(320, 160, 512, 128); }
  n++; track.requestFrame();
}, 33);
(async () => {
  const a = new RTCPeerConnection(), b = new RTCPeerConnection();
  a.onicecandidate = (e) => b.addIceCandidate(e.candidate); b.onicecandidate = (e) => a.addIceCandidate(e.candidate);
  b.ontrack = (e) => { document.querySelector('video').srcObject = new MediaStream([e.track]); };
  const t = a.addTransceiver(track, { direction: 'sendonly' });
  t.setCodecPreferences(RTCRtpSender.getCapabilities('video').codecs.filter((k) => k.mimeType === 'video/H264'));
  await a.setLocalDescription(); await b.setRemoteDescription(a.localDescription); await b.setLocalDescription(); await a.setRemoteDescription(b.localDescription);
  const s = t.sender, p = s.getParameters(); p.encodings[0].maxBitrate = 2e7; p.degradationPreference = 'maintain-resolution'; await s.setParameters(p);
  window.__pcs.push(window.__pcs.splice(window.__pcs.indexOf(b), 1)[0]);
})();
</script>`;
const server = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(html); });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const watch = (name) => new Promise((ok, no) => {
  const dir = path.join(out, name);
  const p = spawn('node', [path.join(here, 'watch_stream.mjs'), '--url', `http://127.0.0.1:${server.address().port}/${name}`, '--out', dir, '--seconds', '12', '--drive', 'still'], { stdio: ['ignore', 'ignore', 'inherit'] });
  p.on('exit', (code) => code ? no(new Error(`${name}: exit ${code}`)) : ok(JSON.parse(fs.readFileSync(path.join(dir, 'summary.json')))));
});
try {
  const good = await watch('good'), bad = await watch('bad');
  console.log('good', good.framesChecked, good.faults, good.codec, '| bad', bad.framesChecked, bad.faults, '| pictures in', out);
  assert.ok(good.framesChecked > 200); assert.equal(good.faultyFrames, 0);
  assert.ok(bad.faults.bars >= 2 && bad.faults.black >= 2, 'both kinds of spoiled frame were caught');
} finally { server.close(); }
console.log('watch_stream: clean stream has no faults, spoiled frames are caught after H.264');
