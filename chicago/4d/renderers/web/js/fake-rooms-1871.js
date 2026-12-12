/**
 * fake-rooms-1871.js — T-4076, T-4077: a room behind every window of the 1871 town.
 *
 * The ticket: "A fake-room shader on every window of every context and named building samples
 * the room kind its plan puts there; lamps at night." Acceptance: no draw-call increase; the same
 * room kind is seen outside and inside the slice.
 *
 * NO NEW DRAW, NO NEW MATERIAL. The town's glass is already shaded by city-weather-1871.js
 * (weatherCity: the kit atlas's windows and shop fronts on the near forms, the detail fronts'
 * panes through weatherParts, the far forms' dark panes); this module gives that patch the room to
 * show behind each pane. Interior mapping: the eye's ray through the glass is carried into a box
 * standing behind the window (the bay's width, its storey's height, ROOM_DEPTH_M deep), the face of
 * the box it meets is read from the room kind's cell of the atlas (tools/bake_fake_rooms.mjs,
 * interiors/lib/fake-rooms.mjs: each kind's box drawn once in a one-point view, so one tap reads
 * any face), and the T-4144 dressing (a holland blind part way down, lace, a shop's show at its
 * sill) hangs in front of it. By day the room is lit through its window; by night its lamps light
 * it (the atlas's A), building by building and window by window as the hour's share says.
 *
 * WHICH ROOM. The atlas's table gives, for every kit form, the kind most plans of that form's
 * buildings put behind each (side, floor, bay) (door.mjs planFor, the planner the page walks): the
 * near forms read it by their form (one byte an instance, `aFrForm`), the side and bay of the face
 * and the storey it stands in; a detail front's pane carries the kind its form's table gives in its
 * colour (city-fronts.js), as it already carries T-4144's seeds. A building's own plan can differ
 * from its form's most common one (tools/test_interiors_fake_rooms.mjs prints the share that
 * match; the slice matches window for window). The far forms' panes only glow at night.
 *
 * What is ours (L-interiors-generated-4055): the rooms are the library's generated kinds, and the
 * share of rooms lit at each hour (LIT_BY_HOUR) is ours, not a record.
 */
import * as THREE from 'three';
import { onDaylight, minutesOf } from './time-of-day.js';
import { windowGlowFor, shareAt } from './night-lights.js';

export const FAKE_ROOMS_PATCH = 'fake-rooms-4077';
/** The share of rooms lit at each hour once the street is dark (ours: evening most, late night few). */
export const LIT_BY_HOUR = [['00:00', 0.14], ['04:30', 0.2], ['06:30', 0.45], ['09:00', 0.6], ['16:30', 0.8], ['21:00', 0.62], ['22:00', 0.42], ['23:00', 0.24]];
/** A room by day, against the street's light on the same face: the room is lit only through its window. */
export const DAY_K = 0.32;
/** A lamplit room's radiance at night, over the atlas's lamplight (calibrated to the 1835 town's glowing panes, about 0.4). */
export const LAMP_K = 1.4;
/** The near forms' bays and the detail fronts' panes: how wide and tall a room stands behind its glass (metres). */
export const ROOM = { minW: 3.2, nearW: 1.15, sashW: 2.6, sashSill: 0.85, sashOver: 1.3, minH: 3.4, shopOver: 0.5, shopSill: 0.25, shopMinH: 3.8 };
/** A detail front's pane carries its kind over this many bins in its colour's blue (city-fronts.js). */
export const PANE_KINDS = 32;
export const PANE_NONE = PANE_KINDS - 1;

/** Shared by every patched material: one write turns the rooms on, or lights them. */
export const FR = {
  uFrOn: { value: 0 },
  uFrAtlas: { value: null },
  uFrForms: { value: null },
  uFrKinds: { value: null },
  uFrGrid: { value: new THREE.Vector4(5, 4, 64, 0.5) },      // cols, rows, cell px, back share
  uFrDepth: { value: 4.8 },
  uFrDay: { value: DAY_K },
  uFrGlow: { value: 0 },
  uFrShare: { value: 0 },
  uFrLamp: { value: new THREE.Color(1, 0.55, 0.22) },
  uFrFall0: { value: new THREE.Vector4(0, 9, 13, 4) },       // sales room, parlor, chamber, office
  uFrFall1: { value: new THREE.Vector4(5, 18, 12, 10) },     // upper room, work floor, kitchen, sitting room
};

