/**
 * T-2481 — the Season setting: summer, spring, fall and
 * winter, for the ground, the trees and the sun. 1904 first; T-2864 offers it in
 * every year, and adds the woods and the prairie (patchFoliage below).
 *
 * A VIEWING CHOICE, NEVER A CLAIM. Each scene retains its own target date.
 * Choosing another season moves the sun to that season's representative date
 * and repaints the ground and the leaves the way such a day generally looks in
 * Chicago; no record of the district on those days stands behind it (liberty
 * L-season-view-2481).
 *
 * The ground layers (terrain.js, street-grid.js) carry the GLSL below in their own
 * programs, switched by the shared uniforms here, so changing the season is a few
 * uniform writes and never a recompile. Off (summer) the code returns the colour it
 * was given.
 */

import * as THREE from 'three';
import { recentGrowth, treeDay, datedLeafColour, droughtOn, groundCalendar } from './tree-phenology.js';

export const SEASONS = ['summer', 'spring', 'fall', 'winter'];

/**
 * The day each season shows, as month-day in the scene's own year: the sun is lit for
 * it and the year chip names it (1904 · 02.15). The scene's own season keeps its date.
 * T-3437 (the owner, 2026-11-07): the others are the middle of a season's month,
 * mid-April, mid-October and mid-February (February rather than January, so a winter
 * view is never Christmas). The leaves agree: elms breaking bud in mid-April, elms
 * turned by mid-October, and February the deep of the snow. Before T-3437 they were
 * 25 April, 20 October and 21 December, and the chip still read the scene's day.
 */
export const SEASON_DAY = Object.freeze({ spring: '04-15', fall: '10-15', winter: '02-15' });

/** Calendar season of a scene or dated stop; no climate observation is implied. */
export function seasonForDate(date) {
  const match = /^\d{4}-(\d{2})-\d{2}/.exec(String(date ?? ''));
  const month = match ? Number(match[1]) : 0;
  if (month < 1 || month > 12) return null;
  return month >= 3 && month <= 5 ? 'spring' : month >= 6 && month <= 8 ? 'summer'
    : month >= 9 && month <= 11 ? 'fall' : 'winter';
}

/** The date the sun is computed for, given the scene's own target date. */
export function seasonDate(season, targetDate) {
  // Summer already has a scene date in the earlier years. Only a scene dated
  // in another season (1871's 8 October) needs a representative July day.
  const day = season === 'summer' ? '07-15' : SEASON_DAY[season];
  if (!day || !targetDate || seasonForDate(targetDate) === season) return targetDate;
  return `${String(targetDate).slice(0, 4)}-${day}`;
}

/** T-2864: the grown woods' crown in each season (tree-model.js leafCover and
 *  leafScale), the parkway elms' own (street-trees.js SEASON): spring just leafing,
 *  fall a thinner crown, winter bare limbs and twigs. */
export const SEASON_CROWN = Object.freeze({
  summer: {},
  spring: { leafCover: 0.55, leafScale: 0.45 },
  fall: { leafCover: 0.72, leafScale: 0.9 },
  winter: { leafCover: 0 },
});

/** The same date lights the sun and grows the crown. */
export function seasonCrown(season, date) {
  return { ...(SEASON_CROWN[season] ?? {}), name: season, date };
}

/** What the street elms show in each season (street-trees.js modes). */
export const SEASON_TREE_MODE = { summer: 'summer', spring: 'spring', fall: 'fall', winter: 'winter' };

/**
 * One uniforms object shared by every ground material, as confidence.js shares its
 * view: flipping the season is four writes however many materials there are.
 *   uChiSnow    0..1 snow on the ground
 *   uChiGreen   a multiplier on the green of grass (spring's fresher sward)
 *   uChiBrown   0..1 the sward browned toward straw (fall)
 *   uChiLitter  0..1 fallen leaves on the grass (fall)
 */
