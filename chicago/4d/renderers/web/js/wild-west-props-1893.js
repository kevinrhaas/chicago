// SPDX-License-Identifier: GPL-3.0-or-later
// T-4633. What the Wild West's company carried in 1893. The photograph "Indians with Buffalo
// Bill – Chicago 1893" (data/sources/wild_west_indians_chicago_1893_photo.json) shows the
// mounted man at its left holding a long lance upright, and feathered staffs held among the
// standing men. The Chicago Tribune of 8 May 1893 (data/sources/tribune_wild_west_1893.json)
// has Miss Annie Oakley break "a basket full of glass bulbs with her rifle" and the glass
// balls "tossed into the air as targets". So: a lance with a steel point and feathers at its
// head, a staff wrapped in cloth with a row of feathers down it, a rifle, a gun table and
// the glass balls. Every piece is lofted round (no boxes for the things a hand holds), in
// vertex colour, one small mesh each. Lengths, colours and how many feathers are ours
// (L-1893-wild-west-company-4633).
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function builder() {
  const position = [], color = [], index = [];
  const b = {
    v(p, c) { position.push(p.x, p.y, p.z); color.push(c[0], c[1], c[2]); return position.length / 3 - 1; },
    quad(a, e, c, d) { index.push(a, e, c, a, c, d); },
    tri(a, e, c) { index.push(a, e, c); },
    /** A round tube through `rings` ([point, radius, colour, flatten?]), `sides` round, capped. */
    loft(rings, sides = 6) {
      let prev = null;
      rings.forEach(([p, r, c, flat = 1], k) => {
        const along = rings[Math.min(rings.length - 1, k + 1)][0].clone().sub(rings[Math.max(0, k - 1)][0]).normalize();
        const ref = Math.abs(along.y) < .9 ? V(0, 1, 0) : V(1, 0, 0);
        const u = ref.clone().addScaledVector(along, -ref.dot(along)).normalize(), w = V(0, 0, 0).crossVectors(along, u);
        const ring = [];
        for (let q = 0; q < sides; q++) {
          const a = q / sides * 2 * Math.PI;
          ring.push(b.v(p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r * flat), c));
        }
        if (prev) for (let q = 0; q < sides; q++) b.quad(prev[q], prev[(q + 1) % sides], ring[(q + 1) % sides], ring[q]);
        if (k === 0 || k === rings.length - 1) {
          const mid = b.v(p, c);
          for (let q = 0; q < sides; q++) k ? b.tri(ring[q], ring[(q + 1) % sides], mid) : b.tri(ring[(q + 1) % sides], ring[q], mid);
        }
        prev = ring;
      });
    },
    /** A feather hanging from `root` along `d`, its flat across `side`. */
    feather(root, d, side, L, W, vane, tip) {
      const rows = [[0, .12, vane], [.3, .9, vane], [.68, 1, vane], [.68, 1, tip], [1, .2, tip]];
      let prev = null, last = -1;
      for (const [t, wd, c] of rows) {
        const mid = root.clone().addScaledVector(d, L * t), row = [-1, 1].map((s) => b.v(mid.clone().addScaledVector(side, s * W * .5 * wd), c));
        if (prev && t !== last) b.quad(prev[0], prev[1], row[1], row[0]);
        prev = row; last = t;
      }
    },
    get triangles() { return index.length / 3; },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.setIndex(index);
      g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    },
  };
  return b;
}

const ASH = [.3, .2, .1], STEEL = [.42, .43, .45], WHITE = [.78, .76, .7], DARK = [.03, .022, .016], HIDE = [.42, .3, .16];

/** How far above its butt a rider's hand holds a lance. */
export const LANCE_GRIP_M = .82;

/**
 * A lance, upright along +y with the hand at the origin: `kind` 'lance' (a steel point, a cloth
 * wrap and feathers under it) or 'staff' (wrapped in cloth, a row of feathers down its length).
 */
