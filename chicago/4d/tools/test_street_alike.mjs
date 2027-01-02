// SPDX-License-Identifier: GPL-3.0-or-later
// T-4740. Look-alikes and bodies on the walks. The 1871 street crowd's people of different parties who
// come near each other are not dealt one look (crowd-glance.js, town-crowd-1871.js dealOf), a party goes
// round a lamp together or through a pinch in file (postSteps), and two of it keep the width of their
// clothes (human-spacing.js partyApart); 1933's visitors near one another likewise (dealSeeds1933).
// Nobody is added, moved or left out for it. Node only.
//   node tools/test_street_alike.mjs
import assert from 'node:assert/strict';
import { townOf, passBy, STANDS, glance, glanceOfRow } from './street_passing_alike.mjs';
const t0 = Date.now();
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const js = (f) => import(new URL(`../renderers/web/js/${f}`, import.meta.url).href);
const { postSteps, stepLane, aroundPosts, postGrid, POST_CLEAR_M } = await js('town-crowd-1871.js');

// 1. The glance: dark coat, tan trousers and a cap is the same man twice; another coat or hat is not.
{
  const lad = (coat, legs, hat) => glance.glanceOf('teen_boy_1904', { colours: { garment_upper__child_jacket_1904: coat, garment_lower__child_trousers_1904: legs }, hat });
  const cap = { kind: 'cap', rgb: [0.05, 0.05, 0.05] };
  const a = lad([0.02, 0.02, 0.03], [0.3, 0.2, 0.1], cap);
  ok(glance.alike(a, lad([0.03, 0.03, 0.03], [0.27, 0.19, 0.1], cap)), 'two lads in dark coats, tan trousers and caps are alike');
  ok(!glance.alike(a, lad([0.35, 0.3, 0.2], [0.3, 0.2, 0.1], cap)), 'a light coat is not a dark one');
  ok(!glance.alike(a, glance.glanceOf('nelson_christine_1904_errand')), 'nor a woman a lad');
}
// 2. Round a post: a party of two steps to one side of it, as far off as one alone; with no room, in file.
{
  const g = postGrid([{ e: 20, n: 0.2, r: 0.15 }]);
  {
    const lane = [[0, 0], [40, 0]], half = 0.39;
    const wide = postSteps(lane, g, -3, 3, half);
    ok(wide.length === 1 && !wide[0].pinch, 'room on the walk: one step, no pinch');
    const off = [-half, half].map((x) => stepLane([[0, -x], [40, -x]], wide, x)).map((l) => Math.min(...l.filter((p) => Math.abs(p[0] - 20) < 1.5).map((p) => Math.abs(p[1] - 0.2))));
    ok(Math.min(...off) >= 0.15 + POST_CLEAR_M - 1e-6 && Math.abs(off[0] - off[1]) > 0.7, `both clear of it on one side (${off.map((x) => x.toFixed(2))} m)`);
    const tight = postSteps(lane, g, -0.1, 0.1, half);
    ok(tight.length === 1 && tight[0].pinch, 'no room: a pinch, passed in file');
    assert.deepEqual(stepLane(lane, postSteps(lane, g), 0), aroundPosts(lane, g)); checks++;
  }
}
// 3. State Street and Lake Street, the same minute and a half walked with the old deal and the new.
const at = { hour: 12.5, date: '1871-10-09' };
const sum = { was: { alikePairS: 0, listed: 0 }, now: { alikePairS: 0, listed: 0, partyTouchS: 0, partyTorsoS: 0, partyS: 0 } };
for (const stand of ['state', 'lake']) for (const which of ['was', 'now']) {
  const r = passBy({ source: townOf({ ...at, persons: which === 'now' }), at: STANDS[stand], seconds: 75, ...at });
  for (const k in sum[which]) sum[which][k] += r[k];
  if (which === 'now') ok(r.partyAlike === 0, `${stand}: nobody in a party like another of it`);
}
console.log(`1871, Monday 12:30, State and Lake, 75 s each: alike pairs of different parties within 4 m, ${sum.was.alikePairS} pair-seconds before, ${sum.now.alikePairS} after; bodies of a party touching ${sum.now.partyTouchS} s, torsos ${sum.now.partyTorsoS} s, of ${sum.now.partyS}`);
ok(sum.was.listed === sum.now.listed, `the same number of people (${sum.was.listed}, ${sum.now.listed})`);
ok(sum.now.alikePairS < sum.was.alikePairS / 4, 'look-alikes near each other under a quarter of what they were');
ok(sum.now.partyTouchS < sum.now.partyS * 0.01, 'a party walks clear of its own sleeves and skirts');
// 3b. Sunday 1 October, with the townspeople of State Street out at their doors, corners and errands in the
// dress of their records: nobody passing is dealt one of theirs.
{
  const { dayOf, insideOf } = await import('./people_review_60s.mjs');
  const o = { hour: 15.5, date: '1871-10-01' }, out = {};
  for (const which of ['was', 'now']) {
    const r = passBy({ source: townOf({ ...o, persons: which === 'now', people: insideOf('1871').people }), at: STANDS.state, seconds: 60, ...o, town: dayOf('1871', { ...o, at: STANDS.state }).layer });
    out[which] = [...r.near].filter(([k, x]) => x.twin && k.split('|').some((q) => !q.startsWith('town:')) && k.includes('town:')).reduce((a, [, x]) => a + x.s, 0);
  }
  console.log(`1871, Sunday 1 October 15:30, State Street, 60 s: townspeople with a double passing within 4 m, ${out.was} pair-seconds before, ${out.now} after`);
  ok(out.was > 10 && out.now < out.was / 4, 'the townspeople keep their look and nobody near them has it');
}
// 4. The same people in the same dress at another hour, and the walk as it was without the table.
{
  const rows = (o) => new Map(townOf(o).outdoors(STANDS.state, 250, 4000).map((r) => [r.person, r]));
  const noon = rows(at), nine = rows({ ...at, hour: 9 });
  let both = 0, changed = 0;
  for (const [k, r] of nine) { const q = noon.get(k); if (!q) continue; both++; if (q.dress_of !== r.dress_of || q.asset_id !== r.asset_id) changed++; }
  ok(both > 100 && changed === 0, `nobody changes dress with the hour (${both} out at both)`);
  const plain = rows({ ...at, persons: false });
  ok(plain.size === noon.size && [...plain.keys()].every((k) => noon.has(k)), `the same ${noon.size} people either way`);
  ok([...plain].every(([k, r]) => r.path.length === noon.get(k).path.length && r.path.every((p, i) => p[0] === noon.get(k).path[i][0] && p[1] === noon.get(k).path[i][1])), 'on the same ways');
}
// 5. 1933: visitors near one another; the staff in their uniforms.
{
  const { createFairPeople1933, dealSeeds1933 } = await js('fair-people-1933.js');
  const { studyLook } = await js('fair-wardrobe-1933.js');
  const people = createFairPeople1933(() => 14, undefined, null, { now: () => 0 }).people, recs = people.map((p) => p.record);
  const hash = (id) => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); return (h ^ h >>> 15) >>> 0; };
  const seeds = dealSeeds1933(recs);
  ok(dealSeeds1933(recs).every((s, i) => s === seeds[i]), 'the same every time');
  ok(recs.every((r, i) => r.role === 'visitor' || seeds[i] === hash(r.id)), 'staff keep the draw they had');
  ok(people.every((p) => p.look1933.sex === p.record.sex), 'and everyone their sex');
  const cells = new Map();
  people.forEach((p, i) => { if (p.path) return; const k = `${Math.floor(p.at.e / 4)}|${Math.floor(p.at.n / 4)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(i); });
  const count = (look) => { let n = 0, a = 0; for (const l of cells.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const x = people[l[i]], y = people[l[j]]; if (x.role !== 'visitor' || y.role !== 'visitor') continue; n++; if (glance.alike(look(x), look(y))) a++; } return [n, a]; };
  const old = new Map(people.map((p) => [p, glanceOfRow({ ...p, look1933: studyLook(p.record, hash(p.record.id)) }, 'summer', '1933')]));
  const now = new Map(people.map((p) => [p, glanceOfRow(p, 'summer', '1933')]));
  const [n, was] = count((p) => old.get(p)), [, is] = count((p) => now.get(p));
  console.log(`1933: of ${n} pairs of visitors standing within a 4 m square, ${was} alike before, ${is} after (${people.length} people)`);
  ok(is < was / 3, 'under a third as many');
}
console.log(`test_street_alike: ${checks} checks, all pass (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