export const seasonUniforms = {
  uChiSnow: { value: 0 },
  uChiGreen: { value: new THREE.Vector3(1, 1, 1) },
  uChiBrown: { value: 0 },
  uChiLitter: { value: 0 },
  // T-2864, the plants (patchFoliage): 0..1 each.
  //   uChiFresh  spring's first leaf, paler and yellower, and no July flower yet
  //   uChiTurn   fall's turned leaves, yellow to orange to oak russet by place
  //   uChiStraw  the sward and the forbs dead to straw (fall partly, winter all)
  //   uChiBare   winter's leafless sprays: twig grey-brown
  uChiFresh: { value: 0 },
  uChiSpringView: { value: 0 }, // July flowers stay withheld throughout spring.
  uChiTurn: { value: 0 },
  uChiStraw: { value: 0 },
  uChiBare: { value: 0 },
  // T-4140: 0..1 a recorded drought on the day shown (tree-phenology.js DRY_SPELLS): the
  // sward bleached to straw and worn to dust in patches, less so where it was watered.
  uChiDry: { value: 0 },
  uChiFrost: { value: 0 },
  uChiDew: { value: 0 },
  uChiBranchSnow: { value: 0 },
  uChiPlantDay: { value: 182 },
  uChiWilt: { value: 0 },
  uChiGlaze: { value: 0 },
  uChiBloom: { value: 1 },
  uChiBeds: { value: 1 },
};

const LOOK = {
  summer: { snow: 0, green: [1, 1, 1], brown: 0, litter: 0, fresh: 0, turn: 0, straw: 0, bare: 0 },
  // A fresher, yellower-green young sward: more green, less red, a little less blue.
  spring: { snow: 0, green: [0.96, 1.2, 0.82], brown: 0, litter: 0, fresh: 1, turn: 0, straw: 0, bare: 0 },
  fall: { snow: 0, green: [1, 1, 1], brown: 0.55, litter: 1, fresh: 0, turn: 1, straw: 0.85, bare: 0 },
  winter: { snow: 1, green: [1, 1, 1], brown: 0.8, litter: 0, fresh: 0, turn: 0, straw: 1, bare: 1 },
};

/** Set the shared uniforms for a season. Returns the season actually applied. */
export function applySeasonLook(season, date = null) {
  const s = SEASONS.includes(season) ? season : 'summer';
  const calendar = seasonForDate(date) === s ? groundCalendar(date) : null;
  const l = { ...LOOK[s], ...calendar };
  seasonUniforms.uChiPlantDay.value = treeDay(date) ?? ({spring:105, summer:182, fall:288, winter:15})[s];
  seasonUniforms.uChiWilt.value = seasonUniforms.uChiGlaze.value = 0;
  seasonUniforms.uChiDew.value = 0;
  seasonUniforms.uChiFrost.value = l.frost ?? l.snow;
  seasonUniforms.uChiBeds.value = l.beds ?? (s === 'winter' ? 0 : 1);
  seasonUniforms.uChiBloom.value = l.bloom ?? (s === 'summer' ? 1 : 0);
  const leaf = datedLeafColour(s, date);
  seasonUniforms.uChiSnow.value = l.snow;
  seasonUniforms.uChiBranchSnow.value = l.snow;
  seasonUniforms.uChiGreen.value.set(...l.green);
  seasonUniforms.uChiBrown.value = l.brown;
  seasonUniforms.uChiLitter.value = l.litter;
  seasonUniforms.uChiFresh.value = leaf?.fresh ?? l.fresh;
  seasonUniforms.uChiSpringView.value = s === 'spring' ? 1 : 0;
  seasonUniforms.uChiTurn.value = leaf?.turn ?? l.turn;
  seasonUniforms.uChiStraw.value = l.straw;
  seasonUniforms.uChiBare.value = l.bare;
  // T-4140: only summer and fall show a dry spell's grass; spring's view is before it and
  // winter's snow covers it (and neither view's day falls in one).
  seasonUniforms.uChiDry.value = s === 'summer' || s === 'fall' ? droughtOn(date) : 0;
  return s;
}