let lastGrade = null, lastClock = 0;
function relight() {
  FR.uFrGlow.value = windowGlowFor(lastGrade);
  FR.uFrShare.value = FR.uFrGlow.value > 0 ? shareAt(LIT_BY_HOUR, lastClock) : 0;
}
onDaylight(({ grade, sunTime }) => { lastGrade = grade; lastClock = minutesOf(sunTime) ?? 0; relight(); });

/** The form key a near set or a front's form is drawn with (interiors/lib/fake-rooms.mjs formsOf). */
export const formKey = (t) => (t?.variant ? `${t.id}.${t.variant}` : t?.id);
/** A form key from a set's name (`#ring` drawn under its own: interiors/lib/fake-rooms.mjs formKeyOf) or a form. */
const keyOf = (k) => (typeof k === 'string' ? k.split('#')[0] : formKey(k));

/**
 * The room kind a form's table puts at a point of its walls (interiors/lib/fake-rooms.mjs kindAt):
 * `side` 0 front, 1 back, 2 and 3 the flanks; `along` 0..1 as that side's bays are counted; `y`
 * metres up the form's own frame. -1 where the table has none.
 */
export function kindAtForm(form, side, along, y, none = 255) {
  if (!form) return -1;
  let floor = 0;
  for (let i = 1; i < form.levels.length; i++) if (y >= form.levels[i] - 1e-3) floor = i;
  floor = Math.min(floor, form.storeys);
  const bays = form.bays[side < 2 ? 0 : 1];
  const bay = Math.max(0, Math.min(bays - 1, Math.floor(along * bays)));
  const k = form.table[`${side},${floor}`]?.[bay];
  return k == null || k === none ? -1 : k;
}

/**
 * The GPU's tables from the baked document: per form 4 texels of RGBA float (width, depth, eave,
 * storeys; the storeys' tops 1-4; tops 5-8; front and side bays), and per form, side and floor a
 * row of R8 kinds by bay.
 */
export function tablesOf(doc) {
  const { sides, floors, bays } = doc.max;
  const n = doc.forms.length;
  const forms = new Float32Array(4 * 4 * Math.max(1, n));
  const kinds = new Uint8Array(bays * sides * floors * Math.max(1, n)).fill(doc.no_kind);
  doc.forms.forEach((f, i) => {
    const o = i * 16;
    forms.set([f.width_m, f.depth_m, f.eave_m, f.storeys], o);
    for (let k = 1; k <= 8; k++) forms[o + 3 + k] = f.levels[k] ?? 1e6;
    forms.set([f.bays[0], f.bays[1], 0, 0], o + 12);
    for (const [key, row] of Object.entries(f.table)) {
      const [side, floor] = key.split(',').map(Number);
      if (side >= sides || floor >= floors) continue;
      kinds.set(row.slice(0, bays), ((i * sides + side) * floors + floor) * bays);
    }
  });
  return { forms, kinds, width: bays, rows: Math.max(1, n) * sides * floors };
}

/**
 * Load the baked atlas and table (tools/publish.sh puts them in the site's interiors/fake-rooms/).
 * Without them the town keeps its dark panes, and the far ones their night glow is not drawn either.
 * Answers { formIndex(t), kindOf(t, side, along, y), census, dispose }.
 */
