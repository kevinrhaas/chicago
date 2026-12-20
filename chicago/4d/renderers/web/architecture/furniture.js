// Share the walk's GLB orientation, metric scale and low-detail geometry.
// Flat material swatches keep the procedural study independent of the room texture arrays.
import * as THREE from 'three';
import { createModelKit } from '../../interiors/lib/furniture-draw.mjs';
import { classesOf } from '../../interiors/lib/models.mjs';

const swatches = {
  grained_wood: 0x905733, pine_boards: 0xc99764, cast_iron: 0x444342, brick: 0xa1533e,
  leather: 0x683b28, glass: 0xadc7cd, lime_plaster: 0xede6d2,
};

export async function furnitureModel(kit, id, loader, simple = false) {
  const spec = kit.models[id];
  const models = createModelKit(THREE, kit, { hosted: true, load: url => loader.loadAsync(url) });
  if (spec.glb && !simple) await models.preload([id]);
  const piece = models.generatedOf(id);
  const root = new THREE.Group();
  if (piece) {
    root.add(new THREE.Mesh(piece.geometry, piece.material));
  } else {
    for (const cls of classesOf(kit, id).keys()) {
      const color = swatches[cls] ?? new THREE.Color().fromArray(kit.stand_in_colour).convertSRGBToLinear();
      root.add(new THREE.Mesh(models.geometryOf(id, cls), new THREE.MeshStandardMaterial({ color, vertexColors: true })));
    }
  }
  return { scene: root, detailed: !!piece };
}
