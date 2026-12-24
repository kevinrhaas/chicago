// T-4400. The South Side's yards, alleys, porches and pitched roofs.
// tools/south_fabric_1933.py lays out the lots. Every piece here is a
// reconstruction bounded by the 1938 aerial and the surviving houses.
// Instanced unit boxes, split into bands of the city so the frustum can
// drop what is behind the visitor. Light keeps roofs, sheds and alleys only.
import * as T from 'three';
import { applySurface1933, GRAVEL, CONCRETE, BOARDS } from './ground-materials-1933.js';

const ROOFS = ['#55595d', '#45484c', '#6b5a4a', '#5d4f45', '#4b4540'];
const BAND_M = 700;
const up = new T.Vector3(0, 1, 0);

export const record = {
  id: 'south_fabric_1933', label: 'South Side lots, yards and alleys', confidence: 'reconstructed',
  liberty: 'L-1933-south-fabric',
  source_ids: ['ilhap_cook_1938_bwq_8_55', 'usgs_jackson_park_quadrangle_1929',
    'city_chicago_building_footprints_south_side_sample', 'chicago_landmarks_motor_row_district',
    'nrhp_black_metropolis_thematic_1986'],
  note: 'Lots, alleys, porches, fences, sheds and pitched roofs follow the pattern of the 1938 aerial photograph and surviving houses of the 1880s and 1890s. Each building, its height, roof and yard is a reconstruction, not a property record.',
};

