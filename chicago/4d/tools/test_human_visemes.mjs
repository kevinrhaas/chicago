#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4301 (People H15): a host's lips driven by the timed sounds of their line
 * (renderers/web/js/human-visemes.js), through the real jaunt-hosts.js `speak` and the real
 * human-mouth.js jaw, frame by frame, on a simulated recording clock.
 *
 * What it measures: for every p, b and m in three timed lines (two English, one Spanish), the
 * moment the drawn jaw first comes within CLOSED_DEG of shut, against the moment that sound's
 * closure reaches the ear, at 30, 60 and 120 frames a second and an uneven frame clock with
 * stalls; with an exact media clock, and with one that moves in 20 and 40 ms steps; with no
 * output latency, a latency the page reports, and one it does not. The closures pooled must
 * have a median error under 50 ms and a 95th percentile under 90 ms (the ticket's bar), and so
 * must each condition alone. It also checks the releases, a pause held shut, an interrupt, two
 * seeks, a change of language mid-line (to a timed and to an untimed clip), a change of level of
 * detail mid-line, a track out of step with a silent voice, and every fallback to the voice's
 * level or the mouth's own syllables where no reviewed timing exists.
 *
 * What it does not: the lines are SYNTHETIC (tools/fixtures/timed-lines-h15-synthetic.json): no
 * recorded host line has aligned or reviewed timings yet, so this measures the driver and the jaw
 * on the frame clock, not an aligner against real audio (that is tools/test_lip_alignment.mjs),
 * and nothing here is seen: the lips go on to Full's articulated faces through `mouth.articulate`
 * (test_human_face_articulation.mjs); teeth show with the jaw, and no face draws a tongue.
 * Display latency after the frame is drawn is a device measurement.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const { createMouth, MOUTH } = await import(new URL('renderers/web/js/human-mouth.js', here));
const V = await import(new URL('renderers/web/js/human-visemes.js', here));
const { createJauntHosts } = await import(new URL('renderers/web/js/jaunt-hosts.js', here));
const { visemeOf, timingTrack, trackOf, poseAt, createLipDriver, POSE_KEYS, VISEME_POSES, CLOSE, QUIET, SAY_DEG } = V;

const FIXTURE = JSON.parse(fs.readFileSync(new URL('tools/fixtures/timed-lines-h15-synthetic.json', here)));
const CLOSED_DEG = 0.5;        // the jaw this near shut: the lower lip within about a millimetre of the upper
const BAR = { median_ms: 50, p95_ms: 90 };
const DEG = Math.PI / 180;
const J = POSE_KEYS.indexOf('jaw_deg'), SEAL = POSE_KEYS.indexOf('seal');
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- the sounds' tables
assert.equal(visemeOf('P'), 'PP'); assert.equal(visemeOf('b'), 'PP'); assert.equal(visemeOf('M'), 'PP');
assert.equal(visemeOf('AA1'), 'aa'); assert.equal(visemeOf('ow0'), 'O'); assert.equal(visemeOf('UW2'), 'U');
assert.equal(visemeOf('F'), 'FF'); assert.equal(visemeOf('DH'), 'TH'); assert.equal(visemeOf('sp'), 'sil');
assert.equal(visemeOf('v', 'en'), 'FF'); assert.equal(visemeOf('v', 'es'), 'PP', 'Spanish v is a b');
assert.equal(visemeOf('β', 'es'), 'BB', 'Spanish β between vowels is not a closure');
for (const bad of ['Q', 'AA9', '??', 7, null, '']) assert.equal(bad === '' ? 'sil' : visemeOf(bad), bad === '' ? 'sil' : null, `unknown: ${bad}`);
assert.equal(SAY_DEG, MOUTH.say_deg, 'the driver turns the jaw on the mouth\'s own scale');
for (const [name, pose] of Object.entries(VISEME_POSES)) {
  assert.equal(pose.length, POSE_KEYS.length, name);
  assert(pose[J] >= 0 && pose[J] <= MOUTH.say_deg, `${name}: the jaw within the voice's own reach`);
  assert(pose.slice(1).every(x => x >= 0 && x <= 1), `${name}: fields 0..1`);
}
console.log('PASS ARPAbet and IPA sounds map to mouth shapes; Spanish reads v as b and β as no closure');

// ---- a track: parsed whole or refused whole; only a reviewed one is used
const ok = { lang: 'en', reviewed: true, phones: [[.1, .2, 'M'], [.2, .35, 'AA1'], [.35, .43, 'P'], [.6, .7, 'IY1']] };
const tr = timingTrack(ok);
assert(!tr.error, tr.error);
assert.deepEqual([...tr.start].slice(1), [0, .1, .2, .35, .43, .6, .7], 'rest before, the sounds, a pause, the last sound, rest after');
assert.deepEqual(tr.closures, [.1, .35]);
for (const [why, raw] of [
  ['no language', { ...ok, lang: '' }], ['empty', { ...ok, phones: [] }], ['overlap', { ...ok, phones: [[.1, .3, 'M'], [.2, .4, 'AA']] }],
  ['unknown symbol', { ...ok, phones: [[.1, .2, 'XQ']] }], ['negative', { ...ok, phones: [[-.1, .2, 'M']] }], ['too short', { ...ok, phones: [[.1, .101, 'M']] }],
  ['not a row', { ...ok, phones: [[.1, .2]] }], ['nothing', null]]) assert(timingTrack(raw).error, `refused: ${why}`);
assert.equal(trackOf({ timing: ok })?.lang, 'en');
assert.equal(trackOf({ timing: { ...ok, reviewed: false } }), null, 'an unreviewed track is not used');
assert.equal(trackOf({ timing: { ...ok, phones: [[.1, .2, 'XQ']] } }), null, 'nor one that does not parse');
assert.equal(trackOf({}), null); assert.equal(trackOf(null), null);
console.log('PASS a track parses whole or is refused; only a reviewed one drives the lips');

// ---- the pose: shut for p b m from the closure's start, eased, never jumping
{
  const t2 = timingTrack(FIXTURE.lines['synthetic-frances-parlour-en'].timing), p = new Float32Array(POSE_KEYS.length);
  for (const c of t2.closures) {
    poseAt(t2, c, p); assert(p[J] <= 1e-6 && p[SEAL] >= 1 - 1e-6, `shut at the closure (${c})`);
    poseAt(t2, c - CLOSE.lead_s - .002, p);
    const before = t2.start.findLastIndex(s => s <= c - CLOSE.lead_s - .002);
    if (t2.pose[before][J] >= 1 && t2.start[before + 1] === c) assert(p[J] > .5, `not shut before the gesture begins (${c}: ${p[J]})`);
  }
  let worst = 0, prev = poseAt(t2, -.1, p)[J];
  for (let t = -.1; t < t2.duration + .3; t += .0005) { const j = poseAt(t2, t, p)[J]; worst = Math.max(worst, Math.abs(j - prev) / .0005); prev = j; }
  assert(worst < 1000, `the jaw never jumps (fastest ${worst.toFixed(0)} deg/s)`);
  console.log(`PASS the lips meet as each closure begins and the jaw moves continuously (fastest ${worst.toFixed(0)} deg/s)`);
}

// ---- the simulation: a face, a mouth, a host, a clip on a clock
const face = () => {
  const scene = new THREE.Group(), head = Object.assign(new THREE.Bone(), { name: 'head' }), jaw = Object.assign(new THREE.Bone(), { name: 'jaw' });
  head.position.set(0, 1.6, 0); jaw.position.set(0, -.02, .03); jaw.rotation.set(.4, 0, 0); head.add(jaw);
  const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  scene.add(head, mesh); scene.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([head, jaw]), mesh.matrixWorld);
  mesh.morphTargetDictionary = { eyeBlinkLeft: 0, jawOpen: 1 }; mesh.morphTargetInfluences = [0, 0];
  const rest = jaw.quaternion.clone();
  return { scene, deg: () => 2 * Math.acos(Math.min(1, Math.abs(jaw.quaternion.dot(rest)))) / DEG };
};
const clips = Object.fromEntries(Object.entries(FIXTURE.lines).map(([k, v]) => [k, { file: `${k}.mp3`, text_sha256: k, timing: v.timing }]));
const tracks = Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, trackOf(c)]));
for (const [k, t] of Object.entries(tracks)) assert(t, `${k} parses`);

