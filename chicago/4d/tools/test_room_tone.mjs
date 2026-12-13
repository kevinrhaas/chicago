#!/usr/bin/env node
// T-4172 (L16): a room's own sound by its kind (room-tone.js), heard through the recorded-audio
// engine. Pure, no browser:
//   - the three room-tone recordings are CC0, taken in with their evidence, delivered as short
//     mono loops and hosted (tools/audio-host-verification.json);
//   - a clock in a house's rooms and an office, the stove in a kitchen and (October to April) a
//     parlor, the horses in a stable; nothing in a sales room or a loft; none once it burns;
//     every room kind a tone names is a kind of the 1871 rooms library;
//   - the engine plays it while the visitor stands in the room, not muffled by the walls,
//     stops it and lets its buffer go on leaving, and keeps it to its own budget.
//   node tools/test_room_tone.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { roomToneFor, monthOf } from '../renderers/web/js/room-tone.js';
import { createRecordedAudio, ROOM_TONE_BYTES } from '../renderers/web/js/recorded-audio.js';

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const catalog = read('renderers/web/audio/catalog.json');
const kinds = Object.keys(read('interiors/library/rooms-1871.json').kinds);
const hosted = new Set(JSON.stringify(read('tools/audio-host-verification.json')).match(/media\/[0-9a-f]{64}\.mp3/g) ?? []);
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const tones = catalog.assets.filter((a) => a.scene_placement?.mode === 'room-tone');
ok(tones.length === 3, 'three room tones');
for (const a of tones) {
  ok(a.license === 'CC0-1.0' && /freesound\.org/.test(a.source_url), `${a.id}: CC0, from its page`);
  const ev = read(a.evidence);
  ok(ev.license === 'CC0-1.0' && ev.file_sha256 === a.original_integrity.sha256, `${a.id}: evidence matches the original`);
  const bytes = fs.readFileSync(new URL(`../renderers/web/audio/${a.url}`, import.meta.url));
  ok(crypto.createHash('sha256').update(bytes).digest('hex') === a.delivery.sha256, `${a.id}: delivery as catalogued`);
  ok(a.loop === true && a.duration_s <= 11, `${a.id}: a short loop (${a.duration_s.toFixed(1)} s)`);
  ok(hosted.has(`media/${a.delivery.sha256}.mp3`), `${a.id}: hosted and verified`);
  for (const k of [...(a.scene_placement.rooms ?? []), ...(a.scene_placement.cold_rooms ?? [])]) ok(kinds.includes(k), `${a.id}: ${k} is a room kind of 1871`);
  ok(fs.readFileSync(new URL('../docs/LIBERTIES.md', import.meta.url), 'utf8').includes('L-1871-room-tone-4172'), 'the liberty is recorded');
}

// ---- which ---------------------------------------------------------------------------------
const at = (kind, month = 7, fire = null) => roomToneFor(catalog, '1871', { kind, fire }, month)?.id ?? null;
ok(at('parlor') === 'room-clock-1871', 'a parlor in July: the clock');
ok(at('parlor', 1) === 'room-stove-1871', 'a parlor in January: the stove');
ok(at('sitting_room', 11) === 'room-stove-1871', 'a sitting room in November: the stove');
ok(at('chamber', 1) === 'room-clock-1871', 'a chamber in January: the clock (no stove there)');
ok(at('kitchen') === 'room-stove-1871' && at('kitchen', 1) === 'room-stove-1871', 'a kitchen: the stove, all year');
ok(at('office') === 'room-clock-1871' && at('counting_room') === 'room-clock-1871', 'an office: the clock');
ok(at('stable_floor') === 'room-stable-1871' && at('tack_room') === 'room-stable-1871', 'a stable: the horses');
for (const k of ['sales_room', 'loft', 'warehouse_floor', 'basement_store', 'work_floor']) ok(at(k) === null, `${k}: the muffled street alone`);
ok(at('parlor', 7, { phase: 'burning' }) === null && at('kitchen', 7, { phase: 'burnt' }) === null, 'none once the room burns');
ok(at('parlor', 7, { phase: 'before' }) === 'room-clock-1871', 'before the fire comes, still the clock');
ok(roomToneFor(catalog, '1904', { kind: 'parlor' }, 7) === null, 'only the 1871 rooms');
ok(roomToneFor(catalog, '1871', null, 7) === null, 'out of doors, none');
ok(monthOf('1871-10-08') === 10 && monthOf(null) === null, 'the month of a date');

