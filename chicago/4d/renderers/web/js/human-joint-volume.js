// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-joint-volume.js — a bent knee, hip or elbow keeps its thickness (T-4306, People H20).
 *
 * A person's skin and clothes are drawn by linear blend skinning: a point weighted to both bones of
 * a joint is put at the average of where each bone would take it. Bent, the two places are apart and
 * the average lies on the chord between them, nearer the joint than either: the joint thins as it
 * bends, a knee or a hip bent square to 0.71-0.73 of its bind distance from the joint's centre, a
 * folded elbow to 0.78 (tools/test_human_joints.mjs). A real joint turns its flesh along the arc.
 *
 * So, after the average, a point weighted to the two bones of one of these joints (HINGES) is moved
 * straight out from the joint's centre, GIVE of the way to the distance it has in the bind pose. One weighted
 * to a single bone is already at that distance, so nothing changes but where a bend thins it, and
 * nothing at all in the bind pose. One that other bones carry too (the groin, the small of the back)
 * is corrected less, by SHARE. Skin and every layer over it are moved by the same rule about the same
 * centre, so a trouser leg fills out with the knee in it. The other joints are left alone: a
 * shoulder hangs from three bones, and a wrist's turn is human-joints.js's.
 *
 * It is done where the skin is (three.js's `skinning_vertex` chunk, so the drawn figure, its shadow
 * and its outline agree), and costs a blended point one to nine texel reads and any other none. The
 * joints' centres ride in the spare end of the skeleton's own bone texture, after a mark (MARK) no
 * other skeleton has there, so a horse or a crowd body skinned by the same chunk is drawn as before.
 *
 * No bone, weight or point changes. `VOLUME.on = false` before the first figure (`?joints=thin`)
 * draws them as they were.
 */
import * as THREE from 'three';

/** The joints: the child bone (its head is the centre), the bones across it, and how far from the centre
 * (metres) a point is the limb's (`near`) and no longer it (`far`): a coat's tail or a skirt hangs from
 * the same two bones a hand's breadth away and more, and moved out like the limb it grew longer. Indices are the
 * 56-joint contract's (docs/HUMAN-ASSET-CONTRACT.md), checked by name before a skeleton is marked. */
export const HINGES = Object.freeze([
  ['calf_l', 49, ['thigh_l', 48], 0.09, 0.13], ['calf_r', 53, ['thigh_r', 52], 0.09, 0.13],
  ['thigh_l', 48, ['pelvis', 1, 'spine_01', 2], 0.13, 0.19], ['thigh_r', 52, ['pelvis', 1, 'spine_01', 2], 0.13, 0.19],
  ['lowerarm_l', 12, ['upperarm_l', 11], 0.08, 0.12], ['lowerarm_r', 31, ['upperarm_r', 30], 0.08, 0.12],
].map(([bone, id, over, near, far]) => Object.freeze({ bone, id, near, far, over: Object.freeze([over[0], over[2]].filter(Boolean)), overIds: Object.freeze([over[1], over[3] ?? over[1]]) })));
/** The weight of a joint's own bones on a point from which it is corrected, and wholly; the most a
 * point is moved out (a joint folded flat is not blown up); and how much of the lost thickness is
 * given back: given all of it, a knee's skin came through the straight sides of a stocking drawn
 * with fewer points. */
export const SHARE = Object.freeze({ from: 0.7, whole: 0.95 }), MOST = 2, GIVE = 0.5;
const MARK = 4306, TEXELS = 8;
export const VOLUME = { on: !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('joints') === 'thin') };