// T-4873. One slow frame spans the closure and the entire following sound.
// Use a nonzero output latency to make sure we sample on the listener's clock.
for (const sound of ['P', 'B', 'M']) {
  const clip = { timing: { reviewed: true, lang: 'en', phones: [
    [0, .15, 'R'], [.15, .18, 'AH'], [.18, .21, sound], [.21, .23, 'DH'], [.23, .4, 'AH'],
  ] } };
  const f = face(), mouth = createMouth({ scene: f.scene }), d = createLipDriver();
  const tick = (t, line = clip, now = t) => d.drive(mouth, { cue: { clip: line, t: t + .04, latency: .04 }, now });
  const a = 1 / 6, b = a + 1 / 15;
  tick(a);
  assert(f.deg() > 8 && poseAt(trackOf(clip), b)[J] > 8, 'both sampled vowels would show an open jaw');
  tick(b);
  assert(f.deg() <= CLOSED_DEG && d.pose[SEAL] === 1 && mouth.lips.lower === 0, sound + ' reaches contact');
  tick(b);
  assert(f.deg() <= CLOSED_DEG && d.pose[SEAL] === 1, 'paused on the recovered contact');
  tick(b + 1 / 60);
  assert(f.deg() > 10, 'the next frame returns to the current vowel');
  d.reset(); tick(a); tick(b, { ...clip });
  assert(f.deg() > 8, 'a new line never inherits a closure');
  d.reset(); tick(a); tick(.35);
  assert(f.deg() > 10, 'a stall does not replay a closure');
  d.reset(); tick(a); tick(.2); tick(b);
  assert(f.deg() > 8, 'an already shown closure is never prolonged');
  tick(.4);
  assert.deepEqual(d.pose, poseAt(trackOf(clip), .4), 'the final vowel keeps its release');
  tick(.45);
  assert(f.deg() <= CLOSED_DEG && d.pose[SEAL] === 1, 'rest after the line');
}
// T-4873. A fade can itself have closed the jaw within tolerance.
// Preserve its partial pose instead of stamping a second seal on it.
{
  const clip = { timing: { reviewed: true, lang: 'en', phones: [
    [0, .35, 'R'], [.35, .38, 'AH'], [.38, .41, 'M'], [.41, .43, 'DH'], [.43, .6, 'AH'],
  ] } };
  const d = createLipDriver();
  for (const t of [0, .1, .2, .317, .2 + 1 / 6]) {
    d.drive(null, { voice: { level: 0 }, cue: { clip, t }, now: t });
  }
  assert(d.pose[J] > CLOSED_DEG);
  const t = .2 + 1 / 6 + 1 / 15;
  d.drive(null, { voice: { level: 0 }, cue: { clip, t }, now: t });
  assert(d.pose[J] > 0 && d.pose[J] <= CLOSED_DEG, 'respect the voice fade when it already reaches contact');
}
console.log('PASS T-4873: missed lip closures on slow frames, pause, release, clip changes and stalls');

