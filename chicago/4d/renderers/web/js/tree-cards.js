/**
 * tree-cards.js — a far tree is a soft picture of the very tree you walk up to.
 *
 * WHY. The owner, 2026-12-25, walking south on Pine Street in 1871: "there are still a lot of
 * cases of trees that pop in ... the close up trees look good but the far ones the branches and
 * leaves dont match and those fans replace with detail, would be nice if seamless distant were
 * blurry". Past the `mid` ring (44 m on Full) a tree was drawn as its `far` template: the same
 * limbs decimated and its leaves gathered into a few large fans at positions of their own
 * (tree-model.js crownGroups), then again as `distant`, then as a 32 px mass. No dissolve can
 * hide a change of shape, and each of those was one.
 *
 * WHAT. Past `mid` a tree is now one card, and what is on the card is that tree: its own `mid`
 * mesh photographed on the GPU, through its own materials, from VIEWS bearings at eye level and
 * as many from above. Nothing is modelled twice, so every limb and spray is where the mesh has
 * it; distance only takes detail away (the mip chain), which is the blur asked for.
 *
 * HOW it stays in register as the eye moves round it. Beside each picture's colour the sheet
 * keeps how deep each texel lies. A fragment follows its own ray to that depth in the two
 * pictures either side of the eye's bearing and reads each where the ray lands, so the pictures
 * agree with each other, and with the mesh, between the bearings they were taken from.
 *
 * LIGHT. The sheet holds the bark's and leaves' own colour and facing, not light: the card is lit
 * each frame by the sun and sky the mesh is lit by (leaf-light.js's rules for the leaves), takes
 * the shade of what stands between it and the sun, and is shaded by its own crown analytically
 * (the mesh's leaves shade one another through the shadow map, which a flat card cannot).
 * In the sun's pass the same card turns to face the sun, so it casts its own crown.
 *
 * COST. Two triangles a tree at every distance (90 for `far`, 46 for `distant` before), eight
 * floats a tree, and the sheet (`stats.bytes`). The pictures are taken again only when a Season's
 * own look moves (`refresh`), never per frame. With no renderer (the Node tests) the sheet has its
 * layout and no picture.
 */
import * as THREE from 'three';
import { patchLeafLight } from './leaf-light.js';
import { seasonUniforms } from './season.js';

/** Bearings round the tree, and the height (radians) the upper row is taken from. */
export const VIEWS = 16;
const UPPER = 1.08;
/** The eye the upper row is taken with stands this far off; the lower row's, where the mesh takes over
 *  (`fromM`), at a walker's height, so there the picture and the mesh are one drawing. */
const UPPER_M = 70, EYE_M = 1.7;
/** A picture's size in texels (width, height) by detail. The upper row is half as tall. Both divide
 *  by 2^MAX_LOD, so a mip texel never mixes two pictures. */
export const TILE = { full: [128, 176], balanced: [112, 144], light: [56, 80] };
/** Light keeps its sheet at four bits a channel (`packed`): a phone counts the pictures against the tab's own limit. */
const packedAt = (detail) => detail === 'light';
export const MAX_LOD = 4;
/** Texels kept clear round each picture, at its own size. */
const PAD = 0.04;
/** Floats an instance: x, y, z, yaw; width, height scale, picture row (+ bare), fade. */
export const CARD_FLOATS = 8;
/** Past this many metres a card casts no shadow (the sun's box reaches 240 m). */
const CAST_M = 270;

/** The season uniforms that recolour a leaf or lay snow on it: what `refresh` watches. */
const LOOK = ['uChiBranchSnow', 'uChiFresh', 'uChiTurn', 'uChiDry', 'uChiWilt', 'uChiStraw', 'uChiBare', 'uChiFrost'];
const lookNow = () => LOOK.map((k) => Number(seasonUniforms[k]?.value) || 0);

/** Texels, bytes and the grid for `n` trees at a detail: what the sheet will cost. */
export function sheetLayout(n, detail = 'full', maxTexture = 4096) {
  const [tw, th] = TILE[detail] ?? TILE.full;
  const w = VIEWS * tw, h = th + th / 2;
  const cols = Math.max(1, Math.min(n, Math.floor(maxTexture / w)));
  const rows = Math.max(1, Math.ceil(n / cols));
  const W = cols * w, H = rows * h;
  // Colour at full size, depth and facing at half, each with its mips; the burnt trees' outlines, one byte a texel.
  const texels = W * H * 4 / 3;
  return { tw, th, cellW: w, cellH: h, cols, rows, W, H, fits: H <= maxTexture,
    bytes: Math.round(texels * 1.25 * (packedAt(detail) ? 2 : 4)), woodBytes: Math.round(texels) };
}

/** How high (radians) over a tree's middle the lower row's eye stands, and how far from it. */
const eyeOf = (H, fromM, row) => (row ? { el: UPPER, far: UPPER_M } : { el: Math.atan2(EYE_M - H / 2, fromM), far: Math.hypot(EYE_M - H / 2, fromM) });

