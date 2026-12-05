import { Box3, Quaternion, Vector3 } from 'three';
import { cleanupDecisions, createCleanupReplay } from './places-cleanup-replay.js';
import { furniturePlacements } from './places-furniture-data.js';

const SURFACE_PREFIX = 'place-surface-';
const unavailableLayout = { available: false, entryOpen: false, blocked: [] };

function surfaceId(node) {
  return node.userData.placeSurface ?? (node.name.startsWith(SURFACE_PREFIX) ? node.name.slice(SURFACE_PREFIX.length) : null);
}

function sceneLayers(scene, surfaceRecords) {
  const objects = new Map();
  const surfaces = new Map();
  const shell = [];
  function visit(node, tagged) {
    const { placeObject } = node.userData;
    const placeSurface = surfaceId(node);
    if (placeObject) {
      if (!objects.has(placeObject)) objects.set(placeObject, []);
      objects.get(placeObject).push({ node, position: node.position.clone(), orientation: node.quaternion.clone() });
    } else if (surfaceRecords.has(placeSurface) && node.isMesh) {
      surfaces.set(placeSurface, { node, material: node.material });
    } else if (!tagged && node.isMesh) {
      shell.push(node);
    }
    for (const child of node.children) visit(child, tagged || !!placeObject || surfaceRecords.has(placeSurface));
  }
  visit(scene, false);
  return { objects, surfaces, shell };
}

function releaseScene(scene) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  scene.removeFromParent();
  scene.traverse((node) => {
    if (!node.isMesh) return;
    geometries.add(node.geometry);
    const used = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of used) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const resource of [...geometries, ...materials, ...textures]) resource.dispose();
}

function objectOrigin({ node, position }) {
  return node.parent.localToWorld(position.clone());
}

function poseObject(item, move, rotation) {
  const { node, position, orientation } = item;
  node.position.copy(position);
  node.quaternion.copy(orientation);
  if (move) {
    const target = objectOrigin(item);
    target.x += move[0];
    target.z -= move[1];
    node.position.copy(node.parent.worldToLocal(target));
  }
  if (rotation) {
    const axis = new Vector3(0, 1, 0).applyQuaternion(node.parent.getWorldQuaternion(new Quaternion()).invert());
    node.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, rotation * Math.PI / 180));
  }
}

function reviewEdits(plan, entries, surfaces, sourceSha256, catalog, reserved) {
  const decisions = cleanupDecisions(plan, sourceSha256, entries);
  for (const optional of [plan.moves, plan.rotations, plan.surfaceEdits]) {
    if (optional !== undefined && (!optional || typeof optional !== 'object' || Array.isArray(optional))) {
      throw new Error('Cleanup edits must be keyed by catalog ID');
    }
  }
  const moves = new Map(Object.entries(plan.moves ?? {}));
  for (const [id, offset] of moves) {
    if (!entries.has(id) || decisions[id] === 'remove' || !Array.isArray(offset)
        || offset.length !== 2 || offset.some((value) => !Number.isFinite(value) || Math.abs(value) > 10)) {
      throw new Error('Invalid cleanup move for ' + id);
    }
  }
  const rotations = new Map(Object.entries(plan.rotations ?? {}));
  for (const [id, angle] of rotations) {
    if (!entries.has(id) || decisions[id] === 'remove' || !Number.isFinite(angle) || Math.abs(angle) > 180) {
      throw new Error('Invalid cleanup rotation for ' + id);
    }
  }
  const finishes = new Map(Object.entries(plan.surfaceEdits ?? {}));
  for (const [id, edit] of finishes) {
    const surface = surfaces.get(id);
    if (!surface || !edit || typeof edit !== 'object' || Array.isArray(edit)
        || (edit.tint !== undefined && (typeof edit.tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(edit.tint)))
        || (edit.textureFrom !== undefined && surfaces.get(edit.textureFrom)?.plane !== surface.plane)) {
      throw new Error('Invalid cleanup finish for ' + id);
    }
  }
  const placements = furniturePlacements(plan.placements, catalog);
  if (placements.some(({ id }) => reserved.has(id))) throw new Error('Furniture instance ID overlaps a scan item');
  return { decisions, moves, rotations, finishes, placements };
}

