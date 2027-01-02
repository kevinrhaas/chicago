/**
 * tile_capture_1893.js: what the finishes of the 1893 fair read at a corner, where web_fair93.py looks for it (T-4450, T-4621, T-4675).
 *
 * A photographed piece (fair-photo-1893.js) has its family in the colour's fourth number (tile_capture_fairs.js). Here are added its
 * windows, which fair-openings-1893.js marks at their corners, and which way the piece is turned: the web lays boards and bricks in
 * the piece's own axes, and a tile's shapes are written out in the town's. Every corner brings the way its face looks in those own axes: an
 * imported normal has eight bits, and worked out from the picture it trembles, which three hundred metres from the middle of the fair is a hand's breadth of a joint. A coat (fair-materials-1893.js) asks where the piece's
 * own middle is, how large its picture of openings is, and which faces of the Peristyle and the stone bridges are paving.
 */

/** How many eighths of a metre a window's number runs, to either side, before it starts again: whole numbers that sixteen bits still hold. Nearer than 256 m to where its piece is counted from, it is the web's own number, and the room behind it the web's own room. */
const AGAIN = 2048;
/** In place of a turn: the shape is set down many times, and its own axes are each place's. More than any turn. */
export const MANY = 10;
export const SAYS = {
  photo: 'COLOR_0.a * 255: aFairFamily, 0 when it is 255; TEXCOORD_1: on a window its width (less than 0 when its blind is shut) and height, elsewhere 0 and the piece\'s turn about the vertical in radians, 10 for a shape set down many times; '
    + 'on a window TEXCOORD_2 is the place on it in metres and TEXCOORD_3 a number of its own, elsewhere they are the face\'s own normal: x and z, y and 0',
  coat: 'TEXCOORD_1.x: aFairObject without its corner bits (the kind, 64 and up a staff hall), 2 on the paving of the Peristyle and the bridges; TEXCOORD_1.y: 1 on cloth, 0 or less than it on a crystal strip: how far across it, below nought; TEXCOORD_2 and _3: the face\'s own normal, x and z, y and 0; on a crystal strip the last is how far along it; on that paving their sum is the place in the piece\'s own metres',
};

/** The turn about the vertical of a placement, 0 when it also leans. */
export const turnOf = (e) => { const up = Math.hypot(e[4], e[5], e[6]), way = Math.atan2(e[8], e[0]); return e[5] / up > 0.9999 && Math.abs(way) > 1e-4 ? way : 0; };

/** The way each corner's face looks in the shape's own axes, as its second and third pair. */
const looks = (g, order) => { const n = g.attributes.normal, UV2 = new Float32Array(order.length * 2), UV3 = new Float32Array(order.length * 2); order.forEach((v, i) => { UV2.set([n.getX(v), n.getZ(v)], i * 2); UV3[i * 2] = n.getY(v); }); return { UV2, UV3 }; };

/** readDraw's last word on a photographed shape: `d` its corners as written, `order` which of the shape's own each is, `M` where it is put. */
export function photoCorners(g, d, order, M, many) {
  const n = order.length, q = g.attributes.aFairPane, pos = g.attributes.position, nrm = g.attributes.normal, turn = many ? MANY : turnOf(M.elements);
  const out = { ...d, UV: d.UV ?? new Float32Array(n * 2), UV1: new Float32Array(n * 2), ...looks(g, order) }; for (let i = 0; i < n; i++) out.UV1[i * 2 + 1] = turn;
  const pane = (i) => !!q && q.getZ(order[i]) !== 0; if (!q) return out;
  // A window is two triangles in a row (paneQuads). Its number is worked out once for both, or a corner between two numbers would mix them.
  for (let t = 0; t < d.I.length; t += 3) {
    if (!pane(d.I[t])) continue;
    const a = order[d.I[t]], [nx, nz] = [nrm.getX(a), nrm.getZ(a)], l = Math.hypot(nx, nz) || 1;
    const own = [(pos.getX(a) * nz - pos.getZ(a) * nx) / l - q.getX(a) / 1000, pos.getY(a) - q.getY(a) / 1000].map((v) => (Math.floor(v * 8 + 0.5) % AGAIN) + 0);
    for (let c = t; c < t + 6; c++) {
      const i = d.I[c], v = order[i]; if (i === undefined || !pane(i)) throw new Error('a window of 1893 is not two triangles in a row');
      out.UV1[i * 2] = q.getZ(v) / 1000; out.UV1[i * 2 + 1] = q.getW(v) / 1000; out.UV2[i * 2] = q.getX(v) / 1000; out.UV2[i * 2 + 1] = q.getY(v) / 1000; out.UV3.set(own, i * 2);
    }
    t += 3;
  }
  return out;
}

