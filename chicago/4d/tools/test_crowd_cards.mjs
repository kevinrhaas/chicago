// SPDX-License-Identifier: GPL-3.0-or-later
// T-4319 (People H34): far cards move as smoothly as the middle bodies they stand in for.
// The 16 December review found renderers/web/js/crowd.js baking cards from idle and two walking
// poses, so a far walker strobed at the half-cycle and slid frozen between, while PR #2974 gave
// the middle bodies eight interpolated walk samples. Checks, on the real module and on the CPU:
//  - phase continuity: through a whole walk cycle a card shows the very frame the middle body
//    draws (Full) or a continuous dissolve between its two strides (the phone details), with no
//    half-cycle repeat: each of Full's eight walk poses is shown once a cycle, in order;
//  - the heading eases through a reversal one way, never flipping back and forth at the 180°
//    wrap, and the card's two headings blend continuously round the whole circle;
//  - a frame the cards are not written (HALF_RATE_FROM) draws them where they got to and on
//    through their poses, as the next written frame has them;
//  - a carried bundle stays on its walker across the middle-to-card hand-over;
//  - the memory diet (every phone, every weak computer) keeps its atlas bytes at every detail; Light
//    and Balanced off it add one seated picture (round 7);
//  - loads are drawn past LOAD_FAR_M while they still show (loadReach, round 7);
//  - a cost log: projected height and atlas cost at 30, 50, 70 and 110 m on each detail.
// What this cannot show: pixels. The card shader's dissolve, and a 4K lateral pan and follow,
// need a GPU and a real display; see the PR for what remains open.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';

const web = new URL('../renderers/web/', import.meta.url);
const three = new URL('vendor/three-0.185.1/', web);
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'three') return { url: new URL('three.module.js', three).href, shortCircuit: true };
    if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice(6), three).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const THREE = await import(new URL('three.module.js', three));
const crowd = await import(new URL('js/crowd.js', web));
hooks.deregister();
const { cardLayout, cardPose, cardPoses, cardYaws, cardAtlasBytes, turnToward, WALK_FRAMES, CARD_YAWS, CARD_CELL, MID, FAR, CAPS, HALF_RATE_FROM, LOAD_FAR_M } = crowd;
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const wrap = (x, n) => ((x % n) + n) % n;
const log = [];

// ── layouts: Full carries the walk's eight phases (and 1871's run); the phones' details keep theirs ──
const full = cardLayout('full'), fullRun = cardLayout('full', { run: true });
ok(full.walk === 8 && full.frames.slice(1).join() === '0,1,2,3,4,5,6,7', `Full bakes the eight shared walk samples (${full.frames.join()})`);
ok(fullRun.run === 0 && fullRun.frames.join() === full.frames.join(), `and a running crowd bakes no run of its own at Full: the walk's nine poses (${fullRun.frames.join()})`);
for (const tier of ['balanced', 'light']) {
  // T-4319 round 7: off the memory diet (a desktop turned down) they add the seated picture after the
  // walk; on it (every phone, every weak computer) the three poses they always had.
  const lay = cardLayout(tier, { run: true }), diet = cardLayout(tier, { run: true, compact: true });
  ok(lay.poses === 4 && lay.seat === 3 && lay.frames.join() === [WALK_FRAMES, 1, 1 + WALK_FRAMES / 2].join(), `${tier} keeps idle and the same two strides, and a seated picture after them (${lay.frames.join()}; seat ${lay.seat})`);
  ok(diet.poses === 3 && diet.seat === 0 && diet.frames.join() === lay.frames.join(), `${tier} on the memory diet: the three poses, no seated picture`);
}
const compactFull = cardLayout('full', { run: true, compact: true });
ok(compactFull.poses === 3, 'Full chosen on a phone or weak computer (the memory diet) keeps the three as well');
ok(cardLayout('full', { run: true, maxTexture: 2048 }).poses === 3, 'a GPU whose textures stop short of the wider row keeps the three');
// The bytes before T-4319: CARD_YAWS x 3 cells a row, a picture and its half-size mask, with mips.
const before = (tier, rows, poses = 3) => { const [w, h] = CARD_CELL[tier], c = poses * CARD_YAWS; return Math.round((c * w * rows * h * 4 + c * (w >> 1) * rows * (h >> 1) * 4) * 4 / 3); };
for (const rows of [1, 13, 20]) for (const tier of ['balanced', 'light']) {
  ok(cardAtlasBytes(cardLayout(tier, { run: true, compact: true }), rows) === before(tier, rows), `${tier} on the memory diet: the atlas for ${rows} dresses is the bytes it was (${before(tier, rows)})`);
  ok(cardAtlasBytes(cardLayout(tier, { run: true }), rows) === before(tier, rows, 4), `${tier} off it: one pose more (${before(tier, rows, 4) - before(tier, rows)} bytes for ${rows})`);
}
ok(cardAtlasBytes(compactFull, 13) === before('full', 13), 'and so is Full on the memory diet');
ok(main().every((s) => /compact: lowMem/.test(s)), 'main.js puts every crowd it makes on the memory diet with the rest of the page');
{
  // The memory diet is every touch device and every weak computer, whatever detail it runs at, so no
  // phone draws Light's or Balanced's wider row (device-profile.js decide -> main.js lowMem).
  const { decide } = await import(new URL('js/device-profile.js', web));
  for (const cls of ['weak', 'standard', 'strong']) ok(decide(cls, { touch: true }).lowMemory, `a ${cls} phone or tablet is on the memory diet`);
  ok(decide('weak').lowMemory && !decide('standard').lowMemory, 'and a weak computer; a standard one is not');
  const src = fs.readFileSync(new URL('js/main.js', web), 'utf8');
  ok(/const lowMem = coarse \|\| !!device\.choice\?\.lowMemory/.test(src), 'main.js: lowMem is a coarse pointer or the device\'s diet');
}
function main() {
  const src = fs.readFileSync(new URL('js/main.js', web), 'utf8');
  return [...src.matchAll(/createCrowd\(\{[^)]*?\}\)/gs)].map((m) => m[0]);
}