/** The synthetic audio's loudness at heard time `t` of a line (0 in rest and in a p or b's closure). */
function levelAt(track, t) {
  const i = track.start.findLastIndex(s => s <= t), f = track.fam[i];
  return f === 'sil' ? 0 : f === 'PP' ? 0 : ['aa', 'E', 'I', 'O', 'U'].includes(f) ? .45 : .2;
}
const frameClocks = {
  '30 Hz': () => () => 1 / 30, '60 Hz': () => () => 1 / 60, '120 Hz': () => () => 1 / 120,
  'uneven 8-45 ms + stalls': () => { const r = rng(17); let n = 0; return () => (++n % 97 === 0 ? .12 : .008 + r() * .037); },
};
const mediaClocks = { exact: 0, 'steps of 20 ms': .02, 'steps of 40 ms': .04 };
const latencies = { none: [0, 0], 'reported 40 ms': [.04, .04], 'unreported 30 ms': [.03, 0] };

/**
 * Plays `script` (a list of { at: wall seconds, ...event }) on one host and returns every frame:
 * { T, deg, line, heard, mode }. Events: { line, t } (a clip starts sounding at clip time t),
 * { seek: t }, { stop: true } (the voice ends), { lod: true } (the next level's mouth takes over),
 * { quiet: [t0, t1] } (the voice is silent over these heard times whatever the track says).
 */
