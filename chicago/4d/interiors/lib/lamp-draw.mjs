// T-4075: the lamps seen. light.mjs lampsOf puts every lamp of a plan where it burns and the bake
// lights the rooms by them; until now nothing was drawn there, so a lit room had light and no
// lamp (the critic, Dec 11: "lamps not burning / not visible"). Each lamp is drawn here as its
// globe or chimney (a sphere about the flame) on its fitting (rods: a stand's column and foot, a
// bracket's arm from the wall, a pendant's rod from the ceiling), a hearth's fire excepted.
//
// The fittings use cast iron or hotel brass (the page's material for the class, lit by the rooms'
// light as the furniture is); the globes are drawn unlit (MeshBasicMaterial), at the radiance the
// lamp gives through them when it burns (its candela over the globe's projected area, in the
// scene's units by the bake's lamp scale) and at the room's own light on frosted glass when it
// does not. Two instanced draws a building, every instance packed by room as the furniture is.
//
// three is handed in, as batched.mjs and furniture-draw.mjs take it.

/** The globe's radius by mount (m): a stand lamp's chimney, a bracket's shade, a pendant's globe. */
export const GLOBE_M = { stand: 0.06, wall: 0.065, hung: 0.085 };
/** A fitting's rods (m): their radius, a stand's column under its chimney, a bracket's drop to its arm. */
export const ROD = { r: 0.012, column: 0.24, foot_r: 0.06, foot_h: 0.02, drop: 0.14, arm_max: 0.45, canopy_r: 0.05 };
/** A standing lamp's flame over its foot (m): the column under its chimney and the chimney's seat (fittingOf). */
export const STAND_FLAME_M = GLOBE_M.stand * 0.8 + ROD.column;
/** A globe's shading toward its rim: its edge at `edge` of its face, by cos^k of the view. */
export const GLOBE_SHADE = { edge: 0.4, k: 0.6 };
/** The shade's turned profile, [radius, height] in units of its belly radius about the flame. */
export const SHADE_PROFILE = [[0.36, -0.98], [0.44, -0.88], [0.72, -0.66], [0.94, -0.34], [1.0, -0.05],
  [0.95, 0.24], [0.82, 0.5], [0.7, 0.66], [0.74, 0.78], [0.9, 0.9]];
/** Frosted glass by the room's light when the lamp is out (of the room's key radiance): milk glass
 * scatters the whole room's light, so it reads paler than the ceiling beside it, not grey. */
export const GLASS_OUT = 1.5;

// T-4088. A larger frosted gas globe for a public room. Use its actual
// area when computing radiance too, so it still gives the same light.
function globeRadius(room, lamp, mount) {
  if (lamp.kind === 'gas_pendant' && room.kind?.startsWith('hotel_')) return 0.17;
  return GLOBE_M[mount] ?? GLOBE_M.stand;
}

// In each hotel public room, put a branched gasolier at the central
// pendant, or a pair on either side of the centre in the larger rooms.
// A fixture is still one source in the bake. Its three shades divide its
// output equally and their centroid stays at the position in the plan.
export function gasoliers(plan, room) {
  if (!room.kind?.startsWith('hotel_')) return new Set();
  const lamps = (plan.lamps ?? []).filter(l => l.room === room.id && l.kind === 'gas_pendant');
  const x = room.polygon.map(p => p[0]), z = room.polygon.map(p => p[1]);
  const cx = (Math.min(...x) + Math.max(...x)) / 2, cz = (Math.min(...z) + Math.max(...z)) / 2;
  const distance = l => Math.hypot(l.at[0] - cx, l.at[2] - cz);
  const central = lamps.sort((a, b) => distance(a) - distance(b)).slice(0, lamps.length >= 4 ? 2 : 1);
  return new Set(central.map(l => l.id));
}

function branches([x, y, z]) {
  return [0, 1, 2].map(i => {
    const a = i * 2 * Math.PI / 3;
    return [x + 0.34 * Math.cos(a), y, z + 0.34 * Math.sin(a)];
  });
}

