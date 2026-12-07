/**
 * canvas-release.js — a phone keeps a painted picture on the GPU, not twice (T-4036).
 *
 * Every texture the town paints for itself (a sign board, the bark atlas, a flag, the
 * prairie tile) is drawn on a canvas, handed to three as a CanvasTexture and uploaded.
 * After the upload the GPU holds the picture and the canvas is never read again, yet
 * the page kept it: a canvas's backing store lives outside the JS heap and outside
 * every ArrayBuffer, so no memory reading here counted it (measure_memory.mjs reads
 * it beside its total since this ticket), and WebKit keeps one IOSurface per canvas
 * inside the very tab iOS kills for memory. The idea is from a published three.js
 * city's iOS profile; the code is our own.
 *
 * So on a memory-saving device (main.js `lowMem`: a phone, a weak computer, or a tab
 * that already ran out) a texture its layer marks `paintedOnce` lets go of its canvas
 * the moment three has uploaded it (`texture.onUpdate`, three's own after-upload
 * hook): the canvas, and any canvases in `texture.mipmaps`, are shrunk to one pixel,
 * which frees the backing store, and nothing bumps a version, so nothing re-uploads.
 * One pixel rather than zero: a zero-sized canvas throws if something later draws
 * FROM it, and uploads as an incomplete (black) texture; one pixel draws flat and
 * never fails. Nothing on screen changes: the GPU texture is the one always drawn.
 *
 * WHAT IS NEVER MARKED, by the layer that owns it: a canvas painted again later (a
 * name-card atlas that grows, a minimap, anything that sets `needsUpdate` after its
 * first draw), and a texture whose canvas something reads back (`image.width` for a
 * uv, `getImageData`). Marking is per call site, never a sweep, for that reason.
 *
 * WHAT COULD STILL ASK FOR THE PICTURE AGAIN, and what answers:
 *  - a CLONE (texture.clone() shares the source; a clone with other sampler settings
 *    is a second upload from it): a marked texture's clone keeps its source for good,
 *    and a clone made after the release is said in the console, once;
 *  - a SECOND UPLOAD (a `needsUpdate`, or a `dispose()` and a re-use): it would upload one
 *    pixel, so it is counted (`reuploaded`) and said in the console, once; the phone
 *    check (check_upload_release.mjs) holds it at none;
 *  - a LOST WebGL CONTEXT: the release is counted in upload-release.js's census as a
 *    let-go picture, so crash-guard.js reloads the page on restore, as it does for a
 *    released array or a closed image (T-2547);
 *  - `?keep-geometry=1` (the harness that reads what was laid back) keeps every canvas,
 *    and `?canvas-release=0` turns this off, which is how the before is read.
 *
 * AN OVERSIZED CANVAS IS MADE SMALLER FIRST. On the same devices a marked canvas over
 * `CAP_PX` on a side is drawn down to it before its first upload (uvs are fractions of
 * the sheet, so none moves). No canvas a phone paints today reaches it: the sign atlas
 * is halved by signage.js (T-2152), the dressed stone and the yard maps by their own
 * layers. It is the ceiling for the next one, not a cut to anything drawn now.
 */

import { noteReleasedPicture } from './upload-release.js';

/** The longest side a memory-saving device paints a marked texture at. */
export const CAP_PX = 2048;

const query = (() => {
  try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(''); }
})();
/** HARNESS: the probes that read what was laid keep every page array, and every canvas. */
const KEEP = query.get('keep-geometry') === '1';
const OFF = query.get('canvas-release') === '0';

let enabled = false;
const state = { marked: 0, released: 0, releasedBytes: 0, capped: 0, cappedBytes: 0, shared: 0, late: 0,
  reuploaded: 0, keptForHarness: KEEP, off: OFF };
/** Sources a clone was made from: their pictures stay. */
const shared = new WeakSet();
const releasedSources = new WeakSet();

/** main.js, at boot: whether this device lets go of painted canvases (its `lowMem`). */
export function setCanvasRelease(on) {
  enabled = !!on && !KEEP && !OFF;
}

/** What has been let go so far — read by the harness and the meter, never by the scene. */
export function canvasReleaseState() { return { ...state, enabled }; }

const isCanvas = (c) => (typeof HTMLCanvasElement !== 'undefined' && c instanceof HTMLCanvasElement)
  || (typeof OffscreenCanvas !== 'undefined' && c instanceof OffscreenCanvas);

function shrink(canvas) {
  const bytes = canvas.width * canvas.height * 4;
  canvas.width = 1; canvas.height = 1;
  return bytes;
}

/**
 * Draw `canvas` down so its longer side is `cap`. The original is left as it is (its layer
 * may still read it, to cut levels from it say) and goes when nothing holds it.
 */
function capped(canvas, cap) {
  const k = cap / Math.max(canvas.width, canvas.height);
  if (!(k < 1)) return canvas;
  const small = typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas
    ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  small.width = Math.max(1, Math.round(canvas.width * k));
  small.height = Math.max(1, Math.round(canvas.height * k));
  const g = small.getContext('2d');
  if (!g) return canvas;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, small.width, small.height);
  state.capped += 1;
  state.cappedBytes += (canvas.width * canvas.height - small.width * small.height) * 4;
  return small;
}

function release(texture) {
  if (!enabled) return;
  const source = texture.source;
  const image = source?.data;
  if (releasedSources.has(source)) {
    // Uploaded AGAIN after its canvas went (a version bump, or a dispose and a re-use):
    // the GPU now holds one pixel. A layer that does this must not be marked; said once.
    if (!state.reuploaded) console.warn(`[canvas-release] ${texture.name || 'a texture'} was uploaded again after its canvas was let go; it draws flat`);
    state.reuploaded += 1;
    return;
  }
  if (!isCanvas(image) || shared.has(source)) return;
  if (image.width * image.height <= 1) return;
  releasedSources.add(source);
  let bytes = 0;
  // Levels painted by hand (gardens.js, tree-surface.js) are canvases too; the first is
  // usually the image itself, which is shrunk once.
  for (const level of texture.mipmaps ?? []) {
    if (isCanvas(level) && level !== image && level.width * level.height > 1) bytes += shrink(level);
  }
  bytes += shrink(image);
  // The meter's per-layer estimate reads a texture's size off its image; it reads this instead.
  texture.userData.canvasReleasedBytes = bytes;
  state.released += 1;
  state.releasedBytes += bytes;
  noteReleasedPicture(bytes);
}

/**
 * Mark a texture whose canvas is painted once and never read again. On a memory-saving
 * device the canvas goes after the first upload (and an over-`CAP_PX` canvas is drawn
 * down first); anywhere else nothing changes. Returns the texture.
 */
export function paintedOnce(texture) {
  if (!texture?.isTexture || !isCanvas(texture.image)) return texture;
  state.marked += 1;
  if (enabled && !texture.mipmaps?.length) {
    const image = texture.image;
    const small = capped(image, CAP_PX);
    if (small !== image) { texture.image = small; texture.needsUpdate = true; }
  }
  const prior = texture.onUpdate;
  texture.onUpdate = function releaseCanvas(t) {
    if (prior) prior.call(this, t);
    release(t ?? this);
  };
  const clone = texture.clone;
  texture.clone = function cloneKeepingCanvas(...args) {
    if (releasedSources.has(this.source)) {
      if (!state.late) console.warn('[canvas-release] a texture was cloned after its canvas was let go; the clone draws flat');
      state.late += 1;
    } else if (!shared.has(this.source)) {
      shared.add(this.source);
      state.shared += 1;
    }
    return clone.apply(this, args);
  };
  return texture;
}
