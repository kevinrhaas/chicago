// T-4061: indoor critic anchors and the interior reference set, for the G0 critic harness
// (docs/RENDERING.md § G0, the Joliet protocol): an independent critic scores fixed camera
// anchors 1-10 on eight axes against a reference set, with a written justification for every
// score and a specific fix for every axis under 8. Pass: mean >= 8.0 and no axis under 7.
//
// The street's anchors are scene anchors (data/scenes/<year>.json) and the sweep stands in
// tools/critic_shots.mjs. An interior has neither yet, so its anchors are fixed poses in a
// plan's own frame (docs/INTERIORS.md: x across, z from the front wall at -depth/2, the front
// facing -Z), checked here against the plan they stand in, and carried into the town's frame
// by the building's own placement, as the town places the building.
//
// This module does not score. It checks that every anchor stands where a visitor could stand
// and looks at something, reads what the plan says each anchor sees, lays out a score sheet
// with all eight axes at every anchor, and checks a filled sheet against the protocol. The
// scores are an independent critic's, written into the sheet.
//
// T-4071: each window is read from both sides. windowViews() sets the window the street sees
// (the opening the town paints, exterior.mjs) beside the window assembled inside (assemble.mjs),
// and checkAnchors, handed them, lists at each anchor the windows of the rooms it stands in and
// looks into, and refuses a set of anchors that leaves a window of the plan unseen, or a window
// whose two sides do not agree.
//
// Pure: no file access, no dependencies but the plan geometry, the outside and the assembler.

import { strictlyInside, onSegment, area } from './geometry.mjs';
import { PORTALS } from './plan.mjs';
import { exteriorOpenings } from './exterior.mjs';
import { assembleInterior } from './assemble.mjs';

/**
 * T-4075: a building as the town places it. A row its street restyles (street_walls.json `rows`:
 * kit, eave, front, tone, style, owner; renderers/web/js/city-context.js) stands in the town with
 * its street's kit and height, attached, and the page plans its rooms from that; the critic's
 * sheet and the sign-off run plan it the same way, or they judge a building the town never drew
 * (the Lake Street slice is restyled to a five-storey commercial_5 by T-3804).
 */
export function asPlaced(building, walls) {
  const over = building && walls?.rows?.[building.id];
  if (!over) return building;
  const [kit, eave_m, facade, tone] = over;
  return { ...building, kit, eave_m, facade, tone, row: 'attached' };
}

export const ANCHORS_SCHEMA = 'interior-critic-anchors/1';
export const REFERENCES_SCHEMA = 'interior-critic-references/1';
export const SCORES_SCHEMA = 'interior-critic-scores/1';

/**
 * The eight axes, in the order RENDERING.md § 0 names them, each with what it asks of a room.
 * The ids are the axes the street is scored on; only the reading indoors is new.
 */
export const AXES = [
  { id: 'lighting_shadow', label: 'lighting & shadow',
    indoors: 'daylight through the windows and the street door falling off into the depth of the room; gas or oil light where it burns; shadows under ceilings, in corners and behind partitions dark but not black' },
  { id: 'material_realism', label: 'material realism',
    indoors: 'boards, plaster, paper, grained wood, brick and glass each answering light as that material does: worn boards, matt plaster, glass that reflects and lets through' },
  { id: 'texture_detail_tiling', label: 'texture detail & tiling',
    indoors: 'board widths, plaster and paper grain at a walking distance; no repeat visible down a long wall or floor' },
  { id: 'geometric_detail_silhouette', label: 'geometric detail & silhouette',
    indoors: 'wall thickness at doors and windows, skirting, cornice, joists, stair strings and treads; openings cut clean' },
  { id: 'atmosphere', label: 'atmosphere',
    indoors: 'the air of the room: depth falling off toward the back of a deep shop, dust in the window light, the street seen bright through the glass' },
  { id: 'post_processing', label: 'post-processing',
    indoors: 'exposure that holds the room and the window at once without blowing the glass to white or the back of the room to black; no banding, no aliasing on edges' },
  { id: 'composition', label: 'composition',
    indoors: 'what the fixed view reads as: a room a visitor would stand in, the way on through doors and up stairs legible' },
  { id: 'historical_accuracy', label: 'historical accuracy',
    indoors: 'the room as the plan and its sources say an 1871 room of its kind was: its plan, finishes and light against the reference set, and nothing the anachronism gate keeps out' },
];
export const AXIS_IDS = AXES.map((a) => a.id);

