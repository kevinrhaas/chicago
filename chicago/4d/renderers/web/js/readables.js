/**
 * readables.js — documents a visitor can read where they lie in the town (T-4033).
 *
 * The ticket: "In each year, place a first set of readable documents where they belong ... drawn
 * only from existing cited source records. Looking at one and pressing the use key, or tapping
 * it, opens a reader card." data/readables/<scene>.json (tools/readables.py) lists each one: its
 * title, its source and citation, the excerpt we hold word for word, and where it lies: a sheet
 * posted on a wall beside a door (`wall`, in the structure's own frame), a sheet on a board on a
 * post (`board`) or a paper on a front walk (`flat`), with the spot derived by the tool. Where it
 * lies is ours (liberty L-readables-4033).
 *
 * WHAT IS DRAWN. Each sheet is one quad of paper carrying the document's printed heading and grey
 * bars for its lines: the lines are never written, so the town shows no word the record does not
 * hold. The headings are lettered into ONE canvas atlas, and every sheet in the scene is ONE mesh
 * with ONE material; the boards and posts are a second mesh. A scene draws two draws of a few
 * dozen triangles, and the atlas is 1024 px square (512 on a phone).
 *
 * HOW IT IS READ. Each document is an ordinary Interact thing (interact.js: kind 'readable', one
 * action, Read), so the Nearby menu lists it, the Interact key names it and a use-outline finds
 * its `object`; `pickAt` answers a tap or the crosshair the way every other layer does. Reading
 * it opens readable-card.js. Nothing here knows the DOM beyond the canvas it letters.
 */
import * as THREE from 'three';

/** How near a visitor on foot must stand to read one (metres). */
export const REACH_M = 4;
/** A sheet farther than this is not picked by a tap (metres): too far to read. */
export const PICK_M = 25;
const PAPER = { newspaper: '#e6dcc3', notice: '#eee5cd', statute: '#e9dfc4', advert: '#ebe1c8' };
const INK = '#2b2418';
const BAR = 'rgba(43, 36, 24, 0.34)';
const WOOD = 0x5f4a33;
const SERIF = "Georgia, 'Times New Roman', Times, serif";

/** A compass bearing (degrees clockwise from north) as a world direction: east +x, north −z. */
export function bearingVector(deg) {
  const r = (Number(deg) || 0) * Math.PI / 180;
  return [Math.sin(r), 0, -Math.cos(r)];
}

/**
 * Where each readable's sheet goes in the atlas: a grid of equal cells, the sheet fitted to its
 * own aspect inside its cell. Returns [{ x, y, w, h }] in pixels, and the UV rectangle of each.
 */
export function atlasCells(sizes, side) {
  const n = Math.max(1, sizes.length);
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const cw = Math.floor(side / cols), ch = Math.floor(side / rows);
  return sizes.map(([w, h], i) => {
    const pad = 4;
    const k = Math.min((cw - 2 * pad) / w, (ch - 2 * pad) / h);
    const pw = Math.floor(w * k), ph = Math.floor(h * k);
    const x = (i % cols) * cw + Math.floor((cw - pw) / 2);
    const y = Math.floor(i / cols) * ch + Math.floor((ch - ph) / 2);
    return { x, y, w: pw, h: ph, uv: [x / side, 1 - (y + ph) / side, (x + pw) / side, 1 - y / side] };
  });
}

