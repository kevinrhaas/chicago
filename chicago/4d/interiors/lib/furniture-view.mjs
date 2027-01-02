// T-4912: the rooms and their contents have already been chosen by the portal
// walk. Fit the detailed furniture in those rooms to the actual camera, sharing
// the frame's allowance across both buildings held at a doorway.
// tools/memory_ceilings.json, interiors.tiers. Light uses the procedural kit.
const FULL = 500000;

function trianglesOf(g) {
  return (g.index?.count ?? g.attributes.position.count) / 3;
}

// Count visible room ranges, not the storage reserved for the entire building.
// Count non-batched meshes conservatively even if Three may later cull them.
function roomCost(group) {
  let triangles = 0;
  const range = {};
  group.traverseVisible(o => {
    if (!o.isMesh) return;
    if (o.isBatchedMesh && o.userData.interior?.levels) {
      for (const { instance } of o.userData.interior.levels) {
        if (o.getVisibleAt(instance)) triangles += o.getGeometryRangeAt(o.getGeometryIdAt(instance), range).count / 3;
      }
    } else {
      triangles += trianglesOf(o.geometry) * (o.isInstancedMesh ? o.count : 1);
    }
  });
  return triangles;
}

// Each level needs its own instance buffers. Its geometry and lit material
// still belong to the kit and the room respectively.
function sibling(THREE, source, level) {
  const mesh = new THREE.InstancedMesh(level.geometry, source.material, source.instanceMatrix.count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * source.instanceMatrix.count), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.name = source.name;
  mesh.userData.furniture = source.userData.furniture;
  mesh.renderOrder = source.renderOrder;
  mesh.receiveShadow = source.receiveShadow;
  mesh.frustumCulled = false;
  source.parent.add(mesh);
  return mesh;
}

/** Keep the ordinary room packs intact for inspection, for cameras without
 * a single perspective (XR), and to make a turn in place reversible. */
export function furnitureDetail(THREE, meshes, kit) {
  const packs = [];
  for (const source of meshes) {
    const u = source.userData.furniture;
    if (!u.generated) continue;
    const levels = [{ geometry: source.geometry, triangles: trianglesOf(source.geometry) }, ...kit.detailOf(u.model)];
    if (!source.geometry.boundingBox) source.geometry.computeBoundingBox();
    packs.push({ source, levels, counts: new Uint32Array(levels.length), copies: [], items: [] });
  }
  if (!packs.length) return null;
  const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
  function update(repacked) {
    for (const pack of packs) {
      const { source, items } = pack;
      pack.enabled = source.visible;
      for (const m of pack.copies) if (m) m.visible = false;
      if (!repacked) continue;
      for (let i = 0; i < source.count; i++) {
        const item = items[i] ??= { pack, box: new THREE.Box3(), center: new THREE.Vector3() };
        matrix.fromArray(source.instanceMatrix.array, 16 * i);
        item.box.copy(source.geometry.boundingBox).applyMatrix4(matrix).expandByScalar(0.025);
        item.box.getCenter(item.center);
        item.radius = item.box.getSize(size).length() / 2;
        item.last = -1;
      }
    }
  }
  update(true);
  return {
    packs, update,
    dispose() {
      for (const pack of packs) for (const m of pack.copies) if (m) {
        m.removeFromParent();
        m.dispose();
      }
    },
  };
}

function drawPack(THREE, pack) {
  const { source, items, counts, levels, copies } = pack;
  // No change in a stationary view means no new matrix or colour uploads.
  let changed = false;
  for (let i = 0; i < source.count; i++) {
    const item = items[i];
    if (item.last !== item.level) changed = true;
    item.last = item.level;
  }
  if (counts[0] === source.count) {
    source.visible = true;
    return;
  }
  for (let l = 0; l < levels.length; l++) {
    if (!counts[l]) continue;
    const m = copies[l] ??= sibling(THREE, source, levels[l]);
    m.material = source.material;
    m.visible = true;
    if (!changed) continue;
    let n = 0;
    for (let i = 0; i < source.count; i++) {
      if (items[i].level !== l) continue;
      const a = source.instanceMatrix.array, c = source.instanceColor.array;
      m.instanceMatrix.array.set(a.subarray(i * 16, i * 16 + 16), n * 16);
      m.instanceColor.array.set(c.subarray(i * 3, i * 3 + 3), n * 3);
      n++;
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
}

/** Return the number of additional draws used to split models between levels. */
export function fitLandmarkView(THREE, camera, entries, spareDraws, triangleLimit = FULL) {
  const active = [];
  for (const entry of entries) {
    const detail = entry.furniture?.detail;
    if (!detail) continue;
    for (const pack of detail.packs) {
      pack.source.visible = pack.enabled;
      for (const m of pack.copies) if (m) m.visible = false;
    }
    if (entry.group.visible) active.push(entry);
  }
  if (!camera?.isPerspectiveCamera || camera.isArrayCamera || !active.length) return 0;

  camera.updateWorldMatrix(true, false);
  const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const matrix = new THREE.Matrix4(), frustum = new THREE.Frustum(), eye = new THREE.Vector3();
  const visible = [], packs = [];
  let budget = triangleLimit, full = 0;
  for (const { group, furniture } of active) {
    group.updateWorldMatrix(true, false);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(vp, group.matrixWorld), camera.coordinateSystem, camera.reversedDepth);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(matrix.copy(group.matrixWorld).invert());
    for (const pack of furniture.detail.packs) {
      if (!pack.enabled) continue;
      const { source, items, levels, counts } = pack;
      source.visible = false;
      counts.fill(0);
      packs.push(pack);
      for (let i = 0; i < source.count; i++) {
        const item = items[i];
        item.level = -1;
        if (!frustum.intersectsBox(item.box)) continue;
        item.importance = item.radius / (0.1 + eye.distanceTo(item.center));
        visible.push(item);
        full += levels[0].triangles;
      }
    }
  }
  for (const { group } of entries) budget -= roomCost(group);

  let extra = 0;
  if (full <= budget) {
    for (const item of visible) {
      item.level = 0;
      item.pack.counts[0]++;
    }
  } else {
    // Give every visible piece a silhouette first. Spend the remainder on
    // successively finer levels in order of apparent size and cost. A small
    // preference for retaining detail reduces churn during a slow pan.
    const upgrades = [];
    for (const item of visible) {
      const { levels, counts } = item.pack;
      item.level = levels.length - 1;
      counts[item.level]++;
      budget -= levels[item.level].triangles;
      for (let l = item.level - 1; l >= 0; l--) {
        const held = item.last >= 0 && item.last <= l;
        const score = item.importance * (held ? 1.12 : 1) / Math.sqrt(1 + levels[l].triangles / 1000);
        upgrades.push({ item, l, score });
      }
    }
    upgrades.sort((a, b) => b.score - a.score);
    for (const { item, l } of upgrades) {
      if (item.level !== l + 1) continue;
      const { levels, counts } = item.pack;
      const cost = levels[l].triangles - levels[l + 1].triangles;
      const delta = Number(counts[l] === 0) - Number(counts[l + 1] === 1);
      if (cost > budget || extra + delta > spareDraws) continue;
      budget -= cost;
      extra += delta;
      counts[l + 1]--;
      counts[l]++;
      item.level = l;
    }
  }
  for (const pack of packs) drawPack(THREE, pack);
  return extra;
}
