/**
 * guide-me.js — T-4031, "Guide me": walking directions the visitor follows on their own feet.
 *
 * The owner, 2026-12-06, from Purdue After Rain's directions (Start directions beside Fast
 * travel; the idea only, this is our own): a place picked in Go to, on the Map or at a Jaunt
 * stop can be walked to by the visitor, not ridden to. Nothing moves the camera. The way is
 * planned by route.js, the same planner a ride uses (so it keeps to the walks and streets of
 * the year, and finds the bridge), drawn on the round map and the Navigator's Map, and a chip
 * over the hint says which way to turn and how far is left. Stray more than `strayM` off the
 * line for `strayS` and it is planned again from where you stand; come within `arriveM` of
 * the end and it clears with a short notice. Esc (B on a controller) or the chip's key stops it.
 *
 * WHAT IT COSTS. A route is planned once at the start and again only when the visitor strays,
 * never more often than every `replanGapS`. Each tick (`tickS`, four a second) is a projection
 * of the visitor onto a polyline of a few dozen points. Nothing is added to the 3-D scene: the
 * only drawing is a line on the two 2-D maps, which repaint only when the visitor moves.
 *
 * Every year: where the planner has no walk to offer (across 1812's river, a world too big for
 * the planner's window), the way is the straight line, and the chip says so.
 *
 * Contract (main.js):
 *   createGuide({ plan(from, to) -> { points } | null, where() -> { e, n, bearingDeg },
 *     say(text), onChange(view | null), units(), flying() })
 *   -> { start({ e, n, label }, callbacks?) -> bool, update(dt), cancel(reason) -> bool,
 *        routeAhead() -> [[e, n], …], get active, get view, get target }
 *   mountGuideChip({ doc, parent, onCancel }) -> { paint(view | null), el }
 * Pure helpers (project, pointAlong, bearingTo, routeAhead) are exported for the tests.
 */
import { formatDistance } from './units.js';
import { t, LANG } from './strings/index.js';
import './strings/guide-me.js';

export const GUIDE = Object.freeze({
  /** Off the line by more than this (m) … */
  strayM: 14,
  /** … for this long (s), and the way is planned again from where you stand. */
  strayS: 1.2,
  /** Never planned again sooner than this (s) after the last plan. */
  replanGapS: 3,
  /** This near the end (m), you are there. */
  arriveM: 7,
  /** The chip points at the line this far ahead of where you are on it (m). */
  aheadM: 14,
  /** The chip and the maps are brought up to date at most this often (s). */
  tickS: 0.25,
});

const CARDINALS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const normal = (deg) => ((Number(deg) || 0) % 360 + 360) % 360;
/** The compass point for a bearing, in the visitor's language (Spanish west is O, oeste). */
export const cardinalOf = (deg, lang = LANG) => {
  const c = CARDINALS[Math.round(normal(deg) / 22.5) % 16];
  return lang === 'es' ? c.replace(/W/g, 'O') : c;
};
/** The compass bearing from `a` to `b` ({ e, n } or [e, n]), 0 = north, clockwise. */
export function bearingTo(a, b) {
  const [ae, an] = Array.isArray(a) ? a : [a.e, a.n];
  const [be, bn] = Array.isArray(b) ? b : [b.e, b.n];
  return normal(Math.atan2(be - ae, bn - an) * 180 / Math.PI);
}

/**
 * The visitor `p` ({ e, n }) put on the polyline `points`: the nearest point of it (`at`),
 * the segment it lies on (`seg`, from points[seg] to points[seg + 1]), how far off the line
 * the visitor is (`off`, m), and how far along the line that point is from its start
 * (`along`, m). `total` is the line's whole length. A one-point line is its point.
 */
export function project(points, p) {
  if (!points?.length) return null;
  if (points.length === 1) {
    const [e, n] = points[0];
    return { seg: 0, at: [e, n], off: Math.hypot(p.e - e, p.n - n), along: 0, total: 0 };
  }
  let best = null, run = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ae, an] = points[i], [be, bn] = points[i + 1];
    const de = be - ae, dn = bn - an, len2 = de * de + dn * dn, len = Math.sqrt(len2);
    const k = len2 > 0 ? Math.max(0, Math.min(1, ((p.e - ae) * de + (p.n - an) * dn) / len2)) : 0;
    const e = ae + de * k, n = an + dn * k, off = Math.hypot(p.e - e, p.n - n);
    // Ties go to the later segment: at a corner the visitor is on the leg ahead.
    if (!best || off <= best.off + 1e-6) best = { seg: i, at: [e, n], off, along: run + len * k };
    run += len;
  }
  return { ...best, total: run };
}

