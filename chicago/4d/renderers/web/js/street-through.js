/**
 * street-through.js — inside a building, the street is drawn only through its openings, and the
 * exterior's pictures that nothing seen draws are let go (T-4070).
 *
 * The ticket: "Draw the street only through windows and open doors; release distant exterior
 * textures while inside." Its acceptance: "Memory inside at or under the street's at the same
 * stand." interior-entry.js decides, from the room the eye is in, what of the street can be seen
 * (interiors/lib/outlook.mjs: the eye's sightlines carried out through the windows, hoist doors
 * and open street doors of the rooms in view); this module acts on the page.
 *
 *   THE CULL (createStreetCull). Just before the frame is drawn, every mesh, line and point cloud
 *   of the scene that the frustum would test (frustumCulled) and whose bounds no sightline through
 *   an opening can reach is hidden, and just after it is shown again, so no layer's own visibility
 *   is changed. The bounds are the ones three.js culls by (a BatchedMesh's or InstancedMesh's own
 *   sphere, otherwise its geometry's), in the world. Kept as they are: whatever `keep` names (the
 *   interiors, the sky), anything frustumCulled false, a mesh with children, and, while the
 *   renderer draws shadows, anything that casts one (a building out of view may shade the street
 *   in view). Where no opening is in view, nothing outside is drawn.
 *
 *   THE RELEASE (createExteriorRelease). A picture (a texture source) of the exterior layers is
 *   let go when nothing drawing it has been seen for HOLD_S from within SLACK_M of the eye
 *   (outlook.mjs nearOutlook), so it is back before the visitor can see what draws it: every slot
 *   reading it takes a 1-texel stand-in of its kind (the same shader program) and the texture's GPU
 *   copy is disposed. It comes back, paced (`uploadBytesPerFrame`, nearest the need first), from
 *   the page's own picture where the page still holds it (a desktop), and otherwise from the bytes
 *   of the GLB it came in: city-context.js marks each kit picture with its GLB and image
 *   (`userData.glbPicture`), and the release fetches that file (the browser's cache holds it) and
 *   keeps only that image's encoded bytes until the picture is back, so a phone, which keeps no
 *   decoded picture (upload-release.js freeUploadedPictures), holds nothing extra on the street. A
 *   mesh whose picture is on its way back is hidden by the cull until it arrives, never drawn with
 *   the stand-in. Pictures under `minBytes` (the streets' 128-texel sheets) are left alone.
 *
 * WHAT DOES NOT CHANGE. Placement, picking (gpu-pick.js draws its own pass outside the cull), the
 * card and the confidence view. On the street (`all`) nothing is hidden and everything let go
 * comes back. On with the rest of the interiors (1871 by default; `?interiors=0` turns them off).
 *
 * No three.js import: the namespace is handed in where one is needed, so this runs in node.
 */

/** A picture nothing seen draws is let go after this long (s). */
export const HOLD_S = 1;
/** Pictures smaller than this on the GPU are left alone (bytes). */
export const MIN_BYTES = 256 * 1024;

const isBitmap = (p) => typeof ImageBitmap !== 'undefined' && p instanceof ImageBitmap;
const isCanvas = (p) => typeof HTMLCanvasElement !== 'undefined' && p instanceof HTMLCanvasElement;

/** Whether the page still holds a picture three can upload again (not a phone's one-texel stub). */
export function pictureHeld(picture) {
  if (!picture) return false;
  if (picture.data?.byteLength) return true;
  const w = picture.width ?? picture.videoWidth ?? 0, h = picture.height ?? picture.videoHeight ?? 0;
  return w * h > 1;
}

/** What the GPU holds for a texture, every level (texture-residency.js sourceBytes). */
export function textureBytes(texture) {
  if (texture.isCompressedTexture) {
    let sum = 0;
    for (const level of texture.mipmaps ?? []) sum += level?.data?.byteLength ?? 0;
    return sum || texture.userData?.releasedBytes || 0;
  }
  const p = texture.image ?? texture.source?.data;
  let w = p?.width ?? 0, h = p?.height ?? 0;
  // a phone's one-texel stub (upload-release.js): the size it was drawn at, as city-context.js marked it
  const size = texture.userData?.glbPicture?.size;
  if (w * h <= 1 && size) [w, h] = size;
  return Math.round(w * h * 4 * (texture.generateMipmaps ? 4 / 3 : 1));
}

