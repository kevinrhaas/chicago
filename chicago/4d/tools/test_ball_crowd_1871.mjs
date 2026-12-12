#!/usr/bin/env node
// T-4172 (W12): the 1871 ball grounds' game-day crowd (ball-crowd-1871.js,
// data/humans/ball_games_1871.json). Pure checks, no browser:
//   - the games are the schedule's sixteen home dates before the fire, every one sourced;
//     29 September the fullest, with its 7,000 and its hour cited;
//   - the file's copy of the stands' rows and the placement match the landmark's sidecar;
//   - nobody before the crowd comes or after it goes, nobody on a day with no game or with the
//     fire on; the stands fill first and the outfield ropes only for the biggest crowds;
//   - each place is inside the grounds and faces the field; arrivals are listed at a gate
//     first, so the crowd layer walks them in; the stands' rows are decks at the rows' heights.
//   node tools/test_ball_crowd_1871.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const bc = await import(new URL('../renderers/web/js/ball-crowd-1871.js', import.meta.url).href);
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const doc = read('data/humans/ball_games_1871.json');
const side = read('data/sidecars/1871/white_stockings_ball_grounds_1871.json');
const people = read('data/humans/inside_1871.json').people;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

// ---- the file -------------------------------------------------------------------------------
ok(doc.games.length === 16, 'sixteen home games in Chicago before the fire');
for (const g of doc.games) ok(/^1871-(0[5-9])-\d\d$/.test(g.date) && g.date < '1871-10-08', `${g.date}: a date before the fire`);
for (const s of doc.sources) ok(fs.existsSync(new URL(`../data/sources/${s}.json`, import.meta.url)), `source ${s} resolves`);
const last = doc.games.find((g) => g.date === '1871-09-29');
ok(last && last.share === 1 && last.began === '15:05' && /7,000/.test(last.crowd), 'the last game before the fire: full, 3:05, 7,000');
for (const g of doc.games) ok(g.share <= last.share, `${g.date}: no crowd above the 29th's`);
for (const s of last.sources) ok(fs.existsSync(new URL(`../data/sources/${s}.json`, import.meta.url)), `source ${s} resolves`);
const comp = side.attributes.composition.value;
ok(doc.tiers.length === comp.tiers.length, 'the stands as the sidecar has them');
doc.tiers.forEach((t, i) => { for (const k of ['line', 'n', 'rise', 'tread', 'z0', 'aisles']) assert.deepEqual(t[k], comp.tiers[i][k], `tier ${i} ${k} as the sidecar`); n++; });
for (const k of ['local_e', 'local_n', 'rotation_deg']) { assert.equal(doc.placement[k], side.placement[k], `placement ${k} as the sidecar`); n++; }
ok(fs.readFileSync(new URL('../docs/LIBERTIES.md', import.meta.url), 'utf8').includes(doc.liberty), `${doc.liberty} in LIBERTIES.md`);

// ---- the places -------------------------------------------------------------------------------
const laid = bc.layGrounds(doc);
ok(laid.length > 3000, `the grounds hold thousands (${laid.length})`);
const again = bc.layGrounds(doc);
ok(JSON.stringify(again.slice(0, 50)) === JSON.stringify(laid.slice(0, 50)), 'laid the same every time');
const P = side.placement, th = (P.rotation_deg * Math.PI) / 180;
const toUV = (e, nn) => { const de = e - P.local_e, dn = nn - P.local_n; return [de * Math.cos(th) - dn * Math.sin(th), de * Math.sin(th) + dn * Math.cos(th)]; };
for (const p of laid) {
  const [u, v] = toUV(p.e, p.n);
  assert.ok(u > 0 && u < 108 && v > 0 && v < 140, `${p.k} inside the fence (${u.toFixed(1)}, ${v.toFixed(1)})`);
  // facing the pitcher's points, give or take a glance
  const [lu, lv] = doc.look_at, want = ((Math.atan2(lu - u, lv - v) * 180) / Math.PI + 360) % 360;
  const off = Math.abs((((p.heading - want) % 360) + 540) % 360 - 180);
  assert.ok(off < 30, `${p.k} faces the field (${off.toFixed(0)} off)`);
  assert.ok(p.come >= 14 * 60 && p.come <= 15 * 60 + 5 && p.go >= 17 * 60 + 5 && p.go <= 17 * 60 + 40, `${p.k} comes and goes in the hours`);
}
n += laid.length * 3;
const tierShare = laid.filter((p) => /^t\d+:/.test(p.k)).every((p) => p.fill < 0.45);
ok(tierShare, 'the stands fill first');
ok(laid.filter((p) => /rope/.test(p.k)).every((p) => p.fill >= 0.78), 'the outfield ropes only for the biggest crowds');