// Estimate the reflection from the nearest pane in this room. A windowless
// hall keeps the etching but has no reflected pane. w marks public gas globes.
function glassOf(plan, g) {
  if (g.r <= GLOBE_M.hung) return [0, 0, 0, 0];
  const room = plan.rooms[g.room], floor = plan.levels[room.level].floor_m;
  const [x, y, z] = g.at;
  let best = Infinity, glass = [0, 0, 0, 1];
  for (const p of plan.portals) {
    if (p.kind !== 'window' || !p.rooms.includes(room.id) || !p.rooms.includes('outside')) continue;
    const [[ax, az], [bx, bz]] = p.edge;
    const dx = (ax + bx) / 2 - x, dz = (az + bz) / 2 - z;
    const dy = floor + (p.head_m + p.sill_m) / 2 - y;
    const d = Math.hypot(dx, dy, dz);
    if (d > 0 && d < best) {
      best = d;
      glass = [dx / d, dy / d, dz / d, 1];
    }
  }
  return glass;
}

// Fine ribs between two etched borders on the frosted glass. Fade the
// ornament when the bands are too fine to resolve across the room.
function shadeGlass(shader) {
  const vars = `varying vec4 vGlass;
varying vec3 vEye;
varying vec3 vLocal;`;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', `attribute vec4 ipGlass;
${vars}
void main() {`)
    .replace('#include <project_vertex>', `#include <project_vertex>
    vGlass = vec4(normalMatrix * ipGlass.xyz, ipGlass.w);
    vLocal = normal;
    vEye = -mvPosition.xyz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${vars}
void main() {`)
    .replace('#include <opaque_fragment>', `
    if (vGlass.w > 0.5) {
      vec3 n = normalize(vIPGlobeN), eye = normalize(vEye);
      float rim = 1.0 - max(0.0, dot(n, eye));
      float pane = max(0.0, dot(reflect(-eye, n), vGlass.xyz));
      vec3 localN = normalize(vLocal);
      float h = abs(localN.y);
      float detail = 1.0 - smoothstep(0.035, 0.12, fwidth(localN.x) + fwidth(localN.z) + fwidth(localN.y));
      float ribs = cos(18.0 * atan(localN.z, localN.x));
      float band = 1.0 - smoothstep(0.012, 0.044, abs(h - 0.43));
      outgoingLight *= 1.0 + detail * (0.38 * band + 0.095 * ribs * (1.0 - smoothstep(0.34, 0.40, h)));
      outgoingLight *= 1.0 + 1.8 * rim * rim + 0.45 * dot(n, vGlass.xyz) + 4.0 * pow(pane, 32.0);
    }
    #include <opaque_fragment>`);
}

/** The point of a room's walls nearest (x, z) in plan: { w: [x, z], d }, or null. */
export function nearestWall(room, x, z) {
  let best = null;
  const P = room.polygon, m = P.length;
  for (let i = 0; i < m; i++) {
    const p = P[i], q = P[(i + 1) % m], dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz;
    if (!(L2 > 0)) continue;
    const t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
    const w = [p[0] + t * dx, p[1] + t * dz], d = Math.hypot(x - w[0], z - w[1]);
    if (!best || d < best.d) best = { w, d };
  }
  return best;
}

/** A bracket lamp's flame out from its wall (m), its clearance along the wall from an opening's casing
 *  or a tall piece, and from the wall's ends. */
export const BRACKET = Object.freeze({ out_m: 0.2, clear_m: 0.25, end_m: 0.3, step_m: 0.2, tall_m: 1.3 });
/**
 * T-4529 (the round-four review: "globes on stubs with no bracket"): the landmarks' plans spread their
 * bracket lamps over a room's floor as they do its pendants, so a bracket had no wall in reach. A lamp
 * of a `_bracket` kind farther than its arm from every wall goes to the nearest free stretch of one:
 * clear of the openings and of anything tall standing there. `slots` are the furnished pieces.
 */
export function lampsToWalls(plan, slots = plan.slots ?? []) {
  const rooms = new Map(plan.rooms.map((r) => [r.id, r])), taken = new Map();
  return (plan.lamps ?? []).map((l) => {
    const r = rooms.get(l.room);
    if (!r || l.on || !l.kind?.endsWith('_bracket')) return l;
    const near = nearestWall(r, l.at[0], l.at[2]);
    if (!near || near.d <= ROD.arm_max) return l;
    const P = r.polygon, xs = P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    const own = taken.get(r.id) ?? taken.set(r.id, []).get(r.id);
    let best = null;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (L < 2 * BRACKET.end_m) continue;
      const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-u[1] * xs, u[0] * xs];
      const along = (x, z) => (x - p[0]) * u[0] + (z - p[1]) * u[1], out = (x, z) => (x - p[0]) * n[0] + (z - p[1]) * n[1];
      const shut = [];
      for (const o of plan.portals ?? []) {
        if (!o.rooms?.includes(r.id) || o.edge.some((e) => Math.abs(out(...e)) > 0.05)) continue;
        const t = o.edge.map((e) => along(...e));
        shut.push([Math.min(...t) - BRACKET.clear_m, Math.max(...t) + BRACKET.clear_m]);
      }
      for (const s of slots) {
        if (s.room !== r.id || !((s.height_m ?? 0) > BRACKET.tall_m)) continue;
        const half = Math.max(...(s.footprint ?? [0.5])) / 2;
        if (out(...s.at) < half + BRACKET.out_m) shut.push([along(...s.at) - half - 0.1, along(...s.at) + half + 0.1]);
      }
      const t0 = Math.min(L - BRACKET.end_m, Math.max(BRACKET.end_m, along(l.at[0], l.at[2])));
      for (let k = 0; k * BRACKET.step_m < L; k++) for (const t of k ? [t0 - k * BRACKET.step_m, t0 + k * BRACKET.step_m] : [t0]) {
        if (t < BRACKET.end_m || t > L - BRACKET.end_m || shut.some(([a, b]) => t > a && t < b)) continue;
        const at = [p[0] + u[0] * t + n[0] * BRACKET.out_m, p[1] + u[1] * t + n[1] * BRACKET.out_m];
        const d = Math.hypot(at[0] - l.at[0], at[1] - l.at[2]) + (own.some((o) => Math.hypot(o[0] - at[0], o[1] - at[1]) < 1.2) ? 100 : 0);
        if (!best || d < best.d - 1e-6) best = { d, at };
      }
    }
    if (!best) return l;
    own.push(best.at);
    return { ...l, at: [Math.round(best.at[0] * 1000) / 1000, l.at[1], Math.round(best.at[1] * 1000) / 1000] };
  });
}

