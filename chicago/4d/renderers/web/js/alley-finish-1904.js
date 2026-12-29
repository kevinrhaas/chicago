// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * T-4776–79, T-4782–83. The K12 service buildings have actual separate
 * stone courses, glazed lights, bars, door leaves and straps, all flat
 * colours. Keep those shapes. Within one material family draw the brick
 * bond, worn sash bevel, recessed glass, heel stains and strap pins in
 * the nearest few metres. These finishes are reconstructed (L-k12-coach-house-kit-2320).
 * No assumption about the contents of a particular room.
 */
import * as THREE from 'three';
import { captureHooks, registerPatch } from './batch-material.js';

const roles = new Map([
  ['k12_brick', 1], ['k12_rubbed_brick', 2], ['k12_painted_timber', 3],
  ['k12_white_sash', 4], ['k12_glass', 5], ['k12_wrought_iron', 6],
]);
export const alleyRole = name => roles.get(name) ?? 0;
const key = 'alley-k12-v1';

// Four bytes per vertex only on these pieces. The kit emits the pane,
// sash and iron faces as separate quads. Derive their own frame rather
// than relying on a particular order of the four corners. Irregular ends
// keep their plain finish.
function surfaceData(geo, role) {
  const p = geo.getAttribute('position'), ix = geo.getIndex();
  const data = new Uint8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) data[i * 4] = role;
  if (role >= 4 && ix) for (let j = 0; j + 5 < ix.count; j += 6) {
    const ids = new Set(ix.array.subarray(j, j + 6));
    if (ids.size !== 4) continue;
    const vs = [...ids];
    const span = f => Math.max(...vs.map(f)) - Math.min(...vs.map(f));
    const X = i => p.getX(i), Y = i => p.getY(i), Z = i => p.getZ(i);
    const U = span(X) > span(Z) ? X : Z;
    const w = span(U), h = span(Y);
    if (w < .01 || h < .01 || (role === 6 && (w < .2 || h > .12))) continue;
    const left = Math.min(...vs.map(U)), bottom = Math.min(...vs.map(Y));
    for (const i of vs) {
      data[i * 4 + 1] = Math.round(255 * (U(i) - left) / w);
      data[i * 4 + 2] = Math.round(255 * (Y(i) - bottom) / h);
      data[i * 4 + 3] = Math.max(1, Math.min(255, Math.round(16 * w / h)));
    }
  }
  geo.setAttribute('_alley', new THREE.Uint8BufferAttribute(data, 4, true));
}

const finish = /* glsl */`
  {
    float alleyFade = 1.0 - smoothstep(9.0, 26.0, length(vViewPosition));
    float alleyPx = max(fwidth(vAlleyWall.x), fwidth(vAlleyWall.y));
    if (alleyFade > 0.0) {
      float role = floor(vAlley.x + .5);
      vec2 st = vAlley.yz;
      vec2 p = vAlleyWall;
      vec3 paint = diffuseColor.rgb;
      if (role < 3.5) {
        float wash = .48 + .23 * sin(5.1*p.x) + .18 * sin(27.4*p.x + 2.2*p.y) + .1 * sin(58.0*p.x);
        float damp = 1.0 - smoothstep(.015, .21 + .48 * wash, p.y);
        paint *= mix(vec3(1.0), vec3(.43,.37,.31), damp);
        paint *= mix(.52, 1.0, smoothstep(0.0, .09, p.y));
        if (role < 1.5) {
          // Running bond on the common brick, leaving the radial arch
          // pieces and stone trim free of horizontal mortar joints.
          vec2 tile = p / vec2(.215, .071);
          tile.x += .5 * mod(floor(tile.y), 2.0);
          vec2 f = fract(tile);
          vec2 edge = min(f, 1.0-f) * vec2(.215, .071);
          vec3 mixKey = fract(floor(tile).xyx * vec3(.1031, .1030, .0973));
          mixKey += dot(mixKey, mixKey.yzx + 33.33);
          float hash = fract((mixKey.x + mixKey.y)*mixKey.z);
          paint *= vec3(.68,.59,.52) + hash * vec3(.37,.28,.27);
          float d = min(edge.x,edge.y);
          float blur = max(.003, min(.015, alleyPx*.5));
          float joint = 1.0 - smoothstep(.004-blur,.004+blur,d);
          paint = mix(paint, vec3(.48,.415,.335)*(1.0-.63*damp), joint*.81);
          paint *= 1.0 - .26 * (1.0 - smoothstep(.006,.018,alleyPx)) * smoothstep(.003,.008,d) * (1.0-smoothstep(.008,.013,d)) * step(.5,f.y);
        } else if (role > 2.5) {
          // Painted leaves with vertical boards and a weathered bottom.
          float board = fract(p.x/.143);
          paint *= .91 + .07*wash + .04*sin(123.0*p.x+sin(5.0*p.y));
          paint *= .49 + .51*smoothstep(0.0,.045,min(board,1.0-board));
        }
      } else if (vAlley.w > .5) {
        vec2 edge = min(st,1.0-st);
        if (role < 4.5) {
          float bead = vAlley.w < 16.0 ? st.x : st.y;
          paint *= .51 + .49 * smoothstep(.0,.19,min(bead,1.0-bead))
                   + .15 * (1.0-smoothstep(.0,.1,abs(bead-.22)));
        } else if (role < 5.5) {
          vec3 N = normalize(vNormal), V = normalize(vViewPosition);
          vec3 up = mat3(viewMatrix) * vec3(0.0,1.0,0.0);
          vec3 ray = reflect(-V, N);
          float sky = smoothstep(-.08,.33,dot(ray,up));
          float side = dot(ray, cross(N,up));
          // A shallow, dark backing behind the sash and a cool sky sheen.
          vec2 rear = st + vec2(side,-dot(V,up))*.16;
          paint *= .4 + .46 * smoothstep(0.0,.18,min(min(rear.x,rear.y),min(1.0-rear.x,1.0-rear.y)));
          paint += vec3(.105,.16,.215) * sky * (.89 + .11*sin(8.0*st.x + 3.1*st.y));
          paint *= .49 + .51 * smoothstep(.0,.09,min(edge.x,edge.y));
        } else {
          // Bolt heads on the two ends of each existing long strap.
          vec2 pin = vec2(edge.x * vAlley.w / 16.0 - .64, st.y - .5);
          paint *= .62 + .76 * smoothstep(.72,.94,st.y);
          paint += vec3(.19,.14,.09) * (1.0 - smoothstep(.1,.22,length(pin)));
        }
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, paint, alleyFade);
    }
  }
`;

export function finishAlley(material, geo, role) {
  if (!role) return;
  surfaceData(geo, role);
  if (material.userData.alleyFinish) return;
  const hooks = captureHooks(material), prior = material.onBeforeCompile;
  const oldKey = material.customProgramCacheKey();
  material.userData.alleyFinish = key;
  const vary = 'varying vec4 vAlley; varying vec2 vAlleyWall;\n';
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    shader.vertexShader = 'attribute vec4 _alley;\n' + vary + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAlley = _alley * vec4(255., 1., 1., 255.);
        vAlleyWall = vec2(abs(normal.x) > abs(normal.z) ? position.z : position.x, position.y);
        #ifdef USE_BATCHING
          // buildings.js puts the metre scale of its packed positions here.
          vAlleyWall *= length(batchingMatrix[0].xyz);
        #endif`);
    shader.fragmentShader = vary + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>' + finish);
  };
  material.customProgramCacheKey = () => oldKey + '|' + key;
  registerPatch(material, hooks, key, {});
}