export function lanceGeometry({ kind = 'lance', length_m = 2.5, cloth = [.42, .03, .022], feathers = 3 } = {}) {
  const b = builder(), y0 = -LANCE_GRIP_M, y1 = length_m - LANCE_GRIP_M, staff = kind === 'staff';
  b.loft([[V(0, y0, 0), .013, ASH], [V(0, 0, 0), .014, ASH], [V(0, y1 - .32, 0), .012, ASH], [V(0, y1 - .32, 0), .017, cloth], [V(0, y1 - .2, 0), .017, cloth],
    [V(0, y1 - .2, 0), .011, staff ? ASH : STEEL], ...(staff ? [[V(0, y1, 0), .009, ASH]] : [[V(0, y1 - .17, 0), .02, STEEL, .3], [V(0, y1 - .08, 0), .015, STEEL, .3], [V(0, y1, 0), .002, STEEL, .3]])], 6);
  // The grip, wrapped in hide.
  b.loft([[V(0, -.08, 0), .017, HIDE], [V(0, .1, 0), .017, HIDE]], 6);
  if (staff) {
    // A cloth strip down the shaft's back, an eagle feather hanging from it every hand's breadth.
    const n = Math.max(4, Math.min(9, feathers | 0)), top = y1 - .05, bottom = .35;
    const a = b.v(V(0, top, -.012), cloth), c = b.v(V(0, top, -.05), cloth), d = b.v(V(0, bottom, -.05), cloth), e = b.v(V(0, bottom, -.012), cloth);
    b.quad(a, c, d, e);
    for (let k = 0; k < n; k++) {
      const y = top - (top - bottom) * (k + .5) / n;
      b.feather(V(0, y, -.05), V(.12 * ((k % 2) - .5), -.5, -.86).normalize(), V(1, 0, 0), .27, .05, WHITE, DARK);
    }
  } else {
    for (let k = 0; k < Math.max(1, Math.min(4, feathers | 0)); k++) {
      const a = k * 2.1 + .4, out = V(Math.cos(a), 0, Math.sin(a));
      b.feather(V(0, y1 - .3, 0).addScaledVector(out, .016), V(0, -1, 0).addScaledVector(out, .32).normalize(), V(-out.z, 0, out.x), .26, .05, WHITE, DARK);
    }
  }
  return b.geometry();
}

const WALNUT = [.14, .07, .03], BLUED = [.045, .048, .055], BRASS = [.5, .34, .08];

/** A lever rifle of the 1890s along +z from its butt plate at the origin: 1.05 m. */
export function rifleGeometry() {
  const b = builder();
  // the stock: deep at the butt, narrowing to the wrist
  b.loft([[V(0, -.035, 0), .05, WALNUT, .42], [V(0, -.03, .1), .046, WALNUT, .42], [V(0, -.012, .24), .03, WALNUT, .6], [V(0, 0, .33), .022, WALNUT, .8]], 6);
  // the receiver and lever loop
  b.loft([[V(0, 0, .33), .024, BLUED, .7], [V(0, .004, .47), .024, BLUED, .7]], 6);
  b.loft([[V(0, -.03, .34), .006, BLUED], [V(0, -.065, .37), .006, BLUED], [V(0, -.065, .43), .006, BLUED], [V(0, -.028, .46), .006, BLUED]], 4);
  // the fore-end, the barrel and the magazine tube under it
  b.loft([[V(0, -.006, .47), .021, WALNUT], [V(0, -.004, .7), .018, WALNUT]], 6);
  b.loft([[V(0, .012, .47), .0105, BLUED], [V(0, .012, 1.05), .009, BLUED]], 6);
  b.loft([[V(0, -.008, .7), .008, BLUED], [V(0, -.006, 1.0), .008, BLUED]], 5);
  // the front sight
  b.loft([[V(0, .02, 1.02), .003, BRASS], [V(0, .032, 1.03), .002, BRASS]], 3);
  return b.geometry();
}

/** How far along the rifle from its butt the right and the left hand hold it. */
export const RIFLE_HOLD_M = Object.freeze({ r: .36, l: .66 });