// T-4569: the drawn lamps. models.json lamp_bodies names, by lamp kind, a period-furniture piece (a GLB
// of the collection, fetched as the furniture's are) drawn in place of the fitting's rods and globe:
// the gasolier over a house's parlour, sitting and dining tables, the kerosene bracket lamp, the tin
// lantern. Its glass (the GLB's colour region `glass_alpha`, polish_regions.py) burns with the lamp,
// at the radiance the globe would show over `glass_r`; its metal is lit by the room as the fittings are.
// A body hangs (`hang: 'ceiling'`, a rod up from its top to the ceiling) or stands off its wall
// (`hang: 'wall'`, its back at -z on the wall nearest the lamp, its front to the room) or hangs from a
// hook in that wall (`hang: 'hook'`, a lantern by its bail); the flame
// (`anchor`, fractions of glb.size: x and z from its middle, y from its foot) where the bake burns it.

// T-4586: a body that stands (`hang: 'stand'`, its foot on the surface the furniture set its lamp on, `lamp.on`)
// serves only a lamp on a surface; the same kind set by a wall for want of one takes the kind's next body
// (a table lamp with no table is a bracket lamp on the wall).
/** A lamp's drawn body (a models.json lamp_bodies entry) in this room and year, or null. */
export function lampBodyOf(models, lamp, room, year) {
  for (const b of models?.lamp_bodies?.[lamp.kind] ?? []) {
    if (b.years && !(year >= b.years[0] && year <= b.years[1])) continue;
    if (b.rooms && !b.rooms.includes(room?.kind)) continue;
    if ((b.hang === 'stand') !== !!lamp.on) continue;   // T-4586
    if (!models.models?.[b.model]?.glb) continue;
    return b;
  }
  return null;
}

/** The model ids of a plan's lamp bodies, to fetch with its furniture. */
export function lampBodyModels(plan, models) {
  const rooms = new Map((plan.rooms ?? []).map((r) => [r.id, r])), out = new Set();
  for (const l of plan.lamps ?? []) {
    const b = lampBodyOf(models, l, rooms.get(l.room), plan.year);
    if (b) out.add(b.model);
  }
  return [...out];
}

/**
 * Where a body stands for this lamp, in the plan frame, or null (drawn with rods): { yaw, at (its foot's
 * middle), top, stem: [{ a, b, r }] }. A wall body needs its wall within reach of its flame.
 */
