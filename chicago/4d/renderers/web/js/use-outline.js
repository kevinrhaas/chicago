// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * use-outline.js — a thin rim on the one thing Interact would work now (T-4034).
 *
 * The owner, 2026-12-06, taking The Dark Mod's "frob" outline: the door, gate, person, team
 * or boat the use key (R, a tap on the Nearby key, the controller's Nearby button) would act
 * on is drawn with a fine light line round its edge, so a visitor sees which of three doors
 * the key means before pressing it; and "lets make that an option we can turn on or off":
 * Settings › Show › On screen, `useOutline`, on by default (hud.js).
 *
 * WHAT IT OUTLINES. Exactly `interactKey.current` (interact.js): the thing the key names, the
 * same for keyboard, touch and controller, and nothing while the key names nothing. A thing
 * says what to draw by `outline` (a function returning an Object3D or a list of them: a
 * door's leaf pivots, a gate's leaves, a team's assembly) or, for a person, its actor's
 * `root`. A thing that says neither is not outlined, never guessed at.
 *
 * HOW (credit: the technique follows The Dark Mod's frob outline, darkmod_src
 * renderer/backend/stages/FrobOutlineStage.cpp and glprogs/stages/frob/, GPLv3 like this
 * file; no code or art of theirs is copied). The Dark Mod draws the frobbed object into a
 * stencil and a colour mask, blurs the mask and lays it round the object in a full-screen
 * pass. Ours has no stencil (main.js makes the context with `stencil: false`) and phones
 * cannot spare full-screen passes, so the line is drawn ON the object, in ONE extra draw of
 * each of its own meshes and nothing else: the same geometry, skeleton and morph weights,
 * depth-tested equal (pulled a hair forward), so it shows only where the object itself is
 * seen, and a fragment lights where it lies within `width` pixels of
 *   - for bodies (horses, teams, hulls), the silhouette: n·v over its screen derivative is the
 *     pixels to where the surface turns away;
 *   - for PEOPLE (Kevin 2026-12-07: "the outline of the body as i see it or the exterior not
 *     every eye and lip"), an inverted hull: the larger parts' back faces pushed out by the
 *     line's width, which the body hides but for the rim round its outer edge;
 *   - for `frame` things (door leaves, gate leaves, flat and with no silhouette of their own),
 *     the edge of the leaf's own box: the distance to the box's faces over their screen
 *     derivative, on the axes the face runs along, with a soft band FRAME_BAND_M in from it
 *     (a leaf's edge often stands behind its frame's stop, where no line could be seen).
 * A dark keyline just inside the light one keeps it legible on a white door or a pale sky.
 *
 * COST. Nothing targeted: nothing drawn, no traversal. Targeted: one draw per mesh of that
 * one thing (a door leaf 1-3, a gate's two leaves 2, a person's dressed body up to
 * MAX_PARTS, the largest first), over the pixels that thing already covers; no stencil, no
 * render target, no full-screen pass. Materials are pooled and never disposed while the
 * town stands, so a door met later costs no shader compile.
 */
import * as THREE from 'three';

/** Most meshes drawn for one thing (a dressed person's largest parts; a team's). */
export const MAX_PARTS = 12;
/** The line's light and dark, linear RGB: a warm lamp-white over a soot keyline. */
export const LINE_COLOUR = Object.freeze([1.0, 0.93, 0.74]);
export const KEY_COLOUR = Object.freeze([0.05, 0.04, 0.03]);
/** Metres in from a leaf's edge that a soft band marks (a leaf's edge often hides in its frame). */
export const FRAME_BAND_M = 0.09;
/** Seconds the line takes to come up on a new thing. */
export const FADE_S = 0.18;

/** Line width in drawn pixels for a drawing buffer this tall: ~2 px at 1080, never under 1.25. */
export function lineWidthFor(height) {
  const h = Number(height) || 0;
  return Math.min(3, Math.max(1.25, h / 560));
}

/** `frame` for flat leaves (doors, gates), `hull` for people, `silhouette` for other bodies. A thing may say. */
export function outlineMode(thing) {
  if (!thing) return null;
  if (['frame', 'silhouette', 'hull'].includes(thing.outlineMode)) return thing.outlineMode;
  if (thing.kind === 'person') return 'hull';
  return thing.kind === 'door' || thing.kind === 'gate' || thing.kind === 'passage' ? 'frame' : 'silhouette';
}
/** Kevin 2026-12-07: a person's outline is their outer edge as seen, never every eye and lip:
 *  in `hull` mode a part smaller than this share of the largest (eyes, teeth, brows, lips) is left out. */
export const HULL_MIN_SHARE = 0.1;

/**
 * Whether a PICKED person is outlined, by Settings › Display › Nearby people (hud.js settings):
 * where Show who you picked asks for it ('person', 'both'). Kevin 2026-12-07 let a name-card mark
 * fall back to the outline while the name cards are off; Kevin 2026-12-09 (1871, both switched
 * off, a picked man drawn with a lamp-white rim: "marked as not having an outline of what you can
 * use but they show an outline") — that fallback asks Outline what you can use too, so with it
 * off a person is outlined only where the pick mark itself says outline. Nobody unpicked, ever.
 */
export function personOutlined(settings = {}) {
  const mark = settings.pickMark ?? 'card';
  if (mark === 'person' || mark === 'both') return true;
  return mark === 'card' && settings.nameCards === false && settings.useOutline !== false;
}

/** The Object3D roots a thing asks to be outlined, or [] (never a guess). */
export function outlineRoots(thing) {
  if (!thing) return [];
  let got = null;
  try { got = typeof thing.outline === 'function' ? thing.outline() : thing.outline ?? thing.actor?.root ?? null; } catch { got = null; }
  const list = Array.isArray(got) ? got : got ? [got] : [];
  return list.filter((o) => o && o.isObject3D);
}

/** Drawn now: itself and every parent visible, up to a scene. */
export function shownInScene(o) {
  for (let p = o; p; p = p.parent) {
    if (!p.visible) return false;
    if (p.isScene) return true;
  }
  return false;
}

/** Drawn now, or for an outline-only mark (hidden itself), its parent drawn now. */
export function shownFor(o) {
  return o?.userData?.outlineOnly ? !!o.parent && shownInScene(o.parent) : shownInScene(o);
}

/** Whether a mesh's own material draws it solid (no blend, no cut-out, no hidden write). */
function solid(mesh) {
  const m = mesh.material;
  if (!m || Array.isArray(m)) return !!m && m.every((x) => x && !x.transparent && !(x.alphaTest > 0) && !x.alphaHash && x.colorWrite !== false && x.visible !== false);
  return !m.transparent && !(m.alphaTest > 0) && !m.alphaHash && m.colorWrite !== false && m.visible !== false;
}

function sizeOf(mesh) {
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return (g.boundingSphere?.radius ?? 0) * mesh.matrixWorld.getMaxScaleOnAxis();
}

/**
 * The meshes of `roots` an outline draws: shown, solid, ordinary or skinned (not instanced,
 * batched, points or lines), each with the root it belongs to; the `max` largest.
 */
export function outlineMeshes(roots, { max = MAX_PARTS, minShare = 0 } = {}) {
  const out = [];
  for (const root of roots) {
    // A mark drawn only by the line (`userData.outlineOnly`, itself hidden): an interior's doorway,
    // whose leaf the door's mask covers from the street (interior-entry.js).
    if (root.userData?.outlineOnly) {
      if (root.isMesh && shownFor(root) && root.geometry?.getAttribute?.('position') && root.geometry.getAttribute('normal')) out.push({ mesh: root, root, size: sizeOf(root) });
      continue;
    }
    if (!shownInScene(root)) continue;
    root.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || !o.geometry?.getAttribute?.('position')) return;
      // T-4311 round 12: a part that says it is no edge of the thing (a closed cab's lining, seen only
      // through its windows: its sills' and corners' creases drew lamp-white lines across them).
      if (o.userData?.noUseOutline) return;
      if (!o.geometry.getAttribute('normal') || !solid(o)) return;
      out.push({ mesh: o, root, size: sizeOf(o) });
    });
  }
  out.sort((a, b) => b.size - a.size);
  const least = (out[0]?.size ?? 0) * minShare;
  return out.filter((x) => x.size >= least).slice(0, max);
}

