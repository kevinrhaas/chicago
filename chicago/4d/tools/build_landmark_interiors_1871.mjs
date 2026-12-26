#!/usr/bin/env node
/**
 * T-4086/T-4087/T-4088/T-4090: the authored interiors of the 1871 landmarks, written as interior plans
 * (interior-plan/1, docs/INTERIORS.md) into interiors/landmarks/, with the register
 * interiors/landmarks/1871.json that the page reads (interior-entry.js landmark rows).
 *
 *   node tools/build_landmark_interiors_1871.mjs [--check]     (from chicago/4d)
 *
 * --check writes nothing and fails where a written file differs from what this would write.
 *
 * A landmark's rooms are drawn inside its exterior's walls: the plan's footprint is the
 * landmark's (data/structures/<id>.json footprint.polygon) less WALL_M on every side, the depth
 * of the exterior's door and window reveals (generators/archetypes/landmark_1871.py
 * opening_fill, 0.30 m), so the rooms' outer walls stand behind the reveals and every street
 * window and door of the exterior opens into a room. Every opening is placed from the
 * exterior's own bays (its sidecar's form.composition), so the windows inside are the windows
 * outside.
 */
import { palmerHouse } from '../interiors/lib/palmer-house.mjs';
import { shermanHouse } from '../interiors/lib/sherman-house.mjs';
import { tremontHouse } from '../interiors/lib/tremont-house.mjs';
import { crosbyLamps } from '../interiors/lib/crosby-decor.mjs';
import { courtHouse, chamberOfCommerce } from '../interiors/lib/civic-1871.mjs';
import { pumpingStation, galenaElevator, olearyCottage, olearyBarn } from '../interiors/lib/works-1871.mjs';
import { firstNationalBank, fieldLeiter } from '../interiors/lib/commerce-1871.mjs';
import { secondPresbyterian, stMichaels } from '../interiors/lib/church-1871.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePlan, SCHEMA } from '../interiors/lib/plan.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'interiors', 'landmarks');
const CHECK = process.argv.includes('--check');
const library = JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/library/rooms-1871.json'), 'utf8'));
const trades = JSON.parse(fs.readFileSync(path.join(ROOT, 'interiors/library/trades-1871.json'), 'utf8'));
const sidecarOf = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/structures', `${id}.json`), 'utf8'));

/** The exterior's door and window reveals are this deep; the rooms stand behind them. */
export const WALL_M = 0.32;
const r3 = (v) => Math.round(v * 1000) / 1000;
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map((p) => p.map(r3));
const mirror = (poly) => poly.map(([x, z]) => [r3(-x), z]).reverse();

// --- Crosby's Opera House ------------------------------------------------------------------------

const TRIBUNE = 'chicago_tribune_1871_09_29_crosbys_opera_house';
const SHEAHAN = 'sheahan_1866_03_crosbys_opera_house';
const LESLIE = 'leslies_1866_11_10_crosbys_opera_house_interior';
const ANDREAS = 'andreas_1885_v2_buildings';
const STEREO = 'loc_stereo_1s47902_crosbys_opera_house';

