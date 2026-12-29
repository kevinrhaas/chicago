// L413, T-4776/77/82/83. Light on the existing carpentry and opaque window
// sheets in openings.py. No new openings or historical hardware claims.
import * as THREE from 'three';
import { captureHooks, registerPatch } from './batch-material.js';

const TYPES = new Set(['fort_structure', 'log_dwelling', 'frame_storefront', 'frame_dwelling', 'frame_tavern']);

export function openingFinish(record, role) {
  if (!['1812', '1835'].includes(String(record?.scene)) || !TYPES.has(record.archetype)) return null;
  if (role === 'glass') return 'glass';
  if (role === 'trim' || (record.archetype === 'log_dwelling' && role === 'door')) return 'wood';
  return null;
}

// The web export reorders triangles. Find both halves by their shared
// diagonal, not index order. Only upright, axis-aligned rectangles in the
// structure's own frame. Keep the zero sentinel on everything else.
// One aligned word per vertex. Width and height to 1 cm, u/v exact at
// corners. No texture coordinates or material maps required.
export function joineryCoordinates(geo, finish) {
  const pos = geo.getAttribute('position'), idx = geo.getIndex().array;
  const bytes = new Uint8Array(pos.count * 4);
  // One rectangular face owns its four corners. Do not borrow a vertex
  // shared by another face (a welded return, for instance).
  const uses = new Uint32Array(pos.count);
  for (const j of idx) uses[j]++;
  const diagonals = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];

    const dx = Math.max(pos.getX(a), pos.getX(b), pos.getX(c)) - Math.min(pos.getX(a), pos.getX(b), pos.getX(c));
    const dz = Math.max(pos.getZ(a), pos.getZ(b), pos.getZ(c)) - Math.min(pos.getZ(a), pos.getZ(b), pos.getZ(c));
    const w = Math.max(dx, dz);
    const bottom = Math.min(pos.getY(a), pos.getY(b), pos.getY(c));
    const h = Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) - bottom;
    if (Math.min(dx, dz) > 0.002 || Math.max(w, h) > 2.55 || Math.min(w, h) < 0.015) continue;
    if (finish === 'wood' ? Math.min(w, h) > 0.135 : Math.min(w, h) < 0.12) continue;
    const across = dx > dz ? 0 : 2;
    const left = Math.min(pos.getComponent(a, across), pos.getComponent(b, across), pos.getComponent(c, across));
    for (let k = 0; k < 3; k++) {
      const l = idx[i + k], r = idx[i + (k + 1) % 3];
      if (Math.abs(pos.getY(l) - pos.getY(r)) < h - 0.002
        || Math.abs(pos.getComponent(l, across) - pos.getComponent(r, across)) < w - 0.002) continue;
      const key = Math.min(l, r) * pos.count + Math.max(l, r);
      const other = diagonals.get(key), t = idx[i + (k + 2) % 3];
      if (other === undefined) diagonals.set(key, t);
      else if (uses[l] === 2 && uses[r] === 2 && uses[t] === 1 && uses[other] === 1
        && Math.abs(Math.abs(pos.getComponent(other, across) - pos.getComponent(t, across)) - w) <= 0.002
        && Math.abs(Math.abs(pos.getY(other) - pos.getY(t)) - h) <= 0.002
        && Math.abs(pos.getComponent(other, 2 - across) - pos.getComponent(t, 2 - across)) <= 0.002) {
        const normals = geo.getAttribute('normal');
        const reverse = across === 0 ? normals.getZ(l) < 0 : normals.getX(l) > 0;
        for (const j of [l, r, t, other]) {
          bytes[4 * j] = (pos.getComponent(j, across) > left + w / 2) !== reverse ? 255 : 0;
          bytes[4 * j + 1] = pos.getY(j) > bottom + h / 2 ? 255 : 0;
          bytes[4 * j + 2] = Math.round(w * 100);
          bytes[4 * j + 3] = Math.round(h * 100);
        }
      }
      break;
    }
  }
  geo.setAttribute('_joinery', new THREE.BufferAttribute(bytes, 4, true));
}

