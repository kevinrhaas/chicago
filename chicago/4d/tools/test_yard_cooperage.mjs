#!/usr/bin/env node
/** T-4773. Exercise the actual yard mesh and atlas streams without a WebGL context. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

// Expose the private builder to this process only.
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`
  export function resolve(s, c, next) {
    if (s === 'three') return { url: '${vendor}three.module.js', shortCircuit: true };
    if (s.startsWith('three/addons/')) return { url: '${vendor}addons/' + s.slice(13), shortCircuit: true };
    return next(s, c);
  }
  export async function load(url, c, next) {
    const result = await next(url, c);
    if (url.endsWith('/js/yard.js')) result.source += '\\nexport { pushCask, readForm };';
    return result;
  }
`)}`, import.meta.url);
const { pushCask, readForm } = await import('../renderers/web/js/yard.js');
const { Vector3 } = await import('three');
const rect = { u0: 0.1, v0: 0.1, u1: 0.9, v1: 0.9 };
const eps = 1e-8;

function check(form, laid, hoops) {
  const belly = form.barrelBelly / 2;
  const head = form.barrelHead / 2;
  const half = form.barrelHeight / 2;
  const y = laid ? belly : half;
  const axis = laid ? [0.6, 0, 0.8] : [0, 1, 0];
  const right = laid ? [0, 1, 0] : [1, 0, 0];
  const buf = { pos: [], nrm: [], uv: [], uv1: [], col: [], conf: [], blank: [0, 0], tint: [1, 1, 1] };
  pushCask(buf, 0, y, 0, axis, right, 2 * half, belly, head, 1, {
    storage: true, hoops, capLow: laid,
    headMark: laid ? { rect, rot: 1 } : null,
    sideMark: laid ? null : { rect, center: -Math.PI / 2 },
  });
  assert.equal(buf.pos.length / 9, laid ? 464 : 400);
  for (const a of [buf.pos, buf.nrm, buf.uv, buf.uv1, buf.col]) assert.ok(a.every(Number.isFinite));

  const axial = new Vector3(...axis);
  const point = (n) => new Vector3().fromArray(buf.pos, n * 3);
  const ridges = new Set();
  let minY = Infinity;
  let marks = 0;
  let joints = 0;
  for (let i = 0; i < buf.conf.length; i += 3) {
    const a = point(i);
    const normal = point(i + 1).sub(a).cross(point(i + 2).sub(a));
    for (let j = i; j < i + 3; j += 1) {
      const n = new Vector3().fromArray(buf.nrm, 3 * j);
      assert.ok(Math.abs(n.length() - 1) < eps && n.dot(normal) > 0, 'outward, non-degenerate triangle');
      const p = point(j);
      minY = Math.min(minY, p.y);
      p.y -= y;
      const t = axial.dot(p);
      const r = p.addScaledVector(axial, -t).length();
      assert.ok(r <= belly + eps && Math.abs(t) <= half + eps, 'placement envelope');
      if (r > belly - (belly - head) * (t / half) ** 2 + eps) ridges.add(t.toFixed(4));
      if (buf.col[3 * j] < 0.3) joints += 1;
      const [u, v] = buf.uv.slice(2 * j, 2 * j + 2);
      if (u || v) {
        assert.ok([u, v].every((x) => x >= rect.u0 - eps && x <= rect.u1 + eps));
        marks += 1;
      }
    }
  }
  assert.equal(ridges.size, 4);
  assert.equal(joints, (laid ? 2 : 1) * 3 * 6);
  assert.equal(marks, laid ? 16 * 3 : 6 * 3 * 6);
  assert.ok(Math.abs(minY) < eps, 'rests on grade');
}

for (const name of ['1812/yard_goods_1812', 'town_trade_goods', 'town_trade_yards']) {
  const record = JSON.parse(readFileSync(new URL(`../data/yard/${name}.json`, import.meta.url)));
  const form = readForm(record);
  for (const laid of [true, false]) for (const hoops of ['wood', 'iron']) check(form, laid, hoops);
  for (const group of [...(record.frontages ?? []), ...(record.lots ?? [])]) {
    const centres = [];
    for (const item of group.items ?? []) {
      if (item.kind !== 'barrel' || item.pose !== 'upright') continue;
      const [x, z] = item.at_local_enu_m;
      for (const [a, b] of centres) assert.ok(Math.hypot(x - a, z - b) >= form.barrelBelly, group.structure_id);
      centres.push([x, z]);
    }
  }
}
console.log('Yard cooperage OK (1812 and 1835, upright and laid, split wood and iron)');
