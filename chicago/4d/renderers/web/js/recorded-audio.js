// SPDX-License-Identifier: GPL-3.0-or-later
// T-3532. Small decoded environmental loops; one streamed music cue at a time.
import { roomToneFor, monthOf } from './room-tone.js';
import { createStudioScore } from './studio-score.js';
import { createHabitatAudio } from './habitat-audio.js';
import { createTransportAudio } from './transport-audio.js';
import { createFootsteps } from './footsteps.js';
import { createOverheard } from './overheard.js';
import { createWorkAudio } from './work-audio.js';
import { createCityAudio } from './city-audio.js';
import { createFairAudio } from './fair-audio-1893.js';
import { wallsHeard } from './sound-walls.js';
import { gustAtScene, windGustGain } from './wind-gust.js';

export const AUDIO_BASE = new URL('../audio/', import.meta.url);
export const MUSIC_YEARS = Object.freeze(['1812', '1835', '1904']);

/** Nearest wet sample on the scene's own loaded terrain, never a modern map.
 * Bounded 128 samples, at 4 Hz only while ambience is enabled. The 8 m radial
 * spacing is a declared acoustic approximation, not a new shoreline survey. */
export function nearbyWater(terrain, eye) {
  if (!terrain?.loaded || !eye) return null;
  // The scene's water plane is Y=0. A listener flying above it must leave
  // acoustic range even when their horizontal position is over the river.
  const height = eye.y ?? 0;
  for (let radius = 0; radius <= 56; radius += 8) {
    const distance = Math.hypot(radius, height);
    if (distance > 56) break;
    for (let i = 0; i < (radius ? 16 : 1); i++) {
      const angle = i * Math.PI / 8;
      const x = eye.x + Math.cos(angle) * radius, z = eye.z + Math.sin(angle) * radius;
      if (terrain.heightfield?.contains && !terrain.heightfield.contains(x, -z)) continue;
      if (terrain.isWater(x, -z)) return { x, y: 0, z, distance };
    }
  }
  return null;
}

export function musicFor(catalog, year) {
  // A retired cue (runtime_enabled false) stays catalogued for provenance, never played.
  // T-3710: the jaunts' score (playlist false) plays only under its jaunts, never in the era's playlist.
  return catalog.assets.filter(a => a.kind === 'music' && a.era === String(year) && a.runtime_enabled !== false && a.playlist !== false);
}

/** T-3710: the score cue a jaunt wants now, from catalog.jaunt_score. A jaunt (or a grade
 * band's or audience's version of one, by version_of) opens on its opening cue during the
 * flight to the first stop, then loops its bed, or the cue its current stop names (the
 * battle's four movements); its closing cue plays once over the closing scene and the
 * Outing complete card, then the music rests until the jaunt is over. `played` holds the
 * one-shot cues already heard in this outing. null: no score, the era's playlist plays.
 * The owner, 2026-11-30 ("music coming in and then fading out towards the end"): a closing
 * that is a statement (`score_statement`, an era overture's finale) waits under the bed while
 * the closing scene's last words are spoken and swells in on Outing complete. T-3923: it comes in
 * `under` them for their last STATEMENT.under_s (`jaunt.left`, seconds they have left) and swells
 * as they end. */
export function scoreCueFor(catalog, jaunt, played = new Set()) {
  const score = catalog?.jaunt_score; if (!score || !jaunt?.id) return null;
  const plan = score.jaunts?.[jaunt.id] ?? (jaunt.version_of ? score.jaunts?.[jaunt.version_of] : null);
  if (!plan) return null;
  const asset = id => id ? catalog.assets.find(a => a.id === id && a.kind === 'music' && a.runtime_enabled !== false) ?? null : null;
  const bed = () => { const a = asset(plan.stops?.[jaunt.stop] ?? plan.bed); return a && { asset: a, loop: true, role: 'bed' }; };
  if (jaunt.phase === 'opening') {
    const a = asset(plan.opening);
    return a && !played.has(a.id) ? { asset: a, loop: false, role: 'opening' } : bed();
  }
  if (['closing', 'outcome'].includes(jaunt.phase)) {
    const a = asset(plan.closing);
    if (a?.score_statement && jaunt.phase === 'closing' && !played.has(a.id)) {
      // T-3923: under the last words for their final STATEMENT.under_s, swelling once they are done.
      const left = Number.isFinite(jaunt.left) ? jaunt.left : null;
      return left != null && left <= STATEMENT.under_s ? { asset: a, loop: false, role: 'closing', under: left > 0 } : bed();
    }
    return a && !played.has(a.id) ? { asset: a, loop: false, role: 'closing' } : { quiet: true };
  }
  return bed();
}

/** T-3865: the bed a roam wants when no jaunt plays its own, from catalog.roam_score: `roam` is
 * { kind, at } (kind 'city', 'fire' or 'ruins'; `at` the fire clock 'YYYY-MM-DDTHH:MM' or null).
 * A roam with phases plays the first whose `until` is later than `at` (none: the last). null: no
 * bed for this roam, and the era's playlist plays if it has one. */
export function roamCueFor(catalog, year, roam) {
  const phases = roam?.kind ? catalog?.roam_score?.roams?.[String(year)]?.[roam.kind] : null;
  if (!Array.isArray(phases) || !phases.length) return null;
  const at = typeof roam.at === 'string' ? roam.at : '';
  const row = phases.find((p) => p.until && at && at < p.until) ?? phases.findLast((p) => !p.until) ?? phases.at(-1);
  const asset = catalog.assets.find((a) => a.id === row.cue && a.kind === 'music' && a.runtime_enabled !== false);
  return asset ? { asset, loop: true, role: 'roam' } : null;
}

