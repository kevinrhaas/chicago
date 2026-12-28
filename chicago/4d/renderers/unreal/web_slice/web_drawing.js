/**
 * web_drawing.js: what is the web really drawing (T-3910)?
 *
 * Imported into the page by tile_capture.js, which holds what it reads against the answers: a named
 * building stands only if the web draws it at the scene's day and hour, and every layer carries the
 * triangles that three.js itself counts. Each difference has a reason with a name, or the export stops.
 */
import * as THREE from 'three';
import { paradeGroundOwner, drawsLeaves, standsOpen } from '/renderers/web/js/fort-gates.js';
import { doorPlansOf } from '/renderers/web/js/house-doors.js';

/**
 * How many triangles the web draws of a mesh, told by three.js and not by this file: the mesh is drawn
 * alone, whole and in full view, and the renderer's own counter is read. What the exporter reads of it is
 * held against this (a box of one material is one draw to three.js, though its shape names six groups).
 */
export function triangleCounter(renderer) {
  const probe = new THREE.Scene(); probe.matrixWorldAutoUpdate = false; probe.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false });
  const cam = new THREE.OrthographicCamera(-1e5, 1e5, 1e5, -1e5, -1e5, 1e5), rt = new THREE.WebGLRenderTarget(1, 1), nothing = () => {}; cam.layers.enableAll(); cam.updateMatrixWorld(true);
  return (o, { one = false } = {}) => {
    const kept = new Map(), set = (k, v) => { kept.set(k, Object.hasOwn(o, k) ? [o[k]] : null); o[k] = v; }, { info } = renderer, auto = info.autoReset, was = renderer.getRenderTarget();
    set('children', []); set('visible', true); set('frustumCulled', false); set('castShadow', false); set('onAfterRender', nothing);
    // A mesh may pack itself round the eye as it is drawn: it is counted as it was read. A batch lists its own pieces there.
    set('onBeforeRender', o.isBatchedMesh ? THREE.BatchedMesh.prototype.onBeforeRender : nothing);
    if (o.isBatchedMesh) { set('perObjectFrustumCulled', false); set('sortObjects', false); o._visibilityChanged = true; }
    if (one && o.isInstancedMesh) set('count', 1);
    probe.children = [o]; info.autoReset = true;
    try { renderer.setRenderTarget(rt); renderer.render(probe, cam); return info.render.triangles; } finally {
      renderer.setRenderTarget(was); info.autoReset = auto; probe.children = []; for (const [k, v] of kept) if (v) o[k] = v[0]; else delete o[k]; if (o.isBatchedMesh) o._visibilityChanged = true;
    }
  };
}

/**
 * The register holds every named building of the year; the web may hide one on the scene's day.
 * This is each building with a piece in the web's own draw (switched on, and not shrunk to nothing),
 * with the triangles drawn of it.
 */
export function buildingsDrawn(buildings) {
  const drawn = new Map(), M = new THREE.Matrix4();
  for (const b of buildings?.batches ?? []) {
    let up = b; while (up && up.visible) up = up.parent; if (up) continue;
    (b.userData.batchIndex ?? []).forEach((id, i) => { if (id && b.getVisibleAt(i) && Math.abs(b.getMatrixAt(i, M).determinant()) > 1e-12) drawn.set(id, (drawn.get(id) || 0) + b.getGeometryRangeAt(b.getGeometryIdAt(i)).count / 3); });
  }
  return drawn;
}
/** Why a building has no piece in that draw, for the refusal: never loaded, switched off, or shrunk to nothing. */
export function notDrawnBecause(buildings, id) {
  const M = new THREE.Matrix4(), said = (buildings?.problems ?? []).filter((p) => String(p).includes(id)); let pieces = 0, off = 0, nil = 0, dark = 0;
  for (const b of buildings?.batches ?? []) {
    let up = b; while (up && up.visible) up = up.parent;
    (b.userData.batchIndex ?? []).forEach((o, i) => { if (o !== id) return; pieces++; if (up) dark++; else if (!b.getVisibleAt(i)) off++; else if (Math.abs(b.getMatrixAt(i, M).determinant()) <= 1e-12) nil++; });
  }
  return `${pieces} pieces in the page, ${dark} in a batch that is off, ${off} switched off, ${nil} shrunk to nothing${said.length ? `; the page says: ${said.slice(0, 3).join(' / ')}` : ''}`;
}
/** How many triangles a committed model holds, as its nodes place them. */
export async function modelTriangles(asset) {
  const b = await (await fetch(`/assets/${asset}`)).arrayBuffer(), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, new DataView(b).getUint32(12, true))));
  const own = (j.meshes ?? []).map((m) => m.primitives.reduce((n, p) => n + j.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0));
  return (j.nodes ?? []).reduce((n, q) => n + (q.mesh === undefined ? 0 : own[q.mesh]), 0);
}
/**
 * Why the web draws fewer triangles of a building than its model has, by the web's own rules. `web`: the
 * model's own part would be wrong here, so the building is carried from the web's drawing and not as its model.
 */
