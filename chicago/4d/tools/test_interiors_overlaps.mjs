// node --test tools/test_interiors_overlaps.mjs
//
// No two faces of a room lie in one plane over each other. Such faces fight for the same pixels:
// the depth buffer cannot order them, so squares of one show through the other as the eye moves
// (Kevin, 2026-12-25, in the Water Works' boiler room: "i like this brick but when i look over it
// its pixely"; three boilers written with the wrong facing stood inside each other). Checked here:
//   1. no piece an authored landmark plan seats stands in another or through its room's wall;
//   2. nothing drawn in a landmark's rooms, or in a sample of the town's, shares a plane with
//      something else drawn differently (the walls, the trim and every piece of furniture);
//   3. no generated piece, drawn at its own size, stands through its room's wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { prepareEntry, leafMesh } from '../interiors/lib/door.mjs';
import { landmarkRecord } from '../interiors/lib/landmark.mjs';
import { buildModel } from '../interiors/lib/models.mjs';
import { fitBays, fitGenerated, fitOf } from '../interiors/lib/furniture-draw.mjs';
import { overlapping } from '../interiors/lib/planes.mjs';

const read = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const kits = { period: read('interiors/furniture/period-kit.json'), dressing: read('interiors/furniture/dressing-kit.json'),
  models: read('interiors/furniture/models.json'), trades: read('interiors/library/trades-1871.json') };
const library = read('interiors/library/rooms-1871.json');
const { landmarks } = read('interiors/landmarks/1871.json');
const models = new Map();
const modelOf = (id) => { if (!models.has(id)) models.set(id, buildModel(kits.models, id)); return models.get(id); };

const SAME_M = 0.00018;     // two planes nearer than this fight at arm's length
const PATCH_M2 = 0.02;      // a smaller patch than this, all told, is a mitre or a moulding's end
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The part of triangle a inside triangle b, both counterclockwise in the plane. */
function clip(a, b) {
  let out = a;
  for (let i = 0; i < 3 && out.length; i++) {
    const p = b[i], q = b[(i + 1) % 3], side = (c) => (q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0]), next = [];
    out.forEach((c, j) => {
      const e = out[(j + 1) % out.length], sc = side(c), se = side(e);
      if (sc >= 0) next.push(c);
      if ((sc > 0 && se < 0) || (sc < 0 && se > 0)) { const t = sc / (sc - se); next.push([c[0] + t * (e[0] - c[0]), c[1] + t * (e[1] - c[1])]); }
    });
    out = next;
  }
  return out;
}
const areaOf = (q) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;

/** Every triangle an entry draws: { p, uv, cls, src }, its furniture at the models' own (undrawn-collection) form. */
function facesOf(res) {
  const out = [];
  for (const c of res.mesh.classes) for (let k = 0; k < c.parts.length; k += 5) {
    const base = c.parts[k + 1];
    for (let i = c.parts[k + 3]; i < c.parts[k + 3] + c.parts[k + 4]; i += 3) {
      const v = [0, 1, 2].map((j) => base + c.index[i + j]);
      out.push({ p: v.map((j) => Array.from(c.position.subarray(j * 3, j * 3 + 3))), uv: v.map((j) => [c.uv[j * 2], c.uv[j * 2 + 1]]), cls: c.material, src: `room ${c.material}` });
    }
  }
  const f = res.furniture, I = f.instances;
  I.model.forEach((m, i) => {
    const id = f.models[m], e = I.matrix.subarray(i * 16, i * 16 + 16);
    for (const q of modelOf(id).parts) for (let j = 0; j < q.index.length; j += 3) {
      const v = [q.index[j], q.index[j + 1], q.index[j + 2]];
      out.push({ p: v.map((k) => { const [x, y, z] = q.position.subarray(k * 3, k * 3 + 3);
        return [0, 1, 2].map((r) => e[r] * x + e[4 + r] * y + e[8 + r] * z + e[12 + r]); }), uv: v.map((k) => [q.uv[k * 2], q.uv[k * 2 + 1]]), cls: q.cls, src: id });
    }
  });
  return out;
}