/** What a template's pictures need to know of its mesh: its reach about its middle, seen from each row's eye. */
export function cardShape(wood, leaves, height, fromM = 44) {
  let r = 0.05, top = height;
  const each = (fn) => {
    for (const g of [wood, leaves]) {
      const p = g?.attributes?.position;
      for (let i = 0; i < (p?.count ?? 0); i++) fn(Math.hypot(p.getX(i), p.getZ(i)), p.getY(i));
    }
  };
  each((d, y) => { if (d > r) r = d; if (y > top) top = y; });
  // [half width, lowest, highest] on the plane through the tree's middle, over every bearing.
  const seen = [0, 1].map((row) => {
    const { el, far } = eyeOf(top, fromM, row), c = Math.cos(el), s = Math.sin(el);
    const out = [0.05, 0, 0];
    each((d, y0) => {
      const y = y0 - top / 2;
      out[0] = Math.max(out[0], far * d / Math.sqrt(Math.max(1, (far - y * s) ** 2 - d * d * c * c)));
      for (const z of [-d, d]) {
        const at = (y * c - z * s) * far / Math.max(1, far - y * s - z * c);
        out[1] = Math.min(out[1], at); out[2] = Math.max(out[2], at);
      }
    });
    return out;
  });
  // The crown the sun has to come through: the leaves' own box, and how much leaf fills it.
  let low = Infinity, high = -Infinity, wide = 0, area = 0;
  const p = leaves?.attributes?.position, idx = leaves?.index;
  const count = idx?.count ?? p?.count ?? 0;
  if (count > 3) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      low = Math.min(low, p.getY(i)); high = Math.max(high, p.getY(i));
      wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
    }
    for (let i = 0; i < count; i += 3) {
      const at = (k) => (idx ? idx.getX(k) : k);
      a.fromBufferAttribute(p, at(i)); b.fromBufferAttribute(p, at(i + 1)); c.fromBufferAttribute(p, at(i + 2));
      area += b.sub(a).cross(c.sub(a)).length() / 2;
    }
  }
  if (!(area > 0)) return { R: r, H: top, fromM, seen, crown: [top / 2, 1, 1, 0] };
  const ry = Math.max(0.2, (high - low) / 2), rx = Math.max(0.2, wide);
  // Leaves turned every way hide half their area; about half of a spray's card is leaf.
  const perM = 0.25 * area / (4 / 3 * Math.PI * rx * rx * ry);
  return { R: r, H: top, fromM, seen, crown: [(high + low) / 2, rx, ry, perM] };
}

/* ---- the picture taker ------------------------------------------------------ */

/** A leaf's edge in the picture: a little inside the mesh's own cut, whose thin rims the screen drops. */
const PICTURE_CUT = 0.5;

/** A tree material that writes its own colour and facing instead of its light. */
function bakeMaterial(base, leaves) {
  const m = new THREE.MeshStandardMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(m, base);
  m.name = `${base.name}-picture`;
  m.alphaToCoverage = false;
  if (leaves) m.alphaTest = PICTURE_CUT;
  m.fog = false; m.envMap = null; m.toneMapped = false;
  const uDepth = { value: { to: new THREE.Vector4(0, 0, 1, 0), D: 1 } };
  m.userData = { uDepth };
  m.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile.call(base, shader, renderer);
    shader.uniforms.uCardDepth = uDepth;
    const at = '#include <opaque_fragment>';
    // Everything after this line only lights or grades the colour; the picture is taken before it.
    const cut = shader.fragmentShader.indexOf(at);
    if (cut < 0) throw new Error('tree cards: missing opaque_fragment');
    shader.fragmentShader = `layout(location = 1) out highp vec4 chiCardAux;
uniform struct { vec4 to; float D; } uCardDepth;
${shader.fragmentShader.slice(0, cut)}
  // vViewPosition is minus the view-space position.
  chiCardAux = vec4(normalize(normal).xy * .5 + .5, clamp((uCardDepth.to.w - dot(vViewPosition, uCardDepth.to.xyz)) / uCardDepth.D * .5 + .5, 0., 1.),
    ${leaves ? 'clamp(chiMembrane * .5, .12, 1.)' : '0.'});
  gl_FragColor = vec4(clamp(diffuseColor.rgb, 0., 1.), 1.);
}`;
  };
  m.customProgramCacheKey = () => `${base.customProgramCacheKey()}|tree-card-picture-${leaves ? 'l' : 'w'}`;
  return m;
}

/** Shares a mesh's buffers without the wind's `aFlex`, so the picture is taken in still air. */
function still(geometry, start = 0, count = Infinity) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geometry.attributes)) if (k !== 'aFlex') g.setAttribute(k, a);
  g.setIndex(geometry.index);
  g.setDrawRange(start, count);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

/**
 * Lets go of a `still` geometry. Three frees a geometry's buffers with it, and these are the live
 * mesh's own. Before that mesh is first drawn they may go (`free`): its first draw uploads them
 * again, which is when a phone lets go of the page's copy (upload-release.js). After it they may
 * not: the mesh would draw from nothing, and a released array could never be uploaded again.
 */
function letGo(g, free) {
  if (!free) { for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.setIndex(null); }
  g.dispose();
}

const COPY_VERTEX = 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/**
 * The scratch is drawn at twice a tile with four samples a pixel; the sheet takes its mean. `what`:
 * the colour, the half-size `aux`, or a burnt tree's `wood`, its cover alone.
 *
 * Packed, four bits a channel hold the colour's square root (its darks are where leaves live) and
 * the aux with its neutral on a whole step, each dithered so a flat colour stays flat at a distance.
 */
