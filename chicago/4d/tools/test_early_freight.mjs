#!/usr/bin/env node
/** T-4789. Measure both sets of actual cases, including the labels across the joints. */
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
    if (url.endsWith('/js/yard.js')) result.source += '\\nexport { buildItem, readForm };';
    return result;
  }
`)}`, import.meta.url);
const { buildItem, readForm } = await import('../renderers/web/js/yard.js');
const { Vector3 } = await import('three');
const rect = { u0: .12, v0: .19, u1: .84, v1: .93 };
const close = (a,b) => assert(Math.abs(a-b) < 1e-8, a + ' vs ' + b);
const ground = 1.35;
function build(item, form, id) {
  const buf = { pos: [], nrm: [], uv: [], uv1: [], col: [], conf: [], blank: [0,0] };
  assert(buildItem(buf, item, form, { surfaceHeight: () => ground }, .7, [], id, (mark, kind) => {
    assert.equal(mark, item.mark);
    assert.equal(kind, 'case');
    return rect;
  }));
  return buf;
}

for (const [source, count] of [['1812/yard_goods_1812', 4], ['town_trade_goods', 47]]) {
  const data = JSON.parse(readFileSync(new URL('../data/yard/' + source + '.json', import.meta.url)));
  const form = readForm(data);
  let cases = 0;
  for (const lot of data.lots ?? data.frontages) for (const item of lot.items) {
    if (item.kind !== 'crate') continue;
    const buf = build(item, form, lot.structure_id);
    assert.deepEqual(buf, build(item, form, lot.structure_id));
    const scale = item.tier ? form.crate2Scale : 1;
    const [length, width, height] = form.crate.map(size => size * scale);
    const angle = item.bearing_deg * Math.PI / 180;
    const along = new Vector3(Math.cos(angle), 0, Math.sin(angle));
    const inward = new Vector3(-along.z, 0, along.x);
    const [e,n] = item.at_local_enu_m;
    const base = new Vector3(e, ground + (item.tier ? form.crate[2] : 0), -n);
    const pos = i => new Vector3().fromArray(buf.pos, 3*i).sub(base);
    // Five faces of three boards and two joints give 50 triangles (150 vertices).
    // Four cleats add four visible quads each, with their backs and bases omitted.
    assert.equal(buf.conf.length / 3, 50 + 4 * 8);
    assert(buf.conf.every(level => level === .7));
    for (const a of [buf.pos,buf.nrm,buf.uv,buf.uv1,buf.col]) assert(a.every(Number.isFinite));
    let ink = 0, area = 0, joints = 0;
    const front = [];
    for (let i = 0; i < buf.conf.length; i += 3) {
      const normal = pos(i+1).sub(pos(i)).cross(pos(i+2).sub(pos(i)));
      assert(normal.length() > 0);
      // The visible face is one uninterrupted series of boards and
      // joints, even for the trading post cases with no painted mark.
      if (normal.dot(inward) < -.999 * normal.length() && Math.abs(pos(i).dot(inward)+width/2) < 1e-8) {
        const heights = [pos(i).y, pos(i+1).y, pos(i+2).y];
        const shade = buf.col[3*i];
        front.push(shade);
        if (Math.abs(Math.max(...heights) - Math.min(...heights) - .005) < 1e-8) joints++;
      }
      // Each board and joint contributes to a single closed skin. Count
      // both ends under the four cleats plus the exposed cleat faces.
      area += normal.length()/2;
      normal.normalize();
      for (let j = i; j < i+3; j++) {
        close(normal.dot(new Vector3().fromArray(buf.nrm,3*j)),1);
        const p = pos(j), x = p.dot(along), z = p.dot(inward);
        assert(Math.abs(x) <= length/2 + .018001 && Math.abs(z) <= width/2 + 1e-6);
        assert(p.y >= -1e-6 && p.y <= height + 1e-6);
        const [u,v] = buf.uv.slice(j*2,j*2+2);
        if (u || v) {
          close(z,-width/2);
          close(u,rect.u0 + (.5 - x/length)*(rect.u1 - rect.u0));
          close(v,rect.v0 + (p.y/height)*(rect.v1 - rect.v0));
          ink++;
        }
      }
    }
    assert.equal(ink, item.mark ? 30 : 0);
    assert.equal(joints, 4);
    assert.equal(front.length, 10);
    for (const j of [2,6]) assert(front[j] < .5 * Math.min(front[j-2], front[j+2]));
    close(area, length*width + 2*(length+width)*height + 4*((.07+2*.018)*height+.07*.018));
    cases++;
  }
  assert.equal(cases, count);
  console.log(source, cases, 'packing cases held their outlines, stack heights and shipping marks');
}