/** Metres a person's shell is set back from the eye (their hollows never show it). */
export const HULL_BACK_M = 0.06;

const VERTEX = /* glsl */`
#define HULL_BACK_M ${HULL_BACK_M.toFixed(3)}
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
uniform mat4 toRoot;
uniform float hull;
uniform float width;
uniform float viewH;
varying vec3 vN;
varying vec3 vV;
varying vec3 vRoot;
void main() {
  #include <morphinstance_vertex>
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  if ( hull > 0.5 ) {
    // Kevin 2026-12-07: a person's outer edge alone. The body's back faces, pushed out along
    // their normals by the line's width in pixels at their depth: the body itself hides all of
    // this shell but the rim past its silhouette (an inverted hull; no stencil, no extra pass).
    float px = 2.0 * max( -mvPosition.z, 0.01 ) / ( viewH * projectionMatrix[1][1] );
    // Outward: a BackSide material has three flip its normal (FLIP_SIDED), which would
    // push the shell inward, inside the body, where nothing of it shows.
    vec3 outN = transformedNormal;
    #ifdef FLIP_SIDED
      outN = - outN;
    #endif
    mvPosition.xyz += normalize( outN ) * ( width + 1.0 ) * px;
    // Set back a few centimetres: where the shell crosses the body's own hollows (eye sockets,
    // the mouth, a fold) it then stays behind the near surface, and only the outer rim, with
    // the street far behind it, is seen.
    mvPosition.z -= HULL_BACK_M;
    gl_Position = projectionMatrix * mvPosition;
  }
  vN = transformedNormal;
  vV = -mvPosition.xyz;
  vRoot = ( toRoot * vec4( position, 1.0 ) ).xyz;
}`;