/** What the web packs into a corner of a hall's crystal (fair-materials-1893.js, hallFinishes): the kind alone, and how far along and across the strip the corner lies.
 *  The web takes it apart at the corner and lets the parts run over the face. Packed they must not run: between 5, 13 and 29 lies every other kind. */
export const crystalOf = (v) => { const kind = v & 7, corner = v >> 3; return v < 64 && kind > 4 ? { kind, along: corner % 2, across: corner >> 1 } : { kind: v, along: 0, across: 0 }; };

/** The second coordinates of a coated shape, one pair a corner. */
export function coatCorners(g, record) {
  const n = g.attributes.position.count, U = new Float32Array(n * 2), { aFairObject: o, aFairCloth: c, uv } = g.attributes, stone = record.coat === 'FAIR_STONE', hall = record.coat === 'FAIR_HALL';
  for (let i = 0; i < n; i++) {
    const q = hall && o ? crystalOf(o.getX(i)) : null;
    U[i * 2] = stone ? (uv && uv.getY(i) > 900 ? 2 : 0) : q ? q.kind : o ? o.getX(i) : 0; U[i * 2 + 1] = c && c.getW(i) !== 0 ? 1 : q ? -q.across : 0;
  }
  return U;
}

/** readDraw's last word on a coated shape: the way its faces look, and where the paving of the Peristyle and the stone bridges lies. The web writes that a thousand up in the first
 *  coordinates, and sixteen bits hold that to a metre only. Here it goes in two parts, steps of a quarter metre and the rest. */
export function faceCorners(g, d, order) {
  const { uv, aFairObject: o } = g.attributes, n = order.length, { UV2, UV3 } = looks(g, order); if (g.userData.crystal && o) for (let i = 0; i < n; i++) UV3[i * 2 + 1] = crystalOf(o.getX(order[i])).along;
  if (!g.userData.paved) return { ...d, UV: d.UV ?? new Float32Array(n * 2), UV2, UV3 };
  const UV = new Float32Array(d.UV ?? n * 2);
  for (let i = 0; i < n; i++) if (uv && uv.getY(order[i]) > 900) [uv.getX(order[i]), uv.getY(order[i]) - 1000].forEach((v, c) => { const whole = Math.round(v * 4) / 4; UV2[i * 2 + c] = whole; UV3[i * 2 + c] = v - whole; UV[i * 2 + c] = 0; });
  return { ...d, UV, UV2, UV3 };
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], r6 = (v) => Math.round(v * 1e6) / 1e6;
/** What a coat's material is told besides its corners: { frame, atlas }, each only where it has one. */
export function coatRecord(record, mesh, m) {
  const out = {}, e = mesh.matrixWorld.elements.map(r6);
  if (mesh.isInstancedMesh) out.frame = 'many'; else if (e.some((v, i) => v !== IDENTITY[i])) out.frame = e;
  if (record.coat === 'FAIR_HALL') { const p = m.map?.image ?? m.map?.source?.data; if (!(p?.width > 0 && p?.height > 0)) throw new Error(`${mesh.name}: a hall without its picture of openings`); out.atlas = [p.width, p.height]; }
  return out;
}