const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));
const GLSL = `
#ifdef USE_SKINNING
  if ( skinWeight.x < 0.999 ) {
    // T-4306: a bent joint keeps its thickness (human-joint-volume.js).
    int chiS = textureSize( boneTexture, 0 ).x;
    if ( chiS >= ${TEXELS} && texelFetch( boneTexture, ivec2( chiS - ${TEXELS}, chiS - 1 ), 0 ).x == ${f(MARK)} ) {
      // Each joint: its bone, the two across it, and how far out it ends (HINGES); one loop, not a
      // copy for each, because every kind of cloth builds this again (twice the build time before).
      const vec4 chiH[ ${HINGES.length} ] = vec4[ ${HINGES.length} ]( ${HINGES.map((h) => `vec4( ${[h.id, ...h.overIds, h.far].map(f).join(', ')} )`).join(', ')} );
      const float chiN[ ${HINGES.length} ] = float[ ${HINGES.length} ]( ${HINGES.map((h) => f(+(h.far - h.near).toFixed(6))).join(', ')} );
      for ( int i = 0; i < ${HINGES.length}; i ++ ) {
        vec4 h = chiH[ i ];
        float wc = dot( vec4( equal( skinIndex, vec4( h.x ) ) ), skinWeight );
        if ( wc == 0.0 ) continue;
        float wp = dot( min( vec4( equal( skinIndex, vec4( h.y ) ) ) + vec4( equal( skinIndex, vec4( h.z ) ) ), 1.0 ), skinWeight );
        float a = clamp( ( wc + wp - ${f(SHARE.from)} ) / ${f(+(SHARE.whole - SHARE.from).toFixed(6))}, 0.0, 1.0 );
        if ( wp == 0.0 || a == 0.0 ) continue;
        vec3 c0 = texelFetch( boneTexture, ivec2( chiS - ${TEXELS - 1} + i, chiS - 1 ), 0 ).xyz;
        mat4 bm = getBoneMatrix( h.x );
        vec3 c1 = ( bm * vec4( c0, 1.0 ) ).xyz, off = skinned.xyz - c1;
        float r0 = distance( skinVertex.xyz, c0 ) * length( bm[ 0 ].xyz );
        a *= ${f(GIVE)} * clamp( ( h.w - r0 ) / chiN[ i ], 0.0, 1.0 );
        skinned.xyz = c1 + off * mix( 1.0, clamp( r0 / max( length( off ), 1e-6 ), 1.0, ${f(MOST)} ), a );
      }
    }
  }
#endif
`;
const AT = 'transformed = ( bindMatrixInverse * skinned ).xyz;';
if (VOLUME.on && THREE.ShaderChunk?.skinning_vertex?.includes(AT) && !THREE.ShaderChunk.skinning_vertex.includes(`== ${f(MARK)}`)) {
  THREE.ShaderChunk.skinning_vertex = THREE.ShaderChunk.skinning_vertex.replace(AT, `#endif\n${GLSL.trim()}\n#ifdef USE_SKINNING\n\t${AT}`);
}

/** The joints' centres in the skin's bind frame (where skinVertex is), a row per hinge, or null for another rig. */
export function hingeCentres(skeleton) {
  const m = new THREE.Matrix4(), out = [];
  for (const h of HINGES) {
    if (skeleton.bones[h.id]?.name !== h.bone || h.over.some((n, i) => skeleton.bones[h.overIds[i]]?.name !== n)) return null;
    out.push(new THREE.Vector3().setFromMatrixPosition(m.copy(skeleton.boneInverses[h.id]).invert()));
  }
  return out;
}

/** Mark every person's skeleton under `scene`. Returns how many carry the joints' centres. */
export function keepJointVolume(scene) {
  if (!VOLUME.on || !scene) return 0;
  let n = 0;
  const seen = new Set();
  scene.traverse((o) => {
    const k = o.isSkinnedMesh ? o.skeleton : null;
    if (!k || seen.has(k)) return;
    seen.add(k);
    if (Object.hasOwn(k, 'computeBoneTexture')) { n++; return; }
    const at = hingeCentres(k);
    if (!at) return;
    // Written each time the texture is made (the renderer makes it, and again after a dispose).
    k.computeBoneTexture = function computeBoneTexture() {
      THREE.Skeleton.prototype.computeBoneTexture.call(this);
      const M = this.boneMatrices, size = this.boneTexture.image.width, first = size * size - TEXELS;
      if (size >= TEXELS && this.bones.length * 4 <= first) {
        M[first * 4] = MARK;
        at.forEach((c, i) => c.toArray(M, (first + 1 + i) * 4));
        this.boneTexture.needsUpdate = true;
      }
      return this;
    };
    if (k.boneTexture) { k.boneTexture.dispose(); k.computeBoneTexture(); }
    n++;
  });
  return n;
}

const _c = new THREE.Vector3();
/**
 * The same rule on the CPU, for a point at `v` (skin's bind frame) drawn at `out` by linear blend
 * skinning: `index` and `weight` its four bones, `matrix(i)` a bone's matrix elements as the
 * renderer has them, `centres` from hingeCentres. Moves `out`. (tools/test_human_joints.mjs)
 */
export function keepPoint(v, out, index, weight, matrix, centres) {
  HINGES.forEach((h, i) => {
    let wc = 0, wp = 0;
    for (let k = 0; k < 4; k++) { if (index[k] === h.id) wc += weight[k]; else if (h.overIds.includes(index[k])) wp += weight[k]; }
    let a = Math.min(1, Math.max(0, (wc + wp - SHARE.from) / (SHARE.whole - SHARE.from)));
    if (!(wc > 0 && wp > 0 && a > 0)) return;
    const e = matrix(h.id), c0 = centres[i];
    _c.set(e[0] * c0.x + e[4] * c0.y + e[8] * c0.z + e[12], e[1] * c0.x + e[5] * c0.y + e[9] * c0.z + e[13], e[2] * c0.x + e[6] * c0.y + e[10] * c0.z + e[14]);
    const r0 = v.distanceTo(c0) * Math.hypot(e[0], e[1], e[2]), k = r0 / Math.max(out.distanceTo(_c), 1e-6);
    a *= GIVE * Math.min(1, Math.max(0, (h.far - r0) / (h.far - h.near)));
    out.sub(_c).multiplyScalar(1 + a * (Math.min(MOST, Math.max(1, k)) - 1)).add(_c);
  });
  return out;
}
