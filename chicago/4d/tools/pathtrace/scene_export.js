/**
 * scene_export.js — runs INSIDE the app page (tools/site_films.mjs `export` job, T-4173).
 *
 * Takes the town exactly as the app holds it at this moment (the camera already at the
 * pose, the hour, season and level of detail the app chose there) and flattens what the
 * camera can see, plus everything close enough to throw a shadow into the frame, into a
 * plain glTF scene an offline path tracer can read:
 *
 *   - plain meshes keep their geometry; instanced and batched meshes are unrolled instance
 *     by instance (instance colours folded into vertex colours); skinned people are posed
 *     as they stand now (getVertexPosition applies the bones and morphs);
 *   - every piece is baked to world space and merged into one mesh per material, so the
 *     path tracer gets a few hundred objects rather than hundreds of thousands;
 *   - materials become plain PBR materials (colour, map, normal map, roughness, metalness,
 *     emission, alpha). The app's shader tricks (wind sway, cloth, soot, haze) do not
 *     travel; a tag on the material name says what a piece is (`|water`, `|glass`,
 *     `|leaf`, `|emit`) so the renderer can give it a physical surface;
 *   - the sky, clouds, stars, name cards, lines and sprites stay behind: the renderer
 *     brings a physical sky.
 *
 * Coordinates are moved so the camera stands over the origin (glTF wants small numbers);
 * `meta.origin` records the shift. Three's axes: x east, y up, z south.
 *
 * Nothing here changes the app: it only reads the scene and builds new objects.
 */
