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

/**
 * T-4175 (round two): the bind-pose rows of a skinned mesh, [x, y, z] each as [a, b, c, d]
 * coefficients of the mesh's own vertex: the body as made, root frame, feet at 0, facing +z.
 * bindPoseHeight is the middle row.
 */
export function bindPoseRows(root, mesh) {
  const bone = mesh?.skeleton?.bones?.[0], inv = mesh?.skeleton?.boneInverses?.[0];
  if (!mesh?.isSkinnedMesh || !bone || !inv) return null;
  root.updateWorldMatrix(true, true);
  const m = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(bone.matrixWorld).multiply(inv).multiply(mesh.bindMatrix);
  const e = m.elements;
  return [[e[0], e[4], e[8], e[12]], [e[1], e[5], e[9], e[13]], [e[2], e[6], e[10], e[14]]];
}

/** The club lettering's face: UnifrakturMaguntia (SIL OFL 1.1; renderers/web/fonts/LICENSE.md),
 *  a subset of the letters the clubs wore, under a family name of its own. */
const LETTER_FACE = Object.freeze({ family: 'Chicago Ball Lettering', file: 'ball-unifraktur-maguntia-400.woff2' });
const LETTER_FALLBACK = '"Old English Text MT", "UnifrakturMaguntia", serif';
let letterFace = null;
const letterSheets = new Map();
function loadLetterFace() {
  if (letterFace) return letterFace;
  if (typeof document === 'undefined' || typeof FontFace !== 'function' || !document.fonts) {
    letterFace = Promise.resolve(false);
    return letterFace;
  }
  const face = new FontFace(LETTER_FACE.family, `url(${new URL(`../fonts/${LETTER_FACE.file}`, import.meta.url)})`);
  letterFace = face.load().then((f) => { document.fonts.add(f); return true; }, () => false);
  return letterFace;
}

/** Paint one club's lettering, white on clear, into its canvas: across the sheet, or arched
 *  (`arc`, the radians the word spans on its circle) as a word worked round the breast. */