// A cool calm morning can leave droplets or rime. A snow shower
// dusts upper branches even before the seasonal ground cover builds up.
// Keep the town snow and its historic weather records untouched.
export function plantWeather(weather, hhmm, date = null) {
  const g = recentGrowth(date);
  const temperature = weather.tempF ?? 50;
  const hour = Number(String(hhmm).slice(0,2)) + (Number(String(hhmm).slice(3,5)) || 0)/60;
  const morning = Math.max(0,1-Math.abs(hour-6)/4);
  const calm = Math.max(0,1-weather.windMps/7);
  const moisture = g ? .55+.45*g.soil : 1;
  const dew = weather.falling ? 0 : morning*calm*moisture*(1-seasonUniforms.uChiDry.value);
  const dust = weather.falling && weather.precip === 'snow' ? weather.intensity : 0;
  seasonUniforms.uChiDew.value = temperature>32 ? dew : 0;
  seasonUniforms.uChiFrost.value = temperature<=32 ? Math.max(.18,morning*calm) : 0;
  // Reconstruct the look at the selected instant. Scrubbing the calendar
  // back to the same hour must not retain snow or stress from another year.
  const sun = Math.max(0,1-Math.abs(hour-14)/6);
  const warmth = Math.max(0,Math.min(1,(temperature-79)/17));
  const water = Math.max(0,Math.min(1,weather.wet ?? 0));
  const thaw = Math.max(0,Math.min(1,(temperature-32)/12));
  const snow = seasonUniforms.uChiSnow.value;
  // Rain retained in the soil buffers wilting. Hot, dry days leave a
  // small afternoon droop even when the current air is cooler.
  const stress = g ? Math.min(1, warmth*(1-.48*g.soil)
    + Math.max(0,g.heat)*.4*(1-g.soil) + .24*seasonUniforms.uChiDry.value) : warmth;
  seasonUniforms.uChiWilt.value = sun*stress*(1-water)*(1-snow);
  seasonUniforms.uChiGlaze.value = Math.min(1, Math.max(0,(36-temperature)*.25))
    * Math.max(water, snow*.36, dust*.28);
  seasonUniforms.uChiBranchSnow.value = Math.max(
    Math.max(snow, g ? g.snow*(.5+.5*g.frost) : 0)*(1-thaw*(.54+.46*sun)), dust);
}

/** Install the shared uniforms on a shader (inside an onBeforeCompile). */
export function seasonShaderUniforms(shader) {
  Object.assign(shader.uniforms, seasonUniforms);
}

