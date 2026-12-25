/** T-4446. The motor showrooms of 1933 as rooms behind real glass: General
 * Motors' showroom bays along Leif Eriksen Drive and Chrysler's round
 * showroom, its display bays under the viewing terrace and the two windows
 * over the inner court. The guide (pp. 51-52, 223) gives a showroom of the
 * current models; nothing records the rooms' depth, finish, lamps or which
 * car stood where, so each is reconstructed (docs/LIBERTIES.md, T-4446).
 *
 * The rooms and cars stay in the opaque district batch, in the finish region
 * `motor_showroom_1933`, which fair-materials-1933.js lights as a room at
 * night. The panes go to one shared transparent mesh for the whole fair. */
import * as THREE from 'three';
import { parkedCar } from './approaches-1933.js';

export const SHOWROOM = 'motor_showroom_1933';
// Paints of the room. The lamp panels light as lamps at night; the rest as a lit room.
export const showroomPaint = {
  floor: '#6e5f4f', wall: '#b8a88f', ceiling: '#c9bda7', skirting: '#4a3b30',
  dais: '#9a8d79', lamp: '#fff4dc',
};

// Plan point [e,n] and height to the batch, as the district batch takes them.
// `normal` is the wanted facing in plan and height [e,n,up]; the winding follows.
export function orientedFace(vertex) {
  return function face(pts, normal, tint) {
    const w = pts.map(([e, n, y]) => [e, y, -n]);
    const u = w[1].map((v, i) => v - w[0][i]), v = w[2].map((x, i) => x - w[0][i]);
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const want = [normal[0], normal[2], -normal[1]];
    const order = c[0] * want[0] + c[1] * want[1] + c[2] * want[2] >= 0 ? pts : [...pts].reverse();
    for (let i = 1; i + 1 < order.length; i++) {
      for (const [e, n, y] of [order[0], order[i], order[i + 1]]) vertex([e, n], y, tint);
    }
  };
}

// The facade frame's unit directions: along the face and out of it.
function axes(face) {
  const [ax, ay] = face.xy(0), [bx, by] = face.xy(1);
  const t = [bx - ax, by - ay];
  return { t, o: [t[1], -t[0]] };
}

/** A shallow lit room behind a facade frame: floor, ceiling with lamp panels,
 * back wall with a skirting and both side walls. Depths are signed outwards
 * like the frame's own (`front` near 0, `depth` positive into the building). */
export function showroomRoom(api, datum, face, { x0 = 0, x1 = face.w, front = 0, depth, floor, ceiling, lamps = true }) {
  const quad = orientedFace(api.vertex), { t, o } = axes(face), p = showroomPaint;
  const at = (x, d, y) => [...face.xy(x, d), datum + y];
  const up = [0, 0, 1], down = [0, 0, -1];
  quad([at(x0, front, floor), at(x1, front, floor), at(x1, -depth, floor), at(x0, -depth, floor)], up, p.floor);
  quad([at(x0, front, ceiling), at(x1, front, ceiling), at(x1, -depth, ceiling), at(x0, -depth, ceiling)], down, p.ceiling);
  quad([at(x0, -depth, floor), at(x1, -depth, floor), at(x1, -depth, ceiling), at(x0, -depth, ceiling)], [o[0], o[1], 0], p.wall);
  quad([at(x0, -depth + .01, floor), at(x1, -depth + .01, floor), at(x1, -depth + .01, floor + .24), at(x0, -depth + .01, floor + .24)],
    [o[0], o[1], 0], p.skirting);
  for (const [x, s] of [[x0, 1], [x1, -1]]) {
    quad([at(x, front, floor), at(x, -depth, floor), at(x, -depth, ceiling), at(x, front, ceiling)], [s * t[0], s * t[1], 0], p.wall);
  }
  if (!lamps) return;
  // Rows of shallow ceiling lights, about one to every 2.6 m of front.
  const count = Math.max(1, Math.round((x1 - x0) / (api.light ? 4.4 : 2.6)));
  for (let i = 0; i < count; i++) {
    const x = x0 + (x1 - x0) * (i + .5) / count;
    for (const k of api.light ? [.45] : [.28, .68]) {
      const d = front - (front + depth) * k, y = ceiling - .03;
      quad([at(x - .55, d - .3, y), at(x + .55, d - .3, y), at(x + .55, d + .3, y), at(x - .55, d + .3, y)], down, p.lamp);
    }
  }
}

/** A low round dais and an early-1930s sedan (approaches-1933.js parkedCar) on it.
 * `x`,`d` place its middle in the frame, `turn` (radians) swings its bonnet from
 * along the face toward the street. Returns the height of the car's floor. */
