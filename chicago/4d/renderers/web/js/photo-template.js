// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A fitted photographic appearance kept on this device (T-3932).
 *
 * The producer performs landmark fitting and baking once. This reader accepts only bounded
 * hm08 face values and the existing likeness skin layout; it does not accept a mesh, code,
 * shader, or an asset URL. Originals stay with the operator. No image is written to the
 * account's choice document: that document can carry the manifest digest alone.
 */

export const PHOTO_TEMPLATE_LIMITS = Object.freeze({
  packageBytes: 8 * 1024 * 1024,
  manifestBytes: 1024 * 1024,
  files: 6,
  packages: 4,
  vaultBytes: 32 * 1024 * 1024,
  edges: Object.freeze({ full: 1024, balanced: 512, light: 256 }),
});

const FORMAT = 'chicago4d_photo_template_v1';
const HASH = /^[a-f0-9]{64}$/;
const FILE_ID = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/;
const BASES = Object.freeze({ male: 'glessner_john_j_1904', female: 'glessner_frances_m_1904' });
// hm08's facial axes. A file cannot put full-body axes, height or rig changes in the face.
// A reviewed fit may separately retain five bounded body-prior values: head and neck shape
// were fitted on those same proportions, so dropping them changes the photographed head.
const FACE_AXES = new Set(('nose_length nose_width nose_depth nose_hump nose_curve nose_tip nose_tip_width nostrils nose_height '
  + 'mouth_width lip_upper lip_lower mouth_height chin_prominence chin_width chin_height jaw prognathism cheekbones '
  + 'cheek_volume cheek_inner brow_height brow_angle mouth_corners nose_septum nose_volume nostril_angle lid_fold '
  + 'lip_lower_height brow_ridge forehead_slope forehead_height temples ear_size ear_flap ear_lobe jowls face_age head_shape').split(' '));
const BUILD_AXES = new Set(['weight', 'muscle', 'belly', 'neck_width', 'double_chin']);
const VIEW_NAMES = ['front', 'left45', 'left', 'right45', 'right', 'back'];
const REQUIRED_VIEWS = ['front', 'left', 'right', 'back'];
const utf8 = new TextEncoder();
const verified = new WeakMap();