/** Letter one sheet: its paper, its printed heading, and bars where its lines are. */
function paintSheet(ctx, cell, r) {
  const { x, y, w, h } = cell;
  const style = r.print?.style ?? r.kind;
  ctx.fillStyle = PAPER[r.kind] ?? PAPER.newspaper;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(70, 55, 30, 0.35)';
  ctx.lineWidth = Math.max(1, w / 160);
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const m = Math.round(w * 0.06);
  const inner = w - 2 * m;
  let at = y + m;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const line of r.print?.head ?? []) {
    // The heading as printed, as large as fits the sheet's width.
    let px = Math.round(h * (style === 'newspaper' ? 0.085 : 0.07));
    ctx.font = `bold ${px}px ${SERIF}`;
    const wide = ctx.measureText(line).width;
    if (wide > inner) { px = Math.max(6, Math.floor(px * inner / wide)); ctx.font = `bold ${px}px ${SERIF}`; }
    // A long heading (an Act's title) wraps to two lines rather than shrinking past reading.
    if (px < h * 0.035 && line.includes(' ')) {
      px = Math.round(h * 0.045);
      ctx.font = `bold ${px}px ${SERIF}`;
      const words = line.split(' ');
      let row = '';
      for (const word of words) {
        const next = row ? `${row} ${word}` : word;
        if (ctx.measureText(next).width > inner && row) { ctx.fillText(row, x + w / 2, at); at += px * 1.2; row = word; } else row = next;
      }
      if (row) { ctx.fillText(row, x + w / 2, at); at += px * 1.2; }
    } else {
      ctx.fillText(line, x + w / 2, at);
      at += px * 1.25;
    }
  }
  if (style === 'newspaper') {
    // The rules under a masthead, then the page's columns.
    ctx.fillRect(x + m, at, inner, Math.max(1, h / 300));
    at += h * 0.012;
    ctx.fillRect(x + m, at, inner, Math.max(1, h / 300));
    at += h * 0.025;
  } else at += h * 0.02;
  const cols = style === 'newspaper' ? 4 : 1;
  const gap = Math.round(inner * 0.03);
  const colW = (inner - gap * (cols - 1)) / cols;
  const lineH = Math.max(2, h * 0.022);
  ctx.fillStyle = BAR;
  for (let c = 0; c < cols; c++) {
    const cx = x + m + c * (colW + gap);
    let seed = (c + 1) * 7 + (r.id?.length ?? 0);
    for (let ly = at; ly < y + h - m - lineH; ly += lineH * 1.7) {
      seed = (seed * 9301 + 49297) % 233280;
      const short = seed / 233280 < 0.12;
      const lw = short ? colW * (0.35 + 0.4 * (seed % 97) / 97) : colW;
      const lx = cols === 1 && style !== 'statute' ? cx + (colW - lw) / 2 : cx;
      ctx.fillRect(lx, ly, lw, lineH * 0.8);
    }
  }
}

/** A quad's six corners (two triangles), centred on `c`, spanning `right` and `up`. */
function quad(c, right, up, w, h, uv, out) {
  const [u0, v0, u1, v1] = uv;
  const p = (a, b) => [c.x + right.x * a * w / 2 + up.x * b * h / 2, c.y + right.y * a * w / 2 + up.y * b * h / 2,
    c.z + right.z * a * w / 2 + up.z * b * h / 2];
  const corners = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, -1, u0, v0], [1, 1, u1, v1], [-1, 1, u0, v1]];
  for (const [a, b, s, t] of corners) { out.positions.push(...p(a, b)); out.uvs.push(s, t); }
}

/** A box's 36 corners (no UVs needed: the wood is one colour). */
function box(c, right, up, out_, w, h, d, out) {
  const p = (a, b, k) => [c.x + right.x * a * w / 2 + up.x * b * h / 2 + out_.x * k * d / 2,
    c.y + right.y * a * w / 2 + up.y * b * h / 2 + out_.y * k * d / 2,
    c.z + right.z * a * w / 2 + up.z * b * h / 2 + out_.z * k * d / 2];
  const faces = [
    [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]],
    [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
  ];
  for (const f of faces) for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p(...f[i]));
}

