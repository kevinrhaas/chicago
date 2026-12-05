import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function renderPreview(bytes) {
  const model = new THREE.Group();
  const meshes = new Map();
  for (const buffer of Array.isArray(bytes) ? bytes : [bytes]) {
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
    model.add(gltf.scene);
    gltf.scene.traverse(object => {
      if (!object.isMesh) return;
      let parent = object;
      while (parent && gltf.parser.associations.get(parent)?.nodes === undefined) parent = parent.parent;
      const node = gltf.parser.associations.get(parent)?.nodes;
      const primitive = gltf.parser.associations.get(object)?.primitives ?? 0;
      if (node !== undefined) meshes.set(node + '/' + primitive, object);
    });
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(640, 400, false);
  renderer.setClearColor(0x263038);
  renderer.domElement.setAttribute('aria-label', 'Textured private scan preview');
  const scene = new THREE.Scene();
  scene.add(model, new THREE.HemisphereLight(0xffffff, 0xd9cfc1, 2.6));
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const radius = Math.max(.2, bounds.getSize(new THREE.Vector3()).length() * .85);
  const camera = new THREE.PerspectiveCamera(48, 1.6, radius / 1000, radius * 10);
  const marker = new THREE.Box3Helper(new THREE.Box3(), 0xffbf43);
  marker.material.depthTest = false;
  marker.renderOrder = 10;
  scene.add(marker);
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  renderer.clippingPlanes = [cut];
  function draw(degrees, height, candidate) {
    cut.constant = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, height / 100) + radius * .0001;
    const a = degrees * Math.PI / 180 + .65;
    camera.position.set(center.x + radius * Math.cos(a), center.y + radius * .65, center.z + radius * Math.sin(a));
    camera.lookAt(center);
    marker.visible = !!candidate;
    if (candidate) {
      const { min, max } = candidate.bounds;
      marker.box.min.set(min[0], min[2], -max[1]);
      marker.box.max.set(max[0], max[2], -min[1]);
      marker.box.expandByScalar(radius * .002);
    }
    renderer.render(scene, camera);
  }
  let wire;
  function highlight(spans, ids) {
    if (wire) { scene.remove(wire); wire.geometry.dispose(); wire.material.dispose(); wire=null; }
    const vertices=[];
    for (const [node,primitive,lo,hi] of spans) {
      const mesh=meshes.get(node+'/'+primitive);
      if (!mesh) continue;
      const geometry=mesh.geometry;
      for (const id of ids) {
        if (id<lo || id>=hi) continue;
        const points=[0,1,2].map(corner=>{
          const index=(id-lo)*3+corner;
          const v=new THREE.Vector3().fromBufferAttribute(geometry.attributes.position,
            geometry.index ? geometry.index.getX(index) : index);
          return mesh.localToWorld(v).toArray();
        });
        vertices.push(...points[0],...points[1],...points[1],...points[2],...points[2],...points[0]);
      }
    }
    if(vertices.length) {
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      wire=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xffbd39,depthTest:false}));
      wire.renderOrder=12;scene.add(wire);
    }
    renderer.render(scene,camera);
  }
  function pick(event,spans) {
    const rect=renderer.domElement.getBoundingClientRect();
    const ray=new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(2*(event.clientX-rect.left)/rect.width-1,
      1-2*(event.clientY-rect.top)/rect.height),camera);
    const hit=ray.intersectObject(model,true).find(h=>h.point.y<=cut.constant);
    if(!hit) return null;
    for(const [node,primitive,lo,hi] of spans)
      if(meshes.get(node+'/'+primitive)===hit.object && lo+hit.faceIndex<hi) return lo+hit.faceIndex;
    return null;
  }
  return { canvas: renderer.domElement, draw, highlight, pick, dispose() {
    scene.traverse(obj => {
      obj.geometry?.dispose();
      for (const mat of [].concat(obj.material || [])) {
        for (const value of Object.values(mat)) if (value?.isTexture) { value.source?.data?.close?.(); value.dispose(); }
        mat.dispose();
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
  } };
}