/** The point `along` metres from the line's start (clamped to its ends). */
export function pointAlong(points, along) {
  if (!points?.length) return null;
  let left = Math.max(0, along);
  for (let i = 0; i < points.length - 1; i++) {
    const [ae, an] = points[i], [be, bn] = points[i + 1];
    const len = Math.hypot(be - ae, bn - an);
    if (left <= len && len > 0) return [ae + (be - ae) * (left / len), an + (bn - an) * (left / len)];
    left -= len;
  }
  const [e, n] = points[points.length - 1];
  return [e, n];
}

/** What is left of the line from the visitor's place on it: [visitor, on-line point, …, end]. */
export function routeAhead(points, p, proj = project(points, p)) {
  if (!proj) return [];
  const out = [[p.e, p.n]];
  if (proj.off > 0.5) out.push(proj.at);
  for (let i = proj.seg + 1; i < points.length; i++) out.push([points[i][0], points[i][1]]);
  return out;
}

/** The chip's reading for the visitor `p` on `points`, heading to `to`: pure, for the tests. */
export function reading(points, p, to, { aheadM = GUIDE.aheadM } = {}) {
  const proj = project(points, p);
  if (!proj) return null;
  const left = Math.max(0, proj.total - proj.along) + proj.off;
  // Off the line, the chip points back to it; on it, a little way along it.
  const aim = proj.off > aheadM ? proj.at : pointAlong(points, proj.along + aheadM);
  const near = Math.hypot(to.e - p.e, to.n - p.n);
  const bearing = near < aheadM ? bearingTo(p, to) : bearingTo(p, aim);
  return { proj, left_m: left, direct_m: near, bearing, turn: normal(bearing - (p.bearingDeg ?? 0)) };
}

export function createGuide({
  plan = null, where = () => null, say = () => {}, onChange = () => {},
  units = () => 'imperial', flying = () => false, tuning = GUIDE,
} = {}) {
  /** The guidance under way, or null. */
  let g = null;
  let tick = 0;

  function lineFrom(from, to) {
    let got = null;
    try { got = plan?.({ e: from.e, n: from.n }, { e: to.e, n: to.n }) ?? null; } catch { got = null; }
    const pts = (got?.points ?? []).filter((q) => Number.isFinite(q?.[0]) && Number.isFinite(q?.[1])).map(([e, n]) => [e, n]);
    if (pts.length < 1) return { points: [[from.e, from.n], [to.e, to.n]], straight: true };
    if (Math.hypot(pts[0][0] - from.e, pts[0][1] - from.n) > 0.5) pts.unshift([from.e, from.n]);
    const [le, ln] = pts[pts.length - 1];
    if (Math.hypot(le - to.e, ln - to.n) > 0.5) pts.push([to.e, to.n]);
    return { points: pts, straight: false };
  }

  function paint(p = where()) {
    if (!g || !p) return null;
    const r = reading(g.points, p, g.to, { aheadM: tuning.aheadM });
    if (!r) return null;
    g.proj = r.proj;
    // Standing still and facing the same way, the chip and the maps already say this.
    const was = g.painted;
    const turned = was ? Math.abs(((p.bearingDeg ?? 0) - was.bearingDeg + 540) % 360 - 180) : Infinity;
    if (was && was.points === g.points && Math.hypot(p.e - was.e, p.n - was.n) < 0.25 && turned < 1.5) return r;
    g.painted = { e: p.e, n: p.n, bearingDeg: p.bearingDeg ?? 0, points: g.points };
    g.view = {
      label: g.label, left_m: r.left_m, bearing: r.bearing, turn: r.turn, cardinal: cardinalOf(r.bearing),
      distance: formatDistance(r.left_m, units()), straight: g.straight, replans: g.replans,
      off_m: r.proj.off, to: { e: g.to.e, n: g.to.n },
    };
    onChange(g.view);
    return r;
  }

  function start(target, callbacks = null) {
    const to = target && Number.isFinite(target.e) && Number.isFinite(target.n) ? { e: target.e, n: target.n } : null;
    const p = where();
    if (!to || !p) return false;
    if (g) finish('replaced');
    const label = target.label || t('guideme.place');
    if (Math.hypot(to.e - p.e, to.n - p.n) <= tuning.arriveM) {
      say(t('guideme.here', { place: label }));
      callbacks?.onArrive?.(callbacks.token);
      return true;
    }
    const line = lineFrom(p, to);
    g = { to, label, points: line.points, straight: line.straight, callbacks, strayT: 0, sinceReplan: 0, replans: 0, proj: null, view: null };
    tick = 0;
    say(line.straight ? t('guideme.straight', { place: label }) : t('guideme.start', { place: label }));
    paint(p);
    return true;
  }

  function finish(reason) {
    const old = g;
    g = null;
    onChange(null);
    if (reason !== 'arrived') old?.callbacks?.onStop?.({ ...old.callbacks.token, reason });
    return old;
  }

  function cancel(reason = 'button') {
    if (!g) return false;
    finish(reason);
    if (reason === 'button' || reason === 'escape') say(t('guideme.stopped'));
    return true;
  }

  function update(dt = 0) {
    if (!g) return;
    tick += dt;
    g.sinceReplan += dt;
    if (tick < tuning.tickS) return;
    const step = tick;
    tick = 0;
    const p = where();
    if (!p) return;
    if (Math.hypot(g.to.e - p.e, g.to.n - p.n) <= tuning.arriveM) {
      const old = finish('arrived');
      say(t('guideme.arrived', { place: old.label }));
      old.callbacks?.onArrive?.(old.callbacks.token);
      return;
    }
    const r = paint(p);
    if (!r) return;
    // Strayed: off the line, on the ground, for a moment (a step round a post is not straying).
    g.strayT = r.proj.off > tuning.strayM && !flying() ? g.strayT + step : 0;
    if (g.strayT >= tuning.strayS && g.sinceReplan >= tuning.replanGapS) {
      const line = lineFrom(p, g.to);
      g.points = line.points; g.straight = line.straight;
      g.strayT = 0; g.sinceReplan = 0; g.replans++;
      say(t('guideme.replanned'));
      paint(p);
    }
  }

  return {
    start,
    update,
    cancel,
    /** What is left of the way, from where the visitor stands, for the maps; [] when idle. */
    routeAhead() {
      const p = where();
      return g && p ? routeAhead(g.points, p, g.proj ?? undefined) : [];
    },
    get active() { return !!g; },
    get view() { return g?.view ?? null; },
    get target() { return g ? { ...g.to, label: g.label } : null; },
    get points() { return g ? g.points.map(([e, n]) => [e, n]) : []; },
  };
}

