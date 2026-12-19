// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * human-looks.js — a person's own complexion and eye colour (T-3491).
 *
 * The owner, 2026-11-07, of the 1812 garrison: *"they all have the same complexion and hair so
 * change all that up"*. Every drawn body shares one skin picture and one iris picture, so until
 * this every man had the same skin and eyes. A person whose row in hm08_variation_persons.json
 * carries `looks` (data/humans/variation/looks/, docs/RESEARCH/people-1812-3491/looks.py) gets
 * his own: the body's skin material is cloned for him and its colour multiplied by his
 * complexion's tint (the picture's pores, mottle and blood kept beneath it), and his irises are
 * drawn in his eyes' colour. His hair colour and cut go to human-hair.js as his style.
 *
 * A clone shares the shader program of the material it was made from (same patch, same cache
 * key), so this adds no program and no texture: a few small material objects a figure, freed
 * with its level (`disposeLooks`). The words are the Register of Enlistments' own (fair, light,
 * dark, ruddy, brown; blue, grey, hazel, brown, dark); the tints are a reconstructed rendering
 * of them (liberty L-1812-garrison-looks-3491), not a measured colour of anyone's skin.
 */
import * as THREE from 'three';

/** Linear multipliers over the shared skin picture (a light European skin), by the register's word. */
export const COMPLEXION_TINT = Object.freeze({
  fair: Object.freeze([1.04, 1.0, 0.97]),
  light: Object.freeze([1.0, 0.95, 0.9]),
  ruddy: Object.freeze([1.03, 0.86, 0.8]),
  dark: Object.freeze([0.84, 0.74, 0.64]),
  brown: Object.freeze([0.76, 0.63, 0.5]),
  // T-3463..T-3467, the town of 1812: the readings' own words for the French, Métis,
  // Potawatomi, Miami and Black people of the post (olive; light brown; a warm medium-to-deep
  // brown; dark brown). Reconstructed renderings as the five above are (liberty
  // L-1812-town-days-3463), with no exaggerated feature: only the colour moves.
  olive: Object.freeze([0.9, 0.79, 0.65]),
  tan: Object.freeze([0.8, 0.65, 0.49]),
  copper: Object.freeze([0.62, 0.46, 0.33]),
  deep_brown: Object.freeze([0.43, 0.3, 0.21]),
});
/** Iris colours, linear, by the register's word for the eyes. */
export const EYE_COLOUR = Object.freeze({
  blue: Object.freeze([0.10, 0.17, 0.30]),
  grey: Object.freeze([0.16, 0.18, 0.19]),
  hazel: Object.freeze([0.16, 0.11, 0.045]),
  brown: Object.freeze([0.075, 0.04, 0.018]),
  dark_brown: Object.freeze([0.03, 0.017, 0.009]),
});

/**
 * Give `root`'s skin and irises `looks`' colours, on clones. Returns the clones (to dispose
 * with the level), or [] where the body has nothing to tint or `looks` names nothing known.
 */
export function dressLooks(root, looks) {
  const tint = COMPLEXION_TINT[looks?.complexion?.drawn];
  const iris = EYE_COLOUR[looks?.eyes?.drawn];
  if (!root || (!tint && !iris)) return [];
  const made = new Map();
  let bindY = null;
  const remake = (m) => {
    if (made.has(m)) return made.get(m);
    let next = null;
    if (tint && /^skin($|__)/.test(m?.name ?? '')) {
      next = m.clone();
      next.color.multiply(new THREE.Color().setRGB(...tint, THREE.LinearSRGBColorSpace));
    } else if (iris && /^eyes__iris$/.test(m?.name ?? '')) {
      next = m.clone();
      // The shared iris picture is one colour; his is drawn flat in his own, under the
      // cornea's dome and highlight (human-skin.js), which is what reads at any distance.
      next.map = null;
      next.color.setRGB(...iris, THREE.LinearSRGBColorSpace);
      next.needsUpdate = true;
    }
    made.set(m, next);
    return next;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => remake(m) ?? m);
    else { const n = remake(o.material); if (n) o.material = n; }
  });
  return [...made.values()].filter(Boolean);
}