/** Declarations: the uniforms, a world-space value noise, and the function. */
export const SEASON_HEAD = /* glsl */`
uniform float uChiSnow;
uniform vec3 uChiGreen;
uniform float uChiBrown;
uniform float uChiLitter;
uniform float uChiFresh;
uniform float uChiSpringView;
uniform float uChiTurn;
uniform float uChiStraw;
uniform float uChiBare;
uniform float uChiDry;
// T-4140: 0..1 how much of the fragment is ground that is watered (a park, a square, a
// garden), set by a layer that knows (terrain.js's watered mask) before it calls chiSeason.
float chiSeasonWatered = 0.0;
// T-4140: 1 where the fragment is the terrain's own sward (terrain.js sets it), whose grey-green
// the hue tests below read as hardly grass at all.
float chiSeasonSward = 0.0;
float chiSeasonHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float chiSeasonNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(chiSeasonHash(i), chiSeasonHash(i + vec2(1.0, 0.0)), u.x),
             mix(chiSeasonHash(i + vec2(0.0, 1.0)), chiSeasonHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// c: the surface's linear albedo. xz: world metres. kind: how much snow the surface
// keeps and whether it is grass — 1 lawn and parkway, about 0.5 an alley, 0.3 a
// travelled roadway, 0.15 a swept walk. up: the surface normal's world y.
vec3 chiSeason(vec3 c, vec2 xz, float kind, float up) {
  float chiFlat = smoothstep(0.7, 0.9, up);
  float grass = step(0.75, kind) * chiFlat * clamp((c.g - max(c.r, c.b)) / max(c.g, 0.001) * 5.0, 0.0, 1.0);
  // T-4140: the sward the drought dries is any green over red, a blue-green prairie's too
  // (the hue test above misses it); sand, earth, cinders and the sward's own straw are not.
  float chiDryGrass = step(0.75, kind) * chiFlat * max(clamp((c.g - c.r) / max(c.g, 0.001) * 6.0, 0.0, 1.0),
    chiSeasonSward * smoothstep(-0.06, 0.04, (c.g - c.r) / max(c.g, 0.001)));
  c = mix(c, c * uChiGreen, grass);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, vec3(luma) * vec3(1.42, 1.06, 0.58), uChiBrown * grass * (1.0 - 0.45 * chiSeasonWatered * uChiDry));
  if (uChiDry > 0.0) {
    // T-4140: a drought's sward. Open ground is bleached to straw and hay, dusty, and worn
    // to bare earth in patches some metres across; a watered park keeps a duller green.
    float chiDryN = chiSeasonNoise(xz * 0.11) * 0.55 + chiSeasonNoise(xz * 0.73 + 3.1) * 0.3
                  + chiSeasonNoise(xz * 3.7 + 7.7) * 0.15;
    vec3 chiHay = mix(vec3(0.52, 0.40, 0.20), vec3(0.58, 0.47, 0.27), chiDryN) * (0.62 + 1.1 * luma);
    vec3 chiDust = vec3(0.44, 0.35, 0.24) * (0.75 + 0.5 * chiSeasonNoise(xz * 5.3));
    vec3 chiDry = mix(chiHay, chiDust, smoothstep(0.6, 0.78, chiDryN) * 0.75 * (1.0 - chiSeasonWatered));
    vec3 chiKept = vec3(luma) * vec3(1.12, 1.16, 0.74);  // a watered lawn: olive, dusty, still grass
    chiDry = mix(chiDry, chiKept, chiSeasonWatered);
    c = mix(c, chiDry, chiDryGrass * uChiDry * mix(0.92, 0.7, chiSeasonWatered));
  }
  if (uChiLitter > 0.0 && kind > 0.75) {
    float lit = chiSeasonNoise(xz * 1.9) * 0.55 + chiSeasonNoise(xz * 7.3) * 0.45;
    float leaf = smoothstep(0.58, 0.66, lit) * uChiLitter * grass;
    // Resolve individual curled blades inside a patch at walking distance.
    vec2 grid = xz*7.;
    float seed = chiSeasonHash(floor(grid));
    float angle = 6.283*seed;
    vec2 p = mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*(fract(grid)-.5);
    float shape = abs(p.y)+p.x*p.x*1.75+.028*sin(29.*p.x);
    float closeLeaf = (1.-smoothstep(.198,.224,shape))*step(.28,seed);
    leaf *= mix(.25+.75*closeLeaf,1.,smoothstep(.08,.7,fwidth(grid.x)+fwidth(grid.y)));
    vec3 leafC = mix(vec3(0.46, 0.30, 0.05), vec3(0.24, 0.12, 0.04), chiSeasonNoise(xz * 21.0));
    c = mix(c, leafC, leaf);
  }
  if (uChiSnow > 0.0) {
    float n = chiSeasonNoise(xz * 0.31) * 0.5 + chiSeasonNoise(xz * 1.7) * 0.3 + chiSeasonNoise(xz * 6.1) * 0.2;
    float cover = clamp(kind * 1.15 + (n - 0.5) * 0.9, 0.0, 1.0) * smoothstep(0.45, 0.8, up) * uChiSnow;
    // Trodden snow on what is travelled, clean snow where nobody walks; what
    // is left on a swept walk is the clean snow banked at its edges.
    vec3 snow = mix(vec3(0.36, 0.35, 0.34), vec3(0.80, 0.83, 0.88),
      max(smoothstep(0.2, 0.9, kind), 1.0 - smoothstep(0.15, 0.25, kind)));
    c = mix(c, snow, cover);
  }
  return c;
}
`;