const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V5"/><path d="M6 11l6-6 6 6"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" '
  + 'stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/**
 * The chip over the hint: an arrow turned the way to go, the place, how far by the way and
 * which way it lies, and the key that stops it. Terse, in the Navigator's readout type.
 */
export function mountGuideChip({ doc = globalThis.document, parent = null, onCancel = () => {} } = {}) {
  if (!doc?.createElement) return { paint() {}, el: null };
  if (doc.head && !doc.getElementById('guide-me-css')) {
    const sheet = doc.createElement('link');
    sheet.id = 'guide-me-css'; sheet.rel = 'stylesheet';
    sheet.href = new URL('../css/guide-me.css', import.meta.url).href;
    doc.head.append(sheet);
  }
  const el = doc.createElement('div');
  el.className = 'guide-chip';
  el.id = 'guide-chip';
  el.setAttribute('role', 'status');
  el.hidden = true;
  el.innerHTML = `<i class="gc-arrow">${ARROW}</i><span class="gc-k"></span>`
    + '<strong class="gc-dest"></strong><span class="gc-dist"></span>'
    + `<button type="button" class="gc-stop">${CROSS}<span class="gc-stop-word"></span></button>`;
  const arrow = el.querySelector('.gc-arrow'), k = el.querySelector('.gc-k');
  const dest = el.querySelector('.gc-dest'), dist = el.querySelector('.gc-dist');
  const stop = el.querySelector('.gc-stop'), word = el.querySelector('.gc-stop-word');
  k.textContent = t('guideme.chip');
  word.textContent = t('guideme.clear');
  stop.setAttribute('aria-label', t('guideme.clear.label'));
  stop.title = t('guideme.clear.title');
  stop.addEventListener('click', () => onCancel());
  (parent ?? doc.body)?.prepend?.(el);
  let lastLabel = null;
  function paint(view) {
    if (!view) { el.hidden = true; lastLabel = null; return; }
    arrow.style.setProperty('--turn', `${Math.round(view.turn)}deg`);
    if (view.label !== lastLabel) { dest.textContent = view.label; dest.title = view.label; lastLabel = view.label; }
    dist.textContent = view.straight ? t('guideme.read.straight', { distance: view.distance, dir: view.cardinal })
      : t('guideme.read', { distance: view.distance, dir: view.cardinal });
    el.dataset.straight = String(!!view.straight);
    el.setAttribute('aria-label', t('guideme.aria', { place: view.label, distance: view.distance, dir: view.cardinal }));
    el.hidden = false;
  }
  return { paint, el };
}
