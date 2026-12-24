// T-4090. The Court House's Circuit Court room and the Chamber of Commerce's exchange hall.
// The Tribune (25 January 1853) gives the court room's dome: 40 feet across, rising to 35 feet
// over the floor, its base on 8 fancy iron columns, 78 moulded stucco panels and a light 10 feet
// across at the centre. Andreas (1885, vol. 2) gives the exchange hall's frescoes and its gallery
// across the south end. Mouldings, tints and the panels' layout are reconstruction; see
// L-1871-court-chamber-interiors-4090 in docs/LIBERTIES.md. Coordinates are civic-1871.mjs's.

const TAU = 2 * Math.PI;
const FT = 0.3048;
// The 1853 court room is 20 feet high in the clear; the dome springs from that ceiling.
export const COURT_DOME = { springs_m: 20 * FT + 0.2, crown_m: 35 * FT, radius_m: 20 * FT, light_m: 5 * FT, columns: 8 };
// Linear tints over the kit's white plaster.
const STUCCO = [250, 240, 222], SHADOW = [168, 156, 140], CREAM = [236, 214, 176];
const IRON = [58, 52, 46], BRONZE = [120, 84, 40], SKY = [205, 222, 238];
const OCHRE = [214, 160, 92], UMBER = [112, 70, 40], TERRA = [176, 92, 58], WHEAT = [232, 196, 120], SAGE = [120, 138, 108];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const bounds = (pts) => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])),
  Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];

/** Emit into the room's own batches so portal culling hides the ornament with its room. */
export function drawCivicDecor(B, plan, room, tags) {
  if (room.kind !== 'court_room' && room.kind !== 'exchange_hall') return;
  const y = plan.levels[room.level].floor_m - (room.sunk_m > 0 ? room.sunk_m : 0);
  // one planar facet facing along n, with metre UVs on its first edge and across it
  // `smooth`: shade the facet with n itself, so the facets of one curved panel light as one
  // `round`: a unit normal a point, so the sides of a turned thing (a column) shade as its curve
  const face = (tint, pts, n, cls = 'lime_plaster', tag = tags.trim, smooth = false, round = null) => {
    const [a, b, c] = pts;
    const u = unit(sub(b, a)), normal = unit(cross(u, sub(c, a))), v = unit(cross(normal, u));
    const uv = pts.map((p) => [dot(sub(p, a), u), dot(sub(p, a), v)]);
    B.poly(cls, room.level, pts, uv, smooth ? unit(n) : dot(normal, n) < 0 ? normal.map((t) => -t) : normal, tag, tint, 0, round);
  };
  if (room.kind === 'court_room') courtDome(face, room, y, tags);
  else exchangeHall(face, plan, room, y, tags);
}

