/**
 * navigation.js — compass, a moving overview window, and the whole field on demand.
 *
 * The overview is not a second map asset.  Land and water are sampled from the
 * same committed heightfield the walker stands on; streets and structure
 * outlines come from the same compiled scene index the 3D renderer places.
 * The only moving mark is the visitor: north stays at the top and the arrow
 * follows their bearing.
 *
 * The inset is a WINDOW on that field — a fixed frame at a fixed scale that
 * travels with the visitor — and the pop-out is the whole of it at once.  See
 * the note on INSET below for why it is built that way.
 */

import { formatDistance, normalUnitSystem } from './units.js';
import { occupiedPolygons } from './occupied-footprints.js';
import { compactHousePaths } from './city-footprints-1871.js';
import { isTyping } from './controls/pointerlock.js';
import { todayText, withLotNumber } from './modern-streets.js';

const DEG = Math.PI / 180;
const CARDINALS = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
];

/**
 * T-1142.  THE INSET'S FRAME AND SCALE ARE CONSTANTS, not functions of the field.
 *
 * They used to be functions of it.  `resize()` pinned the width and derived the
 * height from the field's own aspect ratio —
 *
 *     logicalHeight = Math.max(76, Math.round(logicalWidth
 *       * (bounds.nMax - bounds.nMin) / (bounds.eMax - bounds.eMin)));
 *
 * — so the widget was the ground's shadow, and when the ground grew the widget
 * grew with it.  Three tickets grew it in two days: T-1067 carried the field
 * north, T-1123 took the north wall to +1120, T-0464 took the south wall to
 * Twenty-Second Street.  Reading cols/rows/cell_m out of each committed
 * heightfield.json and carrying them through `widthM`/`depthM` — which span
 * (cols - 1) cells, the sample centres, not (cols) — the inset went
 *
 *     2 020 x   800 m  ->  248 x  98 px   (through 2026-09-12)
 *     2 020 x 4 920 m  ->  248 x 604 px   (after T-0464)
 *
 * — six times taller, more than half a phone screen, with the town smeared
 * across the top of a long strip.
 *
 * These numbers are what that formula PRODUCED on the 2026-09-12 field, so
 * "the size it was before" is exact rather than chosen: 248x98 on a desktop,
 * and 188x76 on a phone, which is the old `Math.max(76, …)` floor.
 * INSET_SPAN_E_M is that field's full width, so a pixel still covers the ground
 * it covered then — the same frame AND the same zoom, a window that travels
 * instead of a squeeze that gets worse every time the ground is extended.
 *
 * ONE scale serves both frames, which is a small deliberate change on a phone.
 * The old narrow map squeezed the same 2 020 m into 188 px, so it was 10.7 m
 * per pixel against the desktop's 8.1; a window has no reason to carry two
 * zooms, so the phone takes the desktop's and shows 1 531 x 619 m of ground
 * rather than trying to hold a field it cannot.
 *
 * NOTHING HERE MAY BE RE-DERIVED FROM `bounds`.  T-0466 widens the field to
 * four kilometres for South Through Time and would walk the whole fault back
 * in.  tools/smoke_renderer.mjs asserts these numbers against the live element
 * at both viewports, so an edit that reintroduces the dependency fails there.
 */
/*
 * T-2626 (DESIGN §10). The compass and the inset are now ONE round instrument, so the
 * frame is a square the round face is cut from: 112 px on a desktop, 92 px on a phone.
 * The rule above is untouched — still constants, still never derived from `bounds` —
 * and so is the zoom: M_PER_PX keeps the T-1142 scale (2 020 m over 248 px), so the
 * window shows the same ground per pixel it always did, now through a round face.
 */
const INSET = { wide: { w: 112, h: 112 }, narrow: { w: 92, h: 92 } };
const INSET_SPAN_E_M = 2020;
const M_PER_PX = INSET_SPAN_E_M / 248;
const NARROW_MAX_PX = 560;

/**
 * The background holds the WHOLE field at twice the inset's scale.  Twice, so
 * the inset downsamples 2:1 — crisp, rather than the re-blocked look of a 1:1
 * blit — and so the pop-out, which fits the field to the screen and therefore
 * wants more pixels than the inset ever shows, also scales DOWN instead of
 * blowing a 248px-wide image up.  It is painted once and kept: it depends on
 * the field and the scale, and neither moves while the page is open.
 */
const SUPER = 2;

/** T-4031: Guide me's line on both maps: the HUD's amber, apart from the grey streets. */
const GUIDE_LINE = '#f4b54f';

/** Seen only where a window runs past the field — the letterbox case. */
const OUTSIDE = '#3b3a30';

/**
 * T-3391. A window drawn at more than CRISP_OVER times the background's own pixels per
 * metre is drawn afresh, not blown up out of the background: the Map's close-up runs at
 * 1.25 px/m against the background's 0.25, so a blit smeared every house into a soft
 * blob five times its width. Above this the ground comes from the heightfield at its own
 * cell size and the streets and footprints are stroked as paths, culled to the window.
 */
const CRISP_OVER = 1.25;
/** A crisp window samples the heightfield at most this many cells a side (a stride above). */
const CRISP_GROUND_MAX = 512;

/** The ground's colour for an elevation: the one rule both the background and a crisp window paint by. */
function groundRGB(h0, out) {
  if (h0 < -0.02) { out[0] = 45; out[1] = 79; out[2] = 91; return out; }
  const shade = Math.max(0, Math.min(18, Math.round(Math.max(0, h0) * 4)));
  out[0] = 105 + shade; out[1] = 101 + shade; out[2] = 70 + Math.round(shade * 0.45);
  return out;
}

/** [eMin, nMin, eMax, nMax] of a list of [e, n] points. */
function boxOf(pts) {
  let e0 = Infinity, n0 = Infinity, e1 = -Infinity, n1 = -Infinity;
  for (const [e, n] of pts) {
    if (e < e0) e0 = e; if (e > e1) e1 = e;
    if (n < n0) n0 = n; if (n > n1) n1 = n;
  }
  return [e0, n0, e1, n1];
}

const outsideView = (b, view) => b[2] < view.eMin || b[0] > view.eMax || b[3] < view.nMin || b[1] > view.nMax;

function normalBearing(value) {
  return ((Number(value) || 0) % 360 + 360) % 360;
}

function cardinal(bearing) {
  return CARDINALS[Math.round(normalBearing(bearing) / 22.5) % CARDINALS.length];
}

export function structureOutlines(registry) {
  const out = [];
  for (const record of registry?.values?.() ?? []) {
    const sidecar = record.sidecar ?? {};
    const raw = sidecar.footprint;
    const polygons = occupiedPolygons(raw);
    const placement = sidecar.placement ?? {};
    if (!polygons.length) continue;
    const th = (placement.rotation_deg ?? 0) * DEG;
    const cos = Math.cos(th);
    const sin = Math.sin(th);
    const e0 = placement.local_e ?? 0;
    const n0 = placement.local_n ?? 0;
    for (const polygon of polygons) {
      const ring = polygon.map(([u, v]) => [
        e0 + u * cos + v * sin,
        n0 - u * sin + v * cos,
      ]);
      // Components retain one structure id and the structure's singular grade.
      ring.id = record.id ?? sidecar.id ?? null;
      ring.grade = sidecar.grade?.value ?? sidecar.documented_range?.confidence ?? null;
      out.push(ring);
    }
  }
  return out;
}