/** The patches where two faces lie in one plane, face the same way and are drawn differently: Map 'a x b' -> { m2, at }. */
function fights(faces) {
  const bins = new Map(), out = new Map();
  for (const t of faces) {
    const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])), l = Math.hypot(...n);
    if (l < 2e-4) continue;
    t.n = n.map((v) => v / l); t.d = t.n[0] * t.p[0][0] + t.n[1] * t.p[0][1] + t.n[2] * t.p[0][2];
    const m = t.n.map(Math.abs), k = m[0] > m[1] ? (m[0] > m[2] ? 0 : 2) : (m[1] > m[2] ? 1 : 2);
    t.q = t.p.map((p) => [p[(k + 1) % 3], p[(k + 2) % 3]]); t.w = 1 / m[k];
    t.u = t.uv;
    if (areaOf(t.q) < 0) { t.q.reverse(); t.u = [...t.uv].reverse(); }
    t.x0 = Math.min(...t.q.map((q) => q[0])); t.x1 = Math.max(...t.q.map((q) => q[0]));
    const key = t.n.map((v) => Math.round(v * 200)).join();
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(t);
  }
  const uvAt = (t, [x, y]) => {
    const [a, b, c] = t.q, d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, r = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
    return [0, 1].map((i) => t.u[0][i] + s * (t.u[1][i] - t.u[0][i]) + r * (t.u[2][i] - t.u[0][i]));
  };
  for (const list of bins.values()) {
    list.sort((a, b) => a.d - b.d);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length && list[j].d - list[i].d < SAME_M; j++) {
      const s = list[i], t = list[j];
      if (t.x0 > s.x1 - 1e-4 || s.x0 > t.x1 - 1e-4 || !overlapping(s.q, t.q)) continue;
      const c = clip(s.q, t.q), m2 = c.length < 3 ? 0 : areaOf(c) * s.w;
      if (m2 < 1e-5) continue;
      const g = [0, 1].map((k) => c.reduce((x, p) => x + p[k], 0) / c.length), a = uvAt(s, g), b = uvAt(t, g);
      // one surface cut in two and drawn alike on both sides shows nothing
      if (s.cls === t.cls && Math.hypot(a[0] - b[0], a[1] - b[1]) < 2e-3) continue;
      const key = [s.src, t.src].sort().join(' x '), o = out.get(key) ?? out.set(key, { m2: 0, big: 0, at: null }).get(key);
      o.m2 += m2;
      if (m2 > o.big) { o.big = m2; o.at = s.p[0].map((v) => +v.toFixed(2)); }
    }
  }
  return new Map([...out].filter(([, o]) => o.m2 > PATCH_M2));
}

const plans = landmarks.map((l) => ({ l, plan: read(`interiors/landmarks/${l.plan}`) }));

/** A seat's corners and axes on its floor (facing_deg from +x toward +z; footprint across the front, then front to back). */
function outline(s) {
  const a = (s.facing_deg ?? 0) * Math.PI / 180, n = [Math.cos(a), Math.sin(a)], u = [n[1], -n[0]], [w, d] = s.footprint;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [0, 1].map((k) => s.at[k] + u[k] * i * w / 2 + n[k] * j * d / 2));
}
const inside = ([x, z], poly) => poly.reduce((c, a, i) => { const b = poly[(i + 1) % poly.length];
  return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
const fromWall = ([x, z], poly) => Math.min(...poly.map((a, i) => { const b = poly[(i + 1) % poly.length], e = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * e[0] + (z - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1)));
  return Math.hypot(x - a[0] - t * e[0], z - a[1] - t * e[1]); }));