export class PhotoTemplateError extends Error {
  constructor(message, code = 'invalid') { super(`Photo face: ${message}`); this.name = 'PhotoTemplateError'; this.code = code; }
}
const fail = (message, code = 'invalid') => { throw new PhotoTemplateError(message, code); };
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
  && (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
function object(value, name) { if (!plain(value)) fail(`${name} must be an object.`); return value; }
function text(value, name, max = 100, empty = false) {
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) fail(`${name} is missing or too long.`);
  return value;
}
function number(value, name, lo, hi, integer = false) {
  if (!Number.isFinite(value) || value < lo || value > hi || (integer && !Number.isInteger(value))) fail(`${name} is outside its supported range.`);
  return value;
}
function array(value, length, name, lo, hi, integer = false) {
  if (!Array.isArray(value) || value.length !== length) fail(`${name} has the wrong length.`);
  return value.map((v) => number(v, name, lo, hi, integer));
}
function hash(value, name) { if (typeof value !== 'string' || !HASH.test(value)) fail(`${name} must be a SHA-256 digest.`); return value; }
function size(value, name, max = 32768) { return array(value, 2, name, 1, max, true); }
function rect(value, bounds, name, min = 0) {
  const r = array(value, 4, name, min, Math.max(...bounds));
  if (r[0] < min || r[1] < min || r[2] > bounds[0] || r[3] > bounds[1] || r[2] <= r[0] || r[3] <= r[1]) fail(`${name} is outside its image.`);
  return r;
}
function point(value, bounds, name) {
  const p = array(value, 2, name, 0, Math.max(...bounds));
  if (p[0] >= bounds[0] || p[1] >= bounds[1]) fail(`${name} is outside its image.`);
  return p;
}
function freeze(value) {
  if (value && typeof value === 'object') { for (const v of Object.values(value)) freeze(v); Object.freeze(value); }
  return value;
}
async function digest(bytes) {
  if (!globalThis.crypto?.subtle) fail('SHA-256 is unavailable. Open the app over HTTPS.', 'unavailable');
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function unbase64(value, name) {
  if (typeof value !== 'string' || !value.length || value.length > Math.ceil(PHOTO_TEMPLATE_LIMITS.packageBytes / 3) * 4
      || value.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) fail(`${name} is not an encoded image.`);
  let raw;
  try { raw = atob(value); } catch { fail(`${name} is not an encoded image.`); }
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Read dimensions before asking the browser to decode: a tiny compressed file cannot allocate
 * an enormous bitmap first. The real decoder must also succeed and agree with this reading. */
export function photoImageSize(bytes, mime) {
  const b = bytes, view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (mime === 'image/png') {
    const sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (b.length < 33 || !sig.every((v, i) => b[i] === v) || view.getUint32(8) !== 13
        || String.fromCharCode(...b.slice(12, 16)) !== 'IHDR') fail('Invalid PNG image.');
    return [view.getUint32(16), view.getUint32(20)];
  }
  if (mime !== 'image/jpeg' || b.length < 4 || b[0] !== 255 || b[1] !== 216) fail('Only JPEG and PNG images are supported.');
  let p = 2;
  while (p < b.length) {
    if (b[p++] !== 255) fail('Invalid JPEG marker.');
    while (b[p] === 255) p++;
    const marker = b[p++];
    if (marker === 217 || marker === 218) break;
    if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
    if (p + 2 > b.length) break;
    const length = view.getUint16(p);
    if (length < 2 || p + length > b.length) fail('Invalid JPEG segment.');
    if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
      if (length < 8) fail('Invalid JPEG dimensions.');
      return [view.getUint16(p + 5), view.getUint16(p + 3)];
    }
    p += length;
  }
  fail('The JPEG has no supported image dimensions.');
}

async function decodeImage(blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob, { imageOrientation: 'none' });
  if (typeof Image === 'undefined' || !globalThis.URL?.createObjectURL) fail('Image decoding is unavailable in this browser.');
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error('Photo face: the image could not be decoded.'));
      image.src = url;
    });
  } finally { URL.revokeObjectURL(url); }
}

