import { createCleanupReplay } from './places-cleanup-replay.js';

function sceneLayers(scene) {
  const objects = new Map();
  const shell = [];
  function visit(node, insideObject) {
    const id = node.userData.placeObject;
    if (id) {
      if (!objects.has(id)) objects.set(id, []);
      objects.get(id).push(node);
    } else if (!insideObject && node.isMesh) shell.push(node);
    for (const child of node.children) visit(child, insideObject || !!id);
  }
  visit(scene, false);
  return { objects, shell };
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

export function createCleanupView({
  record, refinedScene, world, loadOriginal, capturePose, restorePose, showEntry, showObject, redraw,
}) {
  const review = record.cleanupReview;
  if (!review?.objects.length) return null;
  const eligible = new Set(review.objects);
  const entries = record.objects.filter(({ id }) => eligible.has(id));
  const refined = sceneLayers(refinedScene);
  let source;
  let pending;
  let saved;
  let generation = 0;
  let loading = false;
  let lastGroup;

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

  function restoreScene() {
    if (source) releaseScene(source.scene);
    source = null;
    if (!saved) return;
    for (const [node, visible] of saved.visibility) node.visible = visible;
    restorePose(saved.pose);
    saved = null;
    lastGroup = null;
    redraw();
  }

  const player = createCleanupReplay({
    entries, sourceSha256: record.source.sha256, groupOf, hasOriginal: () => true,
    render(frame) {
      if (!frame.active) { restoreScene(); return; }
      const showRawShell = !Object.values(frame.choices).some((choice) => choice !== 'keep');
      for (const node of source.layers.shell) node.visible = showRawShell;
      for (const node of refined.shell) node.visible = !showRawShell && saved.visibility.get(node);
      for (const [id, nodes] of refined.objects) {
        for (const node of nodes) node.visible = eligible.has(id)
          ? frame.choices[id] === 'refine' : !showRawShell && saved.visibility.get(node);
      }
      for (const [id, nodes] of source.layers.objects) {
        for (const node of nodes) node.visible = frame.choices[id] === 'keep';
      }
      if (lastGroup !== frame.group) {
        lastGroup = frame.group;
        if (frame.focus) showObject(frame.focus);
        else showEntry();
      }
      redraw();
    },
  });

  function prepareSource() {
    pending ??= loadOriginal(review.model).then((scene) => {
      const layers = sceneLayers(scene);
      if (!loading || !layers.shell.length || entries.some(({ id }) => !layers.objects.has(id))) {
        releaseScene(scene);
        if (loading) throw new Error('The original scan is missing a review layer');
        return;
      }
      source = { scene, layers };
      world.add(scene);
    }).finally(() => { pending = null; });
    return pending;
  }

  async function begin(plan, paused) {
    const attempt = ++generation;
    loading = !source;
    try {
      if (!source) await prepareSource();
      if (attempt !== generation) return;
      if (!saved) {
        const nodes = [...refined.shell, ...[...refined.objects.values()].flat()];
        saved = { pose: capturePose(), visibility: new Map(nodes.map((node) => [node, node.visible])) };
      }
      lastGroup = undefined;
      player.start(plan);
      if (paused) player.pause();
    } catch (error) {
      if (attempt !== generation) return;
      if (!player.state.active) restoreScene();
      throw error;
    } finally {
      if (attempt === generation) loading = false;
    }
  }

  return {
    get active() { return loading || player.state.active; },
    get state() { return player.state; },
    preview: (plan) => begin(plan, true),
    start: (plan) => begin(plan, false),
    advance: player.advance,
    pause: player.pause,
    resume: player.resume,
    restart: player.restart,
    seek: player.seek,
    subscribe: player.subscribe,
    exit() {
      ++generation;
      loading = false;
      if (player.state.active) player.exit();
      else restoreScene();
    },
  };
}