export async function exportView(THREE, GLTFExporter, WebGLTextureUtils, api, opts = {}) {
  const near = opts.near ?? 220;        // m — everything this close, seen or not (shadows, bounce)
  const far = opts.far ?? 2500;         // m — beyond `near`, only what the frustum holds
  const maxTris = opts.maxTriangles ?? 12e6;
  const maxTex = opts.maxTextureSize ?? 1024;
  const cam = api.camera;
  cam.updateMatrixWorld(true);
  // The camera is not parented into the scene; the terrain is.
  let root = api.terrain?.group ?? cam; while (root.parent) root = root.parent;
  root.updateMatrixWorld(true);

  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const eye = cam.getWorldPosition(new THREE.Vector3());
  const origin = new THREE.Vector3(Math.round(eye.x), 0, Math.round(eye.z));
  const toLocal = new THREE.Matrix4().makeTranslation(-origin.x, 0, -origin.z);

  const w = api.world ?? {};
  const skip = new Set([w.sky, w.clouds, w.nightSky, w.moon, w.horizonRing].filter(Boolean));
  const waterMats = new Set([api.terrain?.waterMaterial].filter(Boolean));

  const sphere = new THREE.Sphere();
  const keep = (s) => {
    const d = s.center.distanceTo(eye) - s.radius;
    if (d < near) return true;
    return d < far && frustum.intersectsSphere(s);
  };
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

  // ---- materials --------------------------------------------------------------------
  const matCache = new Map();
  const tagOf = (m, o) => {
    const n = `${m.name ?? ''} ${o.name ?? ''}`.toLowerCase();
    if (waterMats.has(m) || /water|river|lake|slough/.test(n)) return 'water';
    if (/glass|pane|window|lamp-glass/.test(n) && (m.transparent && (m.opacity ?? 1) < 0.85 || m.transmission > 0)) return 'glass';
    if (/leaves|foliage|grass|sward|hedge|canopy|flora/.test(n) && !/door|gate|wicket|board/.test(n)) return 'leaf';
    if (m.emissive && (m.emissiveIntensity ?? 1) > 0 && m.emissive.getHex() !== 0 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.15) return 'emit';
    return '';
  };
  // Textures are read back from the GPU through the app's own renderer: the app lets go of
  // most page copies after upload (texture residency, KTX2 levels), but the GPU copy is
  // the one it draws, so drawing it onto a quad and reading the pixels is exact. The
  // texture's own uv transform is set aside while it is read (the export keeps uvs as is).
  const R = api.renderer;
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.NoBlending, toneMapped: false, depthTest: false });
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat));
  const rb = new Map();
  const lostTex = { n: 0, read: 0 };
  const sizeOf = (t) => {
    const im = t.image ?? {};
    const w = im.width ?? t.mipmaps?.[0]?.width ?? 0, h = im.height ?? t.mipmaps?.[0]?.height ?? 0;
    return [w || 512, h || 512];
  };
  function tex(t, colour = true) {
    if (!t?.isTexture) return null;
    const key = t.uuid + (colour ? 'c' : 'd');
    if (rb.has(key)) return rb.get(key);
    let out = null;
    try {
      let [w, h] = sizeOf(t);
      const k = Math.min(1, maxTex / Math.max(w, h)); w = Math.max(4, Math.round(w * k)); h = Math.max(4, Math.round(h * k));
      const rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace });
      const auto = t.matrixAutoUpdate, saved = t.matrix.clone();
      t.matrixAutoUpdate = false; t.matrix.identity();
      quadMat.map = t; quadMat.needsUpdate = true;
      const prevRt = R.getRenderTarget(), prevClear = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha();
      R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(quadScene, quadCam);
      const px = new Uint8Array(w * h * 4);
      R.readRenderTargetPixels(rt, 0, 0, w, h, px);
      R.setRenderTarget(prevRt); R.setClearColor(prevClear, prevA);
      t.matrixAutoUpdate = auto; t.matrix.copy(saved);
      rt.dispose();
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      // readPixels row 0 is v = 0, which is the top row of a flipY = false image.
      cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
      out = new THREE.CanvasTexture(cv);
      out.flipY = false; out.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      out.wrapS = t.wrapS; out.wrapT = t.wrapT;
      out.name = t.name;
      lostTex.read++;
    } catch (e) { lostTex.n++; out = null; }
    rb.set(key, out);
    return out;
  }

  /**
   * The app's own ALBEDO, as the camera sees it: the frame drawn again with no sun, no
   * sky light, no fog and no tone mapping, under a white ambient of exactly pi (three's
   * Lambert term divides by pi), so each pixel is the surface colour the app's shaders
   * paint there — the procedural prairie, the soot, the weathering, the signs — with no
   * light in it. The renderer projects it from the camera onto what it sees, and the
   * path tracer supplies the light.
   */
  function albedoPass() {
    const lights = [];
    root.traverse((o) => { if (o.isLight) { lights.push([o, o.intensity]); o.intensity = 0; } });
    const st = { tm: R.toneMapping, ex: R.toneMappingExposure, fog: root.fog, env: root.environment, bg: root.background, ei: root.environmentIntensity };
    const skyVis = [...skip].map((o) => [o, o.visible]);
    for (const [o] of skyVis) o.visible = false;
    const amb = new THREE.AmbientLight(0xffffff, Math.PI);
    root.add(amb);
    R.toneMapping = THREE.NoToneMapping; R.toneMappingExposure = 1;
    root.fog = null; root.environment = null; root.background = new THREE.Color(0x000000);
    R.setRenderTarget(null);
    R.render(root, cam);
    const url = R.domElement.toDataURL('image/png');
    root.remove(amb);
    for (const [o, i] of lights) o.intensity = i;
    for (const [o, v] of skyVis) o.visible = v;
    R.toneMapping = st.tm; R.toneMappingExposure = st.ex; root.fog = st.fog; root.environment = st.env; root.background = st.bg;
    return url;
  }

  function convert(m, o) {
    let out = matCache.get(m.uuid);
    if (out) return out;
    const u = m.uniforms ?? {};
    out = new THREE.MeshStandardMaterial();
    const tag = tagOf(m, o);
    out.name = `${(m.name || o.name || m.type).replace(/\|/g, '/')}${tag ? '|' + tag : ''}`;
    const col = m.color ?? u.diffuse?.value ?? u.color?.value ?? u.uColor?.value;
    if (col?.isColor) out.color.copy(col);
    out.map = tex(m.map ?? u.map?.value ?? null);
    out.normalMap = tex(m.normalMap, false);
    if (m.normalScale) out.normalScale.copy(m.normalScale);
    out.roughnessMap = tex(m.roughnessMap, false);
    out.metalnessMap = tex(m.metalnessMap, false);
    out.roughness = m.roughness ?? (m.isMeshBasicMaterial || m.isMeshLambertMaterial ? 0.9 : 0.8);
    out.metalness = m.metalness ?? 0;
    if (m.emissive && tag === 'emit') { out.emissive.copy(m.emissive); out.emissiveIntensity = m.emissiveIntensity ?? 1; out.emissiveMap = tex(m.emissiveMap); }
    out.vertexColors = !!m.vertexColors;
    out.transparent = !!m.transparent && (m.opacity ?? 1) < 0.999;
    out.opacity = m.opacity ?? 1;
    out.alphaTest = m.alphaTest ?? 0;
    out.alphaMap = tex(m.alphaMap, false);
    out.side = m.side ?? THREE.FrontSide;
    out.userData.src = m.type;
    // Leaf cards the app trims edge-on (leaf-soft.js): cut where its alpha test would.
    if (m.alphaToCoverage || (m.alphaTest > 0 && /leaves/.test(m.name ?? ''))) out.userData.edgeOn = opts.edgeOn ?? 0.2;
    out.userData.info = { src: m.type, obj: o.name, custom: !!(m.onBeforeCompile && String(m.onBeforeCompile).length > 30) || !!m.isShaderMaterial,
      lostMap: !!(m.map && !out.map), uniforms: m.uniforms ? Object.keys(m.uniforms).slice(0, 12) : null, defines: m.defines ? Object.keys(m.defines).slice(0, 8) : null };
    matCache.set(m.uuid, out);
    return out;
  }

  /**
   * The app's own SKY all the way round, as an equirectangular picture: everything but the
   * sky, clouds and horizon hidden, a cube camera at the eye, the cube unrolled, the app's
   * exposure applied (no tone curve; the renderer applies its own). The path tracer shows
   * it to the camera and in reflections, so the still keeps the app's clouds; the light
   * itself comes from the physical sky and sun.
   */
  function skyPass() {
    const hidden = [];
    for (const o of root.children) if (!skip.has(o) && o.visible) { o.visible = false; hidden.push(o); }
    const fog = root.fog; root.fog = null;
    const crt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(1, 1e6, crt);
    cc.position.copy(eye);
    root.add(cc);
    const tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping;
    cc.update(R, root);
    R.toneMapping = tm;
    root.remove(cc);
    root.fog = fog;
    for (const o of hidden) o.visible = true;
    const W = 2048, H = 1024;
    const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace });
    const m = new THREE.ShaderMaterial({
      uniforms: { cube: { value: crt.texture }, exposure: { value: R.toneMappingExposure } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform samplerCube cube; uniform float exposure;
        void main(){
          // u = 0 is north, turning east (clockwise) as u grows; v = 1 is the zenith.
          float az = vUv.x * 6.2831853, el = (vUv.y - 0.5) * 3.1415927;
          vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
          vec3 c = textureCube(cube, d).rgb * exposure;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      depthTest: false,
    });
    const qs = new THREE.Scene(); qs.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
    R.setRenderTarget(rt); R.render(qs, quadCam); 
    const px = new Uint8Array(W * H * 4);
    R.readRenderTargetPixels(rt, 0, 0, W, H, px);
    R.setRenderTarget(null);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    // readPixels row 0 is the nadir; a picture's top row is the zenith.
    const flipped = new Uint8ClampedArray(px.length);
    for (let y = 0; y < H; y++) flipped.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    cv.getContext('2d').putImageData(new ImageData(flipped, W, H), 0, 0);
    crt.dispose(); rt.dispose(); m.dispose();
    return cv.toDataURL('image/png');
  }

  // ---- buckets: one merged mesh per material ------------------------------------------
  const buckets = new Map();   // material uuid → { mat, pos[], nor[], uv[], col[], idx[], hasUv, hasCol, verts }
  let tris = 0, pieces = 0, dropped = 0, released = 0;
  const stats = { mesh: 0, instanced: 0, batched: 0, skinned: 0, faded: 0, edgeOn: 0 };
  const eyeL = eye.clone().applyMatrix4(toLocal);
  // Growable typed arrays: a city's worth of vertices does not fit in plain JS arrays.
  class Grow {
    constructor(T, n = 1 << 16) { this.T = T; this.a = new T(n); this.n = 0; }
    reserve(k) { if (this.n + k > this.a.length) { let m = this.a.length * 2; while (m < this.n + k) m *= 2; const b = new this.T(m); b.set(this.a.subarray(0, this.n)); this.a = b; } }
    get view() { return this.a.subarray(0, this.n); }
  }
  const bucketFor = (mat) => {
    let b = buckets.get(mat.uuid);
    if (!b) {
      b = { mat, verts: 0, hasUv: false, hasCol: false,
        P: new Grow(Float32Array), N: new Grow(Float32Array), U: new Grow(Float32Array), C: new Grow(Float32Array), I: new Grow(Uint32Array) };
      buckets.set(mat.uuid, b);
    }
    return b;
  };

  const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  /**
   * Copy triangles [start, start + count) of `g` (index positions, or vertex positions when
   * not indexed) into material bucket `mat`, through matrix `M`, tinting by `tint`.
   * `skinned` reads positions through the mesh (bones and morphs applied).
   */
  function addPiece(g, start, count, M, mat, tint, skinned = null) {
    if (tris >= maxTris) { dropped += count / 3; return; }
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, col = g.attributes.color;
    const index = g.index;
    // The app lets go of page copies after upload unless booted with ?keep-geometry=1.
    if (!pos.array || (index && !index.array)) { released++; return; }
    const end = Math.min(start + count, index ? index.count : pos.count);
    const nTri = Math.max(0, Math.floor((end - start) / 3));
    if (!nTri) return;
    const bk = bucketFor(mat);
    const base = bk.verts;
    const useN = nor && !skinned;
    bk.I.reserve(nTri * 3);
    const remap = new Map();
    nm.getNormalMatrix(M);
    const mapVert = (src) => {
      let k = remap.get(src);
      if (k !== undefined) return k;
      k = base + remap.size; remap.set(src, k);
      bk.P.reserve(3); bk.N.reserve(3); bk.U.reserve(2); bk.C.reserve(3);
      if (skinned) skinned.getVertexPosition(src, v); else v.fromBufferAttribute(pos, src);
      v.applyMatrix4(M);
      bk.P.a[bk.P.n++] = v.x; bk.P.a[bk.P.n++] = v.y; bk.P.a[bk.P.n++] = v.z;
      if (useN) n.fromBufferAttribute(nor, src).applyMatrix3(nm).normalize(); else n.set(0, 0, 0);
      bk.N.a[bk.N.n++] = n.x; bk.N.a[bk.N.n++] = n.y; bk.N.a[bk.N.n++] = n.z;
      bk.U.a[bk.U.n++] = uv ? uv.getX(src) : 0; bk.U.a[bk.U.n++] = uv ? uv.getY(src) : 0;
      let r = 1, gg = 1, bb = 1;
      if (col) { r = col.getX(src); gg = col.getY(src); bb = col.getZ(src); }
      if (tint) { r *= tint.r; gg *= tint.g; bb *= tint.b; }
      bk.C.a[bk.C.n++] = r; bk.C.a[bk.C.n++] = gg; bk.C.a[bk.C.n++] = bb;
      return k;
    };
    const i0 = bk.I.n;
    const edgeOn = mat.userData.edgeOn;
    for (let i = start; i + 2 < end; i += 3) {
      const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
      const ka = mapVert(a), kb = mapVert(b), kc = mapVert(c);
      if (edgeOn) {
        // leaf-soft.js (T-4147): a leaf card turned edge-on to the eye gives up its leaves in
        // the app's shader; the still drops the same cards rather than draw them as streaks.
        const P = bk.P.a, A = ka * 3, B = kb * 3, Cc = kc * 3;
        e1.set(P[B] - P[A], P[B + 1] - P[A + 1], P[B + 2] - P[A + 2]);
        e2.set(P[Cc] - P[A], P[Cc + 1] - P[A + 1], P[Cc + 2] - P[A + 2]);
        fn.crossVectors(e1, e2).normalize();
        v.set(P[A] - eyeL.x, P[A + 1] - eyeL.y, P[A + 2] - eyeL.z).normalize();
        if (Math.abs(fn.dot(v)) < edgeOn) { stats.edgeOn++; continue; }
      }
      bk.I.a[bk.I.n++] = ka; bk.I.a[bk.I.n++] = kb; bk.I.a[bk.I.n++] = kc;
    }
    if (bk.I.n === i0) { bk.verts += remap.size; return; }
    bk.verts += remap.size;
    if (!useN) {
      // Smooth normals for this piece alone, from its own faces.
      const P = bk.P.a, N = bk.N.a;
      for (let t = i0; t < bk.I.n; t += 3) {
        const a = bk.I.a[t] * 3, b = bk.I.a[t + 1] * 3, c = bk.I.a[t + 2] * 3;
        e1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
        e2.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]);
        fn.crossVectors(e1, e2);
        for (const q of [a, b, c]) { N[q] += fn.x; N[q + 1] += fn.y; N[q + 2] += fn.z; }
      }
      for (let q = base * 3; q < bk.verts * 3; q += 3) {
        const l = Math.hypot(N[q], N[q + 1], N[q + 2]) || 1; N[q] /= l; N[q + 1] /= l; N[q + 2] /= l;
      }
    }
    if (uv) bk.hasUv = true;
    if (col || tint) bk.hasCol = true;
    tris += nTri; pieces++;
  }

  const mats = (o) => Array.isArray(o.material) ? o.material : [o.material];
  const groupsOf = (o, g, start = 0, count = Infinity) => {
    // [{ start, count, material }] honouring geometry groups for material arrays.
    const ms = mats(o);
    if (!Array.isArray(o.material) || !g.groups.length) return [{ start, count: Math.min(count, (g.index ? g.index.count : g.attributes.position.count) - start), material: ms[0] }];
    return g.groups.filter(gr => ms[gr.materialIndex]).map(gr => ({ start: gr.start, count: gr.count, material: ms[gr.materialIndex] }));
  };

  const M = new THREE.Matrix4(), IM = new THREE.Matrix4(), tint = new THREE.Color();
  const usable = (m) => m && m.visible !== false && !m.isLineBasicMaterial && !m.isPointsMaterial && !m.isSpriteMaterial
    && !(m.isShaderMaterial && !m.uniforms?.diffuse && !m.uniforms?.map && !m.uniforms?.color);
  const skipped = {};
  // The near ground cover (flora.js) is placed, turned to face the eye and faded by its
  // vertex shader, so its instance matrices are not where the app draws it. Its colour
  // still reaches the still: the albedo pass paints it onto the ground it stands on.
  const shaderPlaced = (o) => !opts.keepFlora && /^flora-/.test(o.name ?? '');

  root.traverse((o) => {
    if (!o.isMesh || skip.has(o) || !shown(o)) return;
    if (shaderPlaced(o)) { skipped[o.name] = (skipped[o.name] ?? 0) + 1; return; }
    const g = o.geometry; if (!g?.attributes?.position) return;
    const ms = mats(o);
    if (!ms.some(usable)) { const k = ms[0]?.type ?? '?'; skipped[k] = (skipped[k] ?? 0) + 1; return; }
    if (o.material?.side === THREE.BackSide && (g.boundingSphere?.radius ?? 0) > 2000) return; // sky shells
    if (o.isBatchedMesh) {
      const info = o._instanceInfo ?? [];
      const range = {};
      for (let i = 0; i < info.length; i++) {
        const it = info[i];
        if (!it?.active || !it.visible) continue;
        const gid = it.geometryIndex;
        o.getMatrixAt(i, IM);
        o.getBoundingSphereAt(gid, sphere); sphere.applyMatrix4(M.multiplyMatrices(o.matrixWorld, IM));
        if (!keep(sphere)) continue;
        o.getGeometryRangeAt(gid, range);
        let t = null;
        if (o._colorsTexture) {
          o.getColorAt(i, tint); t = tint;
          // A dissolving level (tree-instances.js patchFade, T-2948) carries its share in the
          // colour's alpha: 1 whole, 0..1 coming in, -1..0 going out. The app shows two levels
          // of one tree part-way through; the still keeps whichever covers more of it.
          const a = o._colorsTexture.image.data[i * 4 + 3];
          if (Math.abs(a) < 0.5 || a === 0) { stats.faded++; continue; }
        }
        const W = new THREE.Matrix4().multiplyMatrices(toLocal, M);
        addPiece(g, range.start, range.count, W, convert(o.material, o), t);
        stats.batched++;
      }
      return;
    }
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, IM);
        M.multiplyMatrices(o.matrixWorld, IM);
        sphere.copy(g.boundingSphere).applyMatrix4(M);
        if (!keep(sphere)) continue;
        let t = null; if (o.instanceColor) { o.getColorAt(i, tint); t = tint; }
        const W = new THREE.Matrix4().multiplyMatrices(toLocal, M);
        for (const gr of groupsOf(o, g)) if (usable(gr.material)) addPiece(g, gr.start, gr.count, W, convert(gr.material, o), t);
        stats.instanced++;
      }
      return;
    }
    sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
    if (o.isSkinnedMesh) sphere.radius *= 2.5; // the bind pose is not where the bones put it
    if (!keep(sphere)) return;
    const W = new THREE.Matrix4().multiplyMatrices(toLocal, o.matrixWorld);
    const dr = g.drawRange ?? { start: 0, count: Infinity };
    for (const gr of groupsOf(o, g, dr.start, dr.count)) if (usable(gr.material)) addPiece(g, gr.start, gr.count, W, convert(gr.material, o), null, o.isSkinnedMesh ? o : null);
    stats[o.isSkinnedMesh ? 'skinned' : 'mesh']++;
  });

  // ---- build the export scene --------------------------------------------------------
  const out = new THREE.Scene();
  const materials = [];
  for (const bk of buckets.values()) {
    if (!bk.I.n) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(bk.P.view, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(bk.N.view, 3));
    if (bk.hasUv) geo.setAttribute('uv', new THREE.BufferAttribute(bk.U.view, 2));
    const C = bk.hasCol ? bk.C.view : null;
    if (C) geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
    geo.setIndex(new THREE.BufferAttribute(bk.I.view, 1));
    const I = bk.I.view;
    const mat = bk.mat;
    if (C) mat.vertexColors = true;
    materials.push({ name: mat.name, tris: I.length / 3, ...mat.userData.info, map: !!mat.map, color: mat.color.getHexString(), vc: !!C });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = mat.name;
    out.add(mesh);
  }

  // The camera, standing over the origin.
  const pc = new THREE.PerspectiveCamera(cam.fov, cam.aspect, 0.1, far);
  pc.name = 'app-camera';
  pc.position.copy(eye).applyMatrix4(toLocal);
  pc.quaternion.copy(cam.getWorldQuaternion(new THREE.Quaternion()));
  out.add(pc);

  const albedo = opts.albedo === false ? null : albedoPass();
  const skyPano = opts.sky === false ? null : skyPass();

  const exporter = new GLTFExporter();
  if (WebGLTextureUtils && exporter.setTextureUtils) exporter.setTextureUtils(WebGLTextureUtils);
  let glb;
  try {
    glb = await exporter.parseAsync(out, { binary: true, maxTextureSize: maxTex, onlyVisible: false });
  } catch (e) { throw new Error(`glTF export failed (${Math.round(tris)} triangles, ${buckets.size} materials): ${e?.stack ?? e}`); }
  if (!glb) throw new Error(`glTF export returned nothing (${Math.round(tris)} triangles, ${buckets.size} materials)`);

  const dir = new THREE.Vector3(...(w.direction?.toArray?.() ?? [0, 1, 0]));
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(pc.quaternion);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pc.quaternion);
  const fog = root.fog;
  const meta = {
    year: api.year, season: api.season?.current ?? null, time: w.describe?.() ?? null,
    sun: { dir: dir.toArray(), elevationDeg: w.sun?.elevationDeg ?? null, azimuthDeg: w.sun?.azimuthDeg ?? null,
      color: w.light?.color?.toArray?.() ?? [1, 1, 1], intensity: w.light?.intensity ?? 3 },
    exposure: api.renderer.toneMappingExposure, toneMapping: api.renderer.toneMapping,
    fog: fog ? { color: fog.color.toArray(), density: fog.density ?? null, near: fog.near ?? null, far: fog.far ?? null } : null,
    camera: { position: pc.position.toArray(), forward: fwd.toArray(), up: up.toArray(), fovV: cam.fov, aspect: cam.aspect },
    origin: origin.toArray(), near, far, materials: materials.sort((a, b) => b.tris - a.tris),
    counts: { triangles: Math.round(tris), pieces, dropped: Math.round(dropped), released, texturesRead: lostTex.read, texturesFailed: lostTex.n, materials: buckets.size, ...stats, skipped },
  };
  return { glb, meta, albedo, sky: skyPano };
}
