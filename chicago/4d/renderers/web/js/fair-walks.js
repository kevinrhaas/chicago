/** Fair promenades. The paving is keyed to the world grid, so a court reads
 * continuously across joins between districts. No canvas or extra downloads. */
import * as THREE from 'three';

const palette = {
  '1893': { edging:'#95785e', court:'#e4d6bb', terrace:'#cfb891', promenade:'#dbc39c', path:'#c4aa80' },
  '1933': { edging:'#ac6240', court:'#e2d2b8', terrace:'#dcc5a3', promenade:'#c7bcaa', path:'#c2ad90' }
};

// A repeat spans eight metres. Offset the joints of successive courses and
// vary the tone of whole slabs independently from the aggregate in the surface.
function finishTexture(finish, light) {
  const size = light ? 128 : 256;
  const pixels = new Uint8Array(size * size * 4);
  const stone = finish !== 'path';
  const columns = finish === 'edging' ? 12 : 8;
  const rows = finish === 'court' ? 8 : 12;
  let seed = 18931933;
  const noise = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296) - .5;
  const shades = Array.from({ length: columns * rows }, noise);
  for (let y = 0; y < size; y++) {
    const t = y * rows / size, j = Math.floor(t);
    for (let x = 0; x < size; x++) {
      const s = x * columns / size + (j % 2) * .5, i = Math.floor(s);
      const joint = Math.min((s-i)/columns, (t-j)/rows) * size;
      const slab = shades[j*columns + i % columns];
      const brightness = stone
        ? 235 + slab*21 + noise()*16 - (joint < .82 ? (light ? 38 : 65) : 0)
        : 225 + noise()*58 + slab*7;
      const k = (y*size+x)*4;
      pixels[k] = pixels[k+1] = pixels[k+2] = Math.min(255, brightness);
      pixels[k+3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = light ? 1 : 4;
  map.needsUpdate = true;
  return map;
}

export function fairWalks(doc, ground, confidence, detail) {
  const year = doc.date.slice(0,4);
  const a = (year === '1893' ? -1 : 2) * Math.PI / 180;
  const c = Math.cos(a)/8, s = Math.sin(a)/8;
  return doc.fair_walks.map(({ finish, en_cm, triangles }) => {
    const coords = en_cm.split(' ').map(Number);
    const positions = [], uv = [], normals = [], flags = [];
    for (let i=0; i<coords.length; i+=2) {
      const e = coords[i]/100, n = coords[i+1]/100;
      positions.push(e, ground(e,n) + .082, -n);
      normals.push(0,1,0);
      uv.push(c*e - s*n, s*e + c*n);
      flags.push(1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(flags, 1));
    geometry.setIndex(triangles.split(' ').map(Number));
    const map = finishTexture(finish, detail === 'light');
    const material = new THREE.MeshStandardMaterial({
      map, color:palette[year][finish], roughness:1,
      polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2
    });
    confidence?.patch(material);
    material.addEventListener('dispose', () => map.dispose());
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = 'context:fair:walk:' + finish;
    return mesh;
  });
}