/**
 * Where each sheet stands in the world: its centre, which way its face looks, and its own right
 * and up as a reader facing it sees them (right = the reader's right: face × up, turned). A wall sheet goes through the structure's own placement
 * (buildings.js matrixOf), so it lies on the wall the model draws; a board or a paper on the ground
 * stands on the ground under its derived spot.
 *
 * @param {object} r a readable record
 * @param {{ matrixOf?: (id: string) => THREE.Matrix4|null }} buildings
 * @param {(e: number, n: number) => number} groundAt
 */
export function sheetFrame(r, buildings, groundAt) {
  const place = r.place ?? {};
  const [w, h] = place.size ?? [0.4, 0.55];
  const [e, n] = r.at_enu ?? [0, 0];
  const face = new THREE.Vector3(...bearingVector(r.facing_deg));
  const ground = Number(groundAt?.(e, n)) || 0;
  if (place.mount === 'wall') {
    const m = buildings?.matrixOf?.(place.structure) ?? null;
    let c;
    if (m && Array.isArray(r.at)) {
      c = new THREE.Vector3(...r.at).applyMatrix4(m);
      const nm = new THREE.Matrix3().getNormalMatrix(m);
      if (Array.isArray(r.normal)) face.set(...r.normal).applyMatrix3(nm).setY(0).normalize();
    } else c = new THREE.Vector3(e, ground + (Number(place.z) || 1.5), -n);
    c.addScaledVector(face, 0.012);
    const right = new THREE.Vector3(face.z, 0, -face.x);
    return { kind: 'wall', centre: c, face, right, up: new THREE.Vector3(0, 1, 0), w, h, ground };
  }
  if (place.mount === 'board') {
    const c = new THREE.Vector3(e, ground + 1.45, -n);
    const right = new THREE.Vector3(face.z, 0, -face.x);
    return { kind: 'board', centre: c.clone().addScaledVector(face, 0.03), board: c, face, right, up: new THREE.Vector3(0, 1, 0), w, h, ground };
  }
  // On the ground: the paper lies face up, its head toward the house, so a visitor coming up the
  // walk from the street reads it the right way round.
  const c = new THREE.Vector3(e, ground + 0.025, -n);
  const up = face.clone().multiplyScalar(-1);
  const right = new THREE.Vector3(face.z, 0, -face.x);
  return { kind: 'flat', centre: c, face: new THREE.Vector3(0, 1, 0), right, up, w, h, ground };
}

async function getJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

/**
 * @param {object} o
 * @param {URL|string|null} o.dataBase   data/ root; null draws nothing
 * @param {string} o.sceneId
 * @param {object} [o.buildings]         buildings.js (`matrixOf`)
 * @param {(e: number, n: number) => number} [o.groundAt]
 * @param {(r: object, how: {by: string}) => void} [o.read]  open the reader card
 * @param {boolean} [o.lowSpec]          a phone: half the atlas
 * @param {string[]} [o.problems]
 * @param {object} [o.doc]               the list already in hand (tests)
 * @param {Document} [o.document]
 */