test('no seat of a landmark\'s plan stands through its wall or in another', () => {
  let n = 0;
  for (const { l, plan } of plans) {
    const rooms = new Map(plan.rooms.map((r) => [r.id, r.polygon])), byRoom = new Map();
    for (const s of plan.seats ?? []) {
      n++;
      assert.ok([...s.at, ...s.footprint].every(Number.isFinite), `${l.id} ${s.id}: placed at ${s.at}, ${s.footprint}`);
      s.q = outline(s);
      const out = Math.max(0, ...s.q.filter((c) => !inside(c, rooms.get(s.room))).map((c) => fromWall(c, rooms.get(s.room))));
      assert.ok(out <= 0.12, `${l.id} ${s.id}: ${out.toFixed(2)} m through the wall of ${s.room}`);
      if (!byRoom.has(s.room)) byRoom.set(s.room, []);
      byRoom.get(s.room).push(s);
    }
    for (const list of byRoom.values()) for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
      const a = list[i], b = list[j];
      // what stands on a shelf or a bar is in its footprint; it is held by its own height
      if (!(a.blocks && b.blocks) || a.base_m || b.base_m || a.floor_m !== b.floor_m) continue;
      assert.ok(!overlapping(a.q, b.q, 0.25), `${l.id}: ${a.id} (${a.piece}) stands in ${b.id} (${b.piece})`);
    }
  }
  console.log(`  # ${n} seats of ${plans.length} landmarks`);
});

/**
 * T-4529: how far a generated piece stands through its room's wall as it is drawn (m, the worst, and
 * which). Its GLB is drawn at its own size about its slot's middle, and a bookcase deeper than its
 * slot put its back through the wall: 688 of 4,156 of these rooms' pieces, up to 12 cm, before it was moved in.
 */
function throughWalls({ furniture: f, plan }) {
  const I = f.instances, out = new Float32Array(16 * 40);
  let worst = { m: 0, at: '' };
  I.model.forEach((m, i) => {
    const fit = fitOf(kits.models.models[f.models[m]]), room = plan.rooms[I.room[i]];
    if (!fit || !room) return;
    const n = fit.bay ? fitBays(I.matrix, i * 16, out, 0, fit) : (fitGenerated(I.matrix, i * 16, out, 0, fit), 1);
    for (let b = 0; b < n; b++) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const o = b * 16, p = [0, 2].map((k) => out[o + k] * x * fit.W / 2 + out[o + 8 + k] * z * fit.D / 2 + out[o + 12 + k] + I.drawn[i * 2 + k / 2]);
      if (inside(p, room.polygon)) continue;
      const d = fromWall(p, room.polygon);
      if (d > worst.m) worst = { m: d, at: `${f.models[m]} in ${room.id}` };
    }
  });
  return worst;
}

// what is left, each hidden or a joint: the bank's counter seats are the wooden carcase behind the iron
// front commerce-decor.mjs draws; the churches' `stair_rail` boards lie in the floor under the altars
const HELD = {
  first_national_bank_1871: [/^room grained_wood x trade_counter/, /^trade_counter/],
};
for (const { l, plan } of plans) test(`${l.id}: nothing in its rooms shares a plane with something else`, () => {
  const building = landmarkRecord({ ...l, sidecar: read(`data/sidecars/1871/${l.id}.json`), inset_m: l.wall_m, baseY: 0 });
  const res = prepareEntry({ building, authored: plan, library, kits });
  assert.ok(res.ok, res.errors?.join());
  const through = throughWalls(res);
  assert.ok(through.m <= 0.01, `${through.at}: ${through.m.toFixed(3)} m through the wall as drawn`);
  const bad = [...fights(facesOf(res))].filter(([k]) => !(HELD[l.id] ?? []).some((r) => r.test(k)));
  const worst = bad.sort((a, b) => b[1].m2 - a[1].m2).slice(0, 8).map(([k, o]) => `${k}: ${o.m2.toFixed(2)} m² near ${o.at}`);
  const area = bad.reduce((s, [, o]) => s + o.m2, 0);
  assert.ok(area <= 1.2, `${area.toFixed(2)} m² of faces in one plane: ${worst.join('; ')}`);
  for (const [k, o] of bad) assert.ok(o.big <= 0.3, `${k}: a patch of ${o.big.toFixed(2)} m² near ${o.at}`);
});

