// SPDX-License-Identifier: GPL-3.0-or-later
// T-4290. Flat walk-strip diagnostic. +X is travel and Y=0 is the support plane. Measure
// the shoe's own matching vertices at both ends of an interval. The legacy
// contact detector includes skin and uses the lower foot as its moving floor.
const BAND = 0.008, REVIEW = 0.010;
const phases = ['impact', 'loaded', 'push_off', 'near_swing', 'air', 'transition', 'unclassified'];
const median = values => {
  values.sort((a, b) => a - b);
  const k = values.length >> 1;
  return values.length % 2 ? values[k] : (values[k - 1] + values[k]) / 2;
};

/** Keep the strip's strongest bone rule and even subsample identical in Node and the browser. */
export function footSamples(meshes) {
  const sides = { l: [], r: [] };
  for (const mesh of meshes) {
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    if (!skinIndex || !skinWeight || !mesh.visible) continue;
    for (let i = 0; i < skinIndex.count; i++) {
      let best = 0, bone;
      for (let k = 0; k < 4; k++) {
        const w = skinWeight.getComponent(i, k);
        if (w > best) {
          best = w;
          bone = mesh.skeleton.bones[skinIndex.getComponent(i, k)]?.name;
        }
      }
      const side = /^(?:foot|ball)_([lr])$/.exec(bone)?.[1];
      if (side) sides[side].push([mesh, i]);
    }
  }
  for (const side of ['l', 'r']) {
    const verts = sides[side], cap = 1600;
    if (verts.length > cap) {
      const step = verts.length / cap;
      sides[side] = Array.from({ length: cap }, (_, i) => verts[Math.floor(i * step)]);
    }
  }
  return sides;
}

export const isShoe = ([mesh]) => /^footwear(?:__|$)/.test(mesh.material?.name);

/** Call once per side, using the same sampled vertex list as the strip. */
export function shoeProbe(verts, side, events) {
  const points = [];
  verts.forEach((point, j) => {
    if (isShoe(point)) points.push({ j: j * 3, mesh: point[0].name, index: point[1] });
  });
  if (!points.length) throw Error('No footwear samples for ' + side);
  let previous = null;
  return (cur, prev, gait) => {
    // The initial standing shoe faces along the strip. Keep the heel/toe
    // membership fixed while it rocks, rather than reselecting by world X.
    if (!previous) {
      const x = points.map(p => cur[p.j]), lo = Math.min(...x), span = Math.max(...x) - lo;
      if (!(span > 0)) throw Error('No heel-to-toe span for ' + side);
      for (const p of points) {
        const u = (cur[p.j] - lo) / span;
        p.region = u < .25 ? 'heel' : u > .75 ? 'toe' : 'sole';
      }
    }
    const lowest = {}, moves = [];
    for (const p of points) {
      const j = p.j, y = cur[j + 1];
      if (!Number.isFinite(y)) throw Error('Non-finite shoe height for ' + side);
      if (!lowest[p.region] || y < lowest[p.region].y)
        lowest[p.region] = { mesh: p.mesh, vertex: p.index, x: cur[j], y, z: cur[j + 2] };
      if (previous && y <= BAND && prev[j + 1] <= BAND)
        moves.push(Math.hypot(cur[j] - prev[j], cur[j + 2] - prev[j + 2]));
    }
    const min = Math.min(...Object.values(lowest).map(p => p.y));
    const cycle = Number.isFinite(gait?.phase) ? (gait.phase + (side === 'r' ? .5 : 0)) % 1 : null;
    // GAIT's fractions are for walking. Never call a blended start or run a flat plant.
    const phase = cycle === null || gait.mode !== 'walk' || gait.run > 0 || gait.weight < .999 ? 'unclassified'
      : cycle < events.footFlat ? 'impact' : cycle < events.heelOff ? 'loaded'
      : cycle < events.stance ? 'push_off' : min <= BAND ? 'near_swing' : 'air';
    const interval = previous && previous !== phase ? 'transition' : phase;
    previous = phase;
    return { cycle, phase, interval, lowest, min_m: min, pairs: moves.length, travel_m: moves.length ? median(moves) : null };
  };
}

/** The p95 is nearest-rank. Keep sample counts and nulls so unsupported
 * intervals cannot look like perfect zero slip. A review is a signal to
 * inspect the motion, even when it came from a swinging shoe. */
export function summarizeContacts(rows) {
  const summary = {}, review = [];
  for (const side of ['l', 'r']) {
    const groups = Object.fromEntries(phases.map(key => [key, { intervals: 0, values: [] }]));
    let segment;
    for (let i = 1; i < rows.length; i++) {
      const { t } = rows[i], { interval, travel_m } = rows[i][side], group = groups[interval];
      group.intervals++;
      if (travel_m === null) { segment = null; continue; }
      group.values.push(travel_m);
      if (!segment || interval !== segment.phase || interval === 'transition') {
        segment = { side, phase: interval, start_s: rows[i - 1].t, end_s: t, total_m: 0, max_step_m: 0 };
      }
      if (segment.total_m <= REVIEW && segment.total_m + travel_m > REVIEW) review.push(segment);
      segment.end_s = t;
      segment.total_m += travel_m;
      segment.max_step_m = Math.max(segment.max_step_m, travel_m);
    }
    summary[side] = {};
    for (const [key, { intervals, values }] of Object.entries(groups)) {
      values.sort((a, b) => a - b);
      summary[side][key] = { intervals, measured: values.length,
        p95_step_m: values[Math.ceil(values.length * .95) - 1] ?? null, max_step_m: values.at(-1) ?? null };
    }
  }
  return { plane_y_m: 0, band_m: BAND, review_over_m: REVIEW, summary, review };
}

// T-4290. One pass over the same foot can show several adjacent intervals.
// Group at most one 30 Hz sample apart. Preserve every source flag and rate.
// A review window is a viewing convenience, never a visual classification.
export function reviewWindows(reports) {
  const flags = reports.flatMap(({ asset, hz, review }) =>
    review.map(event => ({ ...event, asset, hz })));
  flags.sort((a, b) => a.asset.localeCompare(b.asset) || a.side.localeCompare(b.side)
    || a.start_s - b.start_s || a.hz - b.hz);
  const windows = [];
  for (const flag of flags) {
    const { asset, side, start_s, end_s } = flag;
    let group = windows.at(-1);
    if (!group || group.asset !== asset || group.side !== side || start_s - group.end_s > 1 / 30 + 1e-9) {
      group = { asset, side, start_s, end_s, events: [] };
      windows.push(group);
    }
    group.end_s = Math.max(group.end_s, end_s);
    group.events.push(flag);
  }
  return windows.sort((a, b) => a.asset.localeCompare(b.asset) || a.start_s - b.start_s);
}

export function replayURL({ asset, side, start_s, end_s }, hz) {
  const url = new URL('http://127.0.0.1:3444/tools/human_walk_strip.html');
  url.search = new URLSearchParams({
    asset, side, lod: 0, prints: 0, manual: 1, contacts: 1, reviewHz: hz,
    from: Math.max(0, start_s - 0.2).toFixed(4), to: (end_s + 0.2).toFixed(4),
    zoom: 2.6, aimy: 0.25,
  });
  return url.href;
}
