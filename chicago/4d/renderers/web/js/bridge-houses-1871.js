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
  function piece(color, x, y, z, w, h, d, pitch = 0, openEnds = null) {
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
      // Sash bars die into the next member. Omit both hidden caps.
      if (openEnds && cube.attributes.normal.getComponent(j, openEnds.axis)) continue;
      indices.push(start+j);
    }
  }

  const vertical = { axis: 1 }, horizontal = { axis: 0 };

  // T-4786. Tip the foot of each board out by 11 mm. The original
  // timber wall closes the seams. Darken the sheltered edge and the
  // lowest boards, leaving the corner trim proud on both elevations.
  function face(points, foot, top) {
    const i = p.length / 3;
    for (const [j, xyz] of points.entries()) {
      p.push(...xyz);
      const c = j < 2 ? foot : top;
      colors.push(c.r,c.g,c.b);
    }
    indices.push(i,i+1,i+2);
    if (points.length === 4) indices.push(i,i+2,i+3);
  }
  function board(points, y) {
    const tone = (.63 + .37 * Math.min(1,y/.6)) * (1 + .045*Math.sin(36*y));
    face(points, new THREE.Color(0xc7b58f).multiplyScalar(tone),
      new THREE.Color(0x978569).multiplyScalar(tone));
  }
  for (const side of [-1, 1]) {
    const strip = (l,r,y,h) => {
      if (side < 0) [l, r] = [r, l];
      const z = side*1.216, back = side*1.205;
      board([[l,y,z],[r,y,z],[r,y+h,back],[l,y+h,back]],y);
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
    // Dark upright boarding follows the gable. Keep the plaque clear.
    const height = z => 3.498 - Math.abs(z)/1.45;
    for (let i = 0; i < 10; i++) {
      const a = side*(1.2 - .24*i), b = side*(1.2 - .24*(i+1));
      const x = side*1.512, back = side*1.504;
      const tone = 1 + .085*Math.sin(i*4);
      face([[x,0,a],[back,0,b],[back,height(b),b],[x,height(a),a]],
        new THREE.Color(0x786043).multiplyScalar(tone),
        new THREE.Color(0x473525).multiplyScalar(tone));
    }
    // The two roof planes in bridges.glb are single-sided. Line the
    // underside up to the rake so sky cannot show through the overhang.
    const endX = side*1.7, eave = side*1.45;
    face([[endX,2.49,eave],[-endX,2.49,eave],[-endX,3.49,0],[endX,3.49,0]],
      new THREE.Color(0x694f36),new THREE.Color(0x46301d));
    // The existing footway rail passes the door. Frame this section as
    // a closed gate without breaking the rail or changing walk limits.
    piece(dark,side*.61,.6,-1.55, .12,1.2,.12);
    piece(paint,side*.61,1.2,-1.55, .17,.065,.17);
    piece(paint, side*.54,1.5,1.235, .09,.82,.055, 0, vertical);
    piece(paint, 0,1.5+side*.45,1.25, 1.21,.1,.1);
  }
  // Three slightly different sky tones over the baked iron pane
  // (z = 1.215), beneath the front of even the thinnest sash bar.
  const edges = [-.5,-.165,.165,.5];
  for (const [i,sky] of [0x8aa6ad,0x778f99,0x94adb0].entries()) {
    const a = edges[i], b = edges[i+1], z = 1.221;
    face([[a,1.1,z],[b,1.1,z],[b,1.9,z],[a,1.9,z]],
      new THREE.Color(0x1c2c32),new THREE.Color(sky));
  }
  piece(paint, 0,1.5,1.24, 1,.046,.035, 0, horizontal);
  for (const x of [-.165,.165]) piece(paint,x,1.5,1.234, .028,.8,.024, 0, vertical);
  if (!light) {
    for (const y of [1.3,1.7]) piece(paint,0,y,1.229, 1,.026,.024, 0, horizontal);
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
