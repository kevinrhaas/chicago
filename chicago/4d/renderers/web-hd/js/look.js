/**
 * WEBGPU LOOK TEST (Kevin 2026-12-19): the H0 Glessner block on three's WebGPURenderer,
 * drawn twice from the same stands so the two can be put side by side:
 *
 *   ?fx=0  plain: the block as H0 drew it, MSAA, no post effects;
 *   ?fx=1  the look three's WebGPU path offers ready-made: screen-space global
 *          illumination with its ambient occlusion (SSGINode: bounce light + contact
 *          shadow), temporal anti-aliasing (TRAANode), a faint bloom, a 4096 sun shadow.
 *
 * Both draw the same physical sky (SkyMesh, sun from the scene's own NOAA position), so a
 * difference between the two pictures is the effects alone. The block itself is H0's
 * (block.js): Glessner and its neighbours within 60 m, on the bare heightfield; no
 * street furniture, trees or people, which the main app draws and this page does not.
 *
 * Which backend runs is three's choice: WebGPU where the browser has an adapter, WebGL2
 * where it does not (`?force-webgl=1` asks for the fallback). `window.__look` is the
 * handle tools/hd_look_shots.mjs drives. Not published.
 */

import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, diffuseColor, normalView, directionToColor, colorToDirection, velocity,
  sample, vec4, add, uniform,
} from 'three/tsl';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { loadBlock, enuToWorld, sunDirection } from './block.js';

const DEG = Math.PI / 180;
const nextFrame = () => new Promise((r) => requestAnimationFrame(r));
const status = document.getElementById('status');
const say = (t) => { if (status) status.textContent = t; };

/**
 * Stands { local_e, local_n, yaw_deg, pitch_deg, eye_m }, the same three tools/ultra_shots.mjs
 * names for 1904 (glessner-spawn, prairie-down, glessner-above), so the main app's Full and
 * Ultra are shot from the same places: the scene's own spawn facing the Glessner corner
 * across Prairie Avenue, a look south down Prairie from 18th Street, and the block from
 * 22 m up off the north-east corner of 18th and Prairie.
 */
const STANDS = {
  'glessner-spawn': { local_e: 1410.12, local_n: -3218.01, yaw_deg: 264.94, pitch_deg: 0, eye_m: 1.6 },
  'prairie-down': { local_e: 1402, local_n: -3190, yaw_deg: 190, pitch_deg: 2, eye_m: 1.6 },
  'glessner-above': { local_e: 1408.7, local_n: -3195.4, yaw_deg: 234, pitch_deg: -13, eye_m: 22 },
};