const DITHER = `
vec4 chiDither(vec4 v) { return clamp(v + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)) + vec4(0., .31, .57, .83))) - .5) / 15., 0., 1.); }`;
const copyMaterial = (what, packed) => new THREE.ShaderMaterial({
  uniforms: { uFrom: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: COPY_VERTEX,
  fragmentShader: `uniform sampler2D uFrom; varying vec2 vAt;${DITHER}
void main() { ${what === 'aux' ? `vec2 p = 1. / vec2(textureSize(uFrom, 0));
  gl_FragColor = .25 * (texture2D(uFrom, vAt + p) + texture2D(uFrom, vAt - p) + texture2D(uFrom, vAt + vec2(p.x, -p.y)) + texture2D(uFrom, vAt + vec2(-p.x, p.y)));
  ${packed ? 'gl_FragColor = chiDither((gl_FragColor * 14. + 1.) / 15.);' : ''}`
    : what === 'wood' ? 'gl_FragColor = vec4(texture2D(uFrom, vAt).a);'
      : `gl_FragColor = texture2D(uFrom, vAt);
  ${packed ? 'float a = gl_FragColor.a; gl_FragColor = a > .02 ? vec4(chiDither(vec4(sqrt(gl_FragColor.rgb / a) * a, 0.)).rgb, a) : vec4(0.);' : ''}`} }`,
});

/**
 * The sheet: every template's pictures, and the material that draws a tree from them.
 *
 * @param {object} o
 *   renderer    the app's renderer, or null (no picture: the Node tests)
 *   woodMat, leafMat  the materials the trees themselves are drawn with
 *   templates   [{ wood, leaves, shape }] — each part { geometry, start, count } of its `mid` mesh
 *               (a BatchedMesh's own buffers serve), and its `cardShape`
 *   detail      full | balanced | light
 *   confidence  the Confidence view (its patch), or null
 */
export async function createTreeCards({ renderer = null, woodMat, leafMat, templates, detail = 'full', confidence = null,
  checkpoint = () => null, problems = [], afterTreePicture = null }) {
  const n = templates.length;
  const lowSpec = detail === 'light';
  const maxTexture = Math.min(8192, renderer?.capabilities?.maxTextureSize ?? 4096);
  const packed = packedAt(detail);
  const layout = sheetLayout(n, detail, maxTexture);
  const uniforms = {
    uCardMap: { value: null }, uCardAux: { value: null }, uCardWood: { value: null },
    uCardGrid: { value: new THREE.Vector4() },
    uCardShape: { value: templates.map((t) => new THREE.Vector4(t.shape.R, t.shape.H, t.shape.crown[0], t.shape.crown[3])) },
    uCardCrown: { value: templates.map((t) => new THREE.Vector4(t.shape.crown[1], t.shape.crown[2], t.shape.seen[0][0], t.shape.seen[1][0])) },
    uCardSpan: { value: templates.map((t) => new THREE.Vector4(t.shape.seen[0][1], t.shape.seen[0][2], t.shape.seen[1][1], t.shape.seen[1][2])) },
    uCardFrom: { value: templates[0]?.shape.fromM ?? 44 },
    uCardBare: { value: new THREE.Vector3(0.16, 0.13, 0.1) },
  };
  const stats = { templates: n, bytes: 0, bakes: 0, bakeMs: 0, layout };
  // T-3751: a tree the fire has been through is its wood alone. `wood` is that outline and nothing
  // else (charred wood is one colour), taken the first time a fire bares a tree and not before.
  let map = null, aux = null, wood = null, look = null, disposed = false;

  const target = (W, H, name, { srgb = false, ...of } = {}) => {
    const rt = new THREE.WebGLRenderTarget(W, H, { type: packed ? THREE.UnsignedShort4444Type : THREE.UnsignedByteType, depthBuffer: false,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, ...of });
    if (srgb) rt.texture.colorSpace = THREE.SRGBColorSpace;
    rt.texture.name = name;
    return rt;
  };
  if (!layout.fits) problems.push(`tree cards: ${n} trees do not fit a ${maxTexture} px sheet`);
  uniforms.uCardGrid.value.set(layout.cols, layout.rows, layout.tw, layout.th);
  if (renderer) {
    stats.bytes = layout.bytes;
    map = target(layout.W, layout.H, 'tree_cards', { srgb: !packed });
    aux = target(layout.W / 2, layout.H / 2, 'tree_cards_depth');
    uniforms.uCardMap.value = map.texture; uniforms.uCardAux.value = aux.texture;
  }

  /**
   * Take every picture, a tree at a time with `pause` between; `burnt`, the outlines of the wood
   * alone. A newer bake ends an older one of its own kind.
   */
  const baking = { leafed: 0, burnt: 0 };
  const bake = async (pause = () => null, burnt = false) => {
    if (!renderer || disposed) return;
    const kind = burnt ? 'burnt' : 'leafed', mine = ++baking[kind], first = stats.bakes === 0;
    const t0 = performance.now();
    if (!burnt) look = lookNow();
    const { tw, th, cellW, cellH, cols } = layout;
    const bw = bakeMaterial(woodMat, false), bl = bakeMaterial(leafMat, true);
    const scratch = new THREE.WebGLRenderTarget(tw * 2, th * 2, { count: 2, samples: 4, type: THREE.UnsignedByteType,
      depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    scratch.textures[0].colorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
    // Where each picture goes: the sheet, its material, the scratch it is read from, how much smaller it is.
    const copies = burnt ? [[wood, copyMaterial('wood'), scratch.textures[0], 1]]
      : [[map, copyMaterial('colour', packed), scratch.textures[0], 1], [aux, copyMaterial('aux', packed), scratch.textures[1], 2]];
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copies[0][1]); quad.frustumCulled = false;
    const copyScene = new THREE.Scene(); copyScene.add(quad);
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const own = [];
    const clear = new THREE.Color(), across = new THREE.Vector3();
    const draw = (k) => {
      const t = templates[k];
      const { R, H } = t.shape;
      const parts = [[t.wood, bw]];
      if (!burnt && t.leaves.count > 3) parts.push([t.leaves, bl]);
      const meshes = parts.map(([part, mat]) => {
        const g = still(part.geometry, part.start, part.count); own.push(g);
        const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
        return mesh;
      });
      const D = Math.hypot(R, H / 2);
      const x0 = (k % cols) * cellW, y0 = Math.floor(k / cols) * cellH;
      for (let row = 0; row < 2; row++) {
        const { el, far } = eyeOf(H, t.shape.fromM, row), [hx, lo, hi] = t.shape.seen[row];
        // The tile's frame, a clear rim included, on the plane through the tree's middle.
        const near = Math.max(0.5, far - D - 1), k0 = near / far, rim = PAD / (1 - 2 * PAD);
        for (let v = 0; v < VIEWS; v++) {
          const a = v * 2 * Math.PI / VIEWS;
          const x1 = hx * (1 + 2 * rim) * k0, y1 = (lo - (hi - lo) * rim) * k0, y2 = (hi + (hi - lo) * rim) * k0;
          cam.projectionMatrix.makePerspective(-x1, x1, y2, y1, near, far + D + 1, renderer.coordinateSystem);
          cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
          cam.position.set(Math.sin(a) * Math.cos(el) * far, H / 2 + Math.sin(el) * far, Math.cos(a) * Math.cos(el) * far);
          cam.up.set(0, 1, 0); cam.lookAt(0, H / 2, 0);
          // How far a texel stands before the tree's middle: at eye level off the upright plane through
          // its axis, where a trunk and the sky beside it both read nought, so no bearing moves a trunk.
          cam.updateMatrixWorld();
          across.set(Math.sin(a) * (row ? Math.cos(el) : 1), row ? Math.sin(el) : 0, Math.cos(a) * (row ? Math.cos(el) : 1));
          const start = cam.position.dot(across) - (H / 2) * across.y;
          across.transformDirection(cam.matrixWorldInverse);
          for (const m of [bw, bl]) { m.userData.uDepth.value.to.set(across.x, across.y, across.z, start); m.userData.uDepth.value.D = D; }
          renderer.setRenderTarget(scratch);
          renderer.setClearColor(0x000000, 0);
          renderer.clear(true, true, false);
          // The second target clears to the crown's middle, facing the eye: a silhouette's edge.
          const gl = renderer.getContext();
          gl.clearBufferfv(gl.COLOR, 1, NEUTRAL);
          renderer.render(scene, cam);
          const x = x0 + v * tw, y = y0 + (row ? th : 0), h = row ? th / 2 : th;
          const last = k === n - 1 && row === 1 && v === VIEWS - 1;
          for (const [to, mat, tex, s] of copies) {
            mat.uniforms.uFrom.value = tex; quad.material = mat;
            to.viewport.set(x / s, y / s, tw / s, h / s); to.scissor.copy(to.viewport); to.scissorTest = true;
            renderer.setRenderTarget(to);
            const mips = to.texture.generateMipmaps;
            to.texture.generateMipmaps = last;
            try { renderer.render(copyScene, flat); } finally { to.texture.generateMipmaps = mips; }
          }
        }
      }
      for (const mesh of meshes) scene.remove(mesh);
    };
    for (let k = 0; k < n; k++) {
      const wait = pause(); if (wait) await wait;
      if (disposed || mine !== baking[kind]) break;
      const prev = { target: renderer.getRenderTarget(), face: renderer.getActiveCubeFace?.(), mip: renderer.getActiveMipmapLevel?.(),
        alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadow: renderer.shadowMap.autoUpdate, xr: renderer.xr?.enabled };
      renderer.getClearColor(clear);
      renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; if (renderer.xr) renderer.xr.enabled = false;
      try { draw(k); } finally {
        renderer.setRenderTarget(prev.target, prev.face, prev.mip);
        renderer.setClearColor(clear, prev.alpha);
        renderer.autoClear = prev.auto; renderer.shadowMap.autoUpdate = prev.shadow; if (renderer.xr) renderer.xr.enabled = prev.xr;
      }
      // Each tree renders 32 views and copies both targets. On a 32-bit
      // desktop the whole sheet could queue in one CPU slice, outside
      // the upload budget. Restore the renderer before yielding, including
      // after the last tree and before the temporary targets are freed.
      if (first && afterTreePicture) await afterTreePicture();
    }
    if (!disposed && mine === baking[kind]) for (const [rt] of copies) { rt.viewport.set(0, 0, rt.width, rt.height); rt.scissorTest = false; }
    for (const x of [bw, bl, scratch, quad.geometry, ...copies.map((c) => c[1])]) x.dispose();
    for (const g of own) letGo(g, first);
    stats.bakes++; stats.bakeMs = Math.round(performance.now() - t0);
  };

  const gl = renderer?.getContext?.();
  const samples = gl?.getContextAttributes?.()?.antialias ?? false;
  // With MSAA on the UHD 630, alpha-to-coverage holds more of a twig
  // than the mesh does. Calibrate only that colour pass. A browser that
  // withholds the renderer name keeps the usual coverage.
  const debug = samples && gl.getExtension?.('WEBGL_debug_renderer_info');
  const intelCoverage = !!debug && /Intel.*\bUHD Graphics 630\b.*Direct3D11/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  const patch = (material, { depth = false, near = 0, far = 1e9 } = {}) => {
    material.defines = { ...(material.defines ?? {}), CHI_CARDS: n };
    confidence?.patch(material);
    if (!depth) patchLeafLight(material, { lowSpec: true, mask: 'chiMembrane' });
    patchCard(material, { ...uniforms, uCardBand: { value: new THREE.Vector2(near, far) } }, { depth, soft: samples, lowSpec, packed, intelCoverage: intelCoverage && !depth });
    return material;
  };
  const materials = new Set();
  /**
   * The materials one draw of cards needs: drawn between `near` and `far` metres of the eye (in
   * the shader, so the sun's pass keeps the same trees).
   */
  const materialsFor = (band = {}) => {
    const card = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, alphaTest: 0.02 });
    card.name = 'tree-card';
    card.shadowSide = THREE.DoubleSide;   // the card faces the sun in its pass, where a front face is culled
    // Leaf edges a card's texel holds as part-cover are drawn as part-cover where the page has samples to give.
    card.alphaToCoverage = samples;
    // The part-cover goes to the samples, not into the canvas's own alpha, where the page behind would show through.
    Object.assign(card, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.02, side: THREE.DoubleSide });
    const r = new THREE.MeshDistanceMaterial({ alphaTest: 0.02, side: THREE.DoubleSide });
    const out = { card: patch(card, band), depth: patch(d, { ...band, depth: true }), distance: patch(r, { ...band, depth: true }) };
    for (const m of Object.values(out)) materials.add(m);
    return out;
  };

  await bake(checkpoint);
  return {
    stats, uniforms, materialsFor, get map() { return map; }, get aux() { return aux; }, get wood() { return wood; },
    shapes: templates.map((t) => t.shape), count: n,
    /** Take the burnt trees' pictures (their wood alone), once. */
    needBare() {
      if (wood || !renderer || disposed) return;
      wood = target(layout.W, layout.H, 'tree_cards_wood', { format: THREE.RedFormat, type: THREE.UnsignedByteType });
      uniforms.uCardWood.value = wood.texture;
      stats.bytes += layout.woodBytes;
      void bake(undefined, true);
    },
    /** Take the pictures again if the Season's own look has moved since they were taken. */
    refresh() {
      if (!look || !renderer) return false;
      const now = lookNow();
      if (!now.some((v, i) => Math.abs(v - look[i]) > 0.06)) return false;
      void bake(nextFrame);   // a tree a frame, the walk going on
      return true;
    },
    dispose() {
      disposed = true;
      map?.dispose(); aux?.dispose(); wood?.dispose();
      for (const m of materials) m.dispose();
      materials.clear();
    },
  };
}
const nextFrame = () => new Promise((r) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => r()); else setTimeout(r, 16); });
const NEUTRAL = new Float32Array([0.5, 0.5, 0.5, 0]);