function provenanceOf(value) {
  const p = object(value, 'Reference provenance');
  const rights = text(p.rights, 'Photo rights', 40);
  if (!['own_photos', 'cleared', 'public_domain', 'no_known_restrictions'].includes(rights)) fail('Photo rights do not permit a skin texture.');
  const url = text(p.url ?? '', 'Reference URL', 2048, rights === 'own_photos');
  if (url && !/^https:\/\//i.test(url)) fail('Reference URLs must use HTTPS.');
  if (p.grade !== 'reconstructed') fail('A fitted likeness must retain its reconstruction grade.');
  if (!Array.isArray(p.views) || ![4, 6].includes(p.views.length)) fail('Supply four reviewed views or six reference views.');
  const seen = new Set();
  const views = p.views.map((v) => {
    object(v, 'Reference view');
    if (!VIEW_NAMES.includes(v.view) || seen.has(v.view)) fail('Reference views must have distinct supported names.');
    seen.add(v.view);
    const dimensions = size(v.size_px, `${v.view} reference size`);
    if (!['observed', 'reconstructed'].includes(v.kind)) fail('Each view must say observed or reconstructed.');
    if (!Array.isArray(v.derived_from) || v.derived_from.length > 12 || (v.kind === 'reconstructed' && !v.derived_from.length)) fail('Reconstructed views need their source image hashes.');
    return { view: v.view, sha256: hash(v.sha256, `${v.view} source hash`), size_px: dimensions,
      crop_px: rect(v.crop_px, dimensions, `${v.view} crop`), kind: v.kind,
      derived_from: v.derived_from.map((x) => hash(x, 'Source image hash')) };
  });
  if (!REQUIRED_VIEWS.every((v) => seen.has(v)) || seen.has('left45') !== seen.has('right45')) fail('Front, both profiles and rear must be present.');
  return { source_id: text(p.source_id, 'Source ID', 128), citation: text(p.citation, 'Source citation', 4096), url, rights,
    grade: 'reconstructed', views };
}

function faceOf(value) {
  const source = object(object(value, 'Fitted face').values, 'Fitted face values'), values = {};
  const entries = Object.entries(source);
  if (!entries.length || entries.length > FACE_AXES.size + 1) fail('The fitted face has an unsupported number of values.');
  for (const [key, v] of entries) {
    if (key === 'head_shape.option') values[key] = number(v, key, 0, 6, true);
    else {
      if (!FACE_AXES.has(key)) fail(`Unsupported face value: ${key}.`);
      values[key] = number(v, key, -1, 1);
    }
  }
  // The offline fitter uses zero for each absent body prior. Supply the complete calibrated
  // projection so a preview identity, the visitor, or an unnamed actor cannot fill a missing
  // prior from its seeded body draw. This does not rewrite the original manifest or digest.
  const face = { values, build: Object.fromEntries([...BUILD_AXES].map((key) => [key, 0])),
    grade: 'reconstructed', basis: 'A locally imported photographic likeness; not historical evidence.', liberty: 'L-photo-template-3931' };
  if (value.build != null) {
    const entries = Object.entries(object(value.build, 'Head calibration proportions'));
    if (entries.length > BUILD_AXES.size) fail('The head calibration has too many body proportions.');
    for (const [key, v] of entries) {
      if (!BUILD_AXES.has(key)) fail(`Unsupported head calibration proportion: ${key}.`);
      face.build[key] = number(v, key, -1, 1);
    }
  }
  return face;
}

function teethOf(value) {
  const t = object(value, 'Teeth'), [cols, rows] = array(t.grid, 2, 'Teeth grid', 2, 32, true), count = cols * rows;
  if (count > 512 || !['head', 'jaw'].includes(t.bone) || !Array.isArray(t.at_m) || !Array.isArray(t.uv)
      || t.at_m.length !== count || t.uv.length !== count) fail('The teeth strip is outside its supported size.');
  return { grid: [cols, rows], bone: t.bone, at_m: t.at_m.map((v) => array(v, 3, 'Teeth position', -3, 3)),
    uv: t.uv.map((v) => array(v, 2, 'Teeth UV', 0, 1)) };
}
function smileOf(value) {
  const s = object(value, 'Smile'), vertices = s.vertices, delta = s.delta;
  if (!Array.isArray(vertices) || !vertices.length || vertices.length > 20000 || !Array.isArray(delta) || delta.length !== vertices.length * 3) fail('The smile is outside its supported size.');
  const ids = vertices.map((v) => number(v, 'Smile vertex', 0, 39999, true));
  if (new Set(ids).size !== ids.length) fail('Smile vertices must be distinct.');
  return { vertices: ids, delta: delta.map((v) => number(v, 'Smile movement', -2000, 2000, true)) };
}
function skinOf(value, files, tier) {
  const s = object(value, `${tier} skin`), map = text(s.map, `${tier} skin image`, 80);
  const file = Object.hasOwn(files, map) ? files[map] : null;
  if (!file || !FILE_ID.test(map)) fail(`${tier} skin image is missing.`);
  const wh = size(s.size_px, `${tier} skin size`, PHOTO_TEMPLATE_LIMITS.edges[tier]);
  if (wh.some((n, i) => n !== file.size_px[i])) fail(`${tier} skin dimensions differ from its image.`);
  if (!Array.isArray(s.rects) || !s.rects.length || s.rects.length > 3) fail('A skin needs one to three UV rectangles.');
  const rects = s.rects.map((r) => ({ uv: rect(r?.uv, [1, 1], 'Skin UV rectangle'), px: rect(r?.px, wh, 'Skin image rectangle') }));
  const mask = object(s.mask, 'Skin mask'), maskAt = point(mask.px, wh, 'Skin mask position');
  const scale = number(mask.scale, 'Skin mask scale', 0.001, 1);
  if (maskAt[0] + wh[0] * scale > wh[0] + 0.01 || maskAt[1] + wh[1] * scale > wh[1] + 0.01) fail('The skin mask falls outside its image.');
  const skin = { map, size_px: wh, rects, mask: { px: maskAt, scale },
    tint: array(s.tint, 3, 'Skin tint', 0, 4), gain: number(s.gain ?? 1, 'Skin gain', 0, 4),
    grade: 'reconstructed', liberty: 'L-photo-template-3931' };
  if (s.lid != null) skin.lid = number(s.lid, 'Resting eyelid', 0, 1);
  if (s.grow != null) {
    const g = object(s.grow, 'Hair projection'), normal = point(g.normal_px, wh, 'Hair projection mask');
    skin.grow = { reach_m: number(g.reach_m, 'Hair projection reach', 0, 0.15), from_m: array(g.from_m, 3, 'Hair projection origin', -3, 3), normal_px: normal };
    if (g.axis_m != null) skin.grow.axis_m = number(g.axis_m, 'Hair projection axis', 0, 0.3);
    // Imported heads retain the shared base topology. A package cannot request arbitrary
    // fine subdivisions; the native photographic hair cards remain available to the actor.
  }
  if (s.eyes != null) {
    const e = object(s.eyes, 'Photographic eyes'), at = point(e.px, wh, 'Iris position');
    const edge = number(e.size, 'Iris image size', 0.1, PHOTO_TEMPLATE_LIMITS.edges[tier]);
    if (at[0] + 2 * edge > wh[0] + 0.01 || at[1] + edge > wh[1] + 0.01) fail('The iris images fall outside the skin.');
    skin.eyes = { px: at, size: edge, white_srgb: array(e.white_srgb, 3, 'Eye white colour', 0, 1) };
  }
  if (s.front != null) {
    const f = object(s.front, 'Front picture'), frontMap = text(f.map, 'Front image', 80), frontFile = Object.hasOwn(files, frontMap) ? files[frontMap] : null;
    if (!frontFile || !FILE_ID.test(frontMap)) fail('The front image is missing.');
    const frontSize = size(f.size_px, 'Front image size', PHOTO_TEMPLATE_LIMITS.edges[tier]);
    if (frontSize.some((n, i) => n !== frontFile.size_px[i])) fail('Front image dimensions differ from its image.');
    const toward = array(f.toward, 3, 'Front view direction', -1, 1);
    if (Math.abs(Math.hypot(...toward) - 1) > 0.001) fail('The front view direction must be a unit vector.');
    skin.front = { map: frontMap, size_px: frontSize,
      colour_px: rect(f.colour_px, frontSize, 'Front colour rectangle'), shown_px: rect(f.shown_px, frontSize, 'Front shown rectangle'),
      kind_px: rect(f.kind_px, frontSize, 'Front mask rectangle'), u: array(f.u, 4, 'Front horizontal mapping', -100, 100),
      v: array(f.v, 4, 'Front vertical mapping', -100, 100), toward };
  }
  if (s.teeth != null) skin.teeth = teethOf(s.teeth);
  if (s.smile != null) skin.smile = smileOf(s.smile);
  return skin;
}

/** Validate before any vault write or choice change. `decodeImage` is injectable only for
 * reader tests; the app uses the browser's actual image decoder. Returned fields are frozen. */
export async function validatePhotoTemplate(input, { decodeImage: decode = decodeImage } = {}) {
  let raw;
  if (typeof input === 'string') raw = input;
  else if (typeof Blob !== 'undefined' && input instanceof Blob) {
    if (input.size > PHOTO_TEMPLATE_LIMITS.packageBytes) fail('This face file exceeds 8 MiB.');
    raw = await input.text();
  } else if (plain(input)) {
    try { raw = JSON.stringify(input); } catch { fail('The face file is not JSON.'); }
  } else fail('Choose a fitted .chicagoface.json file.');
  if (raw.length > PHOTO_TEMPLATE_LIMITS.packageBytes) fail('This face file exceeds 8 MiB.');
  const bytes = utf8.encode(raw).byteLength;
  if (bytes > PHOTO_TEMPLATE_LIMITS.packageBytes) fail('This face file exceeds 8 MiB.');
  let envelope;
  try { envelope = JSON.parse(raw); } catch { fail('The face file is not valid JSON.'); }
  object(envelope, 'Face file');
  if (envelope.format !== FORMAT) fail('This is not a fitted Chicago face file. Prepare the photographs with the photo-template command first.');
  const manifestText = text(envelope.manifest, 'Face manifest', PHOTO_TEMPLATE_LIMITS.manifestBytes);
  if (utf8.encode(manifestText).byteLength > PHOTO_TEMPLATE_LIMITS.manifestBytes) fail('The face manifest is too large.');
  const id = hash(envelope.sha256, 'Manifest hash');
  if (await digest(utf8.encode(manifestText)) !== id) fail('The face manifest hash does not match.', 'hash');
  let m;
  try { m = JSON.parse(manifestText); } catch { fail('The face manifest is not JSON.'); }
  object(m, 'Face manifest');
  if (m.version !== 1 || !Object.hasOwn(BASES, m.sex) || m.base_body !== BASES[m.sex]) fail('The face uses an unsupported body calibration.');
  const label = text(m.label, 'Face label'), age = number(m.reference_age, 'Reference age', 18, 110);
  const provenance = provenanceOf(m.provenance), face = faceOf(m.face);
  object(m.files, 'Image manifest'); object(envelope.files, 'Encoded images');
  const ids = Object.keys(m.files);
  if (!ids.length || ids.length > PHOTO_TEMPLATE_LIMITS.files || ids.length !== Object.keys(envelope.files).length) fail('The face file has an unsupported number of images.');
  const files = {};
  for (const key of ids) {
    if (!FILE_ID.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key) || !Object.hasOwn(envelope.files, key)) fail('Invalid image identifier.');
    const f = object(m.files[key], 'Image metadata'), mime = text(f.mime, 'Image type', 20);
    if (!['image/jpeg', 'image/png'].includes(mime)) fail('Only JPEG and PNG images are supported.');
    files[key] = { mime, size_px: size(f.size_px, 'Image dimensions', 1024), sha256: hash(f.sha256, 'Image hash') };
  }
  object(m.skins, 'Skin variants');
  if (Object.keys(m.skins).length !== 3) fail('Full, Balanced and Light skin variants are required.');
  const skins = {}, used = new Set();
  for (const tier of Object.keys(PHOTO_TEMPLATE_LIMITS.edges)) {
    skins[tier] = skinOf(m.skins[tier], files, tier);
    used.add(skins[tier].map); if (skins[tier].front) used.add(skins[tier].front.map);
  }
  if (used.size !== ids.length) fail('The face file contains images that no skin variant uses.');
  const q = object(m.quality, 'Fit review');
  if (typeof q.profile_fitted !== 'boolean' || !Array.isArray(q.limits) || !q.limits.length || q.limits.length > 20) fail('The face file must state its fit limitations.');
  const quality = { profile_fitted: q.profile_fitted, limits: q.limits.map((x) => text(x, 'Fit limitation', 500)) };
  if (q.fit_mode != null) quality.fit_mode = text(q.fit_mode, 'Fit mode', 50);
  if (q.front_rms_px != null) quality.front_rms_px = number(q.front_rms_px, 'Frontal fit error', 0, 1000000);
  if (q.detector_views != null) {
    if (!Array.isArray(q.detector_views) || q.detector_views.length > 5) fail('The landmark detector report has too many views.');
    const seen = new Set();
    quality.detector_views = q.detector_views.map((v) => {
      object(v, 'Landmark detector view');
      if (!VIEW_NAMES.includes(v.view) || v.view === 'back' || seen.has(v.view)
          || !['full_view', 'same_view_crop'].includes(v.method)) fail('Unsupported landmark detector view.');
      seen.add(v.view);
      const wh = size(v.input_size_px, 'Landmark detector input size');
      return { view: v.view, method: v.method, crop_px: rect(v.crop_px, wh, 'Landmark detector crop'), input_size_px: wh };
    });
  }
  // Verify every referenced byte and actual bitmap now, sequentially, before persistence.
  // Bitmaps are closed each time; import never retains six decoded images in RAM.
  for (const key of ids) {
    const data = unbase64(envelope.files[key], 'Image data'), f = files[key];
    if (await digest(data) !== f.sha256) fail(`The ${key} image hash does not match.`, 'hash');
    const dimensions = photoImageSize(data, f.mime);
    if (dimensions.some((n, i) => n !== f.size_px[i])) fail(`The ${key} image dimensions do not match.`);
    let bitmap;
    try {
      bitmap = await decode(new Blob([data], { type: f.mime }));
      if (!bitmap || bitmap.width !== dimensions[0] || bitmap.height !== dimensions[1]) fail(`The ${key} image could not be decoded at its declared size.`);
    } catch (e) { fail(e?.message?.startsWith('Photo face:') ? e.message.slice(12) : `The ${key} image could not be decoded.`, 'decode'); }
    finally { bitmap?.close?.(); }
  }
  const manifest = freeze({ version: 1, label, sex: m.sex, base_body: m.base_body, reference_age: age, provenance, face, skins, files, quality });
  const result = Object.freeze({ id, label, sex: m.sex, base_body: m.base_body, reference_age: age, manifest, bytes });
  verified.set(result, { raw, envelope });
  return result;
}

