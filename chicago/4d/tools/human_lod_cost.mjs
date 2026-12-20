// SPDX-License-Identifier: GPL-3.0-or-later
// T-4326 (People H41): what each exported human level costs to draw, read from the GLB
// itself. Pure and deterministic: no decoder, no renderer, no Blender. The counts come
// from the glTF JSON (accessor counts, primitives, materials, skins, targets) and the
// embedded pictures' own headers (PNG IHDR, JPEG SOF), so the same bytes always give the
// same numbers. Used by tools/human_lod_cost_report.mjs and its test.
import { createHash } from 'node:crypto';

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The JSON and BIN chunks of a GLB, refusing anything that is not one. */
export function readGlb(raw) {
  if (raw.length < 20 || raw.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  if (raw.readUInt32LE(4) !== 2) throw new Error('GLB version is not 2');
  if (raw.readUInt32LE(8) !== raw.length) throw new Error('GLB length header disagrees with the file');
  const jsonLength = raw.readUInt32LE(12);
  if (raw.readUInt32LE(16) !== 0x4e4f534a) throw new Error('first GLB chunk is not JSON');
  const json = JSON.parse(raw.subarray(20, 20 + jsonLength).toString('utf8'));
  let bin = Buffer.alloc(0);
  const at = 20 + jsonLength;
  if (at + 8 <= raw.length && raw.readUInt32LE(at + 4) === 0x004e4942) {
    bin = raw.subarray(at + 8, at + 8 + raw.readUInt32LE(at));
  }
  return { json, bin };
}

/** Width and height from a PNG or baseline/progressive JPEG header, or null. */
export function imageSize(bytes) {
  if (bytes.length >= 24 && bytes.readUInt32BE(0) === 0x89504e47 && bytes.readUInt32BE(12) === 0x49484452) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const marker = bytes[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const length = bytes.readUInt16BE(i + 2);
      // SOF0..SOF15 carry the frame size; C4 (DHT), C8 (JPG) and CC (DAC) do not.
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      }
      i += 2 + length;
    }
  }
  return null;
}

/** RGBA8 bytes of a picture with its whole mip chain, as a WebGL upload holds it. */
export function gpuBytes(width, height) {
  let w = width, h = height, total = 0;
  for (;;) {
    total += w * h * 4;
    if (w === 1 && h === 1) return total;
    w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
  }
}

/**
 * The draw cost of one GLB. A primitive is one draw call for each figure drawn from it
 * (three.js draws one primitive per mesh object); a skinned vertex is a vertex of a
 * primitive whose node carries a skin, transformed by four joints every frame.
 */
export function levelCost(raw) {
  const { json, bin } = readGlb(raw);
  const accessors = json.accessors ?? [];
  const meshNodes = new Map();
  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    const row = meshNodes.get(node.mesh) ?? { instances: 0, skinned: 0 };
    row.instances++; if (node.skin !== undefined) row.skinned++;
    meshNodes.set(node.mesh, row);
  }
  let triangles = 0, vertices = 0, skinnedVertices = 0, primitives = 0, morphTargets = 0, morphVertices = 0;
  const materials = new Set();
  for (const [index, mesh] of (json.meshes ?? []).entries()) {
    const use = meshNodes.get(index) ?? { instances: 0, skinned: 0 };
    for (const p of mesh.primitives) {
      const count = accessors[p.attributes.POSITION]?.count ?? 0;
      const indexCount = p.indices !== undefined ? accessors[p.indices].count : count;
      const mode = p.mode ?? 4;
      const tris = mode === 4 ? indexCount / 3 : mode === 5 || mode === 6 ? Math.max(0, indexCount - 2) : 0;
      const targets = p.targets?.length ?? 0;
      primitives += use.instances;
      triangles += tris * use.instances;
      vertices += count * use.instances;
      skinnedVertices += count * use.skinned;
      morphTargets += targets * use.instances;
      morphVertices += targets * count * use.instances;
      if (p.material !== undefined && use.instances) materials.add(p.material);
    }
  }
  const pictures = [];
  for (const image of json.images ?? []) {
    if (image.bufferView === undefined) throw new Error('a human GLB picture is not embedded (uri images are not costed)');
    const view = json.bufferViews[image.bufferView];
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const size = imageSize(bytes);
    if (!size) throw new Error(`unreadable picture header (${image.mimeType})`);
    pictures.push({ sha256: sha256(bytes), bytes: bytes.length, ...size, gpu: gpuBytes(size.width, size.height) });
  }
  return {
    file_bytes: raw.length,
    triangles, vertices, skinned_vertices: skinnedVertices, primitives,
    materials: materials.size,
    morph_targets: morphTargets, morph_vertices: morphVertices,
    joints: (json.skins ?? []).reduce((n, s) => n + s.joints.length, 0),
    images: pictures.length,
    texture_bytes: pictures.reduce((n, p) => n + p.bytes, 0),
    texture_gpu_bytes: pictures.reduce((n, p) => n + p.gpu, 0),
    pictures,
  };
}

/** The costs a coarser level must not exceed. File bytes are not one: a smaller file can draw more. */
export const RATCHETED = Object.freeze(['triangles', 'skinned_vertices', 'primitives', 'materials', 'morph_vertices', 'texture_gpu_bytes']);

/** Every place a level costs more than the next finer level of the same asset. */
export function regressions(assets) {
  const out = [];
  for (const [asset, levels] of Object.entries(assets)) {
    const lods = Object.keys(levels).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < lods.length; i++) {
      const finer = levels[lods[i - 1]], coarser = levels[lods[i]];
      for (const metric of RATCHETED) {
        if (coarser[metric] > finer[metric]) {
          out.push({ asset, lod: lods[i], finer_lod: lods[i - 1], metric,
            finer: finer[metric], coarser: coarser[metric], delta: coarser[metric] - finer[metric] });
        }
      }
    }
  }
  return out;
}

/**
 * Hold the measured regressions to the exceptions file. A regression with no exception, or
 * one that grew past its recorded delta, is a failure; an exception whose regression shrank
 * or went away is a note to tighten the file. Each exception must say why, as measured.
 */
export function judge(found, exceptions) {
  const key = (r) => `${r.asset}.lod${r.lod}:${r.metric}`;
  const allowed = new Map();
  const failures = [], notes = [];
  for (const e of exceptions) {
    if (!e.reason || typeof e.reason !== 'string' || e.reason.length < 40) failures.push(`${key(e)}: an exception needs its measured reason`);
    if (!Number.isInteger(e.max_delta) || e.max_delta <= 0) failures.push(`${key(e)}: max_delta must be a positive whole number`);
    if (allowed.has(key(e))) failures.push(`${key(e)}: listed twice`);
    allowed.set(key(e), e);
  }
  const seen = new Set();
  for (const r of found) {
    const e = allowed.get(key(r));
    seen.add(key(r));
    if (!e) failures.push(`${key(r)}: LOD${r.lod} costs more than LOD${r.finer_lod} (${r.coarser} > ${r.finer}, +${r.delta}) and has no measured exception`);
    else if (r.delta > e.max_delta) failures.push(`${key(r)}: grew to +${r.delta}, past the recorded +${e.max_delta}`);
    else if (r.delta < e.max_delta) notes.push(`${key(r)}: now +${r.delta}, below the recorded +${e.max_delta}; tighten the exception`);
  }
  for (const k of allowed.keys()) if (!seen.has(k)) notes.push(`${k}: no longer a regression; remove the exception`);
  return { failures, notes };
}