function play(script, { frames, step = 0, latency = [0, 0], seconds }) {
  const f = face(), dt = frames();
  let mouth = createMouth({ id: 'h15_host', scene: f.scene });
  const actor = { e: 0, n: 6, heading: 0, setState() {}, place() {}, life: { attend() {} },
    actions: { greet() {}, setTalk() {}, get mouth() { return mouth; } } };
  const hosts = createJauntHosts({ humans: { get: id => (id === 'host' ? actor : null) }, router: null, visitor: () => ({ e: 0, n: 10 }), eye: () => null });
  hosts.sync([{ person: 'host', local_e: 0, local_n: 6 }], { stand: { e: 0, n: 10 }, arrived: true });
  const out = [], events = [...script].sort((a, b) => a.at - b.at);
  let T = 0, line = null, startedAt = 0, offset = 0, speaking = false, quiet = null, talk = 0;
  while (T < seconds) {
    const step_s = dt(); T += step_s;
    while (events.length && events[0].at <= T) {
      const e = events.shift();
      if (e.line !== undefined) { line = e.line; startedAt = e.at; offset = e.t ?? 0; speaking = true; }
      if (e.seek !== undefined) { offset = e.seek; startedAt = e.at; }
      if (e.stop) speaking = false;
      // (the level drawn before lets its jaw go, as a body the clip poses afresh; the next carries on from it)
      if (e.lod) { mouth.bind(null); const next = createMouth({ id: 'h15_host', scene: f.scene }); next.follow(mouth); mouth = next; }
      if (e.quiet) quiet = e.quiet;
    }
    const heard = speaking && line ? offset + (T - startedAt) : null;
    const clip = line ? clips[line] ?? line : null, track = trackOf(clip) ?? clip?.untimed ?? null;
    // the element runs ahead of the ear by the true latency; its clock moves in `step`s
    const decoded = heard === null ? null : heard + latency[0], read = decoded === null ? null : step > 0 ? Math.floor(decoded / step) * step : decoded;
    const level = heard === null ? null : quiet && heard >= quiet[0] && heard < quiet[1] ? 0 : track ? levelAt(track, heard) : .3;
    talk = speaking ? Math.min(1, talk + step_s * 3) : Math.max(0, talk - step_s);
    mouth.apply(step_s, { talk, greeting: false });                       // humans.update (human-actions.js)
    hosts.update(step_s);
    hosts.speak(speaking ? { speaker: 'host', level } : null,             // main.js: jauntHosts.speak(voice, cue)
      speaking ? { clip, t: read, latency: latency[1] } : null);
    out.push({ T, deg: f.deg(), line, heard, speaking });
  }
  return out;
}

/** Closures and releases in a run: for each p, b or m that follows an open sound, the wall time
 *  its closure (and its release) reaches the ear, and the drawn jaw's crossing of CLOSED_DEG. */