function courtDome(face, room, y, tags) {
  const [x0, z0, x1, z1] = bounds(room.polygon);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const { springs_m, crown_m, radius_m: R, light_m, columns } = COURT_DOME;
  const ys = y + springs_m, rise = crown_m - springs_m;
  // The flat ceiling round the dome: a fan from the dome's rim to the walls, with the corners
  // as their own rays so every quad stays on one wall's side.
  const rays = [];
  const N = 48;
  for (let i = 0; i < N; i++) rays.push(TAU * i / N);
  for (const [x, z] of [[x1, z1], [x0, z1], [x0, z0], [x1, z0]]) rays.push(Math.atan2(z - cz, x - cx));
  rays.sort((a, b) => a - b);
  const toWall = (t) => {
    const dx = Math.cos(t), dz = Math.sin(t);
    const s = Math.min(dx ? ((dx > 0 ? x1 : x0) - cx) / dx : Infinity, dz ? ((dz > 0 ? z1 : z0) - cz) / dz : Infinity);
    return [cx + dx * s, cz + dz * s];
  };
  const rim = (t, r = R) => [cx + r * Math.cos(t), cz + r * Math.sin(t)];
  const down = [0, -1, 0];
  for (let i = 0; i < rays.length; i++) {
    const a = rays[i], b = rays[(i + 1) % rays.length] + (i + 1 === rays.length ? TAU : 0);
    if (b - a < 1e-6) continue;
    const [p, q, s, t] = [rim(a), toWall(a), toWall(b), rim(b)];
    face(STUCCO, [p, q, s, t].map(([x, z]) => [x, ys, z]), down, 'lime_plaster', tags.ceiling);
  }
  // a moulded ring at the dome's base, stepping down to a bed under the ceiling
  const ring = (r0, r1, h0, h1, tint, n = 64) => {
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n, b = TAU * (i + 1) / n, m = (a + b) / 2;
      const P = (t, r, h) => { const [x, z] = rim(t, r); return [x, h, z]; };
      const pts = [P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)];
      // faces the room: inward and down
      const inward = [-Math.cos(m), 0, -Math.sin(m)];
      face(tint, pts, Math.abs(h1 - h0) < 1e-6 ? down : inward);
    }
  };
  ring(R, R - 0.12, ys, ys - 0.05, CREAM);
  ring(R - 0.12, R - 0.12, ys - 0.05, ys - 0.28, STUCCO);
  ring(R - 0.12, R - 0.26, ys - 0.28, ys - 0.34, SHADOW);
  // The dome: a spherical cap from the rim to the light. 78 panels as six rings of thirteen,
  // each a sunk field framed by its ribs.
  const rho = (R * R + rise * rise) / (2 * rise), cy = y + crown_m - rho;
  const phiOf = (r) => Math.asin(Math.min(1, r / rho));
  const at = (phi, t, k = 0) => {
    const s = rho - k;
    return [cx + s * Math.sin(phi) * Math.cos(t), cy + s * Math.cos(phi), cz + s * Math.sin(phi) * Math.sin(t)];
  };
  const inside = (phi, t) => [-Math.sin(phi) * Math.cos(t), -Math.cos(phi), -Math.sin(phi) * Math.sin(t)];
  const pBase = phiOf(R), pLight = phiOf(light_m + 0.35), rings = 6, cols = 13;
  // split along the ring so neighbouring rings' chords meet with no sliver between them
  const quad = (tint, pa, pb, ta, tb, k = 0) => {
    const n = Math.max(1, Math.ceil((tb - ta) / (TAU / 104)));
    for (let i = 0; i < n; i++) {
      const a = ta + (tb - ta) * i / n, b = ta + (tb - ta) * (i + 1) / n;
      face(tint, [at(pa, a, k), at(pa, b, k), at(pb, b, k), at(pb, a, k)], inside((pa + pb) / 2, (ta + tb) / 2), 'lime_plaster', tags.trim, true);
    }
  };
  for (let j = 0; j < rings; j++) {
    const pa = pBase - (pBase - pLight) * j / rings, pb = pBase - (pBase - pLight) * (j + 1) / rings;
    const dp = (pa - pb) * 0.16;
    for (let i = 0; i < cols; i++) {
      // the panels of each ring sit over the joints of the ring below
      const ta = TAU * (i + (j % 2) / 2) / cols, tb = TAU * (i + 1 + (j % 2) / 2) / cols, dt = (tb - ta) * 0.14;
      // the field, then its frame of ribs laid over it, standing a little proud, and a shadow
      // line inside the ribs where the field drops back
      quad(j % 2 ? STUCCO : CREAM, pa, pb, ta, tb, 0);
      quad(SHADOW, pa - dp, pa - dp * 1.35, ta + dt, tb - dt, 0.012);
      quad(SHADOW, pb + dp * 1.35, pb + dp, ta + dt, tb - dt, 0.012);
      const rib = j % 2 ? CREAM : STUCCO;
      quad(rib, pa, pa - dp, ta, tb, 0.03);
      quad(rib, pb + dp, pb, ta, tb, 0.03);
      quad(rib, pa - dp, pb + dp, ta, ta + dt, 0.03);
      quad(rib, pa - dp, pb + dp, tb - dt, tb, 0.03);
    }
  }
  // the light's frame and its sash
  for (let i = 0; i < 32; i++) {
    const ta = TAU * i / 32, tb = TAU * (i + 1) / 32;
    quad(BRONZE, pLight, phiOf(light_m), ta, tb);
  }
  const top = at(phiOf(light_m), 0)[1];
  for (let i = 0; i < 24; i++) {
    const ta = TAU * i / 24, tb = TAU * (i + 1) / 24;
    const [ax, az] = rim(ta, light_m), [bx, bz] = rim(tb, light_m);
    face(SKY, [[cx, top + 0.02, cz], [ax, top, az], [bx, top, bz]], down, 'glass', tags.glass);
    // the sash bars, eight to the circle
    if (i % 3 === 0) {
      const w = 0.03, nx = -Math.sin(ta) * w, nz = Math.cos(ta) * w;
      face(BRONZE, [[cx + nx, top - 0.01, cz + nz], [ax + nx, top - 0.02, az + nz], [ax - nx, top - 0.02, az - nz], [cx - nx, top - 0.01, cz - nz]], down);
    }
  }
  // Eight fancy iron columns under the dome's base: a moulded base, a fluted shaft and a capital.
  for (let k = 0; k < columns; k++) {
    const t = TAU * (k + 0.5) / columns;
    const [px, pz] = rim(t, R - 0.19);
    const band = springs_m * 0.36;
    const section = [[0, 0.17, IRON], [0.16, 0.17, IRON], [0.22, 0.12, BRONZE], [0.36, 0.09, IRON],
      [band, 0.085, IRON], [band + 0.04, 0.11, BRONZE], [band + 0.14, 0.11, BRONZE], [band + 0.18, 0.085, IRON],
      [springs_m - 0.62, 0.075, IRON], [springs_m - 0.55, 0.11, BRONZE], [springs_m - 0.36, 0.18, BRONZE], [springs_m - 0.34, 0.18, IRON]];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n, b = TAU * (i + 1) / n, m = (a + b) / 2;
      const P = (ang, r, h) => [px + r * Math.cos(ang), y + h, pz + r * Math.sin(ang)];
      for (let s = 1; s < section.length; s++) {
        const [h0, r0] = section[s - 1], [h1, r1, tint] = section[s];
        // the turned section's own normal at each corner: the column shades round, its mouldings keep their edges
        const turned = (ang) => unit([(h1 - h0) * Math.cos(ang), r0 - r1, (h1 - h0) * Math.sin(ang)]);
        face(tint, [P(a, r0, h0), P(b, r0, h0), P(b, r1, h1), P(a, r1, h1)], [Math.cos(m), (r0 - r1), Math.sin(m)], 'lime_plaster', tags.trim, false,
          [turned(a), turned(b), turned(b), turned(a)]);
      }
      // the abacus' top meets the ceiling's bed mould
      face(IRON, [P(a, 0.18, springs_m - 0.34), P(b, 0.18, springs_m - 0.34), [px, y + springs_m - 0.34, pz]], [0, 1, 0]);
    }
  }
}