// ── phase continuity through a whole cycle ──────────────────────────────────────────────────────
// The middle body draws frame f = ((cycle + 1 - walkOrigin) % 1) * WALK_FRAMES, blending to the
// next. A card is the same body's pictures: on Full its two poses and share ARE that frame.
for (const [tier, lay] of [['full', full], ['light', cardLayout('light')]]) {
  const origin = 0.137, pace = 1.4, stride = 1.45, dt = 1 / 60;
  let cycle = 0.61, worstFrame = 0, worstJump = 0, last = null;
  const shown = [];
  for (let n = 0; n < 2 * Math.ceil(stride / pace / dt); n++) {
    cycle = (cycle + (pace * dt) / stride) % 1;
    const f = ((cycle + 1 - origin) % 1) * WALK_FRAMES;
    const pose = cardPose(lay, { walking: true, frame: f, cycle, cyclesPerS: pace / stride });
    const { a, b, t } = cardPoses(pose);
    ok(a >= 1 && a <= lay.walk && b >= 1 && b <= lay.walk && t >= 0 && t < 1, `${tier}: two walk poses and a share`);
    ok(b - 1 === (a - 1 + 1) % lay.walk, `${tier}: blending to the next pose round the walk`);
    // The frame drawn: the first pose's frame plus the share of the step to the next.
    const drawn = wrap(lay.frames[a] + t * (WALK_FRAMES / lay.walk), WALK_FRAMES);
    if (lay.walk === WALK_FRAMES) worstFrame = Math.max(worstFrame, Math.abs(wrap(drawn - f + 4, 8) - 4));
    const place = a - 1 + t;
    if (last != null) worstJump = Math.max(worstJump, Math.abs(wrap(place - last + lay.walk / 2, lay.walk) - lay.walk / 2));
    last = place;
    if (shown[shown.length - 1] !== a) shown.push(a);
  }
  const perCycle = lay.walk * (pace * dt) / stride;
  ok(worstJump <= perCycle + 1e-9, `${tier}: the place along the walk moves on by the frame's share only (worst ${worstJump.toFixed(4)} poses, a frame ${perCycle.toFixed(4)})`);
  if (lay.walk === WALK_FRAMES) ok(worstFrame < 1e-9, `${tier}: every frame the card shows the middle body's own frame (worst ${worstFrame.toExponential(1)})`);
  // No half-cycle repeat: in two cycles each pose comes round twice, in order, each once a cycle.
  const counts = new Map(); for (const a of shown) counts.set(a, (counts.get(a) ?? 0) + 1);
  ok(counts.size === lay.walk && [...counts.values()].every((c) => c >= 2 && c <= 3), `${tier}: each of the ${lay.walk} walk poses comes round once a cycle (${shown.join(' ')})`);
  ok(shown.every((a, i) => i === 0 || a - 1 === (shown[i - 1]) % lay.walk), `${tier}: in order, never back a step`);
  log.push({ check: 'phase', tier, walkPoses: lay.walk, worstJumpPoses: +worstJump.toFixed(4), worstFrameError: tier === 'full' ? worstFrame : 'n/a (two strides dissolved)' });
}
// Before: pose = cycle < 0.5 ? stride 1 : stride 2, whatever frame the middle body was on.
{
  let worst = 0;
  for (let c = 0; c < 1; c += 0.001) {
    const f = ((c + 1 - 0.137) % 1) * WALK_FRAMES, old = c < 0.5 ? 1 : 5;
    worst = Math.max(worst, Math.abs(wrap(old - f + 4, 8) - 4));
  }
  ok(worst > 2, `(before: a card's stride was up to ${worst.toFixed(2)} of 8 frames off the middle body's at the hand-over)`);
  log.push({ check: 'phase', before: 'idle + two strides by cycle < 0.5', worstFrameError: +worst.toFixed(2) });
}
// Stopping and starting settle through the stride nearest, never a jump through the walk.
{
  const pose = cardPose(full, { walking: true, frame: 3.4, cyclesPerS: 1 });
  const s = cardPoses(pose, 0.4);
  ok(s.a === 1 + 3 && s.b === 0 && s.t === 0.4, 'settling into standing: the nearest stride and the idle, by its share');
  ok(cardPoses(cardPose(full, { walking: false }), 1).t === 1, 'standing: the idle whole');
}
// The run: its own poses where the layout has them; the walk's otherwise.
{
  // A layout with the run baked (none is today: CARD_RUN), so the reader stays proven for one.
  const baked = Object.freeze({ ...full, run: 4, frames: Object.freeze([...full.frames, WALK_FRAMES + 1, WALK_FRAMES + 3, WALK_FRAMES + 5, WALK_FRAMES + 7]), poses: 13, cols: 13 * 8 });
  const r = cardPose(baked, { running: true, cycle: 0.6, cyclesPerS: 1.5 });
  ok(r.start === 9 && r.count === 4 && Math.abs(r.u - 2.4) < 1e-9 && Math.abs(r.rate - 6) < 1e-9, 'a runner reads the run\'s poses');
  const w = cardPose(fullRun, { running: true, cycle: 0.6, cyclesPerS: 1.5 });
  ok(w.start === 1 && w.count === 8, 'and with no run baked (Full on a running crowd), the walk\'s');
}