/** The protocol's numbers (RENDERING.md § 0 and § 5, the 8-axis rubric row). */
export const PROTOCOL = { pass_mean: 8.0, axis_floor: 7, fix_below: 8, max_iterations: 4 };

/** What an anchor must give a camera: clearance from walls, headroom, a view of some depth. */
export const STAND = { clear_m: 0.4, headroom_m: 0.2, min_sight_m: 2.0, max_pitch_deg: 30, max_rooms: 6 };

/** A reference may be looked at only where its rights allow more than citing it in words. */
export const VIEWABLE_RIGHTS = ['public_domain', 'no_known_restrictions', 'cleared'];
export const REFERENCE_KINDS = ['period_engraving', 'pattern_book', 'present_day_photograph'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const edgesOf = (poly) => poly.map((p, i) => [p, poly[(i + 1) % poly.length]]);

/** Plan direction of a yaw: 0 looks at the front wall (-Z), 90 toward +X, clockwise from above. */
export function yawDirection(yawDeg) {
  const r = (yawDeg * Math.PI) / 180;
  return [Math.sin(r), -Math.cos(r)];
}

/** Distance along ray (p, d) to segment ab, or Infinity; t of the hit along ab in [0, 1]. */
function rayHit(p, d, a, b) {
  const ex = b[0] - a[0], ez = b[1] - a[1];
  const den = d[0] * ez - d[1] * ex;
  if (Math.abs(den) < 1e-12) return null;
  const wx = a[0] - p[0], wz = a[1] - p[1];
  const s = (wx * ez - wz * ex) / den;      // along the ray
  const t = (wx * d[1] - wz * d[0]) / den;  // along the edge
  if (s <= 1e-9 || t < -1e-9 || t > 1 + 1e-9) return null;
  return { s, at: [p[0] + d[0] * s, p[1] + d[1] * s] };
}

/** The portal of `room` whose edge holds point q, if any. */
function portalAt(plan, roomId, q) {
  return plan.portals.find((pt) => pt.rooms.includes(roomId) && onSegment(q, pt.edge[0], pt.edge[1], 1e-3));
}

/**
 * What the plan says an eye at `at` in `roomId` sees looking along `yawDeg`: the ray is
 * followed through every open portal a visitor sees through (closed doors stop it), room to
 * room on the same level, until it meets a wall or leaves by a window or door to the street.
 */
export function sightline(plan, roomId, at, yawDeg) {
  const d = yawDirection(yawDeg);
  const rooms = [roomId];
  let depth = 0; let p = at; let room = plan.rooms.find((r) => r.id === roomId);
  while (room && rooms.length <= STAND.max_rooms) {
    let best = null;
    for (const [a, b] of edgesOf(room.polygon)) {
      const h = rayHit(p, d, a, b);
      if (h && (!best || h.s < best.s)) best = h;
    }
    if (!best) return { depth_m: depth, rooms, ends: 'lost' };
    depth += best.s;
    const portal = portalAt(plan, room.id, best.at);
    const kind = portal && PORTALS[portal.kind];
    if (!portal || !kind?.see) return { depth_m: depth, rooms, ends: 'wall' };
    const other = portal.rooms.find((r) => r !== room.id);
    if (other === 'outside') {
      // Glass is seen through whatever its state; a door to the street only when open.
      if (portal.kind === 'window' || portal.state === 'open' || portal.state === 'ajar') {
        return { depth_m: depth, rooms, ends: portal.kind === 'window' ? 'window' : 'street_door', portal: portal.id };
      }
      return { depth_m: depth, rooms, ends: 'closed_door', portal: portal.id };
    }
    if (portal.state === 'closed') return { depth_m: depth, rooms, ends: 'closed_door', portal: portal.id };
    room = plan.rooms.find((r) => r.id === other);
    rooms.push(other);
    p = [best.at[0] + d[0] * 1e-6, best.at[1] + d[1] * 1e-6];
  }
  return { depth_m: depth, rooms, ends: 'too_many_rooms' };
}

const round = (v, n = 2) => Number(v.toFixed(n));

/** The windows of a room and the glass they give it (m2). */
function windowsOf(plan, roomId) {
  const w = plan.portals.filter((pt) => pt.kind === 'window' && pt.rooms.includes(roomId));
  const glass = w.reduce((s, pt) => s + Math.hypot(pt.edge[1][0] - pt.edge[0][0], pt.edge[1][1] - pt.edge[0][1]) * (pt.head_m - pt.sill_m), 0);
  return { count: w.length, glass_m2: round(glass) };
}

/** How near the two sides of a window must agree (m): the plan's millimetre rounding, twice. */
export const WINDOW_AGREE_M = 0.002;

/**
 * T-4071: every window of a plan to the street, from both sides. `template` is the building's
 * kit form (exterior.mjs formOf), `finishes` the room library's (assemble.mjs finishesOf); a
 * plan already furnished dresses its windows round its furniture. Answers one entry a window:
 * { portal, room, street, inside, agree, differs }: `street` the opening the town paints (its
 * cell, edge, sill, crown, head, lights and meeting rail), `inside` the window assembled in the
 * room (the same, with the panes its bars make and its dressing).
 */
export function windowViews(plan, template, finishes = {}) {
  const ex = exteriorOpenings(template, { ...plan.footprint, attached: !!plan.attached }).openings;
  const mesh = assembleInterior({ plan, template, finishes });
  const out = [];
  for (const p of plan.portals) {
    if (p.kind !== 'window' || !p.rooms.includes('outside')) continue;
    const o = p.exterior && ex.find((q) => q.side === p.exterior.side && q.floor === p.exterior.floor && q.bay === p.exterior.bay);
    const g = o?.glazing;
    const street = o ? {
      side: o.side, floor: o.floor, bay: o.bay, cell: `${template.material}_${o.kind}`, edge: o.edge, sill_m: o.sill_m,
      crown_m: o.head_m, head: g?.head ?? null, lights: g?.lights ?? null, meeting: g?.meeting ?? null,
    } : null;
    const w = mesh.windows.find((q) => q.portal === p.id);
    const inside = w ? { edge: w.edge, sill_m: w.sill_m, crown_m: w.crown_m, head: w.head, lights: w.lights, meeting: w.meeting,
      panes: w.panes, dressed: w.dressed.map((d) => d.kind) } : null;
    const differs = [];
    if (!street) differs.push('no opening is drawn outside');
    if (!inside) differs.push('no window is drawn inside');
    if (street && inside) {
      const near = (a, b) => Math.abs(a - b) <= WINDOW_AGREE_M;
      const sameEdge = [0, 1].some((f) => [0, 1].every((k) => near(street.edge[k][0], inside.edge[k ^ f][0]) && near(street.edge[k][1], inside.edge[k ^ f][1])));
      if (!sameEdge) differs.push(`its edge is [${street.edge.join(' ')}] outside, [${inside.edge.join(' ')}] inside`);
      if (!near(street.sill_m, inside.sill_m)) differs.push(`its sill is ${street.sill_m} m outside, ${inside.sill_m} m inside`);
      if (!near(street.crown_m, inside.crown_m)) differs.push(`its head is ${street.crown_m} m outside, ${inside.crown_m} m inside`);
      if (street.head !== inside.head) differs.push(`its head is ${street.head} outside, ${inside.head} inside`);
      if (JSON.stringify(street.lights) !== JSON.stringify(inside.lights)) differs.push(`its lights are ${street.lights} outside, ${inside.lights} inside`);
      if (inside.panes !== (inside.lights?.[0] ?? 1) * (inside.lights?.[1] ?? 1)) differs.push(`its bars make ${inside.panes} panes, not ${inside.lights}`);
      if (street.meeting !== inside.meeting) differs.push(`a meeting rail ${street.meeting ? 'outside' : 'inside'} only`);
    }
    out.push({ portal: p.id, room: p.rooms.find((r) => r !== 'outside'), street, inside, agree: !differs.length, differs });
  }
  return out;
}

/**
 * Check one anchor against the plan it stands in. Returns a list of faults, each a sentence
 * naming the anchor, and the anchor's readings when it stands. `views` (windowViews), when
 * given, adds the windows of the rooms the anchor stands in and looks into, from both sides.
 */
export function checkAnchor(plan, anchor, eyeM, views = null) {
  const E = []; const id = `anchor ${anchor?.id ?? '?'}`;
  if (!anchor || typeof anchor.id !== 'string' || !anchor.id) return { errors: ['an anchor has no id'] };
  const room = plan.rooms.find((r) => r.id === anchor.room);
  if (!room) return { errors: [`${id}: room "${anchor.room}" is not in the plan of ${plan.building}`] };
  if (room.level !== anchor.level) E.push(`${id}: room ${room.id} is on level ${room.level}, not ${anchor.level}`);
  if (room.kind !== anchor.kind) E.push(`${id}: room ${room.id} is a ${room.kind} now, not the ${anchor.kind} it was placed in; place the anchor again`);
  if (!Array.isArray(anchor.at) || anchor.at.length !== 2 || !anchor.at.every(isNum)) return { errors: [...E, `${id}: at must be [x, z]`] };
  if (!isNum(anchor.yaw_deg)) E.push(`${id}: yaw_deg must be a number`);
  if (!isNum(anchor.pitch_deg) || Math.abs(anchor.pitch_deg) > STAND.max_pitch_deg) E.push(`${id}: pitch_deg must be a number within ${STAND.max_pitch_deg} degrees of level`);
  if (!strictlyInside(anchor.at, room.polygon)) {
    E.push(`${id}: [${anchor.at}] is not inside room ${room.id}`);
    return { errors: E };
  }
  let near = Infinity;
  for (const [a, b] of edgesOf(room.polygon)) {
    const ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez;
    const t = Math.max(0, Math.min(1, ((anchor.at[0] - a[0]) * ex + (anchor.at[1] - a[1]) * ez) / L2));
    near = Math.min(near, Math.hypot(anchor.at[0] - a[0] - t * ex, anchor.at[1] - a[1] - t * ez));
  }
  if (near < STAND.clear_m) E.push(`${id}: stands ${near.toFixed(2)} m from a wall of ${room.id}; a body needs ${STAND.clear_m} m`);
  for (const s of plan.stairs ?? []) {
    if ((s.from.room === room.id || s.to.room === room.id) && strictlyInside(anchor.at, s.polygon)) {
      E.push(`${id}: stands on flight ${s.id} or over its well`);
    }
  }
  const ceiling = room.ceiling?.height_m;
  if (!isNum(ceiling) || eyeM + STAND.headroom_m > ceiling) {
    E.push(`${id}: an eye at ${eyeM} m needs ${STAND.headroom_m} m under the ceiling of ${room.id} (${ceiling} m)`);
  }
  const sight = isNum(anchor.yaw_deg) ? sightline(plan, room.id, anchor.at, anchor.yaw_deg) : null;
  if (sight && sight.depth_m < STAND.min_sight_m) {
    E.push(`${id}: looks at a wall ${sight.depth_m.toFixed(2)} m off; a view needs ${STAND.min_sight_m} m`);
  }
  const level = plan.levels.find((l) => l.index === room.level);
  const lamps = (plan.lamps ?? []).filter((l) => l.room === room.id);
  const readings = {
    room: room.id,
    kind: room.kind,
    level: room.level,
    floor_m: level ? level.floor_m : null,
    room_m2: round(area(room.polygon)),
    ceiling: { form: room.ceiling?.form, height_m: ceiling },
    nearest_wall_m: round(near),
    sight: sight && { depth_m: round(sight.depth_m), rooms: sight.rooms, ends: sight.ends },
    windows: windowsOf(plan, room.id),
    ...(views ? { seen_windows: views.filter((v) => v.room === room.id || sight?.rooms.includes(v.room))
      .map((v) => ({ portal: v.portal, room: v.room, street: v.street, inside: v.inside, agree: v.agree })) } : {}),
    lamps: lamps.length,
    lamp_kinds: [...new Set(lamps.map((l) => l.kind))].sort(),
    furnished_slots: (plan.slots ?? []).filter((s) => s.room === room.id).length,
  };
  return { errors: E, readings };
}

/**
 * Check an anchors document against its building's plan and the reference set. The set as a
 * whole must stand on every level of the plan, give at least one view out through glass (the
 * light an interior is judged in), and name references that the reference set holds.
 */
export function checkAnchors(plan, doc, references, { views = null } = {}) {
  const E = [];
  if (doc?.schema !== ANCHORS_SCHEMA) E.push(`anchors: schema must be "${ANCHORS_SCHEMA}"`);
  if (doc?.building !== plan.building) E.push(`anchors: written for ${doc?.building}, the plan is of ${plan.building}`);
  if (doc?.year !== plan.year) E.push(`anchors: year ${doc?.year} is not the plan's ${plan.year}`);
  if (!isNum(doc?.eye_m) || doc.eye_m < 1.4 || doc.eye_m > 1.8) E.push('anchors: eye_m must be a standing eye height, 1.4-1.8 m');
  const anchors = Array.isArray(doc?.anchors) ? doc.anchors : [];
  if (anchors.length < 5) E.push(`anchors: the protocol scores at five anchors; ${anchors.length} given`);
  const refIds = new Set((references?.references ?? []).map((r) => r.id));
  const seen = new Set();
  const out = [];
  for (const a of anchors) {
    if (seen.has(a.id)) E.push(`anchor ${a.id}: id used twice`);
    seen.add(a.id);
    if (typeof a.label !== 'string' || !a.label) E.push(`anchor ${a.id}: needs a label`);
    if (!Array.isArray(a.references) || !a.references.length) E.push(`anchor ${a.id}: names no reference to be judged against`);
    for (const r of a.references ?? []) if (!refIds.has(r)) E.push(`anchor ${a.id}: reference "${r}" is not in the reference set`);
    const c = checkAnchor(plan, a, doc.eye_m, views);
    E.push(...c.errors);
    if (c.readings) out.push({ id: a.id, readings: c.readings });
  }
  for (const l of plan.levels) {
    if (!anchors.some((a) => a.level === l.index)) E.push(`anchors: no anchor stands on level ${l.index}`);
  }
  if (out.length && !out.some((o) => o.readings.sight?.ends === 'window' || o.readings.windows.count > 0)) {
    E.push('anchors: no anchor stands in a room with a window; an interior is judged in its daylight');
  }
  // T-4071: every window to the street is seen from an anchor, and reads alike from both sides
  for (const v of views ?? []) {
    if (!v.agree) E.push(`window ${v.portal} (${v.room}) reads differently from the street and the room: ${v.differs.join('; ')}`);
    if (!out.some((o) => o.readings.seen_windows?.some((w) => w.portal === v.portal))) {
      E.push(`window ${v.portal} (${v.room}) is seen from no anchor: stand one in its room or looking into it`);
    }
  }
  return { ok: E.length === 0, errors: E, anchors: out };
}

/**
 * Check the reference set against the source records. `sources` maps a source id to its
 * record; `indexed` is the set of ids in the compiled source index; `rights` the schema's
 * rights_status enum. A reference is a picture the critic looks at, never one a texture or
 * mesh is taken from, so it may be viewable only where its rights allow, and one whose rights
 * are unresolved is kept out of the set until the owner rules (`open_question`).
 * A picture is never committed here: `file` is for one the project's records already hold.
 */
export function checkReferences(doc, { sources, indexed, rights }) {
  const E = [];
  if (doc?.schema !== REFERENCES_SCHEMA) E.push(`references: schema must be "${REFERENCES_SCHEMA}"`);
  const refs = Array.isArray(doc?.references) ? doc.references : [];
  const ids = new Set();
  for (const r of refs) {
    const id = `reference ${r.id}`;
    if (ids.has(r.id)) E.push(`${id}: id used twice`);
    ids.add(r.id);
    if (!REFERENCE_KINDS.includes(r.kind)) E.push(`${id}: kind "${r.kind}" is not one of ${REFERENCE_KINDS.join(', ')}`);
    const s = sources.get(r.source_id);
    if (!s) { E.push(`${id}: source "${r.source_id}" has no record in data/sources/`); continue; }
    if (!indexed.has(r.source_id)) E.push(`${id}: source "${r.source_id}" is not in the compiled source index`);
    if (!rights.includes(s.rights_status)) E.push(`${id}: source ${r.source_id} carries no rights status from the schema`);
    if (typeof r.shows !== 'string' || !r.shows) E.push(`${id}: must say what it shows`);
    if (!Array.isArray(r.judges) || !r.judges.length || r.judges.some((a) => !AXIS_IDS.includes(a))) {
      E.push(`${id}: judges must name axes from ${AXIS_IDS.join(', ')}`);
    }
    const viewable = VIEWABLE_RIGHTS.includes(s.rights_status) && s.asset_use !== 'text_only';
    if (r.in_set && !viewable) {
      E.push(`${id}: ${r.source_id} is ${s.rights_status}, asset_use ${s.asset_use}: it may be cited in words but not put before the critic`);
    }
    if (!r.in_set && !['open_question', 'waits_on'].some((k) => typeof r[k] === 'string' && r[k])) {
      E.push(`${id}: kept out of the set, so it must say what keeps it out (open_question for the owner, or waits_on)`);
    }
    if (r.in_set && (typeof r.picture !== 'string' || !r.picture)) {
      E.push(`${id}: in the set, so it must name the picture (a plate, a page or the whole cut) the critic looks at`);
    }
    if (r.file && !/^data\/sources\/assets\//.test(r.file)) E.push(`${id}: a held picture lives under data/sources/assets/`);
    if (r.file && !/^[0-9a-f]{64}$/.test(r.sha256 ?? '')) E.push(`${id}: a held picture carries its sha256`);
  }
  if (!refs.some((r) => r.in_set)) E.push('references: the set holds no picture the critic may look at');
  return { ok: E.length === 0, errors: E };
}

/**
 * The building's placement carries a plan-frame anchor into the town's frame, as the town
 * places the building (GLB-CONTRACT.md; city-context.js): rotation -bearing about up, so
 * e = e0 + cos*x + sin*z, n = n0 + sin*x - cos*z, and a plan yaw becomes the compass bearing
 * bearing + yaw. eye_m_above_base adds the floor the anchor's room stands on.
 */
export function anchorPose(building, plan, anchor, eyeM) {
  const r = (-building.bearing_deg * Math.PI) / 180;
  const c = Math.cos(r), s = Math.sin(r);
  const [x, z] = anchor.at;
  const room = plan.rooms.find((q) => q.id === anchor.room);
  const level = plan.levels.find((l) => l.index === room.level);
  const bearing = (((building.bearing_deg + anchor.yaw_deg) % 360) + 360) % 360;
  return {
    local_e: round(building.e + c * x + s * z, 3),
    local_n: round(building.n + s * x - c * z, 3),
    yaw_deg: round(bearing, 2),
    pitch_deg: anchor.pitch_deg,
    eye_m_above_base: round(level.floor_m + (room.sunk_m ? -room.sunk_m : 0) + eyeM, 3),
    base_m: building.base_m ?? null,
  };
}

/**
 * A score sheet for one pass: every anchor, all eight axes, each with an empty score,
 * justification and fix, beside the anchor's readings, its pose and the references it is
 * judged against. `planDigest` ties the sheet to the plan it judged.
 */
export function blankScoresheet({ plan, building, anchorsDoc, references, readings, planDigest, viewport = 'desktop', harness = 'tools/test_interiors_critic.mjs' }) {
  const refsById = new Map(references.references.map((r) => [r.id, r]));
  return {
    schema: SCORES_SCHEMA,
    building: plan.building,
    year: plan.year,
    plan_digest: planDigest,
    furnished: (plan.slots ?? []).length > 0,
    viewport,
    protocol: PROTOCOL,
    axes: AXES,
    harness,
    critic: null,
    authors: [],
    iteration: 1,
    anchors: anchorsDoc.anchors.map((a) => ({
      id: a.id,
      label: a.label,
      pose: anchorPose(building, plan, a, anchorsDoc.eye_m),
      readings: readings.find((r) => r.id === a.id)?.readings ?? null,
      references: a.references.filter((r) => refsById.get(r)?.in_set),
      frame: null,
      scores: Object.fromEntries(AXIS_IDS.map((ax) => [ax, { score: null, justification: '', fix: '' }])),
    })),
  };
}

/**
 * Check a filled sheet against the protocol and the anchors it was laid out for: every anchor,
 * every axis, a score of 1-10 with a justification, a fix under 8, a frame per anchor, and a
 * critic who wrote none of the code under review.
 */
export function checkScoresheet(sheet, anchorsDoc) {
  const E = [];
  if (sheet?.schema !== SCORES_SCHEMA) E.push(`scores: schema must be "${SCORES_SCHEMA}"`);
  if (typeof sheet?.critic !== 'string' || !sheet.critic) E.push('scores: no critic is named');
  if (!Array.isArray(sheet?.authors) || !sheet.authors.length) E.push('scores: the authors of the code under review are not named');
  else if (sheet.authors.includes(sheet.critic)) E.push(`scores: the critic ${sheet.critic} wrote code under review; the protocol needs an independent critic`);
  if (!Number.isInteger(sheet?.iteration) || sheet.iteration < 1 || sheet.iteration > PROTOCOL.max_iterations) {
    E.push(`scores: iteration must be 1-${PROTOCOL.max_iterations} (the protocol's hard cap)`);
  }
  const want = anchorsDoc.anchors.map((a) => a.id);
  const got = new Map((sheet?.anchors ?? []).map((a) => [a.id, a]));
  for (const id of want) if (!got.has(id)) E.push(`scores: anchor ${id} is not scored`);
  for (const id of got.keys()) if (!want.includes(id)) E.push(`scores: anchor ${id} is not one of the set`);
  for (const a of sheet?.anchors ?? []) {
    if (!a.frame || typeof a.frame.png !== 'string' || !/^[0-9a-f]{64}$/.test(a.frame.sha256 ?? '')) {
      E.push(`scores: anchor ${a.id} names no frame (png and sha256) that was scored`);
    }
    for (const ax of AXIS_IDS) {
      const s = a.scores?.[ax];
      const at = `scores: ${a.id} / ${ax}`;
      if (!s) { E.push(`${at}: not scored`); continue; }
      if (!isNum(s.score) || s.score < 1 || s.score > 10) E.push(`${at}: score must be 1-10`);
      if (typeof s.justification !== 'string' || !s.justification.trim()) E.push(`${at}: no written justification`);
      if (isNum(s.score) && s.score < PROTOCOL.fix_below && (typeof s.fix !== 'string' || !s.fix.trim())) {
        E.push(`${at}: scored ${s.score}, under ${PROTOCOL.fix_below}, with no specific fix`);
      }
    }
    for (const k of Object.keys(a.scores ?? {})) if (!AXIS_IDS.includes(k)) E.push(`scores: ${a.id} scores "${k}", which is not an axis`);
  }
  return { ok: E.length === 0, errors: E };
}

/** The pass's verdict: per-axis means across the anchors, the mean of all, and pass or not. */
export function verdict(sheet) {
  const axisMeans = {};
  for (const ax of AXIS_IDS) {
    const v = sheet.anchors.map((a) => a.scores[ax].score);
    axisMeans[ax] = round(v.reduce((s, x) => s + x, 0) / v.length);
  }
  const all = sheet.anchors.flatMap((a) => AXIS_IDS.map((ax) => a.scores[ax].score));
  const mean = round(all.reduce((s, x) => s + x, 0) / all.length);
  const low = Math.min(...Object.values(axisMeans));
  const lowest = Object.keys(axisMeans).find((k) => axisMeans[k] === low);
  return { mean, axis_means: axisMeans, lowest_axis: lowest, pass: mean >= PROTOCOL.pass_mean && low >= PROTOCOL.axis_floor };
}
