import { cleanupDecisions, createCleanupReplay } from './places-cleanup-replay.js';

const SURFACE_PREFIX = 'place-surface-';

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
      objects.get(placeObject).push({ node, position: node.position.clone() });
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

function moveObject({ node, position }, offset) {
  node.position.copy(position);
  if (!offset) return;
  const target = position.clone();
  node.parent.localToWorld(target);
  target.x += offset[0];
  target.z -= offset[1];
  node.position.copy(node.parent.worldToLocal(target));
}

function reviewEdits(plan, entries, surfaces, sourceSha256) {
  const decisions = cleanupDecisions(plan, sourceSha256, entries);
  for (const optional of [plan.moves, plan.surfaceEdits]) {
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
  const finishes = new Map(Object.entries(plan.surfaceEdits ?? {}));
  for (const [id, edit] of finishes) {
    const surface = surfaces.get(id);
    if (!surface || !edit || typeof edit !== 'object' || Array.isArray(edit)
        || (edit.tint !== undefined && (typeof edit.tint !== 'string' || !/^#[0-9a-f]{6}$/i.test(edit.tint)))
        || (edit.textureFrom !== undefined && surfaces.get(edit.textureFrom)?.plane !== surface.plane)) {
      throw new Error('Invalid cleanup finish for ' + id);
    }
  }
  return { decisions, moves, finishes };
}

export function createCleanupView({
  record, refinedScene, world, loadOriginal, capturePose, restorePose, showEntry, showObject, redraw,
}) {
  const review = record.cleanupReview;
  if (!review?.objects.length) return null;
  const eligible = new Set(review.objects);
  const entries = new Map(record.objects.filter(({ id }) => eligible.has(id)).map((entry) => [entry.id, entry]));
  const surfaces = new Map((review.surfaces ?? []).map((entry) => [entry.id, entry]));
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

  function groupOf(entry) {
    let closest = Infinity;
    let name = entry.category || record.title;
    const { min, max } = entry.bounds;
    const e = (min[0] + max[0]) / 2;
    const n = (min[1] + max[1]) / 2;
    for (const stop of review.stops || []) {
      const distance = Math.hypot(stop.at[0] - e, stop.at[1] - n);
      if (distance >= closest) continue;
      closest = distance;
      name = stop.name;
    }
    return name;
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
    if (!saved) return;
    for (const [node, visible] of saved.visibility) node.visible = visible;
    for (const items of refined.objects.values()) for (const item of items) moveObject(item);
    for (const id of styled.keys()) styleSurface(id);
    restorePose(saved.pose);
    saved = null;
    lastGroup = null;
    redraw();
  }

  function present(choices, edits, { original = false, hidden = new Set(), applied = null, finishes = true } = {}) {
    for (const node of source.layers.shell) node.visible = original;
    for (const node of refined.shell) node.visible = !original && saved.visibility.get(node);
    for (const [id, items] of refined.objects) {
      const refinedChoice = !original && !hidden.has(id) && (choices[id] ?? 'refine') === 'refine';
      const offset = (!applied || applied.has(id)) ? edits.moves.get(id) : undefined;
      for (const item of items) {
        item.node.visible = eligible.has(id) ? refinedChoice : !original && saved.visibility.get(item.node);
        moveObject(item, offset);
      }
    }
    for (const [id, items] of source.layers.objects) {
      const scannedChoice = !hidden.has(id) && (original || choices[id] === 'keep');
      const offset = !original && (!applied || applied.has(id)) ? edits.moves.get(id) : undefined;
      for (const item of items) {
        item.node.visible = scannedChoice;
        moveObject(item, offset);
      }
    }
    for (const [id, { node }] of refined.surfaces) {
      node.visible = !original && !hidden.has(id) && saved.visibility.get(node);
      styleSurface(id, !original && finishes ? edits.finishes.get(id) : undefined);
    }
  }

  function focus(id, offset) {
    if (surfaces.has(id)) {
      const { center } = surfaces.get(id);
      showObject({ bounds: { min: center, max: center } });
    } else if (entries.has(id)) {
      const entry = entries.get(id);
      const bounds = offset ? Object.fromEntries(Object.entries(entry.bounds).map(([key, [e, n, h]]) =>
        [key, [e + offset[0], n + offset[1], h]])) : entry.bounds;
      showObject({ ...entry, bounds });
    }
  }

  const player = createCleanupReplay({
    entries: [...entries.values()], sourceSha256: record.source.sha256, groupOf, hasOriginal: () => true,
    render(frame) {
      if (!frame.active || mode !== 'replay') return;
      const applied = new Set(frame.applied);
      const finished = frame.status === 'complete';
      const original = !finished && !Object.values(frame.choices).some((choice) => choice !== 'keep')
        && ![...applied].some((id) => replayEdits.moves.has(id));
      present(frame.choices, replayEdits, { original, applied, finishes: finished });
      if (lastGroup !== frame.group) {
        lastGroup = frame.group;
        if (frame.focus) focus(frame.focus.id, applied.has(frame.focus.id) ? replayEdits.moves.get(frame.focus.id) : undefined);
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
      world.add(scene);
    }).finally(() => { pending = null; });
    return pending;
  }

  async function begin(plan, display) {
    const edits = reviewEdits(plan, eligible, surfaces, record.source.sha256);
    const attempt = ++generation;
    loading = !source;
    try {
      if (!source) await prepareSource();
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

  function reviewPlan(plan, { selectedId, hiddenIds = [], original = false, focus: visit = false } = {}) {
    return begin(plan, (edits) => {
      mode = 'review';
      player.pause();
      present(edits.decisions, edits, { original, hidden: new Set(hiddenIds) });
      if (selectedId && visit) focus(selectedId, original ? undefined : edits.moves.get(selectedId));
      redraw();
    });
  }

  return {
    get active() { return loading || !!mode; },
    get state() { return player.state; },
    preview: (plan) => reviewPlan(plan, { original: true }),
    review: reviewPlan,
    start: (plan) => begin(plan, (edits) => {
      mode = 'replay';
      lastGroup = undefined;
      replayEdits = edits;
      player.start(plan);
    }),
    groupFor(id) { return entries.has(id) ? groupOf(entries.get(id)) : null; },
    pick(intersect) {
      if (mode !== 'review' || !source) return null;
      const meshes = [];
      for (const scene of [refinedScene, source.scene]) {
        scene.updateMatrixWorld(true);
        scene.traverseVisible((node) => { if (node.isMesh) meshes.push(node); });
      }
      for (let node = intersect(meshes); node; node = node.parent) {
        const { placeObject } = node.userData;
        const placeSurface = surfaceId(node);
        if (entries.has(placeObject)) return placeObject;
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