/** The world sphere three.js culls `o` by: [x, y, z, r], or null where it has none. */
export function worldSphere(o) {
  let s;
  try {
    if (o.boundingSphere !== undefined) {
      if (o.boundingSphere === null) o.computeBoundingSphere();
      s = o.boundingSphere;
    } else {
      const g = o.geometry;
      if (!g) return null;
      if (g.boundingSphere === null || g.boundingSphere === undefined) g.computeBoundingSphere();
      s = g.boundingSphere;
    }
  } catch { return null; }
  if (!s || !(s.radius >= 0) || !Number.isFinite(s.radius)) return null;
  const m = o.matrixWorld.elements, c = s.center;
  const x = m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12];
  const y = m[1] * c.x + m[5] * c.y + m[9] * c.z + m[13];
  const z = m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14];
  const sx = m[0] * m[0] + m[1] * m[1] + m[2] * m[2];
  const sy = m[4] * m[4] + m[5] * m[5] + m[6] * m[6];
  const sz = m[8] * m[8] + m[9] * m[9] + m[10] * m[10];
  return [x, y, z, s.radius * Math.sqrt(Math.max(sx, sy, sz))];
}

/**
 * @param {object} o
 * @param {object} o.scene
 * @param {(object)=>boolean} [o.keep]  a subtree left as it is (the interiors, the sky)
 * @param {()=>boolean} [o.shadows]     whether the renderer draws shadows this frame
 */
export function createStreetCull({ scene, keep = () => false, shadows = () => false }) {
  const hidden = [];
  const stack = [];
  const census = { frames: 0, walked: 0, hidden: 0, hiddenMax: 0, msMax: 0 };
  const now = () => (globalThis.performance?.now ? performance.now() : Date.now());
  return {
    census,
    /**
     * Hide what cannot be seen: `sees(object, x, y, z, r)` (the world sphere) false. Call just
     * before the frame is drawn, and `restore()` just after.
     */
    hide(sees) {
      if (hidden.length) this.restore();
      const t0 = now(), casters = !!shadows();
      let walked = 0;
      stack.length = 0;
      for (let i = scene.children.length - 1; i >= 0; i--) stack.push(scene.children[i]);
      while (stack.length) {
        const o = stack.pop();
        if (!o.visible || keep(o)) continue;
        const ch = o.children;
        if ((o.isMesh || o.isLine || o.isPoints) && o.frustumCulled !== false && !ch.length && !(casters && o.castShadow)) {
          walked++;
          const s = worldSphere(o);
          if (s && !sees(o, s[0], s[1], s[2], s[3])) { o.visible = false; hidden.push(o); }
          continue;
        }
        for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
      }
      census.frames++;
      census.walked = walked;
      census.hidden = hidden.length;
      census.hiddenMax = Math.max(census.hiddenMax, hidden.length);
      census.msMax = Math.max(census.msMax, now() - t0);
      return hidden.length;
    },
    /** Show again what hide() hid. */
    restore() {
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    },
    get hiddenNow() { return hidden.length; },
  };
}

/** The image `index` of a GLB's bytes: { bytes, mimeType }, or null. */
export function glbImage(buffer, index) {
  const u8 = new Uint8Array(buffer), dv = new DataView(buffer);
  if (u8.length < 20 || dv.getUint32(0, true) !== 0x46546c67) return null;
  const jsonLength = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jsonLength)));
  const image = json.images?.[index];
  const view = image && json.bufferViews?.[image.bufferView];
  if (!view) return null;
  const bin = 20 + jsonLength + 8;
  const start = bin + (view.byteOffset ?? 0);
  return { bytes: u8.slice(start, start + view.byteLength), mimeType: image.mimeType ?? 'image/jpeg' };
}

/** The one-texel stand-in a slot takes: a flat normal, white for the scalar maps, grey for colour. */
function standInColour(key) {
  if (key === 'normalMap') return [128, 128, 255, 255];
  if (key === 'map' || key === 'emissiveMap') return [128, 128, 128, 255];
  return [255, 255, 255, 255];
}

/**
 * @param {object} o
 * @param {object} o.THREE
 * @param {object} o.renderer           its initTexture uploads a picture coming back
 * @param {()=>object[]} o.roots        the exterior layers whose pictures may go (the context town)
 * @param {number} [o.uploadBytesPerFrame]
 * @param {number} [o.minBytes]
 * @param {number} [o.holdS]
 * @param {(url)=>Promise<ArrayBuffer>} [o.fetchBytes]   a GLB's bytes (from the browser's cache)
 * @param {(bytes, mimeType, cap)=>Promise<object>} [o.decode]  a picture from encoded bytes
 * @param {string[]} [o.problems]
 */