// ── headings: no flip at the 180° wrap; the card's headings blend all round ────────────────────
{
  // A way reversing at 60 frames a second: the heading wanted jitters 5° either side of the
  // opposite (a to-and-fro walker's own small corrections), more than a frame's turn.
  const most = Math.min(crowd.TURN_DEG_S / 60, crowd.TURN_FRAME_DEG);
  let hd = 10, dir = 0, sign = 0, flips = 0, oldHd = 10, oldFlips = 0, oldSign = 0;
  for (let i = 0; i < 90; i++) {
    const want = 190 + (i % 2 ? 5 : -5);
    const before = hd;
    ({ hd, dir } = turnToward(hd, want, most, dir));
    // A flip: the turn changing its way while still more than 20° from where it is going (once
    // there, following the jitter by a degree is tracking it, not a flip).
    const off = (h) => Math.abs(wrap(h - want + 180, 360) - 180);
    const s = Math.sign(wrap(hd - before + 180, 360) - 180);
    if (off(before) > 20) { if (s && sign && s !== sign) flips++; if (s) sign = s; }
    // before T-4319
    const d = ((want - oldHd + 540) % 360) - 180, prev = oldHd;
    oldHd = (oldHd + Math.max(-most, Math.min(most, d)) + 360) % 360;
    const os = Math.sign(wrap(oldHd - prev + 180, 360) - 180);
    if (off(prev) > 20) { if (os && oldSign && os !== oldSign) oldFlips++; if (os) oldSign = os; }
  }
  ok(flips === 0 && Math.abs(wrap(hd - 190 + 180, 360) - 180) <= 5 + most, `a reversal turns one way, all the way round (${flips} flips, at ${hd.toFixed(1)}°)`);
  ok(oldFlips > 0, `(before: the same reversal swung back and forth ${oldFlips} times)`);
  log.push({ check: 'heading', reversalFlips: flips, beforeFlips: oldFlips });
  const neg = turnToward(350, -20, 14);
  ok(Math.abs(neg.hd - 340) < 1e-9, `a heading given below zero turns the short way (${neg.hd})`);
  const done = turnToward(100, 105, 14, 1);
  ok(done.hd === 105 && done.dir === 0, 'and a turn that arrives forgets its way');
  // Card headings: the place among the eight is continuous as the eye goes round (no jump at the wrap).
  let worst = 0, prev = null;
  for (let a = -Math.PI; a <= Math.PI * 3; a += 0.002) {
    const { a: k0, b: k1, t } = cardYaws(Math.sin(a), Math.cos(a));
    ok(k1 === (k0 + 1) % CARD_YAWS && t >= 0 && t < 1, 'two neighbouring headings');
    const place = k0 + t;
    if (prev != null) worst = Math.max(worst, Math.abs(wrap(place - prev + 4, 8) - 4));
    prev = place;
  }
  ok(worst < 0.01, `the eye going round the card moves its heading smoothly (worst ${worst.toFixed(4)} of a heading a step)`);
  // Crisp facing a baked view, a dissolve only near half way, and continuous through it.
  const at = (deg) => cardYaws(Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180));
  ok(at(45).share === 0 && at(45 + 45 * 0.25).share === 0 && at(45 + 45 * 0.75).share === 1, 'one picture facing a baked heading');
  ok(Math.abs(at(45 + 22.5).share - 0.5) < 1e-9, 'and half of each half way between');
  // The share of pixels showing each baked view, as the eye goes round: never a jump.
  const mixOf = (y) => { const m = new Float64Array(CARD_YAWS); m[y.a] += 1 - y.share; m[y.b] += y.share; return m; };
  let jump = 0, was = mixOf(at(0));
  for (let d = 0.01; d <= 360.001; d += 0.01) {
    const now = mixOf(at(d));
    jump = Math.max(jump, now.reduce((sum, x, k) => sum + Math.abs(x - was[k]), 0));
    was = now;
  }
  ok(jump < 0.01, `the views drawn never jump as the eye goes round (worst ${jump.toFixed(4)} of the pixels a hundredth of a degree)`);
}

