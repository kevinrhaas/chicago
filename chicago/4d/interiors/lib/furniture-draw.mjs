// T-4116: an installed interior's furniture and dressing on the page, drawn from the shared
// model kit (models.mjs, interiors/furniture/models.json).
//
// The kit's models are built once a page, a model at a time as a building first needs it, into
// shared BufferGeometries (one a model and class, every role's colour in its vertex colours) that
// no building owns: a building's release leaves them (userData.sharedKit). A building draws each
// (model, class) its rooms hold as ONE THREE.InstancedMesh: true GPU instancing, a draw on any
// GL, whatever the count. Its instances carry their matrices (the plan's frame: the building's
// group is that frame) and their kind's tint (instanceColor). Each view (cells.mjs visibleRooms)
// the instances of the rooms in view are packed to the front and the rest left undrawn
// (`count`), and a draw with none in view is hidden; past the draws the rooms leave under the
// interior's ceiling (models.mjs DRAWS_INSIDE, T-4056's phone), the draws that look smallest from
// the eye are left out first (models.mjs drawsInView).
//
// three is handed in, as batched.mjs takes it. The materials are the rooms' own classes by name
// (the page's materialFor), copied once a class with vertex colours on, so a texture bound to a
// class is the furniture's too.

import { buildModel, drawsInView, DRAWS_INSIDE, DRAWS_INSIDE_BY_TIER, drawsInsideFor, CONTACT } from './models.mjs';

export { DRAWS_INSIDE, DRAWS_INSIDE_BY_TIER, drawsInsideFor };

/** The page's model kit: shared geometry, built on demand. */
export function createModelKit(THREE, kit) {
  const geos = new Map();   // model id -> Map cls -> BufferGeometry
  let bytes = 0, triangles = 0;
  function geometryOf(id, cls) {
    if (!geos.has(id)) {
      const m = buildModel(kit, id), out = new Map();
      for (const p of m.parts) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
        g.setAttribute('color', new THREE.BufferAttribute(p.color, 3));
        g.setIndex(new THREE.BufferAttribute(p.index, 1));
        g.computeBoundingSphere();
        g.name = `interior_model:${id}:${p.cls}`;
        g.userData.sharedKit = true;
        out.set(p.cls, g);
      }
      bytes += m.bytes; triangles += m.triangles;
      geos.set(id, out);
    }
    return geos.get(id).get(cls) ?? null;
  }
  return {
    kit, geometryOf,
    /** What the models built so far hold (CPU; the GPU holds as much again once drawn). */
    get bytes() { return bytes; },
    get models() { return geos.size; },
    get triangles() { return triangles; },
    dispose() { for (const m of geos.values()) for (const g of m.values()) g.dispose(); geos.clear(); bytes = 0; triangles = 0; },
  };
}

/**
 * A building's furniture: one InstancedMesh a draw of `inst` (models.mjs instancesOf, the job's
 * `furniture`), every instance packed and drawn until the first show(). `materialFor(cls)` is the
 * page's material for a class. Answers { meshes, contact, show(rooms, eye, allowance) -> draws made,
 * dropped (the draws left out at the last show), dispose() }.
 */
