// SPDX-License-Identifier: GPL-3.0-or-later
/** A photographed face's close-up tile, shown while its head is near enough to need it (T-4296, H10).
 *
 * A library face rides a 256 px tile on a shared 1024 px page (photo-face-pages.js). On the head
 * that tile lays about 760 texels along a metre of eyelid or lip, and the portraits it was baked
 * from hold 950 to 1,400 pixels along the same metre: standing in front of somebody on a sharp
 * screen, the tile ran out before the photograph did. tools/photo_face_closeups.py bakes the
 * same face through the same texture path onto one 512 px picture per face, and this module
 * shows it in place of the page tile WHILE THE SCREEN CAN TELL THE DIFFERENCE.
 *
 * The rule is the screen's own. A head is drawn at so many drawing-buffer pixels to the metre
 * (its distance, the camera's lens, the buffer's height); the close-up is asked for once that
 * passes `from` of what the page tile holds, and never before. So a phone at its starting
 * sharpness asks for none until a face is about 0.6 m away, a 1080p desktop asks inside about
 * 1.7 m, a high-density laptop inside about 2.4 m, and the picture of the visitor's own person
 * (person-portrait.js) asks at once. Nothing is fetched at boot: a library's list of close-ups (closeups.json) is
 * read the first time one of its faces comes that near.
 *
 * Memory. Close-ups live in their own PhotoFacePages cache, so they follow the device profile
 * (`setPhotoFaceCapacity`) and a lost drawing context with every other face page: one resident
 * close-up (1.4 MB with its mip levels) on a limited device, four and one arriving on a capable
 * computer. A face keeps its page tile, and the crowd sheet behind that, until its close-up has
 * arrived, and goes back to them the moment it is let go.
 *
 * The seam. human-skin.js is a pinned input of the photo-face libraries, so this does not edit
 * it. Its own watcher binds the page tile to the skin's `chiFaceLib` uniforms before every draw
 * (watchPhotoPage); this module's watcher runs after it on the same mesh and, when a close-up is
 * resident, points those same uniforms at it instead. The uniforms are the material's own
 * objects, reached through the renderer's record of the compiled material.
 */
import * as THREE from 'three';
import { PhotoFacePages } from './photo-face-pages.js';

export const PHOTO_CLOSEUP = Object.freeze({
  format: 'chicago4d_photo_face_closeups_v1', catalogue: 'closeups.json',
  tile_px: 512, padding_px: 8, bytes: 1_398_102,
  // What the 256 px page tile lays along a metre of the weakest central feature (closeups.json
  // `page_texels_per_m`), and the share of it the drawn head must reach before a close-up is asked for.
  pageTexelsPerM: 760, from: .8,
  anisotropy: 4, retryMs: 30_000,
});
/** The face's box on the body's map: human-skin.js FACE_LIBRARY.box (tools/test_photo_face_closeups.mjs holds them equal). */
export const CLOSEUP_BOX = Object.freeze([0.734375, 0.390625, 0.984375, 0.640625]);
/** Where a face lies on its own close-up: the corner inside the padding, and the tile's share for one unit of the body's map. */
export const CLOSEUP_AT = Object.freeze((() => {
  const { tile_px: t, padding_px: pad } = PHOTO_CLOSEUP, inner = (t - 2 * pad) / t;
  return [pad / t, pad / t, inner / (CLOSEUP_BOX[2] - CLOSEUP_BOX[0]), inner / (CLOSEUP_BOX[3] - CLOSEUP_BOX[1])];
})());

const pages = new PhotoFacePages({
  async load(page) {
    const response = await fetch(page.url);
    if (!response.ok) throw Error('Photo close-up unavailable');
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'none' });
    if (bitmap.width !== PHOTO_CLOSEUP.tile_px || bitmap.height !== PHOTO_CLOSEUP.tile_px) {
      bitmap.close(); throw Error('Photo close-up is not its declared size');
    }
    const texture = new THREE.Texture(bitmap);
    texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = PHOTO_CLOSEUP.anisotropy; texture.needsUpdate = true;
    return texture;
  },
  dispose(texture) { texture.dispose(); texture.image?.close?.(); texture.image = null; },
});

/** dir -> { state: 'loading' | 'ready' | 'failed', faces: Map(id -> page), asked: Map(id -> distance), promise, retryAt } */
const catalogues = new Map();

/** The faces a library's closeups.json offers, as cache pages; null where the file is not this module's. */
export function readCloseupCatalogue(data, dir) {
  if (data?.format !== PHOTO_CLOSEUP.format || data.tile_px !== PHOTO_CLOSEUP.tile_px
      || data.padding_px !== PHOTO_CLOSEUP.padding_px || data.gpu_bytes_rgba8_mipmaps !== PHOTO_CLOSEUP.bytes
      || !Array.isArray(data.faces)) return null;
  const faces = new Map();
  for (const f of data.faces) {
    if (typeof f?.id !== 'string' || typeof f.file !== 'string' || !/^closeups\/[A-Za-z0-9_-]+\.webp$/.test(f.file)) continue;
    faces.set(f.id, { url: new URL(f.file, dir).href, bytes: PHOTO_CLOSEUP.bytes });
  }
  return faces;
}