// ── the layer itself: a far crowd past HALF_RATE_FROM, walking, one carrying a bundle ─────────
{
  const bone = new THREE.Bone(); bone.name = 'root';
  const mk = (name, mat, r, color) => {
    const g = new THREE.CylinderGeometry(r, r, 1.6, 12, 8).translate(0, 0.8, 0);
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1;
    g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
    const m = new THREE.MeshStandardMaterial({ color }); m.name = mat;
    const mesh = new THREE.SkinnedMesh(g, m); mesh.name = name;
    return mesh;
  };
  const body = mk('fig_body_lod3', 'skin', 0.2, 0xd0a080), coat = mk('fig_coat_lod3', 'garment_outer__coat', 0.21, 0x202840);
  const scene = new THREE.Group(); scene.add(bone, body, coat);
  const skeleton = new THREE.Skeleton([bone]); body.bind(skeleton); coat.bind(skeleton);
  const walk = new THREE.AnimationClip('walk', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 0.5, 1], [0, 0, 0, 0.1, 0, 0, 0, 0, 0])]);
  const idle = new THREE.AnimationClip('idle', 1, [new THREE.VectorKeyframeTrack('root.position', [0, 1], [0, 0, 0, 0, 0, 0])]);
  const assets = { acquire: () => Promise.resolve({ scene, animations: [walk, idle] }), release() {} };
  const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {}, render() {} };
  const days = { outdoors: () => [], get when() { return { date: '1871-10-11', hour: 10 }; }, get handedBack() { return 0; } };
  // HALF_RATE_FROM + 40 walkers on lanes 130-400 m north, walking east at 1.4 m/s; one, nearer, with
  // a bundle, walking out north across the middle tier's far edge.
  const listed = Array.from({ length: HALF_RATE_FROM + 160 }, (_, i) => {
    const n = 120 + (i % 30) * 8, e0 = -150 + Math.floor(i / 30) * 11;
    return { person: `w${i}`, asset_id: 'coat', far: true, path: [[e0, n], [e0 + 600, n]], minute: 600, pace: 1.4, d: Math.hypot(e0, n) };
  });
  listed.push({ person: 'laden', asset_id: 'coat', far: true, path: [[2, 20], [2, 400]], minute: 600, pace: 1.4, load: 'bundle', d: 20 });
  const layer = crowd.createCrowd({ renderer, humans: { actors: [], assets, shown: true }, days, tier: 'full', scene: '1871' });
  layer.addSource({ outdoors: () => listed });
  const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 3000);
  camera.position.set(0, 1.6, 0); camera.lookAt(0, 1.6, -100); camera.updateMatrixWorld();
  const dt = 1 / 60;
  const step = () => layer.update(dt, camera, { e: camera.position.x, n: -camera.position.z });
  // Stand the eye 95 m south of the laden walker (where its day has it now), then let the town settle.
  step();
  const at = layer.sample(listed.length).find((s) => s.key === 'laden');
  camera.position.set(0, 1.6, -(at.n - 95)); camera.updateMatrixWorld();
  for (let i = 0; i < 240; i++) { step(); if (i % 20 === 0) await new Promise((r) => setImmediate(r)); }
  const cards = layer.group.getObjectByName("crowd_cards");
  ok(cards && cards.geometry.instanceCount > HALF_RATE_FROM / 2, `the far crowd is cards (${cards?.geometry.instanceCount})`);
  ok(layer.census().cardPoses?.walk === 8, `Full's layer bakes eight walk poses (${JSON.stringify(layer.census().cardPoses)})`);
  const read = () => {
    const g = cards.geometry, n = g.instanceCount, out = [];
    for (let i = 0; i < n; i++) out.push({ x: g.attributes.iPos.getX(i), z: g.attributes.iPos.getZ(i), pose: g.attributes.iPose.array.slice(i * 4, i * 4 + 4), move: g.attributes.iMove.array.slice(i * 4, i * 4 + 4) });
    return out;
  };
  // Walk on, and compare what a skipped frame draws (the last written, moved on by uAge) with the next
  // written frame: the same person, a frame later, within a centimetre and a hundredth of a pose.
  let halves = 0, matched = 0, worstPos = 0, worstPose = 0, wrote = read(), laden = 0, ladenFrames = 0, ladenGap = 0, card = false, mid = false;
  // The eye backs away south at 3 m/s, so the laden walker crosses the middle tier's far edge.
  for (let i = 0; i < 600; i++) {
    camera.position.z += 0.05; camera.updateMatrixWorld();
    step();
    const age = cards.material.userData.uAge.value;
    const now = read();
    const same = now.length === wrote.length && now.every((c, k) => c.x === wrote[k].x && c.z === wrote[k].z);
    if (age > 0) {
      halves++;
      ok(same && Math.abs(age - dt) < 1e-9, 'a skipped frame keeps the written cards, a frame older');
      // The shader draws them now at c + move x age; carried on a frame further (age + dt), that is
      // where the next written frame must put them, and how far along their poses.
      const ahead = age + dt;
      const drawn = wrote.map((c) => ({ x: c.x + c.move[0] * ahead, z: c.z + c.move[1] * ahead, u: c.pose[0] + c.move[2] * ahead, n: c.pose[2], w: c.pose[3] }));
      camera.position.z += 0.05; camera.updateMatrixWorld(); i++;
      step();
      const next = read();
      ok(cards.material.userData.uAge.value === 0, 'and the next frame writes them again');
      for (const d of drawn) {
        let best = null, bd = Infinity;
        for (const c of next) { const e = Math.hypot(c.x - d.x, c.z - d.z); if (e < bd) { bd = e; best = c; } }
        if (!best || bd > 0.05 || d.w > 0) continue;
        matched++;
        worstPos = Math.max(worstPos, bd);
        worstPose = Math.max(worstPose, Math.abs(wrap(best.pose[0] - d.u + d.n / 2, d.n) - d.n / 2));
      }
      wrote = next;
    } else wrote = now;
    // The bundle: on its walker every frame it is drawn, through the hand-over to its card.
    const p = layer.sample(listed.length).find((s) => s.key === 'laden');
    if (p && p.d < LOAD_FAR_M && p.wm + p.wf > 0.5) {
      ladenFrames++;
      card ||= p.wf > 0.5; mid ||= p.wm > 0.5;
      const loads = layer.group.getObjectByName('crowd_load_bundle');
      const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
      let near = Infinity;
      for (let j = 0; j < (loads?.count ?? 0); j++) { loads.getMatrixAt(j, m4); v.setFromMatrixPosition(m4); near = Math.min(near, Math.hypot(v.x - p.e, -v.z - p.n)); }
      if (near < 0.8) laden++; else ladenGap = Math.max(ladenGap, near);
    }
  }
  ok(halves > 50, `half the frames skip writing the cards (${halves} of 600)`);
  ok(matched > 1000, `skipped frames compared with the next written one (${matched} cards)`);
  ok(worstPos < 0.01, `a skipped frame draws each card where it got to (worst ${(worstPos * 100).toFixed(2)} cm off the next frame's)`);
  ok(worstPose < 0.01, `and on through its walk (worst ${worstPose.toFixed(4)} of a pose off)`);
  ok(mid && card && ladenFrames > 100 && laden === ladenFrames, `the bundle stays on its walker every frame, body and card (${laden} of ${ladenFrames}; worst gap ${ladenGap === 0 ? 0 : ladenGap.toFixed(2)} m)`);
  log.push({ check: 'half-rate', skippedFrames: halves, cardsCompared: matched, worstPosCm: +(worstPos * 100).toFixed(3), worstPose: +worstPose.toFixed(4) });
  log.push({ check: 'prop', framesDrawn: ladenFrames, framesWithBundle: laden, sawMiddleBody: mid, sawCard: card });
  layer.dispose();
}

