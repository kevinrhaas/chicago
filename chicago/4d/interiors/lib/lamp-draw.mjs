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
    let best = null;
    const P = room.polygon, m = P.length;
    for (let i = 0; i < m; i++) {
      const p = P[i], q = P[(i + 1) % m], dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz;
      if (!(L2 > 0)) continue;
      const t = Math.min(1, Math.max(0, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
      const w = [p[0] + t * dx, p[1] + t * dz], d = Math.hypot(x - w[0], z - w[1]);
      if (!best || d < best.d) best = { w, d };
    }
    const yArm = y - ROD.drop;
    const rods = [{ a: [x, yArm, z], b: [x, y - g * 0.92, z], r: ROD.r },
      { a: [x, y - g * 1.04, z], b: [x, y - g * 0.92, z], r: g * 0.5 }];
    if (best && best.d > 0.02 && best.d <= ROD.arm_max) rods.push({ a: [best.w[0], yArm, best.w[1]], b: [x, yArm, z], r: ROD.r });
    return rods;
  }
  // a stand lamp: its column under the chimney and its foot
  const base = y - g * 0.8 - ROD.column;
  return [{ a: [x, base, z], b: [x, y - g * 0.8, z], r: ROD.r * 1.6 },
    { a: [x, base, z], b: [x, base + ROD.foot_h, z], r: ROD.foot_r }];
}

/**
 * A building's lamps on the page: lamps (light.mjs lampsOf, the bake's), plan, kit (the lamp
 * kit, for each kind's mount), metal (the page's material for the fittings' class).
 * Answers { meshes, count, show(rooms) -> draws made, glow(value, scale), dispose() }.
 */
export function lampFixturesOf(THREE, lamps, plan, kit, metal, renderOrder = 0) {
  const byId = new Map(plan.rooms.map((r, i) => [r.id, i]));
  const shown = lamps.filter((l) => {
    const mount = kit.lamps[l.kind]?.mount;
    return mount && mount !== 'hearth' && byId.has(l.room);
  });
  const globes = [], rods = [];
  const groups = plan.rooms.map(room => gasoliers(plan, room));
  for (const lamp of shown) {
    const mount = kit.lamps[lamp.kind].mount, room = byId.get(lamp.room);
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
  let lastRooms = null;
  const out = {
    meshes: globes.length ? [globeMesh, rodMesh] : [],
    count: shown.length,
    /** The lamps of the rooms in view (null: all): the draws made, 0 to 2. */
    show(rooms = null) {
      lastRooms = rooms;
      if (!globes.length) return 0;
      const a = pack(globeMesh, globes, globeM, rooms, glow);
      const b = pack(rodMesh, rods, rodM, rooms);
      return (a > 0 ? 1 : 0) + (b > 0 ? 1 : 0);
    },
    /**
     * The globes for the hour: value is light.mjs compose()'s ({ lit, meter } per room), scale the
     * lamps' scale (light.mjs lampScale). A burning lamp's globe at its candela over its projected
     * area; one out, frosted glass in its room's light.
     */
    glow(value, scale) {
      globes.forEach((g, i) => {
        const on = !!value?.lit?.[g.room];
        const key = value?.meter?.[g.room]?.key ?? 0;
        for (let c = 0; c < 3; c++) {
          glow[i * 3 + c] = on ? (g.lamp.candela * g.share * g.lamp.rgb[c] * scale) / (Math.PI * g.r * g.r) : GLASS_OUT * key;
        }
      });
      if (globes.length) pack(globeMesh, globes, globeM, lastRooms, glow);
    },
    /** What a globe shows now (linear rgb), by lamp id: for the tests and the sign-off. */
    glowOf(id) {
      const i = globes.findIndex((g) => g.lamp.id === id);
      return i < 0 ? null : [...glow.subarray(i * 3, i * 3 + 3)];
    },
    dispose() {
      globeMesh.geometry.dispose(); rodMesh.geometry.dispose();
      globeMat.dispose(); rodMat.dispose();
    },
  };
  out.show(null);
  return out;
}