const FRAGMENT = /* glsl */`
uniform vec3 lineColour;
uniform vec3 keyColour;
uniform float width;
uniform float strength;
uniform float frame;
uniform float band;
uniform vec3 across;
uniform vec3 boxMin;
uniform vec3 boxMax;
uniform float hull;
varying vec3 vN;
varying vec3 vV;
varying vec3 vRoot;
void main() {
  if ( hull > 0.5 ) {
    gl_FragColor = vec4( lineColour, 0.95 * strength );
    #include <colorspace_fragment>
    return;
  }
  vec3 n = normalize( vN );
  vec3 v = normalize( vV );
  // Pixels to the silhouette: where n.v reaches 0, at the rate it is falling across the screen.
  float ndv = abs( dot( n, v ) );
  float px = ndv / max( fwidth( ndv ), 1e-4 );
  float glow = 0.0;
  if ( frame > 0.5 ) {
    // A leaf: its own box edge, not its mouldings' and bars' silhouettes. Pixels to that edge
    // on the axes this face runs along (an axis it is flat in does not change across it, and
    // says nothing); and, because a leaf's true edge is often tucked behind its frame, a soft
    // band (the band uniform, in metres) in from it, so the part of the leaf one sees is marked.
    vec3 d = max( min( vRoot - boxMin, boxMax - vRoot ), 0.0 );
    vec3 fw = fwidth( vRoot );
    // Never through its thickness: the sides of its planks, mouldings and bars all lie within
    // a few centimetres of its two faces (across is 0 on that axis).
    vec3 runs = step( vec3( 1e-5 ), fw ) * across;
    vec3 p = mix( vec3( 1e4 ), d / max( fw, vec3( 1e-6 ) ), runs );
    px = min( p.x, min( p.y, p.z ) );
    vec3 m = mix( vec3( 1e4 ), d, runs );
    glow = ( 1.0 - smoothstep( 0.0, band, min( m.x, min( m.y, m.z ) ) ) ) * 0.28;
  }
  float line = 1.0 - smoothstep( width - 0.5, width + 0.5, px );
  float key = ( 1.0 - smoothstep( width + 0.5, width + 1.75, px ) ) - line;
  float aLine = max( line, glow ) * strength;
  float aKey = max( key, 0.0 ) * 0.45 * ( 1.0 - glow ) * strength;
  float a = aLine + aKey;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( ( lineColour * aLine + keyColour * aKey ) / a, min( a, 1.0 ) );
  #include <colorspace_fragment>
}`;