export function bodyPlace(plan, room, lamp, body, size) {
  const [x, y, z] = lamp.at, [ax, ay, az] = body.anchor.map((f, i) => f * size[i]);
  if (body.hang === 'wall') {
    const best = nearestWall(room, x, z), back = (body.back ?? -0.5) * size[2];
    if (!best || best.d < 1e-3 || best.d > az - back + BODY_REACH_M) return null;
    const nx = (x - best.w[0]) / best.d, nz = (z - best.w[1]) / best.d, yaw = Math.atan2(nx, nz);
    // its back on the wall, its axis through the lamp's own place along the wall
    const at = [best.w[0] - back * nx - ax * nz, y - ay, best.w[1] - back * nz + ax * nx];
    return { yaw, at, top: at[1] + size[1], stem: [] };
  }
  if (body.hang === 'stand') {
    // T-4586: its foot on the surface under its flame (STAND_FLAME_M under it, door.mjs), turned by its place
    // so a row of them does not stand alike
    const foot = y - STAND_FLAME_M, yaw = (Math.round((x * 7.3 + z * 3.1) * 4) % 4) * Math.PI / 2;
    return { yaw, at: [x, foot, z], top: foot + size[1], stem: [] };
  }
  if (body.hang === 'hook') {
    // hung by its bail from a hook driven into the wall nearest it, its front to the room; out in the
    // room (T-4529) from the joists over it, as below
    const best = nearestWall(room, x, z);
    if (best && best.d >= 1e-3 && best.d <= BODY_REACH_M + size[2]) {
      const nx = (x - best.w[0]) / best.d, nz = (z - best.w[1]) / best.d, yaw = Math.atan2(nx, nz);
      const at = [x - ax * nz - az * nx, y - ay, z + ax * nx - az * nz], top = at[1] + size[1], hook = top + 0.03;
      return { yaw, at, top, stem: [{ a: [best.w[0], hook, best.w[1]], b: [x, hook, z], r: ROD.r * 0.5 },
        { a: [x, top - 0.01, z], b: [x, hook, z], r: ROD.r * 0.5 }] };
    }
  }
  const yaw = 0, at = [x - ax, y - ay, z - az], top = at[1] + size[1];
  const lv = plan.levels[room.level] ?? { floor_m: 0, height_m: 3 };
  const ceil = (lv.floor_m ?? 0) - (room.sunk_m ?? 0) + (room.ceiling?.height_m ?? (lv.height_m ?? 3) - 0.3);
  const stem = ceil > top + 0.01 ? [{ a: [at[0], top - 0.01, at[2]], b: [at[0], ceil, at[2]], r: ROD.r * (body.hang === 'hook' ? 0.5 : 0.8) },
    { a: [at[0], ceil - 0.025, at[2]], b: [at[0], ceil, at[2]], r: ROD.canopy_r }] : [];
  return { yaw, at, top, stem };
}
/** How much farther than its own depth a wall body's wall may stand from its lamp (m). */
export const BODY_REACH_M = 0.15;