function crosbys() {
  const id = 'crosbys_opera_house_1871';
  const sc = sidecarOf(id);
  const block = sc.phases[0].form.composition.value.blocks[0];
  const [u0, v0, u1, v1] = block.box;
  const W = r3(u1 - u0 - 2 * WALL_M), D = r3(v1 - v0 - 2 * WALL_M), X = W / 2, Z = D / 2, F = -Z;
  const cu = (u0 + u1) / 2;
  // the exterior's face S runs west to east (s from the west end); the plan's x runs the other
  // way when its front faces south (landmark.mjs planToFootprint: u = cu - x)
  const xOf = (s) => r3(cu - s);
  const storeys = block.storeys;                         // 5.6, 4.6, 4.3, 4.0
  const floors = storeys.reduce((a, h) => [...a, a[a.length - 1] + h], [0]);
  const levels = storeys.map((h, i) => ({ index: i, floor_m: r3(floors[i]), height_m: h }));
  const CEIL = storeys.map((h) => r3(h - 0.3));

  // where things stand (plan metres)
  const HALL = 2.1;          // the entrance hall, inside the pilasters either side of the great door
  const SPLIT = 12.41;       // the shops' party walls, midway between bays 2 and 3 (and 9 and 10)
  const SIDE = 14;           // the auditorium's tiers out to here; stairs and passages beyond
  const WELL = 9;            // the parquet, and the open well of the house over it
  const Z_SHOP = -12, Z_FOYER = -8, Z_ARM = 9, Z_PROSC = 13;
  // The scene rooms open at floor level. Six steps on each side reach the boards.
  const STAGE_M = 1.1;
  // The house is a horseshoe: Leslie's (1866) sweeps each circle round the back of the parquet in
  // one curve and runs its arms straight to the boxes. The curve's own radii are not given: half an
  // ellipse from arm to arm, its back where the well's back stood (reconstructed).
  const SHOE = { z: 3, back: -2, sides: 8 };
  const shoe = Array.from({ length: SHOE.sides + 1 }, (_, i) => {
    const t = Math.PI * i / SHOE.sides;
    return [i === SHOE.sides ? -WELL : WELL * Math.cos(t), SHOE.z - (SHOE.z - SHOE.back) * Math.sin(t)];
  });
  /** The well's half width at z (the parquet's rows stop inside it). */
  const shoeHalf = (z) => (z >= SHOE.z ? WELL : WELL * Math.sqrt(Math.max(0, 1 - ((SHOE.z - z) / (SHOE.z - SHOE.back)) ** 2)));
  const wellPoly = [[WELL, Z_PROSC], [-WELL, Z_PROSC], ...shoe.slice().reverse()];
  // the tiers' inner edge, from the west arm's end round the back of the house to the east arm's.
  // Leslie's (1866) stops each circle short of the stack of boxes, the upper shorter than the lower,
  // with a tall panelled wall between (crosby-decor.mjs draws its panels): ARM is each level's end
  const ARM = [Z_ARM, 7, 5];
  const frontAt = (L) => [[WELL, ARM[L]], ...shoe, [-WELL, ARM[L]]];
  const tierAt = (L) => [[SIDE, ARM[L]], ...frontAt(L), [-SIDE, ARM[L]], [-SIDE, Z_FOYER], [SIDE, Z_FOYER]];
  const front = frontAt(0), tierPoly = tierAt(0);
  const frontL = [[-SPLIT, F], [SPLIT, F], [SPLIT, Z_SHOP], [SIDE, Z_SHOP], [SIDE, Z_FOYER], [-SIDE, Z_FOYER], [-SIDE, Z_SHOP], [-SPLIT, Z_SHOP]];

  const rooms = [], portals = [], stairs = [], seats = [];
  const src = (grade, sources) => ({ grade, sources });
  const REC = src('reconstructed', []);
  const room = (rid, level, kind, polygon, ceiling, extra = {}) => rooms.push({
    id: rid, level, kind, polygon: polygon.map((p) => p.map(r3)), ceiling: { form: 'flat', ...ceiling }, ...REC, ...extra });
  let pn = 0;
  const portal = (kind, a, b, edge, extra = {}) => portals.push({
    id: `p${++pn}`, kind, rooms: [a, b], edge: edge.map((p) => p.map(r3)),
    sill_m: 0, head_m: 2.4, state: kind === 'window' || kind === 'void' || kind === 'open' || kind === 'archway' ? 'fixed' : 'open',
    ...REC, ...extra });

  // --- level 0: the shops on Washington Street, the entrance hall, foyer, parquet and stage
  const L0 = CEIL[0];
  room('entrance_hall', 0, 'theatre_lobby', rect(-HALL, F, HALL, Z_SHOP), { form: 'coved', height_m: L0, cove_m: 0.45 },
    src('inferred', [STEREO, ANDREAS]));
  const shops = [
    ['shop_bauer', SPLIT, X, 'J. Bauer & Co., music and musical instruments'],
    ['shop_root_cady', HALL, SPLIT, 'Root & Cady, music publishers'],
    ['shop_kimball_pianos', -SPLIT, -HALL, "W. W. Kimball's piano rooms"],
    ['shop_kimball', -X, -SPLIT, 'W. W. Kimball, pianos and organs'],
  ];
  for (const [rid, x0, x1, label] of shops) room(rid, 0, 'sales_room', rect(x0, F, x1, Z_SHOP), { height_m: L0 }, { label, ...src('inferred', [STEREO]) });
  room('foyer', 0, 'theatre_lobby', rect(-SIDE, Z_SHOP, SIDE, Z_FOYER), { form: 'coved', height_m: L0, cove_m: 0.45 });
  room('parquet', 0, 'auditorium', wellPoly, { form: 'coved', height_m: 17.8, cove_m: 1.6 },
    { spans_levels: 3, ...src('inferred', [LESLIE, ANDREAS]) });
  room('parquet_circle', 0, 'auditorium', tierPoly, { height_m: L0 }, { label: 'Dress circle', ...src('inferred', [LESLIE]) });
  room('stage', 0, 'stage', rect(-SIDE, Z_PROSC, SIDE, Z), { form: 'open_joists', height_m: 17.5 },
    { spans_levels: 3, platform: { half_width_m: 10.8, height_m: STAGE_M, risers: 6, tread_m: 0.32 },
      ...src('inferred', [LESLIE, TRIBUNE]) });
  for (const side of [1, -1]) {
    const w = side > 0 ? 'w' : 'e', P = (poly) => (side > 0 ? poly : mirror(poly));
    for (let L = 0; L < 4; L++) room(`stair_${w}${L}`, L, 'theatre_stair', P(rect(SIDE, Z_SHOP, X, 0)), { height_m: CEIL[L] });
    for (let L = 0; L < 3; L++) {
      room(`box_${w}${L}`, L, 'opera_box', P(rect(WELL, Z_ARM, SIDE, Z_PROSC)), { height_m: L === 0 ? 4.6 : CEIL[L] },
        { label: 'Proscenium box', ...src('inferred', [LESLIE]) });
      room(`passage_${w}${L}`, L, L === 0 ? 'scene_room' : 'theatre_passage', P(rect(SIDE, 0, X, Z)), { height_m: CEIL[L] });
    }
  }
  // --- levels 1 and 2: the balcony circle and family circle round the well, the front rooms
  room('dress_circle', 1, 'theatre_tier', tierAt(1), { height_m: CEIL[1] }, { label: 'Balcony circle', ...src('inferred', [LESLIE]) });
  room('family_circle', 2, 'theatre_tier', tierAt(2), { height_m: CEIL[2] }, { label: 'Family circle', ...src('inferred', [LESLIE]) });
  room('saloon', 1, 'theatre_saloon', frontL, { form: 'coved', height_m: CEIL[1], cove_m: 0.35 });
  // T-4087: the offices over the saloon, off a hall behind them; the partitions stand between the
  // Washington Street windows
  const HALL2 = -14.2, OFF2 = 5.32;
  room('office_hall', 2, 'theatre_passage', [[-12.41, HALL2], [12.41, HALL2], [12.41, -12], [14, -12], [14, -8], [-14, -8], [-14, -12], [-12.41, -12]],
    { height_m: CEIL[2] }, { label: 'Office hall' });
  for (const [rid, x0, x1, label] of [['office_f1', OFF2, 12.41, 'Offices'], ['office_f2', -OFF2, OFF2, 'Opera House offices'], ['office_f3', -12.41, -OFF2, 'Offices']]) {
    room(rid, 2, 'let_office', rect(x0, F, x1, HALL2), { form: 'coved', height_m: CEIL[2], cove_m: 0.3 }, { label, ...src('inferred', [SHEAHAN]) });
  }
  // --- level 3: the art gallery over the front, the studios either side. Andreas (vol. 2, p. 559):
  // "Mr. Atkins opened a gallery for the exhibition and sale of paintings in Crosby's Opera House,
  // which continued in successful operation until the time of the fire"
  // Sheahan (March 1866) gives "studios and a 30 by 60 foot gallery" on the fourth floor: the gallery
  // is drawn 60 feet along the front and 30 deep, behind a hall from the stairs
  const GX = r3(30 * 0.3048), GZ = r3(F + 30 * 0.3048);
  room('art_gallery', 3, 'picture_gallery', rect(-GX, F, GX, GZ), { form: 'coved', height_m: CEIL[3], cove_m: 0.5 },
    { label: "Atkins's art gallery", ...src('inferred', [SHEAHAN, ANDREAS]) });
  room('gallery_hall', 3, 'theatre_passage', [[-SPLIT, GZ], [SPLIT, GZ], [SPLIT, Z_SHOP], [SIDE, Z_SHOP], [SIDE, Z_FOYER], [-SIDE, Z_FOYER], [-SIDE, Z_SHOP], [-SPLIT, Z_SHOP]],
    { height_m: CEIL[3] }, { label: 'Gallery hall' });
  for (const side of [1, -1]) {
    const w = side > 0 ? 'w' : 'e', P = (poly) => (side > 0 ? poly : mirror(poly));
    room(`office_${w}1`, 1, 'let_office', P(rect(SPLIT, F, X, Z_SHOP)), { height_m: CEIL[1] }, { label: 'Offices' });
    room(`office_${w}2`, 2, 'let_office', P(rect(SPLIT, F, X, Z_SHOP)), { height_m: CEIL[2] }, { label: 'Offices' });
    // Andreas (vol. 2, pp. 560-561): J. F. Gookins's studio was in the Opera House "where the great
    // fire found him"; C. Highwood's was the second opened there
    room(`studio_${w}3`, 3, 'studio', P([[GX, F], [X, F], [X, Z_SHOP], [SPLIT, Z_SHOP], [SPLIT, GZ], [GX, GZ]]), { height_m: CEIL[3] },
      { label: side > 0 ? "J. F. Gookins's studio" : "C. Highwood's studio", ...src(side > 0 ? 'attested' : 'inferred', [ANDREAS]) });
  }

  // --- the way in, and the doors between
  const door = (a, b, edge, kind = 'doorway', head = 2.6) => portal(kind, a, b, edge, { head_m: head });
  const faceS = block.faces.S, arch = faceS.portal;
  const centre = xOf(arch.s);
  portal('street_door', 'entrance_hall', 'outside', [[centre - arch.w / 2, F], [centre + arch.w / 2, F]], { head_m: arch.door_h, state: 'closed', ...src('inferred', [STEREO]) });
  door('entrance_hall', 'foyer', [[-HALL, Z_SHOP], [HALL, Z_SHOP]], 'archway', 3.6);
  door('shop_root_cady', 'foyer', [[6, Z_SHOP], [7.2, Z_SHOP]]);
  door('shop_kimball_pianos', 'foyer', [[-7.2, Z_SHOP], [-6, Z_SHOP]]);
  door('foyer', 'parquet_circle', [[-2, Z_FOYER], [2, Z_FOYER]], 'archway', 3.4);
  // the parquet circle is the parquet's own floor under the balcony circle: no wall between
  for (let i = 0; i < front.length - 1; i++) portal('open', 'parquet_circle', 'parquet', [front[i], front[i + 1]], { head_m: L0 });
  // the proscenium: the stage seen over the footlights, not walked onto from the house
  portal('void', 'parquet', 'stage', [[-WELL, Z_PROSC], [WELL, Z_PROSC]], { sill_m: 0, head_m: 11.0, ...src('inferred', [LESLIE]) });
  for (let L = 1; L <= 2; L++) {
    const tier = L === 1 ? 'dress_circle' : 'family_circle', below = L === 1 ? 'saloon' : 'office_hall';
    // the circle's front: a balustrade over the parquet
    const edge = frontAt(L);
    for (let i = 0; i < edge.length - 1; i++) portal('void', tier, 'parquet', [edge[i], edge[i + 1]], { sill_m: 0.95, head_m: CEIL[L], ...src('inferred', [LESLIE]) });
    door(below, tier, [[4.4, Z_FOYER], [6, Z_FOYER]]);
    door(below, tier, [[-6, Z_FOYER], [-4.4, Z_FOYER]]);
  }
  door('gallery_hall', 'art_gallery', [[-1.2, GZ], [1.2, GZ]], 'archway', 3.0);
  for (const x of [8.9, -0.6, -8.9]) door(x > 5 ? 'office_f1' : x < -5 ? 'office_f3' : 'office_f2', 'office_hall', [[x - 0.6, HALL2], [x + 0.6, HALL2]]);
  for (const side of [1, -1]) {
    const w = side > 0 ? 'w' : 'e', S = (edge) => (side > 0 ? edge : edge.map(([x, z]) => [-x, z]).reverse());
    door(`stair_${w}0`, 'foyer', S([[SIDE, -9.2], [SIDE, -10.8]]), 'archway', 3.4);
    door(side > 0 ? 'shop_bauer' : 'shop_kimball', `stair_${w}0`, S([[16, Z_SHOP], [17.2, Z_SHOP]]));
    door(side > 0 ? 'stair_w1' : 'stair_e1', 'saloon', S([[SIDE, -9.2], [SIDE, -10.8]]), 'archway', 3.0);
    door(`stair_${w}2`, 'office_hall', S([[SIDE, -9.2], [SIDE, -10.8]]), 'archway', 3.0);
    door(`stair_${w}3`, 'gallery_hall', S([[SIDE, -9.2], [SIDE, -10.8]]), 'archway', 3.0);
    door(`studio_${w}3`, 'gallery_hall', S([[10.3, GZ], [11.3, GZ]]));
    door(`office_${w}1`, `stair_${w}1`, S([[17.8, Z_SHOP], [19, Z_SHOP]]));
    door(`office_${w}2`, `stair_${w}2`, S([[17.8, Z_SHOP], [19, Z_SHOP]]));
    door(`studio_${w}3`, `stair_${w}3`, S([[17.8, Z_SHOP], [19, Z_SHOP]]));
    door(`stair_${w}1`, 'dress_circle', S([[SIDE, -3.4], [SIDE, -5]]));
    door(`stair_${w}2`, 'family_circle', S([[SIDE, -3.4], [SIDE, -5]]));
    for (let L = 0; L < 3; L++) {
      door(`stair_${w}${L}`, `passage_${w}${L}`, S([[17.8, 0], [19, 0]]));
      door(`passage_${w}${L}`, `box_${w}${L}`, S([[SIDE, 11.5], [SIDE, 10.5]]));
      portal('void', `box_${w}${L}`, 'parquet', S([[WELL, Z_PROSC - 0.4], [WELL, Z_ARM + 0.4]]), { sill_m: 0.95, head_m: L === 0 ? 3.6 : r3(CEIL[L] - 0.4), ...src('inferred', [LESLIE]) });
    }
    door(`passage_${w}0`, 'stage', S([[SIDE, 16.2], [SIDE, 15]]), 'doorway', 2.8);
    // the stairs: up the outer side, back down the inner, up the outer again
    const flight = (L, x0, x1, z0, z1, risers) => stairs.push({
      id: `s_${w}${L}${L + 1}`, from: { level: L, room: `stair_${w}${L}` }, to: { level: L + 1, room: `stair_${w}${L + 1}` },
      polygon: side > 0 ? rect(x0, z0, x1, z1) : mirror(rect(x0, z0, x1, z1)), width_m: r3(x1 - x0), risers, tread_m: 0.28, ...REC });
    flight(0, 19.5, 21.5, -10.5, -1.5, 30);
    flight(1, 15.2, 17.2, -10.5, -2.5, 25);
    flight(2, 19.5, 21.5, -10.5, -2.5, 23);
  }

  // --- the windows: every bay of the Washington Street front, storey by storey, where the
  // exterior draws it (its sidecar's faces.S); bay 6's ground storey is the great door
  const bays = faceS.bays.at;
  const owner = (level, x) => {
    const inPoly = (poly) => { const xs = poly.map((p) => p[0]); return x >= Math.min(...xs) - 1e-6 && x <= Math.max(...xs) + 1e-6; };
    for (const r of rooms) if (r.level === level && r.polygon.some((p) => Math.abs(p[1] - F) < 1e-6) && inPoly(r.polygon.filter((p) => Math.abs(p[1] - F) < 1e-6))) return r.id;
    return null;
  };
  bays.forEach((s, b) => storeys.forEach((_, L) => {
    const ov = (faceS.override ?? []).find((o) => o.bays.includes(b) && o.storeys.includes(L));
    const o = { ...faceS.storeys[L], ...(ov ?? {}) };
    const inArch = faceS.skip.some(([bay, level]) => bay === b && level === L);
    if ((inArch && L === 0) || o.kind.startsWith('door')) return;
    if (inArch) {
      // One glazed arch over the leaves. Keep the saloon's 0.9 m sill.
      o.w = arch.w;
      o.sill = 0.9;
      o.h = arch.h - floors[L] - o.sill;
    }
    const x = inArch ? centre : xOf(faceS.storeys[L].bays?.at[b] ?? s);
    const a = x + o.w / 2, c = x - o.w / 2;
    const rid = owner(L, a) === owner(L, c) ? owner(L, x) : null;
    if (!rid) throw Error(`crosbys: bay ${b} storey ${L} (x ${x}) falls across a party wall`);
    portal('window', rid, 'outside', [[a, F], [c, F]], { sill_m: o.sill, head_m: r3(o.sill + o.h), ...src('inferred', [STEREO]) });
  }));

  // The Tribune counts 350 crimson chairs. Reconstruct their rows with
  // a central aisle and shorter ranks at the curved rear of the parquet.
  const SEAT = { piece: 'settee', d: 0.5, rowM: 0.95, h: 0.9 };
  // 350 chairs (the Tribune's count): sixteen a side in a full row, fewer where the horseshoe closes
  const ranks = [16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 15];
  for (const [row, count] of ranks.entries()) {
    // a row holds what the horseshoe leaves it: its back corners stand clear of the well's curve
    const zr = -1.1 + row * SEAT.rowM, fits = Math.floor((shoeHalf(zr - 0.26) - 0.2 - 0.94 - 0.235) / 0.48) + 1;
    for (const side of [-1, 1]) for (let i = 0; i < Math.min(count, fits); i++) {
      seats.push({ id: 'parquet_chair_' + seats.length, room: 'parquet', group: 'seating',
        piece: 'parlor_chair', anchor: 'centre', at: [r3(side * (0.94 + i * 0.48)), r3(zr)],
        floor_m: 0, facing_deg: 90, footprint: [0.47, 0.52], height_m: 0.92, blocks: true,
        tags: ['chair', 'upholstered'], grade: 'reconstructed', sources: [TRIBUNE], basis: 'reconstructed' });
    }
  }
  let sn = 0;
  const seat = (rid, floor_m, x0, x1, z, facing_deg) => {
    const len = x1 - x0;
    if (len < 1.2) return;
    const n = Math.max(1, Math.ceil(len / 3.0)), w = len / n;
    for (let k = 0; k < n; k++) {
      const cx = x0 + w * (k + 0.5);
      const at = facing_deg === 90 || facing_deg === 270 ? [cx, z] : [z, cx];
      seats.push({ id: `${rid}_seat${++sn}`, room: rid, group: 'seating', piece: SEAT.piece, anchor: 'centre', at: at.map(r3), floor_m: r3(floor_m),
        facing_deg, footprint: [r3(w - 0.06), SEAT.d], height_m: SEAT.h, blocks: true, tags: ['settee', 'upholstered'],
        grade: 'reconstructed', sources: [], basis: 'reconstructed' });
    }
  };
  // the parquet circle and the two circles: rows behind the front, the arms' rows facing in
  const tierRows = (rid, floor_m, rows, arm = Z_ARM) => {
    for (let k = 0; k < rows; k++) {
      const z = -2.9 - k * SEAT.rowM;
      seat(rid, floor_m, -SIDE + 1.2, -2.6, z, 90);
      seat(rid, floor_m, 2.6, SIDE - 1.2, z, 90);
    }
    for (const side of [1, -1]) for (let k = 0; k < Math.min(rows, 3); k++) {
      const x = side * (WELL + 0.9 + k * SEAT.rowM);
      seat(rid, floor_m, 1.6, arm - 0.8, x, side > 0 ? 180 : 0);
    }
  };
  tierRows('parquet_circle', 0, 3);
  tierRows('dress_circle', levels[1].floor_m, 4, ARM[1]);
  tierRows('family_circle', levels[2].floor_m, 4, ARM[2]);

  // T-4087: the gallery, the studios and the offices. Settees down the gallery's middle and the
  // dealer's desk by its door; the studios' couches and shelves (their easels and model stands are
  // drawn by crosby-rooms-decor.mjs); the offices' desks, safes and presses. All reconstructed.
  const put = (rid, sid, piece, at, facing_deg, footprint, height_m, tags = []) => seats.push({ id: `${rid}_${sid}`, room: rid, group: 'authored',
    piece, anchor: 'centre', at: at.map(r3), floor_m: levels[rooms.find((r) => r.id === rid).level].floor_m, facing_deg, footprint, height_m,
    blocks: true, tags, grade: 'reconstructed', sources: [], basis: 'reconstructed' });
  put('art_gallery', 'settee_w', 'settee', [-0.45, -22.6], 180, [2.4, 0.7], 0.9, ['settee']);
  put('art_gallery', 'settee_e', 'settee', [0.45, -22.6], 0, [2.4, 0.7], 0.9, ['settee']);
  put('gallery_hall', 'dealer_desk', 'writing_desk', [11.2, -9.0], 270, [1.2, 0.6], 1.1, ['desk']);
  put('gallery_hall', 'dealer_chair', 'chair', [11.2, -8.45], 270, [0.45, 0.45], 0.9, ['chair']);
  for (const x of [-6, 6]) put('gallery_hall', `bench_${x < 0 ? 'e' : 'w'}`, 'settee', [x, -8.5], 90, [2.0, 0.6], 0.9, ['settee']);
  for (const side of [1, -1]) {
    const w = side > 0 ? 'w' : 'e', sx = (x) => side * x;
    put(`studio_${w}3`, 'couch', 'sofa', [sx(21.9), -16.0], side > 0 ? 180 : 0, [2.0, 0.8], 0.9, ['sofa']);
    put(`studio_${w}3`, 'shelves', 'bookcase', [sx(15.0), -12.35], 270, [1.6, 0.45], 2.1, ['bookcase']);
    put(`studio_${w}3`, 'paint_table', 'work_table', [sx(15.6), -25.6], 270, [1.4, 0.7], 0.8, ['table']);
    put(`studio_${w}3`, 'stool', 'high_stool', [sx(18.0), -21.2], 270, [0.4, 0.4], 0.75, ['stool']);
    for (const [rid, L] of [[`office_${w}1`, 1], [`office_${w}2`, 2]]) {
      put(rid, 'desk_a', 'office_desk', [sx(15.2), -23.5], 270, [1.5, 0.8], 1.0, ['desk']);
      put(rid, 'desk_b', 'office_desk', [sx(19.8), -23.5], 270, [1.5, 0.8], 1.0, ['desk']);
      put(rid, 'chair_a', 'chair', [sx(15.2), -22.75], 270, [0.45, 0.45], 0.9, ['chair']);
      put(rid, 'chair_b', 'chair', [sx(19.8), -22.75], 270, [0.45, 0.45], 0.9, ['chair']);
      put(rid, 'hats', 'hat_stand', [sx(21.9), -12.6], 270, [0.5, 0.5], 1.9, ['stand']);
      put(rid, 'standing_desk', 'standing_desk', [sx(17.5), -19.0], 270, [1.4, 0.7], 1.3, ['desk']);
      put(rid, 'safe', 'safe', [sx(22.2), -13.5], side > 0 ? 180 : 0, [0.9, 0.8], 1.5, ['safe']);
      put(rid, 'press', 'letter_press', [sx(13.0), -13.0], 270, [0.6, 0.5], 1.1, ['press']);
      put(rid, 'bookcase', 'bookcase', [sx(15.5), -12.35], 270, [1.6, 0.45], 2.1, ['bookcase']);
      put(rid, 'settee', 'settee', [sx(20.6), -12.5], 270, [1.8, 0.7], 0.9, ['settee']);
    }
  }
  for (const [rid, x0, x1] of [['office_f1', OFF2, 12.41], ['office_f2', -OFF2, OFF2], ['office_f3', -12.41, -OFF2]]) {
    const xm = (x0 + x1) / 2, n = x1 - x0 > 8 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * (i + 0.5) / n;
      put(rid, `desk_${i}`, 'office_desk', [x, -24.2], 270, [1.5, 0.8], 1.0, ['desk']);
      put(rid, `chair_${i}`, 'chair', [x, -23.45], 270, [0.45, 0.45], 0.9, ['chair']);
    }
    put(rid, 'safe', 'safe', [x0 + 0.65, -15.0], 0, [0.9, 0.8], 1.5, ['safe']);
    put(rid, 'bookcase', 'bookcase', [x1 - 1.2, -14.65], 270, [1.6, 0.45], 2.1, ['bookcase']);
    put(rid, 'press', 'letter_press', [xm + 1.2, -14.8], 270, [0.6, 0.5], 1.1, ['press']);
    put(rid, 'table', 'center_table', [xm, -19.5], 0, [1.6, 1.0], 0.76, ['table']);
  }

  // the house's rooms one after another (the parquet, its circle, the two circles, the boxes, the
  // stage): what is seen from the parquet is then one run of rooms a class, a draw each
  // (batched.mjs drawRuns), not a draw for every room
  const HOUSE = ['parquet', 'parquet_circle', 'dress_circle', 'family_circle', 'box_w0', 'box_w1', 'box_w2', 'box_e0', 'box_e1', 'box_e2', 'stage'];
  rooms.sort((a, b) => {
    const ia = HOUSE.indexOf(a.id), ib = HOUSE.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const plan = {
    schema: SCHEMA, building: id, year: 1871, kit: 'landmark', library: library.id,
    label: "Crosby's Opera House",
    note: "The Washington Street shop bays and two-storey entrance follow Carbutt and Clark. The saloon window records the upper arch’s bounding box above a reconstructed sill. The auditorium follows the arrangement in Leslie's engraving and Sheahan's description, with the renewed finishes reported on 29 September 1871. Room positions, stairways and seat rows are reconstructed. The State Street concert wing is outside this footprint. See L-1871-crosbys-interior-4086.",
    grade: 'reconstructed', sources: [STEREO, ANDREAS, LESLIE, SHEAHAN, TRIBUNE],
    footprint: { width_m: W, depth_m: D, eave_m: r3(floors[floors.length - 1]) },
    walk_cell_m: 0.1,
    levels, rooms, portals, stairs, slots: [], lamps: [], fittings: [],
    seats,
  };
  plan.lamps = crosbyLamps(plan);
  return { id, front: 'S', wall_m: WALL_M, plan };
}

// --- writing --------------------------------------------------------------------------------------

const hotels = [palmerHouse, shermanHouse, tremontHouse];
const built = [crosbys(), ...[...hotels, courtHouse, chamberOfCommerce, pumpingStation, galenaElevator, olearyCottage, olearyBarn, firstNationalBank, fieldLeiter, secondPresbyterian, stMichaels].map(build => build({ sidecarOf, library, trades, WALL_M, SCHEMA }))];
const register = {
  schema: 'interior-landmarks/1', year: 1871,
  note: 'The 1871 landmarks a visitor can walk into: each its structure id, the side its plan fronts (S, N, E or W of its footprint), how far inside the exterior its rooms stand, and its plan (interiors/landmarks/<file>). Written by tools/build_landmark_interiors_1871.mjs.',
  landmarks: built.map(({ id, front, wall_m, box }) => ({ id, front, wall_m, ...(box ? { box } : {}), plan: `${id}.plan.json` })),
};
let bad = 0;
const files = [[path.join(OUT, '1871.json'), register]];
for (const b of built) {
  const v = validatePlan(b.plan);
  if (!v.ok) { bad++; console.error(`${b.id}: ${v.errors.length} faults\n  ${v.errors.join('\n  ')}`); }
  files.push([path.join(OUT, `${b.id}.plan.json`), b.plan]);
}
if (bad) process.exit(1);
if (!CHECK) fs.mkdirSync(OUT, { recursive: true });
for (const [f, doc] of files) {
  const text = `${JSON.stringify(doc, null, 1)}\n`;
  if (CHECK) {
    const was = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    if (was !== text) { console.error(`${path.relative(ROOT, f)} is not what the builder writes`); bad++; }
  } else fs.writeFileSync(f, text);
}
if (bad) process.exit(1);
for (const b of built) console.log(`${b.id}: ${b.plan.rooms.length} rooms, ${b.plan.portals.length} portals, ${b.plan.stairs.length} flights, ${b.plan.seats.length} seating units`);
