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
// T-4345. Each half of a distant fork has its own leaf silhouette.
// Unpack it before the map, bump and seasonal reads. Clip the unused
// corners to the tile in colour and in both kinds of shadow pass.
export function patchTufts(material) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader,renderer) => {
    prior(shader,renderer);
    const varying = 'varying vec2 chiTuft;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <uv_vertex>', `
#include <uv_vertex>
chiTuft = vec2(-1.);
#ifdef USE_MAP
if (uv.x > 1.5) {
  vec2 grid = vec2(4.,6.);
  vec2 cell = (uv-vec2(2.,0.))*grid;
  // Expand each half from the common ridge toward its outer tip.
  // Leave a sliver of the transparent margin along the join.
  vec2 f = fract(cell);
  vMapUv = (floor(cell)+.5+f*vec2(1.33,1.26)-vec2(.52,.63))/grid;
  // T-4387. Track the triangle itself separately from the painted
  // leaves. The two ridge vertices run from -1 to 1 and the point
  // opposite them always has the highest U.
  chiTuft = f.x>.5 ? vec2(1.,0.) : vec2(0.,sign(f.y-.5));
  #ifdef USE_BUMPMAP
    vBumpMapUv = vMapUv;
  #endif
}
#endif`);
    // T-4501. Neighbouring fragments still contribute to the face normal
    // and the alpha-to-coverage width. Finish those screen derivatives
    // before discarding a fragment at a tuft's silhouette.
    shader.fragmentShader = varying + 'bool chiCutTuft = false;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
#include <map_fragment>
#ifdef USE_MAP
// A multisampled edge can interpolate just past the common ridge.
// Keep the sentinel for ordinary leaves separate from the cutout.
if (chiTuft.x>-.5) {
  // Let light through along the two straight edges, the point and
  // the ridge. A side view can turn that ridge into the skyline.
  // The tip stays inside the source tile for both slants of the mask.
  float x=chiTuft.x, y=chiTuft.y;
  float u=vMapUv.x*4., v=vMapUv.y*6.;
  // Exposed blades remain at the margins. The deep, dark spaces
  // between them open first. Reuse the atlas read in all three passes.
  float nick=clamp(.83-.94*sampledDiffuseColor.g+.18*sin(39.*u+7.*v)+.16*sin(67.*v-29.*u),0.,1.);
  if (x<0. || x>.65-.16*nick || abs(y)>.8-.81*x-.17*nick || x<(abs(y)-.045)*.34*nick) chiCutTuft = true;
}
#endif
`).replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
if (chiCutTuft) discard;`);
  };
  material.customProgramCacheKey = () => key+'|tufts';
}