/** T-2741: today's streets on the maps — a cool blue under the period ground's browns. */
const MODERN_STROKE = 'rgba(96, 205, 235, .78)';
const MODERN_LABEL = '#bfefff';
const MODERN_STROKE_UNDER = 'rgba(96, 205, 235, .42)';
/** T-3896: a scene whose streets are its context city's (1871) draws them, and its blocks' houses. */
const CONTEXT_ROAD = 'rgba(201, 184, 146, .92)';
const CONTEXT_HOUSE = 'rgba(122, 98, 70, .9)';
const CONTEXT_HOUSE_EDGE = 'rgba(52, 40, 26, .75)';
const HOUSES_PER_PATH = 100;
const CONTEXT_LABEL = '#f6e7c4';

export function createNavigation({ root, terrain, registry, streets, year = '', where = null, onOpen = null, context = null, floorPlan = null,
  maxBackgroundPixels = Infinity } = {}) {
  const compass = root?.querySelector('#compass');
  const needle = root?.querySelector('#compass-needle');
  const direction = root?.querySelector('#compass-direction');
  const bearingLabel = root?.querySelector('#compass-bearing');
  const overview = root?.querySelector('#overview-map');
  const canvas = root?.querySelector('#overview-map-canvas');
  const openButton = root?.querySelector('#overview-open');
  const full = root?.querySelector('#overview-full');
  const fullCanvas = root?.querySelector('#overview-full-canvas');
  const fullClose = root?.querySelector('#overview-full-close');
  const fullFoot = root?.querySelector('#overview-full-foot');
  const streetReadout = root?.querySelector('#street-readout');
  const streetHistoric = root?.querySelector('#street-historic');
  const streetModern = root?.querySelector('#street-modern');
  const streetApproach = root?.querySelector('#street-approach');
  const streetToggle = root?.querySelector('#street-toggle');
  const ctx = canvas?.getContext('2d');
  const fullCtx = fullCanvas?.getContext('2d');
  const background = document.createElement('canvas');
  const bg = background.getContext('2d');
  const hf = terrain?.heightfield;
  const outlines = structureOutlines(registry);
  // T-3896 (the owner, 2026-11-29, on North Clark Street: "i see no map of the city in the
  // upper right"): a scene with no street records of its own hands its context city's
  // streets ({ a, b, width_m, name }) and houses (corner lists) to the maps, drawn as
  // roadways at their widths under the placed structures' outlines.
  const contextRoads = (context?.streets ?? []).filter((r) => Array.isArray(r?.a) && Array.isArray(r?.b) && r.width_m > 0)
    .map((r) => ({ name: r.name ?? null, w: r.width_m, pts: [r.a[0], r.a[1], r.b[0], r.b[1]],
      box: [Math.min(r.a[0], r.b[0]), Math.min(r.a[1], r.b[1]), Math.max(r.a[0], r.b[0]), Math.max(r.a[1], r.b[1])] }));
  // The 1871 Light map already carries the bounds and four corners in doubles.
  const flatHouses = context?.footprints instanceof Float32Array ? context.footprints : null;
  const contextHouses = flatHouses ?? (context?.footprints ?? []).filter((pts) => pts?.length >= 3).map((pts) => ({ pts, box: boxOf(pts) }));
  // T-3898 (the owner, 2026-11-29: "where all the horse car lines are and what they were called and
  // colors"): the 1871 transit network, handed in when the horse railways have loaded (setTransit).
  let transit = null;
  // T-4157: the parts of it, each handed in on its own (the horse railways, the steam roads), merged in order
  const transitParts = new Map();
  // T-4157: the things moving on the lines (the trains), read each paint: () => [{ e, n, heading, colour, label }]
  let movers = null, moversAt = 0;
  // T-4031: Guide me's way ahead, [[e, n], …] from the visitor to the place, or null.
  let guide = null;

  const bounds = floorPlan ? {
    eMin: floorPlan.east,
    eMax: floorPlan.east + floorPlan.columns * floorPlan.cell,
    nMin: floorPlan.north,
    nMax: floorPlan.north + floorPlan.rows * floorPlan.cell,
  } : hf?.loaded ? {
    eMin: hf.originE,
    eMax: hf.originE + hf.widthM,
    nMin: hf.originN,
    nMax: hf.originN + hf.depthM,
  } : { eMin: -320, eMax: 320, nMin: -400, nMax: 400 };
  const fieldE = bounds.eMax - bounds.eMin;
  const fieldN = bounds.nMax - bounds.nMin;

  // Background pixels per metre. Fixed for the life of the page — see SUPER.
  const metresPerPixel = floorPlan ? Math.max(fieldE, fieldN) / 85 : M_PER_PX;
  // T-4009 (the owner's phone, 1871): the whole 1871 field at twice the inset's scale is a
  // 2652 x 2811 picture, 28 MB of a phone's page. A memory-saving phone holds it under
  // `maxBackgroundPixels`; the inset then blits nearer 1.5:1 than 2:1, and its lines keep
  // their width on screen (superK). A zoomed full map redraws crisp from the lines as before.
  const fullScale = floorPlan ? 1 / floorPlan.cell : SUPER / metresPerPixel;
  const bgScale = floorPlan ? fullScale
    : Math.min(fullScale, Math.sqrt(maxBackgroundPixels / Math.max(1, fieldE * fieldN)));
  const superK = floorPlan ? SUPER : bgScale * metresPerPixel;

  let insetW = 0;
  let insetH = 0;
  // A fresh <canvas> reports 300x150, not 0x0, so "has it been painted?" cannot
  // be asked of its dimensions — it would answer yes and blit an empty buffer.
  let bgPainted = false;
  let fullSize = { w: 0, h: 0 };
  let fullOpen = false;
  let compassVisible = true;
  let mapVisible = true;
  let streetVisible = true;
  let units = 'imperial';
  let player = { e: 0, n: 0, bearingDeg: 0 };
  let lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
  let lastStreet = { e: Infinity, n: Infinity, bearingDeg: Infinity };
  let streetState = null;
  // T-2741: where you are in the scene's own year (where.js — the 1835 streets, the 1904
  // grid and context city; nothing in 1812) and today (modern-streets.js, loaded late).
  let eraWhere = where;
  let modern = null;
  let eraState = null;
  let todayState = null;
  const modernLayer = document.createElement('canvas');
  const ml = modernLayer.getContext('2d');
  let modernPainted = false;
  // The teen playtest (2026-12-05): "the whole-field view shows a modern full street grid, so
  // 1835 looks like a huge city", and "N Wacker Dr" on the 1835 map. Today's streets stay a
  // navigation aid (T-2741): the place plate's TODAY line still names today's street and
  // number in every year. On the MAPS, a year drawn with streets of its own (1835's plat,
  // 1871's context city) or with none yet (1812) shows only its own, and today's lines and
  // names come back in Expert mode. 1904 has no period street layer of its own, so its maps
  // keep today's lines as before.
  const periodMaps = String(year) !== '1904';
  const expertMode = () => !!document.documentElement?.hasAttribute?.('data-researcher-mode');
  const todayOnMaps = () => streetVisible && !!modern && (!periodMaps || expertMode());

  /** World metres -> background pixels. The background IS the whole field. */
  function point(e, n) {
    return { x: (e - bounds.eMin) * bgScale, y: (bounds.nMax - n) * bgScale };
  }

  function paintBackground() {
    if (!bg) return;
    const w = Math.max(1, Math.round(fieldE * bgScale));
    const h = Math.max(1, Math.round(fieldN * bgScale));
    background.width = w;
    background.height = h;
    const image = bg.createImageData(w, h);
    const data = image.data;
    const rgb = [0, 0, 0];
    for (let y = 0; y < h; y++) {
      const gy = hf?.loaded
        ? Math.min(hf.rows - 1, Math.round((h - 1 - y) * (hf.rows - 1)
          / Math.max(1, h - 1))) : 0;
      for (let x = 0; x < w; x++) {
        const gx = hf?.loaded
          ? Math.min(hf.cols - 1, Math.round(x * (hf.cols - 1)
            / Math.max(1, w - 1))) : 0;
        if (floorPlan) {
          const open = floorPlan.floor_mm[(h - 1 - y) * w + x] !== null;
          rgb[0] = open ? 125 : 26;
          rgb[1] = open ? 109 : 28;
          rgb[2] = open ? 84 : 29;
        } else {
          groundRGB(hf?.loaded ? hf.data[gy * hf.cols + gx] : 1, rgb);
        }
        const i = (y * w + x) * 4;
        data[i] = rgb[0];
        data[i + 1] = rgb[1];
        data[i + 2] = rgb[2];
        data[i + 3] = 255;
      }
    }
    bgPainted = true;
    bg.putImageData(image, 0, 0);

    // The same compiled paths the earth ribbons use.  Legal corridor width is
    // deliberately not drawn here: at this scale a centreline is the truthful
    // distinction between a street and a whole block of tan pixels.
    // Widths are in BACKGROUND pixels, so they carry the SUPER factor: the
    // inset downsamples 2:1 and a 1.8px line lands as the 0.9px it always was.
    const toBg = (e, n) => { const p = point(e, n); return [p.x, p.y]; };
    drawContext(bg, toBg, bgScale);
    strokeStreets(bg, toBg, 0.9 * superK);
    // Every compiled footprint, including water-anchored bridges and piers.
    fillOutlines(bg, toBg, 0.7 * superK);
    drawTransit(bg, toBg, bgScale);
  }

  /** T-3898: the transit lines in their companies' colours, the omnibus runs dashed, the departure points. */
  function drawTransit(dest, toPx, k, view = null) {
    if (!transit) return;
    dest.save();
    dest.lineCap = 'round';
    dest.lineJoin = 'round';
    const base = Math.max(superK * .9, Math.min(4.5, 2.2 * k));
    for (const line of transit.lines) {
      if (view && outsideView(line.box, view)) continue;
      dest.beginPath();
      line.pts.forEach(([e, n], i) => { const [x, y] = toPx(e, n); if (i === 0) dest.moveTo(x, y); else dest.lineTo(x, y); });
      // a dark edge under each line, so it reads on the brown ground and the tan streets
      dest.setLineDash([]);
      dest.strokeStyle = 'rgba(22, 16, 8, .7)';
      dest.lineWidth = base * line.weight + Math.max(1, base * .7);
      if (line.edge ?? !line.dash) dest.stroke();
      dest.setLineDash(line.dash ? line.dash.map((d) => d * Math.max(1, base)) : []);
      // T-4157: a way two roads share, each in its colour by turns
      dest.lineDashOffset = (line.dashOffset ?? 0) * Math.max(1, base);
      dest.strokeStyle = line.colour;
      dest.lineWidth = base * line.weight;
      dest.stroke();
    }
    dest.setLineDash([]);
    dest.lineDashOffset = 0;
    const r = Math.max(superK * 1.1, Math.min(5, 2.6 * k));
    for (const stop of transit.stops) {
      const [x, y] = toPx(stop.at[0], stop.at[1]);
      dest.beginPath();
      // T-4157: a railway depot is a square, a horse car's departure point a ring
      if (stop.shape === 'square') dest.rect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
      else dest.arc(x, y, r, 0, Math.PI * 2);
      dest.fillStyle = '#f4ebd0';
      dest.fill();
      dest.lineWidth = Math.max(1, r * .45);
      dest.strokeStyle = stop.colour;
      dest.stroke();
    }
    dest.restore();
  }

  /** T-3898: close up, each line's route board along it and each departure point's name. */
  function labelTransit(dest, view, w, h) {
    if (!transit) return;
    const k = w / (view.eMax - view.eMin);
    if (k < 0.35) return;
    const segments = transit.lines.filter((l) => l.name).map((l) => ({ name: l.name, box: l.box, pts: l.pts.flat() }));
    labelSegments(dest, view, w, h, segments, null, 'rgba(22, 16, 8, .9)', new Map(transit.lines.map((l) => [l.name, l.colour])));
    if (k < 0.6) return;
    const toPx = (e, n) => [(e - view.eMin) * k, (view.nMax - n) * k];
    dest.save();
    dest.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    dest.textAlign = 'left';
    dest.textBaseline = 'middle';
    dest.lineJoin = 'round';
    for (const stop of transit.stops) {
      const [x, y] = toPx(stop.at[0], stop.at[1]);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      dest.lineWidth = 3; dest.strokeStyle = 'rgba(22, 16, 8, .9)';
      dest.strokeText(stop.name, x + 7, y - 7);
      dest.fillStyle = '#f4ebd0'; dest.fillText(stop.name, x + 7, y - 7);
    }
    dest.restore();
  }

  /** T-3898: the key to the transit lines, in the corner of the Map. */
  function drawTransitKey(dest, w, h) {
    if (!transit?.key?.length) return;
    dest.save();
    dest.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    dest.textBaseline = 'middle';
    const row = 14, pad = 7, sw = 18;
    // T-4157: with the steam roads too the key runs to two columns where one would stand over half the map
    const cols = pad * 2 + row * transit.key.length > h * 0.5 && w > 300 ? 2 : 1, per = Math.ceil(transit.key.length / cols);
    const colW = Math.min((w - 16) / cols, pad * 2 + sw + 6 + Math.max(...transit.key.map((k) => dest.measureText(k.label).width)));
    const width = colW * cols;
    const height = pad * 2 + row * per;
    const x0 = 8, y0 = h - height - 8;
    dest.fillStyle = 'rgba(22, 18, 12, .82)';
    dest.fillRect(x0, y0, width, height);
    transit.key.forEach((k, i) => {
      const x0 = 8 + colW * Math.floor(i / per), width = colW;
      const y = y0 + pad + row * (i % per) + row / 2;
      if (k.stop && k.shape === 'square') {
        dest.beginPath(); dest.rect(x0 + pad + sw / 2 - 3.6, y - 3.6, 7.2, 7.2);
        dest.fillStyle = k.colour; dest.fill(); dest.lineWidth = 1.4; dest.strokeStyle = '#e6bb52'; dest.stroke();
      } else if (k.stop) {
        dest.beginPath(); dest.arc(x0 + pad + sw / 2, y, 3.4, 0, Math.PI * 2);
        dest.fillStyle = k.colour; dest.fill(); dest.lineWidth = 1.4; dest.strokeStyle = '#e6bb52'; dest.stroke();
      } else {
        dest.setLineDash(k.dash ?? []);
        dest.strokeStyle = k.colour; dest.lineWidth = 3; dest.lineCap = 'butt';
        dest.beginPath(); dest.moveTo(x0 + pad, y); dest.lineTo(x0 + pad + sw, y); dest.stroke();
        dest.setLineDash([]);
      }
      dest.fillStyle = '#f4ebd0';
      dest.fillText(k.label, x0 + pad + sw + 6, y, width - pad * 2 - sw - 6);
    });
    dest.restore();
  }

  /**
   * T-4157: the trains where they are now, each a short car in its road's colour along its heading
   * with a light at its head; close up on the Map (`labels`) the nearest few named.
   */
  function drawMovers(dest, toPx, k, view = null, labels = false) {
    if (!movers) return;
    let list;
    try { list = movers() ?? []; } catch { return; }
    if (!list.length) return;
    dest.save();
    const len = Math.max(5, Math.min(14, 120 * k)), wid = Math.max(2.4, Math.min(5, 26 * k));
    const named = [];
    for (const m of list) {
      if (view && (m.e < view.eMin - 50 || m.e > view.eMax + 50 || m.n < view.nMin - 50 || m.n > view.nMax + 50)) continue;
      const [x, y] = toPx(m.e, m.n);
      const a = ((m.heading ?? 0) * Math.PI) / 180, ux = Math.sin(a), uy = -Math.cos(a);
      dest.lineCap = 'round';
      dest.beginPath(); dest.moveTo(x - ux * len, y - uy * len); dest.lineTo(x, y);
      dest.strokeStyle = 'rgba(22, 16, 8, .9)'; dest.lineWidth = wid + 2; dest.stroke();
      dest.strokeStyle = m.colour ?? '#f4ebd0'; dest.lineWidth = wid; dest.stroke();
      dest.beginPath(); dest.arc(x, y, wid * 0.55, 0, Math.PI * 2); dest.fillStyle = '#fff6d6'; dest.fill();
      if (labels && m.label) named.push({ x, y, m });
    }
    if (named.length) {
      dest.font = '600 10px ui-sans-serif, system-ui, sans-serif';
      dest.textBaseline = 'middle'; dest.lineJoin = 'round';
      const cx = view ? (view.eMin + view.eMax) / 2 : 0, cn = view ? (view.nMin + view.nMax) / 2 : 0;
      named.sort((p, q) => Math.hypot(p.m.e - cx, p.m.n - cn) - Math.hypot(q.m.e - cx, q.m.n - cn));
      for (const { x, y, m } of named.slice(0, 6)) {
        dest.lineWidth = 3; dest.strokeStyle = 'rgba(22, 16, 8, .9)'; dest.strokeText(m.label, x + 8, y + 9);
        dest.fillStyle = '#fff6d6'; dest.fillText(m.label, x + 8, y + 9);
      }
    }
    dest.restore();
  }

  /** T-4157: hand in the things moving on the lines (or null); the small map repaints them each second. */
  function setMovers(fn) {
    movers = typeof fn === 'function' ? fn : null;
    lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    paintMap();
    if (fullOpen) paintFull();
  }

  /**
   * The transit lines, stops and key, as `part` (T-4157: 'main', the horse railways or the year's
   * own; 'rail', the steam roads), merged with the other parts in the order they were first given.
   */
  function setTransit(next, part = 'main') {
    // a part given again (or taken away) is already in the whole-field picture: paint that again, lazily
    const had = transitParts.has(part);
    if (next?.lines?.length) transitParts.set(part, next); else transitParts.delete(part);
    const all = [...transitParts.values()];
    transit = all.length ? {
      lines: all.flatMap((t) => t.lines ?? []).filter((l) => l.pts?.length > 1).map((l) => ({ ...l, box: boxOf(l.pts) })),
      stops: all.flatMap((t) => t.stops ?? []), key: all.flatMap((t) => t.key ?? []),
    } : null;
    if (bgPainted && had) bgPainted = false;
    else if (bgPainted && transit && next?.lines?.length) {
      // only the new part over what is painted
      const toBg = (e, n) => { const p = point(e, n); return [p.x, p.y]; };
      const whole = transit;
      transit = { lines: next.lines.filter((l) => l.pts?.length > 1).map((l) => ({ ...l, box: boxOf(l.pts) })), stops: next.stops ?? [], key: [] };
      drawTransit(bg, toBg, bgScale);
      transit = whole;
    }
    lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    paintMap();
    if (fullOpen) paintFull();
  }

  const STREET_STROKE = 'rgba(77, 61, 36, .78)';
  const OUTLINE_FILL = 'rgba(244, 235, 208, .82)';
  const OUTLINE_STROKE = 'rgba(42, 34, 22, .72)';
  // T-3391: boxes, so a crisp window strokes only the streets and footprints in it.
  const streetBoxes = (streets?.records ?? []).map((s) => (s.path?.length ? boxOf(s.path) : null));
  /** The period streets as label pieces ({ name, pts: [e, n, …], box }), named as in their year. */
  const periodSegments = (streets?.records ?? []).map((s, i) => {
    const name = s.name_1835 ?? s.name ?? null;
    return name && s.path?.length >= 2 && streetBoxes[i] ? { name, pts: s.path.flat(), box: streetBoxes[i] } : null;
  }).filter(Boolean);
  /** …and cut into pieces of about 110 m, so close up a street running past the window still
   *  has a piece whose middle is inside it to carry its name. */
  const periodPieces = periodSegments.map((s) => {
    const pts = [s.pts[0], s.pts[1]];
    for (let i = 2; i + 1 < s.pts.length; i += 2) {
      const [ae, an, be, bn] = [s.pts[i - 2], s.pts[i - 1], s.pts[i], s.pts[i + 1]];
      const cuts = Math.max(1, Math.round(Math.hypot(be - ae, bn - an) / 110));
      for (let c = 1; c <= cuts; c++) pts.push(ae + ((be - ae) * c) / cuts, an + ((bn - an) * c) / cuts);
    }
    return { ...s, pts };
  });
  const outlineBoxes = outlines.map(boxOf);

  /** The period streets' centrelines through `toPx` (and, given a `view`, only those in it). */
  function strokeStreets(dest, toPx, width, view = null) {
    dest.save();
    dest.strokeStyle = STREET_STROKE;
    dest.lineWidth = width;
    dest.lineCap = 'round';
    dest.lineJoin = 'round';
    (streets?.records ?? []).forEach((street, s) => {
      if (!street.path?.length || (view && outsideView(streetBoxes[s], view))) return;
      dest.beginPath();
      street.path.forEach(([e, n], i) => {
        const [x, y] = toPx(e, n);
        if (i === 0) dest.moveTo(x, y); else dest.lineTo(x, y);
      });
      dest.stroke();
    });
    dest.restore();
  }

  /** T-3896: the context city's roadways at their widths and its houses, through `toPx` at `k` px/m. */
  function drawContext(dest, toPx, k, view = null) {
    if (!contextRoads.length && !contextHouses.length) return;
    dest.save();
    dest.strokeStyle = CONTEXT_ROAD;
    dest.lineCap = 'round';
    dest.lineJoin = 'round';
    // One path per width, so forty thousand pieces are a handful of strokes.
    const byWidth = new Map();
    for (const r of contextRoads) {
      if (view && outsideView(r.box, view)) continue;
      const w = Math.max(superK * 0.6, Math.round(r.w * k * 4) / 4);
      if (!byWidth.has(w)) byWidth.set(w, []);
      byWidth.get(w).push(r);
    }
    for (const [w, rows] of byWidth) {
      dest.lineWidth = w;
      dest.beginPath();
      for (const r of rows) {
        const [ax, ay] = toPx(r.pts[0], r.pts[1]);
        const [bx, by] = toPx(r.pts[2], r.pts[3]);
        dest.moveTo(ax, ay);
        dest.lineTo(bx, by);
      }
      dest.stroke();
    }
    // The houses go in paths of HOUSES_PER_PATH: one path of 39,000 houses took 6 s to fill
    // in Chromium (15 s on a UHD 630 PC while 1871 loaded), a hundred at a time under 0.1 s.
    // Every fill goes down before any edge, as when it was one path.
    const shown = view && !flatHouses ? contextHouses.filter((house) => !outsideView(house.box, view)) : contextHouses;
    const tracePaths = flatHouses ? compactHousePaths(flatHouses, view, dest, toPx, HOUSES_PER_PATH) : (paint) => {
      for (let start = 0; start < shown.length; start += HOUSES_PER_PATH) {
        dest.beginPath();
        for (const house of shown.slice(start, start + HOUSES_PER_PATH)) {
          house.pts.forEach(([e, n], i) => {
            const [x, y] = toPx(e, n);
            if (i === 0) dest.moveTo(x, y); else dest.lineTo(x, y);
          });
          dest.closePath();
        }
        paint();
      }
    };
    dest.fillStyle = CONTEXT_HOUSE;
    tracePaths(() => dest.fill());
    // Close up, each house is edged, so a row reads as its houses.
    if (k >= 1.5) {
      dest.strokeStyle = CONTEXT_HOUSE_EDGE;
      dest.lineWidth = Math.min(1, 0.25 * k);
      tracePaths(() => dest.stroke());
    }
    dest.restore();
  }

  /** Every footprint through `toPx` (and, given a `view`, only those in it), filled and edged. */
  function fillOutlines(dest, toPx, width, view = null) {
    dest.save();
    dest.fillStyle = OUTLINE_FILL;
    dest.strokeStyle = OUTLINE_STROKE;
    dest.lineWidth = width;
    dest.lineJoin = 'round';
    outlines.forEach((polygon, o) => {
      if (view && outsideView(outlineBoxes[o], view)) return;
      dest.beginPath();
      polygon.forEach(([e, n], i) => {
        const [x, y] = toPx(e, n);
        if (i === 0) dest.moveTo(x, y); else dest.lineTo(x, y);
      });
      dest.closePath();
      dest.fill();
      dest.stroke();
    });
    dest.restore();
  }

  // T-3391: the crisp window's ground, sampled from the heightfield at its own cell size.
  // Made on the first close-up and sized to the window (a few dozen KB), never the field.
  let groundCanvas = null;
  let groundImage = null;

  /** The ground under `view` at the heightfield's own cells, smoothed up to `k` px/m. */
  function drawGround(dest, view, k) {
    const eMin = Math.max(view.eMin, bounds.eMin);
    const eMax = Math.min(view.eMax, bounds.eMax);
    const nMin = Math.max(view.nMin, bounds.nMin);
    const nMax = Math.min(view.nMax, bounds.nMax);
    if (!(eMax > eMin && nMax > nMin)) return;
    const clipX = (eMin - view.eMin) * k, clipY = (view.nMax - nMax) * k;
    const clipW = (eMax - eMin) * k, clipH = (nMax - nMin) * k;
    if (!hf?.loaded) {
      dest.fillStyle = `rgb(${groundRGB(1, [0, 0, 0]).join(',')})`;
      dest.fillRect(clipX, clipY, clipW, clipH);
      return;
    }
    const cell = hf.cellM;
    const cell0 = (v, origin, last) => Math.max(0, Math.min(last, Math.floor((v - origin) / cell)));
    const cell1 = (v, origin, last) => Math.max(0, Math.min(last, Math.ceil((v - origin) / cell)));
    const c0 = cell0(eMin, hf.originE, hf.cols - 1), c1 = cell1(eMax, hf.originE, hf.cols - 1);
    const r0 = cell0(nMin, hf.originN, hf.rows - 1), r1 = cell1(nMax, hf.originN, hf.rows - 1);
    const stride = Math.max(1, Math.ceil(Math.max(c1 - c0 + 1, r1 - r0 + 1) / CRISP_GROUND_MAX));
    const cw = Math.floor((c1 - c0) / stride) + 1, ch = Math.floor((r1 - r0) / stride) + 1;
    groundCanvas ??= document.createElement('canvas');
    const gc = groundCanvas.getContext('2d');
    if (!gc) return;
    if (groundCanvas.width !== cw || groundCanvas.height !== ch || !groundImage) {
      groundCanvas.width = cw;
      groundCanvas.height = ch;
      groundImage = gc.createImageData(cw, ch);
    }
    const data = groundImage.data;
    const rgb = [0, 0, 0];
    for (let y = 0; y < ch; y++) {
      const r = Math.min(hf.rows - 1, r0 + (ch - 1 - y) * stride);
      for (let x = 0; x < cw; x++) {
        groundRGB(hf.data[r * hf.cols + Math.min(hf.cols - 1, c0 + x * stride)], rgb);
        const i = (y * cw + x) * 4;
        data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
      }
    }
    gc.putImageData(groundImage, 0, 0);
    // Each texel is a sample CENTRED on its cell, so the image overhangs the samples by half
    // a step; the clip keeps that overhang off the letterbox outside the field.
    const step = cell * stride;
    const west = hf.originE + c0 * cell - step / 2;
    const north = hf.originN + (r0 + (ch - 1) * stride) * cell + step / 2;
    dest.save();
    dest.beginPath();
    dest.rect(clipX, clipY, clipW, clipH);
    dest.clip();
    dest.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in dest) dest.imageSmoothingQuality = 'high';
    dest.drawImage(groundCanvas, 0, 0, cw, ch, (west - view.eMin) * k, (view.nMax - north) * k, cw * step * k, ch * step * k);
    dest.restore();
  }

  /** Today's streets, once, at the background's scale, for the inset and the pop-out. */
  function paintModernLayer() {
    if (!ml || !modern) return;
    modernLayer.width = Math.max(1, Math.round(fieldE * bgScale));
    modernLayer.height = Math.max(1, Math.round(fieldN * bgScale));
    ml.clearRect(0, 0, modernLayer.width, modernLayer.height);
    strokeModern(ml, (e, n) => { const p = point(e, n); return [p.x, p.y]; }, 0.9 * superK);
    modernPainted = true;
  }

  /** Stroke every modern centreline through `toPx` (and, given a `view`, only those in it). */
  function strokeModern(dest, toPx, width, view = null) {
    dest.save();
    // T-3896: over a period street map today's lines step back, so the period's read first.
    dest.strokeStyle = contextRoads.length ? MODERN_STROKE_UNDER : MODERN_STROKE;
    dest.lineWidth = contextRoads.length ? width * 0.7 : width;
    dest.lineCap = 'round';
    dest.lineJoin = 'round';
    dest.beginPath();
    for (const s of modern?.segments ?? []) {
      if (view && (s.box[2] < view.eMin || s.box[0] > view.eMax || s.box[3] < view.nMin || s.box[1] > view.nMax)) continue;
      for (let i = 0; i < s.pts.length; i += 2) {
        const [x, y] = toPx(s.pts[i], s.pts[i + 1]);
        if (i === 0) dest.moveTo(x, y); else dest.lineTo(x, y);
      }
    }
    dest.stroke();
    dest.restore();
  }

  /**
   * Today's street names, close up only (the Map app's near view): one label per street,
   * on its longest piece in the window, turned along it and kept upright.
   */
  function labelModern(dest, view, w, h) {
    if (modern) labelSegments(dest, view, w, h, modern.segments, MODERN_LABEL, 'rgba(10, 22, 28, .85)');
  }

  /** One label per named street, on its longest piece in the window (T-2741; T-3896 the period's too). */
  function labelSegments(dest, view, w, h, segments, fill, halo, fills = null, { minK = 0.5, max = Infinity } = {}) {
    const k = w / (view.eMax - view.eMin);
    if (k < minK || !segments?.length) return;
    const toPx = (e, n) => [(e - view.eMin) * k, (view.nMax - n) * k];
    const best = new Map();
    for (const s of segments) {
      if (!s.name) continue;
      if (s.box[2] < view.eMin || s.box[0] > view.eMax || s.box[3] < view.nMin || s.box[1] > view.nMax) continue;
      for (let i = 0; i + 3 < s.pts.length; i += 2) {
        const [ax, ay] = toPx(s.pts[i], s.pts[i + 1]);
        const [bx, by] = toPx(s.pts[i + 2], s.pts[i + 3]);
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (mx < 20 || mx > w - 20 || my < 12 || my > h - 12) continue;
        const len = Math.hypot(bx - ax, by - ay);
        const prev = best.get(s.name);
        if (!prev || len > prev.len) best.set(s.name, { len, mx, my, ang: Math.atan2(by - ay, bx - ax) });
      }
    }
    dest.save();
    dest.font = '600 10px ui-sans-serif, system-ui, sans-serif';
    dest.textAlign = 'center';
    dest.textBaseline = 'middle';
    dest.lineJoin = 'round';
    let placed = 0;
    for (const [name, b] of [...best].sort((x, y) => y[1].len - x[1].len)) {
      if (placed >= max) break;
      const label = name;
      if (b.len < dest.measureText(label).width + 8) continue;
      placed += 1;
      let ang = b.ang;
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;
      dest.save();
      dest.translate(b.mx, b.my);
      dest.rotate(ang);
      dest.lineWidth = 3;
      dest.strokeStyle = halo;
      dest.strokeText(label, 0, 0);
      dest.fillStyle = fills?.get(name) ?? fill;
      dest.fillText(label, 0, 0);
      dest.restore();
    }
    dest.restore();
  }

  /** The modern layer's part under a window, when the street names are showing. */
  function blitModern(dest, view, dx, dy, dw, dh) {
    if (!todayOnMaps()) return;
    if (!modernPainted) paintModernLayer();
    const eMin = Math.max(view.eMin, bounds.eMin);
    const eMax = Math.min(view.eMax, bounds.eMax);
    const nMin = Math.max(view.nMin, bounds.nMin);
    const nMax = Math.min(view.nMax, bounds.nMax);
    if (!(eMax > eMin && nMax > nMin)) return;
    const kx = dw / (view.eMax - view.eMin);
    const ky = dh / (view.nMax - view.nMin);
    dest.drawImage(modernLayer,
      (eMin - bounds.eMin) * bgScale, (bounds.nMax - nMax) * bgScale,
      (eMax - eMin) * bgScale, (nMax - nMin) * bgScale,
      dx + (eMin - view.eMin) * kx, dy + (view.nMax - nMax) * ky,
      (eMax - eMin) * kx, (nMax - nMin) * ky);
  }

  function resize() {
    if (!canvas || !ctx) return;
    const frame = window.innerWidth <= NARROW_MAX_PX ? INSET.narrow : INSET.wide;
    insetW = frame.w;
    insetH = frame.h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${insetW}px`;
    canvas.style.height = `${insetH}px`;
    canvas.width = Math.round(insetW * dpr);
    canvas.height = Math.round(insetH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The background is the whole field at a fixed scale, so a viewport change
    // cannot alter it. Paint it once; a resize only re-frames the window onto it.
    if (!bgPainted) paintBackground();
    lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    paintMap();
    if (fullOpen) { layoutFull(); paintFull(); }
  }

  /**
   * The ground the inset shows: its own pixels' worth at M_PER_PX, centred on
   * the visitor and CLAMPED to the field, so the window never runs past data
   * that exists.  A span wider than the field centres instead — the letterbox
   * case, where the frame paints OUTSIDE around what there is rather than
   * stretching the field to fill it.
   */
  function viewport() {
    const spanE = insetW * metresPerPixel;
    const spanN = insetH * metresPerPixel;
    const centre = (min, max, at, span) => (span >= max - min
      ? (min + max) / 2
      : Math.min(Math.max(at, min + span / 2), max - span / 2));
    const cE = centre(bounds.eMin, bounds.eMax, player.e, spanE);
    const cN = centre(bounds.nMin, bounds.nMax, player.n, spanN);
    return {
      eMin: cE - spanE / 2, eMax: cE + spanE / 2,
      nMin: cN - spanN / 2, nMax: cN + spanN / 2,
    };
  }

  /**
   * Blit the part of the background a window covers into a destination rect.
   * Both source and destination are derived from the window's INTERSECTION with
   * the field, so ground that does not exist is left as painted surround rather
   * than smeared out of the nearest edge pixel.
   */
  function blit(dest, view, dx, dy, dw, dh) {
    if (!bgPainted) return;
    const eMin = Math.max(view.eMin, bounds.eMin);
    const eMax = Math.min(view.eMax, bounds.eMax);
    const nMin = Math.max(view.nMin, bounds.nMin);
    const nMax = Math.min(view.nMax, bounds.nMax);
    if (!(eMax > eMin && nMax > nMin)) return;
    const kx = dw / (view.eMax - view.eMin);
    const ky = dh / (view.nMax - view.nMin);
    dest.drawImage(background,
      (eMin - bounds.eMin) * bgScale, (bounds.nMax - nMax) * bgScale,
      (eMax - eMin) * bgScale, (nMax - nMin) * bgScale,
      dx + (eMin - view.eMin) * kx, dy + (view.nMax - nMax) * ky,
      (eMax - eMin) * kx, (nMax - nMin) * ky);
  }

  /** The visitor, drawn at `x`,`y` in whatever context is being painted. */
  function marker(dest, x, y) {
    dest.save();
    dest.translate(x, y);
    dest.rotate(normalBearing(player.bearingDeg) * DEG);
    dest.beginPath();
    dest.moveTo(0, -8);
    dest.lineTo(5.2, 6);
    dest.lineTo(0, 3.5);
    dest.lineTo(-5.2, 6);
    dest.closePath();
    dest.fillStyle = '#f4b54f';
    dest.strokeStyle = '#17140c';
    dest.lineWidth = 1.4;
    dest.fill();
    dest.stroke();
    dest.restore();
  }

  /**
   * T-4031: Guide me's way ahead, stroked over a map: a dark halo under the accent line, a
   * ringed dot at its end. `toPx(e, n)` -> [x, y] in the context being painted; `k` is its
   * pixels per metre, which only thickens the line a little when the map is close up.
   */
  function strokeGuide(dest, toPx, k = 0) {
    if (!guide || guide.length < 2) return;
    const w = Math.min(3.2, Math.max(1.8, 1.6 + k));
    dest.save();
    dest.lineJoin = 'round';
    dest.lineCap = 'round';
    dest.beginPath();
    guide.forEach(([e, n], i) => { const [x, y] = toPx(e, n); if (i === 0) dest.moveTo(x, y); else dest.lineTo(x, y); });
    dest.strokeStyle = 'rgba(23, 20, 12, .85)';
    dest.lineWidth = w + 2.2;
    dest.stroke();
    dest.strokeStyle = GUIDE_LINE;
    dest.lineWidth = w;
    dest.stroke();
    const [ex, ey] = toPx(...guide[guide.length - 1]);
    dest.beginPath();
    dest.arc(ex, ey, 4, 0, Math.PI * 2);
    dest.fillStyle = GUIDE_LINE;
    dest.fill();
    dest.lineWidth = 1.4;
    dest.strokeStyle = '#17140c';
    dest.stroke();
    dest.restore();
  }

  /** T-4031: Guide me's way ahead for both maps; null clears it. Repaints at once. */
  function setGuide(points) {
    const next = Array.isArray(points) && points.length >= 2 ? points.map(([e, n]) => [e, n]) : null;
    if (!next && !guide) return;
    guide = next;
    lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    paintMap();
    if (fullOpen) paintFull();
  }

  function paintMap() {
    if (!ctx || !canvas || !mapVisible || overview?.hasAttribute('hidden')) return;
    if (!bgPainted && transitParts.size) paintBackground();   // T-4157: painted again for a part given again
    const dpr = canvas.width / insetW;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = OUTSIDE;
    ctx.fillRect(0, 0, insetW, insetH);
    const view = viewport();
    blit(ctx, view, 0, 0, insetW, insetH);
    blitModern(ctx, view, 0, 0, insetW, insetH);
    strokeGuide(ctx, (e, n) => [(e - view.eMin) / metresPerPixel, (view.nMax - n) / metresPerPixel]);
    drawMovers(ctx, (e, n) => [(e - view.eMin) / metresPerPixel, (view.nMax - n) / metresPerPixel], 1 / metresPerPixel, view);
    moversAt = performance.now();
    marker(ctx,
      (player.e - view.eMin) / metresPerPixel,
      (view.nMax - player.n) / metresPerPixel);
  }

  // ---- the pop-out: the whole field at once --------------------------------

  function layoutFull() {
    if (!fullCanvas || !fullCtx) return;
    // Room for the dialog's own chrome — head, foot, card padding — taken off
    // before the field is fitted, so the map never grows past its card.
    const availW = Math.max(120, Math.min(window.innerWidth - 56, 760));
    const availH = Math.max(120, window.innerHeight - 156);
    const scale = Math.min(availW / fieldE, availH / fieldN);
    const w = Math.max(1, Math.round(fieldE * scale));
    const h = Math.max(1, Math.round(fieldN * scale));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fullCanvas.style.width = `${w}px`;
    fullCanvas.style.height = `${h}px`;
    fullCanvas.width = Math.round(w * dpr);
    fullCanvas.height = Math.round(h * dpr);
    fullCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fullSize = { w, h };
  }

  function paintFull() {
    if (!fullCtx || !fullOpen || !fullSize.w) return;
    const { w, h } = fullSize;
    const dpr = fullCanvas.width / w;
    fullCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fullCtx.fillStyle = OUTSIDE;
    fullCtx.fillRect(0, 0, w, h);
    blit(fullCtx, bounds, 0, 0, w, h);
    blitModern(fullCtx, bounds, 0, 0, w, h);

    // Where the inset is looking, so the two maps read as one instrument.
    const view = viewport();
    const kx = w / fieldE;
    const ky = h / fieldN;
    const rx = (Math.max(view.eMin, bounds.eMin) - bounds.eMin) * kx;
    const ry = (bounds.nMax - Math.min(view.nMax, bounds.nMax)) * ky;
    fullCtx.save();
    fullCtx.strokeStyle = 'rgba(244, 181, 79, .95)';
    fullCtx.lineWidth = 1.5;
    fullCtx.strokeRect(rx, ry,
      Math.max(2, (Math.min(view.eMax, bounds.eMax) - Math.max(view.eMin, bounds.eMin)) * kx),
      Math.max(2, (Math.min(view.nMax, bounds.nMax) - Math.max(view.nMin, bounds.nMin)) * ky));
    fullCtx.restore();

    strokeGuide(fullCtx, (e, n) => [(e - bounds.eMin) * kx, (bounds.nMax - n) * ky]);
    drawMovers(fullCtx, (e, n) => [(e - bounds.eMin) * kx, (bounds.nMax - n) * ky], kx, bounds);
    marker(fullCtx, (player.e - bounds.eMin) * kx, (bounds.nMax - player.n) * ky);
    if (fullFoot) {
      fullFoot.textContent = `${formatDistance(fieldE, units)} east to west, `
        + `${formatDistance(fieldN, units)} north to south. `
        + `The box is what the small map shows.`;
    }
  }

  function setFullVisible(on) {
    const next = !!on && mapVisible;
    if (next === fullOpen) return fullOpen;
    fullOpen = next;
    full?.toggleAttribute('hidden', !fullOpen);
    if (fullOpen) {
      // The pointer is captured while walking; a dialog nobody can click is
      // not a dialog. hud.js releases it for the panel the same way.
      if (document.pointerLockElement) document.exitPointerLock?.();
      layoutFull();
      paintFull();
      fullClose?.focus();
    } else {
      openButton?.focus();
    }
    return fullOpen;
  }

  // These readouts update as often as the camera. Leave unchanged DOM nodes alone.
  function setReadout(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function setLabel(el, text) {
    if (el && el.getAttribute('aria-label') !== text) el.setAttribute('aria-label', text);
  }

  function update({ e = 0, n = 0, bearingDeg = 0 } = {}) {
    const b = normalBearing(bearingDeg);
    player = { e, n, bearingDeg: b };
    // T-2626: the needle is the instrument ring's heading tick, turned about its centre.
    if (needle) needle.style.transform = `rotate(${b}deg)`;
    setReadout(direction, cardinal(b));
    setReadout(bearingLabel, `${String(Math.round(b) % 360).padStart(3, '0')}°`);
    setLabel(compass, `Heading ${cardinal(b)}, ${Math.round(b)} degrees`);
    if (overview) setLabel(overview,
      `Overview map. Position east ${formatDistance(e, units)}, north ${formatDistance(n, units)}; heading ${cardinal(b)}.`);

    if (Math.hypot(e - lastStreet.e, n - lastStreet.n) > 0.35
        || Math.abs(b - lastStreet.bearingDeg) > 2) {
      streetState = streets?.status?.(e, n, b) ?? null;
      eraState = eraWhere?.at?.(e, n, b) ?? null;
      todayState = withLotNumber(modern?.at?.(e, n) ?? null, eraState);
      paintStreet();
      lastStreet = { e, n, bearingDeg: b };
    }

    if (Math.hypot(e - lastPaint.e, n - lastPaint.n) > 0.08
        || Math.abs(b - lastPaint.bearingDeg) > 0.35
        || (movers && performance.now() - moversAt > 1000)) {
      paintMap();
      if (fullOpen) paintFull();
      lastPaint = { e, n, bearingDeg: b };
    }
  }

  /**
   * T-2741: the readout under the compass — the street in the scene's own year, and the
   * street and house number there today. 1812 has no streets; it says so and still gives
   * today's. 1835 also says the next cross street ahead (streets.js `status`).
   */
  function paintStreet() {
    const show = streetVisible;
    streetReadout?.toggleAttribute('hidden', !show);
    // The instrument ring watches aria-pressed. Writing the same value still
    // queues a layout on each street update, including when walking straight.
    if (streetToggle && streetToggle.getAttribute('aria-pressed') !== String(show)) {
      streetToggle.setAttribute('aria-pressed', String(show));
    }
    if (!show) return;
    const era = eraState?.address ?? eraState?.place ?? (eraWhere?.empty ? 'no streets yet' : 'no street here');
    // Until today's streets have loaded, a dash rather than a claim that there are none.
    const today = modern ? todayText(todayState, modern.covers?.(player.e, player.n) ?? true) : '—';
    setReadout(streetHistoric, era);
    setReadout(streetModern, today);

    const upcoming = streetState?.mode === 'on' ? streetState.upcoming : null;
    if (streetApproach) {
      const text = upcoming
        ? `Approaching ${upcoming.street.name_1835} · ${formatDistance(upcoming.ahead_m, units)}`
        : '';
      setReadout(streetApproach, text);
      streetApproach.toggleAttribute('hidden', !text);
    }
    // A street record may carry no modern name: `market_north` does, because N Wacker
    // Drive north of the river is the riverside drive and not that line (T-0451). Say
    // the 1835 name alone rather than reading the word "null" out to a screen reader.
    const upcomingModern = upcoming?.street?.name_2026;
    const approachLabel = upcoming
      ? `. Approaching ${upcoming.street.name_1835}${upcomingModern ? `, today ${upcomingModern}` : ''}, in ${formatDistance(upcoming.ahead_m, units)}.`
      : '';
    setLabel(streetReadout,
      `In ${year}: ${era}. Today: ${today}${approachLabel}`);
  }

  /** Today's streets, once they have loaded (main.js fetches them after the scene). */
  function setModern(m) {
    modern = m ?? null;
    modernPainted = false;
    lastStreet = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    update(player);
  }

  function setWhere(w) {
    eraWhere = w ?? null;
    lastStreet = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    update(player);
  }

  function setCompassVisible(on) {
    compassVisible = !!on;
    compass?.toggleAttribute('hidden', !compassVisible);
    return compassVisible;
  }

  function setMapVisible(on) {
    mapVisible = !!on;
    overview?.toggleAttribute('hidden', !mapVisible);
    // Switching the map off switches off BOTH of it. A pop-out left standing
    // over a hidden inset is the setting not being obeyed.
    if (!mapVisible) setFullVisible(false);
    if (mapVisible) {
      lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
      paintMap();
    }
    return mapVisible;
  }

  function setStreetVisible(on) {
    streetVisible = !!on;
    paintStreet();
    // Today's streets on the maps follow the same switch.
    lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    paintMap();
    if (fullOpen) paintFull();
    return streetVisible;
  }

  function setUnits(value) {
    units = normalUnitSystem(value);
    // Repaint text and accessibility labels immediately; the player may be
    // standing still, so the normal movement threshold would not do it for us.
    lastStreet = { e: Infinity, n: Infinity, bearingDeg: Infinity };
    update(player);
    return units;
  }

  // T-2626: the instrument opens the Map app (a stub that opens this pop-out until the
  // Map app lands), so the wiring is one line to change; without one, the pop-out itself.
  openButton?.addEventListener('click', () => (onOpen && !fullOpen ? onOpen() : setFullVisible(!fullOpen)));
  fullClose?.addEventListener('click', () => setFullVisible(false));
  // The backdrop, but not the card standing on it.
  full?.addEventListener('click', (e) => {
    if (e.target === full) setFullVisible(false);
  });
  // `m` for the map, and Escape to put it away. The typing test is imported
  // rather than rewritten: pointerlock.js owns the one definition of "a text
  // field has focus", and a second opinion here is how W-A-S-D once walked the
  // camera off while somebody typed a building's name.
  window.addEventListener('keydown', (e) => {
    // A synthetic event can arrive without a `key`, and an uncaught TypeError
    // in a keydown listener is a pageerror, which is a release gate.
    if (!e.key || isTyping(e.target)) return;
    if (e.key === 'Escape') { if (fullOpen) setFullVisible(false); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // T-2654: M opens the Navigator's Map, as the instrument does; the pop-out without one.
    if (e.key.toLowerCase() === 'm') { e.preventDefault(); if (onOpen && !fullOpen) onOpen(); else setFullVisible(!fullOpen); }
  });

  window.addEventListener('resize', resize);
  resize();
  // Expert mode brings today's lines back onto the maps (todayOnMaps), so a switch repaints them.
  if (periodMaps && typeof MutationObserver === 'function' && document.documentElement) {
    new MutationObserver(() => {
      lastPaint = { e: Infinity, n: Infinity, bearingDeg: Infinity };
      paintMap();
      if (fullOpen) paintFull();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-researcher-mode'] });
  }

  return {
    bounds,
    update,
    // T-2654: what the Navigator's Map app draws with — the same whole-field picture,
    // the same arrow and the same footprints — so the device and the inset agree.
    outlines,
    get player() { return { ...player }; },
    field() { return { ...bounds, widthM: fieldE, depthM: fieldN }; },
    /** Paint the whole field into `dest` (already scaled to CSS px), `w` x `h`. */
    drawField(dest, w, h) {
      if (!bgPainted) paintBackground();
      dest.fillStyle = OUTSIDE;
      dest.fillRect(0, 0, w, h);
      blit(dest, bounds, 0, 0, w, h);
      blitModern(dest, bounds, 0, 0, w, h);
    },
    /** Paint the window `view` ({ eMin, eMax, nMin, nMax }, metres) of the field into `dest`.
     *  T-2741: with the street names on, today's streets are stroked over it (crisp at any
     *  zoom, so not the inset's layer) and, close up, named. */
    drawView(dest, view, w, h, { key = true } = {}) {
      if (!bgPainted) paintBackground();
      dest.fillStyle = OUTSIDE;
      dest.fillRect(0, 0, w, h);
      const k = w / (view.eMax - view.eMin);
      // T-3391: past the background's own detail the window is drawn, not blown up.
      if (!floorPlan && k > bgScale * CRISP_OVER) {
        const toPx = (e, n) => [(e - view.eMin) * k, (view.nMax - n) * k];
        drawGround(dest, view, k);
        drawContext(dest, toPx, k, view);
        strokeStreets(dest, toPx, Math.min(2.4, Math.max(0.9, 1.1 * k)), view);
        fillOutlines(dest, toPx, Math.min(1.2, Math.max(0.6, 0.8 * k)), view);
      } else {
        blit(dest, view, 0, 0, w, h);
      }
      if (streetVisible) labelSegments(dest, view, w, h, contextRoads, CONTEXT_LABEL, 'rgba(36, 26, 14, .88)');
      // The period's own street names: close up every one that fits, and on the whole field a
      // few of the longest, so the map says where things are (the teen playtest: "no labels").
      if (streetVisible && periodSegments.length) {
        labelSegments(dest, view, w, h, k < 0.5 ? periodSegments : periodPieces, CONTEXT_LABEL, 'rgba(36, 26, 14, .88)', null,
          k < 0.5 ? { minK: 0, max: 5 } : undefined);
      }
      if (todayOnMaps()) {
        strokeModern(dest, (e, n) => [(e - view.eMin) * k, (view.nMax - n) * k], 1.2, view);
        labelModern(dest, view, w, h);
      }
      // T-3898: the lines at the screen's own scale, over today's streets (blown up from the
      // background they would be a fraction of a pixel wide on the whole field).
      drawTransit(dest, (e, n) => [(e - view.eMin) * k, (view.nMax - n) * k], k, view);
      if (streetVisible) labelTransit(dest, view, w, h);
      // T-4157: the trains where they are, named close up
      drawMovers(dest, (e, n) => [(e - view.eMin) * k, (view.nMax - n) * k], k, view, streetVisible && k >= 0.6);
      // T-4157: the Map app lists the key under its map instead (`key: false`), clear of the lines
      if (streetVisible && key) drawTransitKey(dest, w, h);
    },
    drawMarker(dest, x, y) { marker(dest, x, y); },
    setGuide,
    /** T-4031: stroke Guide me's way over a map the caller paints (the Map app). */
    drawGuide(dest, toPx, k = 0) { strokeGuide(dest, toPx, k); },
    get guide() { return guide ? guide.map(([e, n]) => [e, n]) : null; },
    setCompassVisible,
    setMapVisible,
    setStreetVisible,
    setModern,
    setWhere,
    setTransit,
    setMovers,
    get transitLines() { return transit?.lines.length ?? 0; },
    /** T-4157: the transit key's rows ({ label, colour, dash, stop, shape }), for a key drawn outside the map. */
    get transitKey() { return transit?.key ?? []; },
    setFullVisible,
    setUnits,
    get compassVisible() { return compassVisible; },
    get mapVisible() { return mapVisible; },
    get fullOpen() { return fullOpen; },
    get streetVisible() { return streetVisible; },
    get units() { return units; },
    get streetState() { return streetState; },
    /** T-2741: the scene year's place (where.js) and today's (modern-streets.js). */
    get eraState() { return eraState; },
    get todayState() { return todayState; },
    get modernLoaded() { return !!modern; },
    /** T-2650: the scene draws no streets of its own year (1812), for the Confidence view's overlays. */
    get eraEmpty() { return !!eraWhere?.empty; },
    snapshot() {
      return {
        ...player, compassVisible, mapVisible, streetVisible, streetState, eraState, todayState, units,
        bounds: { ...bounds },
        // The window, so a test can assert that it MOVES and that it CLAMPS
        // without reading pixels back out of a canvas.
        inset: { w: insetW, h: insetH, mPerPx: M_PER_PX },
        viewport: viewport(),
        fullOpen,
      };
    },
  };
}
