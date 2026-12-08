// T-4075: signing off the Lake Street commercial-block slice. The ticket's acceptance, stated
// before the work and never weakened to pass:
//   - critic mean at least 8.0, with no axis under 7 (interiors/lib/critic.mjs, the Joliet
//     protocol: an independent critic scores captured frames at the nine anchors);
//   - phone and desktop memory and frame gates green;
//   - new smoke assertions at both viewports.
//
// This module is pure (no three, no DOM): the stands a browser run takes in the slice (one per
// critic anchor, in the page's own frame for the building), what each stand's reading must show
// (`judgeStand`), the frames a run captured written into a score sheet (`withFrames`), and the
// acceptance read line by line (`acceptance`), where a line nobody has measured is `unmeasured`
// and never counts as met. tools/smoke_interiors_1871.mjs drives the page; the tests hold this.

import { toWorld } from './walk.mjs';

/** The acceptance as the ticket states it. */
export const ACCEPTANCE = Object.freeze({
  critic_mean: 8.0,
  critic_axis_floor: 7,
});

/**
 * The page's budgets a stand is held to. `draws`: I02's proposal of at most 60 draw calls inside
 * a building, the budget until T-4056 prices it (docs/INTERIORS.md, "The budget"). `frame_ms`:
 * the frame governor's 60 Hz budget (frame-governor.js GOVERNOR.budget60), against which the
 * interiors' CPU work a frame is held at the phone stand-in's 4x throttle.
 */
export const BUDGET = Object.freeze({ draws: 60, frame_ms: 18.3, floor_tol_m: 0.06, lit_share: 0.5 });

/**
 * One stand per critic anchor, in the plan's frame: the room, its level, the floor under the
 * anchor (a sunk room's floor below its level's) and the plan yaw. Anchors whose room or level
 * the plan does not hold are returned with `missing`.
 */
export function standsFor(plan, anchorsDoc) {
  return anchorsDoc.anchors.map((a) => {
    const room = plan.rooms.find((r) => r.id === a.room);
    const level = room ? plan.levels.find((l) => l.index === room.level) : null;
    if (!room || !level) return { id: a.id, room: a.room, missing: true };
    return {
      id: a.id, room: room.id, level: level.index, at: [a.at[0], a.at[1]],
      floor_m: level.floor_m - (room.sunk_m ?? 0), yaw_deg: a.yaw_deg, pitch_deg: a.pitch_deg ?? 0,
      eye_m: anchorsDoc.eye_m,
    };
  });
}

/**
 * A stand carried into the town by the frame the page placed the building with (walk.mjs
 * contextFrame: e, n, y, cos, sin) and the building's bearing: where the walker stands, the floor
 * it must stand on, and the compass yaw it looks along (critic.mjs anchorPose's convention: the
 * building's bearing plus the anchor's yaw).
 */
export function standPose(frame, bearingDeg, stand) {
  const [e, n] = toWorld(frame, stand.at[0], stand.at[1]);
  const yaw = ((((bearingDeg ?? 0) + stand.yaw_deg) % 360) + 360) % 360;
  return {
    e: round(e, 3), n: round(n, 3), floor_y: round(frame.y + stand.floor_m, 3),
    eye_y: round(frame.y + stand.floor_m + stand.eye_m, 3), yaw_deg: round(yaw, 2), pitch_deg: stand.pitch_deg,
  };
}

/**
 * What one stand's reading must show. `reading` is what the browser read there:
 *   { ground_y, flying, in_room (interior-entry's inRoom), rooms_in_view [ids], interior_draws
 *     (the most room entries drawn in a frame there, census.drawnMax), lit_share (the share of the
 *     frame's pixels brighter than sRGB 3), interior_ms (the interiors' work in the frame, if read) }
 * Each check is { name, ok, detail }.
 */
export function judgeStand(stand, pose, reading, budget = BUDGET) {
  const C = [];
  const add = (name, ok, detail) => C.push({ name: `${stand.id}: ${name}`, ok: !!ok, detail });
  if (stand.missing) { add('stands in the plan', false, `room ${stand.room} is not in the plan the page made`); return C; }
  if (!reading) { add('was read', false, 'no reading'); return C; }
  const dy = Math.abs((reading.ground_y ?? NaN) - pose.floor_y);
  add('stands on its room\'s floor', !reading.flying && dy <= budget.floor_tol_m,
    `ground ${fmt(reading.ground_y)} m, the floor ${pose.floor_y} m${reading.flying ? ', flying' : ''}`);
  add('is inside the building', reading.in_room === true, `inRoom ${reading.in_room}`);
  const view = reading.rooms_in_view ?? [];
  add('draws the room it stands in', view.includes(stand.room), `rooms in view: ${view.join(' ') || 'none'}`);
  add(`draws at most ${budget.draws} room entries`, Number.isFinite(reading.interior_draws) && reading.interior_draws <= budget.draws,
    `${reading.interior_draws} drawn`);
  add('shows a lit frame', Number.isFinite(reading.lit_share) && reading.lit_share >= budget.lit_share,
    `${fmt(100 * reading.lit_share, 1)} % of pixels over sRGB 3`);
  if (Number.isFinite(reading.interior_ms)) {
    add(`interiors' work under ${budget.frame_ms} ms`, reading.interior_ms <= budget.frame_ms, `${fmt(reading.interior_ms, 2)} ms`);
  }
  return C;
}

