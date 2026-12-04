import { Group, Scene, WebGLRenderer } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { decompress } from 'three/addons/utils/WebGLTextureUtils.js';

/** Copy the visible review meshes and their transforms. Keep lights, selection
 * helpers and the library's screen-space shadows out of the downloaded room. */
function copyVisible(node) {
  if (!node.visible || node.userData.placeContactShadow) return null;
  const copy = node.isMesh ? node.clone(false) : new Group();
  copy.name = node.name;
  copy.userData = {};
  for (const name of ['placeObject', 'placeSurface']) {
    if (typeof node.userData[name] === 'string') copy.userData[name] = node.userData[name];
  }
  if (node.matrixAutoUpdate) node.updateMatrix();
  copy.matrixAutoUpdate = false;
  copy.matrix.copy(node.matrix);
  for (const child of node.children) {
    const visible = copyVisible(child);
    if (visible) copy.add(visible);
  }
  return copy.isMesh || copy.children.length ? copy : null;
}

export async function exportVisibleRoom({roots, record, plan, catalog}) {
  const room = new Scene();
  room.name = record.slug;
  const used = new Set((plan.placements || []).map(p => p.catalogId));
  room.userData = {credit: record.source.credit, license: record.source.license,
    sourceSha256: record.source.sha256, furniture: catalog.filter(p => used.has(p.id))
      .map(p => ({id:p.id, credit:p.provenance.credit, license:p.provenance.license, sha256:p.sha256}))};
  for (const root of roots) {
    root.updateWorldMatrix(true, false);
    const copy = copyVisible(root);
    if (!copy) continue;
    copy.matrix.copy(root.matrixWorld); room.add(copy);
  }
  if (!room.children.length) throw new Error('There are no visible room meshes to export.');
  let textureRenderer;
  const exporter = new GLTFExporter();
  exporter.setTextureUtils({decompress(texture, maxSize) {
    textureRenderer ??= new WebGLRenderer({alpha:true, preserveDrawingBuffer:true});
    return decompress(texture, maxSize, textureRenderer);
  }});
  try {
    const bytes = await exporter.parseAsync(room, {binary:true, onlyVisible:true});
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength < 20 || new DataView(bytes).getUint32(0,true) !== 0x46546c67)
      throw new Error('The room could not be encoded as GLB.');
    return new Blob([bytes], {type:'model/gltf-binary'});
  } finally {
    textureRenderer?.dispose(); textureRenderer?.forceContextLoss();
  }
}