function paintLetters(canvas, spec, face) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const family = face ? `"${LETTER_FACE.family}"` : LETTER_FALLBACK;
  const arc = Number(spec.arc) || 0;
  if (spec.shield) {
    // A small monogram on a shield (Cleveland's, after the club's photographs): the shield's
    // outline worked round the letters, flat across the top and drawn to a point below.
    const lw = Math.max(2, W * 0.07), x0 = lw, x1 = W - lw, y0 = lw, y1 = H - lw, mid = W / 2;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + (y1 - y0) * 0.5);
    ctx.quadraticCurveTo(x1, y0 + (y1 - y0) * 0.86, mid, y1);
    ctx.quadraticCurveTo(x0, y0 + (y1 - y0) * 0.86, x0, y0 + (y1 - y0) * 0.5);
    ctx.closePath();
    ctx.stroke();
    let sp = H * 0.4;
    ctx.font = `${sp}px ${family}`;
    const sw = ctx.measureText(spec.text).width;
    if (sw > W * 0.7) { sp *= (W * 0.7) / sw; ctx.font = `${sp}px ${family}`; }
    ctx.fillText(spec.text, mid, H * 0.44 + sp * 0.34);
    return;
  }
  let px = H * (arc ? 0.62 : 0.86);
  ctx.font = `${px}px ${family}`;
  const wide = ctx.measureText(spec.text).width;
  if (!arc) {
    if (wide > W * 0.96) { px *= (W * 0.96) / wide; ctx.font = `${px}px ${family}`; }
    ctx.fillText(spec.text, W / 2, H * 0.5 + px * 0.34);
    return;
  }
  // Arched: the word's middle at the top of a circle whose arc of `arc` radians spans the sheet.
  const chord = W * 0.92, R = chord / 2 / Math.sin(arc / 2);
  const scale = Math.min(1, (R * arc) / wide);
  px *= scale; ctx.font = `${px}px ${family}`;
  const widths = [...spec.text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0);
  const cy = px * 1.02 + R;
  let at = -total / 2;
  [...spec.text].forEach((ch, i) => {
    const mid = at + widths[i] / 2;
    at += widths[i];
    const a = mid / R;
    ctx.save();
    ctx.translate(W / 2 + R * Math.sin(a), cy - R * Math.cos(a));
    ctx.rotate(a);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
}

/** One shared sheet per lettering (a club's), painted once its face is in. */
function letterSheet(spec, key) {
  if (letterSheets.has(key)) return letterSheets.get(key);
  const W = 512, H = Math.max(64, Math.min(512, Math.round(W * (spec.y_m[1] - spec.y_m[0]) / (spec.x_m[1] - spec.x_m[0]))));
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  letterSheets.set(key, tex);
  loadLetterFace().then((face) => { paintLetters(canvas, spec, face); tex.needsUpdate = true; });
  return tex;
}

/**
 * T-4175 (round two): a club's lettering worked on the breast of its shirt (the owner,
 * 2026-12-18: "the uniforms have no lettering"). `letters` are { text, rgb, arc, x_m, y_m }:
 * the word's box on the body as made (bindPoseRows; metres, +z the front), its colour (linear
 * RGB), and how far it arches. Drawn in the cloth's own shader on the front of the body only, so
 * it moves with the chest as the cloth does. Without a page (node) the cloth is left plain.
 */
export function letterCloth(material, letters, rows = null) {
  if (!material || !letters?.length || material.userData.chiLetters || typeof document === 'undefined') return material;
  const R = Array.isArray(rows) && rows.length === 3 && rows.every((r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite))
    ? rows : [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]];
  const f = (x) => (Math.round(x * 1e4) / 1e4).toFixed(4);
  const list = letters.filter((l) => l && typeof l.text === 'string' && l.text && Array.isArray(l.rgb)
    && Array.isArray(l.x_m) && Array.isArray(l.y_m)).slice(0, 2);
  if (!list.length) return material;
  const sheets = list.map((l) => letterSheet(l, `${l.text}|${l.arc ?? 0}|${l.shield ? 's' : ''}|${l.x_m.map(f)}|${l.y_m.map(f)}`));
  material.userData.chiLetters = list;
  const g = (x) => x.toPrecision(9);
  const row = (r) => `${g(r[0])} * position.x + ${g(r[1])} * position.y + ${g(r[2])} * position.z + ${g(r[3])}`;
  const code = list.map((l, i) => {
    const [x0, x1] = l.x_m, [y0, y1] = l.y_m;
    return `{ vec2 uv = vec2((vChiBind.x - ${f(x0)}) / ${f(x1 - x0)}, (vChiBind.y - ${f(y0)}) / ${f(y1 - y0)});
  if (vChiBind.z > 0.03 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
    float a = texture2D(chiLetters${i}, uv).a;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${l.rgb.map((x) => f(Math.max(0, Math.min(1, Number(x) || 0)))).join(', ')}), a);
  } }`;
  }).join('\n');
  const key = `letters:${list.map((l) => [l.text, l.arc ?? 0, ...l.x_m, ...l.y_m, ...l.rgb].join(',')).join(';')}|${R.flat().map((x) => x.toPrecision(7)).join(',')}`;
  const prior = material.onBeforeCompile;
  const priorKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey') ? String(material.customProgramCacheKey()) : '';
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prior === 'function') prior(shader, renderer);
    if (!shader.vertexShader.includes('#include <begin_vertex>') || !shader.fragmentShader.includes('#include <color_fragment>')) return;
    sheets.forEach((t, i) => { shader.uniforms[`chiLetters${i}`] = { value: t }; });
    shader.vertexShader = 'varying vec3 vChiBind;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>\nvChiBind = vec3(${row(R[0])}, ${row(R[1])}, ${row(R[2])});`);
    shader.fragmentShader = `varying vec3 vChiBind;\n${sheets.map((_, i) => `uniform sampler2D chiLetters${i};`).join('\n')}\n`
      + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${code}`);
  };
  material.customProgramCacheKey = () => `${priorKey}|${key}`;
  material.needsUpdate = true;
  return material;
}

export function dressCloth(root, dress) {
  const colours = dress?.colours ?? null, hide = dress?.hide ?? [], pieces = dress?.pieces ?? null;
  const bands = Array.isArray(dress?.bands) ? dress.bands.filter((b) => b && typeof b.material === 'string' && Array.isArray(b.rgb)) : [];
  // T-4175 (round two): a club's lettering on the breast, on each cloth it names.
  const letters = Array.isArray(dress?.letters) ? dress.letters.filter((l) => l && Array.isArray(l.materials) && typeof l.text === 'string') : [];
  if (!root || (!colours && !hide.length && !pieces && !bands.length && !letters.length)) return [];
  const made = new Map();
  let bindY = null, rows = null;
  const remake = (m) => {
    if (made.has(m)) return made.get(m);
    const rgb = colours?.[m?.name ?? ''];
    const banded = bands.filter((b) => b.material === m?.name);
    const lettered = letters.filter((l) => l.materials.includes(m?.name));
    let next = null;
    if (rgb || banded.length || lettered.length) {
      next = m.clone();
      if (rgb) next.color.setRGB(...rgb, THREE.LinearSRGBColorSpace);
      // A body built with a flat picture under its colour (a one-colour cloth) is drawn by the
      // colour alone, as the others are.
      if (next.map && rgb) { next.map = null; next.needsUpdate = true; }
      if (banded.length) bandCloth(next, banded, bindY);
      if (lettered.length) letterCloth(next, lettered, rows);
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
    if (!colours && !bands.length && !letters.length) return;
    bindY = bands.length ? bindPoseHeight(root, o) : null;
    rows = letters.length ? bindPoseRows(root, o) : null;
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
export const DRESS_SEASON_KEYS = Object.freeze(['colours', 'hide', 'pieces', 'hat', 'finery', 'worn', 'facing']);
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
    colour: h.drawn, grade: looks.grade ?? 'reconstructed', basis: looks.basis ?? '',
    // T-4633: whiskers the record asks to keep over a stand-in photograph's shaven face.
    ...(h.keep_facial === true && h.facial?.length ? { keep_facial: true } : {}) };
}