function memoryStore() {
  const rows = new Map();
  return {
    persistent: false, async all() { return [...rows.values()]; }, async read(id) { return rows.get(id) ?? null; },
    async change(fn) { return fn({ all: () => [...rows.values()], put: (row) => rows.set(row.id, row), remove: (id) => rows.delete(id) }); },
    async close() {},
  };
}
function indexedStore(indexedDB, name) {
  let pending = null;
  const open = () => pending ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    let refused = false;
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('packages')) request.result.createObjectStore('packages', { keyPath: 'id' }); };
    request.onsuccess = () => { const db = request.result; if (refused) { db.close(); return; } db.onversionchange = () => db.close(); resolve(db); };
    request.onerror = () => reject(new PhotoTemplateError('Local storage could not be opened. Allow site storage and try again.', 'storage'));
    request.onblocked = () => { refused = true; reject(new PhotoTemplateError('Another tab is updating local face storage. Close that tab and retry.', 'storage')); };
  }).catch((e) => { pending = null; throw e; });
  const read = async (method, key) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('packages', 'readonly'), request = tx.objectStore('packages')[method](...(key == null ? [] : [key]));
      let value;
      request.onsuccess = () => { value = request.result; };
      tx.oncomplete = () => resolve(value);
      tx.onabort = tx.onerror = () => reject(new PhotoTemplateError('Local face storage could not be read.', 'storage'));
    });
  };
  return {
    persistent: true,
    all: () => read('getAll'), read: (id) => read('get', id),
    async change(fn) {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction('packages', 'readwrite'), table = tx.objectStore('packages'), request = table.getAll();
        let result, cause;
        request.onsuccess = () => {
          try { result = fn({ all: () => request.result, put: (row) => table.put(row), remove: (id) => table.delete(id) }); }
          catch (e) { cause = e; tx.abort(); }
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = tx.onerror = () => reject(cause ?? new PhotoTemplateError('Local storage is full or unavailable; your current face is unchanged.', 'storage'));
      });
    },
    async close() { const db = await pending; db?.close(); pending = null; },
  };
}