export function whyLess(rec) {
  if (drawsLeaves(rec)) return { web: true, why: 'its gates are hung by the fort-gates layer, not shut in the model' };
  if (standsOpen(rec)) return { web: true, why: 'its passage stands open, and is shut in the model' };
  if (paradeGroundOwner(rec)) return { web: true, why: 'its earth is laid as ground by the yards layer' };
  if (doorPlansOf(rec).length) return { web: false, why: 'a door that opens in the web, and stands shut in the model' };
  return null;
}
/** Why the web draws no such building now, from the web's own answers, or null: then the export stops. */
export function whyHidden(id, rec, { day, ruined }) {
  const r = rec.sidecar?.documented_range, from = r?.from, to = r?.to;
  if (paradeGroundOwner(rec)) return 'only its earth is in the model, and the yards layer lays that as ground';
  if (ruined.includes(id)) return "burnt in Saturday night's fire: its ruin stands there";
  if (r?.drawn_only_within && ((from && day < from) || (to && day > to))) return `stands from ${from ?? 'the first'} to ${to ?? 'the last'} only`;
  return null;
}

/** The burnt blocks of 7 October 1871, built by standing the eye there. The web's clock says if they burnt yet. */
export async function burntBlocks({ a, standAt }) {
  const s = a.saturdayFire; if (!s) return null;
  await s.ready(); const zone = (await (await fetch('/data/fire/1871_saturday.json')).json()).zone.local, mid = (c) => zone.reduce((n, p) => n + p[c], 0) / zone.length;
  s.update(0, standAt(mid(0), 5, mid(1))); const st = s.stats;
  if (st.on && !st.built) throw new Error('the web burnt these blocks, but built no ruins');
  return st.on ? st : null;
}

/** The contract test's own shapes (--fixture boxes): a box with one material, three placed ones, and one with a material for each side. 60 triangles. */
export function boxesLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), mat = () => new THREE.MeshStandardMaterial({ name: 'fixture' }), many = new THREE.InstancedMesh(box, mat(), 3), M = new THREE.Matrix4(); group.name = 'fixture-boxes';
  const one = new THREE.Mesh(box, mat()), six = new THREE.Mesh(box, Array.from({ length: 6 }, mat)); one.name = 'one-material'; six.name = 'six-materials'; many.name = 'placed'; one.position.set(e, y + 1, -n); six.position.set(e + 2, y + 1, -n);
  for (let i = 0; i < 3; i++) many.setMatrixAt(i, M.makeTranslation(e + 4 + 2 * i, y + 1, -n)); group.add(one, six, many); return group;
}

/**
 * The contract test's short pieces (--fixture steps): eight boxes 110 m apart, each empty until the eye is within 40 m of
 * it, as the railways' stretches are. A walk in steps of 100 m passes some of them by. 120 triangles with the two end posts.
 */
export function stepsLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(4, 1, 4), M = new THREE.Matrix4(), pieces = []; group.name = 'fixture-steps';
  const mat = new THREE.MeshStandardMaterial({ name: 'fixture' }), post = (x, k) => { const o = new THREE.Mesh(box, mat); o.name = `step-post-${k}`; o.position.set(x, y + 1, -n); group.add(o); };
  post(e, 0); post(e + 900, 1);
  for (let i = 0; i < 8; i++) { const o = new THREE.InstancedMesh(box, mat, 1), x = e + 63 + 110 * i; o.name = `step-piece-${i}`; o.setMatrixAt(0, M.makeTranslation(x, y + 1, -n)); o.count = 0; o.visible = false; o.frustumCulled = false; group.add(o); pieces.push([o, x]); }
  group.userData.steps = (eye) => { for (const [o, x] of pieces) { const d = Math.hypot(eye.position.x - x, eye.position.z + n); if (d < 90) o.count = 1; o.visible = d < 40; } };
  return group;
}