export async function loadFakeRooms({ dataBase, year = '1871', problems = null } = {}) {
  const off = { on: false, formIndex: () => 0, kindOf: () => -1, census: { on: false }, dispose() {} };
  if (typeof document === 'undefined' || !dataBase) return off;
  const base = new URL(`../interiors/fake-rooms/`, dataBase);
  let doc;
  try {
    const res = await fetch(new URL(`${year}.json`, base));
    if (!res.ok) return { ...off, census: { on: false, reason: `no table (${res.status})` } };
    doc = await res.json();
  } catch (error) {
    return { ...off, census: { on: false, reason: error.message } };
  }
  const index = new Map(doc.forms.map((f, i) => [f.key, i]));
  const byKey = new Map(doc.forms.map((f) => [f.key, f]));
  const t = tablesOf(doc);
  const forms = new THREE.DataTexture(t.forms, 4, Math.max(1, doc.forms.length), THREE.RGBAFormat, THREE.FloatType);
  const kinds = new THREE.DataTexture(t.kinds, t.width, t.rows, THREE.RedFormat, THREE.UnsignedByteType);
  for (const d of [forms, kinds]) { d.minFilter = d.magFilter = THREE.NearestFilter; d.generateMipmaps = false; d.needsUpdate = true; }
  const atlas = await new Promise((resolve) => {
    new THREE.TextureLoader().load(new URL(doc.atlas.image, base).href, resolve, undefined, (e) => {
      problems?.push?.(`1871 fake rooms atlas: ${e?.message ?? 'not loaded'}`); resolve(null);
    });
  });
  if (!atlas) { forms.dispose(); kinds.dispose(); return { ...off, census: { on: false, reason: 'no atlas' } }; }
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter;
  atlas.wrapS = atlas.wrapT = THREE.ClampToEdgeWrapping;
  atlas.needsUpdate = true;
  const kindIx = new Map(doc.kinds.map((k, i) => [k, i]));
  const ix = (k, fallback) => kindIx.get(k) ?? fallback;
  FR.uFrFall0.value.set(ix('sales_room', 0), ix('parlor', 0), ix('chamber', 0), ix('office', 0));
  FR.uFrFall1.value.set(ix('upper_room', 0), ix('work_floor', 0), ix('kitchen', 0), ix('sitting_room', 0));
  FR.uFrGrid.value.set(doc.atlas.cols, doc.atlas.rows, doc.atlas.cell, doc.atlas.back);
  FR.uFrDepth.value = doc.atlas.room_depth_m ?? 4.8;
  const [r, g, b] = doc.atlas.lamp_rgb ?? [1, 0.55, 0.22];
  FR.uFrLamp.value.setRGB(r * LAMP_K, g * LAMP_K, b * LAMP_K, THREE.LinearSRGBColorSpace);
  FR.uFrAtlas.value = atlas; FR.uFrForms.value = forms; FR.uFrKinds.value = kinds;
  FR.uFrOn.value = 1;
  relight();
  return {
    on: true,
    formIndex: (tf) => { const i = index.get(keyOf(tf)); return i == null ? 0 : i + 1; },
    kindOf: (tf, side, along, y) => kindAtForm(byKey.get(keyOf(tf)), side, along, y, doc.no_kind),
    paneBlue,
    census: { on: true, kinds: doc.kinds.length, forms: doc.forms.length, atlas: [doc.atlas.width, doc.atlas.height],
      gpuBytes: Math.round(doc.atlas.width * doc.atlas.height * 4 * 4 / 3) + t.forms.byteLength + t.kinds.byteLength },
    dispose() {
      // a town built since (a detail switch) keeps its own
      if (FR.uFrAtlas.value === atlas) { FR.uFrOn.value = 0; FR.uFrAtlas.value = FR.uFrForms.value = FR.uFrKinds.value = null; }
      for (const x of [atlas, forms, kinds]) x.dispose();
    },
  };
}

/** A detail front's pane colour's blue for a room kind (-1: none), over T-4144's 0.5..1 seed range. */
export const paneBlue = (kind) => 0.5 + 0.5 * (((kind >= 0 && kind < PANE_NONE ? kind : PANE_NONE) + 0.5) / PANE_KINDS);

// ---- the shader ------------------------------------------------------------------------------

/** Vertex: the near forms' own frame (their form, the face's side and the point's height). */
export const FR_VERT_DECL = /* glsl */`
attribute float aFrForm;
varying vec3 vFrLocal;
varying vec4 vFrLocalN;
`;
export const FR_VERT_BODY = /* glsl */`
  vFrLocal = transformed;
  vFrLocalN = vec4(objectNormal, aFrForm);
`;