/** T-3569: shuffled eras (catalog.music_shuffle_eras) start at a random track and
 * play every track once before any repeats; a fresh shuffle never reopens with the
 * track that just ended. Other eras keep their catalogue order. */
export function playlistOrder(n, shuffle, random = Math.random, avoid = -1) {
  const order = [...Array(n).keys()];
  if (!shuffle) return order;
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (n > 1 && order[0] === avoid) {
    const j = 1 + Math.floor(random() * (n - 1));
    [order[0], order[j]] = [order[j], order[0]];
  }
  return order;
}

/** T-4161: the rain's bed and the thunder's two claps (assets/audio/intake.json, weather modes). */
export const RAIN_ID = 'rain-weather';
export const THUNDER_IDS = Object.freeze(['thunder-strike', 'thunder-clap']);
/** How loud the rain is heard falling at `k` (weather.js intensity, 0..1): a listening choice
 *  (L-weather-auto-4035), a drizzle a hush under the town and a downpour over most of it. */
export function rainGain(k) {
  const x = Math.min(1, Math.max(0, Number(k) || 0));
  return x > 0 ? 0.12 + 0.5 * x : 0;
}
/** A thunderclap `distance_m` away: its level (1 at 1 km) and the top its crack keeps (air takes
 *  the highs off a far strike, so it rolls rather than cracks). */
export function thunderHeard(distance_m) {
  const d = Math.max(300, Number(distance_m) || 3000);
  return { gain: Math.min(1, Math.max(0.08, (1000 / d) ** 0.7)), hz: Math.round(Math.min(12000, Math.max(260, 12000 * Math.exp(-d / 1900)))) };
}

/** Listening mix, not simulated weather: town leaf rustle stays subdued, with
 * a bounded increase beside the scene's classified lake shore. */
export function windGain(year, season, water, distance = Infinity) {
  if (season === 'winter') return 0;
  // T-3865: 1871's wooden city sits between 1835's town and 1904's paved avenue.
  const town = { '1812': .03, '1835': .022, '1871': .016, '1904': .012 }[String(year)] ?? .012;
  const shore = water === 'lake' && Number.isFinite(distance)
    ? Math.max(0, 1 - Math.max(0, distance) / 56) ** 2 : 0;
  return (town + (.055 - town) * shore) * (season === 'fall' ? .5 : 1);
}

function insideRing(x, n, ring) {
  let inside = false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const a=ring[i],b=ring[j];
    if ((a[1]>n)!==(b[1]>n) && x<(b[0]-a[0])*(n-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
  }
  return inside;
}
/** Type before loudness: sloughs never borrow river/lake waves. */
export function waterKind(wet, terrain, zone) {
  if (!wet || !zone || zone.epoch !== terrain?.epochId) return null;
  const x=wet.x,n=-wet.z;
  for (const f of zone.features.filter(f=>f.kind==='slough')) {
    for (let i=1;i<f.line.length;i++) {
      const a=f.line[i-1],b=f.line[i],dx=b[0]-a[0],dn=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(n-a[1])*dn)/(dx*dx+dn*dn||1)));
      if (Math.hypot(x-a[0]-t*dx,n-a[1]-t*dn)<=f.width_m/2+8) return 'slough';
    }
  }
  const line=terrain.lakeShore;
  if (line && n>=line.n0 && n<=line.n0+(line.e.length-1)*line.step) {
    const t=(n-line.n0)/line.step,i=Math.min(line.e.length-2,Math.floor(t));
    const shore=line.e[i]*(1-(t-i))+line.e[i+1]*(t-i);
    if (x>shore+6) return 'lake';
  }
  // T-3865: 1871's river is centre lines with widths (its epoch's river.geojson), not polygons.
  for (const f of zone.features.filter(f=>f.kind==='river_line')) {
    for (let i=1;i<f.line.length;i++) {
      const a=f.line[i-1],b=f.line[i],dx=b[0]-a[0],dn=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(n-a[1])*dn)/(dx*dx+dn*dn||1)));
      if (Math.hypot(x-a[0]-t*dx,n-a[1]-t*dn)<=f.width_m/2+8) return 'river';
    }
  }
  for (const f of zone.features.filter(f=>f.kind==='river')) {
    if (insideRing(x,n,f.polygon[0]) && !f.polygon.slice(1).some(r=>insideRing(x,n,r))) return 'river';
  }
  return null; // Unknown water remains quiet until classified, never generic surf.
}

/** The owner, 2026-11-30: an opening or closing statement and the bed overlap for `xfade_s`; a
 *  closing swells in over `rise_s`. A statement leads rather than sits under a voice, so it plays
 *  at `lead` times the bed's level on the music bus (+10 dB: at the default Music level a bed sits
 *  some 27 dB under the narrator, too far down for a close to be heard swelling in); narration
 *  still ducks it. A decoded statement may hold at most `max_bytes` (a minute of 48 kHz stereo is
 *  23 MB), else it streams on the element as before. */
export const STATEMENT = Object.freeze({ xfade_s: 6, rise_s: 3, lead: 3.2, max_bytes: 24 * 1024 * 1024,
  // The owner, 2026-11-30 (T-3923, round 2): "have the music start toward the end faded under as a
  // bed during the closing maybe 20 seconds ... then the closing themes can continue at full
  // background volume". A closing statement begins `under_s` before the closing scene's last words
  // are done, rising over `under_rise_s` to `under` (a bed's level: statements are cut at -19 LUFS, beds at -23) beneath them, and swells to
  // `lead` when they are; a visitor who ends the jaunt before then hears it fade over `end_s`.
  under_s: 20, under_rise_s: 8, under: .63, end_s: 4 });