function timing(frames, { skip = [] } = {}) {
  const closing = [], opening = [];
  for (let k = 1; k < frames.length; k++) {
    const a = frames[k - 1], b = frames[k];
    if (!a.speaking || !b.speaking || a.line !== b.line || !tracks[b.line] || b.heard < a.heard) continue;
    const tr = tracks[b.line];
    for (const c of tr.closures) {
      if (!(c > a.heard && c <= b.heard)) continue;
      if (skip.some(([s0, s1]) => b.T >= s0 && b.T <= s1)) continue;
      const i = tr.start.indexOf(c);
      if (tr.pose[i - 1][J] < 1) continue;   // from rest or another near-shut sound: nothing to time
      const ear = a.T + (c - a.heard) / (b.heard - a.heard) * (b.T - a.T);
      // the drawn jaw: the frame that shut it for this closure. Shut at the closure's moment: the
      // first frame of that shut run (no further back than 200 ms); open then: the next shut frame.
      let j = frames.findIndex(x => x.T >= ear);
      if (frames[j].deg <= CLOSED_DEG) { while (j > 0 && frames[j - 1].deg <= CLOSED_DEG && frames[j - 1].T >= ear - .2) j--; }
      else { while (j < frames.length && frames[j].deg > CLOSED_DEG) j++; }
      if (j < frames.length && Math.abs(frames[j].T - ear) <= .2) closing.push((frames[j].T - ear) * 1000); else closing.push(Infinity);
      // its release: the end of the run of shut sounds
      let r = i; while (tr.shut[r + 1]) r++;
      const rel = tr.start[r + 1], earRel = ear + (rel - c);
      const o = frames.findIndex((x, q) => q > j && x.deg > CLOSED_DEG);
      if (o >= 0 && tr.fam[r + 1] !== 'sil') opening.push((frames[o].T - earRel) * 1000);
    }
  }
  return { closing, opening };
}
const summary = xs => `n=${xs.length} median ${quantile(xs.map(Math.abs), .5).toFixed(1)} ms, p95 ${quantile(xs.map(Math.abs), .95).toFixed(1)} ms, signed ${quantile(xs, .05).toFixed(1)}..${quantile(xs, .95).toFixed(1)} ms`;

// ---- three voiced lines, every frame clock, media clock and latency
const pooled = [], released = [], rows = [];
for (const [fName, frames] of Object.entries(frameClocks)) for (const [mName, step] of Object.entries(mediaClocks)) for (const [lName, latency] of Object.entries(latencies)) {
  const all = [], rel = [];
  for (const line of Object.keys(clips)) {
    const run = play([{ at: .5, line, t: 0 }], { frames, step, latency, seconds: tracks[line].duration + 1.2 });
    const { closing, opening } = timing(run);
    all.push(...closing); rel.push(...opening);
    // No silent mouthing: in every pause, from 100 ms in until the next gesture, the jaw is shut.
    const tr = tracks[line];
    for (let i = 1; i + 1 < tr.start.length; i++) {
      if (tr.fam[i] !== 'sil' || tr.start[i + 1] - tr.start[i] < .3) continue;
      // (the driver poses for the heard time plus the latency it was not told of)
      const at = x => x.heard + latency[0] - latency[1];
      const inside = run.filter(x => x.heard !== null && at(x) >= tr.start[i] + .1 && at(x) <= tr.start[i + 1] - CLOSE.lead_s - .05);
      assert(inside.length && inside.every(x => x.deg <= CLOSED_DEG), `${line} ${fName} ${mName} ${lName}: shut through the pause at ${tr.start[i]} (${Math.max(...inside.map(x => x.deg)).toFixed(2)} deg)`);
    }
  }
  const abs = all.map(Math.abs), row = { frames: fName, media: mName, latency: lName, n: all.length, median: quantile(abs, .5), p95: quantile(abs, .95) };
  assert(all.every(Number.isFinite), `${fName} ${mName} ${lName}: every closure is reached`);
  assert(row.median < BAR.median_ms && row.p95 < BAR.p95_ms, `${fName}, ${mName}, latency ${lName}: ${summary(all)}`);
  rows.push(row); pooled.push(...all); released.push(...rel);
}
const pAbs = pooled.map(Math.abs);
assert(pooled.length >= rows.length * 20, `enough closures (${pooled.length})`);
assert(quantile(pAbs, .5) < BAR.median_ms && quantile(pAbs, .95) < BAR.p95_ms, `pooled closures: ${summary(pooled)}`);
assert(quantile(released.map(Math.abs), .95) < BAR.p95_ms, `releases: ${summary(released)}`);
for (const r of rows) console.log(`  ${r.frames.padEnd(24)} ${r.media.padEnd(15)} ${r.latency.padEnd(17)} n=${r.n} median ${r.median.toFixed(1)} ms p95 ${r.p95.toFixed(1)} ms`);
console.log(`PASS lip closure on three timed lines, ${rows.length} conditions: ${summary(pooled)} (bar: median < ${BAR.median_ms}, p95 < ${BAR.p95_ms})`);
console.log(`PASS releases: ${summary(released)}; every pause held shut`);