/* ---- the card --------------------------------------------------------------- */

const SHARED = /* glsl */`
uniform vec4 uCardGrid; uniform vec2 uCardBand;
uniform vec4 uCardShape[CHI_CARDS], uCardCrown[CHI_CARDS], uCardSpan[CHI_CARDS]; uniform float uCardFrom;
`;
const VARY = /* glsl */`
varying vec3 vCardAt; varying vec2 vCardPx; varying float vCardFade;
flat varying vec4 vCardEye;   // the eye in the tree's own frame (w 1), or the way to it (w 0)
flat varying vec4 vCardBody;  // R, H, picture row, burnt
flat varying vec4 vCardView;  // first bearing, blend to the next, blend to the upper row, metres of a unit
flat varying vec4 vCardLeaf;  // crown mid height, its radius, half height, leaf a metre
flat varying vec4 vCardYaw;   // its turn; the pictures' half widths
flat varying vec4 vCardSpan;  // the pictures' lowest and highest
`;

const VERTEX = /* glsl */`
{
  float chiRow = floor(aCardB.z * .5), chiBurnt = mod(aCardB.z, 2.);
  int chiT = int(chiRow);
  vec4 chiShape = uCardShape[chiT];
  float R = chiShape.x, H = chiShape.y;
  vec2 cy = vec2(cos(aCardA.w), sin(aCardA.w));
  vec3 chiSize = vec3(aCardB.x, aCardB.y, aCardB.x);
  // The eye, from the view matrix alone, so the sun's pass turns the card to the sun.
  mat3 chiV = mat3(viewMatrix);
  bool chiFlat = projectionMatrix[2][3] == 0.;
  vec3 chiEyeW = chiFlat ? vec3(chiV[0].z, chiV[1].z, chiV[2].z) : -(viewMatrix[3].xyz * chiV);
  vec3 chiTo = chiFlat ? chiEyeW : chiEyeW - (modelMatrix * vec4(aCardA.xyz, 1.)).xyz;
  // Into the tree's own frame: turned back, then unscaled.
  vec3 chiE = vec3(chiTo.x * cy.x - chiTo.z * cy.y, chiTo.y, chiTo.x * cy.y + chiTo.z * cy.x) / chiSize;
  vec3 chiMid = vec3(0., H * .5, 0.);
  vec3 chiD = chiFlat ? chiE : chiE - chiMid;
  float chiFar = length(chiD);
  chiD /= max(chiFar, 1e-4);
  float chiLevel = length(chiD.xz);
  vec3 chiR = chiLevel > 1e-3 ? vec3(chiD.z, 0., -chiD.x) / chiLevel : vec3(1., 0., 0.);
  vec3 chiU = cross(chiD, chiR);
  // The card covers the tree's cylinder from here; a near eye sees a little round it.
  float chiGrow = 1.04 * (chiFlat ? 1. : min(1.6, chiFar / max(chiFar - R, .25)));
  vec2 chiHalf = vec2(R, H * .5 * chiLevel + R * abs(chiD.y)) * chiGrow;
  vec3 chiP = chiMid + chiR * position.x * 2. * chiHalf.x + chiU * position.y * 2. * chiHalf.y;
  vCardAt = chiP;
  vCardPx = position.xy * 2. * chiHalf / vec2(R, H * .5 * chiLevel + R * abs(chiD.y));
  vCardEye = vec4(chiE, chiFlat ? 0. : 1.);
  float chiAz = mod(atan(chiD.x + 1e-6, chiD.z) * ${(VIEWS / (2 * Math.PI)).toFixed(8)}, ${VIEWS}.);
  float chiRise = smoothstep(.32, .78, asin(clamp(chiD.y, -1., 1.)));
  // A hair under zero wraps to VIEWS itself, which is the first bearing again.
  vCardView = vec4(mod(floor(chiAz), ${VIEWS}.), smoothstep(.3, .7, fract(chiAz)), chiRise, aCardB.y);
  vCardBody = vec4(R, H, chiRow, chiBurnt);
  vCardLeaf = vec4(chiShape.z, uCardCrown[chiT].xy, chiShape.w * aCardB.x * (1. - chiBurnt));
  vCardYaw = vec4(cy, uCardCrown[chiT].zw); vCardSpan = uCardSpan[chiT];
  vCardFade = aCardB.w;
  vec3 chiW = chiP * chiSize;
  transformed = aCardA.xyz + vec3(chiW.x * cy.x + chiW.z * cy.y, chiW.y, -chiW.x * cy.y + chiW.z * cy.x);
  float chiOff = distance((modelMatrix * vec4(aCardA.xyz, 1.)).xz, uCardAnchor.xz);
  if (aCardB.x <= 0. || chiOff < uCardBand.x || chiOff >= uCardBand.y || (chiFlat && chiOff > ${CAST_M}.)) transformed = vec3(0.);
}
`;