test('nor in the town\'s rooms: two buildings of every kit', () => {
  const kit = read('data/context/1871/kit.json'), town = read('data/context/1871.json').buildings, byKit = new Map();
  for (const b of town) { if (!byKit.has(b.kit)) byKit.set(b.kit, []); byKit.get(b.kit).push(b); }
  let n = 0;
  for (const [id, list] of byKit) for (const b of [list[0], list[Math.floor(list.length / 2)]]) {
    const res = prepareEntry({ building: b, template: kit.templates.find((t) => t.id === id), library, kits });
    if (!res.ok) continue;
    n++;
    const through = throughWalls(res);
    assert.ok(through.m <= 0.01, `${b.id} ${through.at}: ${through.m.toFixed(3)} m through the wall as drawn`);
    const bad = [...fights(facesOf(res))].filter(([, o]) => o.big > 0.1);
    assert.deepEqual(bad.map(([k, o]) => `${k}: ${o.big.toFixed(2)} m² near ${o.at}`), [], b.id);
  }
  assert.ok(n >= 20, `${n} buildings`);
  console.log(`  # ${n} buildings of ${byKit.size} kits`);
});

// T-4529, the round-four review: a globe on a stub in the middle of a room, a strip of blind beside
// each window, dishes standing inside a sideboard's urn, a street door that drew black.
test('what hangs has something to hang on, and a sideboard is set once', () => {
  let brackets = 0, shades = 0, service = 0;
  for (const { l, plan } of plans) {
    const building = landmarkRecord({ ...l, sidecar: read(`data/sidecars/1871/${l.id}.json`), inset_m: l.wall_m, baseY: 0 });
    const res = prepareEntry({ building, authored: plan, library, kits }), rooms = new Map(res.plan.rooms.map((r) => [r.id, r]));
    for (const lamp of res.plan.lamps) if (lamp.kind.endsWith('_bracket')) {
      const d = fromWall([lamp.at[0], lamp.at[2]], rooms.get(lamp.room).polygon);
      assert.ok(d <= 0.45, `${l.id} ${lamp.id}: a bracket ${d.toFixed(2)} m from any wall`);
      brackets++;
    }
    const { kind, room, matrix } = res.furniture.instances;
    kind.forEach((k, i) => {
      const [x, y, z] = matrix.subarray(i * 16 + 12, i * 16 + 15), id = res.plan.rooms[room[i]].id;
      if (k === 'window_shade') {
        const near = Math.min(...res.plan.portals.filter((p) => p.kind === 'window' && p.rooms.includes(id))
          .map((p) => Math.hypot((p.edge[0][0] + p.edge[1][0]) / 2 - x, (p.edge[0][1] + p.edge[1][1]) / 2 - z)));
        assert.ok(near < 0.15, `${l.id} ${id}: a shade ${near.toFixed(2)} m off its window's middle`);
        shades++;
      }
      if (k !== 'crockery' && k !== 'shelf_clock') return;
      for (const f of res.plan.fixtures ?? []) if (f.kind === 'service_ware' && f.room === id && rooms.get(id).kind === 'hotel_dining')
        assert.ok(Math.hypot(f.at[0] - x, f.at[1] - z) > 0.8, `${l.id} ${id}: ${k} in the service at y ${y.toFixed(2)}`);
    });
    service += (res.plan.fixtures ?? []).filter((f) => f.kind === 'service_ware').length;
  }
  assert.ok(brackets >= 40 && shades > 0 && service > 5, `${brackets} brackets, ${shades} shades, ${service} services`);
  const leaf = leafMesh(1.1, 2.9);
  assert.equal(leaf.color.length, leaf.position.length, 'a leaf carries its tints');
  assert.ok(leaf.color.every((c) => c === 1) && leaf.index.length / 3 <= 160, `${leaf.index.length / 3} triangles a leaf`);
});