/**
 * The checks of a whole run at one viewport: the page loaded the interiors with no problem, the
 * slice was prepared, its front door opened, the visitor walked in through it, and every stand.
 */
export function judgeRun(run, budget = BUDGET) {
  const C = [];
  const add = (name, ok, detail) => C.push({ name, ok: !!ok, detail });
  const problems = (run.problems ?? []).filter((p) => /interior/i.test(p));
  add('the interiors load with no problem', problems.length === 0, problems.join('; ') || 'none');
  add('the slice is prepared at its door', run.installed === true, run.installed ? 'installed' : (run.why ?? 'not installed'));
  add('its front door opens', run.door_open === true, `door ${run.door_state ?? 'unread'}`);
  add('the visitor walks in through it', run.walked_in === true, run.walked_in_detail ?? '');
  add('the page plans the slice as the critic sheet does', !run.plan_digest || !run.sheet_digest || run.plan_digest === run.sheet_digest,
    `${String(run.plan_digest).slice(0, 12)} vs ${String(run.sheet_digest).slice(0, 12)}`);
  for (const s of run.stands ?? []) C.push(...judgeStand(s.stand, s.pose, s.reading, budget));
  return { ok: C.every((c) => c.ok), checks: C };
}

/** A blank score sheet with each anchor's captured frame written in ({ id: { png, sha256 } }). */
export function withFrames(sheet, frames, viewport) {
  return {
    ...sheet,
    viewport: viewport ?? sheet.viewport,
    anchors: sheet.anchors.map((a) => (frames[a.id] ? { ...a, frame: { png: frames[a.id].png, sha256: frames[a.id].sha256 } } : a)),
  };
}

/**
 * The acceptance, line by line. Each input may be null, which reads `unmeasured`:
 *   critic:  critic.mjs verdict() of a sheet checkScoresheet() accepted, or null
 *   memory:  { mobile: { reading_mib, ceiling_mib }, desktop: { … } }, a reading with the slice's
 *            interiors held, against the ceiling on dev for 1871 (tools/memory_ceilings.json)
 *   frames:  { mobile: { worst_ms, budget_ms }, desktop: { … } }
 *   smoke:   { mobile: { ok, checks }, desktop: { … } }, judgeRun() at each viewport
 * The ticket is met only when every line is `met`.
 */
export function acceptance({ critic = null, memory = null, frames = null, smoke = null } = {}) {
  const lines = [];
  const line = (id, status, detail) => lines.push({ id, status, detail });
  if (!critic) line('critic', 'unmeasured', 'no frame scored by an independent critic');
  else {
    const low = Math.min(...Object.values(critic.axis_means));
    const ok = critic.mean >= ACCEPTANCE.critic_mean && low >= ACCEPTANCE.critic_axis_floor;
    line('critic', ok ? 'met' : 'short', `mean ${critic.mean} (at least ${ACCEPTANCE.critic_mean}); lowest axis ${critic.lowest_axis} ${low} (at least ${ACCEPTANCE.critic_axis_floor})`);
  }
  for (const vp of ['mobile', 'desktop']) {
    const m = memory?.[vp];
    if (!m || !Number.isFinite(m.reading_mib)) line(`memory_${vp}`, 'unmeasured', `no ${vp} reading with the interiors held`);
    else {
      const over = round(m.reading_mib - m.ceiling_mib, 1);
      line(`memory_${vp}`, over <= 0 ? 'met' : 'short', `${m.reading_mib} of ${m.ceiling_mib} MiB${over > 0 ? `, ${over} MiB over` : ''}${m.note ? ` (${m.note})` : ''}`);
    }
    const f = frames?.[vp];
    if (!f || !Number.isFinite(f.worst_ms)) line(`frame_${vp}`, 'unmeasured', `no ${vp} frame reading inside`);
    else line(`frame_${vp}`, f.worst_ms <= f.budget_ms ? 'met' : 'short', `worst ${f.worst_ms} of ${f.budget_ms} ms${f.note ? ` (${f.note})` : ''}`);
    const s = smoke?.[vp];
    if (!s) line(`smoke_${vp}`, 'unmeasured', `the ${vp} smoke has not run`);
    else line(`smoke_${vp}`, s.ok ? 'met' : 'short', `${s.checks.filter((c) => c.ok).length} of ${s.checks.length} assertions pass`);
  }
  return { met: lines.every((l) => l.status === 'met'), lines };
}

function round(v, d = 3) { const k = 10 ** d; return Math.round(v * k) / k; }
function fmt(v, d = 3) { return Number.isFinite(v) ? String(round(v, d)) : String(v); }