// ---- the source -------------------------------------------------------------------------------
let date = '1871-09-29', hour = 16, off = false;
const src = bc.createBallCrowd({ doc, date: () => date, hour: () => hour, people, off: () => off });
const mid = laid.reduce((a, p) => [a[0] + p.e / laid.length, a[1] + p.n / laid.length], [0, 0]);
const v = { e: mid[0], n: mid[1] };
const full = src.outdoors(v, 600, 99999);
ok(full.length > 3000, `29 September at four: the grounds full (${full.length})`);
ok(full.every((o) => o.far === true && o.activity === 'stand' && o.asset_id && o.dress_of), 'drawn only by the crowd, standing, dressed as the town');
ok(full.filter((o) => /^child_/.test(o.asset_id)).length < full.length * 0.15, 'a few children');
date = '1871-05-16';
const small = src.outdoors(v, 600, 99999);
ok(small.length < full.length * 0.7 && small.length > 1000, `an ordinary game: fewer (${small.length})`);
ok(!small.some((o) => /rope/.test(o.person)), 'an ordinary game: nobody at the ropes');
date = '1871-05-17';
ok(src.outdoors(v, 600, 99999).length === 0, 'no game, nobody');
date = '1871-09-29'; hour = 13.5;
ok(src.outdoors(v, 600, 99999).length === 0, 'nobody before the crowd comes');
hour = 18;
ok(src.outdoors(v, 600, 99999).length === 0, 'nobody after it goes');
hour = 14.6;
const coming = src.outdoors(v, 600, 99999);
ok(coming.length > 0 && coming.length < full.length * 0.6, `coming in at 14:36 (${coming.length})`);
const gates = new Set(laid.map((p) => `${p.gate.e},${p.gate.n}`));
const atGate = coming.filter((o) => gates.has(`${o.at.e},${o.at.n}`));
ok(atGate.length > 0, `some at a gate as they come (${atGate.length})`);
hour = 16; off = true;
ok(src.outdoors(v, 600, 99999).length === 0, 'none while the fire has the city');
off = false;
ok(src.outdoors({ e: v.e + 3000, n: v.n }, 600, 99999).length === 0, 'none listed far off');
ok(src.outdoors(v, 600, 200).length === 200, 'the limit holds');

// ---- the stands as ground ---------------------------------------------------------------------
const decks = bc.tierDecks(doc, () => 10);
ok(decks.length === doc.tiers.reduce((a, t) => a + t.n, 0), 'a deck a row');
for (const d of decks) {
  const [, ti, i] = d.id.split(':').map(Number);
  const t = doc.tiers[ti];
  assert.ok(Math.abs(d.y - (10 + t.z0 + i * t.rise)) < 1e-9, `${d.id} at its row's floor`);
  assert.equal(d.pts.length, 4);
  n += 2;
}
// a tier place stands on its own row
const { insideDeck } = await import(new URL('../renderers/web/js/deck-surface.js', import.meta.url).href);
const onRow = laid.filter((p) => /^t\d+:/.test(p.k)).slice(0, 400).every((p) => {
  const [, ti, i] = /^t(\d+):(\d+):/.exec(p.k).map(Number);
  return insideDeck(p.e, p.n, decks.find((d) => d.id === `ball-tier:${ti}:${i}`).pts);
});
ok(onRow, 'each in the stands stands on their own row');
console.log(`test_ball_crowd_1871: ${n} checks, PASS`);
