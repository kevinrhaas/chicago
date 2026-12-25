// SPDX-License-Identifier: GPL-3.0-or-later
// T-4380. Build house fronts near a walker beyond the permanent detail rings.
// Each lot stays in the town's collision and picking index. Only its facing
// is temporary. The fences, paths and planting already belong to lots-1871.
import { Group } from 'three';
import { buildFronts, levelFronts, outlyingHouse } from './city-fronts.js';

const CELL = 25; // divides a front batch's 100 m cell
const LIMITS = {
  light: { reach: 48, houses: 24 },
  balanced: { reach: 64, houses: 42 },
  full: { reach: 80, houses: 64 },
};

export function neighbourhoodFronts({ group, collisions, collisionCellM, rings, detail, value, fronts, materials, rooms }) {
  const layer = new Group();
  layer.name = 'context:1871:neighbourhood';
  group.add(layer);
  const active = new Map();
  const census = { houses: 0, triangles: 0, pending: 0 };
  let queue = [], lastE = Infinity, lastN = Infinity, tier;
  const radius = rings.radius_m?.[detail] ?? 200;

  function remove(key, batch) {
    for (const mesh of batch.meshes) {
      layer.remove(mesh);
      mesh.geometry.dispose();
    }
    census.houses -= batch.census.houses;
    active.delete(key);
  }

  function clear() {
    for (const [key, batch] of active) remove(key, batch);
    queue.length = 0;
    census.pending = census.triangles = 0;
    lastE = Infinity;
  }

  function plan(e, n, level) {
    lastE = e; lastN = n; tier = level;
    const { reach, houses } = LIMITS[level];
    const grid = new Map();
    // Only read a row in the bucket containing its centre. A building
    // straddling a bucket edge is in the collision index more than once.
    const bucket = x => Math.floor(x / collisionCellM);
    const margin = reach + CELL;
    for (let i = bucket(e - margin); i <= bucket(e + margin); i++) {
      for (let j = bucket(n - margin); j <= bucket(n + margin); j++) {
        for (const r of collisions.get(i + ',' + j) ?? []) {
          if (bucket(r.e) !== i || bucket(r.n) !== j) continue;
          const x = Math.floor(r.e / CELL), y = Math.floor(r.n / CELL);
          const key = x + ',' + y;
          const distance = Math.hypot((x + .5) * CELL - e, (y + .5) * CELL - n);
          const priority = distance - (active.has(key) ? 8 : 0);
          if (priority > reach || !outlyingHouse(r, rings, radius, value)) continue;
          if (!grid.has(key)) grid.set(key, { key, priority, rows: [] });
          grid.get(key).rows.push(r);
        }
      }
    }
    queue = [];
    const wanted = new Set();
    let count = 0;
    for (const cell of [...grid.values()].sort((a,b) => a.priority - b.priority)) {
      if (count + cell.rows.length > houses) continue;
      count += cell.rows.length;
      wanted.add(cell.key);
      if (!active.has(cell.key)) queue.push(cell);
    }
    for (const [key, batch] of active) if (!wanted.has(key)) remove(key, batch);
  }

  function update(camera, level, frustum) {
    const { x:e, y, z } = camera.position;
    const n = -z;
    if (y > 55) {
      if (Number.isFinite(lastE)) clear();
    } else {
      if (tier !== level || Math.hypot(lastE-e, lastN-n) >= 6) plan(e, n, level);
      // At most one small cell per frame, nearest first, including on teleport.
      const cell = queue.shift();
      if (cell) {
        const batch = buildFronts({ rows:cell.rows, rings, detail:level, value, fronts, materials, rooms, localHouses:true });
        for (const mesh of batch.meshes) {
          // The fire keeps a lifetime index of fixed meshes. These batches
          // are instead evicted when the historic fire takes over.
          mesh.userData.contextTier = 'neighbourhood';
          mesh.visible = true;
          layer.add(mesh);
        }
        census.houses += batch.census.houses;
        active.set(cell.key, batch);
      }
    }
    census.pending = queue.length;
    let triangles = 0, draws = 0;
    census.triangles = 0;
    levelFronts([...active.values()].flatMap(batch => batch.cells), camera, level);
    for (const batch of active.values()) {
      for (const mesh of batch.meshes) census.triangles += mesh.userData.triangles;
    }
    for (const mesh of layer.children) if (frustum.intersectsObject(mesh)) {
      triangles += mesh.userData.triangles;
      draws++;
    }
    return { triangles, draws };
  }
  return { update, clear, census, dispose() { clear(); layer.removeFromParent(); } };
}