export function furnitureOf(THREE, modelKit, inst, materialFor, renderOrder = 0) {
  const own = new Map();
  const materialOf = (cls) => {
    if (!own.has(cls)) {
      const base = materialFor(cls), m = base.clone();
      // T-4075: clone() keeps neither the library's patch nor its program key (surfaces.mjs apply
      // sets the class's colour white and draws its albedo in that patch): without them a surfaced
      // class's furniture drew white, and lit.mjs, which chains `interiorSurface`, saw none
      if (base.interiorSurface) {
        m.interiorSurface = base.interiorSurface;
        m.onBeforeCompile = base.onBeforeCompile;
        m.customProgramCacheKey = base.customProgramCacheKey;
      }
      m.vertexColors = true;
      m.name = `${m.name || cls}_furniture`;
      own.set(cls, m);
    }
    return own.get(cls);
  };
  const colour = new THREE.Color();
  const meshes = inst.draws.map((d, k) => {
    const geo = modelKit.geometryOf(d.model, d.cls);
    const n = d.instances.length;
    const mesh = new THREE.InstancedMesh(geo, materialOf(d.cls), n);
    mesh.name = `interior_furniture:${d.model}:${d.cls}`;
    mesh.renderOrder = renderOrder;
    mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.frustumCulled = false;   // the rooms' portals cull it (cells.mjs); its bounds move as the view packs it
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let j = 0; j < n; j++) {
      const t = d.tints.subarray(j * 3, j * 3 + 3);
      mesh.setColorAt(j, colour.setRGB(t[0], t[1], t[2]));
    }
    mesh.userData.furniture = { draw: k, model: d.model, cls: d.cls, shown: null };
    pack(mesh, d, null);
    return mesh;
  });
  // the instances of the rooms in `rooms` (null: all) to the front, matrix and tint alike
  function pack(mesh, d, rooms) {
    const im = mesh.instanceMatrix.array, ic = mesh.instanceColor?.array;
    let n = 0;
    for (let j = 0; j < d.instances.length; j++) {
      const i = d.instances[j];
      if (rooms && !rooms.has(inst.instances.room[i])) continue;
      im.set(inst.instances.matrix.subarray(i * 16, i * 16 + 16), n * 16);
      if (ic) ic.set(d.tints.subarray(j * 3, j * 3 + 3), n * 3);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return n;
  }
  // T-4075: the soft patches under what stands on the floor (models.mjs CONTACT): one draw of a
  // flat square whose darkness falls off to its rim, laid over the boards and any rug
  const contact = contactOf(THREE, inst.contact, renderOrder);
  let lastRooms = null, dropped = [];
  return {
    meshes,
    /** T-4075: the patches' one InstancedMesh (null with nothing on the floor), drawn with the rest. */
    contact: contact?.mesh ?? null,
    get dropped() { return dropped; },
    /** Draw the rooms in `rooms` (a Set of plan.rooms indices) seen from `eye` ([x, y, z], plan frame) within `allowance` draws. */
    show(rooms, eye = null, allowance = Infinity, focus = null) {
      const key = [...rooms].sort((a, b) => a - b).join(',');
      // the patches take one of the draws allowed, while any lies in a room in view
      const patches = contact ? (key !== lastRooms ? contact.pack(rooms) : contact.mesh.count) : 0;
      const pick = drawsInView(inst, rooms, eye, allowance - (patches > 0 ? 1 : 0), focus);
      const on = new Set(pick.show);
      dropped = pick.dropped;
      for (const mesh of meshes) {
        const u = mesh.userData.furniture;
        if (key !== lastRooms) u.shown = pack(mesh, inst.draws[u.draw], rooms);
        mesh.visible = on.has(u.draw) && u.shown > 0;
      }
      if (contact) contact.mesh.visible = patches > 0;
      lastRooms = key;
      return on.size + (patches > 0 ? 1 : 0);
    },
    dispose() {
      for (const mesh of meshes) mesh.dispose();   // its instance buffers; the geometry is the kit's
      for (const m of own.values()) m.dispose();
      own.clear();
      contact?.dispose();
    },
  };
}

/** T-4075: the side of CONTACT's darkness map, in texels. */
export const CONTACT_MAP = 32;
/** A patch's darkness at (s, t) across its square, 0..1 each way: CONTACT.strength over the
 *  piece's own footprint, falling smoothly to nothing at the rim. */
export function contactAlpha(s, t) {
  const fx = CONTACT.grow_m, r = Math.max(Math.abs(2 * s - 1), Math.abs(2 * t - 1));
  const k = Math.min(1, Math.max(0, (1 - r) / (2 * fx)));   // 0 at the rim, 1 a reach in
  return CONTACT.strength * k * k * (3 - 2 * k);
}
function contactOf(THREE, c, renderOrder) {
  const n = c ? c.room.length : 0;
  if (!n) return null;
  const size = CONTACT_MAP, data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const a = Math.round(255 * contactAlpha((i + 0.5) / size, (j + 0.5) / size)), o = (j * size + i) * 4;
    data[o] = data[o + 1] = data[o + 2] = a; data[o + 3] = 255;
  }
  const map = new THREE.DataTexture(data, size, size);
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: map, transparent: true, depthWrite: false });
  material.name = 'interior_contact';
  const mesh = new THREE.InstancedMesh(geo, material, n);
  mesh.name = 'interior_contact';
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function pack(rooms) {
    const im = mesh.instanceMatrix.array;
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (rooms && !rooms.has(c.room[i])) continue;
      im.set(c.matrix.subarray(i * 16, i * 16 + 16), k * 16);
      k++;
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    return k;
  }
  pack(null);
  return { mesh, pack, dispose() { mesh.dispose(); geo.dispose(); material.dispose(); map.dispose(); } };
}
