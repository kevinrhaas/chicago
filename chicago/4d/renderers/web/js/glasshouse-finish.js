// SPDX-License-Identifier: GPL-3.0-or-later
// L-k13-conservatory-kit-2305. A narrow putty bed and an uneven sky
// reflection on the existing panes. No inner shell: the kit's single
// envelope deliberately lets you see the benches and plants behind it.
import * as THREE from 'three';
import { captureHooks, registerPatch } from './batch-material.js';

// The existing tone lane gives the painted bars a light and a shaded
// edge. Darken the base of the plinth and the plants where they meet
// the bench. Keep any authored per-piece tone and the opaque batch.
export function finishGlasshouseGeometry(sidecar, role, material, geo) {
  if (sidecar?.archetype !== 'k13_conservatories') return false;
  if (role === 'k13_glass' && material.isMeshStandardMaterial && material.transparent
      && material.side === THREE.FrontSide && !material.transmission) {
    geo.setAttribute('_k13', new THREE.Uint8BufferAttribute(cellData(geo), 4, true));
    return true;
  }
  if (geo.hasAttribute('_tone') || !['k13_frame', 'k13_brick', 'k13_foliage'].includes(role)) return false;
  const p = geo.getAttribute('position'), tone = new Float32Array(p.count);
  if (role === 'k13_frame') {
    const cells = cellData(geo);
    for (let i = 0; i < p.count; i++) {
      const w = cells[4*i+2], h = cells[4*i+3];
      // Only on slender faces. The end grain and mitres stay plain.
      tone[i] = Math.min(w,h) > 0 && Math.max(w,h) > 3 * Math.min(w,h)
        ? .48 + .52 * cells[4*i + (w < h ? 0 : 1)] / 255 : 1;
    }
  } else {
    let base = Infinity;
    for (let i = 0; i < p.count; i++) base = Math.min(base,p.getY(i));
    const reach = role === 'k13_brick' ? .54 : .37;
    for (let i = 0; i < p.count; i++) tone[i] = .34 + .66 * Math.min(1, (p.getY(i) - base) / reach);
  }
  geo.setAttribute('_tone', new THREE.BufferAttribute(tone, 1));
  return false;
}

// Web derivatives drop untextured UVs. Project each face in metres
// along its level line and slope. At each corner of a rectangular
// pane the incident triangles together reach both ends of both axes,
// even after meshopt reorders the indices. Pack fractional position and
// extents in 25 mm steps. No dependency on the batch retaining its UVs.
function cellData(geo) {
  const positions = geo.getAttribute('position'), normals = geo.getAttribute('normal');
  const uv = new THREE.BufferAttribute(new Float32Array(positions.count * 2), 2);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    n.fromBufferAttribute(normals, i).normalize();
    if (Math.abs(n.y) > .9999) u.set(1, 0, 0);
    else u.set(n.z, 0, -n.x).normalize();
    v.crossVectors(n, u);
    uv.setXY(i, p.dot(u), p.dot(v));
  }
  const index = geo.getIndex();
  const packed = new Uint8Array(4 * uv.count);
  const lo = uv.clone(), hi = uv.clone();
  for (let i = 0; i < index.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index.getX(i + j);
      for (let k = 0; k < 3; k++) {
        const b = index.getX(i + k);
        lo.setXY(a, Math.min(lo.getX(a), uv.getX(b)), Math.min(lo.getY(a), uv.getY(b)));
        hi.setXY(a, Math.max(hi.getX(a), uv.getX(b)), Math.max(hi.getY(a), uv.getY(b)));
      }
    }
  }
  for (let i = 0; i < uv.count; i++) {
    const w = hi.getX(i) - lo.getX(i), h = hi.getY(i) - lo.getY(i);
    if (!(w > .02 && h > .02)) continue;
    packed[4*i] = Math.round(255 * (uv.getX(i) - lo.getX(i)) / w);
    packed[4*i+1] = Math.round(255 * (uv.getY(i) - lo.getY(i)) / h);
    packed[4*i+2] = Math.min(255, Math.round(w * 40));
    packed[4*i+3] = Math.min(255, Math.round(h * 40));
  }
  return packed;
}

const finish = /* glsl */`
  {
    vec2 st = vK13.xy;
    vec2 edges = min(st, 1.0-st) * vK13.zw;
    float d = min(edges.x, edges.y);
    float pixel = max(.001, fwidth(d));
    float nearPane = 1.0 - smoothstep(12., 35., length(vViewPosition));
    if (nearPane > 0.0 && min(vK13.z,vK13.w) > .015) {
      vec3 view = normalize(vViewPosition);
      vec3 up = mat3(viewMatrix) * vec3(0.,1.,0.);
      float reflectedY = dot(reflect(-view, normal), up);
      float grazing = 1.0 - clamp(dot(view, normal), 0., 1.);
      // A wavering horizon bends slightly at each light's margins.
      float ripple = sin(18.*st.x + 3.2*st.y) + .4*sin(47.*st.x - 2.*st.y);
      float sky = smoothstep(-.085,.09,reflectedY + .035*ripple + .11*(st.x-.5));
      vec3 sheen = mix(vec3(.65,.61,.48), vec3(3.2,4.15,4.95), sky);
      sheen *= 1.0 + .11*ripple + .52*grazing;
      // A dark reveal, then the pale putty against the glazing bars.
      float bead = 1.0 - smoothstep(.009-pixel*.5, .009+pixel*.5, d);
      bead *= 1.0 - smoothstep(.01,.035,pixel);
      sheen *= .23 + .77 * smoothstep(.008,.037,d);
      sheen = mix(sheen,vec3(5.6,4.1,3.25),bead);
      // Multiply the lit glass, so the finish goes dark with the room.
      outgoingLight *= mix(vec3(1.),sheen,nearPane);
      diffuseColor.a = mix(diffuseColor.a, min(.55, diffuseColor.a *
        (1.0 + .63*grazing*grazing + .32*sky + 1.2*bead)), nearPane);
    }
  }
`;

export function patchGlasshouse(material) {
  const hooks = captureHooks(material), prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey(), key = 'k13-panes-v1';
  const vary = 'varying vec4 vK13;\n';
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    shader.vertexShader = 'attribute vec4 _k13;\n' + vary + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vK13 = _k13 * vec4(1.,1.,6.375,6.375);');
    shader.fragmentShader = vary + shader.fragmentShader
      .replace('#include <opaque_fragment>', finish + '#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => priorKey + '|' + key;
  registerPatch(material, hooks, key, {});
}
