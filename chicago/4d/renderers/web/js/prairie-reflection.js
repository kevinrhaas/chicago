// SPDX-License-Identifier: GPL-3.0-or-later
// T-4692. A single plane of a local reflection box, facing east from
// Glessner's Prairie Avenue windows. The anchor and lot are documented in
// data/scenes/1904.json. Draw an orthographic image of ONLY loaded buildings,
// once, directly from their visible exterior triangles. Each texel stores
// linear base color and depth. No scene draw or image-file dependency.
import * as THREE from 'three';
import { onDaylight } from './time-of-day.js';

const W = 256, H = 96, scale = 2.5;
const X = 1411, Z = 3178, Y = -2, DEPTH = 60;
const LIMIT = new THREE.Box3(new THREE.Vector3(X, Y, Z), new THREE.Vector3(X+DEPTH, Y+H/scale, Z+W/scale));

export function bakeFronts(groups, placements) {
  const pixels = new Uint8Array(W * H * 4);
  const depth = new Float32Array(W * H).fill(Infinity);
  const box = new THREE.Box3(), a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  let drawn = 0;
  function project(out, pos, index, frame) {
    out.fromBufferAttribute(pos, index).applyMatrix4(frame);
    out.set((out.z - Z) * scale, (out.y - Y) * scale, out.x - X);
  }
  // Rasterize both windings. The nearest surface on x wins.
  function triangle(color) {
    const u = b.x-a.x, v = b.y-a.y, s = c.x-a.x, t = c.y-a.y;
    const det = u*t - v*s;
    if (Math.abs(det) < .0001) return;
    const x0 = Math.max(0, Math.floor(Math.min(a.x,b.x,c.x)));
    const x1 = Math.min(W-1, Math.floor(Math.max(a.x,b.x,c.x)));
    const y0 = Math.max(0, Math.floor(Math.min(a.y,b.y,c.y)));
    const y1 = Math.min(H-1, Math.floor(Math.max(a.y,b.y,c.y)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = x+.5-a.x, dy = y+.5-a.y;
      const p = (dx*t - dy*s) / det, q = (dy*u - dx*v) / det;
      if (p < 0 || q < 0 || p+q > 1) continue;
      const z = a.z + p*(b.z-a.z) + q*(c.z-a.z);
      const i = y*W+x;
      if (z < 0 || z > DEPTH || z >= depth[i]) continue;
      if (!Number.isFinite(depth[i])) drawn++;
      depth[i] = z;
      pixels[4*i] = color[0]; pixels[4*i+1] = color[1]; pixels[4*i+2] = color[2];
      pixels[4*i+3] = 1 + Math.round(254*z/DEPTH);
    }
  }
  for (const { material, entries } of groups.values()) {
    if (material.transparent || material.alphaTest || material.transmission) continue;
    for (const { geo, record, base, factors, bodyRole } of entries) {
      const frame = placements.get(record.id);
      if (!frame || record.id === 'glessner_house' || record.sidecar?.documented_range?.drawn_only_within) continue;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!box.copy(geo.boundingBox).applyMatrix4(frame).intersectsBox(LIMIT)) continue;
      const color = base.map((k,i) => Math.round(255 * Math.min(.64, Math.max(.01, k*factors[i]))));
      const pos = geo.getAttribute('position'), ix = geo.index.array;
      for (let i=0; i<ix.length; i+=3) {
        project(a,pos,ix[i],frame); project(b,pos,ix[i+1],frame); project(c,pos,ix[i+2],frame);
        triangle(bodyRole === 'glass' ? GLASS : color);
      }
    }
  }
  if (!drawn) return null;
  const map = new THREE.DataTexture(pixels, W, H);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
const GLASS = [12, 16, 19];

// Reflect the tilted historical pane normal. The first intersection with
// the projection plane reads approximate depth for a second, corrected hit.
// Suppress out-of-bounds, far, back-face and horizon samples.
const reflection = /* glsl */`
  {
    vec3 pw = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 nw = inverseTransformDirection(normal, viewMatrix);
    vec3 rw = reflect(-inverseTransformDirection(normalize(vViewPosition), viewMatrix), nw);
    float w = smoothstep(.72,.92,nw.x) * smoothstep(.22,.43,rw.x)
            * (1.0-smoothstep(25.0,48.0,length(vViewPosition))) * uPrairieSun;
    if (w > 0.0 && pw.x < 1395.0 && pw.x > 1380.0 && pw.z > 3215.0 && pw.z < 3243.0) {
      vec2 origin = pw.zy - vec2(${Z}.0,${Y}.0);
      vec2 delta = rw.zy / max(.2, rw.x);
      vec2 k = vec2(${scale/W}, ${scale/H});
      vec2 uv = (origin + (1418.0-pw.x)*delta)*k;
      float d = texture2D(uPrairieFronts,uv).a;
      if (d > 0.0) uv = (origin + (${X}.0 + max(0.0,d*255.0-1.0)*(${DEPTH}.0/254.0) - pw.x)*delta)*k;
      vec4 hit = texture2D(uPrairieFronts,uv);
      vec2 margin = min(uv,1.0-uv);
      w *= smoothstep(0.0,.05,min(margin.x,margin.y)) * smoothstep(0.0,.04,hit.a);
      float f = pow(1.0-clamp(dot(chiV,normal),0.0,1.0),5.0);
      outgoingLight = mix(outgoingLight, hit.rgb * .65, w*(.16+.28*f));
    }
  }
`;

export function reflectPrairie(groups, placements, confidence) {
  const panes = [...groups.values()].filter(b => b.material.userData.glassPanes &&
    b.entries.some(e => e.record.id === 'glessner_house'));
  if (!panes.length) return null;
  const map = bakeFronts(groups, placements);
  if (!map) return null;
  let daylight = 0;
  const off = onDaylight(({ grade }) => { daylight = grade.sunK; });
  const sun = { get value() { return confidence?.enabled ? 0 : daylight; } };
  for (const { material } of panes) {
    const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.uniforms.uPrairieSun = sun;
      shader.uniforms.uPrairieFronts = { value: map };
      shader.fragmentShader = 'uniform sampler2D uPrairieFronts; uniform float uPrairieSun;\n'
        + shader.fragmentShader.replace('#include <opaque_fragment>', reflection + '\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey = () => key + '|prairie-pane';
    material.needsUpdate = true;
  }
  return { dispose() { off(); map.dispose(); } };
}