// ---- the engine ----------------------------------------------------------------------------
const flush = () => new Promise((r) => setTimeout(r, 0));
function audioContext() {
  const sources = [], gains = [], filters = [];
  const param = () => ({ value: 0, events: [], setTargetAtTime(v) { this.value = v; this.events.push(v); }, setValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const node = () => ({ connect(x) { this.target = x; }, disconnect() { this.disconnected = true; } });
  return { currentTime: 0, listener: {}, sources, gains, filters,
    createGain() { const g = { ...node(), gain: param() }; gains.push(g); return g; },
    createPanner() { return { ...node(), positionX: param(), positionY: param(), positionZ: param() }; },
    createBiquadFilter() { const f = { ...node(), frequency: param(), Q: param(), type: '' }; filters.push(f); return f; },
    createBufferSource() { const s = { ...node(), start() { this.started = true; }, stop(t) { this.stopAt = t; }, end() { this.onended?.(); } }; sources.push(s); return s; },
    decodeAudioData: async () => ({ duration: 8, sampleRate: 48000, length: 8 * 48000, numberOfChannels: 1 }) };
}
const env = { camera: { position: { x: 0, y: 1.6, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 } }, terrain: { isWater: () => false, surfaceHeight: () => 0 },
  season: 'summer', time: { date: '1871-07-04' }, room: null };
// the walls: indoors, everything outside is muffled to 0.2 / 480 Hz
const walls = { tick() {}, state: {}, heard() { return { gain: 0.2, hz: 480 }; }, room() { return { gain: 0.2, hz: 480 }; } };
const ctx = audioContext(), fetched = [];
const engine = createRecordedAudio({ ctx, ambience: {}, music: { gain: { setTargetAtTime() {} } }, environment: () => env, walls,
  fetcher: async (url) => { fetched.push(String(url)); return { ok: true, json: async () => catalog, arrayBuffer: async () => new ArrayBuffer(8) }; } });
engine.sync({ active: true, ambienceOn: true, musicOn: false, year: '1871' }); await flush(); engine.update(); await flush();
ok(!engine.state.voices.some((v) => /^room-/.test(v)), 'out of doors: no room tone');
env.room = { building: 'b1', id: 'r1', kind: 'parlor', fire: null };
engine.update(); await flush(); engine.update(); await flush();
ok(engine.state.voices.includes('room-clock-1871'), 'in the parlor: the clock plays');
ok(fetched.some((u) => /room-clock-1871/.test(u)), 'its loop fetched');
const src = ctx.sources.at(-1);
ok(src.loop === true, 'looped');
const gain = ctx.gains.find((g) => src.target === g || src.target?.target === g);
ok(Math.abs(gain.gain.value - 0.09) < 1e-9, `at its own level, not through the walls (${gain.gain.value})`);
env.room = { ...env.room, kind: 'kitchen' };
engine.update(); await flush(); engine.update(); await flush();
ok(engine.state.voices.includes('room-stove-1871') && !engine.state.voices.includes('room-clock-1871'), 'into the kitchen: the stove, the clock stopped');
env.room = null;
engine.update(); await flush();
ok(!engine.state.voices.some((v) => /^room-/.test(v)), 'out again: none');
const roomBytes = engine.state.decodedBytes;
ok(roomBytes <= 14 * 1024 * 1024 + ROOM_TONE_BYTES, 'within the budgets');
engine.dispose();
console.log(`test_room_tone: ${n} checks, PASS`);