// ── phone budgets, in the layer: on the memory diet the atlas is the size it was ───────────────
for (const [tier, compact] of [['light', true], ['balanced', true], ['full', true]]) {
  const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {}, render() {} };
  const layer = crowd.createCrowd({ renderer, humans: { actors: [], assets: { acquire: () => new Promise(() => {}), release() {} } }, tier, compact, run: true,
    assetIds: Array.from({ length: 13 }, (_, i) => `d${i}`), days: { outdoors: () => [] } });
  layer.update(0.05, new THREE.PerspectiveCamera(62, 1.6));
  const [w, h] = CARD_CELL[tier];
  ok(JSON.stringify(layer.census().atlas) === JSON.stringify([24 * w, 13 * h]), `${tier}${compact ? ' (memory diet)' : ''}: the atlas is ${24 * w} x ${13 * h}, as before (${layer.census().atlas})`);
  layer.dispose();
}
// T-4319 round 7: off the diet, Light and Balanced carry the seated picture: one pose (8 cells) wider.
for (const tier of ['light', 'balanced']) {
  const renderer = { getRenderTarget: () => null, getClearColor: (c) => c, getClearAlpha: () => 0, setRenderTarget() {}, setClearColor() {}, render() {} };
  const layer = crowd.createCrowd({ renderer, humans: { actors: [], assets: { acquire: () => new Promise(() => {}), release() {} } }, tier, compact: false, run: true,
    assetIds: Array.from({ length: 13 }, (_, i) => `d${i}`), days: { outdoors: () => [] } });
  layer.update(0.05, new THREE.PerspectiveCamera(62, 1.6));
  const [w, h] = CARD_CELL[tier];
  ok(JSON.stringify(layer.census().atlas) === JSON.stringify([32 * w, 13 * h]) && layer.census().cardPoses.seat === 3, `${tier} off the diet: the atlas is ${32 * w} x ${13 * h}, the seated picture last (${layer.census().atlas})`);
  layer.dispose();
}