// ---- interrupt, seeks, a change of language and of level of detail, all mid-line
{
  const line = 'synthetic-frances-parlour-en', frames = frameClocks['60 Hz'];
  // the voice is cut off mid-word: shut within 150 ms, and shut while the hand comes down
  const run = play([{ at: .5, line, t: 0 }, { at: 2.3, stop: true }], { frames, seconds: 4 });
  const open = run.filter(x => x.T > 2.3 && x.T < 2.31)[0];
  assert(run.filter(x => x.T < 2.3).some(x => x.deg > 3), 'speaking before the cut');
  const after = run.filter(x => x.T >= 2.45);
  assert(after.every(x => x.deg <= CLOSED_DEG), `interrupted: shut within 150 ms and after (${Math.max(...after.map(x => x.deg)).toFixed(2)} deg; ${open?.deg.toFixed(2)} at the cut)`);
  console.log('PASS interrupt: the mouth shuts within 150 ms of the voice stopping and makes no silent syllables after');
}
{
  const line = 'synthetic-john-welcome-en', frames = frameClocks['60 Hz'], tr = tracks[line];
  // seek forward 2.5 s, then back 3 s: the pose follows the new place at once
  const run = play([{ at: .5, line, t: 0 }, { at: 1.6, seek: 3.6 }, { at: 3.2, seek: 1.8 }], { frames, step: .02, seconds: 8 });
  const p = new Float32Array(POSE_KEYS.length);
  for (const at of [1.6, 3.2]) {
    const settled = run.filter(x => x.T >= at + .1 && x.T < at + .6);
    // the new place's pose, within one step of the media clock
    const near = x => Math.min(...[-.02, -.015, -.01, -.005, 0, .005].map(o => Math.abs(x.deg - poseAt(tr, x.heard + o, p)[J])));
    const err = Math.max(...settled.map(near));
    assert(err < .5, `after the seek at ${at} s the jaw is the new place's within 100 ms (off by ${err.toFixed(2)} deg)`);
  }
  const { closing } = timing(run, { skip: [[1.5, 1.75], [3.1, 3.35]] });
  assert(closing.length >= 6 && quantile(closing.map(Math.abs), .95) < BAR.p95_ms, `closures around seeks: ${summary(closing)}`);
  console.log(`PASS seek forward and back: the lips follow the new place within 100 ms; closures after: ${summary(closing)}`);
}
{
  // The visitor switches the stop to Spanish mid-line: the Spanish clip starts with its own track;
  // then to a telling with no timings: the jaw goes back to the voice's level.
  const frames = frameClocks['60 Hz'];
  const untimed = { file: 'untimed.mp3', text_sha256: 'untimed', untimed: tracks['synthetic-frances-parlour-en'] };
  const run = play([{ at: .5, line: 'synthetic-frances-parlour-en', t: 0 }, { at: 2.0, line: 'synthetic-frances-parlour-es', t: 0 }, { at: 9.8, line: untimed, t: 0 }],
    { frames, step: .02, seconds: 11.5 });
  const { closing } = timing(run), es = timing(run.filter(x => x.line === 'synthetic-frances-parlour-es')).closing;
  assert(es.length >= 5 && es.length < closing.length, `Spanish closures timed (${es.length} of ${closing.length})`);
  assert(quantile(closing.map(Math.abs), .95) < BAR.p95_ms, `across the change of language: ${summary(closing)}`);
  // β (vive) never shuts the lips
  const trEs = tracks['synthetic-frances-parlour-es'], beta = trEs.fam.map((f, i) => (f === 'BB' ? i : -1)).filter(i => i >= 0);
  const p = new Float32Array(POSE_KEYS.length);
  for (const i of beta) { const mid = (trEs.start[i] + trEs.start[i + 1]) / 2; assert(poseAt(trEs, mid, p)[SEAL] < .9 && p[J] > .5, 'β: lips near, not shut'); }
  const level = run.filter(x => x.line === untimed && x.T > 10);
  assert(level.some(x => Math.abs(x.deg - MOUTH.say_deg * levelAt(untimed.untimed, x.heard)) < .2), 'untimed clip: the jaw goes by the level again');
  console.log(`PASS change of language mid-line: the new clip's own timings (closures: ${summary(closing)}; of them Spanish: ${summary(es)}); β is no closure; an untimed telling falls back to the level`);
}
{
  // The next level of detail's mouth takes over mid-line: closures through the swap stay on time.
  const line = 'synthetic-frances-parlour-en';
  const run = play([{ at: .5, line, t: 0 }, ...[1.2, 2.9, 4.4, 6.0].map(at => ({ at, lod: true }))], { frames: frameClocks['30 Hz'], seconds: 8.5 });
  const { closing } = timing(run);
  assert(quantile(closing.map(Math.abs), .95) < BAR.p95_ms, `through level changes: ${summary(closing)}`);
  console.log(`PASS a change of level of detail mid-line keeps the lips on time (${summary(closing)})`);
}
{
  // A track out of step: the voice falls silent for a second while the track still speaks. The
  // jaw falls shut within QUIET.after_s + fall_s, and opens again when the voice does.
  const line = 'synthetic-john-welcome-en';
  const run = play([{ at: .5, line, t: 0 }, { at: 0, quiet: [4.6, 5.8] }], { frames: frameClocks['60 Hz'], seconds: 7 });
  const silent = run.filter(x => x.heard >= 4.6 + QUIET.after_s + QUIET.fall_s + .02 && x.heard < 5.8);
  const track = tracks[line], p = new Float32Array(POSE_KEYS.length);
  assert(silent.some(x => poseAt(track, x.heard, p)[J] > 3), 'the track says speech there');
  assert(silent.length && silent.every(x => x.deg <= CLOSED_DEG), `no silent mouthing: shut while the voice is silent (${Math.max(...silent.map(x => x.deg)).toFixed(2)} deg)`);
  assert(run.some(x => x.heard > 5.85 && x.deg > 3), 'and talking again when the voice comes back');
  console.log('PASS no silent mouthing: a voice silent against its track shuts the jaw, and it opens again with the voice');
}

