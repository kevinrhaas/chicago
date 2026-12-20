// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * city-audio.js — 1871's city and the Great Fire, heard (T-3865).
 *
 * The owner, 2026-11-29: "How are we on audio for the great fire and 1871 I would think we would
 * have a lot of distance based ambiance, like the sound of fire lots of background street talk and
 * horses noise, the sounds of the activity ... we should have the same in 1871 pre and during the
 * fire". The teams' hoofs, harness and wheels are the transport layer's (transport-audio.js, now
 * bound to 1871's thirteen wagons too); this is the rest, every sound owned by something the scene
 * draws (docs/AUDIO.md, activity contract):
 *
 *   the fire     a roar from the buildings alight round the listener (city-fire.js `heard`), louder
 *                the more of the city burns and the nearer it is, its top falling away with
 *                distance; and the crackle of the nearest one, within a few tens of metres. Both
 *                follow the fire clock, since the buildings alight are the clock's.
 *   the crowd    talk from the people the scene draws about the listener (the near figures and the
 *                crowd layer's), and on the fire night shouting and screaming near the front fading
 *                to near silence away from it, as the accounts have it ("A mob of men and women,
 *                all screaming and shouting" near it, Andreas vol. 2 p. 736; "Very little was said
 *                by anyone" on the North Side, p. 746; docs/RESEARCH/fire-night-scenes-3814).
 *   the ruins    after the fire, the burnt district (the post-fire roam): the crackle, quieter and dulled,
 *                of the ruins still smouldering and the coal heaps alight; sightseers' and salvage
 *                crews' talk from the figures drawn there; and wind over the open ground, nothing
 *                left standing to rustle. The fire night's gale is the same wind, stronger.
 *   the falls    T-3891: each roof, wall and chimney that comes down near the listener, once, where it
 *                fell (city-fire.js `heard().falls`, drawn by fire-collapse.js): a fire whoosh as a roof
 *                goes in, a timber crash for frame walls, a masonry crash for stone and brick and a
 *                shorter one for a chimney; nearer is louder and brighter, and only a few at a time.
 *   the engines  T-4121: the 1871 trains' locomotives (trains-1871.js `heard()`): each exhaust beat as its
 *                smoke is thrown up, harder as the engine works; the cylinder cocks' jets while it starts
 *                away; a whistle as an engine that has stood starts off; and the safety valves blowing on a
 *                standing engine while they lift. Each beat is placed a moment after it is drawn, the same
 *                for every beat, so the rhythm holds though the scene is read four times a second.
 *   the ball     T-4175: the White Stockings' games (main.js ballGameRunner `heard()`): the crack of the bat at
 *                a hit, the ball into a fielder's bare hands, the umpire calling a man out, and the crowd's
 *                cheer at a home hit or run, each once where it happened, late by the time sound takes to come.
 *   the bell     the Court House bell, struck from the tower from Schaffer's alarm at 9:28 until he
 *                and Denene were driven out at half past one (Andreas pp. 711-712, 724-725), heard
 *                across the city, its top falling away with distance.
 *
 * Recordings are catalogued proxies (assets/audio/intake.json): a layered house-fire roar, a
 * campfire's crackle, an outdoor walla, a panicking crowd and one struck church bell. Liberty
 * L-city-audio-1871-3865: the levels, reaches, the bell's striking pattern and its height are
 * reconstructed listening choices, not measurements.
 */
import { wallsHeard } from './sound-walls.js';
export const CITY_AUDIO_LIMITS = Object.freeze({ sampleRate: 48000, sourceSeconds: 24, decodedBytes: 20 * 1024 * 1024,
  loops: 8, bellVoices: 3, fallVoices: 4, fallLateMs: 1500, engineVoices: 8, engineLateMs: 600, engineDelayS: 0.3, whistleVoices: 2,
  ballVoices: 4, ballLateMs: 900, soundM_S: 343 });
/** T-3891: what each kind of fall (fire-collapse.js) is heard as. */
export const FALL_MODES = Object.freeze({ whoosh: 'collapse-whoosh', frame: 'collapse-frame', masonry: 'collapse-masonry', chimney: 'collapse-chimney' });
/** T-4121: what each engine sound (trains-1871.js `heard().sounds`) is heard as; the valves are a loop. */
export const ENGINE_MODES = Object.freeze({ chuff: 'engine-chuff', cock: 'engine-cock', whistle: 'engine-whistle' });
/** T-4171: the big fire under the roar, the fire department's steamers (their pumps at work and
 *  their whistles), and the shovels of the men at work in the ruins. */
export const T4171_MODES = Object.freeze(['fire-timber', 'steamer-pump', 'steamer-whistle', 'salvage-shovel']);
/** T-4175: what each sound of a ball game (main.js ballGameRunner `heard().sounds`) is heard as. */
export const BALL_MODES = Object.freeze({ bat: 'ball-bat', catch: 'ball-catch', call: 'ball-call', cheer: 'ball-cheer', bounce: 'ball-bounce', bat_down: 'ball-bat-down' });
export const CITY_MODES = Object.freeze(['fire-roar', 'fire-crackle', 'crowd-talk', 'fire-crowd', 'struck-bell', 'open-wind', ...Object.values(FALL_MODES),
  ...Object.values(ENGINE_MODES), 'engine-valve', ...T4171_MODES, ...Object.values(BALL_MODES)]);
const finite = Number.isFinite;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const point = (p) => !!p && [p.x, p.y, p.z].every(finite);
/** Minutes from 1871-10-08T00:00 (the fire map's clock) of 'YYYY-MM-DDTHH:MM'. */
export function clockMinutes(iso) {
  const m = /^1871-10-(\d{2})T(\d{2}):(\d{2})$/.exec(String(iso ?? ''));
  return m ? (+m[1] - 8) * 1440 + +m[2] * 60 + +m[3] : null;
}

/** The scene's own placements, by mode: only runtime-enabled, 1871-approved, hosted recordings. */
export function cityPlacements(catalog, year) {
  const out = {};
  if (String(year) !== '1871') return out;
  for (const a of catalog?.assets ?? []) {
    const p = a.scene_placement?.city_1871 ?? (a.scene_placement?.scene === '1871' ? a.scene_placement : null);
    if (a.runtime_enabled !== true || !a.approved_eras?.includes('1871') || !p || !CITY_MODES.includes(p.mode)
      || typeof a.url !== 'string' || !a.delivery?.sha256 || !finite(p.gain) || p.gain <= 0 || p.gain > .4) continue;
    out[p.mode] ??= { asset: a, ...p };
  }
  return out;
}

/** The fire's roar: { gain, at, lowpassHz } from the buildings alight (`fire.sources`, each
 *  { x, y, z, heat, area, d }). Each adds heat x size, falling with the square of its distance past
 *  `falloff_m`; the sum saturates, so a burning district a kilometre off is a low rumble and the street
 *  alight beside the listener is the roar at its full level. */
export function fireRoar(p, fire) {
  if (!p || !fire || !Array.isArray(fire.sources) || !fire.sources.length) return null;
  const near = p.falloff_m ?? 25, size = p.size_m2 ?? 300, reach = p.max_distance_m ?? 1200;
  let loud = 0, wx = 0, wy = 0, wz = 0, w = 0, wd = 0;
  for (const s of fire.sources) {
    if (!point(s) || !finite(s.d) || s.d > reach || !(s.heat > 0)) continue;
    const k = s.heat * Math.min(4, Math.max(.25, (s.area ?? size) / size)) / (1 + (s.d / near) ** 2);
    loud += k; wx += s.x * k; wy += s.y * k; wz += s.z * k; wd += s.d * k; w += k;
  }
  // The rest of the district beyond the nearest sources, already summed by the fire (`far`).
  if (finite(fire.far) && fire.far > 0) loud += fire.far;
  if (!(loud > 0) || !(w > 0)) return null;
  const gain = p.gain * (1 - Math.exp(-loud / (p.saturate ?? 1.5)));
  if (gain < .002) return null;
  const d = wd / w, top = p.lowpass_hz ?? [9000, 450];
  return { gain, at: { x: wx / w, y: wy / w, z: wz / w }, distance: d,
    lowpassHz: Math.round(top[0] * (top[1] / top[0]) ** smooth(d / (p.lowpass_far_m ?? 600))) };
}

/** T-4171 (T-3865's "a licensed recording nearer the sounds (a large timber fire)"): a big fire's
 *  roar under the roar of the houses: only the large buildings and blocks alight (area over
 *  `size_m2`, up to three times), falling off past `falloff_m`, and a share of the district beyond;
 *  heard from their weighted middle, its top dulled with their distance as the roar's is. */
export function timberRoar(p, fire) {
  if (!p || !fire || !Array.isArray(fire.sources) || !fire.sources.length) return null;
  const near = p.falloff_m ?? 60, big = p.size_m2 ?? 1500, reach = p.max_distance_m ?? 1500;
  let loud = 0, wx = 0, wy = 0, wz = 0, w = 0, wd = 0;
  for (const s of fire.sources) {
    if (!point(s) || !finite(s.d) || s.d > reach || !(s.heat > 0)) continue;
    const k = s.heat * clamp(((s.area ?? 0) / big) - 0.25, 0, 3) / (1 + (s.d / near) ** 2);
    if (!(k > 0)) continue;
    loud += k; wx += s.x * k; wy += s.y * k; wz += s.z * k; wd += s.d * k; w += k;
  }
  const far = finite(fire.far) && fire.far > 0 ? fire.far * (p.far_share ?? 0.2) : 0;
  if (!(w > 0) && !(far > 0)) return null;
  // Under `floor` a few houses and a district far off are the houses' roar alone.
  loud = Math.max(0, loud + far - (p.floor ?? 0.15));
  const gain = p.gain * (1 - Math.exp(-loud / (p.saturate ?? 1.2)));
  if (gain < .002) return null;
  // With no big building near, the district's mass beyond is heard from the nearest source.
  const s0 = fire.sources.find((s) => point(s) && finite(s.d));
  const at = w > 0 ? { x: wx / w, y: wy / w, z: wz / w } : s0 ? { x: s0.x, y: s0.y, z: s0.z } : null;
  const d = w > 0 ? wd / w : Math.max(s0?.d ?? 300, 300), top = p.lowpass_hz ?? [6000, 350];
  return { gain, at, distance: d, lowpassHz: Math.round(top[0] * (top[1] / top[0]) ** smooth(d / (p.lowpass_far_m ?? 600))) };
}

/** T-4171: the pumps of the nearest steamer at work (`steamers`: fire-engines.js heard, { x, y, z,
 *  working, d }), within `max_distance_m`: the engine's beat and the water through its hose. */
export function steamerPump(p, steamers) {
  const s = (steamers ?? []).filter((x) => point(x) && finite(x.d) && x.working).sort((a, b) => a.d - b.d)[0];
  const heard = s && fallHeard(p, s.d, 1);
  return heard ? { gain: heard.gain, at: { x: s.x, y: s.y, z: s.z }, distance: s.d, lowpassHz: heard.lowpassHz } : null;
}

/** T-4171: seconds from one whistle of a steamer at work to its next (its `n`th), `every_s` [least,
 *  most], seeded by the engine (`key`), so two engines do not whistle together. */
export function whistleGap(p, key, n) {
  const [a, b] = p?.every_s ?? [45, 120];
  let h = 2166136261;
  for (const c of `${key}:${n}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return a + (b - a) * (h / 4294967296);
}

/** T-4171: the shovel of the nearest figure at work with one (`diggers`: { x, y, z, d }), within reach. */
export function shovelHeard(p, diggers) {
  const s = (diggers ?? []).filter((x) => point(x) && finite(x.d)).sort((a, b) => a.d - b.d)[0];
  if (!p || !s || s.d >= (p.max_distance_m ?? 30)) return null;
  return { gain: p.gain * (1 - s.d / (p.max_distance_m ?? 30)) ** 1.5, at: { x: s.x, y: s.y, z: s.z }, distance: s.d };
}

/** The crackle of the nearest building alight, within `max_distance_m`. */
export function fireCrackle(p, fire) {
  const s = fire?.sources?.[0];
  if (!p || !point(s) || !finite(s.d) || !(s.heat > 0) || s.d >= p.max_distance_m) return null;
  return { gain: p.gain * s.heat * (1 - s.d / p.max_distance_m) ** 1.5, at: { x: s.x, y: s.y, z: s.z }, distance: s.d };
}

/** The smoulder of ruins and coal heaps: the nearest of `sources` ({ x, y, z, glow, d }), the same
 *  crackle as a fire's (`p` the fire-crackle placement), quieter (`p.smoulder.gain`) and dulled. */
export function smoulder(p, sources) {
  const q = p?.smoulder, s = (sources ?? []).filter((x) => point(x) && finite(x.d) && x.glow > 0).sort((a, b) => a.d - b.d)[0];
  if (!q || !s || s.d >= q.max_distance_m) return null;
  return { gain: q.gain * Math.min(1, s.glow) * (1 - s.d / q.max_distance_m) ** 1.5, at: { x: s.x, y: s.y, z: s.z },
    distance: s.d, lowpassHz: q.lowpass_hz ?? 2500 };
}

/** The open wind: the fire night's gale (the fire clock set, the fire burning) or the wind over the
 *  burnt district (`ruins`); none before the fire, where the leaf rustle is the wind. */
export function openWind(p, { burning = false, ruins = false } = {}) {
  if (!p || (!burning && !ruins)) return null;
  return { gain: p.gain * (burning ? 1 : p.ruins_share ?? .8) };
}

/** Crowd levels: { talk, panic } (gains). `crowd` = { people, runners, frontM, minute }: `people`
 *  is the weighted count of people drawn about the listener (each 1 - d/reach), `runners` of those
 *  running, `frontM` the metres to the nearest building alight, `minute` the fire clock (null: the
 *  city before the fire). Before the fire, and far from the front, people talk as a street does;
 *  near the front they shout and scream; between, the night was hushed.
 *
 *  T-3553 (the owner, 2026-11-30: "when there is no one around and i walk up to just a couple
 *  people i hear crowd noises not a discussion"): the street's talk is a CROWD's, so it is heard
 *  only where there is one. Up to `people_few` (a pair, a household at its door, a knot of three
 *  or four) it is silent, and they are heard as themselves (street-talk.js); from there it rises
 *  smoothly to its full level at `people_full`, a busy business street. */
export function crowdTalkShare(p, people) {
  if (!p || !finite(people) || people <= 0) return 0;
  const few = p.people_few ?? 0, full = Math.max(few + 1, p.people_full ?? 8);
  return smooth((people - few) / (full - few));
}
export function crowdLevels(talk, panic, crowd) {
  const out = { talk: 0, panic: 0 };
  if (!crowd || !finite(crowd.people) || crowd.people <= 0) return out;
  const fireNight = finite(crowd.minute);
  const front = fireNight && finite(crowd.frontM) ? crowd.frontM : Infinity;
  if (talk) {
    const many = crowdTalkShare(talk, crowd.people);
    // The fire night away from the front: "Very little was said by anyone" (Andreas p. 746).
    const hush = fireNight ? (talk.fire_night_share ?? .35) : 1;
    out.talk = talk.gain * many * hush * (fireNight && panic ? 1 - smooth(1 - front / (panic.front_m ?? 160)) : 1);
  }
  if (panic && fireNight && front < (panic.front_m ?? 160)) {
    const many = clamp((crowd.people + 2 * (crowd.runners ?? 0)) / (panic.people_full ?? 10), 0, 1) ** .7;
    out.panic = panic.gain * many * smooth(1 - front / (panic.front_m ?? 160));
  }
  return out;
}

/** T-4175 (round four, the leftovers: "no sound of the crowd between plays"): a ball game's stands
 *  heard between the plays, the same open-air talk as a street's crowd (crowd-talk's recording, its
 *  `stands`), from the spectators present (`stands.people`, ball-crowd-1871.js heard): full within
 *  `near_m` of the nearest of them, gone by `far_m` and duller on the way; less where the crowd's own
 *  talk (crowd-talk, the people within 40 m, at `talkGain`) already carries it. */
export function standsHum(p, stands, talkGain = 0) {
  const s = p?.stands;
  if (!s || !stands || !finite(stands.people) || stands.people <= 0 || !finite(stands.d) || !point(stands.at)) return null;
  const near = s.near_m ?? 30, far = Math.max(near + 1, s.far_m ?? 240);
  const k = clamp((stands.d - near) / (far - near), 0, 1);
  const many = smooth(stands.people / (s.people_full ?? 600));
  const covered = p.gain > 0 && finite(talkGain) ? clamp(talkGain / p.gain, 0, 1) : 0;
  const gain = Math.min(.4, s.gain ?? p.gain) * many * (1 - smooth(k)) * (1 - covered);
  if (!(gain >= .002)) return null;
  const [hi, lo] = s.lowpass_hz ?? [9000, 1600];
  return { gain, at: stands.at, lowpassHz: hi + (lo - hi) * k };
}

/** The bell's windows: which is in force at fire-clock minute `m`, or null. */
export function bellWindow(p, m) {
  if (!p || !finite(m)) return null;
  for (const w of p.windows ?? []) {
    const a = clockMinutes(w.from), b = clockMinutes(w.to);
    if (a !== null && b !== null && m >= a && m < b) return w;
  }
  return null;
}

/** Strike offsets (s) in one round of a pattern, and the round's length. `box`: the alarm box's
 *  number struck in groups (3-4-2 for Box 342); `rung`: rung steadily. */
export function bellRound(w) {
  if (w?.pattern === 'box') {
    const digits = String(w.box ?? '').split('').map(Number).filter((n) => n > 0);
    const out = []; let t = 0;
    for (const n of digits) { for (let i = 0; i < n; i++) { out.push(t); t += w.stroke_s ?? 1.3; } t += (w.group_gap_s ?? 2.6) - (w.stroke_s ?? 1.3); }
    return { strikes: out, length: t + (w.round_gap_s ?? 12) };
  }
  if (w?.pattern === 'rung') return { strikes: [0], length: w.stroke_s ?? 2.3 };
  return null;
}

/** The bell's level and top at a distance. */
export function bellHeard(p, d) {
  if (!p || !finite(d) || d > (p.max_distance_m ?? 2400)) return null;
  const gain = p.gain / (1 + d / (p.half_m ?? 140)) * (1 - smooth((d - (p.max_distance_m ?? 2400) * .7) / ((p.max_distance_m ?? 2400) * .3)));
  const top = p.lowpass_hz ?? [9000, 1400];
  return { gain, lowpassHz: Math.round(top[0] * (top[1] / top[0]) ** smooth(d / (p.lowpass_far_m ?? 1500))) };
}

/** T-3891: a fall heard at `d` metres (`p` its placement, `size` 0..1): { gain, lowpassHz }, or null
 *  beyond its reach. Like the bell's, falling off past `half_m` and its top dulled with distance. */
export function fallHeard(p, d, size = 0.5) {
  if (!p || !finite(d) || d > (p.max_distance_m ?? 500)) return null;
  const reach = p.max_distance_m ?? 500;
  const gain = p.gain * (0.45 + 0.55 * clamp(size, 0, 1)) / (1 + d / (p.half_m ?? 35)) * (1 - smooth((d - reach * .6) / (reach * .4)));
  if (gain < .002) return null;
  const top = p.lowpass_hz ?? [12000, 900];
  return { gain, lowpassHz: Math.round(top[0] * (top[1] / top[0]) ** smooth(d / (p.lowpass_far_m ?? 350))) };
}

export function createCityAudio({ ctx, output, catalog, environment, decodeAudio, walls = null,
  fetcher = globalThis.fetch?.bind(globalThis), base = new URL('../audio/', import.meta.url), onError = () => {} } = {}) {
  let disposed = false, active = false, year = '', generation = 0, duck = 1, controller = null;
  let bellAt = null, bellRoundStart = null, bellPattern = '', lastStrike = -1;
  const buffers = new Map(), loads = new Set(), failed = new Set(), voices = new Map(), strikes = new Set(), errors = new Set();
  const fallVoices = new Set(), engineVoices = new Set(), whistleVoices = new Set(), whistleNext = new Map(), ballVoices = new Set();
  let whistleId = 0;
  let fallSeen = 0, engineSeen = 0, ballSeen = 0;
  const bytes = () => [...buffers.values()].reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0);
  const report = (m) => { errors.add(m); onError(m); };
  function stop(key, now = false) {
    const v = voices.get(key); if (!v) return;
    voices.delete(key);
    const end = () => { for (const n of [v.source, v.filter, v.gain, v.pan]) n?.disconnect(); };
    if (now) { try { v.source.stop(); } catch { /* ended */ } end(); return; }
    v.gain.gain.setTargetAtTime(0, ctx.currentTime, .4);
    v.source.onended = end;
    v.source.stop(ctx.currentTime + 2);
  }
  function reset() {
    generation++; active = false; controller?.abort(); controller = null;
    for (const key of [...voices.keys()]) stop(key, true);
    for (const s of strikes) { try { s.source.stop(); } catch { /* ended */ } }
    for (const s of [...fallVoices, ...engineVoices, ...whistleVoices, ...ballVoices]) { try { s.source.stop(); } catch { /* ended */ } }
    strikes.clear(); fallVoices.clear(); engineVoices.clear(); whistleVoices.clear(); ballVoices.clear(); ballSeen = 0; whistleNext.clear(); buffers.clear(); failed.clear(); bellAt = null; bellRoundStart = null; bellPattern = ''; lastStrike = -1;
  }
  async function load(asset, cut = null) {
    if (buffers.has(asset.id) || loads.has(asset.id) || failed.has(asset.id) || !fetcher || !decodeAudio) return;
    const own = generation; controller ??= new AbortController(); loads.add(asset.id);
    try {
      const r = await fetcher(new URL(asset.url, base), { signal: controller.signal });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const raw = await r.arrayBuffer(); if (own !== generation || disposed) return;
      let buffer = await decodeAudio(raw); if (own !== generation || disposed) return;
      if (buffer.numberOfChannels !== 1 || buffer.duration > CITY_AUDIO_LIMITS.sourceSeconds + .01) throw Error('recording exceeds the city audio budget');
      if (cut) {
        // A loop cut out of a longer catalogued recording: copied, and the whole decode let go.
        const sr = buffer.sampleRate, from = Math.round(cut.from_s * sr), n = Math.round(cut.seconds * sr), fade = Math.round(sr * 1.5);
        if (from + n + fade > buffer.length) throw Error('loop cut outside the recording');
        const src = buffer.getChannelData(0), out = ctx.createBuffer(1, n, sr), dst = out.getChannelData(0);
        // The tail crossfades into the head, so the cut loops without a seam.
        for (let i = 0; i < n; i++) dst[i] = src[from + i];
        for (let i = 0; i < fade; i++) { const k = i / fade; dst[i] = src[from + i] * k + src[from + n + i] * (1 - k); }
        buffer = out;
      }
      if (bytes() + buffer.length * 4 > CITY_AUDIO_LIMITS.decodedBytes) throw Error('decoded city audio exceeds 16 MiB');
      buffers.set(asset.id, buffer);
    } catch (e) {
      if (own === generation && e.name !== 'AbortError') { failed.add(asset.id); report(`${asset.id}: ${e.message}`); }
    } finally { if (own === generation) loads.delete(asset.id); }
  }
  /** A loop voice for `key` at `target` ({ gain, at?, lowpassHz? }), started or eased to it. */
  function loop(key, p, target) {
    if (!target || target.gain < .002) { stop(key); return; }
    const buffer = buffers.get(p.asset.id);
    if (!buffer) { void load(p.asset, p.loop_cut ?? null); return; }
    let v = voices.get(key);
    if (!v) {
      if (voices.size >= CITY_AUDIO_LIMITS.loops) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
      source.buffer = buffer; source.loop = true; gain.gain.value = 0;
      filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = target.lowpassHz ?? 18000;
      source.connect(filter); filter.connect(gain);
      let pan = null;
      if (target.at) {
        pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
        for (const axis of ['x', 'y', 'z']) pan[`position${axis.toUpperCase()}`].value = target.at[axis];
        gain.connect(pan); pan.connect(output);
      } else gain.connect(output);
      v = { source, gain, filter, pan }; voices.set(key, v);
      source.start(0, Math.random() * buffer.duration);
    }
    // T-4037: and through the walls between (a bed with no place, through the listener's own walls).
    const heard = walls ? wallsHeard(walls, target.at ?? null) : null;
    v.gain.gain.setTargetAtTime(target.gain * duck * (heard?.gain ?? 1), ctx.currentTime, .5);
    const top = Math.min(finite(target.lowpassHz) ? target.lowpassHz : 18000, heard?.hz ?? Infinity);
    if (finite(target.lowpassHz) || heard) v.filter.frequency.setTargetAtTime(top, ctx.currentTime, .5);
    if (v.pan && target.at) for (const axis of ['x', 'y', 'z']) v.pan[`position${axis.toUpperCase()}`].setTargetAtTime(target.at[axis], ctx.currentTime, .4);
  }
  function strike(p, when, heard) {
    const buffer = buffers.get(p.asset.id);
    if (!buffer || strikes.size >= CITY_AUDIO_LIMITS.bellVoices) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter(), pan = ctx.createPanner();
    const through = walls ? wallsHeard(walls, bellAt) : null;
    source.buffer = buffer; gain.gain.value = heard.gain * duck * (through?.gain ?? 1);
    filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = Math.min(heard.lowpassHz, through?.hz ?? Infinity);
    pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
    for (const axis of ['x', 'y', 'z']) pan[`position${axis.toUpperCase()}`].value = bellAt[axis];
    source.connect(filter); filter.connect(gain); gain.connect(pan); pan.connect(output);
    const s = { source };
    strikes.add(s);
    source.onended = () => { strikes.delete(s); for (const n of [source, filter, gain, pan]) n.disconnect(); };
    source.start(when);
  }
  /** T-3891: one fall, heard once where it fell. T-4121: and one engine sound, into `set`, at `when`. */
  function fallOne(p, f, heard, set = fallVoices, limit = CITY_AUDIO_LIMITS.fallVoices, when = ctx.currentTime + .02) {
    const buffer = buffers.get(p.asset.id);
    if (!buffer || set.size >= limit) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter(), pan = ctx.createPanner();
    const through = walls ? wallsHeard(walls, f) : null;
    source.buffer = buffer; gain.gain.value = heard.gain * duck * (through?.gain ?? 1);
    // A little of each take's pitch, so a street of falls is not one sound repeated.
    source.playbackRate.value = 0.92 + 0.16 * ((f.id * 0.618034) % 1);
    filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = Math.min(heard.lowpassHz, through?.hz ?? Infinity);
    pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
    for (const axis of ['x', 'y', 'z']) pan[`position${axis.toUpperCase()}`].value = f[axis];
    source.connect(filter); filter.connect(gain); gain.connect(pan); pan.connect(output);
    const s = { source, gain: heard.gain };
    set.add(s);
    source.onended = () => { set.delete(s); for (const n of [source, filter, gain, pan]) n.disconnect(); };
    source.start(when);
  }
  /** T-4121: the engines' beats, cock jets and whistles, each once, a fixed moment after it was drawn; the loudest
   *  first, a near one taking the voice of the faintest. The nearest standing engine's valves as a loop. */
  function enginesHeard(placements, engines) {
    const valve = placements['engine-valve'];
    const near = valve && (engines?.valves ?? []).filter((v) => point(v) && finite(v.d)).sort((a, b) => a.d - b.d)[0];
    const vh = near && fallHeard(valve, near.d, 1);
    loop('engine-valve', valve, vh ? { gain: vh.gain, lowpassHz: vh.lowpassHz, at: { x: near.x, y: near.y, z: near.z } } : null);
    const modes = Object.values(ENGINE_MODES).filter((m) => placements[m]);
    if (!modes.length || !engines?.sounds?.length) return;
    for (const m of modes) if (!buffers.has(placements[m].asset.id)) void load(placements[m].asset);
    const fresh = [];
    for (const s of engines.sounds) {
      if (!(s?.id > engineSeen)) continue;
      engineSeen = s.id;
      if (!point(s) || !(s.ageMs < CITY_AUDIO_LIMITS.engineLateMs)) continue;
      const p = placements[ENGINE_MODES[s.kind]], heard = p && fallHeard(p, s.d, s.work ?? 1);
      if (heard) fresh.push({ p, s, heard });
    }
    fresh.sort((a, b) => b.heard.gain - a.heard.gain);
    for (const { p, s, heard } of fresh) {
      if (engineVoices.size >= CITY_AUDIO_LIMITS.engineVoices) {
        let faint = null;
        for (const v of engineVoices) if (!faint || v.gain < faint.gain) faint = v;
        if (!faint || heard.gain < 1.5 * faint.gain) continue;
        try { faint.source.stop(); } catch { /* ended */ }
        engineVoices.delete(faint);
      }
      fallOne(p, s, heard, engineVoices, CITY_AUDIO_LIMITS.engineVoices,
        ctx.currentTime + Math.max(.02, CITY_AUDIO_LIMITS.engineDelayS - s.ageMs / 1000));
    }
  }
  /** T-4175: a ball game's sounds, each once where it happened, the loudest first, as late as sound
   *  takes to cover the distance (a bat's crack across the field comes a third of a second after it). */
  function ballHeard(placements, ball) {
    const modes = Object.values(BALL_MODES).filter((m) => placements[m]);
    if (!modes.length || !ball?.sounds?.length) return;
    for (const m of modes) if (!buffers.has(placements[m].asset.id)) void load(placements[m].asset);
    const fresh = [];
    for (const s of ball.sounds) {
      if (!(s?.id > ballSeen)) continue;
      ballSeen = s.id;
      if (!point(s) || !(s.ageMs < CITY_AUDIO_LIMITS.ballLateMs)) continue;
      const p = placements[BALL_MODES[s.kind]], heard = p && fallHeard(p, s.d, s.work ?? 1);
      if (heard) fresh.push({ p, s, heard });
    }
    fresh.sort((a, b) => b.heard.gain - a.heard.gain);
    for (const { p, s, heard } of fresh) {
      fallOne(p, s, heard, ballVoices, CITY_AUDIO_LIMITS.ballVoices,
        ctx.currentTime + Math.max(.02, s.d / CITY_AUDIO_LIMITS.soundM_S - s.ageMs / 1000));
    }
  }
  /** T-4171: the steamers at work: the nearest one's pumps as a loop, and each whistling now and
   *  then (whistleGap), heard where it stands. */
  function steamersHeard(placements, steamers) {
    const pump = placements['steamer-pump'];
    if (pump) loop('steamer-pump', pump, steamerPump(pump, steamers));
    const wp = placements['steamer-whistle'];
    if (!wp) return;
    const now = ctx.currentTime, seen = new Set();
    for (const s of steamers ?? []) {
      if (!s?.working || !point(s) || !finite(s.d)) continue;
      if (!buffers.has(wp.asset.id)) void load(wp.asset);
      const key = `${Math.round(s.x / 4)}:${Math.round(s.z / 4)}`;
      seen.add(key);
      let w = whistleNext.get(key);
      if (!w) { w = { n: 0, at: now + 6 + whistleGap(wp, key, 0) * 0.4 }; whistleNext.set(key, w); }
      if (now < w.at) continue;
      w.n++; w.at = now + whistleGap(wp, key, w.n);
      const heard = fallHeard(wp, s.d, 1);
      if (!heard) continue;
      fallOne(wp, { ...s, id: ++whistleId }, heard, whistleVoices, CITY_AUDIO_LIMITS.whistleVoices);
    }
    for (const key of [...whistleNext.keys()]) if (!seen.has(key)) whistleNext.delete(key);
  }
  function fallsHeard(placements, falls) {
    const modes = Object.values(FALL_MODES).filter((m) => placements[m]);
    if (!modes.length) return;
    // Decoded once the fire is on: about 17 seconds in all, inside the 16 MiB with the loops.
    for (const m of modes) if (!buffers.has(placements[m].asset.id)) void load(placements[m].asset);
    const fresh = [];
    for (const f of falls ?? []) {
      if (!(f?.id > fallSeen)) continue;
      fallSeen = f.id;
      if (!point(f) || !(f.ageMs < CITY_AUDIO_LIMITS.fallLateMs)) continue;
      const p = placements[FALL_MODES[f.kind]], heard = p && fallHeard(p, f.d, f.size);
      if (heard) fresh.push({ p, f, heard });
    }
    // The loudest first; a fall beside the listener takes the voice of the faintest one far off.
    fresh.sort((a, b) => b.heard.gain - a.heard.gain);
    for (const { p, f, heard } of fresh) {
      if (fallVoices.size >= CITY_AUDIO_LIMITS.fallVoices) {
        let faint = null;
        for (const v of fallVoices) if (!faint || v.gain < faint.gain) faint = v;
        if (!faint || heard.gain < 1.5 * faint.gain) continue;
        try { faint.source.stop(); } catch { /* ended */ }
        fallVoices.delete(faint);
      }
      fallOne(p, f, heard);
    }
  }
  function bell(p, env, eye) {
    const m = finite(env.fire?.minute) ? env.fire.minute : null, w = bellWindow(p, m);
    const g = Number.isFinite(env.groundAt?.(p.at.e, p.at.n)) ? env.groundAt(p.at.e, p.at.n) : 3;
    bellAt = { x: p.at.e, y: g + (p.at.up_m ?? 30), z: -p.at.n };
    const d = Math.hypot(bellAt.x - eye.x, bellAt.y - eye.y, bellAt.z - eye.z), heard = w && bellHeard(p, d);
    if (!w || !heard) { bellRoundStart = null; bellPattern = ''; return; }
    if (!buffers.has(p.asset.id)) { void load(p.asset); return; }
    const round = bellRound(w); if (!round) return;
    const t = ctx.currentTime;
    if (bellPattern !== w.pattern || bellRoundStart === null || bellRoundStart + round.length < t - 1) { bellPattern = w.pattern; bellRoundStart = t + .1; }
    // Schedule the strikes that fall in the next half second (the sync runs four times a second).
    while (bellRoundStart < t + .5) {
      for (const at of round.strikes) {
        const when = bellRoundStart + at;
        if (when >= t && when < t + .5 && when > lastStrike + .05) { strike(p, when, heard); lastStrike = when; }
      }
      if (bellRoundStart + round.length >= t + .5) break;
      bellRoundStart += round.length;
    }
  }
  return {
    sync({ enabled, year: nextYear, duck: nextDuck = 1 } = {}) {
      if (disposed) return;
      const y = String(nextYear ?? '');
      if (y !== year) { reset(); year = y; }
      duck = nextDuck;
      if (!enabled || year !== '1871') { if (active) reset(); return; }
      active = true;
      const placements = cityPlacements(catalog(), year), env = environment() ?? {}, eye = env.camera?.position;
      if (!point(eye)) return;
      const city = env.city1871 ?? {};
      loop('fire-roar', placements['fire-roar'], placements['fire-roar'] && fireRoar(placements['fire-roar'], city.fire));
      if (placements['fire-timber']) loop('fire-timber', placements['fire-timber'], timberRoar(placements['fire-timber'], city.fire));
      const crackle = placements['fire-crackle'];
      loop('fire-crackle', crackle, crackle && fireCrackle(crackle, city.fire));
      // The ruins and coal heaps share the crackle's recording, as a second, duller voice.
      const embers = [...(city.fire?.smoulder ?? []), ...(city.heaps ?? [])];
      if (crackle?.smoulder) loop('smoulder', crackle, voices.has('fire-crackle') ? null : smoulder(crackle, embers));
      if (placements['open-wind']) loop('open-wind', placements['open-wind'],
        openWind(placements['open-wind'], { burning: (city.fire?.sources?.length ?? 0) > 0, ruins: !!city.ruins }));
      const levels = crowdLevels(placements['crowd-talk'], placements['fire-crowd'], city.crowd);
      if (placements['crowd-talk']) loop('crowd-talk', placements['crowd-talk'], { gain: levels.talk });
      if (placements['fire-crowd']) loop('fire-crowd', placements['fire-crowd'], { gain: levels.panic });
      // T-4175: and a ball game's stands between the plays, heard across the field.
      if (placements['crowd-talk']) loop('ball-stands', placements['crowd-talk'], standsHum(placements['crowd-talk'], city.stands, levels.talk));
      if (placements['struck-bell']) bell(placements['struck-bell'], { ...city, groundAt: env.groundAt }, eye);
      if (city.fire && Number.isFinite(city.fire.minute)) fallsHeard(placements, city.fire.falls);
      enginesHeard(placements, city.engines);
      ballHeard(placements, city.ball);
      steamersHeard(placements, city.steamers);
      if (placements['salvage-shovel']) loop('salvage-shovel', placements['salvage-shovel'], shovelHeard(placements['salvage-shovel'], city.diggers));
    },
    setDuck(next) { duck = next; },
    reset,
    get state() {
      return { voices: [...voices.keys(), ...(strikes.size ? ['struck-bell'] : []), ...(fallVoices.size ? ['falls'] : []), ...(engineVoices.size ? ['engines'] : []), ...(whistleVoices.size ? ['steamer-whistle'] : []), ...(ballVoices.size ? ['ball'] : [])], decodedBytes: bytes(), loading: loads.size,
        errors: [...errors], gains: Object.fromEntries([...voices].map(([k, v]) => [k, +v.gain.gain.value.toFixed(3)])),
        tops: Object.fromEntries([...voices].map(([k, v]) => [k, Math.round(v.filter.frequency.value)])) };
    },
    dispose() { disposed = true; reset(); },
  };
}