/**
 * T-4175 (P6): a band of another colour on one cloth, by height on the body as it was made (its
 * rest pose, feet at 0): a ball player's stockings below the knee of his breeches (`below_m`), the
 * string at their top or his belt (`from_m` .. `to_m`). Drawn in the cloth's own shader (the band's
 * colour in place of the cloth's), so it bends with the leg as the cloth does.
 */
export function bandCloth(material, bands, bindY = null) {
  if (!material || !bands?.length || material.userData.chiBands) return material;
  // The height of a vertex on the body as made, from its own coordinates: `bindY` is the row of the
  // bind-pose matrix that gives it (bindPoseHeight), for a body whose positions are quantized (the
  // web derivatives keep their scale and offset in the skin's inverse bind matrices); without it,
  // the vertex's own height.
  const row = Array.isArray(bindY) && bindY.length === 4 && bindY.every(Number.isFinite) ? bindY : [0, 1, 0, 0];
  const list = bands.map((b) => ({ lo: Number.isFinite(b.from_m) ? b.from_m : -10, hi: Number.isFinite(b.below_m) ? b.below_m : Number.isFinite(b.to_m) ? b.to_m : -10,
    rgb: b.rgb.map((x) => Math.max(0, Math.min(1, Number(x) || 0))) }));
  material.userData.chiBands = list;
  const f = (x) => (Math.round(x * 1e4) / 1e4).toFixed(4);
  const code = list.map((b) => `if (vChiBindY >= ${f(b.lo)} && vChiBindY < ${f(b.hi)}) diffuseColor.rgb = vec3(${b.rgb.map(f).join(', ')});`).join('\n');
  const key = `bands:${list.map((b) => [b.lo, b.hi, ...b.rgb].map(f).join(',')).join(';')}|${row.map((x) => x.toPrecision(7)).join(',')}`;
  const g = (x) => x.toPrecision(9);
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? String(material.customProgramCacheKey()) : '';
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    if (!shader.vertexShader.includes('#include <begin_vertex>') || !shader.fragmentShader.includes('#include <color_fragment>')) return;
    shader.vertexShader = 'varying float vChiBindY;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvChiBindY = ${g(row[0])} * position.x + ${g(row[1])} * position.y + ${g(row[2])} * position.z + ${g(row[3])};`);
    shader.fragmentShader = 'varying float vChiBindY;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${code}`);
  };
  material.customProgramCacheKey = () => `${priorKey}|${key}`;
  material.needsUpdate = true;
  return material;
}

/**
 * T-3506: a person's own dress, on the same dressed body as everyone of their kind. The owner,
 * 2026-11-08, of the 1812 camps: "all the people look identical like all wearing the same
 * clothing and identical hair". `dress` (data/humans/variation/dress_1812_native.json, by way
 * of the persons file) names, by the body's own material names, the colour of each piece of
 * cloth (linear RGB: the dressed bodies are flat colours, so a clone with its colour set is the
 * whole change), and by the body's own mesh names the pieces not worn today (a blanket set
 * aside in the heat, silver left in the lodge). Clones share the program of the material they
 * were made from: no texture, no program. Returns the clones, to dispose with the level.
 */
/**
 * T-4175: the row of the matrix that takes a skinned mesh's own vertex to its height on the body
 * as made (root frame, feet at 0): [x, y, z, 1] coefficients. The skin's first bone as it stands
 * now (a body just built stands as it was bound) times its inverse bind matrix and the mesh's bind
 * matrix; that is the identity's row for a body stored in metres, and the dequantization's for one
 * whose positions are quantized.
 */
export function bindPoseHeight(root, mesh) {
  const bone = mesh?.skeleton?.bones?.[0], inv = mesh?.skeleton?.boneInverses?.[0];
  if (!mesh?.isSkinnedMesh || !bone || !inv) return null;
  root.updateWorldMatrix(true, true);
  const m = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(bone.matrixWorld).multiply(inv).multiply(mesh.bindMatrix);
  const e = m.elements;
  return [e[1], e[5], e[9], e[13]];
}