export async function createReadables({ dataBase = null, sceneId = '', buildings = null, groundAt = null, read = () => {},
  lowSpec = false, problems = [], doc = null, document: dom = globalThis.document, gone = () => {} } = {}) {
  const group = new THREE.Group();
  group.name = 'readables';
  const census = { readables: 0, draws: 0, triangles: 0, atlas: 0 };
  const out = { group, census, doc: null, things: [], list: [], pickAt: () => null, byId: new Map(), burn: () => 0, dispose: () => {} };
  if (!dataBase && !doc) return out;
  try {
    doc = doc ?? await getJSON(new URL(`readables/${encodeURIComponent(sceneId)}.json`, dataBase));
  } catch (err) {
    problems.push(`readables not loaded — ${err.message}`);
    return out;
  }
  const list = (doc?.readables ?? []).filter((r) => r && r.id && r.place);
  if (!list.length) return out;
  out.doc = doc;
  out.list = list;
  const side = lowSpec ? 512 : 1024;
  const canvas = dom?.createElement?.('canvas');
  const ctx = canvas?.getContext?.('2d');
  const cells = atlasCells(list.map((r) => r.place.size ?? [0.4, 0.55]), side);
  if (ctx) {
    canvas.width = side; canvas.height = side;
    ctx.fillStyle = '#d8cdb2';
    ctx.fillRect(0, 0, side, side);
    list.forEach((r, i) => paintSheet(ctx, cells[i], r));
  }
  const paper = { positions: [], uvs: [] };
  const wood = [];
  const frames = [];
  const woodOf = [];   // each sheet's board and post: [first, end) floats in `wood`
  list.forEach((r, i) => {
    const f = sheetFrame(r, buildings, groundAt);
    frames.push(f);
    quad(f.centre, f.right, f.up, f.w, f.h, cells[i].uv, paper);
    woodOf.push([wood.length, wood.length]);
    if (f.kind === 'board') {
      // A plain board on a post, a hand wider than the sheet; the post set behind it.
      const back = f.face.clone().multiplyScalar(-1);
      box(f.board.clone().addScaledVector(back, 0.0), f.right, f.up, f.face, f.w + 0.12, f.h + 0.12, 0.035, wood);
      const postH = f.board.y - f.ground + f.h / 2 + 0.06;
      const postC = new THREE.Vector3(f.board.x, f.ground + postH / 2, f.board.z).addScaledVector(back, 0.06);
      box(postC, f.right, f.up, f.face, 0.09, postH, 0.09, wood);
    }
    woodOf[i][1] = wood.length;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(paper.positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(paper.uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(paper.positions.length).fill(1), 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const texture = canvas && ctx ? new THREE.CanvasTexture(canvas) : null;
  if (texture) { texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; }
  const material = new THREE.MeshStandardMaterial({ map: texture, color: texture ? 0xffffff : 0xe6dcc3, vertexColors: true,
    roughness: 0.92, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.name = 'readable_paper';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'readables';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  group.add(mesh);
  census.draws = 1;
  census.triangles = paper.positions.length / 9;
  census.atlas = texture ? side : 0;
  let woodMesh = null;
  if (wood.length) {
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wood, 3));
    wg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(wood.length).fill(1), 3));
    wg.computeVertexNormals();
    wg.computeBoundingSphere();
    woodMesh = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: WOOD, vertexColors: true, roughness: 0.95, metalness: 0 }));
    woodMesh.name = 'readable-boards';
    woodMesh.castShadow = true;
    woodMesh.receiveShadow = true;
    group.add(woodMesh);
    census.draws++;
    census.triangles += wood.length / 9;
  }
  census.readables = list.length;

  // Each sheet is an Interact thing: the Nearby menu, the Interact key and a use-outline find it.
  list.forEach((r, i) => {
    const f = frames[i];
    // A visitor reads it standing a step in front of it, on its side of the wall.
    const stand = f.kind === 'flat' ? f.centre.clone() : f.centre.clone().addScaledVector(f.face, 1.0);
    const thing = {
      id: `readable:${r.id}`, name: r.title, kind: 'readable', readable: r,
      states: ['shown'], state: 'shown',
      at: [stand.x, -stand.z], reach: REACH_M,
      object: mesh, sheet: { centre: f.centre.clone(), w: f.w, h: f.h, index: i },
      actions: { shown: [{ id: 'read', label: 'Read', iconName: 'story', said: '',
        steps: [{ label: 'Read', seconds: 0, run: (t) => { if (t === 0) read(r, { by: 'hand' }); } }] }] },
    };
    out.things.push(thing);
    out.byId.set(r.id, r);
  });

  // T-4172 (L14, left by T-4033): a sheet on a building the 1871 fire burns goes with it. The
  // paper browns and blackens as the building catches and is gone within its first minutes; a
  // board and its post char with the building and are gone once it has burnt out. A gone sheet
  // is no longer read (`gone(thing, true)` takes it out of Interact; the fire put back, `false`
  // returns it). `burn(stateAt)` is handed city-fire's stateAt (main.js api.fire) whenever the
  // fire time moves; outside the burnt district, or before the fire, nothing changes.
  const paperPos = geometry.getAttribute('position'), paperCol = geometry.getAttribute('color');
  const paperAt = Float32Array.from(paperPos.array);
  const woodPos = woodMesh?.geometry.getAttribute('position') ?? null, woodCol = woodMesh?.geometry.getAttribute('color') ?? null;
  const woodAt = woodPos ? Float32Array.from(woodPos.array) : null;
  const burnt = new Array(list.length).fill(0);
  census.burnt = 0;
  /** Lay floats [a, b) of `pos` back from `at`, or fold them onto their first corner (gone); tint `col`. */
  const paint = (pos, col, at, a, b, isGone, k) => {
    for (let j = a; j < b; j += 3) {
      pos.array[j] = isGone ? at[a] : at[j]; pos.array[j + 1] = isGone ? at[a + 1] : at[j + 1]; pos.array[j + 2] = isGone ? at[a + 2] : at[j + 2];
      col.array[j] = k[0]; col.array[j + 1] = k[1]; col.array[j + 2] = k[2];
    }
  };
  out.burn = (stateAt) => {
    if (typeof stateAt !== 'function') return 0;
    let changed = false, n = 0;
    frames.forEach((f, i) => {
      let st = null;
      try { st = stateAt(f.centre.x, -f.centre.z); } catch { st = null; }
      const phase = st?.phase ?? 'none';
      const ch = phase === 'burnt' ? 1 : phase === 'burning' ? Math.max(0, Math.min(1, Number(st.char) || Number(st.heat) || 0)) : 0;
      // paper: 0 whole, (0, 1) browning, 1 gone; the board: char 0..1, 2 gone
      const paperState = phase === 'burnt' || ch >= 0.3 ? 1 : ch > 0 ? 0.5 : 0;
      const key = phase === 'burnt' ? 3 : Math.round(ch * 20) / 20 + paperState;
      if (burnt[i] === key) { if (paperState === 1) n++; return; }
      burnt[i] = key;
      changed = true;
      const pk = Math.max(0.05, 1 - ch / 0.3 * 0.9);
      paint(paperPos, paperCol, paperAt, i * 18, i * 18 + 18, paperState === 1, [pk, pk * 0.92, pk * 0.8]);
      if (woodPos) {
        const [a, b] = woodOf[i];
        const wk = 1 - 0.88 * ch;
        if (b > a) paint(woodPos, woodCol, woodAt, a, b, phase === 'burnt', [wk, wk, wk]);
      }
      if (paperState === 1) n++;
      try { gone(out.things[i], paperState === 1); } catch { /* the caller's */ }
    });
    if (changed) {
      paperPos.needsUpdate = true; paperCol.needsUpdate = true;
      if (woodPos) { woodPos.needsUpdate = true; woodCol.needsUpdate = true; }
    }
    census.burnt = n;
    return n;
  };

  const ray = new THREE.Raycaster();
  ray.far = PICK_M;
  out.pickAt = (ndc, camera) => {
    if (!camera) return null;
    ray.setFromCamera(ndc ?? new THREE.Vector2(0, 0), camera);
    const hits = ray.intersectObject(mesh, false);
    const h = hits[0];
    if (!h) return null;
    const i = Math.floor(h.faceIndex / 2), r = list[i];
    if (!r || burnt[i] === 3 || burnt[i] >= 1) return null;
    return { id: `readable:${r.id}`, readable: r, distance: h.distance, label: r.title };
  };
  out.dispose = () => {
    geometry.dispose(); material.dispose(); texture?.dispose();
    if (woodMesh) { woodMesh.geometry.dispose(); woodMesh.material.dispose(); }
  };
  return out;
}
