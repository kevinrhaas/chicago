// SPDX-License-Identifier: GPL-3.0-or-later
// T-4388. The photographed timber work belongs on the river edge of either bank.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const vendor = new URL('../renderers/web/vendor/three-0.185.1/', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s,c,next) {
  if (s==='three') return { url:'${vendor}three.module.js',shortCircuit:true };
  if (s.startsWith('three/addons/')) return { url:'${vendor}addons/'+s.slice(13),shortCircuit:true };
  return next(s,c);
}`)}`, import.meta.url);
const { buildRiverFront } = await import('../renderers/web/js/river-front-1871.js');
const read = file => JSON.parse(readFileSync(new URL('../data/context/' + file, import.meta.url)));
const quays = read('1871.json').walk_decks.filter(q => q.kind === 'quay');
const dock = (q, detail) => buildRiverFront({ decks: [q], detail }).meshes[0];
const waterEdge = q => q.pts.filter(([e,n]) => !q.land_edge.some(([x,y]) => e === x && n === y));

test('Every quay cap and post stands by the water, including both windings and the lumber slips', () => {
  const banks = new Set();
  for (const q of quays) {
    const [a,b] = waterEdge(q);
    banks.add([!!q.slip, q.pts.indexOf(a)].join('/'));
    const dx = b[0]-a[0], dn = b[1]-a[1], len = Math.hypot(dx,dn);
    const { position } = dock(q,'full').geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const cross = dx*(-position.getZ(i)-a[1]) - dn*(position.getX(i)-a[0]);
      assert(Math.abs(cross)/len < .73, q.id);
    }
  }
  assert.equal(banks.size, 4);
});

test('Open piles and diagonal braces beside a closed crib, with the same cap and posts on Light', () => {
  for (const [id, open] of [['03_right_00_l0',true],['03_right_01_l0',false],['03_left_01',true]]) {
    const q = quays.find(q => q.id === 'quay_main_stem_'+id);
    const full = dock(q,'full').geometry.attributes, light = dock(q,'light').geometry.attributes;
    const braces = ({ normal }) => {
      for (let i = 0; i < normal.count; i++) {
        const y = Math.abs(normal.getY(i));
        if (y > .01 && y < .99) return true;
      }
      return false;
    };
    assert.equal(braces(full), open);
    assert(!braces(light));
    // The light tier omits fenders. Only the GLB's inner framing drops below the open deck.
    assert.equal(light.position.array.some((y,i) => i%3===1 && y<0), !open);
    // 2026-12-24, the 1871 smooth sweep's second round: Full and Balanced draw a snubbing post as
    // a round timber of eight sides and Light keeps its square one, so the two no longer share
    // their vertices. They are the same posts: the same heads' heights, post for post.
    const heads = p => [...new Set(p.array.filter((y,i) => i%3===1 && y>q.y+.5))].sort();
    assert(heads(full.position).length > 0);
    assert.deepEqual(heads(full.position),heads(light.position));
  }
});

test('Docks keep the cell batch and phone release policy, with fire ranges only on cargo', () => {
  for (const detail of ['light','balanced','full']) {
    const docks = buildRiverFront({ decks: quays, detail });
    assert.equal(docks.census.quays, quays.length);
    // the third round's near level is two meshes more, empty until the eye is near
    docks.meshes = docks.meshes.filter(m => !m.userData.nearLevel);
    assert(docks.meshes.length <= 65);
    // 2026-12-24, the smooth sweep's second round: 1,693 posts of eight sides (22 triangles, were
    // 10) and 4,146 fender piles of six (16, were 10) take Full and Balanced from 85,046 to 130,238.
    // Light draws the 28,382 it drew. The third round: five sides each past the near level, 102,563.
    assert(docks.census.triangles < (detail === 'light' ? 31000 : 108000));
    for (const m of docks.meshes) {
      assert.equal(m.userData.layer, 'docks');
      assert(!m.userData.ranges);
      assert(!m.geometry.attributes.aGoods);
      assert.deepEqual(m.geometry.userData.releaseKeep, []);
    }
  }
  const { props } = read('1871/river_front_1871.json');
  const d = props.derricks[0], q = quays.find(q => q.id === d.quay);
  const front = buildRiverFront({ decks: [q], props: { derricks:[d], freight:props.freight.filter(g => g.quay === q.id) } });
  const cargo = front.meshes.find(m => m.userData.part === 'river-goods');
  const [{ row, v0, v1 }] = cargo.userData.ranges;
  assert.equal(row.id, 'river-goods:dock:' + q.id);
  assert.equal(v0, 0);
  assert.equal(v1+1, cargo.geometry.attributes.position.count);
});

test('Braces land above a sloping bank and stay off a bank up to the deck', () => {
  const q = quays.find(q => q.id === 'quay_main_stem_03_left_01');
  function braces(height) {
    const terrain = { surfaceHeight: () => height };
    const { normal, position } = buildRiverFront({ decks: [q], terrain }).meshes[0].geometry.attributes;
    const ys = [];
    for (let i = 0; i < normal.count; i++) {
      const y = Math.abs(normal.getY(i));
      if (y > .01 && y < .99) ys.push(position.getY(i));
    }
    return ys;
  }
  const low = braces(0), raised = braces(1.4);
  assert(raised.length && raised.length === low.length);
  assert(Math.min(...low) < 1 && Math.min(...raised) > 1.4);
  assert.equal(braces(q.y).length, 0);
});

test('Both stays and the winch meet the cross sill on every derrick', () => {
  const { props } = read('1871/river_front_1871.json');
  assert(props.derricks.length > 0);
  for (const detail of ['light','balanced','full']) for (const d of props.derricks) {
    const front = buildRiverFront({ detail, props: { derricks: [d] } });
    const a = d.heading_deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    // Measure across, up and aft in the derrick's own frame.
    const p = front.meshes[0].geometry.attributes.position;
    const points = Array.from({length:p.count}, (_,i) => {
      const x = p.getX(i) - d.e, z = p.getZ(i) + d.n;
      return { x: c*x+s*z, y: p.getY(i)-d.y, z: c*z-s*x };
    });
    const bounds = (part, axis) => {
      assert(part.length, 'member is present');
      const values = part.map(v => v[axis]);
      return [Math.min(...values), Math.max(...values)];
    };
    const sill = points.filter(v => Math.abs(v.x)>2 && v.y<.4);
    const [lo,hi] = bounds(sill,'z'), [base,seat] = bounds(sill,'y');
    assert(Math.abs(base)<.001);
    const seated = v => v.y>=base-.001 && v.y<=seat+.001 && v.z>=lo && v.z<=hi;
    for (const sign of [-1,1]) {
      const feet = points.filter(v => sign*v.x>1 && sign*v.x<1.9 && v.y<.4);
      assert(feet.length && feet.every(seated), 'diagonal buried in the sill');
      const winch = points.filter(v => sign*v.x>0 && v.z>.4 && v.z<1 && v.y>.25 && v.y<1);
      if (detail === 'light') {
        assert(winch.some(seated), 'upright drum on sill');
      } else {
        const cheeks = winch.filter(v => Math.abs(Math.abs(v.z-.7)-.17)<.001);
        assert(cheeks.some(seated), 'cheek on sill');
        const drum = winch.filter(v => Math.abs(Math.hypot(v.y-.72,v.z-.7)-.22)<.001);
        const [inner,outer] = bounds(cheeks,'x');
        assert(drum.some(v => v.x>=inner && v.x<=outer), 'drum reaches the cheek');
      }
    }
  }
});