/** For a layer without a world-position varying of its own: where the fragment is,
 *  and which way its surface faces. Inserted after `#include <begin_vertex>`. */
export const SEASON_VERTEX_DECL = 'varying vec2 vChiSeasonXZ;\nvarying float vChiSeasonUp;\n';
export const SEASON_VERTEX_ASSIGN = `
  {
    vec4 chiSeasonP = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      chiSeasonP = batchingMatrix * chiSeasonP;
    #endif
    #ifdef USE_INSTANCING
      chiSeasonP = instanceMatrix * chiSeasonP;
    #endif
    vChiSeasonXZ = (modelMatrix * chiSeasonP).xz;
    // transformedNormal is in view space; the view matrix's transpose turns it back.
    vChiSeasonUp = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz).y;
  }
`;
/** T-3728 (low-end PC run on dev, 2026-12-10): an unlit material (MeshBasicMaterial without an
 *  environment map) never computes transformedNormal, so the assignment above left its program
 *  unlinked: "useProgram: program not valid", then GL_INVALID_ENUM on every draw of it. Such a
 *  material takes its surface's facing from the normal attribute instead, through the same
 *  matrices; a geometry without normals reads as facing up. */
export const SEASON_VERTEX_ASSIGN_UNLIT = `
  {
    vec4 chiSeasonP = vec4(transformed, 1.0);
    vec4 chiSeasonN = vec4(normal, 0.0);
    #ifdef USE_BATCHING
      chiSeasonP = batchingMatrix * chiSeasonP;
      chiSeasonN = batchingMatrix * chiSeasonN;
    #endif
    #ifdef USE_INSTANCING
      chiSeasonP = instanceMatrix * chiSeasonP;
      chiSeasonN = instanceMatrix * chiSeasonN;
    #endif
    vChiSeasonXZ = (modelMatrix * chiSeasonP).xz;
    vec3 chiSeasonW = (modelMatrix * chiSeasonN).xyz;
    vChiSeasonUp = dot(chiSeasonW, chiSeasonW) > 0.0 ? normalize(chiSeasonW).y : 1.0;
  }
`;
/** Whether a material's vertex shader has transformedNormal for SEASON_VERTEX_ASSIGN to read. */
export const computesNormal = (material) => !(material?.isMeshBasicMaterial && !material.envMap);
export const SEASON_FRAGMENT_DECL = 'varying vec2 vChiSeasonXZ;\nvarying float vChiSeasonUp;\nuniform float uChiSeasonKind;\n';
/** After `#include <color_fragment>`, where the albedo is final. */
export const SEASON_FRAGMENT_APPLY = `
  diffuseColor.rgb = chiSeason(diffuseColor.rgb, vChiSeasonXZ, uChiSeasonKind, vChiSeasonUp);
`;

/**
 * Wrap a material that was built without the season code (the structures'
 * merged materials, whose lawns, steps and roofs are in the building GLBs): the
 * same function, after its albedo is final. Patched only when a season other
 * than summer is first chosen, so a summer visit compiles nothing new. The
 * program key extends the material's own, so materials that shared a program
 * still share one.
 */
const seasonPatched = new WeakSet();
/** T-4107: whether a material already wears the season (or the foliage) patch, so a caller
 *  collecting materials to re-key can leave it out rather than build its program twice. */
export const isSeasonPatched = (material) => seasonPatched.has(material) || foliagePatched.has(material);
const surfacePatchHooks = new WeakMap();
const materialHooks = m => [m.onBeforeCompile,m.onBeforeRender,m.customProgramCacheKey];
/** The season wrapper only adds varyings and changes albedo, never positions or
 * coverage. Recognize precisely that wrapper over the captured source hooks;
 * another shader mutation must still invalidate an opaque-surface proof. */