/** The gun table before the stand: a plank top on four turned legs, two rifles laid across it. */
export function gunTableGeometry() {
  const b = builder(), TOP = .74, W = 1.5, D = .6, PINE = [.42, .31, .18];
  const top = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
  for (const [y, c] of [[TOP, PINE], [TOP - .03, PINE.map((v) => v * .6)]]) {
    const r = top.map(([x, z]) => b.v(V(x, y, z), c));
    y === TOP ? b.quad(r[3], r[2], r[1], r[0]) : b.quad(r[0], r[1], r[2], r[3]);
  }
  for (let k = 0; k < 4; k++) {
    const [x0, z0] = top[k], [x1, z1] = top[(k + 1) % 4];
    b.quad(b.v(V(x0, TOP, z0), PINE), b.v(V(x1, TOP, z1), PINE), b.v(V(x1, TOP - .03, z1), PINE), b.v(V(x0, TOP - .03, z0), PINE));
  }
  for (const [x, z] of top) {
    const lx = x * .88, lz = z * .8;
    b.loft([[V(lx, TOP - .03, lz), .028, PINE], [V(lx, TOP - .2, lz), .024, PINE], [V(lx, TOP - .26, lz), .032, PINE], [V(lx, .12, lz), .02, PINE], [V(lx, 0, lz), .024, PINE]], 6);
  }
  const g = b.geometry(), parts = [g];
  for (const [x, turn] of [[-.38, .12], [.18, -.2]]) {
    const r = rifleGeometry();
    r.rotateZ(Math.PI / 2).rotateY(turn).translate(x - .1, TOP + .024, -.48);
    parts.push(r);
  }
  return merge(parts);
}

/** A glass ball for the trap: 6 cm, a sphere of few faces. */
export function glassBallGeometry() { return new THREE.IcosahedronGeometry(.03, 1); }

/** Position, colour and normal of several geometries in one. */
export function merge(parts) {
  const position = [], color = [], normal = [], index = [];
  let base = 0;
  for (const g of parts) {
    const p = g.attributes.position, c = g.attributes.color, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i), n.getY(i), n.getZ(i));
      color.push(c ? c.getX(i) : .5, c ? c.getY(i) : .5, c ? c.getZ(i) : .5);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) index.push(base + i);
    base += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setIndex(index);
  out.computeBoundingSphere();
  return out;
}

/** The one material every prop wears. */
const ROPE = [.5, .4, .24], RED = [.45, .035, .03], BLUE = [.03, .05, .2];

/**
 * A vaquero's lasso, spun flat over his head: the loop a little off level, the spoke of rope
 * up to it from his hand at the origin, and the spare coils he holds. Turned about its upright
 * axis by the show, so the loop goes round over the hand.
 */
export function lassoGeometry({ radius_m = .8, rise_m = .62 } = {}) {
  const b = builder(), N = 22, tilt = .16, ring = [];
  for (let k = 0; k <= N; k++) { const a = k / N * 2 * Math.PI; ring.push([V(radius_m * Math.cos(a), rise_m + tilt * radius_m * Math.cos(a), radius_m * Math.sin(a)), .012, ROPE]); }
  b.loft(ring, 4);
  const rim = ring[0][0];
  b.loft([[V(0, 0, 0), .012, ROPE], [V(.1, rise_m * .45, 0), .012, ROPE], [rim.clone().add(V(-.22, -.1, 0)), .012, ROPE], [rim, .014, ROPE]], 4);
  // The coils in the hand.
  const coil = [];
  for (let k = 0; k <= 10; k++) { const a = k / 10 * 2 * Math.PI; coil.push([V(.02, -.16 + .16 * Math.cos(a), .15 * Math.sin(a) * .5), .012, ROPE]); }
  b.loft(coil, 4);
  return b.geometry();
}

/**
 * The Stars and Stripes of 1893 (forty-four stars, from 4 July 1891) on a staff, carried like
 * a lance (the grip at the origin, the staff along y, the fly streaming toward -z).
 */