export function createExteriorRelease({ THREE, renderer, roots, uploadBytesPerFrame = 4 * 1048576,
  minBytes = MIN_BYTES, holdS = HOLD_S, fetchBytes = null, decode = null, problems = [] }) {
  const fetchGlb = fetchBytes ?? ((url) => fetch(url, { cache: 'force-cache' }).then((r) => {
    if (!r.ok) throw Error(`${r.status} ${url}`);
    return r.arrayBuffer();
  }));
  const decodePicture = decode ?? (async (bytes, mimeType, cap) => {
    const bitmap = await createImageBitmap(new Blob([bytes], { type: mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (!cap || Math.max(bitmap.width, bitmap.height) <= cap || typeof document === 'undefined') return bitmap;
    // as city-context.js capKitTextures drew it at boot
    const k = cap / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k)); canvas.height = Math.max(1, Math.round(bitmap.height * k));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return canvas;
  });
  const entries = new Map();          // source -> entry
  const byMesh = new Map();           // mesh -> [entry]
  const standIns = new Map();
  const census = { sources: 0, releasable: 0, released: 0, releasedBytes: 0, peakReleasedBytes: 0, releases: 0,
    restores: 0, restoredBytes: 0, fetches: 0, fetchedBytes: 0, encodedBytes: 0, peakEncodedBytes: 0, decodes: 0,
    restoreFramesMax: 0, pending: 0 };
  let built = null;
  // one read of a GLB for every picture let go together (the file stays in the browser's cache)
  const reading = new Map();
  const readGlb = (url) => {
    if (!reading.has(url)) {
      census.fetches++;
      reading.set(url, fetchGlb(url).then((buf) => { census.fetchedBytes += buf.byteLength; return buf; })
        .finally(() => queueMicrotask(() => reading.delete(url))));
    }
    return reading.get(url);
  };

  function standIn(tex, key) {
    const k = `${key}|${tex.colorSpace}|${tex.channel ?? 0}`;
    if (!standIns.has(k)) {
      const t = new THREE.DataTexture(new Uint8Array(standInColour(key)), 1, 1);
      t.colorSpace = tex.colorSpace; t.channel = tex.channel ?? 0;
      t.name = `street_through_stand_in:${key}`;
      t.needsUpdate = true;
      standIns.set(k, t);
    }
    return standIns.get(k);
  }

  /** Every picture of the roots, the slots reading it and the meshes drawing it. */
  function build() {
    const list = roots().filter(Boolean);
    const key = list.map((r) => r.uuid).join(',');
    if (built === key) return;
    bringAllBack(true);
    entries.clear(); byMesh.clear();
    built = key;
    for (const root of list) root.traverse((o) => {
      if (!o.isMesh) return;
      for (const material of [].concat(o.material ?? [], o.customDepthMaterial ?? [], o.customDistanceMaterial ?? [])) {
        for (const k of Object.keys(material)) {
          const tex = material[k];
          if (!tex?.isTexture || !tex.source || tex.isRenderTargetTexture || tex.isVideoTexture) continue;
          let e = entries.get(tex.source);
          if (!e) {
            e = { source: tex.source, textures: new Map(), users: new Set(), bytes: 0, state: 'resident', unseen: 0,
              glb: null, encoded: null, busy: null, need: Infinity, stub: null };
            entries.set(tex.source, e);
          }
          if (!e.textures.has(tex)) { e.textures.set(tex, { owners: [] }); e.bytes += textureBytes(tex); }
          e.textures.get(tex).owners.push([material, k]);
          e.glb ??= tex.userData?.glbPicture ?? null;
          if (!e.users.has(o)) {
            e.users.add(o);
            if (!byMesh.has(o)) byMesh.set(o, []);
            byMesh.get(o).push(e);
          }
        }
      }
    });
    census.sources = entries.size;
    census.releasable = [...entries.values()].filter(releasable).length;
  }

  const releasable = (e) => e.bytes >= minBytes && (pictureHeld(e.source.data) || !!e.glb);
  const uploaded = (tex) => renderer.properties?.get(tex)?.__webglTexture !== undefined;

  function swapOut(e) {
    for (const [tex, slot] of e.textures) {
      for (const [m, k] of slot.owners) m[k] = standIn(tex, k);
      tex.dispose();
    }
    e.state = 'released';
    census.releases++;
  }
  function release(e) {
    if (e.busy) return;
    if (pictureHeld(e.source.data)) { swapOut(e); tally(); return; }
    // the page holds no picture to upload again: keep the GLB's encoded image first
    e.stub = e.source.data;
    e.busy = readGlb(e.glb.url).then((buf) => {
      const img = glbImage(buf, e.glb.image);
      if (!img) throw Error(`no image ${e.glb.image} in ${e.glb.url}`);
      e.busy = null;
      if (e.state !== 'resident' || e.need <= 0) return;     // wanted again meanwhile
      e.encoded = img;
      swapOut(e);
      tally();
    }).catch((err) => {
      e.busy = null; e.glb = null;                            // stays resident; not tried again
      problems.push(`street-through: a picture could not be kept to come back (${err?.message ?? err})`);
    });
  }
  /** Ready to upload: the page's picture, or one decoded again from the kept bytes. */
  function ready(e) {
    if (pictureHeld(e.source.data) && !e.encoded) return true;
    if (e.busy) return false;
    if (!e.encoded) {
      // nothing to bring it back from (should not happen: a picture goes only with a way back)
      problems.push('street-through: a picture came back with nothing to upload');
      return true;
    }
    census.decodes++;
    e.busy = decodePicture(e.encoded.bytes, e.encoded.mimeType, e.glb?.cap ?? null).then((picture) => {
      e.busy = null;
      e.source.data = picture;
      e.source.needsUpdate = true;
      e.encoded = null;
    }).catch((err) => {
      e.busy = null;
      problems.push(`street-through: a picture did not decode again (${err?.message ?? err})`);
    });
    return false;
  }
  function swapIn(e) {
    for (const [tex, slot] of e.textures) {
      renderer.initTexture?.(tex);
      for (const [m, k] of slot.owners) m[k] = tex;
    }
    // on a phone the page held no copy before (upload-release.js): once up, let the decoded one go
    // again the same way, its one-texel stub back without a version bump, so nothing re-uploads
    if (e.stub && e.source.data !== e.stub && [...e.textures.keys()].every(uploaded)) {
      const picture = e.source.data;
      e.source.data = e.stub;
      picture?.close?.();
    }
    e.stub = null;
    e.state = 'resident'; e.unseen = 0;
    census.restores++; census.restoredBytes += e.bytes;
  }
  function tally() {
    let n = 0, bytes = 0, enc = 0, pending = 0;
    for (const e of entries.values()) {
      if (e.state !== 'resident') { n++; bytes += e.bytes; }
      if (e.state === 'restoring') pending++;
      if (e.encoded) enc += e.encoded.bytes.byteLength;
    }
    census.released = n; census.releasedBytes = bytes; census.pending = pending;
    census.peakReleasedBytes = Math.max(census.peakReleasedBytes, bytes);
    census.encodedBytes = enc; census.peakEncodedBytes = Math.max(census.peakEncodedBytes, enc);
  }
  let restoring = 0;
  /** Upload what is ready, at most uploadBytesPerFrame a frame (and at least one picture). */
  function pump() {
    const queue = [...entries.values()].filter((e) => e.state === 'restoring').sort((a, b) => a.need - b.need);
    let spent = 0, n = 0;
    for (const e of queue) {
      if (n > 0 && spent + e.bytes > uploadBytesPerFrame) break;
      if (!ready(e)) continue;
      if (e.state !== 'restoring') continue;
      swapIn(e); spent += e.bytes; n++;
    }
    if (queue.length) { restoring++; census.restoreFramesMax = Math.max(census.restoreFramesMax, restoring); }
    else restoring = 0;
  }
  function bringAllBack(now = false) {
    for (const e of entries.values()) {
      if (e.state === 'released') e.state = 'restoring';
      e.need = 0; e.unseen = 0;
    }
    if (now) {
      for (const e of entries.values()) {
        if (e.state !== 'restoring') continue;
        if (pictureHeld(e.source.data) && !e.encoded) swapIn(e);
        else ready(e);                                          // decoded, then uploaded by pump()
      }
    }
  }

  return {
    census, entries,
    /**
     * One frame. `seen(mesh)` says whether a mesh could be seen from within SLACK_M of the eye
     * (null: the visitor is on the street, and everything comes back).
     */
    update(dt, seen) {
      build();
      if (!seen) {
        bringAllBack();
      } else {
        for (const e of entries.values()) {
          let need = false;
          for (const u of e.users) if (u.visible && seen(u)) { need = true; break; }
          e.need = need ? 0 : Infinity;
          if (need) {
            e.unseen = 0;
            if (e.state === 'released') e.state = 'restoring';
          } else if (e.state === 'resident') {
            e.unseen += Math.max(0, dt);
            if (e.unseen >= holdS && releasable(e) && [...e.textures.keys()].every(uploaded)) release(e);
          }
        }
      }
      pump();
      tally();
    },
    /** Whether a mesh draws a picture that is not back yet (the cull hides it until it is). */
    pending(mesh) {
      const list = byMesh.get(mesh);
      if (!list) return false;
      for (const e of list) if (e.state !== 'resident') return true;
      return false;
    },
    /** Everything back now where the page can (a rebuild, the interiors switched off). */
    dispose() { bringAllBack(true); pump(); tally(); entries.clear(); byMesh.clear(); built = null; },
  };
}