/** A trunk's own colour before the fire's (`uCardBare`) is laid over it. */
const BURNT = 'vec3(.2, .16, .12)';
/** The two pictures either side of the eye, each read where the fragment's ray lands in it. */
const LOOKUP = /* glsl */`
uniform sampler2D uCardMap, uCardAux, uCardWood;
vec4 chiCardTexel(vec2 uv, float view, float upper, float lod, bool deep) {
  // Clear of the tile's rim by half a texel of the mip read, so no neighbour bleeds in.
  vec2 tile = vec2(uCardGrid.z, uCardGrid.w * (upper > .5 ? .5 : 1.));
  vec2 rim = .5 * exp2(max(lod, 1.)) / tile;
  vec2 f = clamp((uv - .5) * ${(1 - 2 * PAD).toFixed(4)} + .5, rim, 1. - rim);
  float row = vCardBody.z;
  vec2 cell = vec2(mod(row, uCardGrid.x), floor(row / uCardGrid.x));
  vec2 px = vec2(view * tile.x, upper > .5 ? uCardGrid.w : 0.) + f * tile;
  vec2 at = (cell + px / vec2(${VIEWS}. * uCardGrid.z, 1.5 * uCardGrid.w)) / uCardGrid.xy;
  bool burnt = vCardBody.w > .5;
  if (deep) {
    vec4 g = textureLod(uCardAux, at, max(0., lod - 1.));
#ifdef CHI_CARD_PACKED
    g = (g * 15. - 1.) / 14.;
#endif
    // Charred wood keeps the tree's own depth; its facing and leaves went with the crown.
    return burnt ? vec4(.5, .5, g.z, 0.) : g;
  }
  if (burnt) return vec4(${BURNT}, 1.) * textureLod(uCardWood, at, lod).r;
  vec4 c = textureLod(uCardMap, at, lod);
#ifdef CHI_CARD_PACKED
  c.rgb *= c.rgb / max(c.a, 1e-3);
#endif
  return c;
}
void chiCardView(float view, float upper, float lod, vec3 from, vec3 ray, inout vec4 colour, inout float cover, inout vec4 facing, inout vec3 at, float share) {
  float R = vCardBody.x, H = vCardBody.y, a = view * ${(2 * Math.PI / VIEWS).toFixed(8)};
  // The eye this picture was taken with (eyeOf).
  vec2 stand = vec2(uCardFrom, ${EYE_M} - H * .5);
  float el = upper > .5 ? ${UPPER} : atan(stand.y, stand.x), away = upper > .5 ? ${UPPER_M}. : length(stand);
  vec3 v = vec3(sin(a) * cos(el), sin(el), cos(a) * cos(el)), r = vec3(cos(a), 0., -sin(a)), u = cross(v, r);
  vec3 span = upper > .5 ? vec3(vCardYaw.w, vCardSpan.zw) : vec3(vCardYaw.z, vCardSpan.xy);
  float D = length(vec2(R, H * .5));
  // The plane its depths are told from (bake): upright through the axis, or square to the eye above.
  vec3 plane = upper > .5 ? v : vec3(sin(a), 0., cos(a));
  float into = min(dot(ray, plane), -.2), start = dot(from, plane);
  // Far off the bearing it was taken from, a picture's near leaves hide what the ray would meet:
  // there it is laid flat instead of guessed at.
  float trust = smoothstep(.84, .96, -dot(ray, v));
  float z = 0.; vec3 p; vec2 uv;
  for (int i = 0; i <= CHI_CARD_STEPS; i++) {
    p = from + ray * ((z - start) / into);
    uv = vec2(dot(p, r), dot(p, u)) * away / (away - dot(p, v));
    uv = vec2(uv.x / span.x * .5 + .5, (uv.y - span.y) / (span.z - span.y));
    // The crown's mass, not each leaf's own depth: a ray settles on it without tearing the spray.
    if (i < CHI_CARD_STEPS) z = (chiCardTexel(uv, view, upper, min(lod + CHI_CARD_WIDE, ${MAX_LOD}.), true).z * 2. - 1.) * D * trust;
  }
  vec4 c = chiCardTexel(uv, view, upper, lod, false);
  if (max(abs(uv.x - .5), abs(uv.y - .5)) > .53) c = vec4(0.);
  colour += c * share;
  // Halfway between two bearings a trunk half in each is still a trunk: either picture may hold it.
  cover += c.a * min(1., mix(1.7, 1., clamp(lod, 0., 1.)) * share);
#ifdef CHI_CARD_LIT
  vec4 g = chiCardTexel(uv, view, upper, lod, true);
  // A thin limb's texel is mostly sky, which holds the sheet's neutral facing: take that share out.
  vec2 n = clamp((g.xy * 2. - 1.) / max(c.a, .12), -1., 1.);
  vec3 facingHere = r * n.x + u * n.y + v * sqrt(max(.04, 1. - dot(n, n)));
  facing += vec4(facingHere * c.a, g.w) * share;
  at += p * share * c.a;
#endif
}
vec4 chiCard(out vec3 facing, out float leaf, out vec3 at) {
  vec3 mid = vec3(0., vCardBody.y * .5, 0.);
  vec3 ray = normalize(vCardEye.w > .5 ? vCardAt - vCardEye.xyz : -vCardEye.xyz);
  vec3 from = vCardAt - mid;
  vec2 q = vCardPx * .5 * uCardGrid.zw, dx = dFdx(q), dy = dFdy(q);
  float fine = .5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)), lod = clamp(fine, 0., ${MAX_LOD}.), cover = 0.;
  vec4 c = vec4(0.), g = vec4(0.); vec3 p = vec3(0.);
  float next = mod(vCardView.x + 1., ${VIEWS}.), t = vCardView.y, up = vCardView.z;
  if (up < .995) {
    if (t < .995) chiCardView(vCardView.x, 0., lod, from, ray, c, cover, g, p, (1. - t) * (1. - up));
    if (t > .005) chiCardView(next, 0., lod, from, ray, c, cover, g, p, t * (1. - up));
  }
  if (up > .005) {
    float low = max(0., lod - .5);
    if (t < .995) chiCardView(vCardView.x, 1., low, from, ray, c, cover, g, p, (1. - t) * up);
    if (t > .005) chiCardView(next, 1., low, from, ray, c, cover, g, p, t * up);
  }
  float w = 1. / max(c.a, 1e-3);
  facing = g.xyz * w; leaf = clamp(g.w * w * 2., 0., 2.); at = p * w + mid;
#ifdef CHI_CARD_LIT
  // A limb among leaves is a texel or two wide and its part-cover would speckle: it is drawn firmer.
  // Leaves keep their share of each picture, and so the sky between them.
  // A bare tree is all twigs, and firmer ones would close its crown.
  cover = mix(vCardLeaf.w > .01 ? cover * 1.5 : c.a, c.a, clamp(leaf * 1.5, 0., 1.));
#endif
  cover = min(1., cover);
  // Drawn larger than it was taken, a leafed tree's edge is drawn to the screen's own fineness.
  if (vCardLeaf.w > .01) cover = clamp((cover - .5) * clamp(exp2(-fine), 1., 1.7) + .47, 0., 1.) * step(.02, cover);
  return vec4(c.rgb * w, cover);
}
float chiCardNoise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

function patchCard(material, uniforms, { depth, soft, lowSpec, packed, intelCoverage }) {
  const twigCover = intelCoverage ? '(vCardBody.w > .5 ? .7 : 1.)' : '(vCardBody.w > .5 ? 1. : 1.35)';
  const prior = material.onBeforeCompile;
  const priorKey = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey
    ? String(prior) : material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    prior.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms, { uCardAnchor: CARD_ANCHOR });
    shader.vertexShader = `attribute vec4 aCardA, aCardB;\nuniform vec3 uCardAnchor;\n${SHARED}${VARY}${shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`)
      // The tree's own crown is shaded in the fragment; the map is asked only what else stands
      // between it and the sun, from the plane its own shadow is cast from.
      .replace('#include <shadowmap_vertex>', `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
{
  mat4 chiM = directionalShadowMatrix[0];
  vec3 chiL = -normalize(vec3(chiM[0].z, chiM[1].z, chiM[2].z));
  vec3 chiC = (modelMatrix * vec4(aCardA.xyz, 1.)).xyz + vec3(0., vCardBody.y * .5 * aCardB.y, 0.);
  worldPosition.xyz += chiL * (.6 - dot(worldPosition.xyz - chiC, chiL));
}
#endif
#include <shadowmap_vertex>`)}`;
    let f = `#define CHI_CARD_WIDE 2.\n#define CHI_CARD_STEPS ${depth || lowSpec ? 1 : 2}\n${depth ? '' : '#define CHI_CARD_LIT\n'}${packed ? '#define CHI_CARD_PACKED\n' : ''}${SHARED}${VARY}${LOOKUP}
${depth ? '' : 'uniform vec3 uCardBare;\nfloat chiMembrane = 0.; vec3 chiCardN; vec3 chiCardP;\n'}${shader.fragmentShader}`;
    f = f.replace('void main() {', `void main() {
  float chiN = chiCardNoise(gl_FragCoord.xy);
  // tree-instances.js patchFade: the mesh is kept by the same noise, so the two cover the screen between them.
  if (vCardFade < 1. && (vCardFade < 0. ? chiN < 1. + vCardFade : chiN >= vCardFade)) discard;`);
    f = f.replace('#include <map_fragment>', `
  vec3 chiFace; float chiLeaf; vec3 chiAt;
  vec4 chiTree = chiCard(chiFace, chiLeaf, chiAt);
  // Winter's twigs are finer than the sheet's texels: their part-cover is drawn a little heavier.
  if (vCardLeaf.w <= 0.) chiTree.a = min(1., chiTree.a * ${depth ? '2.6' : twigCover});
  ${depth ? 'diffuseColor.a = chiTree.a;' : `
  if (vCardBody.w > .5) chiTree.rgb *= uCardBare;
  diffuseColor = vec4(chiTree.rgb, chiTree.a);
  chiMembrane = chiLeaf; chiCardN = chiFace; chiCardP = chiAt;`}`);
    f = f.replace('#include <alphatest_fragment>', depth || !soft
      ? `if (diffuseColor.a < ${depth ? '.42' : '.36 + .16 * (chiN - .5)'}) discard;`
      // Four samples a pixel hold five steps of cover; the noise carries what falls between them.
      : 'diffuseColor.a = clamp(diffuseColor.a * 1.06 + .25 * (chiN - .5) * step(diffuseColor.a, .94), 0., 1.);\nif (chiTree.a < .02 || diffuseColor.a < .02) discard;');
    if (!depth) {
      f = f.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  float chiSpread = length(chiCardN);
  vec3 chiNW = vec3(chiCardN.x * vCardYaw.x + chiCardN.z * vCardYaw.y, chiCardN.y, -chiCardN.x * vCardYaw.y + chiCardN.z * vCardYaw.x);
  normal = normalize((viewMatrix * vec4(chiNW, 0.)).xyz);`);
      // The sun through the crown: how far the ray to it runs among this tree's own leaves.
      f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
  if (vCardLeaf.w > 0.) {
    vec3 chiSunW = directionalLights[0].direction * mat3(viewMatrix);
    vec3 chiSun = vec3(chiSunW.x * vCardYaw.x - chiSunW.z * vCardYaw.y, chiSunW.y, chiSunW.x * vCardYaw.y + chiSunW.z * vCardYaw.x);
    vec3 chiShape = vec3(vCardLeaf.y, vCardLeaf.z, vCardLeaf.y);
    vec3 o = (chiCardP - vec3(0., vCardLeaf.x, 0.)) / chiShape, s = chiSun / chiShape;
    float A = dot(s, s), B = dot(o, s), C = min(0., dot(o, o) - 1.);
    float chiThrough = max(0., (-B + sqrt(max(0., B * B - A * C))) / A);
    float chiOwn = exp(-CHI_CARD_SHADE * vCardLeaf.w * chiThrough);
    reflectedLight.directDiffuse *= chiOwn; reflectedLight.directSpecular *= chiOwn;
  }
#endif`);
    }
    shader.fragmentShader = `#define CHI_CARD_SHADE ${OWN_SHADE}\n${f}`;
  };
  material.customProgramCacheKey = () => `${priorKey}|tree-card-${depth ? 'd' : 'c'}${soft ? 's' : ''}${lowSpec ? 'l' : ''}${packed ? 'p' : ''}${intelCoverage ? 'i' : ''}`;
  material.needsUpdate = true;
}
/** How strongly a crown shades itself, set beside its own mesh (tools/qa_tree_cards.mjs). */
const OWN_SHADE = '.8';
/** Where the eye stands, for the band and the shadow's reach (the sun's pass has no eye of its own). */
const CARD_ANCHOR = { value: new THREE.Vector3() };
export const setCardEye = (eye) => CARD_ANCHOR.value.set(eye.x, eye.y, eye.z);