export function seasonPreservesSurface(material, before) {
  const patch=surfacePatchHooks.get(material);
  return !!patch && before.length===3
    && patch.before.every((fn,i)=>fn===before[i])
    && materialHooks(material).every((fn,i)=>fn===patch.after[i]);
}
export function patchSeason(material, kind = 1) {
  // The conservatory's interior foliage is kept in its own batch by buildings.js.
  // Check before registering a patch, including on programWarm's material clones.
  if (!material || material.userData?.seasonExposure === 'sheltered-foliage' || seasonPatched.has(material)) return false;
  seasonPatched.add(material);
  const before=materialHooks(material);
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : String(prior);
  const seasonKind = { value: kind };
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior.call(material, shader, renderer);
    seasonShaderUniforms(shader);
    shader.uniforms.uChiSeasonKind = seasonKind;
    shader.vertexShader = SEASON_VERTEX_DECL + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>'
        + (computesNormal(material) ? SEASON_VERTEX_ASSIGN : SEASON_VERTEX_ASSIGN_UNLIT));
    shader.fragmentShader = SEASON_FRAGMENT_DECL + SEASON_HEAD + shader.fragmentShader.replace(
      '#include <color_fragment>', '#include <color_fragment>' + SEASON_FRAGMENT_APPLY);
  };
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-season`;
  surfacePatchHooks.set(material,{before,after:materialHooks(material)});
  material.needsUpdate = true;
  return true;
}

/**
 * T-2864 — THE PLANTS' SEASON, for the years whose woods and prairie are drawn by
 * trees.js and flora.js (1812, 1835). A plant's albedo is moved by how green it
 * is, so bark, stems and the far band's haze keep their colour and only leaf and
 * blade turn. Roles:
 *   FOLIAGE.leaf   a tree's or shrub's leaves: fresh in spring, turned in fall by
 *                  place (yellow, orange, oak russet), and in winter the sprays
 *                  that stand for many twigs go twig grey-brown (an oak thicket
 *                  keeps its dead leaves into winter). The grown trees are
 *                  re-grown leafless for winter (trees.js setSeason).
 *   FOLIAGE.grass  the sward and its forbs: fresh in spring with no July flower,
 *                  tawny in fall, straw in winter, flowers gone to seed heads.
 *   FOLIAGE.far    the horizon band of woods: olive-russet in fall, the grey
 *                  violet of bare woods at a distance in winter.
 */
export const FOLIAGE = Object.freeze({ leaf: 0, grass: 1, far: 2, vine: 3 });
const FOLIAGE_HEAD = /* glsl */`
uniform float uChiFoliageRole;
vec3 chiFoliage(vec3 c, vec2 xz, float role) {
  float mx = max(c.r, max(c.g, c.b));
  float green = clamp((c.g - max(c.r, c.b)) / max(c.g, 0.001) * 5.0, 0.0, 1.0);
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float sat = (mx - min(c.r, min(c.g, c.b))) / max(mx, 0.001);
  float petal = (1.0 - green) * smoothstep(0.3, 0.55, sat) * step(0.5, role) * step(role, 1.5);
  // Spring: first leaf is paler and yellower; a flower of July is still leaf.
  c = mix(c, c * vec3(1.06, 1.16, 0.70) + vec3(0.010, 0.016, 0.0), green * uChiFresh);
  c = mix(c, vec3(luma) * vec3(0.78, 1.18, 0.62), petal * uChiSpringView * 0.85);
  if (role < 0.5) {
    // Fall: which colour a crown turns is a matter of place (species and soil),
    // so the noise is coarse: a stand reads as one tree yellow, the next orange.
    float pick = chiSeasonNoise(xz * 0.045) * 0.7 + chiSeasonNoise(xz * 0.31) * 0.3;
    // T-4140: a drought's leaves are dull and dusty before they turn.
    c = mix(c, vec3(luma) * vec3(1.32, 1.10, 0.56), green * uChiDry * 0.35);
    vec3 turned = pick < 0.38 ? vec3(0.58, 0.40, 0.06)
      : pick < 0.58 ? vec3(0.55, 0.22, 0.05)
      : pick < 0.72 ? vec3(0.32, 0.15, 0.06)
      : vec3(0.40, 0.36, 0.10);
    c = mix(c, turned * (0.55 + 1.6 * luma), green * uChiTurn);
    // Winter: what a spray of leaves stood for is a mass of twigs.
    c = mix(c, vec3(0.20, 0.17, 0.14) * (0.6 + 2.0 * luma), green * uChiBare);
  } else if (role < 1.5) {
    // The sward: tawny with russet patches in fall (bluestem turns), straw in winter.
    float rus = smoothstep(0.45, 0.75, chiSeasonNoise(xz * 0.21));
    vec3 tawny = mix(vec3(luma) * vec3(1.40, 1.02, 0.56), vec3(luma) * vec3(1.55, 0.86, 0.52), rus);
    vec3 straw = vec3(0.42, 0.36, 0.24) * (0.55 + 1.5 * luma);
    float dead = max(green, petal) * max(uChiStraw, 0.85 * uChiDry);
    c = mix(c, mix(tawny, straw, uChiBare), dead);
    c = mix(c, vec3(0.13, 0.09, 0.05), petal * uChiStraw * 0.8);
  } else if (role > 2.5) {
    // T-3399, a wall creeper (Boston ivy, Virginia creeper): bronze-red first leaf
    // in April, crimson to scarlet in October by stem; the leaves themselves go
    // (chiVineKeep) and in winter only the stems are left on the wall.
    float pick = chiSeasonNoise(xz * 0.9);
    vec3 turned = pick < 0.4 ? vec3(0.62, 0.07, 0.04) : pick < 0.75 ? vec3(0.80, 0.20, 0.05) : vec3(0.46, 0.06, 0.10);
    c = mix(c, turned * (0.7 + 2.2 * luma), green * uChiTurn);
    c = mix(c, vec3(luma) * vec3(1.75, 0.95, 0.62), green * uChiFresh * 0.8);
  } else {
    c = mix(c, vec3(luma) * vec3(1.25, 1.0, 0.70), green * uChiTurn * 0.8);
    c = mix(c, vec3(luma) * vec3(1.08, 0.98, 1.06), green * uChiBare * 0.9);
  }
  return c;
}
// T-3399: how much of a wall creeper's leaf is out: spring's first small leaves,
// fall's thinning, winter's bare stems. 1 in summer.
float chiVineKeep() {
  return 1.0 - 0.6 * uChiFresh - 0.15 * uChiTurn - uChiBare;
}
`;
/** Where the fragment is, for a material without a world position of its own: as
 *  SEASON_VERTEX_ASSIGN without the normal, which an unlit material (the far band)
 *  does not compute. */
const FOLIAGE_VERTEX_DECL = 'varying vec2 vChiSeasonXZ;\n';
const FOLIAGE_VERTEX_ASSIGN = `
  {
    vec4 chiSeasonP = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
      chiSeasonP = batchingMatrix * chiSeasonP;
    #endif
    #ifdef USE_INSTANCING
      chiSeasonP = instanceMatrix * chiSeasonP;
    #endif
    vChiSeasonXZ = (modelMatrix * chiSeasonP).xz;
  }