// ── loads past LOAD_FAR_M: drawn while they show, out to the far edge ─────────────────────────
{
  const { loadReach, LOADS, LOAD_MIN_PX } = crowd;
  const pxPer = (H, fov = 62) => H / (2 * Math.tan((fov * Math.PI) / 360));
  for (const tier of ['full', 'balanced', 'light']) for (const kind of Object.keys(LOADS)) {
    for (const H of [1080, 2160]) {
      const r = loadReach(kind, pxPer(H), tier), longest = Math.max(...LOADS[kind].size);
      ok(r >= LOAD_FAR_M && r <= FAR[tier], `${tier} ${kind} at ${H}: between LOAD_FAR_M and the far edge (${r.toFixed(0)} m)`);
      ok(r === FAR[tier] || r === LOAD_FAR_M || Math.abs((longest * pxPer(H)) / r - LOAD_MIN_PX) < 1e-9, `${tier} ${kind} at ${H}: dropped where it covers LOAD_MIN_PX, no sooner`);
    }
    ok(loadReach(kind, pxPer(2160), tier) >= loadReach(kind, pxPer(1080), tier), `${tier} ${kind}: a sharper screen draws it no nearer`);
  }
  ok(loadReach('bundle', pxPer(2160), 'full') > 500, `a bundle stays on its far walker past 500 m at 4K (${loadReach('bundle', pxPer(2160), 'full').toFixed(0)} m)`);
  ok(loadReach('boards', pxPer(1080), 'light') === FAR.light, 'boards, 3.6 m long, are drawn to the far edge on any screen');
  ok(loadReach('bundle', 0, 'full') === LOAD_FAR_M && loadReach('nothing', pxPer(1080)) === 0, 'no lens: LOAD_FAR_M, as before; no such load: none');
  for (const H of [1080, 2160]) for (const kind of ['bundle', 'bed', 'boards']) {
    log.push({ check: 'load-reach', kind, bufferHeight: H, full: +loadReach(kind, pxPer(H), 'full').toFixed(0), balanced: +loadReach(kind, pxPer(H), 'balanced').toFixed(0), light: +loadReach(kind, pxPer(H), 'light').toFixed(0), before: LOAD_FAR_M });
  }
}