export function createCleanupView({
  record, refinedScene, world, loadOriginal, capturePose, restorePose, showEntry, showObject, redraw,
  previewLayout = () => unavailableLayout, useDraftFloor = () => {}, furniture, furnitureCatalog = [],
  shellHeight = () => Infinity, suggestFurniture = () => null,
  onSourceReady = () => {}, scannedHidden = () => [],
}) {
  const review = record.cleanupReview;
  if (!review?.objects.length) return null;
  const eligible = new Set(review.objects);
  const entries = new Map(record.objects.filter(({ id }) => eligible.has(id)).map((entry) => [entry.id, entry]));
  const surfaces = new Map((review.surfaces ?? []).map((entry) => [entry.id, entry]));
  const surfaceGroups = new Map((review.surfaceGroups ?? []).map((entry) => [entry.id, entry]));
  const catalog = new Map(furnitureCatalog.map((piece) => [piece.id, piece]));
  const reserved = new Set([...record.objects.map(({ id }) => id), ...surfaces.keys(), ...surfaceGroups.keys()]);
  const refined = sceneLayers(refinedScene, surfaces);
  const styled = new Map();
  let source;
  let pending;
  let saved;
  let generation = 0;
  let loading = false;
  let mode;
  let lastGroup;
  let replayEdits;
  let routeStatus = unavailableLayout;

  function roomAt(e, n, fallback) {
    let closest = Infinity;
    let name = fallback;
    for (const stop of review.stops || []) {
      const distance = Math.hypot(stop.at[0] - e, stop.at[1] - n);
      if (distance >= closest) continue;
      closest = distance;
      name = stop.name;
    }
    return name;
  }

  function groupOf(entry) {
    const { min, max } = entry.bounds;
    return roomAt((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, entry.category || record.title);
  }

  function surfaceCenter(id) {
    if (surfaces.has(id)) return surfaces.get(id).center;
    const group = surfaceGroups.get(id);
    if (!group) return null;
    const points = group.patches.map((patch) => surfaces.get(patch).center);
    return [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
  }

  function styleSurface(id, edit) {
    const surface = refined.surfaces.get(id);
    const current = styled.get(id);
    if (current?.tint === edit?.tint && current?.textureFrom === edit?.textureFrom) return;
    if (current) {
      surface.node.material = surface.material;
      current.material.dispose();
      styled.delete(id);
    }
    if (!edit) return;
    const photo = refined.surfaces.get(edit.textureFrom) ?? surface;
    const material = photo.material.clone();
    material.color.copy(surface.material.color);
    if (edit.tint) material.color.set(edit.tint);
    surface.node.material = material;
    styled.set(id, { ...edit, material });
  }

  function restoreScene() {
    if (source) releaseScene(source.scene);
    source = null;
    routeStatus = unavailableLayout;
    useDraftFloor(null);
    furniture?.clear();
    if (!saved) return;
    for (const [node, visible] of saved.visibility) node.visible = visible;
    for (const items of refined.objects.values()) for (const item of items) poseObject(item);
    for (const id of styled.keys()) styleSurface(id);
    restorePose(saved.pose);
    saved = null;
    lastGroup = null;
    redraw();
  }

  function visibleFurniture(edits, hidden) {
    return edits.placements.filter(({ id }) => !hidden.has(id));
  }

  function present(choices, edits, {
    original = false, hidden = new Set(), applied = null, finishes = true, showFurniture = true,
  } = {}) {
    for (const node of source.layers.shell) node.visible = original;
    for (const node of refined.shell) node.visible = !original && saved.visibility.get(node);
    for (const [id, items] of refined.objects) {
      const refinedChoice = !original && !hidden.has(id) && (choices[id] ?? 'refine') === 'refine';
      const edited = !original && (!applied || applied.has(id));
      for (const item of items) {
        item.node.visible = eligible.has(id) ? refinedChoice : !original && !hidden.has(id) && saved.visibility.get(item.node);
        poseObject(item, edited && edits.moves.get(id), edited && edits.rotations.get(id));
      }
    }
    for (const [id, items] of source.layers.objects) {
      const scannedChoice = !hidden.has(id) && (original || choices[id] === 'keep');
      const edited = !original && (!applied || applied.has(id));
      for (const item of items) {
        item.node.visible = scannedChoice;
        poseObject(item, edited && edits.moves.get(id), edited && edits.rotations.get(id));
      }
    }
    for (const [id, { node }] of refined.surfaces) {
      node.visible = !original && !hidden.has(id) && saved.visibility.get(node);
      styleSurface(id, !original && finishes ? edits.finishes.get(id) : undefined);
    }
    furniture?.show(!original && showFurniture ? visibleFurniture(edits, hidden) : []);
  }

  function focus(id, choice) {
    const center = surfaceCenter(id);
    if (center) {
      showObject({ bounds: { min: center, max: center } });
    } else if (entries.has(id)) {
      const entry = entries.get(id);
      const nodes = choice === 'keep' ? source.layers.objects : refined.objects;
      const box = new Box3();
      for (const { node } of nodes.get(id) ?? []) box.expandByObject(node);
      const bounds = box.isEmpty() ? entry.bounds : {
        min: [box.min.x, -box.max.z, box.min.y],
        max: [box.max.x, -box.min.z, box.max.y],
      };
      showObject({ ...entry, bounds });
    } else {
      const entry = furniture?.focusEntry(id);
      if (entry) showObject(entry);
    }
  }

  const player = createCleanupReplay({
    entries: [...entries.values()], sourceSha256: record.source.sha256, groupOf, hasOriginal: () => true,
    render(frame) {
      if (!frame.active || mode !== 'replay') return;
      const applied = new Set(frame.applied);
      const finished = frame.status === 'complete';
      const original = !finished && !Object.values(frame.choices).some((choice) => choice !== 'keep')
        && ![...applied].some((id) => replayEdits.moves.has(id) || replayEdits.rotations.has(id));
      present(frame.choices, replayEdits, { original, applied, finishes: finished, showFurniture: finished });
      if (lastGroup !== frame.group) {
        lastGroup = frame.group;
        if (frame.focus) focus(frame.focus.id, frame.choices[frame.focus.id]);
        else showEntry();
      }
      redraw();
    },
  });

  function prepareSource() {
    pending ??= loadOriginal(review.model).then((scene) => {
      const layers = sceneLayers(scene, surfaces);
      const missing = [...entries.keys()].some((id) => !layers.objects.has(id))
        || [...surfaces.keys()].some((id) => !refined.surfaces.has(id));
      if (!loading || !layers.shell.length || missing) {
        releaseScene(scene);
        if (loading) throw new Error('The scan is missing an editable model layer');
        return;
      }
      source = { scene, layers };
      onSourceReady(scene);
      world.add(scene);
    }).finally(() => { pending = null; });
    return pending;
  }

  const editsFor = (plan) => reviewEdits(plan, eligible, surfaces, record.source.sha256, catalog, reserved);

  async function begin(plan, display, { showFurniture = true } = {}) {
    const edits = editsFor(plan);
    const attempt = ++generation;
    loading = !source;
    try {
      const loads = [];
      if (!source) loads.push(prepareSource());
      if (showFurniture && furniture && edits.placements.length) loads.push(furniture.preload(edits.placements));
      if (loads.length) await Promise.all(loads);
      if (attempt !== generation) return false;
      if (!saved) {
        const nodes = [...refined.shell, ...refined.surfaces.values()].map((item) => item.node ?? item);
        for (const items of refined.objects.values()) for (const { node } of items) nodes.push(node);
        saved = { pose: capturePose(), visibility: new Map(nodes.map((node) => [node, node.visible])) };
      }
      display(edits);
      return true;
    } catch (error) {
      if (attempt !== generation) return false;
      mode = null;
      player.exit();
      restoreScene();
      throw error;
    } finally {
      if (attempt === generation) loading = false;
    }
  }

  function layoutArgs(edits, hidden, showFurniture = true) {
    const transforms = new Map();
    const removed = new Set(hidden);
    for (const [id, choice] of Object.entries(edits.decisions)) {
      if (choice === 'remove') removed.add(id);
      if (removed.has(id)) continue;
      const move = edits.moves.get(id), rotation = edits.rotations.get(id);
      if (!move && !rotation && choice !== 'keep') continue;
      const item = refined.objects.get(id)?.[0];
      if (!item) continue;
      const from = objectOrigin(item);
      const to = choice === 'keep' ? objectOrigin(source.layers.objects.get(id)[0]) : from;
      transforms.set(id, { pivot: [from.x, -from.z],
        move: [to.x - from.x + (move?.[0] ?? 0), from.z - to.z + (move?.[1] ?? 0)], rotation });
    }
    const additions = showFurniture ? visibleFurniture(edits, hidden).map((placement) => ({
      ...placement, footprint: catalog.get(placement.catalogId).footprint,
    })) : [];
    return { hiddenIds: removed, transforms, stops: review.stops, furniture: additions };
  }

  function reviewPlan(plan, {
    selectedId, hiddenIds = [], original = false, empty = false, walking = false, checkRoutes = true, focus: visit = false,
  } = {}) {
    return begin(plan, (edits) => {
      mode = 'review';
      player.pause();
      const hidden = new Set(empty ? refined.objects.keys() : original ? scannedHidden() : hiddenIds);
      const showFurniture = !original && !empty;
      present(edits.decisions, edits, { original, hidden, showFurniture });
      if (original) routeStatus = unavailableLayout;
      else if (checkRoutes || walking) routeStatus = previewLayout(layoutArgs(edits, hidden, showFurniture));
      useDraftFloor(walking && routeStatus.entryOpen ? routeStatus : null);
      if (selectedId && visit) focus(selectedId, original ? 'keep' : edits.decisions[selectedId]);
      redraw();
    }, { showFurniture: !original && !empty });
  }

  return {
    get active() { return loading || !!mode; },
    async exportModel(plan) {
      if (loading || mode !== 'review' || !source) throw new Error('Wait for the room preview to finish.');
      const { exportVisibleRoom } = await import('./places-export.js');
      return exportVisibleRoom({roots:[refinedScene,source.scene,...(furniture?.scene.parent ? [furniture.scene] : [])],
        record, plan, catalog:furnitureCatalog});
    },
    get state() { return player.state; },
    get routeStatus() { return routeStatus; },
    furnitureCatalog,
    canPlaceFurniture(catalogId, at) {
      return catalog.has(catalogId) && Array.isArray(at) && at.length === 2
        && at.every(Number.isFinite) && Number.isFinite(shellHeight(...at));
    },
    suggestFurniture(catalogId, plan, { near, rotation = 0, hiddenIds = [] } = {}) {
      const piece = catalog.get(catalogId);
      if (!source || !piece || !Number.isFinite(rotation) || Math.abs(rotation) > 180) return null;
      const pose = capturePose();
      const from = [pose.local_e, pose.local_n];
      const bearing = pose.yaw_deg * Math.PI / 180;
      const target = near ?? [from[0] + 1.6 * Math.sin(bearing), from[1] + 1.6 * Math.cos(bearing)];
      if (!Array.isArray(target) || target.length !== 2 || !target.every(Number.isFinite)) return null;
      return suggestFurniture(piece.footprint, {
        ...layoutArgs(editsFor(plan), new Set(hiddenIds)), near: target, from, rotation,
      });
    },
    preview: (plan) => reviewPlan(plan, { original: true }),
    review: reviewPlan,
    start: (plan) => begin(plan, (edits) => {
      mode = 'replay';
      useDraftFloor(null);
      lastGroup = undefined;
      replayEdits = edits;
      player.start(plan);
    }),
    groupFor(id) {
      if (entries.has(id)) return groupOf(entries.get(id));
      const center = surfaceCenter(id);
      return center ? roomAt(center[0], center[1], record.title) : null;
    },
    pick(intersect) {
      if (mode !== 'review' || !source) return null;
      const meshes = [];
      const scenes = [refinedScene, source.scene];
      if (furniture) scenes.push(furniture.scene);
      for (const scene of scenes) {
        scene.updateMatrixWorld(true);
        scene.traverseVisible((node) => {
          if (node.isMesh && !node.userData.placeContactShadow) meshes.push(node);
        });
      }
      for (let node = intersect(meshes); node; node = node.parent) {
        const { placeObject } = node.userData;
        const placeSurface = surfaceId(node);
        if (entries.has(placeObject) || furniture?.has(placeObject)) return placeObject;
        if (surfaces.has(placeSurface)) return placeSurface;
      }
      return null;
    },
    advance(seconds) { if (mode === 'replay') return player.advance(seconds); },
    pause: player.pause,
    resume: player.resume,
    restart: player.restart,
    seek: player.seek,
    subscribe: player.subscribe,
    exit() {
      ++generation;
      loading = false;
      mode = null;
      player.exit();
      restoreScene();
    },
  };
}