function exchangeHall(face, plan, room, y, tags) {
  // Andreas: "frescoes ... emblematic of the commerce of the city". Their subjects are not
  // described: a frieze of wheat-gold and terra cotta panels between bands, over a dado line,
  // and a coffered ceiling, all as reconstruction.
  const [x0, z0, x1, z1] = bounds(room.polygon);
  const top = y + room.ceiling.height_m;
  const wall = (x, z, dx, dz, len, n) => {
    // a strip on the wall from (x, z) along (dx, dz), inset by `d`, facing n
    return (h0, h1, tint, d, from = 0, to = len) => {
      const p = (s, h) => [x + dx * s + n[0] * d, y + h, z + dz * s + n[2] * d];
      face(tint, [p(from, h0), p(to, h0), p(to, h1), p(from, h1)], n);
    };
  };
  const walls = [
    [x0, z0, 0, 1, z1 - z0, [1, 0, 0]],
    [x1, z0, 0, 1, z1 - z0, [-1, 0, 0]],
    [x0, z0, 1, 0, x1 - x0, [0, 0, 1]],
  ];
  const H = room.ceiling.height_m;
  for (const [x, z, dx, dz, len, n] of walls) {
    const strip = wall(x, z, dx, dz, len, n);
    // dado rail, the frieze's bands and its panels
    strip(1.05, 1.17, UMBER, 0.02);
    strip(H - 3.4, H - 3.25, OCHRE, 0.02);
    strip(H - 0.9, H - 0.75, OCHRE, 0.02);
    const bays = Math.max(1, Math.round(len / 4.5)), w = len / bays;
    for (let i = 0; i < bays; i++) {
      const s0 = i * w + 0.35, s1 = (i + 1) * w - 0.35;
      strip(H - 3.15, H - 1.0, i % 2 ? TERRA : WHEAT, 0.025, s0, s1);
      strip(H - 2.75, H - 1.4, i % 2 ? WHEAT : SAGE, 0.03, s0 + 0.5, s1 - 0.5);
    }
    strip(H - 0.75, H - 0.02, CREAM, 0.03);
  }
  // coffers: crossed beams under the flat ceiling, on a grid of about 4.3 m
  const nx = Math.max(1, Math.round((x1 - x0) / 4.3)), nz = Math.max(1, Math.round((z1 - z0) / 4.3));
  const beam = 0.36, drop = 0.42, down = [0, -1, 0];
  for (let i = 1; i < nx; i++) {
    const x = x0 + (x1 - x0) * i / nx;
    face(CREAM, [[x - beam / 2, top - drop, z0], [x + beam / 2, top - drop, z0], [x + beam / 2, top - drop, z1], [x - beam / 2, top - drop, z1]], down);
    for (const s of [-1, 1]) face(STUCCO, [[x + s * beam / 2, top - drop, z0], [x + s * beam / 2, top - drop, z1], [x + s * beam / 2, top - 0.01, z1], [x + s * beam / 2, top - 0.01, z0]], [s, 0, 0]);
  }
  for (let j = 1; j < nz; j++) {
    const z = z0 + (z1 - z0) * j / nz;
    face(CREAM, [[x0, top - drop, z - beam / 2], [x1, top - drop, z - beam / 2], [x1, top - drop, z + beam / 2], [x0, top - drop, z + beam / 2]], down);
    for (const s of [-1, 1]) face(STUCCO, [[x0, top - drop, z + s * beam / 2], [x1, top - drop, z + s * beam / 2], [x1, top - 0.01, z + s * beam / 2], [x0, top - 0.01, z + s * beam / 2]], [0, 0, s]);
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = x0 + (x1 - x0) * i / nx + 0.55, b = x0 + (x1 - x0) * (i + 1) / nx - 0.55;
    const c = z0 + (z1 - z0) * j / nz + 0.55, d = z0 + (z1 - z0) * (j + 1) / nz - 0.55;
    face((i + j) % 2 ? OCHRE : WHEAT, [[a, top - 0.02, c], [b, top - 0.02, c], [b, top - 0.02, d], [a, top - 0.02, d]], down);
  }
  // the gallery's front over the void, panelled like a balcony
  for (const p of plan.portals) {
    if (p.kind !== 'void' || !p.rooms.includes(room.id)) continue;
    const other = plan.rooms.find((r) => r.id !== room.id && p.rooms.includes(r.id));
    const floor = plan.levels[other.level].floor_m;
    const [[ax, az], [bx, bz]] = p.edge, len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    // toward the hall: the side of the edge the hall's centre lies on
    const mx = (x0 + x1) / 2 - ax, mz = (z0 + z1) / 2 - az;
    const sgn = Math.sign(-dz * mx + dx * mz) || 1, n = [-dz * sgn, 0, dx * sgn];
    const P = (s, h, d) => [ax + dx * s + n[0] * d, floor + h, az + dz * s + n[2] * d];
    const strip = (h0, h1, tint, d, s0 = 0, s1 = len) => face(tint, [P(s0, h0, d), P(s1, h0, d), P(s1, h1, d), P(s0, h1, d)], n);
    strip(-0.55, 1.0, CREAM, 0.08);
    strip(0.92, 1.06, OCHRE, 0.12);
    strip(-0.55, -0.4, OCHRE, 0.12);
    const bays = Math.round(len / 1.6);
    for (let i = 0; i < bays; i++) strip(0.0, 0.78, i % 2 ? TERRA : WHEAT, 0.11, i * len / bays + 0.18, (i + 1) * len / bays - 0.18);
    face(UMBER, [P(0, 1.06, 0), P(len, 1.06, 0), P(len, 1.06, 0.12), P(0, 1.06, 0.12)], [0, 1, 0]);
    face(CREAM, [P(0, -0.55, 0), P(len, -0.55, 0), P(len, -0.55, 0.08), P(0, -0.55, 0.08)], down);
  }
}
