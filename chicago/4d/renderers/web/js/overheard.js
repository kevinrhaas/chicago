// SPDX-License-Identifier: GPL-3.0-or-later
// T-4806. A fictional voice just off the walk, never assigned to a named person.
import { wallsHeard } from './sound-walls.js';

const gap = 150000, dwell = 1500;
export function nearbyLine(asset, year, env) {
  const p = asset?.scene_placement, eye = env.camera?.position;
  if (p?.mode !== 'overheard' || p.scene !== year || !eye || env.room || env.speechBusy
      || asset.runtime_enabled !== true || !asset.approved_eras?.includes(year)
      || !(p.gain > 0 && p.gain <= .4 && p.max_distance_m > 0 && p.max_distance_m <= 16)) return null;
  const hour = Number(String(env.time?.hhmm).split(':')[0]);
  if (!(hour >= p.hours?.[0] && hour < p.hours?.[1])) return null;
  const a = env.anchors?.find(a => a.id === p.anchor);
  if (!a) return null;
  // Three metres along the view, two to the right. The anchor is the visitor's
  // starting position. Its height above terrain must not follow a flying listener.
  const yaw = a.yaw_deg * Math.PI / 180;
  const x = a.local_e + 3*Math.sin(yaw) + 2*Math.cos(yaw);
  const z = -a.local_n - 3*Math.cos(yaw) + 2*Math.sin(yaw);
  if (!(Math.hypot(x-eye.x, z-eye.z) < p.max_distance_m)) return null;
  const ground = env.groundAt?.(x, -z);
  if (!Number.isFinite(ground)) return null;
  const y = ground + 1.6, d = Math.hypot(x-eye.x, y-eye.y, z-eye.z);
  if (!(d < p.max_distance_m)) return null;
  return { at: { x, y, z }, gain: p.gain * (1 - d/p.max_distance_m)**2 };
}

export function createOverheard({ ctx, output, catalog, fetcher, base, decodeAudio, now, walls, onError }) {
  let rows, current, controller, buffer, loading = false, voice, since;
  const next = new Map();
  function release(v) {
    if (v !== voice) return;
    voice = null;
    for (const node of [v.source, v.filter, v.level, v.pan]) node.disconnect();
  }
  function reset() {
    controller?.abort();
    controller = current = buffer = null;
    if (voice) {
      voice.source.onended = null;
      voice.source.stop();
      release(voice);
    }
  }
  async function load(a) {
    const abort = controller = new AbortController();
    loading = true;
    try {
      if (!(a.delivery.bytes > 0 && a.delivery.bytes < 96000)) throw Error('size limit');
      const res = await fetcher(new URL(a.url, base), { signal: abort.signal });
      if (!res.ok) throw Error('HTTP '+res.status);
      const bytes = await res.arrayBuffer();
      if (abort.signal.aborted) return;
      if (bytes.byteLength !== a.delivery.bytes) throw Error('wrong byte count');
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== a.delivery.sha256) throw Error('wrong hash');
      if (abort.signal.aborted) return;
      const b = await decodeAudio(bytes);
      if (abort.signal.aborted) return;
      if (b.numberOfChannels !== 1 || b.sampleRate !== 48000 || !(b.duration > 0 && b.duration <= 5)
          || b.length * 4 > 960000) throw Error('decode budget');
      buffer = b; // Only the next visible, eligible tick may start playback.
    } catch (e) {
      if (!abort.signal.aborted) {
        next.set(a.id, now() + gap);
        onError(a.id + ': ' + e.message);
      }
    } finally {
      // An interrupted decode keeps its reservation until it settles.
      loading = false;
    }
  }
  function sync(enabled, year, env) {
    if (!enabled) return reset();
    rows ??= catalog().assets.filter(a => a.scene_placement?.mode === 'overheard');
    const a = rows.find(a => a.scene_placement.scene === year);
    const cue = nearbyLine(a, year, env);
    if (!cue) return reset();
    if (a !== current) { reset(); current = a; since = now(); }
    if (!voice && (now() < next.get(a.id) || now()-since < dwell || loading)) return;
    if (!buffer) { void load(a); return; }
    const wall = wallsHeard(walls, cue.at);
    if (!voice) {
      const source = ctx.createBufferSource(), pan = ctx.createPanner();
      const filter = ctx.createBiquadFilter(), level = ctx.createGain();
      source.buffer = buffer;
      pan.panningModel = 'equalpower';
      pan.rolloffFactor = 0;
      for (const axis of ['x','y','z']) pan['position'+axis.toUpperCase()].value = cue.at[axis];
      filter.type = 'lowpass';
      filter.frequency.value = wall.hz;
      level.gain.value = cue.gain * wall.gain;
      source.connect(filter); filter.connect(level); level.connect(pan); pan.connect(output);
      const v = voice = { source, filter, level, pan };
      source.onended = () => { if (v === voice) { release(v); buffer = null; } };
      next.set(a.id, now()+gap);
      source.start();
    }
    voice.level.gain.setTargetAtTime(cue.gain * wall.gain, ctx.currentTime, .05);
    voice.filter.frequency.setTargetAtTime(wall.hz, ctx.currentTime, .05);
  }
  return { sync, reset, get state() {
    return { voices: voice ? [current.id] : [], decodedBytes: buffer ? buffer.length * 4 : 0, loading: Number(loading) };
  } };
}