try {
  const params = new URLSearchParams(location.search);
  const fx = params.get('fx') !== '0';
  const dataBase = new URL(params.get('data') ?? '../data/', location.href);

  const renderer = new THREE.WebGPURenderer({
    antialias: !fx, // TRAA wants MSAA off
    powerPreference: 'high-performance',
    forceWebGL: params.get('force-webgl') === '1',
  });
  await renderer.init();
  const backend = renderer.backend?.isWebGPUBackend ? 'webgpu' : 'webgl2-fallback';
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = Number(params.get('exposure') ?? 0.85);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.getElementById('stage').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.3, 4000);

  say('Loading the Glessner block…');
  const load = await loadBlock({ renderer, dataBase, onProgress: (i, n) => say(`Loading… ${i} of ${n}`) });
  scene.add(load.group);
  const c = load.centre;
  const hf = load.heightfield;
  const centreWorld = enuToWorld(c.local_e, c.local_n, hf.sample(c.local_e, c.local_n));

  // Light: the scene's sun, one shadowing directional, sky fill from a hemisphere.
  const dir = sunDirection(load.sun.azimuthDeg, load.sun.elevationDeg);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
  sun.position.copy(centreWorld).addScaledVector(dir, 200);
  sun.target.position.copy(centreWorld);
  sun.castShadow = true;
  sun.shadow.mapSize.set(fx ? 4096 : 2048, fx ? 4096 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -100; sc.right = 100; sc.top = 100; sc.bottom = -100; sc.near = 1; sc.far = 500;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xbfd4ec, 0x5d5848, 0.9));

  // The sky: three's physical Preetham sky, the sun where the scene puts it.
  const sky = new SkyMesh();
  sky.scale.setScalar(3000);
  sky.position.copy(centreWorld);
  sky.turbidity.value = 4;
  sky.rayleigh.value = 1.6;
  sky.mieCoefficient.value = 0.004;
  sky.mieDirectionalG.value = 0.8;
  sky.sunPosition.value.copy(dir);
  scene.add(sky);

  // The post chain.
  let pipeline = null;
  let gi = null;
  let giTargetPatched = false;
  if (fx) {
    const scenePass = pass(scene, camera);
    scenePass.setMRT(mrt({
      output,
      diffuseColor,
      normal: directionToColor(normalView),
      velocity,
    }));
    const colorTex = scenePass.getTextureNode('output');
    const diffuseTex = scenePass.getTextureNode('diffuseColor');
    const depthTex = scenePass.getTextureNode('depth');
    const normalTex = scenePass.getTextureNode('normal');
    const velocityTex = scenePass.getTextureNode('velocity');
    scenePass.getTexture('diffuseColor').type = THREE.UnsignedByteType;
    scenePass.getTexture('normal').type = THREE.UnsignedByteType;
    const sceneNormal = sample((uvNode) => colorToDirection(normalTex.sample(uvNode)));

    gi = ssgi(colorTex, depthTex, sceneNormal, camera);
    gi.sliceCount.value = Number(params.get('slices') ?? 2);
    gi.stepCount.value = Number(params.get('steps') ?? 12);
    gi.radius.value = Number(params.get('radius') ?? 8);
    gi.giIntensity.value = Number(params.get('gi') ?? 8);
    gi.aoIntensity.value = Number(params.get('ao') ?? 1.0);
    gi.useTemporalFiltering = true;
    // SSGINode keeps its bounce light in an R11G11B10 float target. A device without the
    // `rg11b10ufloat-renderable` feature (SwiftShader, the cloud) keeps only its red channel,
    // so there the target becomes half-float RGBA: same light, twice the bytes.
    const dev = renderer.backend?.device;
    if (!dev || !dev.features?.has?.('rg11b10ufloat-renderable')) {
      const t = gi._ssgiRenderTarget?.textures?.[1];
      if (t) { t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; giTargetPatched = true; }
    }
    // r185 keeps AO (red) and bounce light (rgb) in two textures: read each by its node.
    const giRgb = gi.getGINode().rgb;
    const aoA = gi.getAONode().r;
    const lit = vec4(add(colorTex.rgb.mul(aoA), diffuseTex.rgb.mul(giRgb)), colorTex.a);
    // Bloom is off unless asked: at any strength that shows, it lays a grey veil over the
    // whole block (the sky is the brightest thing on screen and spills onto everything).
    const bloomStrength = Number(params.get('bloom') ?? 0);
    const glow = bloomStrength > 0 ? bloom(lit, bloomStrength, 0.3, 0.98) : vec4(0, 0, 0, 0);
    const show = params.get('show');
    const outNode = show === 'gi' ? vec4(giRgb, 1) : show === 'ao' ? vec4(aoA, aoA, aoA, 1)
      : show === 'diffuse' ? vec4(diffuseTex.rgb, 1) : show === 'beauty' ? colorTex
        : show === 'glow' ? glow : lit.add(glow);
    const aa = params.get('traa') === '0' ? outNode : traa(outNode, depthTex, velocityTex, camera);
    pipeline = new THREE.RenderPipeline(renderer, aa);
  }

  function setStand(id) {
    const s = STANDS[id] ?? STANDS['glessner-spawn'];
    const eyeY = hf.sample(s.local_e, s.local_n) + (s.eye_m ?? 1.6);
    camera.position.copy(enuToWorld(s.local_e, s.local_n, eyeY));
    const yaw = s.yaw_deg * DEG;
    const p = (s.pitch_deg ?? 0) * DEG;
    camera.lookAt(camera.position.clone().add(new THREE.Vector3(Math.sin(yaw) * Math.cos(p), Math.sin(p), -Math.cos(yaw) * Math.cos(p))));
    camera.updateMatrixWorld();
    return id;
  }

  const draw = () => (pipeline ? pipeline.render() : renderer.render(scene, camera));

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  setStand(params.get('stand') ?? 'glessner-spawn');
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera);

  /** Draw `n` frames at the current pose (TRAA and SSGI's temporal filter converge over these), then read the canvas. */
  async function shoot(stand, frames = Number(params.get('frames') ?? (fx ? 48 : 3))) {
    setStand(stand);
    for (let i = 0; i < frames; i += 1) { draw(); await nextFrame(); }
    draw();
    return renderer.domElement.toDataURL('image/png');
  }

  /** Mean ms per frame over `frames` frames at a stand, each waited out on the GPU. */
  async function timeFrames(stand, frames = 20) {
    setStand(stand);
    const ms = [];
    for (let i = 0; i < frames; i += 1) {
      const t = performance.now();
      draw();
      if (renderer.backend.isWebGPUBackend) await renderer.backend.device.queue.onSubmittedWorkDone();
      ms.push(performance.now() - t);
      await nextFrame();
    }
    ms.sort((a, b) => a - b);
    return { p50: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * 0.95)] };
  }

  for (let i = 0; i < 3; i += 1) { draw(); await nextFrame(); }
  window.__look = {
    ready: true, backend, fx, giTargetPatched, stands: Object.keys(STANDS), shoot, timeFrames,
    loaded: load.loaded.length, problems: load.problems,
    set(o = {}) { if (gi) for (const [k, v] of Object.entries(o)) if (gi[k]?.value !== undefined) gi[k].value = v; },
  };
  say(`Ready · ${backend} · effects ${fx ? 'on' : 'off'} · ${load.loaded.length} structures`);
} catch (err) {
  console.error(err);
  say(`Look test failed: ${err?.message ?? err}`);
  window.__look = { ready: false, error: String(err?.stack ?? err) };
}
