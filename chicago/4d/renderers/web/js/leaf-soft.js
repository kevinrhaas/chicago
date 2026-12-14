/**
 * T-4147 (the owner's 1871 walk, 2026-12-11: close up and from the air the trees are "flat,
 * hard-edged leaf cards"). Two changes to the grown trees' leaves, every year (the leaf material
 * is shared: tree-instances.js `createGrownTreeMaterials`, and street-canopy.js's copies of it):
 *
 *  - A card seen edge-on gives up its leaves. A spray painted on a flat quad and turned nearly
 *    side-on to the eye drew as a long hard streak of green across the crown, the clearest sign
 *    of a card. Its alpha is scaled down by how far it is turned (the face's own normal against
 *    the view, from screen derivatives, so no attribute is added), and the alpha test then trims
 *    its sprays from their edges inward until, edge-on, nothing of it is left. The crown reads as
 *    the cards that face the eye: leaves, not blades.
 *  - Where the page is drawn with multisampling, the cut-out's edge is antialiased
 *    (alpha-to-coverage): each leaf's rim is a soft step across the pixel instead of a stair.
 *    Without multisampling the cut is exactly the alpha test's, as before.
 *  - Each spray is shaded darker toward its twig, where it sits inside the crown, so a crown
 *    reads as a mass with its own shade in it rather than as flat cards lit alike.
 *
 * No texture, attribute, pass or render target is added; the phone's tier (`lowSpec`) keeps
 * its leaves as they were but for the edge-on trim, which costs two derivatives and a dot.
 */
import { seasonUniforms } from './season.js';
// A blade is packed into the negative half of U. Keep the same silhouette
// in colour, depth and distance. UV >= 0 continues to use the atlas.
export function patchBlade(material) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader,renderer) => {
    prior(shader,renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
vec4 bladeBase = diffuseColor;
#include <map_fragment>
#ifdef USE_MAP
if (vMapUv.x < -.5) {
  float family = floor((-vMapUv.x+1.5)*.5);
  vec2 st = vec2(vMapUv.x + 2.*family, vMapUv.y);
  float x = abs(st.x*2.-1.), t = st.y;
  float arc = max(.0, sin(3.14159265*t));
  float teeth = sin(120.*t+st.x*2.)*.035;
  float rim = pow(arc, family<1.5 ? .78 : .58) * (.94+teeth+.2*(.45-t));
  if (family > 2.5) rim = sqrt(arc)*(.89+.085*cos(7.*atan(t-.43,st.x-.5)))+.015;
  if (x>rim) discard;
  float rib = 1.-smoothstep(.008,.052,x);
  float veins = 1.-smoothstep(.015,.085,abs(fract(7.*(t-.21*x)+.5)-.5));
  float speckle = sin(47.*t+3.*sin(21.*x))*sin(24.*x+6.*t);
  float k = (.58+.25*t+.16*x+.2*rib+.095*veins+.034*speckle)*(st.x<.5 ? .93 : 1.);
  sampledDiffuseColor = vec4(k*.93,k,k*.82,1.);
  diffuseColor = bladeBase*sampledDiffuseColor;
}
#endif
`);
  };
  material.customProgramCacheKey=()=>key+'|blade';
}

const softened = new WeakSet();
/** tree-model.js LEAF_GRID's rows: the leaf atlas is four tiles across and six down. */
const LEAF_ROWS = 6;

export function patchLeafSoft(material, { lowSpec = false } = {}) {
  if (!material?.isMeshStandardMaterial || softened.has(material)) return false;
  softened.add(material);
  const prior = material.onBeforeCompile;
  const isDefaultKey = material.customProgramCacheKey === Object.getPrototypeOf(material).customProgramCacheKey
    && !Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = isDefaultKey ? String(prior) : material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior.call(material, shader, renderer);
    const at = '#include <alphatest_fragment>';
    if (!shader.fragmentShader.includes(at)) return;
    shader.uniforms.chiCanopySnow = seasonUniforms.uChiSnow;
    shader.fragmentShader = 'float chiMembrane = 1.0;\nuniform float chiCanopySnow;\n' + shader.fragmentShader.replace(at, /* glsl */`{
  // how squarely this card faces the eye: its face normal (screen derivatives) on the view ray
  vec3 chiLsFn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  float chiLsFace = abs(dot(chiLsFn, normalize(vViewPosition)));
  diffuseColor.a *= mix(0.3, 1.0, smoothstep(0.07, 0.42, chiLsFace));
#ifdef USE_MAP
  // a spray darkens toward its twig, which is the crown's inside: the leaves a crown holds in its
  // own shade. The atlas's tile v runs from the twig's foot (0) to the spray's tip (1).
  float chiLsV = vMapUv.x < 0. ? vMapUv.y : fract(vMapUv.y * ${LEAF_ROWS.toFixed(1)});
  float exposed = smoothstep(.04,.88,chiLsV);
  diffuseColor.rgb *= mix(.57,1.09,exposed);
  // Pigment and coverage are already available from the single atlas read.
  // Thinner edges transmit more light. The dark inner twig stays matte.
  float edge = 1.0 - sampledDiffuseColor.a;
  float blade = smoothstep(.04,.56,sampledDiffuseColor.g);
  chiMembrane = (.34+.87*blade+.38*edge)*(.66+.55*exposed);
  diffuseColor.rgb *= mix(vec3(.83,.94,.89),vec3(1.11,1.04,.94),blade);
#endif
}
${at}`).replace('#include <normal_fragment_maps>', `
#include <normal_fragment_maps>
if (chiCanopySnow > .0) {
  float cover = smoothstep(.36,.92,(normal*mat3(viewMatrix)).y)*chiCanopySnow;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.74,.80,.85),cover);
  chiMembrane *= 1.-cover;
}
roughnessFactor = clamp(.89-.24*chiMembrane,.47,.96);
`);
  };
  if (!lowSpec) material.alphaToCoverage = true;
  material.customProgramCacheKey = () => `${priorKey}|leaf-soft-4147-${lowSpec}`;
  material.needsUpdate = true;
  return true;
}
