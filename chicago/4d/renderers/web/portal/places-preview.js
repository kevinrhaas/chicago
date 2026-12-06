import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function renderPreview(bytes) {
  const { scene: model } = await new GLTFLoader().parseAsync(bytes, '');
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
  return { canvas: renderer.domElement, draw, dispose() {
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