/**
 * One draw of cards: `room` trees in one packed buffer of CARD_FLOATS each. `write` packs a tree.
 */
export function createCardDraw(cards, room, { name = 'tree-cards', conf = 0.5, near = 0, far = 1e9, cast = true } = {}) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  for (const k of ['position', 'normal', 'uv']) geometry.setAttribute(k, quad.attributes[k]);
  geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(new Float32Array(4).fill(conf), 1));
  const array = new Float32Array(Math.max(1, room) * CARD_FLOATS);
  const buffer = new THREE.InstancedInterleavedBuffer(array, CARD_FLOATS);
  buffer.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aCardA', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute('aCardB', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
  geometry.instanceCount = 0;
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1e6, -1e6, -1e6), new THREE.Vector3(1e6, 1e6, 1e6));
  const mats = cards.materialsFor({ near, far });
  const mesh = new THREE.Mesh(geometry, mats.card);
  mesh.customDepthMaterial = mats.depth; mesh.customDistanceMaterial = mats.distance;
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.castShadow = cast; mesh.receiveShadow = true;
  // A picture is never aimed at: a far tree has no card to open (street-trees.js pickAt).
  mesh.raycast = () => {};
  mesh.userData.shapes = cards.shapes;
  return { mesh, array, buffer, room,
    dispose() { geometry.dispose(); mats.card.dispose(); mats.depth.dispose(); mats.distance.dispose(); } };
}