/** The contract test's plank walk (--fixture walk): 200 pieces whose picture is laid 4,000 repeats from nought. 400 triangles. */
export function walkLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(), g = new THREE.PlaneGeometry(100, 2, 200, 1), uv = g.attributes.uv; group.name = 'fixture-walk'; g.rotateX(-Math.PI / 2);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 4000 + uv.getX(i) * 100, 900 + uv.getY(i) * 2);
  const c = document.createElement('canvas'); c.width = c.height = 8; const q = c.getContext('2d'); q.fillStyle = '#987'; q.fillRect(0, 0, 8, 8); q.fillStyle = '#432'; q.fillRect(0, 0, 1, 8);
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'fixture-planks', map })); o.position.set(e, y + 1, -n); group.add(o); return group;
}

/** The contract test's heap (--fixture levels): a near shape within 60 m of the eye and a far one beyond, looked at from 120 m up as 1871's town is. 80 triangles near, 20 far. */
export function levelsLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(), lod = new THREE.LOD(), mat = new THREE.MeshStandardMaterial({ name: 'fixture' }); group.name = 'fixture-levels';
  [[1, 0, 'near'], [0, 60, 'far']].forEach(([detail, d, name]) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(2, detail), mat); o.name = `heap-${name}`; lod.addLevel(o, d); });
  lod.position.set(e, y + 1, -n); group.add(lod); group.userData.up = 120; group.userData.steps = (eye) => { group.updateMatrixWorld(true); lod.update(eye); }; return group;
}

/** The contract test's two colours (--fixture colours): one grey as the web keeps it in sRGB (124) and as linear light (51 of 255). Both are 124 in a glTF. 4 triangles. */
export function coloursLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(); group.name = 'fixture-colours';
  [['srgb', 124, THREE.SRGBColorSpace], ['linear', 51, THREE.NoColorSpace]].forEach(([name, v, space], i) => {
    const map = new THREE.DataTexture(new Uint8Array(64).map((_, k) => (k % 4 === 3 ? 255 : v)), 4, 4); map.colorSpace = space; map.needsUpdate = true;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ name: `fixture-${name}`, map })); o.position.set(e + 3 * i, y + 1, -n); group.add(o);
  }); return group;
}

/** The contract test's strip on the ground (`--fixture edges`): four panels in a row, and the web lets it run out over the first and the last. 8 triangles, 4 of them faded. */
export function edgesLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(); group.name = 'fixture-edges';
  const g = new THREE.PlaneGeometry(4, 2, 4, 1).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Uint8Array(p.count * 4).fill(255); for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) > 1.9) col[i * 4 + 3] = 0;
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  const o = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'fixture-strip', vertexColors: true, transparent: true })); o.position.set(e, y + 1, -n); group.add(o); return group;
}

/** The contract test's stand-in houses (`--fixture houses`): two boxes of 8 and 20 m whose roof band is folded into the wall head, and a shader steps it out by the height, as context.js does. 26 triangles each. */
export function housesLayer({ local_e: e, local_n: n }, y) {
  const group = new THREE.Group(); group.name = 'fixture-houses'; const p = [], corn = [], wall = [], C = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
  const quad = (q, w) => { for (const i of [0, 1, 2, 0, 2, 3]) { const [[x, z], h, out, down] = q[i]; p.push(x, h, z); corn.push(Math.sign(x), Math.sign(z), out, down); wall.push(w); } };
  C.forEach((a, i) => { const b = C[(i + 1) % 4]; quad([[a, 0, 0, 0], [b, 0, 0, 0], [b, 1, 0, 0], [a, 1, 0, 0]], 1); quad([[a, 1, 0, 1], [b, 1, 0, 1], [b, 1, 1, 1], [a, 1, 1, 1]], 0); quad([[a, 1, 1, 1], [b, 1, 1, 1], [b, 1, 1, 0], [a, 1, 1, 0]], 0); });
  quad(C.map((c) => [c, 1, 1, 0]), 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCorn', new THREE.Float32BufferAttribute(corn, 4)); g.setAttribute('aFacade', new THREE.Float32BufferAttribute(wall, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(p.length).fill(1), 3)); g.computeVertexNormals();
  g.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array([1, 3, 0.1, 7.6, 5, 0, 0, 0]), 4));
  const m = new THREE.MeshStandardMaterial({ name: 'fixture-house', vertexColors: true }); m.onBeforeCompile = (s) => { s.vertexShader = 'attribute vec4 aCorn;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); transformed.xz += aCorn.xy * aCorn.z * .05 * size.y / size.xz; transformed.y -= aCorn.w * .1;`); };
  const o = new THREE.InstancedMesh(g, m, 2); o.name = 'context:flat'; o.userData.buildingCount = 2; [8, 20].forEach((h, i) => o.setMatrixAt(i, new THREE.Matrix4().makeScale(10, h, 6).setPosition(e + 30 * i, y, -n))); group.add(o); return group;
}
