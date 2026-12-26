#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4301 (People H15): the timed sounds of a recorded line, found from its audio and its words
 * (tools/align_line.mjs), and what they do to a host's mouth.
 *
 * The speech: sentences of three voiced Glessner-tour stops (John, Frances, Mattie), spoken by
 * two Flite voices (tools/lips/make_flite_lines.py), with Flite's own time for every sound it
 * put in the waveform. Those times are the truth here; the aligner never sees them.
 *
 * What it measures, for every p, b and m that follows an open sound (the ticket's bar: median
 * under 50 ms, 95th percentile under 90 ms):
 *   1. the aligner: where it puts each lip closure against where the speech has it, from the
 *      lexicon's pronunciations, and again from letter rules alone (a word not in the lexicon);
 *   2. the drawn jaw, through the real jaunt-hosts.js `speak`, human-visemes.js driver and
 *      human-mouth.js jaw at 60 frames a second, BEFORE (as on dev: no timing, so the jaw follows
 *      the voice's loudness, narration.js `voiceLevel`) and AFTER (the aligned timing, once marked
 *      reviewed): the moment the jaw first comes within CLOSED_DEG of shut, against the closure.
 *      The Flite times themselves, as a timing, are the ceiling. AFTER must meet the bar.
 * It also checks that every aligned timing parses as a track, that its lips (human-mouth.js
 * `lips`, which Full's articulated faces draw) are sealed through each closure and open on the
 * vowels, and that the CLI writes an index entry's timing unreviewed and keeps a reviewed one.
 *
 * What it does not: Flite is not the hosts' ElevenLabs voices, so this is the aligner on real
 * speech whose truth is known, not on the recordings themselves (those are on the media host,
 * not in the repository). Nothing here is seen; the face's drawing is test_human_face_articulation.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { registerHooks } from 'node:module';
const here = new URL('../', import.meta.url);
const threeURL = new URL('renderers/web/vendor/three-0.185.1/three.module.js', here).href;
registerHooks({ resolve: (specifier, context, next) => (specifier === 'three' ? { url: threeURL, shortCircuit: true } : next(specifier, context)) });
const THREE = await import(threeURL);
const { createMouth } = await import(new URL('renderers/web/js/human-mouth.js', here));
const { timingTrack, trackOf, POSE_KEYS } = await import(new URL('renderers/web/js/human-visemes.js', here));
const { createJauntHosts } = await import(new URL('renderers/web/js/jaunt-hosts.js', here));
const { voiceLevel, VOICE } = await import(new URL('renderers/web/js/narration.js', here));
const A = await import(new URL('tools/align_line.mjs', here));

const DIR = new URL('tools/fixtures/lips-h15/', here);
const TRUTH = JSON.parse(fs.readFileSync(new URL('truth.json', DIR)));
const BAR = { median_ms: 50, p95_ms: 90 };
const CLOSED_DEG = 0.5, HZ = 60, DEG = Math.PI / 180, J = POSE_KEYS.indexOf('jaw_deg');
const quantile = (xs, q) => { const s = xs.map(Math.abs).sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + ((s[lo + 1] ?? s[lo]) - s[lo]) * (i - lo); };
const fmt = (xs) => {
  const miss = xs.filter(x => !Number.isFinite(x)).length, m = quantile(xs, .5), p = quantile(xs, .95), num = v => (Number.isFinite(v) ? `${v.toFixed(1)} ms` : 'none');
  if (!miss) return `n=${xs.length} median ${num(m)}, p95 ${num(p)}`;
  const hit = xs.filter(Number.isFinite);
  return `n=${xs.length} median ${num(m)}, p95 ${num(p)}; ${miss} missed (none within 200 ms), the other ${hit.length}: median ${num(quantile(hit, .5))}, p95 ${num(quantile(hit, .95))}`;
};
const meets = (xs, what) => {
  const m = quantile(xs, .5), p = quantile(xs, .95);
  assert(m < BAR.median_ms && p < BAR.p95_ms, `${what}: median ${m.toFixed(1)} ms (bar ${BAR.median_ms}), p95 ${p.toFixed(1)} ms (bar ${BAR.p95_ms})`);
};

// ---- the speech and its truth
const clips = Object.entries(TRUTH.clips).map(([name, c]) => {
  const { pcm, rate } = A.readWav(fs.readFileSync(new URL(`${name}.wav`, DIR)));
  assert.equal(rate, TRUTH.rate, `${name}: ${rate} Hz`);
  assert(Math.abs(pcm.length / rate - c.seconds) < .01, `${name}: as long as Flite made it`);
  const truth = timingTrack({ lang: 'en', reviewed: true, phones: c.phones.filter(p => p[2] !== 'SIL') });
  assert(!truth.error, `${name}: the truth parses (${truth.error})`);
  // the closures to time: a p, b or m whose lips close from an open sound
  const closures = truth.closures.filter(t => truth.pose[truth.start.indexOf(t) - 1][J] >= 1);
  return { name, ...c, pcm, rate, truth, closures };
});
assert.equal(new Set(clips.map(c => c.stop)).size, 3, 'three voiced stops');
const total = clips.reduce((s, c) => s + c.closures.length, 0);
assert(total >= 40, `enough closures to time (${total})`);

// ---- 1. the aligner, against the speech's own times
const nearest = (t, list) => { let b = Infinity; for (const a of list) if (Math.abs(a - t) < Math.abs(b)) b = a - t; return Math.abs(b) <= .2 ? b * 1000 : Infinity; };
const report = { clips: {} }, aligned = {}, lexErr = [], ruleErr = [];
for (const c of clips) {
  const t0 = performance.now(), r = A.align(c.pcm, c.rate, c.text);
  assert(!r.error, `${c.name}: aligned (${r.error})`);
  const ms = performance.now() - t0;
  const track = timingTrack(r.timing);
  assert(!track.error, `${c.name}: the aligned timing parses as a track (${track.error})`);
  assert.equal(r.timing.reviewed, false, 'the aligner never marks its own timing reviewed');
  const closing = track.closures;
  const e = c.closures.map(t => nearest(t, closing));
  lexErr.push(...e); aligned[c.name] = r.timing;
  // the same words from letter rules alone (a word missing from the lexicon)
  const lex = A.lexicon(), saved = new Map(lex); lex.clear();
  const rr = A.align(c.pcm, c.rate, c.text); for (const [k, v] of saved) lex.set(k, v);
  assert(!rr.error, `${c.name}: aligned from letter rules (${rr.error})`);
  ruleErr.push(...c.closures.map(t => nearest(t, timingTrack(rr.timing).closures)));
  report.clips[c.name] = { seconds: c.seconds, closures: c.closures.length, ms: Math.round(ms), errors_ms: e.map(x => Math.round(x)) };
}
console.log(`aligner, closures against the speech (lexicon): ${fmt(lexErr)}`);
console.log(`aligner, closures against the speech (letter rules alone): ${fmt(ruleErr)}`);
meets(lexErr, 'aligner (lexicon)'); meets(ruleErr, 'aligner (letter rules)');
console.log('PASS the aligner puts the lip closures of three voiced stops in two voices where the speech has them');

// ---- 2. the drawn jaw, before and after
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
/** narration.js `voice()` at clip time t: the analyser's window (VOICE.window at 48 kHz) of bytes, as a level. */
function levelAt(c, t) {
  const n = Math.round(VOICE.window * c.rate / 48000), end = Math.round(t * c.rate), bytes = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const x = c.pcm[end - n + i] ?? 0; bytes[i] = Math.max(0, Math.min(255, Math.round(128 + x * 128))); }
  return voiceLevel(bytes);
}
/** One host saying clip `c` with `clip` as its index entry; every frame { T, heard, deg, lips }. */
function play(c, clip) {
  const f = face(), mouth = createMouth({ id: 'h15_align', scene: f.scene });
  const actor = { e: 0, n: 6, heading: 0, setState() {}, place() {}, life: { attend() {} }, actions: { greet() {}, setTalk() {}, mouth } };
  const hosts = createJauntHosts({ humans: { get: id => (id === 'host' ? actor : null) }, router: null, visitor: () => ({ e: 0, n: 10 }), eye: () => null });
  hosts.sync([{ person: 'host', local_e: 0, local_n: 6 }], { stand: { e: 0, n: 10 }, arrived: true });
  const out = [], start = .5, dt = 1 / HZ;
  let talk = 0;
  for (let T = 0; T < start + c.seconds + .5; T += dt) {
    const heard = T >= start && T < start + c.seconds ? T - start : null, speaking = heard !== null;
    talk = speaking ? Math.min(1, talk + dt * 3) : Math.max(0, talk - dt);
    mouth.apply(dt, { talk, greeting: false });
    hosts.update(dt);
    hosts.speak(speaking ? { speaker: 'host', level: levelAt(c, heard) } : null, speaking ? { clip, t: heard, latency: 0 } : null);
    out.push({ T, heard, deg: f.deg(), lips: mouth.lips ? { ...mouth.lips } : null, timed: mouth.snapshot().lips?.timed ?? false });
  }
  return out;
}
/** For each closure, the drawn jaw's shutting against it (ms; Infinity: not shut within 200 ms). */
function jawErrors(c, frames) {
  return c.closures.map((t) => {
    let j = frames.findIndex(x => x.heard !== null && x.heard >= t);
    if (j < 0) return Infinity;
    const ear = frames[j].T - (frames[j].heard - t);
    if (frames[j].deg <= CLOSED_DEG) { while (j > 0 && frames[j - 1].deg <= CLOSED_DEG && frames[j - 1].T >= ear - .2) j--; }
    else { while (j < frames.length && frames[j].deg > CLOSED_DEG) j++; }
    return j < frames.length && Math.abs(frames[j].T - ear) <= .2 ? (frames[j].T - ear) * 1000 : Infinity;
  });
}
const before = [], after = [], ceiling = [];
for (const c of clips) {
  const base = { file: `${c.name}.mp3`, text_sha256: c.name };
  const untimed = { ...base };
  const timed = { ...base, timing: { ...aligned[c.name], reviewed: true } };     // as a reviewer marks it
  const truth = { ...base, timing: { lang: 'en', reviewed: true, phones: c.phones.filter(p => p[2] !== 'SIL') } };
  assert.equal(trackOf(untimed), null); assert(trackOf(timed)); assert(trackOf(truth));
  const unreviewed = { ...base, timing: aligned[c.name] };
  assert.equal(trackOf(unreviewed), null, 'an unreviewed timing drives nothing');
  before.push(...jawErrors(c, play(c, untimed)));
  const run = play(c, timed);
  after.push(...jawErrors(c, run));
  ceiling.push(...jawErrors(c, play(c, truth)));
  // the lips the articulated faces draw: timed while the line plays, sealed through each closure, open on its vowels
  const tr = trackOf(timed);
  const during = run.filter(x => x.heard !== null && x.heard > .05 && x.heard < c.seconds - .05);
  assert(during.every(x => x.timed && x.lips), `${c.name}: the lips are the timed line's while it plays`);
  for (const t of tr.closures) {
    const i = tr.start.indexOf(t), len = tr.start[i + 1] - t;
    if (len < .05) continue;
    const mid = during.filter(x => x.heard >= t + .015 && x.heard <= t + len - .015);
    for (const x of mid) assert(x.lips.upper < .02 && x.lips.lower < .02, `${c.name}: lips sealed through the closure at ${t.toFixed(3)} (${JSON.stringify(x.lips)})`);
  }
  const open = during.filter(x => { const k = tr.start.findLastIndex(s => s <= x.heard); return ['aa', 'E', 'O'].includes(tr.fam[k]) && x.heard - tr.start[k] > .03; });
  assert(open.length && open.some(x => x.lips.lower > .15), `${c.name}: the lips open on its vowels`);
  report.clips[c.name].lip_frames = during.length;
}
report.jaw = { before: { median_ms: +quantile(before, .5).toFixed(1), p95_ms: quantile(before, .95), never_shut: before.filter(x => !Number.isFinite(x)).length, n: before.length },
  after: { median_ms: +quantile(after, .5).toFixed(1), p95_ms: +quantile(after, .95).toFixed(1), never_shut: after.filter(x => !Number.isFinite(x)).length, n: after.length },
  ceiling: { median_ms: +quantile(ceiling, .5).toFixed(1), p95_ms: +quantile(ceiling, .95).toFixed(1), n: ceiling.length } };