/** Pack one tree at slot `i`: where it stands, its turn, its two scales, its template, its state. */
export function writeCard(array, i, { x, y, z, yaw, w, k, row, bare = false, fade = 1 }) {
  const o = i * CARD_FLOATS;
  array[o] = x; array[o + 1] = y; array[o + 2] = z; array[o + 3] = yaw;
  array[o + 4] = w; array[o + 5] = k; array[o + 6] = row * 2 + (bare ? 1 : 0); array[o + 7] = fade;
}

/** Queue floats [lo, hi) of a draw's buffer for upload. */
export function touchCards(draw, lo, hi) {
  if (!(hi > lo)) return;
  // Ranges pile up while nothing is drawn (a hidden tab): then the whole buffer goes once.
  if (draw.buffer.updateRanges.length > 32) { draw.buffer.clearUpdateRanges(); lo = 0; hi = draw.array.length; }
  draw.buffer.addUpdateRange(lo, hi - lo);
  draw.buffer.needsUpdate = true;
}

/**
 * A wood's own cards (tree-instances.js): one a stem, shown while the stem is past its meshes. A
 * hidden stem is a card of no width. They are kept packed nearest first (`arrange`), because a
 * street of trees seen end on is thirty crowns deep and only the front ones need their light worked out.
 */