export function flagGeometry({ length_m = 2.75, fly_m = 1.15, hoist_m = .66 } = {}) {
  const b = builder(), y0 = -LANCE_GRIP_M, y1 = length_m - LANCE_GRIP_M, top = y1 - .06;
  b.loft([[V(0, y0, 0), .014, ASH], [V(0, y1 - .1, 0), .013, ASH], [V(0, y1 - .1, 0), .02, BRASS, .35], [V(0, y1 - .03, 0), .016, BRASS, .35], [V(0, y1 + .04, 0), .002, BRASS, .35]], 6);
  const COLS = 10, wave = (u, v) => .05 * Math.sin(u * 7.2 + v * 1.4) * u, sag = (u) => .1 * u * u;
  const at = (u, v, off = 0) => V(wave(u, v) + off, top - hoist_m * v - sag(u), -.013 - fly_m * u);
  const patch = (u0, u1, v0, v1, colour, cols, off = 0) => {
    for (let k = 0; k < cols; k++) {
      const a = u0 + (u1 - u0) * k / cols, e = u0 + (u1 - u0) * (k + 1) / cols;
      b.quad(b.v(at(a, v0, off), colour), b.v(at(e, v0, off), colour), b.v(at(e, v1, off), colour), b.v(at(a, v1, off), colour));
    }
  };
  const CANTON = { u: .4, rows: 7 };
  for (let r = 0; r < 13; r++) {
    const u0 = r < CANTON.rows ? CANTON.u : 0;
    patch(u0, 1, r / 13, (r + 1) / 13, r % 2 ? WHITE : RED, Math.round(COLS * (1 - u0)));
  }
  patch(0, CANTON.u, 0, CANTON.rows / 13, BLUE, 4);
  // Forty-four stars in six rows (8, 7, 7, 7, 7, 8), on both faces.
  const rows = [8, 7, 7, 7, 7, 8], h = CANTON.rows / 13;
  rows.forEach((n, r) => {
    for (let k = 0; k < n; k++) {
      const u = CANTON.u * (k + (n === 8 ? .5 : 1)) / 8, v = h * (r + .5) / rows.length, du = .011 / fly_m * 1.0, dv = .011 / hoist_m;
      for (const off of [-.004, .004]) b.quad(b.v(at(u - du, v, off), WHITE), b.v(at(u, v - dv, off), WHITE), b.v(at(u + du, v, off), WHITE), b.v(at(u, v + dv, off), WHITE));
    }
  });
  return b.geometry();
}

export function propMaterial(name = 'wild-west-1893-prop') {
  return new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: .7, metalness: 0, side: THREE.DoubleSide });
}

/** The buffalo pen, arena metres (x east, z south): beyond the stand's south-east curve, at the camp's end. */
export const PEN = Object.freeze({ x0: 84, x1: 112, z0: 92, z1: 110 });

/**
 * The yard behind the scenery's east wing where the six buffalo of the hunt wait: fenced on
 * three sides, open at its west end toward the opening in the scenery (bison-1893.js runs them).
 */
export const YARD = Object.freeze({ x0: 18, x1: 48, z0: -108, z1: -95.5 });

/**
 * A pen's posts and rails, as [from, to, radius] rods in arena metres (west-grounds-1893.js
 * draws them); `open` leaves its west side unfenced.
 */
export function penRails({ x0, x1, z0, z1 } = PEN, open = false) {
  const rods = [], H = 1.75, EVERY = 2.8;
  const side = (ax, az, bx, bz) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / EVERY));
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n;
      rods.push([[x, 0, z], [x, H + .1, z], .085]);
      if (k < n) for (const y of [.45, 1.0, 1.55]) rods.push([[x, y, z], [ax + (bx - ax) * (k + 1) / n, y, az + (bz - az) * (k + 1) / n], .055]);
    }
  };
  side(x0, z0, x1, z0); side(x1, z0, x1, z1); side(x1, z1, x0, z1);
  if (!open) side(x0, z1, x0, z0);
  return rods;
}
