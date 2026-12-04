import { Box3, DataTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';

/** Single soft contact texture shared by every library instance. */
function shadowMaterial() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (y * size + x);
      const radius = Math.hypot((2 * x + 1) / size - 1, (2 * y + 1) / size - 1);
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 255;
      pixels[i + 3] = Math.round(255 * Math.max(0, 1 - radius ** 2) ** 2);
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return new MeshBasicMaterial({
    color: 0x241c15, map: texture, transparent: true, opacity: 0.23, depthWrite: false,
    toneMapped: false,
  });
}

/** A transient review layer. The models and common shadow stay loaded across edits. */
export function createPlaceFurniture({ world, catalog, loadModel, shellHeight }) {
  const scene = new Group();
  const entries = new Map(catalog.map((piece) => [piece.id, piece]));
  const models = new Map();
  const pending = new Map();
  const instances = new Map();
  let shadow;
  let plane;

  function load(id) {
    if (models.has(id)) return Promise.resolve();
    if (!pending.has(id)) {
      pending.set(id, loadModel(entries.get(id))
        .then((model) => { models.set(id, model); })
        .finally(() => { pending.delete(id); }));
    }
    return pending.get(id);
  }

  function remove(id) {
    instances.get(id).node.removeFromParent();
    instances.delete(id);
  }

  function add({ id, catalogId }) {
    shadow ??= shadowMaterial();
    plane ??= new PlaneGeometry(1, 1);
    const model = models.get(catalogId).clone(true);
    const asset = entries.get(catalogId);
    const [width, depth] = asset.footprint;
    const contact = new Mesh(plane, shadow);
    contact.rotation.x = -Math.PI / 2;
    contact.scale.set(width * 1.3, depth * 1.3, 1);
    contact.position.y = 0.009;
    contact.userData.placeContactShadow = true;
    const node = new Group();
    node.userData.placeObject = id;
    node.add(contact, model);
    scene.add(node);
    const instance = { node, model, asset };
    instances.set(id, instance);
    return instance;
  }

  function show(placements) {
    const desired = new Set(placements.map(({ id }) => id));
    for (const id of instances.keys()) if (!desired.has(id)) remove(id);
    for (const placement of placements) {
      const { id, catalogId, at: [e, n], rotation } = placement;
      const floor = shellHeight(e, n);
      const current = instances.get(id);
      if (!Number.isFinite(floor)) {
        if (current) remove(id);
        continue;
      }
      if (current && current.asset.id !== catalogId) remove(id);
      const { node } = instances.get(id) ?? add(placement);
      node.position.set(e, floor, -n);
      node.rotation.y = rotation * Math.PI / 180;
    }
    if (instances.size && !scene.parent) world.add(scene);
    if (!instances.size) scene.removeFromParent();
  }

  return {
    scene,
    preload(placements) {
      return Promise.all([...new Set(placements.map(({ catalogId }) => catalogId))].map(load));
    },
    has: (id) => instances.has(id),
    focusEntry(id) {
      const instance = instances.get(id);
      if (!instance) return null;
      instance.node.updateWorldMatrix(true, true);
      const box = new Box3().setFromObject(instance.model);
      if (box.isEmpty()) return null;
      return { id, name: instance.asset.name, bounds: {
        min: [box.min.x, -box.max.z, box.min.y],
        max: [box.max.x, -box.min.z, box.max.y],
      } };
    },
    show,
    clear() { show([]); },
  };
}