`;
/** After `#include <color_fragment>`, where the albedo is final. */
const foliageApply = (xz) => `
  diffuseColor.rgb = chiFoliage(diffuseColor.rgb, ${xz}, uChiFoliageRole);
`;
/** A wall creeper's (FOLIAGE.vine) leaves thin out by whole patches of its atlas, so
 *  a leaf goes rather than a scatter of its pixels; its brown stems never do. The
 *  test is on the albedo before the season moved it. */
const vineApply = (xz) => `
  {
    vec3 chiVineC = diffuseColor.rgb;
    float chiVineGreen = clamp((chiVineC.g - max(chiVineC.r, chiVineC.b)) / max(chiVineC.g, 0.001) * 5.0, 0.0, 1.0);
    #ifdef USE_MAP
      float chiVineAt = chiSeasonNoise(vMapUv * vec2(520.0, 260.0)) * 0.75 + chiSeasonNoise(vMapUv * vec2(90.0, 45.0)) * 0.25;
    #else
      float chiVineAt = chiSeasonNoise(${xz} * 9.0);
    #endif
    if (chiVineGreen > 0.35 && chiVineAt > chiVineKeep()) discard;
    diffuseColor.rgb = chiFoliage(chiVineC, ${xz}, uChiFoliageRole);
  }
`;

