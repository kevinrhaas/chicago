// SPDX-License-Identifier: GPL-3.0-or-later
// T-4388. The boarded house in the right half of Carbutt no. 188.
// See docs/RESEARCH/streets-1871/BRIDGE-HOUSES.md for the inferred street side.
import * as THREE from 'three';
import { onesAttribute } from './shared-ones.js';

// The iron pane in bridges.glb is a 1 x .8 m quad, centred 1.5 m above
// the deck. Its outward normal tells us which side faces away from the road.
// Read the baked GLB quads before merging them with the other bridge iron.
export function collectHouseFrames(geometry, frames) {
  const { position: p, normal: n } = geometry.attributes;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i + 3 < p.count; i += 4) {
    const out = new THREE.Vector3().fromBufferAttribute(n, i).normalize();
    const a = new THREE.Vector3().fromBufferAttribute(p, i);
    const b = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    if (Math.abs(out.y) > .001 || Math.abs(Math.abs(a.y-b.y)-.8) > .002
        || Math.abs(Math.hypot(a.x-b.x, a.z-b.z)-1) > .002) continue;
    const along = new THREE.Vector3().crossVectors(up, out);
    const base = a.lerp(b, .5).addScaledVector(out, -1.215).addScaledVector(up, -1.5);
    frames.push(new THREE.Matrix4().makeBasis(along, up, out).setPosition(base));
  }
}

