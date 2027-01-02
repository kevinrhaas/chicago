// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fair-audio-1893.js — the World's Columbian Exposition, heard (T-4416).
 *
 * The owner, 2026-12-18: "No sound and no night lighting for 1893 at all." Every sound here is owned
 * by something the scene draws (docs/AUDIO.md, activity contract), and each is a recording, never a
 * synthesized tone (assets/audio/intake.json, licences in assets/LICENSES.md):
 *
 *   the crowd      talk from the people drawn about the listener (crowd.js heard and the near figures),
 *                  silent for a pair or a knot, full in a throng, as 1871's street talk is (city-audio.js).
 *   footsteps      many feet on the paved walks, from the people drawn close about the listener.
 *   the launches   the electric launches' motors (Barrett 1894 pp. 385-388: fifty launches on the
 *                  lagoons), heard from a launch under way; a launch moored at its landing is silent.
 *   the Midway     music from the villages the Midway draws, each heard from its own building (the
 *                  Street in Cairo, Algeria and Tunis, the Javanese village), and the barkers calling
 *                  at the shows' fronts; "the glare of lights, hurrying feet, and the din of barbaric
 *                  music" (Report of the President, 1898, p. 248).
 *   the bands      concerts at the two band stands in the Court of Honor, east of the Administration
 *                  Building, the bands "alternated in the concert" while the crowds swayed "backward and
 *                  forward from one stand to another" (Report p. 253); and in the evening "a concert at
 *                  the band stand east of the center of the Manufactures Building on the shore of the
 *                  lake" (p. 248). Evening concerts only once the fair kept open at night (from June).
 *                  T-4428: each band plays its own 4 July 1893 programme, in its order. T-4431: on
 *                  other days, a programme of the day drawn from its own numbers, Sousa's marches and
 *                  the other bands' (dayProgramme).
 *   the trains     T-4441: the Intramural's electric cars, the Alley L's and the Illinois Central's
 *                  steam trains and the downtown cable cars, each heard from its own nearest car under
 *                  way (old film-library recordings, CC0); a train standing at a platform is silent.
 *   the fireworks  the reports of the shows fired from the platform in the lake (fireworks-1893.js), held
 *                  to the bursts drawn and heard late by the sound's travel (T-4428).
 *
 * Recordings are catalogued proxies (a picnic crowd's walla, a courtyard's footsteps, an electric
 * ferry's motor, a Cairo bazaar, a Marrakesh snake charmer's band, a Yogyakarta gamelan, a vintage
 * carnival's barkers) and two Sousa marches of 1892 played by the United States Marine Band. Liberty
 * L-1893-sound-4416: the levels, reaches, the concert hours and the band's programme are listening
 * and scheduling choices, not records.
 */
import { wallsHeard } from './sound-walls.js';
import { CITY_1893, isDistrict1893 } from './districts-1893.js';

export const FAIR_AUDIO_LIMITS = Object.freeze({ sourceSeconds: 28, decodedBytes: 18 * 1024 * 1024, evictBytes: 9 * 1024 * 1024,
  loops: 8, bandVoices: 2 });
export const FAIR_MODES = Object.freeze(['fair-crowd', 'fair-footsteps', 'launch-hum', 'midway-music', 'midway-calls', 'band-concert',
  'fireworks', 'train-run']);
const finite = Number.isFinite;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const point = (p) => !!p && [p.x, p.y, p.z].every(finite);

// Only these recorded proxies travel between districts or dates. The
// Midway, band concerts and fireworks stay at the 1893 exposition.
const gatherings = { 'crowd-walla-1893': 'fair-crowd' };
const visitors = { ...gatherings, 'fair-footsteps-1893': 'fair-footsteps' };
const district = {
  '1812': gatherings, '1835': gatherings,
  '1893_downtown': { ...visitors, 'train-cable-1893': 'train-run' },
  ...Object.fromEntries(CITY_1893.map((id) => [id, visitors])),
  '1933': { ...visitors, 'launch-hum-1893': 'launch-hum', 'train-intramural-1893': 'train-run' },
};
export function fairPlacements(catalog, year) {
  const out = { music: [], bands: [], fireworks: {}, trains: [] };
  const scene = isDistrict1893(year) ? '1893' : String(year);
  if (scene !== '1893' && !Object.hasOwn(district, year)) return out;
  const shared = district[year];
  for (const a of catalog?.assets ?? []) {
    const p = a.scene_placement;
    if (shared && (shared[a.id] !== p?.mode || a.license !== 'CC0-1.0')) continue;
    if (a.runtime_enabled !== true || !a.approved_eras?.includes(scene) || !FAIR_MODES.includes(p?.mode)
      || !(p.scene === scene || (Array.isArray(p.scenes) && p.scenes.includes(scene)))
      || typeof a.url !== 'string' || !a.delivery?.sha256 || !finite(p.gain) || p.gain <= 0 || p.gain > .4) continue;
    const placed = { asset: a, ...p };
    if (p.mode === 'midway-music') out.music.push(placed);
    else if (p.mode === 'band-concert') out.bands.push(placed);
    else if (p.mode === 'train-run') { if (Array.isArray(p.runs) && p.runs.length) out.trains.push(placed); }
    else if (p.mode === 'fireworks') { if (p.role === 'show' || p.role === 'finale') out.fireworks[p.role] ??= placed; }
    else out[p.mode] ??= placed;
  }
  return out;
}

/** The day whose printed programmes we have (Chicago Herald, New York Herald, Chicago Tribune, as gathered
 *  in "Fourth at the Fair, Part 16"). */
export const PRINTED_DAY = '1893-07-04';
const PROGRAMME_LENGTH = 8;

/** One band's programme: the pieces it plays (`bands[band]` set), in their programme order. A piece that
 *  names no band is in every band's programme, after the named ones. On another day (T-4431) the papers
 *  print no programme we hold: see dayProgramme. */
export function bandProgramme(pieces, band, date = null) {
  const d = String(date ?? '').slice(0, 10);
  if (/^1893-\d\d-\d\d$/.test(d) && d !== PRINTED_DAY) return dayProgramme(pieces, band, d);
  const named = pieces.filter((p) => p.bands && Number.isFinite(p.bands[band])).sort((a, b) => a.bands[band] - b.bands[band]);
  return named.length || pieces.some((p) => p.bands) ? named : pieces.slice();
}

/** T-4431: a band's numbers on a day with no printed programme: eight, drawn in that day's own order from
 *  the band's own 4 July numbers (one in two at least), Sousa's marches every band played (`repertoire`)
 *  and the other bands' numbers (the overtures, waltzes and marches all the period's bands carried). The
 *  same day always gives the same programme; each band's differs (L-1893-band-days-4431). */
export function dayProgramme(pieces, band, date) {
  let h = 2166136261;
  for (const ch of `${date}:${band}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const own = shuffle(pieces.filter((p) => p.bands && Number.isFinite(p.bands[band])));
  const rest = shuffle(pieces.filter((p) => !(p.bands && Number.isFinite(p.bands[band]))));
  const n = Math.min(PROGRAMME_LENGTH, own.length + rest.length), mine = Math.min(own.length, Math.ceil(n / 2));
  // the band's own numbers interleaved with the rest, a march to open where one is to hand
  const picked = shuffle([...own.slice(0, mine), ...rest.slice(0, n - mine)]);
  const opener = picked.findIndex((p) => p.repertoire);
  if (opener > 0) picked.unshift(...picked.splice(opener, 1));
  return picked;
}

/** Minutes after midnight of 'HH:MM', or null. */
export function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ''));
  return m ? +m[1] * 60 + +m[2] : null;
}
/** Whether `hhmm` falls in any of `windows` ([['HH:MM', 'HH:MM'], ...]). */
export function within(hhmm, windows) {
  const t = minutesOf(hhmm);
  if (t === null) return false;
  return (windows ?? []).some(([a, b]) => { const s = minutesOf(a), e = minutesOf(b); return s !== null && e !== null && t >= s && t < e; });
}

/** A source heard at `d` metres: { gain, lowpassHz }, or null beyond its reach. Falls off past `half_m`,
 *  fades out over the last third of `max_distance_m`, its top dulled with distance. */
export function heardAt(p, d) {
  if (!p || !finite(d)) return null;
  const reach = p.max_distance_m ?? 150;
  if (d >= reach) return null;
  const gain = p.gain / (1 + d / (p.half_m ?? 20)) * (1 - smooth((d - reach * .66) / (reach * .34)));
  if (gain < .002) return null;
  const top = p.lowpass_hz ?? [14000, 1200];
  return { gain, lowpassHz: Math.round(top[0] * (top[1] / top[0]) ** smooth(d / (p.lowpass_far_m ?? reach))) };
}

/** A crowd's share of its level from `people` (each counted 1 - d/radius): silent up to `people_few`
 *  (a pair or a knot is heard as itself, never as a crowd), full at `people_full`. */
export function crowdShare(p, people) {
  if (!p || !finite(people) || people <= 0) return 0;
  const few = p.people_few ?? 0, full = Math.max(few + 1, p.people_full ?? 20);
  return smooth((people - few) / (full - few));
}

/** Where things stand, from the scene's own context document: each Midway building's middle, and the
 *  band stands (the Court of Honor's two, as fair_furnishings 'bandstand' rows, and the lake shore's). */
export function fairSites(doc, groundAt = () => 0) {
  const at = (e, n, up = 0) => { const g = groundAt(e, n); return { x: e, y: (finite(g) ? g : 0) + up, z: -n, e, n }; };
  const buildings = new Map();
  for (const district of doc?.fair_districts ?? []) {
    for (const b of district.buildings ?? []) {
      const pts = (b.parts ?? []).flatMap((part) => part.pts ?? []);
      if (!pts.length) continue;
      const e = pts.reduce((s, p) => s + p[0], 0) / pts.length, n = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      buildings.set(b.id, at(e, n, 3));
    }
  }
  const court = (doc?.fair_furnishings ?? []).filter((r) => r[0] === 'bandstand').map((r, i) => ({ id: `court-${i}`, ...at(r[1], r[2], 3) }));
  const lake = buildings.get('lakefront_music_stand');
  return { buildings, court, lake: lake ? { id: 'lakefront', ...lake } : null };
}

/** Read the positions of actual 1933 services. Only moving launches and
 * electric rail vehicles have a corresponding recording. */
export function transport1933(services) {
  const launches = [], trains = [];
  for (const service of services ?? []) {
    let cars;
    try { cars = service.cars?.() ?? []; } catch { continue; }
    for (const car of cars) {
      if (!car || car.still || !finite(car.speed) || !car.speed) continue;
      const b = car.body ?? car;
      const at = { x: b.e ?? car.e, y: (b.y ?? car.y ?? 0) + 1.5, z: -(b.n ?? car.n), speed: Math.abs(car.speed) };
      if (!point(at)) continue;
      if (car.word === 'launch') launches.push(at);
      else if (car.word === 'streetcar' || car.id === 'ic_suburban_local' || /^crt_local_\d+$/.test(car.id))
        trains.push({ kind: 'electric', ...at });
    }
  }
  return { launches, trains };
}

/** The nearest launch under way (`launches`: { x, y, z, speed }), heard. A moored launch is silent. */
export function launchHeard(p, launches, eye) {
  if (!p || !point(eye)) return null;
  let best = null;
  for (const l of launches ?? []) {
    if (!point(l) || !(l.speed >= (p.moving_mps ?? .4))) continue;
    const d = Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z);
    if (!best || d < best.d) best = { ...l, d };
  }
  const heard = best && heardAt(p, best.d);
  if (!heard) return null;
  // The motor works harder with the launch's speed: full at `full_mps`.
  return { ...heard, gain: heard.gain * (.55 + .45 * clamp(best.speed / (p.full_mps ?? 3), 0, 1)), at: { x: best.x, y: best.y, z: best.z } };
}

/** T-4441: the nearest of a placement's trains under way (`trains`: { kind, x, y, z, speed }, the fair's
 *  runs' own cars; `p.runs` names the kinds it is heard from), heard from where it is, harder with its
 *  speed. A train standing at a platform is silent. */
export function trainHeard(p, trains, eye) {
  if (!p || !point(eye)) return null;
  let best = null;
  for (const c of trains ?? []) {
    if (!point(c) || !p.runs?.includes(c.kind) || !(c.speed >= (p.moving_mps ?? .5))) continue;
    const d = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
    if (!best || d < best.d) best = { ...c, d };
  }
  const heard = best && heardAt(p, best.d);
  if (!heard) return null;
  return { ...heard, gain: heard.gain * (.4 + .6 * clamp(best.speed / (p.full_mps ?? 8), 0, 1)), at: { x: best.x, y: best.y, z: best.z } };
}

/** The fireworks heard from `fw` (fireworks-1893.js state: { on, clock, finale, at }) at `eye`: the
 *  recording for the part of the show under way ('show' or 'finale'), its level, and where in its loop it
 *  should be, late by the sound's travel from the platform. Null when no show is on, the first reports
 *  have not yet arrived, or the platform is out of hearing. */
export function fireworksHeard(pl, fw, eye) {
  if (!fw?.on || !point(fw.at) || !point(eye) || !finite(fw.clock)) return null;
  const role = fw.finale ? 'finale' : 'show', p = pl?.[role] ?? pl?.show;
  if (!p) return null;
  const d = Math.hypot(fw.at.x - eye.x, fw.at.y - eye.y, fw.at.z - eye.z);
  const heard = heardAt(p, d);
  const late = d / (p.speed_of_sound_mps ?? 343);
  if (!heard || fw.clock < late) return null;
  return { p, role, ...heard, at: fw.at, late, offset: fw.clock - late };
}

/** The concert in force at `hhmm` on `date` for a programme ('court' or 'lake'), or null. Both play by day
 *  (the 4 July 1893 programmes: the Chicago Band at 1:30, the Cincinnati Band at the lake at 2:30) and, from
 *  the night the fair first kept open (`evening_from`), in the evening. */
export function concertNow(p, programme, hhmm, date) {
  if (!p) return null;
  const evening = !date || String(date) >= (p.evening_from ?? '1893-06-01');
  if ((programme === 'court' || programme === 'lake') && within(hhmm, p.day_windows)) return 'day';
  if (evening && within(hhmm, p.evening_windows)) return 'evening';
  return null;
}

export function createFairAudio({ ctx, output, catalog, environment, decodeAudio, walls = null,
  fetcher = globalThis.fetch?.bind(globalThis), base = new URL('../audio/', import.meta.url), onError = () => {} } = {}) {
  let disposed = false, active = false, year = '', generation = 0, duck = 1, controller = null, sites = null, sitesDoc = null;
  const buffers = new Map(), loads = new Set(), failed = new Set(), voices = new Map(), errors = new Set(), numbers = new Set();
  const programmes = new Map();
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
    for (const n of numbers) { try { n.source.stop(); } catch { /* ended */ } }
    numbers.clear(); programmes.clear(); buffers.clear(); loads.clear(); failed.clear();
  }
  async function load(asset) {
    if (buffers.has(asset.id) || loads.has(asset.id) || failed.has(asset.id) || !fetcher || !decodeAudio) return;
    const own = generation; controller ??= new AbortController(); loads.add(asset.id);
    try {
      const r = await fetcher(new URL(asset.url, base), { signal: controller.signal });
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const raw = await r.arrayBuffer(); if (own !== generation || disposed) return;
      const buffer = await decodeAudio(raw); if (own !== generation || disposed) return;
      if (buffer.numberOfChannels !== 1 || buffer.duration > FAIR_AUDIO_LIMITS.sourceSeconds + .01) throw Error('recording exceeds the fair audio budget');
      if (bytes() + buffer.length * 4 > FAIR_AUDIO_LIMITS.decodedBytes) throw Error('decoded fair audio exceeds its budget');
      buffers.set(asset.id, buffer);
    } catch (e) {
      if (own === generation && e.name !== 'AbortError') { failed.add(asset.id); report(`${asset.id}: ${e.message}`); }
    } finally { if (own === generation) loads.delete(asset.id); }
  }
  function voice(buffer, target, loop) {
    const source = ctx.createBufferSource(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
    source.buffer = buffer; source.loop = loop; gain.gain.value = 0;
    filter.type = 'lowpass'; filter.Q.value = Math.SQRT1_2; filter.frequency.value = target.lowpassHz ?? 18000;
    source.connect(filter); filter.connect(gain);
    let pan = null;
    if (target.at) {
      pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.rolloffFactor = 0;
      for (const axis of ['x', 'y', 'z']) pan[`position${axis.toUpperCase()}`].value = target.at[axis];
      gain.connect(pan); pan.connect(output);
    } else gain.connect(output);
    return { source, gain, filter, pan };
  }
  function ease(v, target) {
    const heard = walls && target.at ? wallsHeard(walls, target.at) : null;
    v.gain.gain.setTargetAtTime(target.gain * duck * (heard?.gain ?? 1), ctx.currentTime, .5);
    const top = Math.min(finite(target.lowpassHz) ? target.lowpassHz : 18000, heard?.hz ?? Infinity);
    v.filter.frequency.setTargetAtTime(top, ctx.currentTime, .5);
    if (v.pan && target.at) for (const axis of ['x', 'y', 'z']) v.pan[`position${axis.toUpperCase()}`].setTargetAtTime(target.at[axis], ctx.currentTime, .4);
  }
  /** A loop voice for `key` at `target` ({ gain, at?, lowpassHz? }), started or eased to it. */
  function loop(key, p, target, wanted) {
    if (!p || !target || target.gain < .002) { stop(key); return; }
    wanted.add(p.asset.id);
    const buffer = buffers.get(p.asset.id);
    if (!buffer) { void load(p.asset); return; }
    let v = voices.get(key);
    if (!v) {
      if (voices.size >= FAIR_AUDIO_LIMITS.loops) return;
      v = voice(buffer, target, true); voices.set(key, v);
      v.source.start(0, Math.random() * buffer.duration);
    }
    ease(v, target);
  }
  /** The fireworks: one looping voice for the part of the show under way, its place in the loop held to
   *  the show's clock (less the sound's travel), so each burst drawn is answered by its own report. */
  function fireworks(pl, fw, eye, wanted) {
    const heard = fireworksHeard(pl, fw, eye);
    for (const role of ['show', 'finale']) if (role !== heard?.role) stop(`fireworks:${role}`);
    if (!heard) return;
    const key = `fireworks:${heard.role}`;
    wanted.add(heard.p.asset.id);
    const buffer = buffers.get(heard.p.asset.id);
    if (!buffer) { void load(heard.p.asset); return; }
    const dur = buffer.duration, want = ((heard.offset % dur) + dur) % dur;
    let v = voices.get(key);
    if (v) {
      // Drifted from the show (a dropped frame, a jump in the clock): start it again in its place.
      const at = (((ctx.currentTime - v.t0) % dur) + dur) % dur, off = Math.abs(at - want);
      if (Math.min(off, dur - off) > .5) { stop(key, true); v = null; }
    }
    if (!v) {
      if (voices.size >= FAIR_AUDIO_LIMITS.loops) return;
      v = voice(buffer, heard, true); voices.set(key, v);
      v.t0 = ctx.currentTime - want;
      v.source.start(0, want);
    }
    ease(v, heard);
  }
  /** The bands: each programme plays one number at a time, a piece from the start with its own fade, then
   *  rests `rest_s`. Each band plays its own programme in its order (`bands: { chicago: 1, ... }` on each
   *  piece, the place in that band's 4 July 1893 programme): the Court of Honor's two bands take the numbers
   *  in turn, the Chicago Band from the south stand and the Iowa State Band from the north; the Cincinnati
   *  Band plays the lake shore pavilion. A piece with no `bands` is in every programme. */
  function concerts(bands, eye, time, wanted) {
    const p0 = bands[0];
    // A number past its end is let go even if its `ended` event never came (a suspended context).
    for (const n of numbers) if (ctx.currentTime > n.endAt + 1) { numbers.delete(n); for (const x of [n.source, n.filter, n.gain, n.pan]) x?.disconnect(); }
    const progs = [];
    const court = [...sites.court].sort((a, b) => a.n - b.n);
    if (court.length) progs.push({ key: 'court', turns: court.length > 1 ? [['chicago', court[0]], ['iowa', court[court.length - 1]]] : [['chicago', court[0]]] });
    if (sites.lake) progs.push({ key: 'lake', turns: [['cincinnati', sites.lake]] });
    for (const prog of progs) {
      const when = concertNow(p0, prog.key, time?.hhmm, time?.date);
      const near = Math.min(...prog.turns.map(([, s]) => Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z)));
      let state = programmes.get(prog.key);
      if (!when || near > (p0.max_distance_m ?? 400)) { programmes.delete(prog.key); continue; }
      const lists = prog.turns.map(([band]) => bandProgramme(bands, band, time?.date));
      if (!state) { state = { n: Math.floor(Math.random() * 2), idx: prog.turns.map(() => Math.floor(Math.random() * 3)), next: ctx.currentTime + 1 }; programmes.set(prog.key, state); }
      // Only each band's next number is kept decoded: the programme's other pieces may be let go.
      lists.forEach((list, t) => { if (list.length) wanted.add(list[state.idx[t] % list.length].asset.id); });
      if (ctx.currentTime < state.next) continue;
      const turn = state.n % prog.turns.length, list = lists[turn];
      if (!list.length) { state.n++; continue; }
      const piece = list[state.idx[turn] % list.length], [band, stand] = prog.turns[turn];
      const buffer = buffers.get(piece.asset.id);
      if (!buffer) { void load(piece.asset); continue; }
      if (numbers.size >= FAIR_AUDIO_LIMITS.bandVoices) continue;
      const v = voice(buffer, { at: stand, lowpassHz: 18000 }, false);
      const number = { ...v, p: piece, stand, band, key: prog.key, endAt: ctx.currentTime + .05 + buffer.duration };
      numbers.add(number);
      v.source.onended = () => { numbers.delete(number); for (const n of [v.source, v.filter, v.gain, v.pan]) n?.disconnect(); };
      v.source.start(ctx.currentTime + .05);
      state.idx[turn]++; state.n++; state.next = ctx.currentTime + buffer.duration + (piece.rest_s ?? 12);
    }
    // A number under way follows the listener: nearer is louder; a concert that has ended fades out.
    for (const n of numbers) {
      const d = Math.hypot(n.stand.x - eye.x, n.stand.y - eye.y, n.stand.z - eye.z);
      const heard = programmes.has(n.key) ? heardAt(n.p, d) : null;
      ease(n, heard ? { ...heard, at: n.stand } : { gain: 0, at: n.stand });
    }
  }
  return {
    sync({ enabled, year: nextYear, duck: nextDuck = 1, scorePlaying = false } = {}) {
      if (disposed) return;
      const y = String(nextYear ?? '');
      if (y !== year) { reset(); year = y; }
      duck = nextDuck;
      if (!enabled || (year !== '1893' && !Object.hasOwn(district, year))) { if (active) reset(); return; }
      const env = environment() ?? {}, eye = env.camera?.position;
      const fair = year === '1893' ? env.fair1893 : year === '1933' ? env.fair1933
        : isDistrict1893(year) ? env.fairDowntown : env.settlementCrowd;
      if (!point(eye) || !fair) { if (active) reset(); return; }
      active = true;
      const placements = fairPlacements(catalog(), year), wanted = new Set();
      // The crowd counts use horizontal distance. Fade the walks away under
      // an elevated listener, particularly aboard the 1933 Sky Ride.
      const ground = env.groundAt?.(eye.x, -eye.z);
      const height = finite(ground) ? Math.max(0, eye.y - ground - 2) : 0;
      for (const [key, people] of [['fair-crowd', fair.people], ['fair-footsteps', fair.near]]) {
        const p = placements[key];
        const gain = p?.radius_m > 0 ? p.gain * crowdShare(p, people) * (1 - smooth(height / p.radius_m)) : 0;
        loop(key, p, { gain }, wanted);
      }
      const transport = year === '1933' ? transport1933(fair.services) : fair;
      const hum = placements['launch-hum'];
      if (hum) loop('launch-hum', hum, launchHeard(hum, transport.launches, eye), wanted);
      // T-4441: each recording from the nearest of its own runs' cars under way.
      for (const p of placements.trains) loop(`train:${p.asset.id}`, p, trainHeard(p, transport.trains, eye), wanted);
      if (year !== '1893') return;
      if (fair.doc && fair.doc !== sitesDoc) { sitesDoc = fair.doc; sites = fairSites(fair.doc, env.groundAt ?? (() => 0)); }
      if (!sites) return;
      const time = env.time ?? {};
      for (const p of placements.music) {
        const s = sites.buildings.get(p.building);
        const heard = !scorePlaying && s && within(time.hhmm, p.hours) ? heardAt(p, Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z)) : null;
        loop(p.asset.id, p, heard && { ...heard, at: s }, wanted);
      }
      const calls = placements['midway-calls'];
      if (calls) {
        let best = null;
        if (within(time.hhmm, calls.hours)) for (const id of calls.fronts ?? []) {
          const b = sites.buildings.get(id); if (!b) continue;
          // The barker stands at the show's front on the Midway's walk, not in the middle of its lot.
          const axis = calls.axis_n ?? b.n, out = Math.sign(b.n - axis) * (calls.front_m ?? 0);
          const s = { x: b.x, y: b.y, z: -(axis + out) };
          const d = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z);
          if (!best || d < best.d) best = { s, d };
        }
        const heard = best && heardAt(calls, best.d);
        loop('midway-calls', calls, heard && { ...heard, at: best.s }, wanted);
      }
      fireworks(placements.fireworks, fair.fireworks, eye, wanted);
      // While the Jaunt score sounds, fade existing numbers and wait to start
      // another. Crowds, calls and transport remain part of the visit.
      if (!scorePlaying && placements.bands.length) concerts(placements.bands, eye, time, wanted);
      else for (const n of numbers) ease(n, { gain: 0, at: n.stand });
      // Decoded recordings no longer wanted are let go once the set grows large (the Midway's three
      // villages and a band's whole programme never all sound at once).
      if (bytes() > FAIR_AUDIO_LIMITS.evictBytes) {
        const playing = new Set([...voices.values()].map((v) => v.source.buffer).concat([...numbers].map((n) => n.source.buffer)));
        for (const [id, b] of buffers) if (!wanted.has(id) && !playing.has(b)) buffers.delete(id);
      }
      // A band's next number is decoded ahead, while the one before it plays.
      if (placements.bands.length && bytes() <= FAIR_AUDIO_LIMITS.evictBytes) {
        for (const id of wanted) if (!buffers.has(id)) { const a = placements.bands.find((b) => b.asset.id === id)?.asset; if (a) void load(a); }
      }
    },
    setDuck(next) { duck = next; },
    reset,
    get state() {
      return { voices: [...voices.keys(), ...[...numbers].map((n) => `band:${n.key}:${n.p.asset.id}`)], decodedBytes: bytes(), loading: loads.size,
        errors: [...errors], gains: Object.fromEntries([...voices].map(([k, v]) => [k, +v.gain.gain.value.toFixed(3)])),
        programmes: Object.fromEntries([...programmes].map(([k, s]) => [k, s.n])),
        playing: [...numbers].map((n) => ({ band: n.band, piece: n.p.asset.id })) };
    },
    dispose() { disposed = true; reset(); },
  };
}
