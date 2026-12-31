// SPDX-License-Identifier: GPL-3.0-or-later
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createOverheard, nearbyLine } from '../renderers/web/js/overheard.js';

const read = file => readFileSync(new URL('../'+file, import.meta.url));
const data = file => JSON.parse(read(file));
const catalog = data('renderers/web/audio/catalog.json');
const lines = catalog.assets.filter(a => a.scene_placement?.mode === 'overheard');
const bytes = a => read('renderers/web/audio/'+a.url);
const sha = b => createHash('sha256').update(b).digest('hex');
function environment(a) {
  const p = a.scene_placement, scene = data('data/scenes/'+p.scene+'.json');
  const anchor = scene.anchors.find(v => v.id === p.anchor);
  assert(scene.roam_starts.ids.includes(anchor.id));
  return { anchors: scene.anchors, camera: { position: { x: anchor.local_e, y: 1.6, z: -anchor.local_n } },
    time: { hhmm: '12:00' }, groundAt: () => 0 };
}
test('one licensed fictional line at a reachable free-roam start in each scene', () => {
  assert.deepEqual(lines.map(a => a.scene_placement.scene).sort(), ['1812','1835','1871','1893','1904','1933']);
  for (const a of lines) {
    const year = a.scene_placement.scene, env = environment(a), proof = data(a.evidence);
    assert.equal(sha(read(a.original)), proof.file_sha256);
    assert.equal(sha(bytes(a)), a.delivery.sha256);
    assert.equal(proof.license, a.license);
    assert(a.placement_note.includes(proof.script));
    assert.equal(proof.settings.reference_wav_path, null);
    const cue = nearbyLine(a, year, env);
    assert(cue.gain > 0);
    for (const override of [{ room: {} }, { speechBusy: true }, { time: { hhmm: '23:59' } }, { anchors: [] }])
      assert.equal(nearbyLine(a, year, { ...env, ...override }), null);
    assert.equal(nearbyLine(a, '1893_downtown', env), null);
    assert.equal(nearbyLine({ ...a, runtime_enabled: false }, year, env), null);
    env.camera.position.y += 8;
    assert(nearbyLine(a, year, env).gain < cue.gain);
    env.camera.position.y += 10;
    assert.equal(nearbyLine(a, year, env), null);
  }
});
const settle = async engine => {
  for (let i=0; i<100 && engine.state.loading; i++) await new Promise(r => setTimeout(r, 2));
  assert.equal(engine.state.loading, 0);
};
function rig({ decode, corrupt = false } = {}) {
  let now = 0, requests = 0, starts = 0, stops = 0;
  const a = lines[0], env = environment(a), errors = [];
  const node = () => ({ connect() {}, disconnect() {} });
  const param = () => ({ setTargetAtTime() {} });
  const ctx = { currentTime: 0, createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param() }),
    createPanner: () => ({ ...node(), positionX: {}, positionY: {}, positionZ: {} }),
    createBufferSource: () => ({ ...node(), start() { starts++; }, stop() { stops++; } }) };
  const engine = createOverheard({ ctx, output: {}, catalog: () => catalog, now: () => now,
    onError: e => errors.push(e), base: 'https://example.org/',
    fetcher: async () => { requests++; const body = Uint8Array.from(bytes(a)); if (corrupt) body[1] ^= 1;
      return { ok: true, arrayBuffer: async () => body.buffer }; },
    decodeAudio: decode ?? (async () => ({ length: 48000, sampleRate: 48000, numberOfChannels: 1, duration: 1 })) });
  const tick = (ms, enabled=true) => { now += ms; engine.sync(enabled, '1812', env); };
  return { engine, tick, errors, counts: () => [requests, starts, stops] };
}
test('dwell, single play, mute and cooldown', async () => {
  const { engine, tick, counts } = rig();
  tick(0,false); tick(0); tick(1499); assert.deepEqual(counts(), [0,0,0]);
  tick(1); await settle(engine); assert.deepEqual(counts(), [1,0,0]);
  tick(0); tick(250); assert.deepEqual(counts(), [1,1,0]);
  tick(0,false); tick(5); tick(3000); assert.deepEqual(counts(), [1,1,1]);
  assert.equal(engine.state.decodedBytes, 0);
});
test('a late decode after mute is discarded, and bad deliveries stay silent', async () => {
  let started, resolve;
  const pending = new Promise(r => { started = r; });
  const r = rig({ decode: () => new Promise(done => { resolve = done; started(); }) });
  r.tick(0); r.tick(2000); await pending;
  r.tick(0,false); r.tick(1); r.tick(2000); assert.deepEqual(r.counts(), [1,0,0]);
  resolve({ length: 48000, sampleRate: 48000, numberOfChannels: 1, duration: 1 });
  await settle(r.engine); assert.equal(r.engine.state.decodedBytes,0);
  for (const opts of [{ corrupt: true }, { decode: async () => ({ duration: 12, numberOfChannels: 2 }) }]) {
    const bad = rig(opts); bad.tick(0); bad.tick(2000); await settle(bad.engine); bad.tick(2000);
    assert.deepEqual(bad.counts(), [1,0,0]); assert.equal(bad.errors.length, 1);
  }
});
