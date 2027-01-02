// SPDX-License-Identifier: GPL-3.0-or-later
// T-4742. People together for sixty seconds (people_review_60s.mjs): in 1835 and 1871 those talking at
// the doors take turns; 1871's children at one ring of marbles shoot one after another; the 1933 ticket
// queues are served, close up and are joined, everyone in them on their own feet; 1871's parties walk
// abreast at one pace, clear of each other. Node only.
//   node tools/test_people_together.mjs
import assert from 'node:assert/strict';
import { doorTalk, childrenAtPlay, gateQueue, partiesWalking } from './people_review_60s.mjs';
const t0 = Date.now();
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
for (const [year, o] of [['1835', { date: '1835-07-01', hour: 19 }], ['1871', { date: '1871-10-08', hour: 14.5 }]]) {
  const r = doorTalk(year, { ...o, most: 2 });
  ok(r.knots >= 20 && r.watched.length === 2, `${year}: knots stand at the doors (${r.knots})`);
  for (const w of r.watched) {
    console.log(`${year}, ${w.people} at a door: ${w.turns} turns among ${w.speakers} speakers in ${w.conversations} conversations, ${w.quietS} s quiet, ${w.overS} s talked over, the longest ${Math.round(100 * w.longestShare)}% of the minute; nobody moved more than ${w.slideM} m, nearest ${w.nearestM} m`);
    ok(w.built === w.people && w.overS === 0, 'one speaker in a conversation');
    ok(w.turns >= 15 && w.speakers >= Math.min(4, w.people - 1), 'the talk goes round');
    ok(w.longestShare < 0.7 && w.quietS < 15, 'nobody holds the floor, nor do they fall silent');
    ok(w.slideM < 0.05 && w.nearestM > 0.7, 'each keeps their place');
  }
}
{
  const o = { date: '1871-10-08', hour: 15 }, was = childrenAtPlay('1871', { ...o, own: true }), now = childrenAtPlay('1871', o);
  console.log(`1871, ${now.children} children at play, ${now.withinReach} with another within 3 m, ${now.shared} rings of two or more: two shooting at once ${(100 * was.twoAtOnceShare).toFixed(0)}% of the time before, ${(100 * now.twoAtOnceShare).toFixed(0)}% now; the fewest shots one had in the minute ${now.fewestShots}`);
  ok(now.shared > 40 && now.turnedDeg < 2 && now.seatM < 0.75, 'seated round their ring, turned to it');
  ok(was.twoAtOnceShare > 0.1 && now.twoAtOnceShare === 0 && now.fewestShots >= 4, 'one shoots while the others watch, and everyone has a turn');
}
{
  const r = gateQueue();
  for (const [booth, q] of Object.entries(r)) {
    console.log(`1933, the ${booth} ticket window: ${q.served} served, ${q.joined} joined, ${q.stepsUp} steps up, ${q.movedM} m walked by ${q.people}, ${q.jumps} put in a new place at once, nearest two ${q.nearestM} m`);
    ok(q.served >= 2 && q.joined >= 2 && q.stepsUp >= 6, `${booth}: the queue advances`);
    ok(q.jumps === 0 && q.movedM > 10, `${booth}: on their own feet`);
    ok(q.nearestM >= 0.6, `${booth}: nobody through anybody`);
  }
}
{
  const r = partiesWalking();
  console.log(`1871, parties on State Street: ${r.pairs} pairs, two abreast ${r.abreastM.p5}-${r.abreastM.p95} m apart (half under ${r.abreastM.p50}), their paces ${r.paceApart.p50} m/s apart (95th ${r.paceApart.p95}), sleeves touching ${r.touchS} of ${r.together_s} s`);
  ok(r.pairs >= 20 && r.abreastM.p5 >= 0.68 && r.abreastM.p95 < 1.5, 'side by side');
  ok(r.paceApart.p95 < 0.35 && r.touchS < 0.01 * r.together_s, 'at one pace and clear of each other');
}
console.log(`test_people_together: ${checks} checks, all pass (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