export function bridgeHouses(frames, light) {
  if (!frames.length) return null;
  const p = [], colors = [], indices = [];
  const paint = 0xe6d8b5, dark = 0x564331, door = 0x514638;
  const cube = new THREE.BoxGeometry();
  const v = new THREE.Vector3();
  function piece(color, x, y, z, w, h, d, pitch = 0) {
    const start = p.length / 3;
    const rgb = new THREE.Color(color);
    const c = Math.cos(pitch), s = Math.sin(pitch);
    for (let i = 0; i < cube.attributes.position.count; i++) {
      v.fromBufferAttribute(cube.attributes.position, i);
      p.push(x+v.x*w, y+c*v.y*h-s*v.z*d, z+s*v.y*h+c*v.z*d);
      colors.push(rgb.r, rgb.g, rgb.b);
    }
    // Omit the buried rear of wall trim, leaving the gate and roof
    // trim complete where both sides are visible.
    const wall = Math.abs(z) >= 1.2 && Math.abs(z) < 1.4;
    for (const j of cube.index.array) {
      if (wall && cube.attributes.normal.getZ(j)*z < 0) continue;
      indices.push(start+j);
    }
  }

  // Pale clapboards with a darker lower edge. Stop beside the openings.
  // A strip is one outward quad, not a stack of overlapping wall boxes.
  for (const side of [-1, 1]) {
    const z = side * 1.208;
    const strip = (l,r,y,h) => {
      const i = p.length / 3, top = new THREE.Color(0x887960), foot = new THREE.Color(0xb5a485);
      if (side < 0) [l, r] = [r, l];
      p.push(l,y,z, r,y,z, r,y+h,z, l,y+h,z);
      for (const c of [foot, foot, top, top]) colors.push(c.r,c.g,c.b);
      indices.push(i,i+1,i+2,i,i+2,i+3);
    };
    const rows = light ? 10 : 20;
    for (let i = 0; i < rows; i++) {
      const y = 2.5*i/rows, h = 2.5/rows;
      if (side > 0 && y < 1.9 && y+h > 1.1) {
        strip(-1.5,-.5,y,h); strip(.5,1.5,y,h);
      } else strip(-1.5,1.5,y,h);
    }
    // The rake follows the existing 1 m rise over the 1.45 m half-span.
    for (const end of [-1, 1]) {
      piece(paint, end*1.46,1.22,side*1.21, .11,2.44,.06);
      piece(dark, end*1.7,2.96,side*.725, .044,.12,1.8, side*Math.atan(1/1.45));
    }
    piece(dark, 0,2.46,side*1.45, 3.4,.12,.055);
    piece(dark, 0,.07,side*1.22, 3,.14,.05);
    // Dress the end wall to the underside of the roof. The stock gable
    // stops short of the projecting roof, leaving daylight at its edges.
    const gable = p.length / 3;
    for (const [z,y] of [[1.2,0],[-1.2,0],[-1.2,2.67],[0,3.498],[1.2,2.67]]) {
      p.push(1.507*side,y,z*side);
      const c = new THREE.Color(y > 2.5 ? 0x594735 : 0x806b50);
      colors.push(c.r,c.g,c.b);
    }
    for (let i=1;i<=3;i++) indices.push(gable,gable+i,gable+i+1);
    // The existing footway rail passes the door. Frame this section as
    // a closed gate without breaking the rail or changing walk limits.
    piece(dark,side*.61,.6,-1.55, .12,1.2,.12);
    piece(paint,side*.61,1.2,-1.55, .17,.065,.17);
    piece(paint, side*.54,1.5,1.235, .09,.82,.055);
    piece(paint, 0,1.5+side*.45,1.25, 1.21,.1,.1);
  }
  // The original dark pane remains visible behind the divided sash.
  piece(paint, 0,1.5,1.24, 1,.046,.035);
  for (const x of [-.165,.165]) piece(paint,x,1.5,1.234, .028,.8,.024);
  if (!light) {
    for (const y of [1.3,1.7]) piece(paint,0,y,1.229, 1,.026,.024);
    // The light board below the gable in the stereo. No legible wording.
    piece(0x978766, -1.524,1.79,0, .04,.32,1.32);
    piece(0xb19a61,.49,1.06,-1.619, .26,.066,.04);
  }

  // Street elevation, conjectural. A closed panelled door with a small
  // glazed upper light. Everything stays within the existing platform.
  piece(door, 0,1.05,-1.24, .96,2.1,.044);
  for (const x of [-.53,.53]) piece(paint,x,1.08,-1.25, .11,2.16,.08);
  piece(paint,0,2.16,-1.27, 1.26,.14,.13);
  piece(0x233139,0,1.58,-1.27, .73,.76,.03);
  piece(dark,0,1.58,-1.29, .044,.76,.025);
  piece(dark,0,1.58,-1.297, .73,.04,.025);
  if (!light) {
    for (const x of [-.2,.2]) piece(0x38332b,x,.61,-1.27, .31,.84,.033);
    piece(0xb19a61,.4,1.02,-1.31, .075,.075,.11);
  }
  cube.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('_confidence', onesAttribute(p.length / 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.96});
  mat.name = '1871_bridge_house_trim';
  const mesh = new THREE.InstancedMesh(g, mat, frames.length);
  frames.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  mesh.name = 'context:1871:bridge-house-trim';
  mesh.userData = { layer:'infrastructure', layers:['bridge_tender'], confidence:'reconstructed',
    sources:['aic_198675_carbutt_river_from_rush_street_bridge'], triangles:frames.length * indices.length / 3 };
  // Keep the original city-wide bounds and draw only the houses in
  // view. Rewrite the instance buffer only when the visible set changes.
  const bound = new THREE.Sphere(new THREE.Vector3(), 3.4);
  const shown = [];
  // The original house stays in the bridge GLB at every distance. Only
  // submit these thin boards, sash bars and trim in the near tier.
  mesh.selectHouses = (frustum, eye, reach) => {
    let count = 0, changed = false;
    for (const frame of frames) {
      bound.center.setFromMatrixPosition(frame).y += 1.75;
      if (bound.center.distanceToSquared(eye) > reach * reach || !frustum.intersectsSphere(bound)) continue;
      if (shown[count] !== frame) {
        mesh.setMatrixAt(count, frame);
        shown[count] = frame;
        changed = true;
      }
      count++;
    }
    if (changed) mesh.instanceMatrix.needsUpdate = true;
    mesh.count = count;
    mesh.visible = count > 0;
  };
  return mesh;
}