/**
 * Wrap a plant material with chiFoliage, the way patchSeason wraps a building's:
 * only once a season other than summer is chosen, so summer compiles nothing new
 * and draws what it drew. `xz` names a world-position expression the material's
 * fragment shader already has (flora.js `vChiPW.xz`); without one, the season's
 * own varying is added.
 */
const foliagePatched = new WeakSet();
const deciduousPatched = new WeakSet();

/** Legacy deciduous sprays share a batch with wood. Winter removes tagged
 * leaf cards in the colour, directional-shadow and point-shadow materials;
 * the woody tubes remain. The conifers use the separate grown-tree path. */
export function patchDeciduousSprays(material) {
  if (!material || deciduousPatched.has(material)) return false;
  deciduousPatched.add(material);
  const prior = material.onBeforeCompile;
  const key = String(material.customProgramCacheKey());
  material.onBeforeCompile = (shader, renderer) => {
    prior?.call(material, shader, renderer);
    shader.uniforms.uChiWoodyBare = seasonUniforms.uChiBare;
    const attribute = shader.vertexShader.includes('attribute float aLeaf;') ? '' : 'attribute float aLeaf;\n';
    shader.vertexShader = attribute + 'varying float vChiWoodyLeaf;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvChiWoodyLeaf = aLeaf;');
    shader.fragmentShader = 'varying float vChiWoodyLeaf;\nuniform float uChiWoodyBare;\n'
      + shader.fragmentShader.replace('#include <alphatest_fragment>',
        'if (uChiWoodyBare > 0.5 && vChiWoodyLeaf > 0.5) discard;\n#include <alphatest_fragment>');
  };
  material.customProgramCacheKey = () => `${key}|deciduous-sprays-1`;
  material.needsUpdate = true;
  return true;
}

export function patchFoliage(material, role = FOLIAGE.leaf, { xz = null, evergreenBelowV = null } = {}) {
  if (!material || foliagePatched.has(material)) return false;
  foliagePatched.add(material);
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
    ? String(material.customProgramCacheKey()) : String(prior);
  const roleU = { value: role };
  const at = xz ?? 'vChiSeasonXZ';
  // T-3399: an atlas whose rows below `evergreenBelowV` (map v) hold evergreen leaf
  // (the grown trees' cedar scale and pine needle) leaves those texels as they are.
  const apply = role === FOLIAGE.vine ? vineApply(at)
    : Number.isFinite(evergreenBelowV)
      ? `\n  #ifdef USE_MAP\n  if (vMapUv.x < 0. || vMapUv.y >= ${evergreenBelowV.toFixed(3)})\n  #endif\n${foliageApply(at)}`
      : foliageApply(at);
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior.call(material, shader, renderer);
    seasonShaderUniforms(shader);
    shader.uniforms.uChiFoliageRole = roleU;
    if (!xz) {
      shader.vertexShader = FOLIAGE_VERTEX_DECL + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>' + FOLIAGE_VERTEX_ASSIGN);
    }
    shader.fragmentShader = (xz ? '' : FOLIAGE_VERTEX_DECL)
      + SEASON_HEAD + FOLIAGE_HEAD + shader.fragmentShader.replace(
        '#include <color_fragment>', '#include <color_fragment>' + apply);
  };
  material.customProgramCacheKey = () => `${priorKey}|chicago4d-foliage-${role}${Number.isFinite(evergreenBelowV) ? `-ev${evergreenBelowV}` : ''}`;
  material.needsUpdate = true;
  return true;
}