// ── the cost log: projected height and atlas cost at 30, 50, 70 and 110 m ────────────────────
{
  // main.js's camera: 62° vertical. A 1.7 m figure on a 2160-pixel-high (4K) and a 1080 one.
  const fov = 62, tall = 1.7, rows = 13;
  const px = (d, H) => (tall / (2 * d * Math.tan((fov * Math.PI) / 360))) * H;
  for (const tier of ['full', 'balanced', 'light']) {
    const lay = cardLayout(tier, { run: true }), [cw, ch] = CARD_CELL[tier];
    for (const d of [30, 50, 70, 110]) {
      const drawn = d < MID[tier][0] ? 'whole figure' : d < MID[tier][1] ? 'middle body (8 interpolated walk frames)' : 'card';
      log.push({ check: 'cost', tier, metres: d, px4k: +px(d, 2160).toFixed(1), px1080: +px(d, 1080).toFixed(1), drawn,
        cardTexelsPerPx4k: +(((ch * tall) / 2) / px(d, 2160)).toFixed(2), cardPoses: lay.poses,
        atlasMiB13: +(cardAtlasBytes(lay, rows) / 1048576).toFixed(2), atlasMiBBefore13: +(before(tier, rows) / 1048576).toFixed(2),
        instanceBytesAdded: CAPS[tier].far * 32, cardCap: CAPS[tier].far, farEdge: FAR[tier] });
    }
    // Where the card begins (the middle tier's far edge): at least a texel of atlas a screen pixel,
    // on a 4K screen for the desktops' details and a 1080-high one for Light, a phone's (whose
    // picture is 48 high: at 70 m on a 4K buffer it is 0.94 of a texel a pixel, logged below).
    const H = tier === 'light' ? 1080 : 2160;
    ok(((ch * tall) / 2) / px(MID[tier][1], H) >= 1, `${tier}: at the card's near edge (${MID[tier][1]} m) the atlas has a texel for every pixel ${H} high`);
    ok(cw === ch / 2, `${tier}: one 1 m x 2 m frame a picture`);
  }
  const f = log.find((r) => r.check === 'cost' && r.tier === 'full' && r.metres === 110);
  ok(f.atlasMiB13 > f.atlasMiBBefore13, 'Full pays for its poses in atlas bytes, and the log says how much');
}

for (const r of log) console.log(JSON.stringify(r));
console.log(`test_crowd_cards: PASS (${checks} checks)`);