// A blade is packed into the negative half of U. Keep the same silhouette
// in colour, depth and distance. UV >= 0 continues to use the atlas.
export function patchBlade(material) {
  patchTufts(material);
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader,renderer) => {
    prior(shader,renderer);
    // One stable identity per blade. lamina() adds .13 times the
    // length coordinate to the shared petiole flex. Recover the base
    // before bending so a hole stays in place in the shadow map too.
    const tag = shader.vertexShader.includes('attribute float aFlex;')
      ? 'aFlex - .13*uv.y' : '0.';
    shader.vertexShader = 'varying float chiBladeId;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      chiBladeId = .5+.5*sin(291.7*(${tag}));`);
    shader.fragmentShader = 'varying float chiBladeId;\nfloat chiVeinHeight = 0.; float chiTissue = 1.;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
vec4 bladeBase = diffuseColor;
#include <map_fragment>
#ifdef USE_MAP
if (vMapUv.x < -.5) {
  float family = floor((-vMapUv.x+1.5)*.5);
  vec2 st = vec2(vMapUv.x + 2.*family, vMapUv.y);
  // A short stalk runs into the midrib. Start at the exact socket
  // and let each blade lean a little to one side as it opens.
  float seed = chiBladeId;
  float stalk = (family==5. || family==8. ? .17 : .085)*(.8+.4*seed);
  float t = max(0.,(st.y-stalk)/(1.-stalk));
  st.x += (seed-.5)*t*(.16-.1*t);
  float x = abs(st.x*2.-1.);
  float arc = max(.0, sin(3.14159265*t));
  // The harder teeth of an elm run in pairs. A willow has much
  // finer teeth, the cottonwood broader scallops.
  float row = family==4. ? 15. : family==5. ? 11. : family==7. ? 26. : 17.;
  float tooth = fract(row*t + .29*st.x + .4*seed);
  float teeth = (.5-abs(tooth-.74)*step(tooth,.74)/.74
                    -max(.0,tooth-.74)/.26)*.089;
  if (family==4.) teeth += .019*sin(12.56637*tooth);
  if (family==7.) teeth *= .45;
  float rim = pow(arc, family<1.5 ? .78 : .58) * (.94+teeth+.2*(.45-t));
  float theta = atan(t-.43,st.x-.5+.00001);
  if (family>7.5) rim = sqrt(arc)*(.77+.22*cos(5.*theta-1.57))+teeth;
  else if (family>6.5) rim = pow(arc,.81)*(.93+teeth);
  else if (family>5.5) rim = sqrt(arc)*(.79+.17*cos(26.*t+st.x*1.2)+.21*(t-.5));
  else if (family>4.5) rim = min(1.,t*8.)*pow(1.-t,.92)*1.13+teeth;
  else if (family>3.5) rim += .02*sin(t*240.)+.073*(st.x-.5)*(1.-t);
  else if (family>2.5) rim = sqrt(arc)*(.89+.085*cos(7.*theta))+.015;
  // Interrupted margins and occasional internal holes. A subset of
  // blades on a shoot are whole, even among the oldest leaves.
  rim *= 1.-.038*seed + .045*(seed-.5)*sin(15.*t);
  vec2 hole = vec2(.23+.54*fract(seed*6.17),.26+.39*fract(seed*13.));
  float wound = length((st-hole)*vec2(1.,1.41));
  if (seed>.85 && wound<.032) discard;
  float bite = length((st-vec2(.94,.38)) * vec2(1.,1.22));
  if (seed<.18 && bite<.079-seed*.16 && t>.30) discard;
  float neck = smoothstep(stalk,stalk+.03,st.y);
  float stem = (family==7. ? .108 : .041)*(1.-.38*min(1.,st.y/stalk));
  if (x>max(rim*neck,stem*(1.-neck))) discard;
  float rib = 1.-smoothstep(.008,.052,x);
  // Veins spread from a fan in maple and geranium. On the
  // other blades the secondaries leave the rib in staggered ranks.
  float y = t-.24*x+.067*x*x + (st.x<.5 ? .035 : 0.);
  if (family==3. || family==8.)
    y = atan(st.x-.5,t+.08)*.37;
  if (family==6.) y = (t-.18*x)*.62;
  if (family==7.) y = (t-.11*x)*1.91;
  float veins = 1.-smoothstep(.01,.073,abs(fract(7.*y+.5)-.5));
  float small = 1.-smoothstep(.02,.11,abs(fract(27.*y+3.*x)-.5));
  float fine = 1.-smoothstep(.01,.05,fwidth(t));
  veins = (veins+.39*small)*fine;
  float speckle = sin(47.*t+3.*sin(21.*x)+seed*6.)*sin(24.*x+6.*t);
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
  float scar = step(.85,seed)*(1.-smoothstep(.032,.05,wound));
  sampledDiffuseColor.rgb *= mix(vec3(1.),vec3(.78,.39,.13),scar);
  // Older margins curl back, shading the concave side.
  chiVeinHeight += (.0006+.0016*seed)*x*x*x*sin(t*7.+seed*4.)*arc;
  sampledDiffuseColor.rgb = mix(vec3(.68,.56,.29),sampledDiffuseColor.rgb,neck);
  chiTissue *= .42+.58*neck;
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
    shader.uniforms.chiCanopyLife = seasonUniforms.uChiFresh;
    shader.uniforms.chiCanopyTurn = seasonUniforms.uChiTurn;
    shader.uniforms.chiCanopyDust = seasonUniforms.uChiDry;
    shader.uniforms.chiCanopyHeat = seasonUniforms.uChiWilt;
    shader.uniforms.chiCanopyIce = seasonUniforms.uChiGlaze;
    shader.uniforms.canopyDew = seasonUniforms.uChiDew;
    shader.uniforms.canopyFrost = seasonUniforms.uChiFrost;
    shader.fragmentShader = 'uniform vec4 canopyRain; uniform float canopyFrost, canopyDew, chiCanopyLife, chiCanopyTurn, chiCanopyDust, chiCanopyHeat, chiCanopyIce; float chiMembrane = 1.0;\nuniform float chiCanopySnow;\n' + shader.fragmentShader.replace(at, /* glsl */`{
  // how squarely this card faces the eye: its face normal (screen derivatives) on the view ray
  vec3 chiLsFn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  float chiLsFace = abs(dot(chiLsFn, normalize(vViewPosition)));
  diffuseColor.a *= mix(0.3, 1.0, smoothstep(0.07, 0.42, chiLsFace));
#ifdef USE_MAP
  // a spray darkens toward its twig, which is the crown's inside: the leaves a crown holds in its
  // own shade. The atlas's tile v runs from the twig's foot (0) to the spray's tip (1).
  float chiLsV = vMapUv.x < 0. ? vMapUv.y : fract(vMapUv.y * ${LEAF_ROWS.toFixed(1)});
  float exposed = smoothstep(.04,.88,chiLsV);
  diffuseColor.rgb *= mix(.46,1.08,exposed);
  ${!lowSpec ? `// Younger tips are lighter. During the turn some interior
  // leaves retain chlorophyll while exposed margins go russet.
  float rank = ${relief ? 'vMapUv.x<-.5 ? chiBladeId :' : ''} fract(vMapUv.x*4.);
  float age = .58*rank+.42*exposed;
  float shift = (age-.5)*4.*chiCanopyTurn*(1.-chiCanopyTurn);
  float heat = chiCanopyHeat*exposed;
  vec3 hue = vec3(1.+.54*shift+.20*heat,1.-.46*shift-.07*heat,1.-.30*heat);
  hue += (chiCanopyLife*age)*vec3(.22,.15,-.12);
  diffuseColor.rgb *= hue * (.90+.19*rank);
  ` : ''}
  // Pigment and coverage are already available from the single atlas read.
  // Thinner edges transmit more light. The dark inner twig stays matte.
  float edge = 1.0 - sampledDiffuseColor.a;
  float blade = smoothstep(.04,.56,sampledDiffuseColor.g);
  chiMembrane = (.34+.87*blade+.38*edge)*(.66+.55*exposed);
  ${relief ? `// T-4286. Recover shallow ridges on the atlas leaves too. The
  // coverage boundary slopes into each blade and the darker clefts sit
  // below it. Use the existing sample before the alpha cut. Keep the
  // separately drawn blades' rib network and the shadow cutout intact.
  if (vMapUv.x >= 0.) {
    chiVeinHeight = .0013*sampledDiffuseColor.a + .0021*blade;
    #ifdef USE_BUMPMAP
      chiVeinHeight += .17*bumpScale*sampledDiffuseColor.r;
    #endif
    chiTissue = .67+.39*blade+.19*edge;
    // A gap at the margin exposes the sky. A dark overlapping blade
    // receives cooler fill and transmits less of the sun's beam.
    float overlap = smoothstep(.28,.93,sampledDiffuseColor.a)*(1.-blade);
    chiMembrane *= 1.-.29*overlap;
    diffuseColor.rgb *= mix(vec3(1.),vec3(.77,.86,.95),overlap);
  }` : ''}
  diffuseColor.rgb *= mix(vec3(.83,.94,.89),vec3(1.11,1.04,.94),blade);
#endif
}
${at}`).replace('#include <normal_fragment_maps>', `
// The grown tree's bump map and albedo share the same atlas and UVs.
// Differentiate the existing colour sample with the veins below. This
// skips three texture reads and the bogus edge texel on handmade blades.
${relief ? `#if !defined(USE_BUMPMAP) || !defined(USE_MAP)
  #include <normal_fragment_maps>
#endif` : '#include <normal_fragment_maps>'}
${relief ? `
#ifdef USE_MAP
  // Screen-space height derivatives in metres. Compute before the
  // distance branch to keep neighbouring raster samples in lockstep.
  vec3 tx = dFdx(-vViewPosition), ty = dFdy(-vViewPosition);
  vec2 chiSlope = vec2(dFdx(chiVeinHeight),dFdy(chiVeinHeight));
  float chiReach = length(vViewPosition);
  bool chiIndividual = vMapUv.x < -.5;
  float chiRelief = chiIndividual ? 1.-smoothstep(1.5,6.,chiReach) : 1.-smoothstep(4.,18.,chiReach);
  if (chiRelief>0.) {
    vec3 s = cross(ty,normal), t = cross(normal,tx);
    float det = dot(tx,s);
    vec3 grad = (chiSlope.x*s+chiSlope.y*t)*sign(det)/max(abs(det),1.e-9);
    // Turn the relief over with the leaf. Bound the slope where
    // the eye grazes the surface or the atlas is under a pixel wide.
    float face = gl_FrontFacing ? 1. : -1.;
    normal = normalize(normal - face*chiRelief*grad/(1.+1.7*length(grad)));
  }
  chiMembrane *= mix(1.,chiTissue,chiIndividual ? 1. : chiRelief);
  // Fresh tissue transmits more than a dry, aging margin.
  chiMembrane *= 1.+.18*chiCanopyLife-.13*chiCanopyHeat-.08*chiCanopyTurn;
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
// A distant pixel collects many blades pointing in different directions.
// Broaden highlights there instead of lighting an entire spray as a mirror.
float chiMany = smoothstep(36.,1225.,dot(vViewPosition,vViewPosition));
roughnessFactor = mix(clamp(.89-.24*chiMembrane,.47,.96),.94,chiMany);
// In the dated 1871 dry spell, dust settles on sky-facing tissue
// and washes away on wet leaves. The fire mask removes burnt foliage.
if (chiCanopyDust>0.) {
  float face = (normal*mat3(viewMatrix)).y*(gl_FrontFacing ? 1. : -1.);
  float dust = chiCanopyDust*(1.-canopyRain.x)*smoothstep(.04,.9,face);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.31,.22,.12),.19*dust);
  roughnessFactor = mix(roughnessFactor,.97,dust);
  chiMembrane *= 1.-.25*dust;
}
#ifdef USE_MAP
if (canopyRain.x+canopyFrost+canopyDew+chiCanopyIce>.001 && dot(vViewPosition,vViewPosition)<144.) {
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
  float ice = chiCanopyIce * (.32+.68*sky);
  roughnessFactor = mix(roughnessFactor,.19,ice);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.59,.74,.83),ice*(.08+.19*drop));
  float wet = (.28+.72*sky)*max(canopyRain.x,canopyDew*drop);
  roughnessFactor = max(.14,roughnessFactor-wet*(.23+.5*drop));
  // A bead's bright side turns with the leaf. Resolve its local axes
  // in the surface plane, so walking around it does not rotate the bead.
  vec3 pu = dFdx(-vViewPosition), pv = dFdy(-vViewPosition);
  vec2 du = dFdx(vMapUv), dv = dFdy(vMapUv);
  vec3 tangent = pu*dv.y-pv*du.y;
  vec3 across = pv*du.x-pu*dv.x;
  vec3 dome = sign(du.x*dv.y-du.y*dv.x) *
      (delta.x*tangent/max(length(tangent),1.e-10)+delta.y*across/max(length(across),1.e-10));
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