/**
 * Bounded local storage. No automatic eviction: reaching capacity asks the visitor to remove
 * an unused face, so a kept choice cannot silently lose its bytes. `protectedIds` is read at
 * removal time; the owner passes its current selected choice. `releaseTextures` disposes the
 * renderer's sheet cache after the caller has replaced every actor using an activation.
 */
export function createPhotoTemplateVault({ indexedDB = globalThis.indexedDB, name = 'chicago4d.photoTemplates',
  protectedIds = () => [], releaseTextures = () => {}, url = globalThis.URL,
  decodeImage: decode = decodeImage, now = () => new Date().toISOString() } = {}) {
  const store = indexedDB ? indexedStore(indexedDB, name) : memoryStore(), cached = new Map(), active = new Set();
  let queue = Promise.resolve(), closed = false, selectedIds = protectedIds;
  const enqueue = (fn) => {
    const run = queue.then(() => { if (closed) fail('This face library has been closed.', 'closed'); return fn(); });
    queue = run.catch(() => {}); return run;
  };
  const protect = (id) => [...active].some((a) => a.id === id) || (selectedIds?.() ?? []).includes(id);
  const info = (row) => ({ id: row.id, label: row.label, sex: row.sex, reference_age: row.reference_age, bytes: row.bytes, added: row.added });
  async function get(id) {
    if (!HASH.test(id ?? '')) return null;
    if (cached.has(id)) return cached.get(id);
    const row = await store.read(id);
    if (!row) return null;
    const pkg = await validatePhotoTemplate(row.raw, { decodeImage: decode });
    if (pkg.id !== id) fail('The locally kept face has the wrong manifest hash. Re-import it.');
    cached.set(id, pkg); return pkg;
  }
  const api = {
    get persistent() { return store.persistent; },
    limits: PHOTO_TEMPLATE_LIMITS,
    setProtectedIds(fn = () => []) {
      if (typeof fn !== 'function') fail('Selected face protection must be a callback.');
      selectedIds = fn; return api;
    },
    async import(input) {
      // Validation happens before opening a write transaction, so malformed input changes no
      // storage and never evicts a valid face. Only our private verification token is trusted.
      const pkg = verified.has(input) ? input : await validatePhotoTemplate(input, { decodeImage: decode });
      return enqueue(async () => {
        const raw = verified.get(pkg).raw;
        await store.change((table) => {
          const rows = table.all(), old = rows.find((r) => r.id === pkg.id);
          if (!old && rows.length >= PHOTO_TEMPLATE_LIMITS.packages) fail('Your local face library is full. Remove an unused face first.', 'quota');
          const total = rows.reduce((sum, row) => sum + row.bytes, 0) - (old?.bytes ?? 0) + pkg.bytes;
          if (total > PHOTO_TEMPLATE_LIMITS.vaultBytes) fail('Your local face library exceeds 32 MiB. Remove an unused face first.', 'quota');
          table.put({ ...info(pkg), raw, added: old?.added ?? now() });
        });
        cached.set(pkg.id, pkg); return pkg;
      });
    },
    get: (id) => enqueue(() => get(id)),
    list: () => enqueue(async () => (await store.all()).map(info)),
    remove: (id) => enqueue(async () => {
      if (protect(id)) fail('This face is still selected or in use. Return to a library face first.', 'in_use');
      await store.change((table) => table.remove(id)); cached.delete(id); return true;
    }),
    activate: (id, tier = 'light') => enqueue(async () => {
      if (!Object.hasOwn(PHOTO_TEMPLATE_LIMITS.edges, tier)) fail('Choose Full, Balanced or Light detail.');
      const pkg = await get(id);
      if (!pkg) return null;
      if (!url?.createObjectURL || !url?.revokeObjectURL) fail('Local image URLs are unavailable.');
      const skin = structuredClone(pkg.manifest.skins[tier]), originals = verified.get(pkg).envelope.files;
      const names = new Set([skin.map, ...(skin.front ? [skin.front.map] : [])]), urls = [], remap = new Map();
      try {
        for (const key of names) {
          const objectURL = url.createObjectURL(new Blob([unbase64(originals[key], 'Image data')], { type: pkg.manifest.files[key].mime }));
          urls.push(objectURL); remap.set(key, objectURL);
        }
      } catch (e) { for (const item of urls) url.revokeObjectURL(item); throw e; }
      skin.map = skin.url = remap.get(skin.map);
      if (skin.front) skin.front.map = skin.front.url = remap.get(skin.front.map);
      let released = false;
      const activation = { id, tier, label: pkg.label, sex: pkg.sex, base_body: pkg.base_body, reference_age: pkg.reference_age,
        face: structuredClone(pkg.manifest.face), skin, urls: Object.freeze(urls.slice()),
        release() {
          if (released) return;
          released = true; active.delete(activation);
          try { releaseTextures(urls.slice()); } finally { for (const item of urls) url.revokeObjectURL(item); }
        } };
      active.add(activation); return activation;
    }),
    stats() { return { active: active.size, active_urls: [...active].reduce((sum, a) => sum + a.urls.length, 0), persistent: store.persistent, closed }; },
    async close() {
      await queue;
      closed = true;
      let error;
      for (const activation of [...active]) { try { activation.release(); } catch (e) { error ??= e; } }
      cached.clear(); await store.close();
      if (error) throw error;
    },
  };
  return api;
}