export function dressCloth(root, dress) {
  const colours = dress?.colours ?? null, hide = dress?.hide ?? [], pieces = dress?.pieces ?? null;
  const bands = Array.isArray(dress?.bands) ? dress.bands.filter((b) => b && typeof b.material === 'string' && Array.isArray(b.rgb)) : [];
  if (!root || (!colours && !hide.length && !pieces && !bands.length)) return [];
  const made = new Map();
  let bindY = null;
  const remake = (m) => {
    if (made.has(m)) return made.get(m);
    const rgb = colours?.[m?.name ?? ''];
    const banded = bands.filter((b) => b.material === m?.name);
    let next = null;
    if (rgb || banded.length) {
      next = m.clone();
      if (rgb) next.color.setRGB(...rgb, THREE.LinearSRGBColorSpace);
      // A body built with a flat picture under its colour (a one-colour cloth) is drawn by the
      // colour alone, as the others are.
      if (next.map && rgb) { next.map = null; next.needsUpdate = true; }
      if (banded.length) bandCloth(next, banded, bindY);
    }
    made.set(m, next);
    return next;
  };
  // A piece's mesh is named `<asset>_<piece>_lod<n>` (or the piece alone).
  const hidden = hide.length ? new RegExp(`(^|_)(${hide.map((h) => h.replace(/[^a-z0-9_]/gi, '')).join('|')})(_lod\\d+)?$`) : null;
  // T-3522: a colour for one piece where pieces share a material (the gown's waist band is cut
  // from the bodice's cloth in the body; hers may be a ribbon of another colour).
  const own = [];
  const pieceOf = pieces ? (name) => Object.keys(pieces).find((k) => new RegExp(`(^|_)${k.replace(/[^a-z0-9_]/gi, '')}(_lod\\d+)?$`).test(name)) : () => null;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (hidden && hidden.test(o.name)) { o.visible = false; return; }
    const piece = pieceOf(o.name);
    if (piece && !Array.isArray(o.material)) {
      const m = o.material.clone();
      m.color.setRGB(...pieces[piece], THREE.LinearSRGBColorSpace);
      if (m.map) { m.map = null; m.needsUpdate = true; }
      o.material = m;
      own.push(m);
      return;
    }
    if (!colours && !bands.length) return;
    bindY = bands.length ? bindPoseHeight(root, o) : null;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => remake(m) ?? m);
    else { const n = remake(o.material); if (n) o.material = n; }
  });
  return [...made.values()].filter(Boolean).concat(own);
}

/**
 * T-3553: a dress for the season the visitor has chosen. A record may carry `seasons`, by the
 * Season setting's names (summer, spring, fall, winter), each a partial dress laid over the
 * record's own: a summer lawn shirtwaist and a straw sailor, a winter velvet and a toque. A
 * season it does not name wears the record as it stands. Returns the record itself where
 * nothing changes, so a figure without seasons is dressed exactly as before.
 */
export const DRESS_SEASON_KEYS = Object.freeze(['colours', 'hide', 'pieces', 'hat', 'finery', 'worn']);
export function dressInSeason(dress, season) {
  const over = dress?.seasons?.[season];
  if (!over || typeof over !== 'object') return dress;
  const out = { ...dress };
  for (const k of DRESS_SEASON_KEYS) if (over[k] !== undefined) out[k] = over[k];
  return out;
}

export function disposeLooks(materials) {
  for (const m of materials ?? []) m.dispose();
}

/** The hair style a person's looks give: his cut, whiskers and colour over `base`'s. */
export function looksHairStyle(looks, base = null) {
  const h = looks?.hair;
  if (!h?.drawn) return null;
  return { ...(base ?? {}), cut: h.cut ?? base?.cut, facial: [...(h.facial ?? []), ...((base?.facial ?? []).filter((f) => /^(brows|lashes)/.test(f)))],
    colour: h.drawn, grade: looks.grade ?? 'reconstructed', basis: looks.basis ?? '' };
}
