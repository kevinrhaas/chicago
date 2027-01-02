/**
 * web_sky.js: the page half of the sky's export (T-4699). The web's own finished sky of the year's shown hour, season and
 * weather, as a picture all round, for the dome of the Unreal year (web_sky.py, tile_sky.py).
 *
 * The page's own sky material draws it: Sky.js as world.js changes it, and over it the clouds of sky-clouds.js, which are marched
 * here once more by that file's own code. Once more, because the page's picture has drifted with the wind since the page was
 * opened: here the wind has not blown yet, and the eye stands at the visitor's start, so the next export finds the same clouds.
 *
 * Laid out as the web lays out its clouds (`PANO_GLSL`): north in the middle, east to the right of it, and rows that stand closer
 * toward the horizon. What is in it: linear light as the shader gives it, before the web's tone curve. What is not: the sun's disc
 * (`disc` says how the web draws it), the town, and the haze that only the last step lays over the sky (`shown`, its numbers).
 */
import * as THREE from 'three';
import { createSkyClouds } from '/renderers/web/js/sky-clouds.js';

/** Columns and rows: 22.8 columns a degree, and 75 rows a degree at the horizon, 16 at 45 degrees up and 11 overhead. The web's picture of its
 *  clouds has 2048 by 640 in the same layout; the noise that frays their edges on the screen has cells of 0.4 degrees overhead and of 0.06 at 12 km, where it begins to fade. */
export const SIZE = [8192, 2048];
const r6 = (v) => Number(v.toPrecision(7));
const once = (text, from, to, what) => { if (text.split(from).length !== 2) throw new Error(`the sky: ${what} is written otherwise now`); return text.replace(from, () => to); };

/** What the last step of the web's own frame does to the sky: ask while the page still stands as the visitor sees it. */
export function shownSky() {
  const a = window.__chicago4d, r = a.renderer, u = a.world.sky.material.uniforms;
  // Which curve it is depends on the visit: the full one wears the neutral curve (confidence.js gradeScreen), a small one world.js's own.
  const curve = ['ACESFilmicToneMapping', 'NeutralToneMapping'].find((k) => THREE[k] === r.toneMapping); if (!curve) throw new Error(`the sky: a tone curve nobody has spoken about, number ${r.toneMapping}`);
  return { curve, exposure: r6(r.toneMappingExposure), veil: r6(u.uHazeVeil.value), veil_tint: u.uVeilTint.value.toArray().map(r6), band: r6(u.uHazeBand.value), haze: hazes(a.world, a.camera) };
}

/** The haze's colour on the screen, from north round by the east: world.js gives it the colour of the horizon the visitor faces, and aim() turns in 36 steps. */
function hazes(world, camera) {
  let top = world.sky; while (top.parent) top = top.parent; if (!top.fog) throw new Error('the sky: the page has no haze');
  const eye = new THREE.PerspectiveCamera(), c = {}, all = [];
  for (let i = 0; i < 36; i++) { const b = i * Math.PI / 18; eye.lookAt(Math.sin(b), 0, -Math.cos(b)); eye.updateMatrixWorld(true); world.aim(eye); top.fog.color.getRGB(c, THREE.SRGBColorSpace); all.push([c.r, c.g, c.b].map(r6)); }
  world.aim(camera); return all;
}

