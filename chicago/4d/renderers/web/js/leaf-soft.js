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
import { WET_UNIFORMS } from './rain-wet.js';
import { seasonUniforms } from './season.js';
// A blade is packed into the negative half of U. Keep the same silhouette
// in colour, depth and distance. UV >= 0 continues to use the atlas.
export function patchBlade(material) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader,renderer) => {
    prior(shader,renderer);
    shader.fragmentShader = 'float chiVeinHeight = 0.; float chiTissue = 1.;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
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
  float theta = atan(t-.43,st.x-.5);
  if (family>7.5) rim = sqrt(arc)*(.77+.22*cos(5.*theta-1.57))+teeth;
  else if (family>6.5) rim = pow(arc,.81)*(.93+teeth);
  else if (family>5.5) rim = sqrt(arc)*(.79+.17*cos(26.*t+st.x*1.2)+.21*(t-.5));
  else if (family>4.5) rim = min(1.,t*8.)*pow(1.-t,.92)*1.13+teeth;
  else if (family>3.5) rim += .02*sin(t*240.)+.073*(st.x-.5)*(1.-t);
  else if (family>2.5) rim = sqrt(arc)*(.89+.085*cos(7.*theta))+.015;
  // The same small nick remains in the colour and shadow silhouettes.
  float bite = length((st-vec2(.94,.38)) * vec2(1.,1.22));
  if (family<3.5 && bite<.043 && t>.35) discard;
  if (x>rim) discard;
  float rib = 1.-smoothstep(.008,.052,x);
  float y = t-.24*x+.067*x*x;
  float veins = 1.-smoothstep(.01,.073,abs(fract(7.*y+.5)-.5));
  float small = 1.-smoothstep(.02,.11,abs(fract(27.*y+3.*x)-.5));
  float fine = 1.-smoothstep(.01,.05,fwidth(t));
  veins = (veins+.39*small)*fine;
  float speckle = sin(47.*t+3.*sin(21.*x))*sin(24.*x+6.*t);
  float k = (.58+.25*t+.16*x+.2*rib+.095*veins+.034*speckle)*(st.x<.5 ? .93 : 1.);
  sampledDiffuseColor = vec4(k*.93,k,k*.82,1.);
  // Shallow folded lamina. Carry one height through the standard
  // material so the raised veins actually catch a moving light.
  chiVeinHeight = .00044*rib + .00012*veins + .00013*speckle + .0019*x*x*arc;
  chiTissue = (.85+.27*x) * (1.-.36*rib-.17*veins);
  if (!gl_FrontFacing) sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,
    vec3(k*.95,k*1.08,k*.96),.67);
  float spot = fine*smoothstep(.86,.99,speckle)*smoothstep(.54,.78,x);
  sampledDiffuseColor.rgb *= mix(vec3(1.),vec3(.93,.46,.18),spot);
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
    // Street-canopy clones can also use this softening on plain atlas
    // cards. Only the individual-leaf pass supplies a relief height.
    const relief = !lowSpec && shader.fragmentShader.includes('float chiVeinHeight =');
    shader.uniforms.chiCanopySnow = seasonUniforms.uChiBranchSnow;
    shader.uniforms.canopyRain = WET_UNIFORMS.chiWetP;
    shader.uniforms.canopyDew = seasonUniforms.uChiDew;
    shader.uniforms.canopyFrost = seasonUniforms.uChiFrost;
    shader.fragmentShader = 'uniform vec4 canopyRain; uniform float canopyFrost, canopyDew; float chiMembrane = 1.0;\nuniform float chiCanopySnow;\n' + shader.fragmentShader.replace(at, /* glsl */`{
  // how squarely this card faces the eye: its face normal (screen derivatives) on the view ray
  vec3 chiLsFn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  float chiLsFace = abs(dot(chiLsFn, normalize(vViewPosition)));
  diffuseColor.a *= mix(0.3, 1.0, smoothstep(0.07, 0.42, chiLsFace));
#ifdef USE_MAP
  // a spray darkens toward its twig, which is the crown's inside: the leaves a crown holds in its
  // own shade. The atlas's tile v runs from the twig's foot (0) to the spray's tip (1).
  float chiLsV = vMapUv.x < 0. ? vMapUv.y : fract(vMapUv.y * ${LEAF_ROWS.toFixed(1)});
  float exposed = smoothstep(.04,.88,chiLsV);
  diffuseColor.rgb *= mix(.46,1.11,exposed);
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
${relief ? `
#ifdef USE_MAP
  // Screen-space height derivatives in metres. Compute before the
  // distance branch to keep neighbouring raster samples in lockstep.
  vec3 tx = dFdx(-vViewPosition), ty = dFdy(-vViewPosition);
  vec2 chiSlope = vec2(dFdx(chiVeinHeight),dFdy(chiVeinHeight));
  if (vMapUv.x < -.5) {
    vec3 s = cross(ty,normal), t = cross(normal,tx);
    float det = dot(tx,s);
    float nearBlade = 1.-smoothstep(1.5,6.,length(vViewPosition));
    vec3 grad = (chiSlope.x*s+chiSlope.y*t)*sign(det)/max(abs(det),1.e-9);
    normal = normalize(normal - nearBlade * grad / (1.+length(grad)));
    chiMembrane *= chiTissue;
  }
#endif` : ''}
if (chiCanopySnow > .0) {
  vec3 outward = (normal*mat3(viewMatrix))*(gl_FrontFacing ? 1. : -1.);
  float cover = smoothstep(.29,.9,outward.y)*chiCanopySnow;
#ifdef USE_MAP
  // Snow catches in hollows. Keep the pattern fixed to the blade.
  cover *= .85 + .15*sin(vMapUv.y*41.+sin(vMapUv.x*53.));
#endif
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.74,.80,.85),cover);
  chiMembrane *= 1.-cover;
}
roughnessFactor = clamp(.89-.24*chiMembrane,.47,.96);
#ifdef USE_MAP
if (canopyRain.x+canopyFrost+canopyDew>.001 && dot(vViewPosition,vViewPosition)<144.) {
  float sky = clamp((normal*mat3(viewMatrix)).y,.0,1.);
  vec2 uv = vMapUv * (vMapUv.x<0. ? vec2(11.,17.) : vec2(142.,173.));

  // Rain beads take paths toward the tip and join the next bead.
  // Dry mornings keep the smaller static dew, with no moving film.
  float flow = canopyRain.x * (1.-.7*sky);
  float run = fract(canopyRain.z*.5+fract(floor(uv.x)*.719));
  uv.y -= flow*run*run*2.1;
  vec2 jitter = fract(floor(uv)*mat2(.171,.643,.738,.378))-.5;
  vec2 delta = fract(uv)-.5-.62*jitter;
  delta.y *= 1.-.47*flow;
  float drop = (1.-smoothstep(.04,.14,length(delta)))*(1.-smoothstep(.15,.7,fwidth(uv.y)));
  float wet = (.28+.72*sky)*max(canopyRain.x,canopyDew*drop);
  roughnessFactor = max(.14,roughnessFactor-wet*(.23+.5*drop));
  vec3 dome = vec3(delta,0.);
  normal = normalize(normal+(dome-normal*dot(dome,normal))*wet*drop*4.);
  diffuseColor.rgb *= 1.-.16*wet;
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.71,.79,.83),sky*canopyFrost*(.11+.56*drop));
}
#endif
`);
  };
  if (!lowSpec) material.alphaToCoverage = true;
  material.customProgramCacheKey = () => `${priorKey}|leaf-soft-4147-${lowSpec}`;
  material.needsUpdate = true;
  return true;
}