// The body's glass burns: instance colour is the lamp's glow (the metal is never tinted by it); the
// glass nearest the flame fullest, falling off over glow_falloff_m (a bracket lamp's oil font below
// its chimney), never under GLASS_NEAR_MIN of it.
export const GLASS_NEAR_MIN = 0.3;
/** A drawn body's glass (of its room's key radiance): burning at most `burn`, `warm` of the flame's colour; out, `out`. */
export const BODY_GLASS = { burn: 14, warm: 0.75, out: 3 };
function bodyGlass(body, size) {
  const glassHigh = (body.glass_alpha ?? 1) > 0.75;
  const anchor = body.anchor.map((f, i) => (f * size[i]).toFixed(4)).join(', ');
  const near = body.glow_falloff_m
    ? `max( ${GLASS_NEAR_MIN.toFixed(2)}, exp( -pow( distance( vIPLampLocal, vec3( ${anchor} ) ) / ${body.glow_falloff_m.toFixed(3)}, 2.0 ) ) )` : '1.0';
  return (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vIPLampLocal;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvIPLampLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec3 vIPLampLocal;\nvoid main() {')
      .replace('#include <color_fragment>', `float ipGlass = 0.0;
#ifdef USE_MAP
	ipGlass = ${glassHigh ? '' : '1.0 - '}smoothstep( 0.65, 0.85, sampledDiffuseColor.a );
#endif
	diffuseColor.a = opacity;`)
      .replace('#include <opaque_fragment>', `#if ( defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) ) && defined( USE_MAP )
	outgoingLight = mix( outgoingLight, vColor.rgb * ${near} * ( 0.6 + 0.5 * dot( sampledDiffuseColor.rgb, vec3( 0.3333 ) ) )
		* mix( ${GLOBE_SHADE.edge.toFixed(3)}, 1.0, pow( max( normalize( normal ).z, 0.0 ), ${GLOBE_SHADE.k.toFixed(3)} ) ), ipGlass );   // shaded round, as the globes are
#endif
	#include <opaque_fragment>`);
  };
}

/** The fitting's rods of one lamp, in the plan frame: [{ a: [x, y, z], b: [x, y, z], r }]. */
export function fittingOf(plan, room, lamp, mount, arms = null) {
  const [x, y, z] = lamp.at, g = globeRadius(room, lamp, mount);
  if (mount === 'hung') {
    const lv = plan.levels[room.level] ?? { floor_m: 0, height_m: 3 };
    const top = (lv.floor_m ?? 0) - (room.sunk_m ?? 0) + (room.ceiling?.height_m ?? (lv.height_m ?? 3) - 0.3);
    if (!(top > y + g)) return [];
    if (g > GLOBE_M.hung) {
      // Ceiling rose, stem, stepped gallery and lower finial. These share
      // the fittings' cylinder batch even when a hall has dozens of lights.
      const ring = (a, b, r) => ({ a: [x, a, z], b: [x, b, z], r });
      if (arms) {
        const rods = [ring(top - 0.055, top, 0.14), ring(top - 0.11, top - 0.055, 0.072),
          ring(y - 0.22, top - 0.11, 0.025), ring(y + 0.075, y + 0.12, 0.065),
          ring(y - 0.24, y - 0.16, 0.095), ring(y - 0.32, y - 0.24, 0.045)];
        for (const [u, , v] of arms) {
          // A swept arm, burner, saucer and narrow rim below the shade.
          const at = (t, h) => [x + t * (u - x), y + h, z + t * (v - z)];
          rods.push({ a: at(0, -0.19), b: at(0.63, -0.275), r: 0.019 },
            { a: at(0.6, -0.275), b: at(1, -0.21), r: 0.019 },
            { a: at(1, -0.22), b: at(1, -0.105), r: 0.034 },
            { a: at(1, -0.16), b: at(1, -0.138), r: 0.112 },
            { a: at(1, -0.138), b: at(1, -0.10), r: 0.077 });
        }
        return rods;
      }
      return [ring(top - 0.045, top, 0.14), ring(y + g, top - 0.045, 0.023),
        ring(y + 0.135, y + 0.18, 0.115), ring(y + 0.18, y + 0.235, 0.07),
        ring(y - 0.19, y - 0.145, 0.085), ring(y - 0.25, y - 0.19, 0.035)];
    }
    // the stem threads the shade's open lip; under its neck the gallery that seats it, the burner's
    // body and key, and a drop finial
    return [{ a: [x, y - g * 1.3, z], b: [x, top, z], r: ROD.r },
      { a: [x, top - 0.03, z], b: [x, top, z], r: ROD.canopy_r },
      { a: [x, y - g * 1.04, z], b: [x, y - g * 0.92, z], r: g * 0.5 },
      { a: [x, y - g * 1.3, z], b: [x, y - g * 1.04, z], r: ROD.r * 1.8 },
      { a: [x - g * 0.45, y - g * 1.18, z], b: [x + g * 0.45, y - g * 1.18, z], r: ROD.r * 0.7 },
      { a: [x, y - g * 1.55, z], b: [x, y - g * 1.3, z], r: ROD.r * 2.6 }];
  }
  if (mount === 'wall') {
    // the arm runs from the nearest wall to under the shade
    const best = nearestWall(room, x, z);
    const yArm = y - ROD.drop;
    const rods = [{ a: [x, yArm, z], b: [x, y - g * 0.92, z], r: ROD.r },
      { a: [x, y - g * 1.04, z], b: [x, y - g * 0.92, z], r: g * 0.5 }];
    if (best && best.d > 0.02 && best.d <= ROD.arm_max) rods.push({ a: [best.w[0], yArm, best.w[1]], b: [x, yArm, z], r: ROD.r });
    // T-4529: a lantern out in the room hangs by its bail from the joists; it stood on nothing
    else if (!best || best.d > ROD.arm_max) {
      const lv = plan.levels[room.level] ?? { floor_m: 0, height_m: 3 }, top = (lv.floor_m ?? 0) - (room.sunk_m ?? 0) + (room.ceiling?.height_m ?? (lv.height_m ?? 3) - 0.3);
      if (top > y + g) rods.push({ a: [x, y + g * 0.9, z], b: [x, top, z], r: ROD.r * 0.5 });
    }
    return rods;
  }
  // a stand lamp: its column under the chimney and its foot
  const base = y - g * 0.8 - ROD.column;
  const rods = [{ a: [x, base, z], b: [x, y - g * 0.8, z], r: ROD.r * 1.6 },
    { a: [x, base, z], b: [x, base + ROD.foot_h, z], r: ROD.foot_r }];
  // T-4586: a lamp with no surface to stand on (lamp.on) is set by a wall: it stands on a bracket out of it
  if (!lamp.on) {
    const best = nearestWall(room, x, z);
    if (best && best.d > 0.02 && best.d <= ROD.arm_max) rods.push({ a: [best.w[0], base - ROD.r, best.w[1]], b: [x, base - ROD.r, z], r: ROD.r });
  }
  return rods;
}

/**
 * A building's lamps on the page: lamps (light.mjs lampsOf, the bake's), plan, kit (the lamp
 * kit, for each kind's mount), metal (the page's material for the fittings' class).
 * Answers { meshes, count, show(rooms) -> draws made, glow(value, scale), dispose() }.
 */
export function lampFixturesOf(THREE, lamps, plan, kit, metal, renderOrder = 0, bodies = null) {
  const byId = new Map(plan.rooms.map((r, i) => [r.id, i]));
  const shown = lamps.filter((l) => {
    const mount = kit.lamps[l.kind]?.mount;
    return mount && mount !== 'hearth' && byId.has(l.room);
  });
  const globes = [], rods = [], drawn = new Map();   // drawn: model id -> { body, g, list: [{ lamp, room, place }] }
  const groups = plan.rooms.map(room => gasoliers(plan, room));
  for (const lamp of shown) {
    const mount = kit.lamps[lamp.kind].mount, room = byId.get(lamp.room);
    // T-4569: a drawn body where the lamp kit names one and its GLB came
    const body = bodies && !groups[room].has(lamp.id) ? lampBodyOf(bodies.models, lamp, plan.rooms[room], plan.year) : null;
    const g = body && bodies.of(body.model);
    const size = g && bodies.models.models[body.model].glb.size;
    const place = size && bodyPlace(plan, plan.rooms[room], lamp, body, size);
    if (place) {
      const d = drawn.get(body.model) ?? drawn.set(body.model, { body, g, size, list: [] }).get(body.model);
      d.list.push({ lamp, room, place });
      for (const rod of place.stem) rods.push({ ...rod, room, tint: body.metal ?? null });   // T-4586: its rod and hook in its own metal
      continue;
    }
    const arms = groups[room].has(lamp.id) ? branches(lamp.at) : null;
    const r = arms ? 0.13 : globeRadius(plan.rooms[room], lamp, mount);
    for (const at of arms ?? [lamp.at]) globes.push({ lamp, room, at, r, share: arms ? 1 / arms.length : 1 });
    for (const rod of fittingOf(plan, plan.rooms[room], lamp, mount, arms)) rods.push({ ...rod, room });
  }
  const glass = globes.some(g => g.r > GLOBE_M.hung) ? globes.map(g => glassOf(plan, g)) : null;
  const globeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, name: 'interior_lamp_globe' });
  // shaded round (GLOBE_SHADE): one flat colour over the whole sphere read as a grey disc (critic 3,
  // 2026-12-12); the glass is fullest where it faces the eye and thins toward its edge
  globeMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vIPGlobeN;\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
	vec3 ipGlobeN = normal;
	#ifdef USE_INSTANCING
		ipGlobeN = mat3( instanceMatrix ) * ipGlobeN;
	#endif
	vIPGlobeN = normalize( normalMatrix * ipGlobeN );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec3 vIPGlobeN;\nvoid main() {')
      .replace('#include <opaque_fragment>', `outgoingLight *= mix( ${GLOBE_SHADE.edge.toFixed(3)}, 1.0, pow( max( normalize( vIPGlobeN ).z, 0.0 ), ${GLOBE_SHADE.k.toFixed(3)} ) );
	#include <opaque_fragment>`);
    if (glass) shadeGlass(shader);
  };
  globeMat.customProgramCacheKey = () => glass ? 't4088-etched-globe' : 't4075-globe-shade-1';
  const rodMat = metal.clone();
  if (metal.interiorSurface) {   // as furniture-draw.mjs: clone() drops the library's patch
    rodMat.interiorSurface = metal.interiorSurface;
    rodMat.onBeforeCompile = metal.onBeforeCompile;
    rodMat.customProgramCacheKey = metal.customProgramCacheKey;
  }
  rodMat.name = 'interior_lamp_fitting';
  // Even a distant hall can show dozens of shades and hundreds of rods.
  // Give the slender arms an octagonal section and keep both batches shared.
  // a gas shade, not a ball (critics on PRs 3044, 3047 and 3049): a frosted tulip turned on its
  // axis, a narrow neck seated in its gallery, a full belly about the flame, a waist and an open
  // flared lip; one unit across the belly, as the sphere was, so its radiance keeps its area
  const globeShape = new THREE.LatheGeometry(SHADE_PROFILE.map(([r, h]) => new THREE.Vector2(r, h)), glass ? 12 : 14);
  globeMat.side = THREE.DoubleSide;
  const globeMesh = new THREE.InstancedMesh(globeShape, globeMat, Math.max(1, globes.length));
  const pane = glass && new THREE.InstancedBufferAttribute(new Float32Array(globes.length * 4), 4);
  if (pane) globeMesh.geometry.setAttribute('ipGlass', pane.setUsage(THREE.DynamicDrawUsage));
  const rodMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, glass ? 8 : 10), rodMat, Math.max(1, rods.length));
  for (const [mesh, name] of [[globeMesh, 'interior_lamps:globes'], [rodMesh, 'interior_lamps:fittings']]) {
    mesh.name = name; mesh.renderOrder = renderOrder; mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  // each instance's matrix, once; packed to the front by room at each show()
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const upY = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const globeM = new Float32Array(globes.length * 16), rodM = new Float32Array(rods.length * 16);
  globes.forEach((g, i) => {
    m4.compose(p.fromArray(g.at), q.identity(), s.setScalar(g.r));
    m4.toArray(globeM, i * 16);
  });
  rods.forEach((rod, i) => {
    dir.set(rod.b[0] - rod.a[0], rod.b[1] - rod.a[1], rod.b[2] - rod.a[2]);
    const len = Math.max(1e-3, dir.length());
    q.setFromUnitVectors(upY, dir.normalize());
    m4.compose(p.set((rod.a[0] + rod.b[0]) / 2, (rod.a[1] + rod.b[1]) / 2, (rod.a[2] + rod.b[2]) / 2), q, s.set(rod.r, len, rod.r));
    m4.toArray(rodM, i * 16);
  });
  const glow = new Float32Array(globes.length * 3).fill(GLASS_OUT * 0.05);
  // T-4586: a drawn body's rod, canopy and hook in the body's metal (lamp_bodies `metal`, over the fittings' class)
  const rodTint = rods.some((r) => r.tint) ? Float32Array.from(rods.flatMap((r) => r.tint ?? [1, 1, 1])) : null;
  function pack(mesh, list, mats, rooms, colours = null) {
    const im = mesh.instanceMatrix.array;
    const ic = colours ? mesh.instanceColor?.array : null;
    let n = 0;
    for (let j = 0; j < list.length; j++) {
      if (rooms && !rooms.has(list[j].room)) continue;
      im.set(mats.subarray(j * 16, j * 16 + 16), n * 16);
      if (pane && mesh === globeMesh) pane.array.set(glass[j], n * 4);
      if (ic) ic.set(colours.subarray(j * 3, j * 3 + 3), n * 3);
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (pane && mesh === globeMesh) pane.needsUpdate = true;
    if (ic) mesh.instanceColor.needsUpdate = true;
    return n;
  }
  const c0 = new THREE.Color();
  for (let i = 0; i < globes.length; i++) globeMesh.setColorAt(i, c0.setRGB(glow[i * 3], glow[i * 3 + 1], glow[i * 3 + 2]));
  if (rodTint) for (let i = 0; i < rods.length; i++) rodMesh.setColorAt(i, c0.setRGB(rodTint[i * 3], rodTint[i * 3 + 1], rodTint[i * 3 + 2]));
  // T-4569: the drawn bodies, one instanced draw a model, their glass glowing by instance colour
  const bodyDraws = [...drawn.values()].map(({ body, g, size, list }) => {
    const mat = g.material.clone();
    const patch = bodyGlass(body, size), key = `t4569-lamp-glass:${body.model}`;
    mat.name = `interior_lamp_body:${body.model}`;
    mat.interiorSurface = { key, patch };   // lit.mjs's lit copy runs it first, as it runs a surfaced class's
    mat.onBeforeCompile = patch;
    mat.customProgramCacheKey = () => key;
    const mesh = new THREE.InstancedMesh(g.geometry, mat, list.length);
    mesh.name = `interior_lamps:body:${body.model}`; mesh.renderOrder = renderOrder; mesh.frustumCulled = false;
    mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const mats = new Float32Array(list.length * 16), up = new THREE.Vector3(0, 1, 0);
    list.forEach((it, i) => {
      m4.compose(p.fromArray(it.place.at), q.setFromAxisAngle(up, it.place.yaw), s.setScalar(1));
      m4.toArray(mats, i * 16);
    });
    const r = body.glass_r, share = 1 / (body.globes ?? 1);
    const items = list.map((it) => ({ lamp: it.lamp, room: it.room, r, share }));
    const colours = new Float32Array(list.length * 3).fill(GLASS_OUT * 0.05);
    for (let i = 0; i < list.length; i++) mesh.setColorAt(i, c0.setRGB(colours[i * 3], colours[i * 3 + 1], colours[i * 3 + 2]));
    return { mesh, mats, items, colours, material: mat };
  });
  let lastRooms = null;
  const out = {
    meshes: [...(globes.length ? [globeMesh] : []), ...(globes.length || rods.length ? [rodMesh] : []), ...bodyDraws.map((d) => d.mesh)],
    count: shown.length,
    /** The lamps of the rooms in view (null: all): the draws made, 0 to 2 and one a drawn body's model. */
    show(rooms = null) {
      lastRooms = rooms;
      let n = 0;
      if (globes.length) n += pack(globeMesh, globes, globeM, rooms, glow) > 0 ? 1 : 0;
      if (rods.length) n += pack(rodMesh, rods, rodM, rooms, rodTint) > 0 ? 1 : 0;
      for (const d of bodyDraws) n += pack(d.mesh, d.items, d.mats, rooms, d.colours) > 0 ? 1 : 0;
      return n;
    },
    /**
     * The globes for the hour: value is light.mjs compose()'s ({ lit, meter } per room), scale the
     * lamps' scale (light.mjs lampScale). A burning lamp's globe at its candela over its projected
     * area; one out, frosted glass in its room's light.
     */
    glow(value, scale) {
      const burn = (list, into, body = false) => list.forEach((g, i) => {
        const on = !!value?.lit?.[g.room];
        const key = value?.meter?.[g.room]?.key ?? 0;
        // T-4586: a body's glass is modelled, so it keeps its roundness and its flame's colour: burning, no
        // brighter than BODY_GLASS.burn of its room's key (the globe's radiance clipped it to a flat white
        // disc), its colour BODY_GLASS.warm of the way from white to the flame's; out, paler than a globe
        const full = (g.lamp.candela * g.share * scale) / (Math.PI * g.r * g.r);
        const top = Math.max(...g.lamp.rgb), cap = body && on ? Math.min(full * top, BODY_GLASS.burn * key) : 0;
        for (let c = 0; c < 3; c++) {
          into[i * 3 + c] = !on ? (body ? BODY_GLASS.out : GLASS_OUT) * key
            : body ? cap * (1 - BODY_GLASS.warm + BODY_GLASS.warm * g.lamp.rgb[c] / top) : full * g.lamp.rgb[c];
        }
      });
      burn(globes, glow);
      if (globes.length) pack(globeMesh, globes, globeM, lastRooms, glow);
      for (const d of bodyDraws) { burn(d.items, d.colours, true); pack(d.mesh, d.items, d.mats, lastRooms, d.colours); }
    },
    /** What a globe (or a drawn body's glass) shows now (linear rgb), by lamp id: for the tests and the sign-off. */
    glowOf(id) {
      const i = globes.findIndex((g) => g.lamp.id === id);
      if (i >= 0) return [...glow.subarray(i * 3, i * 3 + 3)];
      for (const d of bodyDraws) {
        const j = d.items.findIndex((g) => g.lamp.id === id);
        if (j >= 0) return [...d.colours.subarray(j * 3, j * 3 + 3)];
      }
      return null;
    },
    /** The drawn bodies: { model id: lamps drawn by it }. */
    get bodies() { return Object.fromEntries(bodyDraws.map((d) => [d.mesh.name.split(':').pop(), d.items.length])); },
    dispose() {
      globeMesh.geometry.dispose(); rodMesh.geometry.dispose();
      globeMat.dispose(); rodMat.dispose();
      for (const d of bodyDraws) d.material.dispose();   // the geometry is the model kit's, shared
    },
  };
  out.show(null);
  return out;
}