/** The owner, 2026-11-30: "music should always fade in and out". The streamed element never
 *  starts at full or stops dead: a cue or track change fades out over `out_s` and the next rises
 *  over `in_s`; music turned off, a new year, or the jaunt's End fade it away over `out_s`. */
export const MUSIC_FADE = Object.freeze({ out_s: 3, in_s: 3 });
/** T-4172: the room tones' ids, and their own decoded budget (one or two short mono loops at 48 kHz). */
export const ROOM_TONE = /^room-/;
export const ROOM_TONE_BYTES = 4 * 1024 * 1024;

export function createRecordedAudio({ ctx, ambience, effects, music, environment = () => ({}), workEnvironment = () => ({}), people = () => null,
  // T-4037: the walls between the listener and each sound (sound-walls.js), or a getter of them.
  walls = null,
  fetcher = globalThis.fetch?.bind(globalThis), media = () => new Audio(),
  base = AUDIO_BASE, onStatus = () => {}, now = () => Date.now(), random = Math.random,
  later = (fn, ms) => setTimeout(fn, ms) } = {}) {
  let disposed = false, enabled = false, effectsOn = false, musicOn = false, catalog = null, pending = null;
  let year = '', generation = 0, controller = null, musicFailed = false;
  let player = null, mediaNode = null, track = null, trackIndex = 0, order = null, fallback = false;
  // T-3922: a play the browser refused (no tap behind it: the page came back from another app)
  // waits for the next tap (`unblock`) rather than giving up on music for the visit.
  let blocked = false;
  let decoder = null;
  const buffers = new Map(), loads = new Map(), voices = new Map(), failed = new Set();
  const errors = new Set();
  let targets = new Map();
  let musicLevel = 0, duck = 1;
  // T-3710: what the one streamed player is playing ({ kind: 'era' } or a jaunt's score cue),
  // the fader it plays through (a cue change dips it rather than cutting), and the jaunt.
  let current = null, fader = null, switching = false, attemptId = 0;
  let jaunt = null, session = null, played = new Set(), roam = null;
  const studio = createStudioScore({ ctx, music, ambience });
  let inTown = false, studioPlaying = false, lastEye = null, movingUntil = 0;
  // The owner, 2026-11-30: "opening and closing music that is more engaging and cross fades into
  // background jaunt music". A statement (an opening or closing cue marked score_statement: an era
  // overture's head or finale, Remembrance) plays from a decoded buffer on the music bus beside
  // the streamed element, so the two truly overlap: the bed rises under an opening's last
  // STATEMENT.xfade_s, and fades out as a closing swells in. Only one at a time; it is freed when
  // it ends. A statement that cannot be had (too big, undecodable) plays on the element instead.
  let statement = null, opusOk = null;
  // T-4161: the thunder's decoded claps (loaded at the first storm, freed with the year).
  const claps = new Map(), clapLoads = new Set();
  const unbuffered = new Set();
  const habitat = createHabitatAudio({ ctx, output: ambience, catalog: () => catalog, environment, walls,
    fetcher, base, now, decodeAudio: decode, onError: message => report(message) });
  const transport = createTransportAudio({ ctx, output: effects, catalog: () => catalog, environment, walls,
    fetcher, base, now, decodeAudio: decode, onError: message => report(message) });
  const overheard = createOverheard({ ctx, output: effects, catalog: () => catalog, walls,
    fetcher, base, now, decodeAudio: decode, onError: message => report(message) });
  const work = createWorkAudio({ ctx, output: effects, catalog: () => catalog, walls,
    fetcher, base, decodeAudio: decode, onError: message => report(message) });
  // T-4956: the visitor's own steps and the two nearest people's, by what is underfoot.
  const steps = createFootsteps({ ctx, output: effects, catalog: () => catalog, walls, people,
    fetcher, base, decodeAudio: decode, onError: message => report(message) });
  let footing = null, listenerAt = 0;
  // T-3865: 1871's fire, crowd and Court House bell, on the ambience bus.
  const city = createCityAudio({ ctx, output: ambience, catalog: () => catalog, environment, walls,
    fetcher, base, decodeAudio: decode, onError: message => report(message) });
  // T-4416: both fairs' visitors and the 1893 launches, Midway and bands, on the ambience bus.
  const fair = createFairAudio({ ctx, output: ambience, catalog: () => catalog, environment, walls,
    fetcher, base, decodeAudio: decode, onError: message => report(message) });
  function report(message) { if (message) errors.add(message); onStatus(state()); }
  function state() { return { year, studioScore: studio.state ?? null, voices: [...voices.keys(), ...habitat.state.voices, ...transport.state.voices, ...work.state.voices, ...overheard.state.voices, ...city.state.voices, ...fair.state.voices], steps: steps.state, decodedBytes: [...buffers.values()].reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0) + habitat.state.decodedBytes + transport.state.decodedBytes + work.state.decodedBytes + overheard.state.decodedBytes + city.state.decodedBytes + fair.state.decodedBytes + steps.state.decodedBytes
      + [...claps.values()].reduce((n, b) => n + b.length * 4, 0), claps: [...claps.keys()],
    track: track?.title ?? null, playing: !!player && !player.paused, blocked, score: current?.kind === 'cue' ? current.asset.id : null, statement: statement?.asset.id ?? null, statementSounding: !!statement?.source, statementUnder: !!statement?.under, errors: [...errors], loading: loads.size + (pending ? 1 : 0) + habitat.state.loading + transport.state.loading + work.state.loading + overheard.state.loading + city.state.loading + fair.state.loading + steps.state.loading, habitat: habitat.state, transport: transport.state, work: work.state, overheard: overheard.state, city: city.state, fair: fair.state, walls: wallsOf()?.state ?? null,
    // T-4037: the beds' levels and tops as they stand now (the walls ease them).
    beds: Object.fromEntries([...voices].map(([k, v]) => [k, { gain: +(v.gain.gain.value ?? 0).toFixed(3), hz: v.filter ? Math.round(v.filter.frequency.value) : null }])) }; }
  function wallsOf() { try { return typeof walls === 'function' ? walls() : walls; } catch { return null; } }
  function fade(param, value) { param.setTargetAtTime(value, ctx.currentTime, 0.3); }
  function stopVoice(id) {
    const v = voices.get(id); if (!v) return;
    voices.delete(id); fade(v.gain.gain, 0);
    // T-4172: a room's tone is let go with the room (its own small budget, ROOM_TONE_BYTES).
    if (ROOM_TONE.test(id)) buffers.delete(id);
    v.source.onended = () => { v.source.disconnect(); v.filter?.disconnect(); v.gain.disconnect(); v.pan?.disconnect(); };
    v.source.stop(ctx.currentTime + 1.5);
  }
  function statementUrl(asset) {
    // Asked of the music element, or a bare one (never the factory's: one element plays the music).
    if (opusOk == null) { try { opusOk = !!(player ?? new globalThis.Audio()).canPlayType?.('audio/ogg; codecs="opus"'); } catch { opusOk = false; } }
    return new URL(opusOk ? asset.opus : asset.aac, base);
  }
  /** Start a statement (idempotent for the one already under way). */
  function beginStatement(asset, role, under = false) {
    if (statement?.asset.id === asset.id) return;
    stopStatement(1.5);
    const own = generation, s = statement = { asset, role, session, under, source: null, gain: null, handed: false };
    controller ??= new AbortController();
    (async () => {
      const r = await fetcher(statementUrl(asset), { signal: controller.signal });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const bytes = await r.arrayBuffer();
      if (disposed || own !== generation || statement !== s) return null;
      const buffer = await decode(bytes);
      if (buffer.length * buffer.numberOfChannels * 4 > STATEMENT.max_bytes) throw Error('statement exceeds its audio memory budget');
      return buffer;
    })().then(buffer => {
      if (!buffer || disposed || own !== generation || statement !== s || !musicOn) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain(), at = ctx.currentTime;
      source.buffer = buffer; source.connect(gain); gain.connect(music);
      gain.gain.setValueAtTime(0, at);
      if (s.under) gain.gain.linearRampToValueAtTime(STATEMENT.under, at + STATEMENT.under_rise_s);
      else gain.gain.linearRampToValueAtTime(STATEMENT.lead, at + (role === 'closing' ? STATEMENT.rise_s : .05));
      s.source = source; s.gain = gain;
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (statement !== s) return;
        statement = null; played.add(asset.id); steer();
      };
      source.start(at);
      // An opening hands over to the bed for its last seconds, where its own fade lies.
      if (role === 'opening') later(() => { if (statement === s) { s.handed = true; steer(); } }, Math.max(0, buffer.duration - STATEMENT.xfade_s) * 1000);
      report(); steer();
    }).catch(e => {
      if (e?.name === 'AbortError' || statement !== s) return;
      statement = null; unbuffered.add(asset.id); report(`${asset.id}: ${e.message}`); steer();
    });
  }
  /** T-3923: a closing under the last words swells to its lead once they are done. */
  function swellStatement() {
    const s = statement; if (!s?.under) return;
    s.under = false; if (!s.gain) return; // not decoded yet: it begins at its lead
    const at = ctx.currentTime;
    s.gain.gain.cancelScheduledValues(at); s.gain.gain.setValueAtTime(s.gain.gain.value, at);
    s.gain.gain.linearRampToValueAtTime(STATEMENT.lead, at + STATEMENT.rise_s);
  }
  function stopStatement(fade_s = .5) {
    const s = statement; statement = null;
    if (!s?.source) return;
    const at = ctx.currentTime;
    s.gain.gain.cancelScheduledValues(at); s.gain.gain.setTargetAtTime(0, at, fade_s / 4);
    s.source.onended = () => { s.source.disconnect(); s.gain.disconnect(); };
    try { s.source.stop(at + fade_s); } catch { /* already stopped */ }
  }
  /** Stop the element: at once, or (fade_s) fading it away first, its graph freed after. */
  function stopMusic(fade_s = 0) {
    const element = player, node = mediaNode, gain = fader;
    player = null; mediaNode = null; fader = null; track = null; current = null; switching = false;
    if (!element) return;
    element.onended = null; element.onerror = null;
    const free = () => { element.pause(); element.removeAttribute('src'); element.load(); node?.disconnect(); gain?.disconnect(); };
    if (!(fade_s > 0) || element.paused || !gain) { free(); return; }
    gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, fade_s / 4);
    later(free, fade_s * 1000);
  }
  function reset() {
    studio.reset(); studioPlaying = false; lastEye = null; movingUntil = 0;
    habitat.reset(); transport.reset(); work.reset(); overheard.reset(); city.reset(); fair.reset(); steps.reset();
    generation++; controller?.abort(); controller = null; pending = null;
    loads.clear(); targets.clear(); failed.clear(); buffers.clear(); claps.clear(); clapLoads.clear();
    decoder = null;
    for (const id of [...voices.keys()]) stopVoice(id);
    stopStatement(disposed ? .3 : MUSIC_FADE.out_s); unbuffered.clear();
    stopMusic(disposed ? 0 : MUSIC_FADE.out_s); trackIndex = 0; order = null; musicFailed = false;
  }
  async function readCatalog() {
    if (catalog || pending || disposed || (!enabled && !musicOn && !effectsOn) || failed.has('catalog')) return;
    const own = generation; controller ??= new AbortController();
    pending = (async () => {
      try {
        const r = await fetcher(new URL('catalog.json', base), { signal: controller.signal });
        if (!r.ok) throw Error(`HTTP ${r.status}`);
        const value = await r.json();
        if (!disposed && own === generation) { catalog = value; pending = null; update(); }
      } catch (e) {
        if (own === generation) { pending = null; if (e.name !== 'AbortError') { failed.add('catalog'); report(`Audio catalogue: ${e.message}`); } }
      }
    })();
  }
  function startVoice(id, buffer) {
    if (disposed || !enabled || !targets.has(id) || voices.has(id)) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer; source.loop = true; gain.gain.value = 0;
    // T-4037: heard through the walls between, a low-pass the walls set (only where there are walls).
    const filter = walls ? ctx.createBiquadFilter() : null;
    if (filter) { filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = 20000; source.connect(filter); filter.connect(gain); }
    else source.connect(gain);
    const pan = ['river', 'lake'].includes(id) ? ctx.createPanner() : null;
    if (pan) {
      // Distance attenuation is authored below; panner supplies direction only.
      pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
      gain.connect(pan); pan.connect(ambience);
    } else gain.connect(ambience);
    voices.set(id, { source, gain, pan, filter }); source.start(0, Math.random() * buffer.duration);
    applyVoice(id); report();
  }
  function applyVoice(id) {
    const v = voices.get(id), t = targets.get(id); if (!v || !t) return;
    // T-4172: a room's own tone is in the room with the listener, not through its walls.
    const heard = v.filter && !t.room ? wallsHeard(walls, v.pan ? t : null) : null;
    fade(v.gain.gain, t.gain * duck * (heard?.gain ?? 1));
    if (heard) v.filter.frequency.setTargetAtTime(heard.hz, ctx.currentTime, 0.3);
    if (v.pan) {
      for (const axis of ['x', 'y', 'z']) v.pan[`position${axis.toUpperCase()}`].setTargetAtTime(t[axis], ctx.currentTime, 0.15);
    }
  }
  /** T-4161: one thunderclap: its recording (by `variant`), heard `delay_s` after the flash, its
   *  level and top by distance, then through the walls between. Loads the claps at the first one. */
  function playThunder({ distance_m = 3000, delay_s = 0, variant = 0 } = {}) {
    if (disposed || !enabled || !catalog) return;
    const id = THUNDER_IDS[Math.abs(variant | 0) % THUNDER_IDS.length];
    const buffer = claps.get(id);
    if (!buffer) { void loadClaps(); return; }   // the first strike of a storm is seen, not heard
    const heard = thunderHeard(distance_m), walled = walls ? wallsHeard(walls, null) : null;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2;
    filter.frequency.value = Math.min(heard.hz, walled?.hz ?? 20000);
    gain.gain.value = 0.55 * heard.gain * duck * (walled?.gain ?? 1);
    source.connect(filter); filter.connect(gain); gain.connect(ambience);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start(ctx.currentTime + Math.max(0, Math.min(40, Number(delay_s) || 0)));
  }
  async function loadClaps() {
    const own = generation; controller ??= new AbortController();
    for (const id of THUNDER_IDS) {
      if (claps.has(id) || clapLoads.has(id) || failed.has(id)) continue;
      const asset = catalog?.assets.find(a => a.id === id); if (!asset || asset.runtime_enabled === false) continue;
      clapLoads.add(id);
      try {
        const r = await fetcher(new URL(asset.url, base), { signal: controller.signal });
        if (!r.ok) throw Error(`HTTP ${r.status}`);
        const buffer = await decode(await r.arrayBuffer());
        if (own !== generation || disposed) return;
        // Two mono claps of at most 16 s: about 6 MB decoded, held only once a storm has begun.
        if (buffer.duration > 17 || buffer.numberOfChannels !== 1) throw Error('thunder exceeds its audio memory budget');
        claps.set(id, buffer);
      } catch (e) {
        if (own === generation && e.name !== 'AbortError') { failed.add(id); report(`${id}: ${e.message}`); }
      } finally { clapLoads.delete(id); }
    }
  }
  function decode(bytes) {
    if (!decoder) {
      // Shared environmental/habitat decoding stays at the masters'48kHz,
      // independently of a96/192kHz hardware output context.
      const Offline = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
      try { decoder = Offline ? new Offline(1, 1, 48000) : ctx; }
      catch { decoder = ctx; }
    }
    return decoder.decodeAudioData(bytes);
  }
  async function want(id) {
    if (buffers.has(id)) { startVoice(id, buffers.get(id)); return; }
    if (loads.has(id) || failed.has(id) || !catalog) return;
    const asset = catalog.assets.find(a => a.id === id); if (!asset || asset.runtime_enabled === false) return;
    const own = generation; controller ??= new AbortController();
    loads.set(id, true);
    try {
      const r = await fetcher(new URL(asset.url, base), { signal: controller.signal });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const bytes = await r.arrayBuffer();
      if (own !== generation || disposed) return;
      const buffer = await decode(bytes);
      if (own !== generation || disposed) return;
      // Fixed pilot budget: three <=24s mono loops, under 14 MiB decoded.
      if (buffer.duration > 24 || buffer.numberOfChannels !== 1) throw Error('loop exceeds audio memory budget');
      const bytesDecoded = buffer.length * buffer.numberOfChannels * 4;
      // T-4172: a room's tone has its own small budget beside the out-of-doors loops', and is let go
      // when the visitor leaves the room (stopVoice), so going indoors never crowds out the river.
      const room = ROOM_TONE.test(id);
      const held = [...buffers.entries()].filter(([k]) => ROOM_TONE.test(k) === room).reduce((n, [, b]) => n + b.length * b.numberOfChannels * 4, 0);
      if (bytesDecoded + held > (room ? ROOM_TONE_BYTES : 14 * 1024 * 1024))
        throw Error(`decoded cache exceeds ${room ? 'the room tone' : '14 MiB audio memory'} budget`);
      buffers.set(id, buffer); startVoice(id, buffer);
    } catch (e) {
      if (own === generation && e.name !== 'AbortError') { failed.add(id); report(`${id}: ${e.message}`); }
    } finally { if (own === generation) loads.delete(id); }
  }
  // One gesture-unlocked streaming element plays everything, the era's playlist and the
  // jaunts' score alike: an iPhone lets only an element a tap has started play on later.
  function attempt() {
    const element = player, own = generation, id = ++attemptId;
    element.src = new URL(fallback ? track.aac : track.opus, base).href;
    element.play().catch(e => {
      if (own !== generation || player !== element || id !== attemptId) return;
      // The rejected Opus play promise can arrive after onerror has already
      // started AAC. Only the current attempt may stop or replace playback.
      if (e.name === 'NotSupportedError') fail(e);
      else if (e.name === 'NotAllowedError') { stopMusic(); blocked = true; report(); }
      else { report(`Music playback: ${e.message}`); stopMusic(); musicFailed = true; }
    });
  }
  function fail(e) {
    if (!fallback) { fallback = true; attempt(); }
    else { report(`Music unavailable: ${track.title}: ${e?.message ?? 'media error'}`); stopMusic(); musicFailed = true; }
  }
  function begin(asset, loop) {
    track = asset; player.loop = !!loop;
    fallback = !player.canPlayType('audio/ogg; codecs="opus"');
    attempt(); report();
  }
  function ensurePlayer() {
    if (player) return;
    const element = player = media(); element.preload = 'none'; element.crossOrigin = 'anonymous';
    mediaNode = ctx.createMediaElementSource(element); fader = ctx.createGain(); fader.gain.value = 1;
    mediaNode.connect(fader); fader.connect(music);
    const own = generation;
    element.onerror = () => {
      if (own !== generation || player !== element) return;
      fail(element.error);
    };
    element.onended = () => {
      if (disposed || !musicOn || own !== generation || player !== element) return;
      // A one-shot score cue that ends is heard; the jaunt moves on to what it wants next.
      if (current?.kind === 'cue') { played.add(current.asset.id); current = null; steer(); return; }
      // Keep the gesture-unlocked streaming element and its graph connection.
      // Advance immediately, then wrap within this era; no full-playlist preload.
      // A shuffled era deals a new order at the wrap, never repeating the last track.
      const list = musicFor(catalog, year), shuffle = (catalog.music_shuffle_eras ?? []).includes(String(year));
      if (!list.length) return;
      if (order?.length !== list.length) { order = playlistOrder(list.length, shuffle, random); trackIndex = -1; }
      trackIndex = (trackIndex + 1) % order.length;
      if (!trackIndex && shuffle) order = playlistOrder(list.length, true, random, order.at(-1));
      begin(list[order[trackIndex]], false);
    };
  }
  function wanted() {
    // A statement sounding keeps the element quiet under it, but for an opening's last seconds,
    // when the bed comes up beneath it (heard: the plan moves on past it).
    if (statement && !statement.handed) return { kind: 'quiet', under: statement.role };
    const heard = statement?.handed ? new Set([...played, statement.asset.id]) : played;
    const cue = scoreCueFor(catalog, jaunt, heard);
    if (cue?.quiet) return { kind: 'quiet' };
    if (cue?.asset.score_statement && !unbuffered.has(cue.asset.id)) return { kind: 'quiet', under: cue.role };
    if (cue) return { kind: 'cue', asset: cue.asset, loop: cue.loop, role: cue.role, rise: !!statement?.handed };
    // T-3865: no jaunt cue: the roam's own bed, where the year gives its roams one.
    const bed = jaunt ? null : roamCueFor(catalog, year, roam);
    if (bed) return { kind: 'cue', asset: bed.asset, loop: true, role: 'roam' };
    return musicFor(catalog, year).length ? { kind: 'era' } : { kind: 'quiet' };
  }
  function start(want) {
    current = want;
    if (want.kind === 'quiet') { if (player && !player.paused) player.pause(); report(); return; }
    ensurePlayer();
    // Everything the element starts rises from silence: under an opening's last seconds over its
    // crossfade, otherwise over MUSIC_FADE.in_s.
    fader.gain.cancelScheduledValues(ctx.currentTime); fader.gain.setValueAtTime(0, ctx.currentTime);
    fader.gain.setTargetAtTime(1, ctx.currentTime, (want.rise ? STATEMENT.xfade_s : MUSIC_FADE.in_s) / 4);
    if (want.kind === 'cue') { begin(want.asset, want.loop); return; }
    const list = musicFor(catalog, year), shuffle = (catalog.music_shuffle_eras ?? []).includes(String(year));
    if (order?.length !== list.length) { order = playlistOrder(list.length, shuffle, random); trackIndex = 0; }
    begin(list[order[trackIndex % order.length]], false);
  }
  /** T-3710: bring the player to what is wanted now. A change of cue dips the fader over about
   * a second and starts the next one rising, never a cut; a closing cue is never cut short, so
   * its cadence lands even when the visitor closes the card. */
  function steer() {
    if (disposed || !musicOn || !catalog || studioPlaying) return;
    // A statement the jaunt wants now begins (an opening at the start, a closing on Outing
    // complete); an opening still sounding ends with its outing, a closing never is cut.
    const cue = scoreCueFor(catalog, jaunt, played);
    if (cue?.asset?.score_statement && !unbuffered.has(cue.asset.id) && !played.has(cue.asset.id)
      && !(statement?.role === 'closing')) beginStatement(cue.asset, cue.role, !!cue.under);
    // T-3923: an opening, or a closing still under the last words, ends with its outing, fading.
    else if (statement && statement.session !== session && (statement.role === 'opening' || statement.under)) stopStatement(STATEMENT.end_s);
    else if (statement?.role === 'closing' && statement.under && cue?.asset?.id === statement.asset.id && !cue.under) swellStatement();
    if (musicFailed || switching || blocked) return;
    const want = wanted();
    if (current && current.kind === want.kind && (want.kind !== 'cue' || current.asset.id === want.asset.id)) return;
    if (!player) { if (want.kind !== 'quiet') start(want); return; }
    const sounding = !player.paused && current && current.kind !== 'quiet';
    if (sounding && current.kind === 'cue' && current.role === 'closing') return;
    if (!sounding) { start(want); return; }
    switching = true;
    const own = generation, element = player;
    // Under a statement the bed goes slowly, a crossfade rather than a dip.
    const slow = want.kind === 'quiet' && want.under, out_s = slow ? STATEMENT.xfade_s : MUSIC_FADE.out_s;
    fader.gain.cancelScheduledValues(ctx.currentTime); fader.gain.setValueAtTime(fader.gain.value, ctx.currentTime);
    fader.gain.setTargetAtTime(0, ctx.currentTime, out_s / 4);
    later(() => {
      if (disposed || own !== generation || player !== element) return;
      switching = false;
      const next = wanted();
      if (current && current.kind === next.kind && (next.kind !== 'cue' || current.asset.id === next.asset.id)) {
        fader.gain.setTargetAtTime(1, ctx.currentTime, MUSIC_FADE.in_s / 4); return;
      }
      start(next);
    }, out_s * 1000);
  }
  function playMusic() { steer(); }

  // Keep the ordinary score sounding through any network or decode delay. Only
  // yield the music bus once the replacement is ready. Existing local sounds,
  // the visitor's mixer and the narrator's ducking all remain in the graph.
  function syncStudio(env, water, distance) {
    const eye = env.camera?.position, t = ctx.currentTime;
    if (eye && (!lastEye || Math.hypot(eye.x - lastEye.x, eye.z - lastEye.z) >= .25)) {
      if (lastEye) movingUntil = t + 1.8;
      lastEye = { x: eye.x, z: eye.z };
    }
    const active = inTown && (musicOn || enabled);
    const playing = studio.sync({ year, jaunt, trek: env.trek ?? null, roam, water, distance,
      rain: env.weather?.rain ?? 0, room: !!env.room, night: env.sunElevation < 0,
      moving: t < movingUntil, crowd: active ? env.crowd ?? 0 : 0, duck,
      active, musicOn: active && musicOn, fxOn: active && enabled });
    if (playing && !studioPlaying) {
      stopStatement(MUSIC_FADE.out_s);
      stopMusic(MUSIC_FADE.out_s);
    }
    studioPlaying = !!playing;
  }
  function placeListener(camera) {
    const eye = camera.position, q = camera.quaternion;
    if (!q || !ctx.listener.positionX) return;
    // Camera looks along local -Z, up local +Y; Three and Web Audio both use Y-up.
    const l = ctx.listener, t = ctx.currentTime;
    l.positionX.setTargetAtTime(eye.x, t, .05); l.positionY.setTargetAtTime(eye.y, t, .05); l.positionZ.setTargetAtTime(eye.z, t, .05);
    l.forwardX.setTargetAtTime(-2*(q.x*q.z+q.w*q.y), t, .05); l.forwardY.setTargetAtTime(-2*(q.y*q.z-q.w*q.x), t, .05); l.forwardZ.setTargetAtTime(-(1-2*(q.x*q.x+q.y*q.y)), t, .05);
    l.upX.setTargetAtTime(2*(q.x*q.y-q.w*q.z), t, .05); l.upY.setTargetAtTime(1-2*(q.x*q.x+q.z*q.z), t, .05); l.upZ.setTargetAtTime(2*(q.y*q.z+q.w*q.x), t, .05);
  }
  function update() {
    if (disposed || (!enabled && !musicOn && !effectsOn)) {
      habitat.sync({ enabled: false, year, duck }); transport.sync({ enabled: false, year, duck }); city.sync({ enabled: false, year, duck }); fair.sync({ enabled: false, year, duck }); steps.sync({ enabled: false, year }); return;
    }
    const env = environment() ?? {}, camera = env.camera;
    // T-4037: where the listener is (indoors, in a stockade, a tunnel, a cab), four times a second.
    if ((enabled || effectsOn) && camera) { try { wallsOf()?.tick?.(camera.position); } catch { /* heard as out of doors */ } }
    if (!catalog) { void readCatalog(); return; }
    if ((enabled || effectsOn) && camera) {
      placeListener(camera);
    }
    // Music can respond to the shoreline even with the ambience slider down.
    const wet = enabled || musicOn ? nearbyWater(env.terrain, camera?.position) : null;
    const kind = waterKind(wet, env.terrain, catalog.water_zones?.[year]);
    syncStudio(env, kind, wet?.distance ?? Infinity);
    if (enabled && camera) {
      const eye = camera.position;
      targets = new Map();
      // T-3586: the leaf rustle swells with the gust where the listener stands, the
      // same gust that bends the crowns and grass round them; never above its old level.
      const wind = windGain(year, env.season, kind, wet?.distance) * windGustGain(gustAtScene(eye.x, eye.z));
      if (wind > 0) targets.set('wind', { gain: wind });
      // T-4161: the rain, wherever weather.js has it falling (muffled through walls like any bed).
      const rain = rainGain(env.weather?.rain);
      if (rain > 0 && catalog.assets.find(a => a.id === RAIN_ID)?.runtime_enabled !== false) targets.set(RAIN_ID, { gain: rain });
      // And each lightning strike's thunder, struck when its sound reaches the listener.
      for (const strike of env.weather?.takeThunder?.() ?? []) playThunder(strike);
      // A recording rejected in listening review remains auditionable in the
      // library, but cannot imply water movement absent from the scene.
      if ((kind === 'river' || kind === 'lake') && catalog.assets.find(a => a.id === kind)?.runtime_enabled !== false)
        targets.set(kind, { ...wet, gain: (kind === 'lake' ? .32 : .22) * (1 - wet.distance / 64) ** 2 });
      // T-4172 (L16): the room the visitor stands in, its own sound by its kind (room-tone.js).
      const tone = roomToneFor(catalog, year, env.room ?? null, monthOf(env.time?.date));
      if (tone) targets.set(tone.id, { gain: tone.gain, room: true });
      for (const id of [...voices.keys()]) if (!targets.has(id)) stopVoice(id);
      for (const id of targets.keys()) { void want(id); applyVoice(id); }
    } else {
      targets.clear();
      for (const id of [...voices.keys()]) stopVoice(id);
    }
    habitat.sync({ enabled, year, duck });
    city.sync({ enabled, year, duck });
    // The Midway and concert stands yield only to audible music. A muted,
    // blocked or unavailable score should not take away the fair's own sound.
    const scorePlaying = musicOn && musicLevel > 0 && (studioPlaying || !!statement?.source
      || (current?.kind === 'cue' && player?.paused === false && !blocked && !musicFailed));
    fair.sync({ enabled, year, duck, scorePlaying });
    transport.sync({ enabled: effectsOn, year, duck });
    steps.sync({ enabled: effectsOn, year });
    if (effectsOn && footing) steps.ready(footing);
    overheard.sync(effectsOn && duck === 1 && !jaunt && (!roam || roam.kind === 'city'), year, env);
    playMusic();
  }
  return {
    sync({ active, inTown: visiting = true, ambienceOn, effectsOn: wantsEffects, musicOn: wantsMusic, year: nextYear, musicLevel: level = .4, jaunt: nextJaunt = null, roam: nextRoam = null } = {}) {
      if (disposed) return;
      // T-3865: the roam under way ({ kind, at }), for its bed when no jaunt plays.
      inTown = !!active && !!visiting;
      roam = nextRoam?.kind ? nextRoam : null;
      // T-3710: the jaunt under way, if any ({ id, version_of, phase, stop, session }).
      jaunt = nextJaunt?.id ? nextJaunt : null;
      const outing = jaunt ? `${jaunt.id}#${jaunt.session ?? ''}` : null;
      if (outing !== session) { session = outing; played = new Set(); }
      const next = String(nextYear ?? '');
      if (year !== next) { reset(); year = next; }
      const nextEnabled = !!active && !!ambienceOn, nextMusic = !!active && !!wantsMusic;
      const nextEffects = !!active && !!wantsEffects && !!effects;
      if ((!nextEnabled && !nextMusic && !nextEffects) && (enabled || musicOn || effectsOn)) reset();
      enabled = nextEnabled; musicOn = nextMusic; effectsOn = nextEffects; musicLevel = level;
      if (!effectsOn) work.reset();
      fade(music.gain, Math.min(1, Math.max(0, level)) ** 2 * .5 * duck);
      if (!enabled) { targets.clear(); for (const id of [...voices.keys()]) stopVoice(id); }
      if (!musicOn) { stopMusic(MUSIC_FADE.out_s); stopStatement(MUSIC_FADE.out_s); musicFailed = false; blocked = false; }
      update();
    },
    update,
    transportFrame({ active = true } = {}) {
      transport.frame?.({ enabled: active && effectsOn && !disposed, year });
    },
    /** T-4956: once a drawn frame, where the visitor stands (main.js footing); null while held. */
    stepFrame(active, at, dt, camera) {
      const heard = active && effectsOn && !disposed;
      footing = heard ? at : null;
      steps.frame(footing, dt);
      // A team or a passer-by goes by smoothly only if the listener turns and walks smoothly too.
      if (heard && camera && ctx.currentTime - listenerAt > .06 && transport.passing) { listenerAt = ctx.currentTime; placeListener(camera); }
    },
    workFrame({ active = true } = {}) {
      if (!active || !effectsOn || disposed) { work.frame({ enabled: false }); return; }
      work.frame({ ...workEnvironment(), enabled: true });
    },
    // Future narration can duck both buses without coupling to a voice provider.
    setSpeechActive(on) { if (on) overheard.reset(); duck = on ? .3 : 1; habitat.setDuck(duck); transport.setDuck(duck); work.setDuck(duck); city.setDuck(duck); fair.setDuck(duck); steps.setDuck(duck); fade(music.gain, musicLevel ** 2 * .5 * duck); for (const id of voices.keys()) applyVoice(id); },
    /** T-3922: inside a tap, music a refused play left waiting starts again. */
    unblock() { if (!blocked || disposed) return; blocked = false; steer(); },
    get state() { return state(); },
    dispose() { disposed = true; enabled = false; musicOn = false; effectsOn = false; reset(); studio.dispose(); habitat.dispose(); transport.dispose(); work.dispose(); city.dispose(); fair.dispose(); steps.dispose(); },
  };
}
