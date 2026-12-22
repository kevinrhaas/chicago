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

// The texture repeats every two metres. Use joints as scale cues even when
// the display occupies only a small part of an exhibition hall.
function floorFinish(year, tiled) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = tiled ? '#aaa593' : '#886749';
  ctx.fillRect(0,0,512,512);
  if (tiled) {
    for (let i=0; i<8; i++) for (let j=0; j<8; j++) {
      ctx.fillStyle = (i+j)%2 ? '#d0d1bc' : '#eee6cc';
      ctx.fillRect(i*64,j*64,63,63);
    }
  } else {
    const wood = year === 1893 ? ['#b7885e','#bb926b','#b78b67'] : ['#d7c19b','#d4b68b','#d8bc90'];
    for (let i=0; i<16; i++) {
      ctx.fillStyle = wood[i%3];
      ctx.fillRect(0,i*32,512,31);
      ctx.fillStyle = '#927055';
      ctx.fillRect((i*179)%512,i*32,1,32);
    }
  }
  const map = new THREE.CanvasTexture(tile);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.5,0.5);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map });
}

// Built-in fittings illustrate the purpose of the grouping. They are kept
// separate from the collection pieces a visitor can open and review.
function displayFittings(group, kind) {
  const center = group.userData.displayBounds.getCenter(new THREE.Vector3());
  function block(w,h,d,x,y,z,color) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshStandardMaterial({ color }));
    mesh.position.set(center.x + x,y,center.z + z);
    group.add(mesh);
  }
  if (kind === 'soda_fountain') {
    block(4.4,1,0.62,0,0.5,-0.78,0x327773);
    block(4.6,0.08,0.82,0,1.04,-0.78,0xf9eedc);
    for (const h of [0.09,0.78,0.88]) block(4.42,0.04,0.64,0,h,-0.78,0xdad8c9);
    for (const x of [-1.95,1.95]) block(0.04,0.2,0.22,x,0.19,-0.4,0xd5b77d);
    block(4.2,0.05,0.05,0,0.26,-0.29,0xd5b77d);
  }
  if (kind === 'exhibition_gallery' || kind === 'rotunda') {
    block(5.1,2.25,0.12,0,1.125,-1.86,0x375851);
    for (const x of [-2.5,-0.82,0.82,2.5]) block(0.1,2.25,0.16,x,1.125,-1.83,0x5f3727);
    for (const h of [0.08,1.88,2.23]) block(5.24,0.09,0.2,0,h,-1.82,0x76452e);
    block(5.28,0.03,0.22,0,2.17,-1.82,0xd5b77d);
  }
}

// The cutaway is an interpretive display. It follows the selected polygon in
// metres and uses the same oriented GLBs as the individual furniture viewer.
export async function furnishedRoom(kit, room, loader, year) {
  const group = new THREE.Group();
  const ids = Object.keys(room.pieces);
  const models = new Map(await Promise.all(ids.map(async id => [id, await furnitureModel(kit, id, loader)])));
  const shadows = document.createElement('canvas');
  shadows.width = shadows.height = 64;
  const ctx = shadows.getContext('2d');
  const gradient = ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0, '#201400ac');
  gradient.addColorStop(1, '#20140000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,64,64);
  const shade = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadows), transparent:true, depthWrite:false });
  for (const [id, x, z, yaw, support] of room.positions) {
    const obj = models.get(id).scene.clone();
    const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
    const [w,h,d] = kit.models[id].glb.size;
    // Museum dimensions and generated meshes can differ. Keep the aspect
    // ratio while fitting the reserved footprint, including when offline.
    const scale = Math.min(1, w / size.x, h / size.y, d / size.z);
    obj.scale.setScalar(scale);
    obj.name = id;
    const top = support ? new THREE.Box3().setFromObject(group.getObjectByName(support)).max.y : 0;
    obj.position.set(x, top, z);
    obj.rotation.y = THREE.MathUtils.degToRad(yaw);
    group.add(obj);
    if (!support) {
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(w*1.65,d*1.65), shade);
      shadow.rotation.order = 'YXZ';
      shadow.rotation.set(-Math.PI/2,obj.rotation.y,0);
      shadow.position.set(x,0.006,z);
      group.add(shadow);
    }
  }
  // Start close to the display even in a hundred-metre exhibition gallery.
  group.userData.displayBounds = new THREE.Box3().setFromObject(group);
  displayFittings(group, room.kind);
  group.userData.displayBounds.setFromObject(group);
  const outline = room.polygon.map(([x,z]) => new THREE.Vector2(x,-z));
  const floor = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth:0.12, bevelEnabled:false }),
    floorFinish(year, room.kind === 'kitchen' || room.kind === 'soda_fountain'));
  floor.rotation.x = -Math.PI/2;
  floor.position.y = -0.12;
  group.add(floor);

  const winding = THREE.ShapeUtils.isClockWise(outline) ? 1 : -1;
  const wall = new THREE.MeshStandardMaterial({ color: year === 1893 ? 0x54716b : 0x658796 });
  const rail = new THREE.MeshStandardMaterial({ color: year === 1893 ? 0x543327 : 0xf5e6c6 });
  room.polygon.forEach(([x,z],i,points) => {
    const [a,b] = points[(i+1)%points.length];
    const length = Math.hypot(a-x,b-z);
    if (!length) return;
    // Keep the two camera-facing sides low so that the pieces stay visible.
    const back = winding * ((a-x) - (b-z)) > 0;
    const height = back ? 1.12 : 0.045;
    for (const [y,h,mat] of [[height/2,height,wall],[height,0.045,rail],[0.055,0.11,rail]]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(length,h,mat === wall ? 0.07 : 0.1),mat);
      edge.rotation.y = -Math.atan2(b-z,a-x);
      edge.position.set((x+a)/2,y,(z+b)/2);
      group.add(edge);
    }
  });
  return { scene:group, detailed:[...models.values()].every(m => m.detailed) };
}