function makeMaterial() {
  const m = new THREE.ShaderMaterial({
    name: 'use-outline',
    uniforms: {
      lineColour: { value: new THREE.Color(...LINE_COLOUR) },
      keyColour: { value: new THREE.Color(...KEY_COLOUR) },
      width: { value: 2 },
      strength: { value: 0 },
      frame: { value: 0 },
      band: { value: FRAME_BAND_M },
      across: { value: new THREE.Vector3(1, 1, 1) },
      boxMin: { value: new THREE.Vector3() },
      boxMax: { value: new THREE.Vector3() },
      toRoot: { value: new THREE.Matrix4() },
      hull: { value: 0 },
      viewH: { value: 1080 },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
    toneMapped: false,
    fog: false,
    lights: false,
  });
  return m;
}

/** 1 on the axes a leaf's box spans, 0 on its thickness (the box's thinnest axis). */
export function acrossOf(box) {
  const s = box.getSize(new THREE.Vector3());
  const thin = s.x <= s.y && s.x <= s.z ? 0 : s.y <= s.z ? 1 : 2;
  return new THREE.Vector3(thin === 0 ? 0 : 1, thin === 1 ? 0 : 1, thin === 2 ? 0 : 1);
}

const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _box = new THREE.Box3();

/**
 * @param {object} o
 * @param {THREE.Object3D} o.scene                where the outline is drawn (main.js scene3d)
 * @param {() => object|null} o.current           the thing Interact would work (interactKey.current)
 * @param {() => boolean} [o.enabled]             the setting, and on foot in the town
 * @param {() => number} [o.height]               the drawing buffer's height, for the line width
 * @param {number} [o.recheckS]                   how often a held thing's meshes are re-read (a LOD swap)
 * @param {number} [o.peak]                       the line's full strength (1; a door's glow is fainter)
 */
export function createUseOutline({ scene, current, enabled = () => true, height = () => 1080, recheckS = 0.25, peak = 1 } = {}) {
  if (!scene || typeof current !== 'function') throw new Error('createUseOutline needs a scene and current()');
  const group = new THREE.Group();
  group.name = 'use-outline';
  group.renderOrder = 10;
  scene.add(group);
  const pool = [];                // materials, kept for the next thing (no recompiles)
  let parts = [];                 // [{ src, proxy, material }]
  let thing = null, mode = null, strength = 0, since = 0;
  let on = true;

  function take() { return pool.pop() ?? makeMaterial(); }
  function clear() {
    for (const p of parts) { p.proxy.removeFromParent(); pool.push(p.material); }
    parts = [];
  }

  function proxyFor(src, root, material) {
    let proxy;
    if (src.isSkinnedMesh && src.skeleton) {
      proxy = new THREE.SkinnedMesh(src.geometry, material);
      proxy.bind(src.skeleton, src.bindMatrix);
      proxy.bindMode = src.bindMode;
    } else proxy = new THREE.Mesh(src.geometry, material);
    proxy.name = `use-outline:${src.name || src.uuid}`;
    proxy.matrixAutoUpdate = false;
    proxy.matrixWorldAutoUpdate = false;
    proxy.frustumCulled = false;
    proxy.castShadow = false;
    proxy.receiveShadow = false;
    proxy.renderOrder = 10;
    proxy.layers.mask = src.layers.mask;
    if (src.morphTargetInfluences) {
      proxy.morphTargetInfluences = src.morphTargetInfluences;
      proxy.morphTargetDictionary = src.morphTargetDictionary;
    }
    proxy.userData.outlineOf = src;
    // The source's own place this frame: three calls this before it reads matrixWorld.
    proxy.onBeforeRender = () => {
      proxy.matrixWorld.copy(src.matrixWorld);
      if (src.morphTargetInfluences) proxy.morphTargetInfluences = src.morphTargetInfluences;
    };
    const ms = Array.isArray(src.material) ? src.material[0] : src.material;
    const u = material.uniforms;
    // A person's shell is their back faces (the front ones would cover them); no pull forward.
    u.hull.value = mode === 'hull' ? 1 : 0;
    material.side = mode === 'hull' ? THREE.BackSide : ms?.side ?? THREE.FrontSide;
    material.polygonOffset = mode !== 'hull';
    // The part's box, in its root's frame, for the frame line (skinned bodies take the silhouette only).
    const framed = mode === 'frame' && !src.isSkinnedMesh;
    u.frame.value = framed ? 1 : 0;
    if (framed) {
      _inv.copy(root.matrixWorld).invert();
      _m.multiplyMatrices(_inv, src.matrixWorld);
      u.toRoot.value.copy(_m);
    } else u.toRoot.value.identity();
    return proxy;
  }

  function build(list) {
    clear();
    // One box per root, the union of its meshes', in the root's frame.
    const boxes = new Map();
    if (mode === 'frame') {
      for (const { mesh, root } of list) {
        if (mesh.isSkinnedMesh) continue;
        const g = mesh.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        _inv.copy(root.matrixWorld).invert();
        _m.multiplyMatrices(_inv, mesh.matrixWorld);
        _box.copy(g.boundingBox).applyMatrix4(_m);
        const b = boxes.get(root) ?? new THREE.Box3();
        boxes.set(root, b.union(_box));
      }
    }
    for (const { mesh, root } of list) {
      const material = take();
      const proxy = proxyFor(mesh, root, material);
      const b = boxes.get(root);
      if (b) {
        const u = material.uniforms;
        u.boxMin.value.copy(b.min); u.boxMax.value.copy(b.max);
        u.across.value.copy(acrossOf(b));
      }
      group.add(proxy);
      parts.push({ src: mesh, proxy, material });
    }
  }

  const sameList = (list) => list.length === parts.length && list.every((x, i) => x.mesh === parts[i].src);

  /** Once a frame, before the draw. `dt` seconds. */
  function update(dt = 0) {
    const want = on && enabled() ? current() : null;
    if (!want) {
      if (parts.length) clear();
      thing = null; mode = null; strength = 0;
      group.visible = false;
      return null;
    }
    since += dt;
    if (want !== thing) {
      thing = want; mode = outlineMode(want); strength = 0; since = Infinity;
    }
    if (since >= recheckS) {
      since = 0;
      const list = outlineMeshes(outlineRoots(thing), { minShare: mode === 'hull' ? HULL_MIN_SHARE : 0 });
      if (!sameList(list)) build(list);
    }
    strength = Math.min(peak, strength + (FADE_S > 0 ? peak * dt / FADE_S : peak));
    const h = height();
    const width = lineWidthFor(h);
    let drawn = 0;
    for (const p of parts) {
      p.material.uniforms.viewH.value = Math.max(1, Number(h) || 1080);
      // The same mesh can change its geometry under the line: a face's expression wraps the
      // head's geometry while the person is near and unwraps it after, emptying the wrapper's
      // attributes. A proxy left on the old one is drawn with morph targets and no position,
      // and three throws reading its count (the Mac reports of Dec 7-9). Follow the mesh, and
      // draw nothing for a geometry with no position.
      if (p.proxy.geometry !== p.src.geometry) p.proxy.geometry = p.src.geometry;
      p.proxy.visible = shownFor(p.src) && !!p.proxy.geometry?.attributes?.position;
      if (p.proxy.visible) drawn += 1;
      p.material.uniforms.strength.value = strength;
      p.material.uniforms.width.value = width;
    }
    group.visible = drawn > 0;
    return thing;
  }

  return {
    group,
    update,
    /** Settings › Show: on or off; off draws nothing at once. */
    setEnabled(value) { on = value !== false; if (!on) update(0); },
    get enabled() { return on; },
    /** For the console, tests and the smoke: what is outlined, how, and in how many draws. */
    state() {
      return { on, thing: thing?.id ?? null, kind: thing?.kind ?? null, mode,
        parts: parts.length, draws: parts.filter((p) => p.proxy.visible).length, strength: +strength.toFixed(3) };
    },
    dispose() {
      clear();
      for (const m of pool) m.dispose();
      pool.length = 0;
      group.removeFromParent();
    },
  };
}

/**
 * THE DOORS YOU CAN OPEN (Kevin 2026-12-11: "something discrete marking the doors you can open so
 * we don't just try random doors, like a gentle glow outline understated"; Settings › Display ›
 * Nearby people, Glow on doors you can open, `doorGlow`, on by default, hud.js). The same line as
 * above at GLOW_PEAK of its strength, on the shut doors and gates within GLOW_M that Interact can
 * open (a thing that names what to outline), the nearest GLOW_MAX, and never the one the key names
 * now, which has the full line. An interior's door is ready to open once it is prepared, 40 m out
 * (interior-entry.js), so a door glows exactly when Open door will work on it.
 */
export const GLOW_M = 24;
export const GLOW_MAX = 6;
export const GLOW_PEAK = 0.4;

/** The door and gate things to glow, nearest first: shut, idle, outlinable, within maxM of (e, n). */
export function glowDoors(things, e, n, { exclude = null, maxM = GLOW_M, max = GLOW_MAX } = {}) {
  const out = [];
  for (const t of things ?? []) {
    if (!t || t === exclude || (t.kind !== 'door' && t.kind !== 'gate') || typeof t.outline !== 'function' || !Array.isArray(t.at)) continue;
    if (t.state !== 'closed' || t.running) continue;
    const d = Math.hypot(t.at[0] - e, t.at[1] - n);
    if (d <= maxM) out.push({ t, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, max).map((x) => x.t);
}

/**
 * @param {object} o
 * @param {THREE.Object3D} o.scene
 * @param {() => object[]} o.doors     the things to glow this frame (glowDoors)
 * @param {() => boolean} [o.enabled]  the setting, and on foot in the town
 * @param {() => number} [o.height]
 */
export function createDoorGlow({ scene, doors, enabled = () => true, height = () => 1080, peak = GLOW_PEAK, max = GLOW_MAX } = {}) {
  if (!scene || typeof doors !== 'function') throw new Error('createDoorGlow needs a scene and doors()');
  const live = new Map();    // thing id -> { target, outline }
  const spare = [];          // outlines kept for the next door (their materials too)
  let on = true;
  function slot() {
    const x = { target: null };
    x.outline = createUseOutline({ scene, current: () => x.target, height, peak });
    return x;
  }
  function update(dt = 0) {
    const want = on && enabled() ? (doors() ?? []).slice(0, max) : [];
    const ids = new Set(want.map((t) => t.id));
    for (const [id, x] of live) {
      if (ids.has(id)) continue;
      x.target = null; x.outline.update(0); live.delete(id); spare.push(x);
    }
    for (const t of want) {
      let x = live.get(t.id);
      if (!x) { x = spare.pop() ?? slot(); live.set(t.id, x); }
      x.target = t;
      x.outline.update(dt);
    }
    return want.length;
  }
  return {
    update,
    setEnabled(value) { on = value !== false; if (!on) update(0); },
    get enabled() { return on; },
    state() { return { on, doors: [...live.keys()], draws: [...live.values()].reduce((s, x) => s + x.outline.state().draws, 0) }; },
    dispose() { for (const x of [...live.values(), ...spare]) x.outline.dispose(); live.clear(); spare.length = 0; },
  };
}