console.log(`drawn jaw BEFORE (no timing: the voice's loudness): ${fmt(before)}`);
console.log(`drawn jaw AFTER (the aligned timing, reviewed): ${fmt(after)}`);
console.log(`drawn jaw with the speech's own times (ceiling): ${fmt(ceiling)}`);
meets(after, 'drawn jaw after');
assert(after.filter(x => !Number.isFinite(x)).length < before.filter(x => !Number.isFinite(x)).length || quantile(after, .95) < quantile(before, .95), 'after shuts the jaw for more closures, or on time more often, than before');
console.log('PASS with the aligned timing the host\u2019s jaw shuts on each lip closure within the bar, and the lips the articulated faces draw seal through it');

// ---- 3. the CLI: an index entry's timing written unreviewed; a reviewed one kept
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'h15-align-'));
  try {
    const c = clips.find(x => x.stop === 'john');
    fs.copyFileSync(new URL(`${c.name}.wav`, DIR), path.join(tmp, 'john.wav'));
    fs.writeFileSync(path.join(tmp, 'mattie.wav'), fs.readFileSync(new URL(`${clips.find(x => x.stop === 'mattie').name}.wav`, DIR)));
    const reviewed = { lang: 'en', reviewed: true, phones: [[.1, .2, 'M']] };
    const index = { version: 1, clips: { a: { file: 'narration/john.wav', speaker: 'host', sha256: 'x' }, b: { file: 'narration/mattie.wav', speaker: 'host', timing: reviewed } } };
    const file = path.join(tmp, 'index.json');
    fs.writeFileSync(file, JSON.stringify(index));
    // the words: a script for each key, as narrate_jaunts would give (here through --keys with a text file per key)
    const r = spawnSync(process.execPath, [new URL('tools/align_line.mjs', here).pathname, '--audio', path.join(tmp, 'john.wav'), '--text', c.text], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert(out.timing.phones.length > 30 && out.timing.reviewed === false && !timingTrack(out.timing).error, 'the CLI prints a timing that parses');
    const w = spawnSync(process.execPath, [new URL('tools/align_line.mjs', here).pathname, '--index', file, '--clips', tmp, '--keys', 'a,b', '--texts', JSON.stringify({ a: c.text, b: 'unused' }), '--write'], { encoding: 'utf8' });
    assert.equal(w.status, 0, w.stderr);
    const back = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert(back.clips.a.timing && back.clips.a.timing.reviewed === false && back.clips.a.timing.clip_sha256 === 'x', 'the index entry has its timing, unreviewed, tied to its clip');
    assert.deepEqual(back.clips.b.timing, reviewed, 'a reviewed timing is kept');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log('PASS the CLI prints a line\u2019s timing and writes an index entry\u2019s unreviewed, keeping a reviewed one');
}

// ---- Spanish: the spelling rules give sounds human-visemes.js reads (no Spanish speech here to time)
{
  const ws = A.phonesOf('Bienvenidos a la casa; vive bien, mamá, con el perro.', 'es');
  const phones = ws.flatMap(w => w.phones);
  const tr = timingTrack({ lang: 'es', reviewed: true, phones: phones.map((p, i) => [i * .08, i * .08 + .08, p]) });
  assert(!tr.error, `Spanish sounds parse (${tr.error})`);
  assert(phones.includes('β') && phones.includes('b') && phones.includes('m') && phones.includes('r'), `Spanish b between vowels, b, m and rr (${phones.join(' ')})`);
  console.log('PASS Spanish words give sounds the viseme tables read');
}

if (process.argv.includes('--report')) console.log(JSON.stringify(report, null, 1));
console.log(`PASS lip alignment (T-4301): aligner closures ${fmt(lexErr)}; drawn jaw before ${fmt(before)}, after ${fmt(after)}`);