export const FR_FRAG_DECL = /* glsl */`
uniform float uFrOn;
uniform sampler2D uFrAtlas;
uniform sampler2D uFrForms;
uniform sampler2D uFrKinds;
uniform vec4 uFrGrid;
uniform float uFrDepth;
uniform float uFrDay;
uniform float uFrGlow;
uniform float uFrShare;
uniform vec3 uFrLamp;
uniform vec4 uFrFall0;
uniform vec4 uFrFall1;
float frHash(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
/** Metres along the wall (+T, the viewer's right) and up it per unit of an opening's local coordinates. */
vec2 frMetric(vec3 P, vec2 L, vec3 N) {
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-6, 0.0, 0.0));
  vec3 px = dFdx(P), py = dFdy(P);
  vec2 lx = dFdx(L), ly = dFdy(L);
  float mu = (dot(px, T) * lx.x + dot(py, T) * ly.x) / max(lx.x * lx.x + ly.x * ly.x, 1e-12);
  float mv = (px.y * lx.y + py.y * ly.y) / max(lx.y * lx.y + ly.y * ly.y, 1e-12);
  return vec2(mu, mv);
}
/**
 * The room behind an opening. L: the fragment in the opening (0..1, v down the picture); m: its
 * frMetric; room: the opening's left and foot in the room (m) and the room's width and height (m).
 * Answers the room's colour by day (linear); lamp: its lamplight over that (the atlas's A).
 */
vec3 frRoom(vec2 L, vec2 m, vec3 N, vec3 P, vec4 room, float kind, float flip, out float lamp) {
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(1e-6, 0.0, 0.0));
  float ow = abs(m.x), oh = abs(m.y);
  float along = m.x >= 0.0 ? L.x : 1.0 - L.x;
  float up = m.y <= 0.0 ? 1.0 - L.y : L.y;
  vec3 V = normalize(P - cameraPosition);
  vec3 d = vec3(dot(V, T), V.y, max(-dot(V, N), 1e-3));
  vec2 p = vec2(room.x + along * ow, room.y + up * oh);
  vec3 e = vec3(clamp(p / room.zw * 2.0 - 1.0, -0.999, 0.999), 0.0);
  vec3 dd = vec3(d.x * 2.0 / room.z, d.y * 2.0 / room.w, d.z / uFrDepth);
  vec2 sg = vec2(dd.x >= 0.0 ? 1.0 : -1.0, dd.y >= 0.0 ? 1.0 : -1.0);
  vec2 txy = (sg - e.xy) / (dd.xy + sg * 1e-5);
  float t = min(min(txy.x, txy.y), 1.0 / dd.z);
  vec3 h = e + dd * t;
  if (flip > 0.5) h.x = -h.x;
  vec2 s = h.xy / (1.0 + h.z * (1.0 / uFrGrid.w - 1.0));
  vec2 uv = clamp(0.5 + 0.5 * s, vec2(0.5 / uFrGrid.z), vec2(1.0 - 0.5 / uFrGrid.z));
  float col = mod(kind, uFrGrid.x), row = floor(kind / uFrGrid.x);
  vec4 a = texture2D(uFrAtlas, vec2((col + uv.x) / uFrGrid.x, 1.0 - (row + 1.0 - uv.y) / uFrGrid.y));
  lamp = a.a * 4.0;
  return a.rgb;
}
/** A kind where no table answers: the shop's sales room, else by the front's family and a seed. */
float frFallback(float shop, float fam, float seed) {
  if (shop > 0.5) return uFrFall0.x;
  float h = fract(seed * 17.13);
  if (fam > 2.5) return uFrFall1.y;
  if (abs(fam - 1.0) < 0.5) return h < 0.3 ? uFrFall0.y : h < 0.55 ? uFrFall1.w : h < 0.8 ? uFrFall0.z : uFrFall1.z;
  return h < 0.4 ? uFrFall0.w : h < 0.75 ? uFrFall1.x : uFrFall0.z;
}
`;

/** The near forms' own frame, read where the vertex shader passed it (the kit atlas only). */
export const FR_FRAG_NEAR = /* glsl */`
varying vec3 vFrLocal;
varying vec4 vFrLocalN;
/** The kind a near form's table puts at this fragment (-1: none), and the window's own id. */
float frNearKind(out float wid) {
  wid = 0.0;
  float f = floor(vFrLocalN.w + 0.5) - 1.0;
  if (f < 0.0) return -1.0;
  int fi = int(f);
  vec4 dm = texelFetch(uFrForms, ivec2(0, fi), 0);
  vec4 la = texelFetch(uFrForms, ivec2(1, fi), 0);
  vec4 lb = texelFetch(uFrForms, ivec2(2, fi), 0);
  vec4 bz = texelFetch(uFrForms, ivec2(3, fi), 0);
  vec3 q = vFrLocal, n = vFrLocalN.xyz;
  float side, along;
  if (abs(n.z) >= abs(n.x)) { side = n.z < 0.0 ? 0.0 : 1.0; along = n.z < 0.0 ? (q.x + 0.5 * dm.x) / dm.x : (0.5 * dm.x - q.x) / dm.x; }
  else { side = n.x < 0.0 ? 2.0 : 3.0; along = n.x < 0.0 ? (0.5 * dm.y - q.z) / dm.y : (q.z + 0.5 * dm.y) / dm.y; }
  vec4 y = vec4(q.y + 1e-3);
  float fl = dot(step(la, y), vec4(1.0)) + dot(step(lb, y), vec4(1.0));
  fl = min(fl, dm.w);
  float bays = side < 1.5 ? bz.x : bz.y;
  float bay = clamp(floor(along * bays), 0.0, bays - 1.0);
  wid = side * 1000.0 + fl * 37.0 + bay;
  float v = texelFetch(uFrKinds, ivec2(int(bay), int((f * 4.0 + side) * 8.0 + fl)), 0).r * 255.0;
  return v > 254.5 ? -1.0 : floor(v + 0.5);
}
`;
