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
    shader.fragmentShader = shader.fragmentShader.replace(at, /* glsl */`{
  // how squarely this card faces the eye: its face normal (screen derivatives) on the view ray
  vec3 chiLsFn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  float chiLsFace = abs(dot(chiLsFn, normalize(vViewPosition)));
  diffuseColor.a *= mix(0.3, 1.0, smoothstep(0.07, 0.42, chiLsFace));
#ifdef USE_MAP
  // a spray darkens toward its twig, which is the crown's inside: the leaves a crown holds in its
  // own shade. The atlas's tile v runs from the twig's foot (0) to the spray's tip (1).
  float chiLsV = fract(vMapUv.y * ${LEAF_ROWS.toFixed(1)});
  diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.08, 0.8, chiLsV));
#endif
}
${at}`);
  };
  if (!lowSpec) material.alphaToCoverage = true;
  material.customProgramCacheKey = () => `${priorKey}|leaf-soft-4147-${lowSpec}`;
  material.needsUpdate = true;
  return true;
}
