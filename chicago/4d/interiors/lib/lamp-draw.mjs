// T-4075: the lamps seen. light.mjs lampsOf puts every lamp of a plan where it burns and the bake
// lights the rooms by them; until now nothing was drawn there, so a lit room had light and no
// lamp (the critic, Dec 11: "lamps not burning / not visible"). Each lamp is drawn here as its
// globe or chimney (a sphere about the flame) on its fitting (rods: a stand's column and foot, a
// bracket's arm from the wall, a pendant's rod from the ceiling), a hearth's fire excepted.
//
// The fittings are the room's cast iron (the page's material for the class, lit by the rooms'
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
/** Frosted glass by the room's light when the lamp is out (of the room's key radiance). */
export const GLASS_OUT = 0.8;

/** The fitting's rods of one lamp, in the plan frame: [{ a: [x, y, z], b: [x, y, z], r }]. */
export function fittingOf(plan, room, lamp, mount) {
  const [x, y, z] = lamp.at, g = GLOBE_M[mount] ?? GLOBE_M.stand;
  if (mount === 'hung') {
    const lv = plan.levels[room.level] ?? { floor_m: 0, height_m: 3 };
    const top = (lv.floor_m ?? 0) - (room.sunk_m ?? 0) + (room.ceiling?.height_m ?? (lv.height_m ?? 3) - 0.3);
    if (!(top > y + g)) return [];
    return [{ a: [x, y + g * 0.8, z], b: [x, top, z], r: ROD.r },
      { a: [x, top - 0.03, z], b: [x, top, z], r: ROD.canopy_r }];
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
    const rods = [{ a: [x, yArm, z], b: [x, y - g * 0.8, z], r: ROD.r }];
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
  const globes = shown.map((l) => {
    const mount = kit.lamps[l.kind].mount;
    return { lamp: l, room: byId.get(l.room), r: GLOBE_M[mount] ?? GLOBE_M.stand,
      rods: fittingOf(plan, plan.rooms[byId.get(l.room)], l, mount) };
  });
  const rods = globes.flatMap((g) => g.rods.map((rod) => ({ ...rod, room: g.room })));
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
  };
  globeMat.customProgramCacheKey = () => 't4075-globe-shade-1';
  const rodMat = metal.clone();
  if (metal.interiorSurface) {   // as furniture-draw.mjs: clone() drops the library's patch
    rodMat.interiorSurface = metal.interiorSurface;
    rodMat.onBeforeCompile = metal.onBeforeCompile;
    rodMat.customProgramCacheKey = metal.customProgramCacheKey;
  }
  rodMat.name = 'interior_lamp_fitting';
  const globeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), globeMat, Math.max(1, globes.length));
  const rodMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), rodMat, Math.max(1, rods.length));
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
    m4.compose(p.fromArray(g.lamp.at), q.identity(), s.setScalar(g.r));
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
      if (ic) ic.set(colours.subarray(j * 3, j * 3 + 3), n * 3);
      n++;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (ic) mesh.instanceColor.needsUpdate = true;
    return n;
  }
  const c0 = new THREE.Color();
  for (let i = 0; i < globes.length; i++) globeMesh.setColorAt(i, c0.setRGB(glow[i * 3], glow[i * 3 + 1], glow[i * 3 + 2]));
  let lastRooms = null;
  const out = {
    meshes: globes.length ? [globeMesh, rodMesh] : [],
    count: globes.length,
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
          glow[i * 3 + c] = on ? (g.lamp.candela * g.lamp.rgb[c] * scale) / (Math.PI * g.r * g.r) : GLASS_OUT * key;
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