// ---- fallbacks: no cue, no timing, an unreviewed timing, no level
{
  const said = [], mouth = { say: (...a) => said.push(a), articulate: (p) => said.push(['pose', [...p]]) };
  const d = createLipDriver();
  assert.equal(d.drive(mouth, { voice: { level: .4 }, cue: null }), 'level');
  assert.equal(d.drive(mouth, { voice: { level: null }, cue: { clip: { file: 'x' }, t: 1 } }), 'beat');
  assert.equal(d.drive(mouth, { voice: { level: .2 }, cue: { clip: { timing: { ...ok, reviewed: false } }, t: .15 } }), 'level');
  assert.deepEqual(said, [[.4], [null], [.2]], 'with no reviewed timing the mouth is driven exactly as before');
  said.length = 0;
  assert.equal(d.drive(mouth, { voice: { level: .3 }, cue: { clip: { timing: ok }, t: .15, latency: 0 }, now: 0 }), 'timed');
  assert.equal(said[0][1]?.exact, true, 'a timed jaw is exact');
  assert.equal(said[1][0], 'pose', 'and the whole pose is offered to faces that can take it');
  assert.equal(said[1][1][SEAL], 1, 'shut for the m');
  const p = said[1][1]; assert.equal(p.length, POSE_KEYS.length);
  const dPose = new Float32Array(POSE_KEYS.length);
  assert(poseAt(tr, .64, dPose)[POSE_KEYS.indexOf('spread')] > .9, 'an ee spreads the lips');
  assert(poseAt(timingTrack({ lang: 'en', phones: [[0, .2, 'UW1']] }), .1, dPose)[POSE_KEYS.indexOf('round')] > .9, 'an oo rounds them');
  assert(poseAt(timingTrack({ lang: 'en', phones: [[0, .2, 'F']] }), .1, dPose)[POSE_KEYS.indexOf('tuck')] > .9, 'an f tucks the lower lip under the teeth');
  assert(poseAt(timingTrack({ lang: 'en', phones: [[0, .2, 'TH']] }), .1, dPose)[POSE_KEYS.indexOf('out')] > .5, 'a th shows the tongue');
  assert(poseAt(timingTrack({ lang: 'en', phones: [[0, .2, 'K']] }), .1, dPose)[POSE_KEYS.indexOf('back')] > .9, 'a k raises the back of the tongue');
  // jaunt-hosts with no cue: the old path, word for word (tools/test_jaunt_hosts.mjs holds it too)
  const calls = [], actor = { e: 0, n: 6, heading: 0, setState() {}, place() {}, actions: { greet() {}, setTalk() {}, mouth: { say: (...a) => calls.push(a), hush() { calls.push(['hush']); } } } };
  const h = createJauntHosts({ humans: { get: () => actor }, visitor: () => ({ e: 0, n: 10 }), eye: () => null });
  h.sync([{ person: 'host', local_e: 0, local_n: 6 }], { stand: { e: 0, n: 10 } });
  h.speak({ speaker: 'host', level: .5 }); h.speak({ speaker: 'host', level: .5 }, { clip: { timing: ok }, t: .15 }); h.speak(null);
  assert.deepEqual(calls[0], [.5]); assert.equal(calls[1][1]?.exact, true); assert.deepEqual(calls[2], ['hush']);
  // main.js gives the hosts narration.js `cue` as an option: speak(voice) then times the lips by it
  calls.length = 0;
  const h2 = createJauntHosts({ humans: { get: () => actor }, visitor: () => ({ e: 0, n: 10 }), eye: () => null, cue: () => ({ clip: { timing: ok }, t: .15 }) });
  h2.sync([{ person: 'host', local_e: 0, local_n: 6 }], { stand: { e: 0, n: 10 } });
  h2.speak({ speaker: 'host', level: .5 });
  assert.equal(calls[0][1]?.exact, true, 'the cue option times the lips');
  const main = fs.readFileSync(new URL('renderers/web/js/main.js', here), 'utf8'), narration = fs.readFileSync(new URL('renderers/web/js/narration.js', here), 'utf8');
  const made = main.indexOf('api.jauntHosts ??= createJauntHosts({');
  assert(made > 0 && main.slice(made, made + 600).includes('cue: () => api.narration?.cue?.() ?? null'), 'main.js hands the hosts narration.js cue()');
  assert(/\n    cue\(\) \{/.test(narration), 'narration.js has cue()');
  console.log('PASS fallbacks: no cue, no timing or an unreviewed one drive the jaw by level or its own syllables as before; the pose carries lips, teeth and tongue');
}