export function showroomCar(api, datum, face, x, d, floor, turn, paint, { dais = true } = {}) {
  const { t, o } = axes(face), light = api.light, quad = orientedFace(api.vertex);
  const [ce, cn] = face.xy(x, d);
  let base = floor;
  if (dais) {
    const n = light ? 20 : 32, r = 2.62, top = floor + .09;   // T-4572: was 8 and 16 sides
    const ring = Array.from({ length: n }, (_, i) => {
      const a = 2 * Math.PI * i / n;
      return [ce + r * Math.cos(a), cn + r * Math.sin(a)];
    });
    for (let i = 0; i < n; i++) {
      const [p, q] = [ring[i], ring[(i + 1) % n]];
      quad([[ce, cn, datum + top], [...p, datum + top], [...q, datum + top]], [0, 0, 1], showroomPaint.dais);
      const mid = [(p[0] + q[0]) / 2 - ce, (p[1] + q[1]) / 2 - cn];
      quad([[...p, datum + floor], [...q, datum + floor], [...q, datum + top], [...p, datum + top]], [mid[0], mid[1], 0], showroomPaint.skirting);
    }
    base = top;
  }
  // parkedCar's frame: x across, y along the car (bonnet at +y), z up; right-handed.
  const h = [Math.cos(turn) * t[0] + Math.sin(turn) * o[0], Math.cos(turn) * t[1] + Math.sin(turn) * o[1]];
  const pos = (lx, ly, z) => [ce + lx * h[1] + ly * h[0], datum + base + z, -(cn - lx * h[0] + ly * h[1])];
  const put = (v, tint) => api.vertex([v[0], -v[2]], v[1], tint);
  const quadW = (a, b, c, e, tint) => { for (const v of [a, b, c, a, c, e]) put(v, tint); };
  const tri = (a, b, c, tint) => { for (const v of [a, b, c]) put(v, tint); };
  function block(x, y, z, w, dd, hh, tint, scale = 1) {
    const ring = (u, k) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => pos(x + w * a * k / 2, y + dd * b * k / 2, u));
    const r = ring(z, 1), s = ring(z + hh, scale);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quadW(r[i], r[j], s[j], s[i], tint);
    }
    quadW(...s, tint);
    if (z > .05) quadW(...r.reverse(), tint);
  }
  parkedCar({ block, solid() {}, quad: quadW, tri, pos, light }, 0, 0, 1, paint);
  return base;
}

/** The fair's showroom glass: one transparent mesh shared by every glazed
 * showroom, a faint tint and the sky's reflection, stronger at a glancing
 * look. Batches write to it through `writer(record)` as a facade frame's
 * strip/vertex/slab; `finish()` makes the mesh, or null if nothing glazed. */
export function showroomGlazing() {
  const p = [], ranges = [];
  function writer(record) {
    const mark = () => {
      const end = p.length / 9, last = ranges.at(-1);
      if (last?.record === record) last.end = end;
      else ranges.push({ record, end });
    };
    const vertex = (q, y) => { p.push(q[0], y, -q[1]); if (p.length % 9 === 0) mark(); };
    function strip(a, b, bottom, top, _tint, c = b, d = a) {
      for (const [q, y] of [[a, bottom], [b, bottom], [c, top], [a, bottom], [c, top], [d, top]]) vertex(q, y);
    }
    function slab(pts, y) {
      for (const tri of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
        for (const i of tri) vertex(pts[i], y);
      }
    }
    return { strip, vertex, slab };
  }
  function finish(confidence) {
    if (!p.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3).fill(1), 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const material = new THREE.MeshStandardMaterial({
      name: 'showroom glass 1933', color: 0x9db8bd, roughness: .06, metalness: 0,
      transparent: true, opacity: .13, depthWrite: false,
    });
    material.forceSinglePass = true;
    // Plate glass reflects more of the sky as the look glances along it.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float paneGlance = 1. - abs(dot(normalize(vViewPosition), normal));
        diffuseColor.a = min(.78, diffuseColor.a + .62 * paneGlance * paneGlance * paneGlance);
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'showroom-glass-1933';
    confidence?.patch(material);
    const piece = new THREE.Mesh(geo, material);
    piece.name = 'context:fair:showroom-glass';
    piece.castShadow = false;
    piece.receiveShadow = false;
    piece.renderOrder = 1;
    return { piece, pick: face => (ranges.find(r => face < r.end) ?? ranges.at(-1)).record };
  }
  return { writer, finish };
}
