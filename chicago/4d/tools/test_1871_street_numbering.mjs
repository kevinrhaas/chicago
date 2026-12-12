// T-4167: the THEN line reads an old (pre-1909) number along every numbered 1871 street, not
// only on the directory's faces round the jaunt stops. Pure: no browser. Reads the drawn city
// (data/context/1871.json) and the numbering (data/context/1871/street_numbering.json, written
// by tools/build_1871_street_numbering.py) and asks where.js at known corners.
import { readFileSync } from 'node:fs';
import { createWhere } from '../renderers/web/js/where.js';

const ctx = JSON.parse(readFileSync(new URL('../data/context/1871.json', import.meta.url)));
const numbering = JSON.parse(readFileSync(new URL('../data/context/1871/street_numbering.json', import.meta.url)));
const lines = ctx.streets.map((s) => ({ name: s.name ?? null, e0: s.a[0], n0: s.a[1], e1: s.b[0], n1: s.b[1] }));
const where = createWhere({ lines, junctions: ctx.junctions, numbering });
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) fails++; };
const junction = (a, b) => ctx.junctions.find((j) => (j[2] === a && j[3] === b) || (j[2] === b && j[3] === a));

// 1. State Street between Madison and Monroe, east walk: the directory's anchors put Madison at
//    about 142 and Monroe at about 176, odd numbers on the east side.
{
  const m = junction('State Street', 'Madison Street'), o = junction('State Street', 'Monroe Street');
  const e = (m[0] + o[0]) / 2 + 12, n = (m[1] + o[1]) / 2;
  const r = where.at(e, n);
  ok(r?.number >= 142 && r?.number <= 176 && r.number % 2 === 1 && !r.numberAbout && /^\d+ State Street$/.test(r.address),
    `State St, Madison-Monroe, east walk: ${r?.address}`);
  const w = where.at(e - 24, n);
  ok(w?.number >= 142 && w?.number <= 176 && w.number % 2 === 0, `…west walk is even: ${w?.address}`);
}
// 2. Far past the faces round the stops: State Street at Twentieth reads a number in the
//    hundreds, still anchored (inferred).
{
  const j = junction('State Street', 'Twentieth Street');
  const r = where.at(j[0] + 12, j[1] + 40);
  ok(r?.number > 500 && !r.numberAbout, `State St north of Twentieth: ${r?.address}`);
}
// 3. A street numbered only by its division's pooled rate reads "about".
{
  const st = numbering.streets.find((s) => s.tier === 'rate' && s.names.includes('North Wells Street'));
  const seg = ctx.streets.filter((s) => s.name === 'North Wells Street')[20];
  const r = st && seg ? where.at((seg.a[0] + seg.b[0]) / 2 + 9, (seg.a[1] + seg.b[1]) / 2) : null;
  ok(r?.numberAbout === true && /^about \d+ North Wells Street$/.test(r.address ?? ''), `North Wells Street: ${r?.address}`);
}
console.log(fails ? `1871 street numbering: ${fails} FAIL` : '1871 street numbering: OK');
process.exit(fails ? 1 : 0);