export function createCardSet(cards, room, options) {
  const draw = createCardDraw(cards, room, options);
  draw.mesh.geometry.instanceCount = room;
  const { array } = draw;
  const width = new Float32Array(room), on = new Uint8Array(room);
  const at = Uint32Array.from({ length: room }, (_, i) => i);   // stem -> its place in the draw
  let lo = Infinity, hi = -1, last = null;
  const mark = (n) => { if (n < lo) lo = n; if (n > hi) hi = n; };
  return {
    mesh: draw.mesh,
    place(i, card) { width[i] = card.w; writeCard(array, at[i], on[i] ? card : { ...card, w: 0 }); mark(at[i]); },
    show(i, yes) { on[i] = yes ? 1 : 0; array[at[i] * CARD_FLOATS + 4] = yes ? width[i] : 0; mark(at[i]); },
    shown: (i) => on[i] === 1,
    bare(i, yes) { const o = at[i] * CARD_FLOATS + 6; array[o] = Math.floor(array[o] / 2) * 2 + (yes ? 1 : 0); mark(at[i]); },
    fade(i, a) { array[at[i] * CARD_FLOATS + 7] = a; mark(at[i]); },
    /** Nearest first from here, in rings a fifth wider each: re-dealt once the eye has gone ARRANGE_M. */
    arrange(eye) {
      if (last && (last.x - eye.x) ** 2 + (last.z - eye.z) ** 2 < ARRANGE_M ** 2) return;
      last = { x: eye.x, z: eye.z };
      const ring = new Uint8Array(room), next = new Uint32Array(RINGS + 1);
      for (let i = 0; i < room; i++) {
        const o = at[i] * CARD_FLOATS, d2 = (array[o] - eye.x) ** 2 + (array[o + 2] - eye.z) ** 2;
        ring[i] = Math.min(RINGS - 1, Math.max(0, Math.floor(Math.log2(Math.max(1, d2 / 400)) * 1.9)));
        next[ring[i] + 1]++;
      }
      for (let r = 0; r < RINGS; r++) next[r + 1] += next[r];
      const was = array.slice();
      for (let i = 0; i < room; i++) {
        const n = next[ring[i]]++, o = at[i] * CARD_FLOATS;
        for (let f = 0; f < CARD_FLOATS; f++) array[n * CARD_FLOATS + f] = was[o + f];
        at[i] = n;
      }
      if (room) { lo = 0; hi = room - 1; }
    },
    flush() { if (hi >= lo) touchCards(draw, lo * CARD_FLOATS, (hi + 1) * CARD_FLOATS); lo = Infinity; hi = -1; },
    dispose() { draw.dispose(); },
  };
}
const ARRANGE_M = 24, RINGS = 32;