// Opaque as before. Move the shade at the head and sill by the eye's
// elevation above an inferred backing 12 cm behind the pane. A slight
// ripple in the reflected horizon, no bright additive light after dark.
const PANE = /* glsl */`
    vec3 eye = normalize(vViewPosition);
    vec3 upAxis = viewMatrix[1].xyz;
    vec3 paneN = normal;
    float front = max(0.18, dot(eye, paneN));
    float shift = dot(eye, upAxis) * 0.12 / front;
    float height = faceUV.y * sizeM.y - shift;
    float inside = smoothstep(-0.05, 0.16, min(height, sizeM.y - height));
    float ripple = 0.025 * sin(faceUV.x * 16.0 + faceUV.y * 6.0)
                 + 0.013 * sin(faceUV.y * 31.0 - faceUV.x * 5.0);
    float sky = smoothstep(-0.14, 0.22, dot(reflect(-eye, paneN), upAxis) + ripple);
    vec3 light = mix(vec3(0.32, 0.29, 0.24), vec3(0.94, 1.32, 1.63), sky)
               * (0.56 + 0.52 * inside + 0.6 * (1.0 - front));
    float rebate = min(edgeM.x, edgeM.y);
    light *= mix(0.42, 1.0, smoothstep(0.041, 0.09, rebate));
    diffuseColor.rgb *= mix(vec3(1.0), light, amount);
`;

// Worn highlight at the upper arris, darker groove below. A small
// square iron head near either end of a board casing, never on a muntin.
const WOOD = /* glsl */`
    bool upright = sizeM.x < sizeM.y;
    vec2 wh = upright ? sizeM : sizeM.yx;
    vec2 d = upright ? edgeM : edgeM.yx;
    float t = upright ? faceUV.x : faceUV.y;
    float groove = 1.0 - smoothstep(0.0, 0.007, d.x);
    float wear = smoothstep(0.001, 0.006, d.x) * (1.0 - smoothstep(0.006, 0.011, d.x));
    float gain = 1.0 - 0.52 * groove + wear * (0.44 * t - 0.20);
    if (wh.x > 0.075 && wh.y > 0.47) {
      float head = max(abs(d.x - wh.x * 0.50), abs(d.y - 0.043));
      gain *= 0.98 - 0.82 * (1.0 - smoothstep(0.003, 0.006, head)) * (1.0 - smoothstep(3.0, 6.0, distM));
      gain *= 1.0 - 0.23 * (1.0 - smoothstep(0.0, 0.015, d.y));
    }
    diffuseColor.rgb *= mix(1.0, gain, amount);
`;

// The narrow face turns into its reveal over the outer 7 mm. The
// normal changes continuously as the sun moves, without boxing every bar.
const ARRIS = /* glsl */`
  {
    float r = length(vViewPosition);
    if (vOpening.z > 0.0 && r < 9.0) {
      vec3 upAxis = viewMatrix[1].xyz;
      bool vertical = vOpening.z < vOpening.w;
      vec3 axis = vertical ? cross(upAxis, normal) : upAxis;
      // U increases towards the right when viewed from the street.
      vec2 delta = vertical ? vec2(vOpening.x, vOpening.z) : vec2(vOpening.y, vOpening.w);
      float width = min(delta.x, 1.0 - delta.x) * delta.y;
      float strength = 0.35 * (1.0 - smoothstep(0.0, 0.007, width)) * (1.0 - smoothstep(4.5, 9.0, r));
      normal = normalize(normal + axis * sign(delta.x - 0.5) * strength);
    }
  }
`;

export function patchOpening(material, finish) {
  if (!finish || material.userData.earlyOpening) return;
  const hooks = captureHooks(material), prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const id = 'early-opening-v1-' + finish;
  material.userData.earlyOpening = finish;
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    shader.vertexShader = 'attribute vec4 _joinery; varying vec4 vOpening;\n'
      + shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvOpening = vec4(_joinery.xy, _joinery.zw * 2.55);');
    const far = finish === 'glass' ? 24 : 9;
    shader.fragmentShader = 'varying vec4 vOpening;\n' + shader.fragmentShader.replace(
      '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    float distM = length(vViewPosition);
    if (distM < ${far}.0 && vOpening.z > 0.0) {
      float amount = 1.0 - smoothstep(${(far / 2).toFixed(1)}, ${far}.0, distM);
      vec2 faceUV = vOpening.xy, sizeM = vOpening.zw;
      vec2 edgeM = min(faceUV, 1.0 - faceUV) * sizeM;
      ${finish === 'glass' ? PANE : WOOD}
    }
  }`);
    if (finish === 'wood') shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + ARRIS);
  };
  material.customProgramCacheKey = () => key + '|' + id;
  registerPatch(material, hooks, id, { finish, key });
  material.needsUpdate = true;
}