function hash(e, n, k = 0) {
  const s = Math.sin(e * 12.9898 + n * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function unitBox() {
  // A box from y 0 to 1 with no floor, centred in x and z: 10 triangles.
  const g = new T.BoxGeometry(1, 1, 1);
  g.translate(0, .5, 0);
  const index = [...g.index.array];
  // BoxGeometry orders its faces +x, -x, +y, -y, +z, -z with six indices each.
  g.setIndex([...index.slice(0, 18), ...index.slice(24)]);
  return g;
}

function cross() {
  // Two crossed upright quads: a post or a picket line, 4 triangles.
  const p = [];
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-.5, 0, 0], [.5, 0, 0], [.5, 1, 0], [-.5, 1, 0]);
  quad([0, 0, -.5], [0, 0, .5], [0, 1, .5], [0, 1, -.5]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function panel() {
  // One upright quad across x, seen from both sides.
  const g = new T.PlaneGeometry(1, 1);
  g.translate(0, .5, 0);
  return g;
}

function gableRoof() {
  // Two slopes from the eaves at y 0 to the ridge at y 1, the ridge along z.
  const o = .04, p = [];
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  quad([-.5 - o, -o, .5 + o], [0, 1, .5 + o], [0, 1, -.5 - o], [-.5 - o, -o, -.5 - o]);
  quad([0, 1, .5 + o], [.5 + o, -o, .5 + o], [.5 + o, -o, -.5 - o], [0, 1, -.5 - o]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

function gableEnds() {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(
    [-.5, 0, .5, .5, 0, .5, 0, 1, .5, .5, 0, -.5, -.5, 0, -.5, 0, 1, -.5], 3));
  g.computeVertexNormals();
  return g;
}

function withConfidence(geo) {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('_confidence', new T.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
  return geo;
}

// Collect transforms per band of the city, then make one instanced mesh each.
class Batch {
  constructor(name, geo, material) {
    this.name = name; this.geo = withConfidence(geo); this.material = material; this.bands = new Map();
  }
  add(e, n, y, bearing, sx, sy, sz, colour) {
    const key = Math.floor(n / BAND_M);
    if (!this.bands.has(key)) this.bands.set(key, []);
    this.bands.get(key).push([e, n, y, bearing, sx, sy, sz, colour]);
  }
  meshes() {
    const out = [], m = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color();
    const pos = new T.Vector3(), size = new T.Vector3();
    for (const [key, list] of this.bands) {
      const mesh = new T.InstancedMesh(this.geo, this.material, list.length);
      list.forEach(([e, n, y, bearing, sx, sy, sz, colour], i) => {
        q.setFromAxisAngle(up, -bearing * Math.PI / 180);
        mesh.setMatrixAt(i, m.compose(pos.set(e, y, -n), q, size.set(sx, sy, sz)));
        mesh.setColorAt(i, c.set(colour));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox?.();
      mesh.name = `context:fair:south-fabric:${this.name}:${key}`;
      mesh.receiveShadow = true;
      out.push(mesh);
    }
    return out;
  }
}

function ribbon(rows, width, ground, lift, piece = 10) {
  const p = [], conf = [];
  const half = width / 2;
  for (const [e0, n0, e1, n1] of rows) {
    const L = Math.hypot(e1 - e0, n1 - n0);
    if (!(L > 0)) continue;
    const ue = (e1 - e0) / L, un = (n1 - n0) / L;
    const k = Math.max(1, Math.ceil(L / piece));
    const at = (s, side) => {
      const e = e0 + ue * s - un * half * side, n = n0 + un * s + ue * half * side;
      return [e, ground(e, n) + lift, -n];
    };
    for (let i = 0; i < k; i++) {
      const a = L * i / k, b = L * (i + 1) / k;
      const lA = at(a, 1), rA = at(a, -1), lB = at(b, 1), rB = at(b, -1);
      for (const v of [lA, rA, rB, lA, rB, lB]) { p.push(...v); conf.push(1); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('_confidence', new T.Float32BufferAttribute(conf, 1));
  g.computeVertexNormals();
  return g;
}

function polygons(list, ground, lift) {
  const p = [], conf = [];
  for (let pts of list) {
    // T-4437: wound counter-clockwise from above, so the face (and its normal) is up. Half the
    // aprons were wound the other way and, seen from above, drew dark brown like bare earth.
    const twice = pts.reduce((a, [e, n], i) => { const [x, y] = pts[(i + 1) % pts.length]; return a + e * y - x * n; }, 0);
    if (twice < 0) pts = pts.slice().reverse();
    const v = pts.map(([e, n]) => [e, ground(e, n) + lift, -n]);
    for (let i = 1; i + 1 < v.length; i++) { p.push(...v[0], ...v[i], ...v[i + 1]); conf.push(1, 1, 1); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('_confidence', new T.Float32BufferAttribute(conf, 1));
  const nrm = new Float32Array(p.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
  return g;
}

// A ground sheet from the 1904 surface library, laid flat in metres; a plain colour until it
// loads, and where it cannot (headless checks). Light keeps its colour (no extra texture).
function surface(mesh, dir, span, light) {
  const position = mesh.geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) { uv[i * 2] = position.getX(i) / span; uv[i * 2 + 1] = -position.getZ(i) / span; }
  mesh.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (light || typeof document === 'undefined') return;
  const material = mesh.material;
  import('./scene-loader.js').then(async ({ resolveBases }) => {
    const file = dir.slice(dir.lastIndexOf('/') + 1) + '_basecolor_web.jpg';
    const map = await new T.TextureLoader().loadAsync(new URL('textures/prairie_1904_' + dir + '/' + file, resolveBases().assetBase).href);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    material.color.set(0xffffff);
    material.map = map;
    material.needsUpdate = true;
    material.addEventListener('dispose', () => map.dispose());
  }).catch(() => {});
}

function bottomOf(m, ground) {
  const t = m.bearing_deg * Math.PI / 180, u = [Math.sin(t), Math.cos(t)], v = [u[1], -u[0]];
  let low = Infinity;
  for (const [su, sv] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
    const e = m.e + su * u[0] * m.d / 2 + sv * v[0] * m.w / 2;
    const n = m.n + su * u[1] * m.d / 2 + sv * v[1] * m.w / 2;
    low = Math.min(low, ground(e, n));
  }
  return low - .04;
}

export function southFabric(doc, ground, confidence, detail) {
  const fabric = doc.south_fabric;
  const pieces = [];
  if (!fabric) return { pieces };
  const light = detail === 'light';
  const mat = (opts) => {
    const material = new T.MeshStandardMaterial({ roughness: .95, metalness: 0, ...opts });
    confidence?.patch(material);
    return material;
  };
  const solid = mat({ color: 0xffffff });
  const sided = mat({ color: 0xffffff, side: T.DoubleSide });

  // Pitched roofs over the gabled houses and row houses, from the eaves.
  // T-4451: the roofs' roll roofing and its mineral grit; their own material, so the
  // gable ends, rails and fences sharing `sided` keep theirs.
  const roofing = applySurface1933(mat({ color: 0xffffff, side: T.DoubleSide }),
    { project: 'object', layer: GRAVEL, light, strength: .75, relief: .6, rough: .5 });
  const roofs = new Batch('roofs', gableRoof(), roofing);
  // ...and the fences', porch posts' and rails' boards, which `sided` also drew.
  const timber = applySurface1933(mat({ color: 0xffffff, side: T.DoubleSide }),
    { project: 'object', layer: BOARDS, light, strength: .85, relief: .8, rough: .6 });
  const ends = new Batch('gable-ends', gableEnds(), sided);
  for (const m of doc.background_massing?.masses ?? []) {
    if (m.roof !== 'gable') continue;
    const y = bottomOf(m, ground) + m.height_m;
    const roof = ROOFS[Math.floor(hash(m.e, m.n, 1) * ROOFS.length)];
    // The ridge runs along d (the unit roof's z axis).
    roofs.add(m.e, m.n, y, m.bearing_deg, m.w + .5, m.rise_m, m.d + .5, roof);
    ends.add(m.e, m.n, y, m.bearing_deg, m.w, m.rise_m, m.d, m.color);
  }

  // Front porches, stoops and the stacked timber porches at the back.
  const parts = new Batch('porches', unitBox(), solid);
  const posts = new Batch('porch-posts', cross(), timber);
  const rails = new Batch('porch-rails', panel(), timber);
  if (!light) {
    for (const [e, n, face, w, depth, deck, roofH, levels] of fabric.porches) {
      const g = ground(e, n);
      const shade = hash(e, n, 2);
      const paint = shade < .45 ? '#d8d2c2' : shade < .7 ? '#8a7a64' : shade < .85 ? '#5f6a5a' : '#6d4a3a';
      const floor = '#7b6a55';
      const t = face * Math.PI / 180, fwd = [Math.sin(t), Math.cos(t)], side = [fwd[1], -fwd[0]];
      if (!roofH) {
        // A masonry stoop to the first floor.
        parts.add(e, n, g, face, w, deck, depth, '#9a9180');
        continue;
      }
      parts.add(e, n, g, face, w, deck, depth, '#8f8676');
      // T-4437: every floor of a porch stands on four corner posts running from the deck to
      // the roof (they had two, on Full only, and the stacked floors read as floating slabs),
      // with a rail round its open sides on Full; Balanced keeps the posts.
      const reach = levels * roofH;
      for (const [f, s] of [[1, -1], [1, 1], [-1, -1], [-1, 1]]) {
        const pe = e + fwd[0] * f * (depth / 2 - .15) + side[0] * s * (w / 2 - .12);
        const pn = n + fwd[1] * f * (depth / 2 - .15) + side[1] * s * (w / 2 - .12);
        posts.add(pe, pn, g + deck, face, .17, reach - .03, .17, paint);
      }
      for (let level = 0; level < levels; level++) {
        const base = g + deck + level * roofH;
        const top = base + roofH - .25;
        parts.add(e, n, top, face, w + .3, .22, depth + .25, level === levels - 1 ? '#5d5650' : floor);
        // On Full, the rail between the front posts and along both open sides.
        if (detail !== 'full') continue;
        const re = e + fwd[0] * (depth / 2 - .15), rn = n + fwd[1] * (depth / 2 - .15);
        rails.add(re, rn, base + .1, face, w - .3, .82, 1, paint);
        for (const s of [-1, 1]) {
          const se = e + side[0] * s * (w / 2 - .12), sn = n + side[1] * s * (w / 2 - .12);
          rails.add(se, sn, base + .1, face + 90, depth - .3, .82, 1, paint);
        }
      }
    }
  }

  // Garages and sheds on the alley.
  const sheds = new Batch('sheds', unitBox(), solid);
  const shedRoofs = new Batch('shed-roofs', gableRoof(), roofing);
  for (const [e, n, face, w, d, hgt, brick, gable] of fabric.sheds) {
    const g = ground(e, n) - .03;
    const wall = brick ? '#8c5644' : ['#8d8370', '#a49985', '#6f6a5c', '#7d6c58'][Math.floor(hash(e, n, 3) * 4)];
    sheds.add(e, n, g, face, w, hgt, d, wall);
    if (gable) shedRoofs.add(e, n, g + hgt, face + 90, d + .3, 1.2, w + .3, '#4d4a46');
    else sheds.add(e, n, g + hgt, face, w + .2, .12, d + .2, '#3f3c39');
  }

  // Board fences between the back yards and along the alleys.
  const fences = new Batch('fences', panel(), timber);
  if (!light) {
    for (const [e0, n0, e1, n1, hgt] of fabric.fences) {
      const L = Math.hypot(e1 - e0, n1 - n0);
      if (L < .5) continue;
      const e = (e0 + e1) / 2, n = (n0 + n1) / 2;
      const bearing = Math.atan2(e1 - e0, n1 - n0) * 180 / Math.PI;
      const tone = ['#7a7062', '#8c8270', '#6b6356', '#9a8f7c'][Math.floor(hash(e, n, 4) * 4)];
      fences.add(e, n, Math.min(ground(e0, n0), ground(e1, n1)) - .05, bearing + 90, L, hgt, 1, tone);
    }
  }

  const meshes = [...roofs.meshes(), ...ends.meshes(), ...parts.meshes(), ...posts.meshes(),
    ...rails.meshes(), ...sheds.meshes(),
    ...shedRoofs.meshes(), ...fences.meshes()];

  // Cinder alleys and the paving in front of the shops. T-4437: each takes the existing 1904
  // surface sheet for its kind (earth and cinders; the Portland cement walk) once it loads.
  if (fabric.alleys.length) {
    const mesh = new T.Mesh(ribbon(fabric.alleys, 4.88, ground, .035),
      mat({ color: '#6e675d', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    mesh.name = 'context:fair:south-fabric:alleys';
    mesh.receiveShadow = true;
    surface(mesh, 'pbr/alley/earth_and_cinders', 4, light);
    applySurface1933(mesh.material, { layer: GRAVEL, light, wear: true, strength: .8, crack: 0, oil: .2, seam: 0, broad: .22 });
    meshes.push(mesh);
  }
  if (fabric.aprons.length) {
    const mesh = new T.Mesh(polygons(fabric.aprons, ground, .03),
      mat({ color: '#b7afa0', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    mesh.name = 'context:fair:south-fabric:shop-paving';
    mesh.receiveShadow = true;
    surface(mesh, 'pbr/walk/portland_cement_walk', 3.048, light);
    applySurface1933(mesh.material, { layer: CONCRETE, light, wear: true, strength: .9, crack: .3, oil: .12, seam: .2 });
    meshes.push(mesh);
  }
  for (const mesh of meshes) pieces.push({ mesh, record });
  return { pieces };
}
