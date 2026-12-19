#!/usr/bin/env node
// T-4175 (P6): the two nines at play on the White Stockings' game days (ball-game-1871.js,
// data/humans/ball_games_1871.json `players`). Pure checks, no browser:
//   - the file's diamond is the field's chalk lines (research.json) and its benches the grounds'
//     own (the sidecar); every source resolves, the liberty is written, every wear exists;
//   - a game day between the players' hours plans a game, and no other day or hour does;
//   - two nines of nine on the people rigs in their club's wear, an umpire, the cheering
//     spectators left to the desktop tiers; nobody named, nothing built from primitives;
//   - the pitch is underhand from the pitcher's place with no mound (the ball let go below the
//     hip), every flight lands where a castmate stands to meet it, and the ball is in nobody's
//     hand and in the air at once only during a flight;
//   - the loop closes: at its end every castmate stands where, and holds what, he did at its
//     beginning; nobody walks through the stands.
//   node tools/test_ball_game_1871.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const bg = await import(new URL('../renderers/web/js/ball-game-1871.js', import.meta.url).href);
const bc = await import(new URL('../renderers/web/js/ball-crowd-1871.js', import.meta.url).href);
const { castAt } = await import(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url).href);
// (human-wear.js and human-fight.js load three.js and the rigs: read as text here; test_human_fight.mjs
// poses the motions on a body.)
const src = (name) => fs.readFileSync(new URL(`../renderers/web/js/${name}`, import.meta.url), 'utf8');
const wearSrc = src('human-wear.js'), fightSrc = src('human-fight.js');
const PITCH_RELEASE = Number(/\n  pitch: \{[\s\S]*?\n    release: ([\d.]+)/.exec(fightSrc)?.[1]);
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const doc = read('data/humans/ball_games_1871.json');
const side = read('data/sidecars/1871/white_stockings_ball_grounds_1871.json');
const research = read('data/landmarks/research.json');
const pl = doc.players;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const near = (a, b, tol, m) => ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol, `${m} (${a} vs ${b})`);

// ---- the file -------------------------------------------------------------------------------
for (const s of pl.sources) ok(fs.existsSync(new URL(`../data/sources/${s}.json`, import.meta.url)), `source ${s} resolves`);
ok(fs.readFileSync(new URL('../docs/LIBERTIES.md', import.meta.url), 'utf8').includes(pl.liberty), `${pl.liberty} in LIBERTIES.md`);
const find = (o) => (Array.isArray(o) ? o.map(find).find(Boolean) : o && typeof o === 'object'
  ? (o.id === 'white_stockings_ball_ground_field_1871' ? o : Object.values(o).map(find).find(Boolean)) : null);
const field = find(research);
ok(field, 'the field record');
const [l1, l3] = field.lines;
assert.deepEqual(pl.diamond.home, l1.a); assert.deepEqual(pl.diamond.first_toward, l1.b); assert.deepEqual(pl.diamond.third_toward, l3.b); n += 3;
const benches = side.attributes.composition.value.benches;
ok(benches?.length === 2, 'the grounds have two benches');
assert.deepEqual(pl.benches.home, benches[0].line); assert.deepEqual(pl.benches.visitors, benches[1].line); n += 2;
for (const w of [...pl.home_wear.map((x) => x.wear), ...Object.values(pl.visitor_wear)]) ok(new RegExp(`\\n    ${w}: nine\\(`).test(wearSrc), `wear ${w} exists`);
for (const g of doc.games) ok(pl.visitor_wear[g.visitors], `${g.date}: the ${g.visitors}' wear is named`);
for (const a of ['pitch', 'swing', 'throw', 'catch', 'cheer']) ok(new RegExp(`\\n  ${a}: \\{`).test(fightSrc) && new RegExp(`BALL_ACTS = [^\\n]*'${a}'`).test(fightSrc), `the ${a} motion`);
ok(PITCH_RELEASE === 0.85, 'the pitch lets go where ball-game-1871.js says');
// The nines are in flannel all over: every cloth they colour is one of the body's own materials, the
// waistcoat among them, and no piece is left off (the shirt is not modelled under the waistcoat, so a
// waistcoat left off showed the skin through the back; one named by a word the body lacks stayed grey).
{
  const glb = fs.readFileSync(new URL(`../assets/humans/${pl.body}.lod0.glb`, import.meta.url));
  const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
  const materials = new Set(gltf.materials.map((m) => m.name));
  const nineSrc = /\nconst nine = [\s\S]*?\n\}\);/.exec(wearSrc)?.[0] ?? '';
  const coloured = [...(/colours: Object\.freeze\(\{([\s\S]*?)\}\)/.exec(nineSrc)?.[1] ?? '').matchAll(/(\w+):/g)].map((x) => x[1]);
  ok(coloured.length >= 4, 'the nines colour the body\'s cloth');
  for (const c of coloured) ok(materials.has(c), `the body has the cloth "${c}" (${[...materials].join(', ')})`);
  ok(coloured.includes('garment_outer__waistcoat_wool'), 'the waistcoat is flannel too');
  ok(!/\bhide:/.test(nineSrc), 'no piece of the body is left off');
  // The stockings and belt are bands by height on the body as made, read through the skin's bind
  // matrices: the web bodies' positions are quantized, and read raw they put the whole breeches below
  // the knee (Boston's breeches came out red).
  const looksSrc = src('human-looks.js');
  ok(/export function bindPoseHeight\(/.test(looksSrc) && /bandCloth\(next, banded, bindY\)/.test(looksSrc), 'the bands are laid by the bind-pose height');
}