function loadCatalogue(dir, now) {
  const c = { state: 'loading', faces: new Map(), asked: new Map(), promise: null, retryAt: 0 };
  c.promise = (async () => {
    try {
      const response = await fetch(new URL(PHOTO_CLOSEUP.catalogue, dir));
      if (!response.ok) throw Error('Photo close-up list unavailable');
      const faces = readCloseupCatalogue(await response.json(), dir);
      if (!faces) throw Error('Photo close-up list is not in a known form');
      c.faces = faces; c.state = 'ready';
      // The heads that asked while the list was on its way: a still waits on these (photoCloseupsReady).
      for (const [id, distance] of c.asked) { const page = faces.get(id); if (page) pages.demand(page, distance); }
    } catch { c.state = 'failed'; c.retryAt = now + PHOTO_CLOSEUP.retryMs; }
    c.asked.clear();
  })();
  return c;
}

function closeupPage(dir, id, distance) {
  let c = catalogues.get(dir);
  const now = Date.now();
  if (!c || (c.state === 'failed' && c.retryAt <= now)) catalogues.set(dir, c = loadCatalogue(dir, now));
  if (c.state === 'loading') { c.asked.set(id, Math.min(distance, c.asked.get(id) ?? Infinity)); return null; }
  return c.state === 'ready' ? c.faces.get(id) ?? null : null;
}

const _size = new THREE.Vector2(), _at = new THREE.Vector3(), _eye = new THREE.Vector3();
/** Drawing-buffer pixels along one metre that faces the camera at `distance`, in the view being drawn. */
export function drawnPxPerM(renderer, camera, distance) {
  const target = renderer.getRenderTarget?.();
  const height = target ? target.height : renderer.getDrawingBufferSize(_size).y;
  const p = camera.projectionMatrix.elements;
  // Perspective: p[5] is 1 / tan(half the vertical field). Orthographic (p[15] is 1): 2 / the view's height.
  return p[15] === 1 ? height * p[5] / 2 : height * p[5] / (2 * Math.max(distance, 1e-3));
}
/** Whether a head drawn at this many pixels to the metre has outgrown its page tile. */
export const needsCloseup = pxPerM => pxPerM >= PHOTO_CLOSEUP.pageTexelsPerM * PHOTO_CLOSEUP.from;

/**
 * After human-skin's own binding for this draw: show the face's close-up where one is resident
 * and the screen can tell. `uniforms` are the skin material's own (chiFaceLib, chiFaceLibAt,
 * chiFaceLibGain). Returns true when the close-up is what this draw shows.
 */
export function bindPhotoCloseup(uniforms, pxPerM, distance, dir, id) {
  // w is 2 only while a photograph is on show (human-skin.js): never over a stock face or a wait.
  if (!uniforms?.chiFaceLib || !uniforms.chiFaceLibAt || !(uniforms.chiFaceLibGain?.value.w > 1.5)) return false;
  if (!needsCloseup(pxPerM)) return false;
  const page = closeupPage(dir, id, distance);
  if (!page) return false;
  pages.demand(page, distance);
  const texture = pages.get(page.url);
  if (!texture) return false;
  uniforms.chiFaceLib.value = texture;
  uniforms.chiFaceLibAt.value.set(...CLOSEUP_AT);
  return true;
}

/**
 * Watch a dressed figure's photographed face (call after dressSkin). `variation` is the person's
 * own (human-variation.js personVariation): its `lib` names the library and the face.
 * Returns how many meshes were given the watch.
 */
export function watchPhotoCloseups(root, variation) {
  const lib = variation?.lib, id = variation?.photoFace?.id ?? lib?.id;
  const sheet = lib?.detail?.url ?? lib?.url;
  if (!root || typeof id !== 'string' || typeof sheet !== 'string') return 0;
  let dir;
  try { dir = new URL('.', sheet).href; } catch { return 0; }
  const head = root.getObjectByName('head') ?? root;
  let watched = 0;
  root.traverse(mesh => {
    // Only the meshes human-skin already rebinds before each draw (watchPhotoPage), once each.
    if (!mesh.isMesh || !mesh.userData.chiPhotoPageWatch || mesh.userData.chiPhotoCloseupWatch) return;
    mesh.userData.chiPhotoCloseupWatch = true; watched++;
    const previous = mesh.onBeforeRender;
    mesh.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
      previous?.call(this, renderer, scene, camera, geometry, material, group);
      const drawn = material ?? (Array.isArray(this.material) ? null : this.material);
      const uniforms = drawn && renderer.properties?.get(drawn)?.uniforms;
      if (!uniforms?.chiFaceLib) return;
      const distance = head.getWorldPosition(_at).distanceTo(camera.getWorldPosition(_eye));
      bindPhotoCloseup(uniforms, drawnPxPerM(renderer, camera, distance), distance, dir, id);
    };
  });
  return watched;
}

/** The close-up cache's own reading, beside human-skin's photoFaceTextureStats. */
export const photoCloseupStats = () => ({ ...pages.stats(),
  catalogues: [...catalogues].map(([dir, c]) => ({ dir, state: c.state, faces: c.faces.size })) });
/** A still waits for the lists and close-ups its last frame asked for (person-portrait.js). */
export async function photoCloseupsReady() {
  await Promise.all([...catalogues.values()].map(c => c.promise));
  await new Promise(resolve => setTimeout(resolve, 0));
  await pages.ready();
}
/** For tests: the cache and its lists. */
export const _closeups = { pages, catalogues };