/** `px`: half floats, red, green and blue, the top row first. After the bakes: the clouds' shadows on the town are the new clouds' from here on. */
export function skyPicture({ spawn, size = SIZE, sabotage = null }) {
  const a = window.__chicago4d, { world, renderer } = a, page = world.clouds, now = a.weather?.current, [w, h] = size;
  if (!page) throw new Error('the sky: the page made no clouds');
  const e = spawn.local_e, n = spawn.local_n, U = world.sky.material.uniforms, sun = U.sunPosition.value.clone().normalize();
  // The very uniforms the page's sky reads, so the picture is its picture. Only which way a point looks is asked another way.
  const look = (way) => {
    const m = world.sky.material.clone(); m.uniforms = U; m.onBeforeCompile = () => {}; m.depthTest = m.depthWrite = false; m.side = THREE.DoubleSide;
    m.vertexShader = once(once(m.vertexShader, 'gl_Position.z = gl_Position.w;', 'gl_Position = vec4( position.xy, 0.0, 1.0 ); vSkyUv = uv;', 'the vertex shader of Sky.js'), 'void main() {', 'varying vec2 vSkyUv;\nvoid main() {', 'the vertex shader of Sky.js');
    m.fragmentShader = once(once(m.fragmentShader, 'vec3 direction = normalize( vWorldPosition - cameraPosition );', `vec3 direction = ${way};`, 'the view ray of Sky.js'), 'varying vec3 vWorldPosition;', 'varying vec3 vWorldPosition;\nvarying vec2 vSkyUv;', 'the view ray of Sky.js');
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; return q;
  };
  // sky-clouds.js asks the sky for its light with a mesh of its own, as world.js gives it one.
  const probe = new THREE.Mesh(world.sky.geometry, world.sky.material.clone()); probe.material.uniforms = U; probe.scale.copy(world.sky.scale);
  const before = Object.entries(U).map(([k, u]) => [k, u.value?.clone && !u.value.isTexture ? u.value.clone() : u.value]);      // the new clouds put their own pictures and noise in the page's place
  const problems = [], own = createSkyClouds({ renderer, sky: probe, problems }); if (!own) throw new Error(`the sky: ${problems.join('; ')}`);
  const cam = new THREE.PerspectiveCamera(), was = renderer.getRenderTarget();
  cam.position.set(e, (a.terrain.surfaceHeight ?? a.terrain.groundHeight)(e, n) + 1.7, -n); cam.updateMatrixWorld(true);
  const draw = (way, W, H, disc) => {
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), scene = new THREE.Scene(), q = look(way), px = new Uint16Array(W * H * 4);
    scene.add(q); U.showSunDisc.value = disc; U.uHazeBand.value = 0; U.uHazeVeil.value = 0; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    renderer.setRenderTarget(was); rt.dispose(); q.material.dispose(); return px;
  };
  try {
    own.uniforms.uSeed.value = page.uniforms.uSeed.value;
    own.setSun({ dir: sun, elevDeg: world.sun.elevationDeg, date: world.sunDate, exposure: U.skyExposure.value });
    if (now) own.setWeather({ cover: now.cloud, wind: { mps: now.windMps, from: now.windFrom } });
    own.update(cam, 0, U.uCloudGain.value);
    const apart = Object.entries(page.uniforms).filter(([k, u]) => !['uEye', 'uField', 'uHoleXZ', 'uHoleR', 'uSkyCube', 'uNoise'].includes(k) && !same(u.value, own.uniforms[k]?.value)).map(([k]) => k);
    if (apart.length) throw new Error(`the sky: the clouds marched here are not the page's: ${apart.join(', ')}`);
    const px = draw(sabotage === 'sky-mirror' ? 'chiPanoDir( vec2( 1.0 - vSkyUv.x, vSkyUv.y ) )' : 'chiPanoDir( vSkyUv )', w, h, 0), out = new Uint16Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0, i = (h - 1 - y) * w * 4, o = y * w * 3; x < w; x++, i += 4, o += 3) { out[o] = px[i]; out[o + 1] = px[i + 1]; out[o + 2] = px[i + 2]; }
    // the sun's disc, as the web draws it through whatever cloud stands before it: one look straight at it
    const mid = (disc, d = sun.toArray()) => [...draw(`vec3( ${d.map((v) => v.toFixed(9)).join(', ')} )`, 1, 1, disc)].slice(0, 3).map((v) => r6(THREE.DataUtils.fromHalfFloat(v)));
    const frag = world.sky.material.fragmentShader, edge = /const float sunAngularDiameterCos = (0\.\d+);/.exec(frag), soft = /smoothstep\( sunAngularDiameterCos, sunAngularDiameterCos \+ ([\d.]+), cosTheta \)/.exec(frag);
    if (!edge || !soft) throw new Error('the sky: Sky.js draws its sun another way now');
    const v = (x) => (x.toArray ? x.toArray().map(r6) : r6(x));
    // Single looks that do not go through the picture's layout: the import finds them in the picture at the same places, or the picture lies wrong (web_sky.py check).
    const marks = Array.from({ length: 24 }, (_, i) => { const az = i * Math.PI / 12, el = [8, 16, 28][i % 3] * Math.PI / 180; return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; }).map((d) => ({ toward: d.map(r6), light: mid(0, d) }));
    return { px: out, size: [w, h], marks, eye: cam.position.toArray().map(r6), sun: sun.toArray().map((x) => Number(x.toFixed(9))), disc: { from_cos: Number(edge[1]), over: Number(soft[1]), light: mid(1), behind: mid(0) },
      clouds: { cover: now?.cloud ?? null, lit_by: own.litBy, ...Object.fromEntries(['uSeed', 'uBase', 'uTop', 'uCoverage', 'uPuff', 'uFlat', 'uDensity', 'uWisp', 'uHoleK'].map((k) => [k.slice(1).toLowerCase(), v(own.uniforms[k].value)])) } };
  } finally {
    for (const [k, v] of before) { if (v?.copy && !v.isTexture) U[k].value.copy(v); else U[k].value = v; }
    renderer.setRenderTarget(was); own.dispose(); page.invalidate();
  }
}
const same = (p, q) => (p?.toArray ? p.toArray().every((v, i) => Math.abs(v - q?.toArray()[i]) <= 1e-5 * Math.max(1, Math.abs(v))) : p === q);

/** For packing: each colour by itself, its upper and its lower bytes apart, each byte as the step from its left neighbour. web_sky.py puts them together again. */
export function spread(px, [w, h]) {
  const n = w * h, out = new Uint8Array(n * 6);
  for (let c = 0; c < 3; c++) { const hi = c * 2 * n, lo = hi + n; for (let y = 0; y < h; y++) for (let x = 0, p = 0, q = 0, i = y * w; x < w; x++, i++) { const v = px[i * 3 + c], s = v >> 8, t = v & 255; out[hi + i] = s - p; out[lo + i] = t - q; p = s; q = t; } }
  return out;
}
const through = async (bytes, how) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(how)).arrayBuffer());
export const packed = (px, size) => through(spread(px, size), new CompressionStream('gzip'));
export const unpacked = (bytes) => through(bytes, new DecompressionStream('gzip'));