// ---- when ------------------------------------------------------------------------------------
const at = (date, hm) => bg.planGame(doc, { date, minute: hm[0] * 60 + hm[1] });
ok(at('1871-09-29', [15, 30]), 'the last game before the fire is played at 3:30');
ok(!at('1871-09-29', [12, 0]), 'nobody on the field at noon');
ok(!at('1871-09-29', [17, 30]), 'nobody on the field after the game');
ok(!at('1871-09-28', [15, 30]), 'no game on a day with none');
ok(bg.wearsOn(pl, { date: '1871-05-08', visitors: 'Cleveland Forest Citys' }).home === 'ball_chicago_spring_1871', 'blue breeches in May');
ok(bg.wearsOn(pl, { date: '1871-07-04', visitors: 'Rockford Forest Citys' }).home === 'ball_chicago_1871', 'white throughout from July');

// ---- who --------------------------------------------------------------------------------------
const plan = at('1871-09-29', [15, 30]);
const cast = plan.stage.cast;
const players = cast.filter((c) => /^ball_(home|visitors)_/.test(c.extra));
ok(players.length === 18, 'two nines');
for (const c of players) {
  ok(c.dress === pl.body && /^ball_/.test(c.wear) && !c.person, `${c.extra}: an unnamed figure on the people rigs in a club's wear`);
  ok(/\(unnamed\)$/.test(c.name), `${c.extra}: says he is unnamed`);
}
ok(players.filter((c) => c.wear === 'ball_boston_1871').length === 9, 'Boston in red stockings on the 29th');
ok(cast.some((c) => c.extra === 'ball_umpire'), 'an umpire');
const cheerers = cast.filter((c) => /^ball_cheer_/.test(c.extra));
ok(cheerers.length >= 6 && cheerers.every((c) => c.tier === 'desktop'), 'spectators cheering, left out on phones');
ok(cast.every((c) => c.beats.every((b, i, a) => i === 0 || a[i - 1].t <= b.t)), 'every castmate\'s beats in order');

// ---- the play ----------------------------------------------------------------------------------
const pitches = cast.flatMap((c) => c.beats.filter((b) => b.act === 'pitch').map((b) => ({ c, b })));
ok(pitches.length >= 12, `pitches (${pitches.length})`);
const D = bg.diamond(pl);
for (const { c, b } of pitches) {
  const s = castAt(c, b.t);
  const [x, y] = D.field([s.e, s.n]);
  ok(Math.abs(x - y) < 0.5 && Math.hypot(x, y) > 13.7 && Math.hypot(x, y) < 15.6, `${c.extra} pitches from between the 45 and 51 ft lines (${Math.hypot(x, y).toFixed(1)} m)`);
  const f = plan.flights.find((q) => Math.abs(q.t0 - (b.t + PITCH_RELEASE)) < 0.02);
  ok(f && f.a[2] < 0.7, `${c.extra}'s pitch let go below the hip`);
}
ok(cast.some((c) => c.beats.some((b) => b.act === 'swing')), 'strikers swing');
ok(cast.filter((c) => c.beats.some((b) => b.act === 'cheer')).length === cheerers.length, 'the crowd cheers');
// every flight lands in a hand: a castmate within reach of its end when it ends (or on the ground)
const castAtT = (t) => cast.map((c) => ({ c, s: castAt(c, t, { walkSpeed: 1.3 }) }));
let met = 0;
for (const f of plan.flights) {
  const end = f.t1;
  const who = castAtT(end).filter(({ s }) => !s.hidden && Math.hypot(s.e - f.b[0], s.n - f.b[1]) < 4.5);
  if (who.length) met++;
}
ok(met / plan.flights.length > 0.9, `flights end at someone (${met}/${plan.flights.length})`);
const mid = plan.flights[3];
const ball = bg.ballAt(plan, (mid.t0 + mid.t1) / 2);
ok(ball && ball.h > 0, 'the ball is in the air in its flight');
ok(bg.ballAt(plan, plan.stage.loop_from - 1) === null, 'no ball in the air before the game');

// ---- the loop ---------------------------------------------------------------------------------
const { loop_from: L0, loop_s: L1 } = plan.stage;
ok(L1 - L0 > 120 && L0 > 30, `an inning loops (${L0}..${L1} s)`);
for (const c of cast) {
  const a = castAt(c, L0 - 0.001), b = castAt(c, L1 - 0.001);
  near([a.e, a.n], [b.e, b.n], 0.05, `${c.extra} ends the inning where he began it`);
  ok(a.arm === b.arm && a.hidden === b.hidden, `${c.extra} holds what he held (${a.arm} vs ${b.arm})`);
}
// nobody's way goes over a stand's rows
const decks = bc.tierDecks(doc);
const inside = ([e, n], pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) c = !c; } return c; };
for (const c of cast) for (const b of c.beats) for (const p of b.walk ?? []) ok(!decks.some((d) => inside(p, d.pts)), `${c.extra} walks clear of the stands at ${p}`);

console.log(`ball game 1871: ${n} checks pass — ${players.length} players, ${pitches.length} pitches, ${plan.flights.length} flights, an inning of ${(L1 - L0).toFixed(0)} s`);
