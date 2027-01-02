// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ball-crowd-1871.js — T-4172 (W12): the White Stockings' game days at their Lake Park grounds.
 *
 * The leftovers list (2026-12-12): "the ball grounds have no game-day crowd". On the club's home
 * dates of 1871 (data/humans/ball_games_1871.json, after Baseball-Reference's schedule) the grounds
 * fill through the early afternoon, stand through the game and empty after it. The last game
 * before the fire, 29 September, began at 3:05 before at least 7,000 (SABR, after the Tribune).
 *
 * Where each stands is laid once from the file: on the stands' rows (the landmark's `tiers`, copied
 * into the file and checked against the sidecar by the test), then the ground beside the lines,
 * then the ropes along the outfield fences. A game's `share` says how far down that order it
 * fills: the stands first, the outfield ropes only for the biggest crowds. Everyone faces the
 * pitcher's points. Drawn by the crowd layer (crowd.js) as its standing people, never handed
 * over as whole figures (`far`).
 *
 * People never pop in or out (T-3553): one comes in through the nearest gate, listed there for
 * the minute they arrive and at their place after it (the crowd layer walks them over, and up the
 * stand's rows, which `decks()` gives as ground); going, they walk back to the gate and fade there.
 *
 * Pure: no three.js, no DOM. Reconstructed (L-1871-ball-crowd-4172): every crowd but 29
 * September's, the hours, and where each stands.
 */
import { hash01, TIER_SHARE } from './fire-crowd.js';

const CHILD = /^child_/;
const deg = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const minutesOf = (hm) => { const [h, m] = String(hm ?? '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

/** The footprint's (u, v) to the scene's local (e, n), as the landmark is placed (clockwise turn). */
export function placer({ local_e = 0, local_n = 0, rotation_deg = 0 } = {}) {
  const th = (rotation_deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  return {
    at: (u, v) => [local_e + u * c + v * s, local_n - u * s + v * c],
    /** a direction in the footprint (du, dv) as a compass heading in the scene */
    heading: (du, dv) => deg(du * c + dv * s, -du * s + dv * c),
  };
}

/** The game on an ISO date, or null. */
export function gameOn(doc, date) {
  const d = /^(\d{4}-\d{2}-\d{2})/.exec(String(date ?? ''))?.[1];
  return d ? (doc?.games ?? []).find((g) => g.date === d) ?? null : null;
}

/** A tier's rows as decks ({ id, y, pts }): row i's floor `z0 + i * rise`, `tread` deep, back from its line. */
export function tierDecks(doc, groundAt = () => 0) {
  const P = placer(doc?.placement);
  const out = [];
  (doc?.tiers ?? []).forEach((t, ti) => {
    const [[ax, ay], [bx, by]] = t.line;
    const L = Math.hypot(bx - ax, by - ay), tu = (bx - ax) / L, tv = (by - ay) / L;
    const nu = tv, nv = -tu;   // the field side (landmark_1871.py line_frame): the rows climb away from it
    const [me, mn] = P.at((ax + bx) / 2, (ay + by) / 2);
    const base = groundAt(me, mn);
    for (let i = 0; i < t.n; i++) {
      const d0 = -(i + 1) * t.tread, d1 = -i * t.tread;
      const ring = [[0, d1], [L, d1], [L, d0], [0, d0]].map(([s, d]) => P.at(ax + tu * s + nu * d, ay + tv * s + nv * d));
      out.push({ id: `ball-tier:${ti}:${i}`, y: base + t.z0 + i * t.rise, pts: ring });
    }
  });
  return out;
}

/**
 * Lay the grounds' places: [{ k, e, n, heading, fill, gate: { e, n }, come, go }], deterministic.
 * `fill` orders who is there for a game's share (the stands, then the lines, then the ropes).
 */
export function layGrounds(doc) {
  if (!doc?.placement) return [];
  const P = placer(doc.placement);
  const [lu, lv] = doc.look_at ?? [0, 0];
  const gates = doc.gates ?? [];
  const [c0, c1] = (doc.hours?.come ?? ['14:00', '15:00']).map(minutesOf);
  const [g0, g1] = (doc.hours?.go ?? ['17:00', '17:30']).map(minutesOf);
  const out = [];
  const add = (u, v, f0, f1, key, jitter = 0.18) => {
    const r = (salt) => hash01(`ball:${key}:${salt}`);
    const ju = u + (r('ju') - 0.5) * jitter, jv = v + (r('jv') - 0.5) * jitter;
    const [e, n] = P.at(ju, jv);
    let gate = null, best = Infinity;
    for (const [gu, gv] of gates) { const d = Math.hypot(gu - ju, gv - jv); if (d < best) { best = d; gate = P.at(gu, gv); } }
    out.push({ k: key, e, n,
      heading: (P.heading(lu - ju, lv - jv) + (r('look') - 0.5) * 50 + 360) % 360,
      fill: f0 + (f1 - f0) * r('fill'),
      gate: gate ? { e: gate[0], n: gate[1] } : null,
      // most come in the last half hour before the game
      come: c0 + (c1 - c0) * Math.sqrt(r('come')),
      go: g0 + (g1 - g0) * r('go'),
      who: r('who') });
  };
  const [tf0, tf1] = doc.tier_fill ?? [0, 0.45];
  const apart = doc.tier_apart_m ?? 0.62;
  (doc.tiers ?? []).forEach((t, ti) => {
    const [[ax, ay], [bx, by]] = t.line;
    const L = Math.hypot(bx - ax, by - ay), tu = (bx - ax) / L, tv = (by - ay) / L;
    const nu = tv, nv = -tu;
    const aisles = t.aisles ?? [];
    for (let i = 0; i < t.n; i++) {
      // standing on the row's floor, before its bench (the seat plank is at the row's back)
      const d = -i * t.tread - 0.22;
      for (let s = 0.45; s < L - 0.3; s += apart) {
        if (aisles.some((a) => Math.abs(a - s) < 0.75)) continue;
        add(ax + tu * s + nu * d, ay + tv * s + nv * d, tf0, tf1, `t${ti}:${i}:${Math.round(s * 10)}`);
      }
    }
  });
  for (const z of doc.standing ?? []) {
    const [u0, v0, u1, v1] = z.box;
    const want = Math.round((u1 - u0) * (v1 - v0) * (z.per_m2 ?? 0.5));
    const [f0, f1] = z.fill ?? [0.5, 1];
    // T-4931. Keep the original guest list and try each person's old spot
    // first. If shoulders would overlap, look for a gap in this same strip.
    // The grid is temporary and only built when laying out the grounds.
    const gap = 0.6, margin = gap / 2;
    const pitch = Math.ceil((u1 - u0) / gap) + 2;
    const occupied = new Map();
    const reserved = (u, v, pad) => (z.clear ?? []).some(([a, b, c, d]) =>
      u > a - pad && u < c + pad && v > b - pad && v < d + pad);
    function take(u, v) {
      if (u < u0 + margin || u > u1 - margin || v < v0 + margin || v > v1 - margin || reserved(u, v, margin)) return false;
      const cell = Math.floor((u - u0) / gap) + pitch * Math.floor((v - v0) / gap);
      for (let row = -1; row <= 1; row++) for (let col = -1; col <= 1; col++) {
        const nearby = occupied.get(cell + row * pitch + col);
        if (nearby?.some(([x, y]) => (x - u) ** 2 + (y - v) ** 2 < gap * gap)) return false;
      }
      if (!occupied.has(cell)) occupied.set(cell, []);
      occupied.get(cell).push([u, v]);
      return true;
    }
    for (let k = 0; k < want; k++) {
      const key = `${z.name}:${k}`;
      const r = salt => hash01(`ball:${key}:${salt}`);
      const u = u0 + (u1 - u0) * r('u'), v = v0 + (v1 - v0) * r('v');
      if (reserved(u, v, 0)) continue;
      let x = u + (r('ju') - 0.5) * 0.18, y = v + (r('jv') - 0.5) * 0.18;
      for (let attempt = 0; attempt < 48; attempt++) {
        if (take(x, y)) { add(x, y, f0, f1, key, 0); break; }
        x = u0 + margin + (u1 - u0 - gap) * r(`u:${attempt}`);
        y = v0 + margin + (v1 - v0 - gap) * r(`v:${attempt}`);
      }
    }
  }
  return out;
}

/**
 * THE SOURCE (crowd.js `addSource`). `doc` the file, `date()` the scene's ISO date, `hour()` its
 * hour (0-24), `people` the town's carded people whose dresses the crowd wears, `tier()` the crowd's
 * detail, `off()` true while the fire or its days after have the city.
 */
/**
 * T-4175 (Kevin 2026-12-18: the spectators "don't react"): how high one of the crowd is off their
 * place `ms` after a cheer began, a cheer of `s` seconds: up on their toes and down, two or three
 * times, each a little lower, begun a moment after the hit as the crowd takes it in, by their own
 * `seed` (0..1). Some only watch (`seed` under QUIET). Metres.
 */
export const BOUNCE = Object.freeze({ up_m: 0.075, hz: 1.7, lag_s: 0.6, quiet: 0.3 });
export function bounceAt(seed, ms, s) {
  if (!(seed >= BOUNCE.quiet) || !Number.isFinite(ms) || !(s > 0)) return 0;
  const t = ms / 1000 - BOUNCE.lag_s * ((seed - BOUNCE.quiet) / (1 - BOUNCE.quiet));
  if (t <= 0 || t >= s) return 0;
  return BOUNCE.up_m * (0.7 + 0.3 * seed) * Math.abs(Math.sin(Math.PI * BOUNCE.hz * t)) * (1 - t / s);
}

export function createBallCrowd({ doc, date = () => null, hour = () => null, people = [], tier = () => 'full', off = () => false,
  cheer = () => null, now = () => (globalThis.performance?.now?.() ?? Date.now()) } = {}) {
  // T-4175: the crowd's cheer, read as it is drawn (cheer(): { at, s } in now()'s milliseconds, or null).
  const seeds = new Map();
  const bounce = (key) => {
    const c = cheer();
    if (!c) return 0;
    let seed = seeds.get(key);
    if (seed === undefined) { seed = hash01(`ball:hop:${key}`); seeds.set(key, seed); }
    return bounceAt(seed, now() - c.at, c.s);
  };
  const wearers = people.filter((p) => p?.asset_id && p.person);
  const grown = wearers.filter((p) => !CHILD.test(p.asset_id));
  let laid = null, box = null;
  const stats = { laid: 0, out: 0, game: null };

  function outdoors(v, within = 600, limit = 1500, dedicated = false) {
    stats.out = 0;
    const g = gameOn(doc, date());
    stats.game = g?.date ?? null;
    const h = hour();
    if (!g || !v || off() || !Number.isFinite(h) || !wearers.length) return [];
    const m = h * 60;
    if (!box) {
      laid ??= layGrounds(doc); stats.laid = laid.length;
      box = laid.reduce((b, p) => [Math.min(b[0], p.e), Math.min(b[1], p.n), Math.max(b[2], p.e), Math.max(b[3], p.n)], [Infinity, Infinity, -Infinity, -Infinity]);
    }
    if (!laid.length || v.e < box[0] - within || v.e > box[2] + within || v.n < box[1] - within || v.n > box[3] + within) return [];
    const share = (g.share ?? 0.6) * (TIER_SHARE[tier()] ?? 1);
    const out = [];
    for (const p of laid) {
      if (dedicated && /^t\d+:/.test(p.k)) continue;
      if (p.fill >= share || m < p.come || m >= p.go + 1) continue;
      const atGate = p.gate && (m < p.come + 1 || m >= p.go);
      const place = atGate ? p.gate : p;
      const d = Math.hypot(place.e - v.e, place.n - v.n);
      if (d > within) continue;
      // a stand's crowd was men and women; the children came on a grown-up's ticket, a few
      const pool = p.who < 0.92 && grown.length ? grown : wearers;
      const who = pool[Math.floor(hash01(`ball:who:${p.k}`) * pool.length)];
      out.push({ person: `ball:${p.k}`, asset_id: who.asset_id, dress_of: who.person, d, far: true, kind: 'spectator',
        activity: 'stand', at: { e: place.e, n: place.n, heading_deg: atGate ? deg(p.e - place.e, p.n - place.n) : p.heading },
        ...(atGate ? {} : { bounce }) });
    }
    out.sort((a, b) => a.d - b.d);
    if (out.length > limit) out.length = limit;
    stats.out = out.length;
    return out;
  }
  // T-4175 (round four): the spectators present, for the stands' talk heard between the plays
  // (city-audio.js standsHum): how many, all of them whatever the device draws, and the nearest
  // to (e, n). Read again at most every half second.
  let heardAt = -Infinity, heardKey = '', heardLast = null;
  function heard(e, n) {
    const g = gameOn(doc, date()), h = hour();
    if (!g || off() || !Number.isFinite(h) || !Number.isFinite(e) || !Number.isFinite(n)) return null;
    const t = now(), key = `${g.date}:${Math.round(e)}:${Math.round(n)}`;
    if (t - heardAt < 500 && key === heardKey) return heardLast;
    heardAt = t; heardKey = key;
    laid ??= layGrounds(doc);
    const m = h * 60, share = g.share ?? 0.6;
    let people = 0, best = Infinity, near = null;
    for (const p of laid) {
      if (p.fill >= share || m < p.come || m >= p.go + 1) continue;
      people += 1;
      const d = Math.hypot(p.e - e, p.n - n);
      if (d < best) { best = d; near = p; }
    }
    heardLast = people ? { people, d: best, e: near.e, n: near.n } : null;
    return heardLast;
  }
  return { outdoors, heard, stats, doc, off, cheer, laid: () => laid };
}
