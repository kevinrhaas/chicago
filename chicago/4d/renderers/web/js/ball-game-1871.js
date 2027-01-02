// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ball-game-1871.js — T-4175 (P6): the White Stockings at play on their game days, 1871.
 *
 * The ticket: "White Stockings ball players on game days: both nines in 1871 uniforms,
 * underhand pitching, no mound, batting, fielding, running, an umpire, innings looping, the crowd
 * reacting to hits; built on the people rigs, never from primitives".
 *
 * On a home date (data/humans/ball_games_1871.json `games`) the two nines come in through the
 * grounds' gate from `players.come`, each to its bench (the grounds' own, `players.benches`), and
 * the game is played until `players.end`. This module writes it as a jaunt stage
 * (jaunt-stage.js): a cast of unnamed figures on the shirt-and-waistcoat body in their club's
 * wear (human-wear.js `ball_*`), with beats: walks, the pitch, the swing, the throw and the catch
 * (human-fight.js BALL_ACTS, the bat and the ball in the hand), the umpire's hand at an out, and
 * the spectators before the stand cheering the home nine's hits and runs (`cheer`). The stage
 * loops (`loop_s`, `loop_from`): an inning, the visitors at bat and then the White Stockings,
 * over again while the game lasts, every player back where he began it.
 *
 * The ball in flight is not anyone's to hold: `flights` lists each throw, pitch and hit on the
 * stage's clock, and `ballAt(plan, clock)` says where it is (main.js draws it there).
 *
 * The 1871 rules (base_ball_guide_1871): the bases ninety feet apart, the pitcher between his two
 * lines at 45 and 51 feet from home with no mound, the ball "delivered with the arm swinging
 * perpendicularly", the striker standing at the plate; three out and the sides change. The
 * order, the plays and where each fielder stands are reconstructed (L-1871-ball-players-4175).
 *
 * Pure: no three.js, no DOM.
 */
import { placer, gameOn } from './ball-crowd-1871.js';
import { hash01 } from './fire-crowd.js';

const deg = (de, dn) => ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
const r2 = (x) => Math.round(x * 100) / 100;
const minutesOf = (hm) => { const [h, m] = String(hm ?? '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

/** Paces, m/s, as jaunt-stage.js PACES names them. */
const SPEED = { walk: 1.3, brisk: 1.75, jog: 2.6, run: 3.6, sprint: 5.6 };
/** When a motion lets the ball go, or meets it (human-fight.js MOTIONS). */
const PITCH_RELEASE = 0.85, SWING_HIT = 0.6, THROW_RELEASE = 0.55, CATCH_REACH = 0.25;
/** Seconds a player takes to get up off the bench before he walks. */
const RISE_S = 0.75;
/** How near the visitor must be (m, from home plate) for the game to be played for them. */
export const PLAY_M = 650;
export const BALL_RADIUS_M = 0.037;
/** The nine positions, where each stands in the field (m: x down the first-base line, y down
 *  the third-base line, from home): reconstructed, the infield close to its bags as in 1871. */
export const FIELD = Object.freeze({
  p: [10.4, 10.4], c: [-4.6, -4.6], b1: [26, 2.5], b2: [30, 21], ss: [21, 30], b3: [2.5, 26], lf: [22, 62], cf: [50, 50], rf: [62, 22],
});
const ORDER = Object.freeze(['p', 'c', 'b1', 'b2', 'b3', 'ss', 'lf', 'cf', 'rf']);
const POSITION = Object.freeze({ p: 'pitcher', c: 'catcher', b1: 'first base', b2: 'second base', b3: 'third base', ss: 'short stop', lf: 'left field', cf: 'centre field', rf: 'right field' });
const ORDINAL = Object.freeze(['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth']);
const MONTHS = Object.freeze(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
/** Retrosheet's notice, as its terms ask wherever its information is used (retrosheet_game_logs_1871). */
/** The named men's seeded looks (reconstructed): complexions and eyes of the 1871 clubs' range. */
const LOOKS = Object.freeze({ complexion: Object.freeze(['fair', 'light', 'ruddy']), eyes: Object.freeze(['blue', 'grey', 'hazel', 'brown']) });
export const RETRO = 'Retrosheet: the information used here was obtained free of charge from and is copyrighted by Retrosheet; interested parties may contact Retrosheet at www.retrosheet.org';
const dayWords = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : null; };

/** A game's two nines in their batting order, [[name, position], ...] each, and its umpire, or
 *  null where the file gives no whole nine of the nine places for either side. */
export function lineupOf(game) {
  const n = game?.nines;
  const whole = (list) => Array.isArray(list) && list.length === 9 && list.every((x) => Array.isArray(x) && typeof x[0] === 'string' && ORDER.includes(x[1]))
    && new Set(list.map((x) => x[1])).size === 9;
  return n && whole(n.home) && whole(n.visitors) ? { home: n.home, visitors: n.visitors, umpire: typeof n.umpire === 'string' ? n.umpire : null } : null;
}

/** The diamond: field metres (x, y) to the scene's (e, n), and compass headings. */
export function diamond(players) {
  const d = players?.diamond;
  if (!d) return null;
  const [he, hn] = d.home;
  const unit = ([e, n]) => { const L = Math.hypot(e - he, n - hn); return [(e - he) / L, (n - hn) / L]; };
  const f1 = unit(d.first_toward), f3 = unit(d.third_toward);
  const at = ([x, y]) => [r2(he + x * f1[0] + y * f3[0]), r2(hn + x * f1[1] + y * f3[1])];
  const heading = ([x, y]) => r2(deg(x * f1[0] + y * f3[0], x * f1[1] + y * f3[1]));
  const B = d.base_m ?? 27.43;
  return { at, heading, base: B, bases: { home: [0, 0], b1: [B, 0], b2: [B, B], b3: [0, B] }, f1, f3, home: [he, hn],
    /** scene (e, n) back to field (x, y) */
    field: ([e, n]) => { const de = e - he, dn = n - hn; return [de * f1[0] + dn * f1[1], de * f3[0] + dn * f3[1]]; } };
}

/** The White Stockings' wear on `date` (spring and summer), and the visitors'. */
export function wearsOn(players, game) {
  const d = String(game?.date ?? '');
  const home = (players?.home_wear ?? []).find((w) => !w.until || d <= w.until)?.wear ?? null;
  return { home, visitors: players?.visitor_wear?.[game?.visitors] ?? null };
}

/** Whether the players are out on `minute` (of the day) of a game day. */
export function playersOut(players, minute) {
  const a = minutesOf(players?.come), b = minutesOf(players?.end);
  return Number.isFinite(minute) && a !== null && b !== null && minute >= a && minute < b;
}

/**
 * T-4175 (round three: "no score shown"): what the grounds' scoreboard shows on `date` at
 * `minute`: the day's runs, inning by inning, as Retrosheet's game log gives them
 * (`games[].line`), each inning hung as it is played between `players.innings` from..to (the
 * visitors' half, then the White Stockings'), the whole line once the game is over; null on a
 * day without a game. { visitors: [runs | null x 9], home: [...], over }.
 */
export function boardAt(doc, { date = null, minute = null } = {}) {
  const game = gameOn(doc, date), span = doc?.players?.innings;
  if (!game?.line || !span) return null;
  const a = minutesOf(span.from), b = minutesOf(span.to);
  if (a === null || b === null || !Number.isFinite(minute)) return null;
  const per = (b - a) / 9;
  const hung = (side, half) => game.line[side].map((r, i) => (minute >= a + per * (i + half) ? r : null));
  const visitors = hung('visitors', 0.5), home = hung('home', 1);
  // T-4175 (round four): the board's last frame, "R", the runs in all so far (`scoreboard.total`)
  const runs = (side) => (side.some((r) => r !== null) ? side.reduce((t, r) => t + (r ?? 0), 0) : null);
  const total = doc.players.scoreboard?.total ? { visitors: runs(visitors), home: runs(home) } : null;
  return { visitors, home, total, over: minute >= b };
}

/** Where the scoreboard's face is in the scene: its middle { e, n }, the compass heading it faces,
 *  its width and height (m) and its bottom over the ground (`players.scoreboard`). */
export function boardPlace(doc) {
  const sb = doc?.players?.scoreboard;
  if (!sb?.line || !sb?.z) return null;
  const P = placer(doc.placement);
  const [[au, av], [bu, bv]] = sb.line;
  const L = Math.hypot(bu - au, bv - av), tu = (bu - au) / L, tv = (bv - av) / L;
  // seen from the side on which the line's start is to the left (landmark_1871.py line_frame)
  const nu = tv, nv = -tu, out = 0.05;
  const [e, n] = P.at((au + bu) / 2 + nu * out, (av + bv) / 2 + nv * out);
  return { e, n, heading: P.heading(nu, nv), w: L, h: sb.z[1] - sb.z[0], z0: sb.z[0] };
}

/** The game's plan for `date` at `minute`: { id, kind, game, stage, flights } or null. */
export function planGame(doc, { date = null, minute = null } = {}) {
  const players = doc?.players;
  const game = gameOn(doc, date);
  if (!game || !players || !playersOut(players, minute)) return null;
  const D = diamond(players);
  const wears = wearsOn(players, game);
  if (!D || !wears.home || !wears.visitors) return null;
  return { id: `ball:${game.date}`, kind: 'ball', game: { date: game.date, visitors: game.visitors },
    ...script(doc, D, wears, game) };
}

/** Where the ball is on the stage's clock: { e, n, h } (h over the ground) or null (in a hand). */
export function ballAt(plan, clock) {
  for (const f of plan?.flights ?? []) {
    if (clock < f.t0 || clock > f.t1) continue;
    const s = (clock - f.t0) / Math.max(1e-6, f.t1 - f.t0);
    const e = f.a[0] + (f.b[0] - f.a[0]) * s, n = f.a[1] + (f.b[1] - f.a[1]) * s;
    let h = f.a[2] + (f.b[2] - f.a[2]) * s + f.up * 4 * s * (1 - s);
    if (f.ground) {
      // T-4934: three arcs through the two audible contacts. Interpolate
      // between the prescribed heights and add the fall under gravity.
      const [first, second] = f.bounces;
      const start = clock < first ? f.t0 : clock < second ? first : second;
      const end = clock < first ? first : clock < second ? second : f.t1;
      const from = clock < first ? f.a[2] : BALL_RADIUS_M;
      const to = clock < second ? BALL_RADIUS_M : f.b[2];
      h = from + (to - from) * (clock - start) / (end - start)
        + 0.5 * 9.81 * (clock - start) * (end - clock);
    }
    return { e, n, h };
  }
  return null;
}

/** The bats lying on the ground at the stage's clock: [{ e, n, yaw }] (yaw in degrees, as the cast's headings). */
export function batsAt(plan, clock) {
  const out = [];
  for (const b of plan?.bats ?? []) if (clock >= b.t0 && clock < b.t1) out.push({ e: b.at[0], n: b.at[1], yaw: b.yaw });
  return out;
}

/** The game written out: the cast, their beats, the ball's flights, and the loop. */
function script(doc, D, wears, game = null) {
  const players = doc.players;
  const P = placer(doc.placement);
  const cast = new Map();
  const flights = [];
  const F = (xy) => D.at(xy);
  const toward = (from, to) => { const a = D.field(from), b = D.field(to); return D.heading([b[0] - a[0], b[1] - a[1]]); };

  // The benches (the grounds' own plank benches, landmark_1871.py `bench`, a seat 0.45 m high): nine
  // to a bench in the order they bat. A player's seat is on the bench's line, his back to it and
  // his face to the field, his feet on the ground before it (human-life.js `bench`); `front` is the
  // step before it he walks to and from.
  const seats = (line) => {
    const [[au, av], [bu, bv]] = line;
    const plate = D.home;
    return Array.from({ length: 9 }, (_, i) => {
      const k = (i + 0.5) / 9, u = au + (bu - au) * k, v = av + (bv - av) * k;
      const L = Math.hypot(bu - au, bv - av), nu = -(bv - av) / L, nv = (bu - au) / L;
      const [e1, n1] = P.at(u + nu * 0.9, v + nv * 0.9), [e2, n2] = P.at(u - nu * 0.9, v - nv * 0.9);
      const toPlate = Math.hypot(e1 - plate[0], n1 - plate[1]) < Math.hypot(e2 - plate[0], n2 - plate[1]) ? 1 : -1;
      const seat = P.at(u + toPlate * nu * 0.06, v + toPlate * nv * 0.06).map(r2);
      const front = (toPlate > 0 ? [e1, n1] : [e2, n2]).map(r2);
      // his bat laid on the ground beside his feet, between him and the next man, its handle by
      // the bench and its barrel toward the field
      const side = (bu - au) / L * 0.26, sideV = (bv - av) / L * 0.26;
      const bat = P.at(u + toPlate * nu * 0.3 + side, v + toPlate * nv * 0.3 + sideV).map(r2);
      const facing = deg(front[0] - seat[0], front[1] - seat[1]);
      return { seat, front, bat, batYaw: r2(facing + 24 * (hash01(`ball:bat:${i}`) - 0.5)), heading: r2(facing) };
    });
  };
  const bench = { home: seats(players.benches.home), visitors: seats(players.benches.visitors) };
  // Each bench's way on and off the field: a mark on the foul side before it.
  const door = { home: F([14, -6]), visitors: F([-6, 12]) };
  const gate = (() => { const g = doc.gates?.[players.gate ?? 0] ?? [0, 0]; return P.at(g[0], g[1]).map(r2); })();
  // The way in from the gate: clear of the first-base stand's end and the crowd beside the line.
  const gateWay = [P.at(6, 89.5), P.at(11.5, 92)].map((p) => p.map(r2));
  const visitorsWay = [P.at(11.2, 110), P.at(11.5, 123.2), P.at(20, 125.6)].map((p) => p.map(r2));
  const facePlate = (pt) => toward(pt, F([12, 12]));

  const add = (id, c) => { cast.set(id, { ...c, extra: id, beats: [], pos: c.at, free: 0, seated: false }); return cast.get(id); };
  const team = { home: [], visitors: [] };
  // T-4175 (Kevin 2026-12-18: "the players are unnamed"): the day's two nines as they batted, by
  // name and place in the field (Retrosheet's game log of the day, `nines`), the umpire too; a
  // day without them is played by the nine places unnamed, as before.
  const nines = lineupOf(game);
  const clubOf = { home: 'the White Stockings', visitors: game?.visitors ? `the ${game.visitors}` : 'the visitors' };
  const when = game?.date ? dayWords(game.date) : null;
  // The National Association's players and umpires of 1871 were white men (the colour line the
  // clubs kept): a named man is drawn under a seeded complexion, eyes and hair of that range, not
  // the town's any face: his face from the European reference pool, as the town's (an artistic
  // reference group, human_variation_kit.py photo_pool), under the complexion.
  const looksOf = (name) => {
    if (!name) return null;
    const pick = (list, salt) => list[Math.floor(hash01(`ball:looks:${name}:${salt}`) * list.length) % list.length];
    const drawn = (v) => ({ value: v, drawn: v, grade: 'reconstructed' });
    return { sex: 'male', photo_pool: 'european', looks: { complexion: drawn(pick(LOOKS.complexion, 'c')), eyes: drawn(pick(LOOKS.eyes, 'e')),
      grade: 'reconstructed', liberty: 'L-1871-ball-players-4175' } };
  };
  for (const side of ['home', 'visitors']) {
    (nines?.[side] ?? ORDER.map((pos) => [null, pos])).forEach(([name, pos], i) => {
      const id = `ball_${side}_${pos}`;
      add(id, { dress: players.body, wear: side === 'home' ? wears.home : wears.visitors, scene: '1871',
        name: name ? `${name}, ${POSITION[pos]}, ${clubOf[side].replace(/^the /, '')}` : `${side === 'home' ? 'A White Stockings player' : 'A visiting player'}, ${POSITION[pos]} (unnamed)`,
        ...(name ? { about: `Batted ${ORDINAL[i]} and played ${POSITION[pos]} for ${clubOf[side]}${when ? ` on ${when}` : ''}, by the game's box score (${RETRO}). His face, his build and every play here are reconstructed.` } : {}),
        ...(name ? { record: looksOf(name) } : {}),
        at: gate, heading: 0, hidden: true });
      team[side].push({ id, pos, name, seat: bench[side][i].seat, front: bench[side][i].front, facing: bench[side][i].heading,
        bat: bench[side][i].bat, batYaw: bench[side][i].batYaw });
    });
  }
  add('ball_umpire', { dress: players.umpire_dress, scene: '1871',
    name: nines?.umpire ? `${nines.umpire}, umpire` : 'The umpire (unnamed)',
    ...(nines?.umpire ? { about: `Umpired the game${when ? ` of ${when}` : ''}, by its box score (${RETRO}). His face and dress are reconstructed.`, record: looksOf(nines.umpire) } : {}),
    at: gate, heading: 0, hidden: true });
  const cheerers = (players.cheer?.line ?? []).map(([u, v], i) => {
    const at = P.at(u, v).map(r2);
    const dress = players.cheer.dress[i % players.cheer.dress.length];
    return add(`ball_cheer_${i}`, { dress, scene: '1871', name: 'A spectator before the stand (unnamed)', at, heading: facePlate(at), tier: 'desktop' });
  });

  // ---- the beats ------------------------------------------------------------------------
  const beat = (id, b) => { cast.get(id).beats.push({ ...b, t: r2(b.t) }); };
  /** Walk `id` from where he is along `pts` from `t` at `pace`; returns when he arrives. One sitting
   *  on the bench gets up first. */
  function walk(id, t, pts, pace = 'walk', end = null) {
    const m = cast.get(id);
    if (m.seated) { beat(id, { t, pose: 'stand', ease: 0.7 }); t += RISE_S; m.seated = false; }
    let len = 0, from = m.pos;
    for (const p of pts) { len += Math.hypot(p[0] - from[0], p[1] - from[1]); from = p; }
    beat(id, { t, walk: pts.map((p) => [r2(p[0]), r2(p[1])]), ...(pace !== 'walk' ? { pace } : {}), ...(end !== null ? { heading: end } : {}) });
    m.pos = pts[pts.length - 1];
    m.free = t + len / SPEED[pace] + 0.4;
    return m.free;
  }
  const hand = (id) => cast.get(id).pos;
  // T-4175: what is heard (main.js plays it where it happens: the bat's crack, a ball into bare
  // hands, the umpire's call, the crowd's cheer), and the moments the stands' crowd jumps up.
  const sounds = [], cheers = [];
  const sound = (t, kind, at, h = 1.2) => { sounds.push({ t: r2(t), kind, at: [r2(at[0]), r2(at[1])], h }); };
  // T-4175 (round three): every striker's bat is somewhere: in his hands, flung down by the plate
  // as he runs (and taken up again on his way back), or laid on the ground before his place on
  // the bench. `bats` are the times each lies on the ground ({ t0, t1, at, yaw }).
  const bats = [], lying = new Map();
  const layBat = (id, t, at, yaw) => { cast.get(id).hasBat = false; lying.set(id, { t0: r2(t), at: [r2(at[0]), r2(at[1])], yaw: r2(yaw) }); };
  const takeBat = (id, t) => {
    const l = lying.get(id);
    cast.get(id).hasBat = true;
    beat(id, { t, arm: 'bat' });
    if (l) { bats.push({ ...l, t1: r2(t) }); lying.delete(id); }
  };
  /** A player of `side` to his seat on the bench (from the step before it) and down on it. */
  function toSeat(id, side, t, pace = 'jog') {
    const p = team[side].find((x) => x.id === id), m = cast.get(id);
    if (m.pos[0] === p.seat[0] && m.pos[1] === p.seat[1]) return t;
    const arrive = walk(id, Math.max(t, m.free), [door[side], p.front, p.seat], pace, p.facing);
    beat(id, { t: arrive, pose: 'bench_feet', ease: 0.9 });
    m.seated = true;
    m.free = arrive + 0.9;
    if (m.hasBat) { beat(id, { t: m.free, arm: 'none' }); layBat(id, m.free, p.bat, p.batYaw); }
    return m.free;
  }
  /** The ball from `a` to `b` (scene e, n), at heights, over `dur` s, rising `up` m in the middle. */
  const fly = (t0, a, ha, b, hb, dur, up = 0, ground = false) => {
    const flight = { t0: r2(t0), t1: r2(t0 + dur), a: [r2(a[0]), r2(a[1]), ha], b: [r2(b[0]), r2(b[1]), hb], up };
    if (ground) {
      flight.ground = true;
      flight.bounces = [1, 2].map(k => r2(t0 + dur * k / 3));
      for (const t of flight.bounces) {
        const s = (t - flight.t0) / (flight.t1 - flight.t0);
        sound(t, 'bounce', [0, 1].map(i => flight.a[i] + s * (flight.b[i] - flight.a[i])), BALL_RADIUS_M);
      }
    }
    flights.push(flight);
    return t0 + dur;
  };
  /** `from` throws to `to` at `t`: the throw, the flight, the catch; returns when it is caught. */
  function toss(from, to, t, { up = null } = {}) {
    const a = hand(from), b = hand(to);
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    beat(from, { t, face: b, act: 'throw' });
    const rel = t + THROW_RELEASE;
    beat(from, { t: rel, arm: 'none' });
    const dur = Math.max(0.45, d / 24);
    const arrive = fly(rel, a, 1.7, b, 1.1, dur, up ?? Math.min(6, d / 9));
    beat(to, { t: Math.max(rel, arrive - CATCH_REACH), face: a, act: 'catch' });
    beat(to, { t: arrive, arm: 'ball' });
    sound(arrive, 'catch', b);
    return arrive;
  }
  // The crowd before the stand: a cheer and the stands jumping up at the White Stockings' hits and
  // runs, applause for a visitor's hit or a fine out by the home nine. A spectator still at his last
  // cheer or clap lets the next one go by.
  const react = (t, act) => {
    for (const c of cheerers) {
      const at = t + (c.at[0] % 0.5);
      if (at < (c.busy ?? 0)) continue;
      beat(c.extra, { t: at, act });
      c.busy = at + 2.6;
    }
    if (act === 'cheer') { cheers.push({ t: r2(t), s: 3.2 }); sound(t + 0.3, 'cheer', F([30, 30]), 2); }
  };
  const cheer = (t) => react(t, 'cheer');
  const clap = (t) => react(t, 'clap');
  const umpireCalls = (t, { out = true } = {}) => {
    beat('ball_umpire', { t, talk: true }); beat('ball_umpire', { t: t + 1.6, talk: false });
    if (out) sound(t + 0.1, 'call', hand('ball_umpire'), 1.6);
  };

  // A side takes the field, or comes in off it.
  function takeField(side, t) {
    let end = t;
    team[side].forEach((p, i) => {
      const spot = F(FIELD[p.pos]);
      const arrive = walk(p.id, t + i * 0.7, [door[side], spot], 'jog', p.pos === 'c' || p.pos === 'p' ? toward(spot, D.home) : facePlate(spot));
      if (p.pos === 'p') beat(p.id, { t: arrive, arm: 'ball' });
      end = Math.max(end, arrive);
    });
    return end;
  }
  function comeIn(side, t, { ballWith = null } = {}) {
    let end = t;
    team[side].forEach((p, i) => {
      const m = cast.get(p.id);
      if (m.pos[0] === p.seat[0] && m.pos[1] === p.seat[1]) return;
      if (p.id === ballWith) beat(p.id, { t: t + i * 0.5, arm: 'none' });
      end = Math.max(end, toSeat(p.id, side, t + i * 0.5));
    });
    return end;
  }

  // ---- the intro: both nines and the umpire in through the gate, to their benches --------
  // The clubs' bats are laid out before the benches before the nines come in.
  for (const side of ['home', 'visitors']) for (const p of team[side]) layBat(p.id, 0, p.bat, p.batYaw);
  let t = 1;
  for (const side of ['home', 'visitors']) {
    team[side].forEach((p) => {
      beat(p.id, { t, show: true });
      walk(p.id, t + 0.2, [...gateWay, ...(side === 'visitors' ? visitorsWay : []), p.front], 'walk');
      toSeat(p.id, side, cast.get(p.id).free, 'walk');
      t += 1.6;
    });
    t += 4;
  }
  beat('ball_umpire', { t, show: true });
  const umpSpot = F([3.5, -3.5]);
  walk('ball_umpire', t + 0.2, [...gateWay, umpSpot], 'walk', toward(umpSpot, F([12, 6])));
  let T = Math.max(...[...cast.values()].map((m) => m.free)) + 4;
  const loopFrom = r2(T);

  // ---- the plays --------------------------------------------------------------------------
  // field (fielding) and bat (batting) sides; `mirror` swaps the plays left for right.
  function halfInning(bat, fld, T0, mirror) {
    const pos = (k) => team[fld].find((p) => p.pos === (mirror ? ({ ss: 'b2', b2: 'ss', lf: 'rf', rf: 'lf' }[k] ?? k) : k)).id;
    const M = ([x, y]) => (mirror ? [y, x] : [x, y]);
    const pitcher = pos('p'), catcher = pos('c');
    const homeBats = bat === 'home';
    let T = takeField(fld, T0) + 2;
    let order = 0, onBase = {};          // base name -> player id
    const box = F([-0.55, 0.55]), boxHeading = D.heading([1, -1]);
    const plateAt = F([0.3, 0.3]);
    // T-4175: the next striker waits his turn by the bench with his bat, swinging it now and then;
    // the rest of the nine sit, talk among themselves, and stand to cheer their own side's hits.
    let deck = null, swungAt = -Infinity;
    const deckAt = F(bat === 'home' ? [9.5, -9] : [-9, 9.5]);
    function onDeck(p, t) {
      deck = p.id;
      takeBat(p.id, t);
      walk(p.id, t, [p.front, deckAt], 'walk', toward(deckAt, D.home));
    }
    const waiting = team[bat].slice(5);   // the four who do not come up in the inning played
    for (let k = 0; k + 1 < waiting.length; k += 2) {
      for (let t = T0 + 8 + k * 4, i = 0; t < T0 + 150; t += 16 + k * 3, i++) {
        const who = waiting[k + (i % 2)].id;
        beat(who, { t, talk: true }); beat(who, { t: t + 3.4, talk: false });
      }
    }
    /** Some of the waiting nine up off the bench to cheer their side's hit, and down again. */
    function benchCheers(t) {
      waiting.slice(0, 3).forEach((p, i) => {
        const m = cast.get(p.id);
        if (!m.seated) return;
        beat(p.id, { t: t + i * 0.25, pose: 'stand', ease: 0.5 });
        beat(p.id, { t: t + 0.6 + i * 0.25, act: 'cheer' });
        beat(p.id, { t: t + 3.4 + i * 0.25, pose: 'bench_feet', ease: 0.9 });
      });
    }
    // The striker walks up from the bench (or from where he waited) with his bat.
    function up() {
      const p = team[bat][order++];
      if (deck !== p.id) takeBat(p.id, T);
      T = walk(p.id, T, [...(deck === p.id ? [] : [p.front]), door[bat], box], 'brisk', boxHeading) + 1.2;
      deck = null;
      if (order < 5) onDeck(team[bat][order], T - 1);
      return p;
    }
    // One pitch: the swing if `swing`; returns the moment the ball is over the plate.
    function pitch(striker, swing) {
      beat(pitcher, { t: T, face: D.home, act: 'pitch' });
      const rel = T + PITCH_RELEASE;
      beat(pitcher, { t: rel, arm: 'none' });
      const arr = fly(rel, F([9.8, 9.8]), 0.55, plateAt, 0.8, 0.6, 0.15);
      if (swing) beat(striker.id, { t: arr - SWING_HIT, act: 'swing' });
      // the man waiting swings his own bat as the pitcher delivers, once in a while
      if (deck && cast.get(deck).free <= T && T - swungAt > 7) { beat(deck, { t: T + 0.2, act: 'swing' }); swungAt = T; }
      return arr;
    }
    const hit = (arr) => sound(arr, 'bat', plateAt, 1);
    // Past the striker to the catcher, and back to the pitcher.
    function caught(arr, { third = false } = {}) {
      const c = hand(catcher);
      const at = fly(arr, plateAt, 0.8, c, 0.9, 0.3);
      beat(catcher, { t: at - CATCH_REACH, act: 'catch' });
      beat(catcher, { t: at, arm: 'ball' });
      sound(at, 'catch', c);
      if (third) return at;
      T = toss(catcher, pitcher, at + 1.2, { up: 1.2 }) + 2.2;
      return at;
    }
    // The striker drops his bat and runs; `stops` the bases he runs to (field names).
    let flung = 0;
    function run(id, t0, stops, pace = 'sprint') {
      beat(id, { t: t0, arm: 'none' });
      if (cast.get(id).hasBat) {
        const k = flung++ % 3;
        layBat(id, t0 + 0.15, F([0.2 + 0.35 * k, 1.3 + 0.3 * k]), boxHeading + 70 + 25 * k);
        sound(t0 + 0.2, 'bat_down', F([0.2, 1.3]), 0.1);
      }
      return walk(id, t0 + 0.2, stops.map((b) => F(D.bases[b])), pace);
    }
    // Back to the bench; one who flung his bat down by the plate takes it up on his way.
    function toBench(id, t0) {
      const l = lying.get(id), m = cast.get(id), p = team[bat].find((x) => x.id === id);
      if (l && p && (l.at[0] !== p.bat[0] || l.at[1] !== p.bat[1])) {
        const reach = walk(id, Math.max(t0, m.free), [l.at], 'jog');
        beat(id, { t: reach, pose: 'crouch', ease: 0.3 });
        takeBat(id, reach + 0.45);
        beat(id, { t: reach + 0.6, pose: 'stand', ease: 0.3 });
        m.free = reach + 1;
        return toSeat(id, bat, reach + 1);
      }
      return toSeat(id, bat, t0);
    }
    const backToPitcher = (from, t0) => { T = toss(from, pitcher, t0 + 0.8) + 2.5; };

    // 1: two taken, then a ground ball to short stop, thrown to first: out.
    let s = up();
    caught(pitch(s, false)); caught(pitch(s, true));
    let arr = pitch(s, true);
    hit(arr);
    const ss = pos('ss'), b1 = pos('b1');
    const ssAt = F(M([19.5, 28.5]));
    walk(ss, arr, [ssAt], 'run');
    let land = fly(arr, plateAt, 0.8, ssAt, 0.3, 1.3, 0, true);
    beat(ss, { t: land - CATCH_REACH, act: 'catch' }); beat(ss, { t: land, arm: 'ball' });
    sound(land, 'catch', ssAt, 0.5);
    walk(b1, arr + 0.3, [F([27.4, 0.6])], 'jog', toward(F([27.4, 0.6]), ssAt));
    let safeAt = run(s.id, arr + 0.25, ['b1']);
    let out = toss(ss, b1, land + 0.4);
    if (out < safeAt) umpireCalls(out + 0.2);
    if (!homeBats) clap(out + 0.6);
    toBench(s.id, safeAt + 0.6);
    walk(b1, out + 0.8, [F(FIELD.b1)], 'walk', facePlate(F(FIELD.b1)));
    backToPitcher(b1, out + 1.5);
    // 2: a miss, then a hit into left field: the striker stops at first.
    s = up();
    caught(pitch(s, true));
    arr = pitch(s, true);
    hit(arr);
    const lf = pos('lf'), b2 = pos('b2');
    const lfBall = F(M([30, 50]));
    land = fly(arr, plateAt, 0.8, lfBall, 0.3, 2.1, 5);
    sound(land, 'bounce', lfBall, 0.05);
    walk(lf, arr, [lfBall], 'run');
    walk(b2, arr + 0.2, [F(M([27.4, 26.4]))], 'jog');
    beat(lf, { t: Math.max(land, cast.get(lf).free) + 0.3, pose: 'crouch', ease: 0.3 });
    beat(lf, { t: Math.max(land, cast.get(lf).free) + 0.9, pose: 'stand', arm: 'ball', ease: 0.3 });
    safeAt = run(s.id, arr + 0.25, ['b1']);
    if (homeBats) cheer(arr + 0.4); else clap(arr + 0.6);
    benchCheers(arr + 0.5);
    out = toss(lf, b2, Math.max(land, cast.get(lf).free) + 1.3);
    onBase.b1 = s.id;
    const b2Home = F(M(FIELD.b2));
    walk(b2, out + 0.6, [b2Home], 'walk', facePlate(b2Home));
    const lfBack = F(M(FIELD.lf));
    walk(lf, out + 0.5, [lfBack], 'jog', facePlate(lfBack));
    backToPitcher(b2, out + 1.2);
    // 3: a long hit over centre field: the man on first comes round home, the striker to second.
    s = up();
    caught(pitch(s, false));
    arr = pitch(s, true);
    hit(arr);
    const cf = pos('cf');
    const deep = F(M([72, 70]));
    land = fly(arr, plateAt, 0.8, deep, 0.3, 3.2, 14);
    sound(land, 'bounce', deep, 0.05);
    walk(cf, arr, [deep], 'run');
    const runner = onBase.b1; delete onBase.b1;
    const scored = run(runner, arr + 0.2, ['b2', 'b3', 'home']);
    safeAt = run(s.id, arr + 0.25, ['b1', 'b2']);
    if (homeBats) { cheer(arr + 0.4); cheer(scored); } else clap(arr + 0.6);
    benchCheers(arr + 0.5);
    umpireCalls(scored + 0.1, { out: false });
    toBench(runner, scored + 0.8);
    onBase.b2 = s.id;
    const cfHas = Math.max(land, cast.get(cf).free) + 0.4;
    beat(cf, { t: cfHas, pose: 'crouch', ease: 0.3 });
    beat(cf, { t: cfHas + 0.6, pose: 'stand', arm: 'ball', ease: 0.3 });
    out = toss(cf, b2, cfHas + 1.0);
    const cfBack = F(M(FIELD.cf));
    walk(cf, out + 0.5, [cfBack], 'jog', facePlate(cfBack));
    backToPitcher(b2, out + 1.2);
    T = Math.max(T, scored + 2);
    // 4: a fly to left field, caught: out.
    s = up();
    arr = pitch(s, true);
    hit(arr);
    const lfFly = F(M([18, 54]));
    land = fly(arr, plateAt, 0.8, lfFly, 1.6, 3.0, 16);
    walk(lf, arr + 0.3, [lfFly], 'run');
    beat(lf, { t: land - CATCH_REACH, act: 'catch' }); beat(lf, { t: land, arm: 'ball' });
    sound(land, 'catch', lfFly, 1.6);
    safeAt = run(s.id, arr + 0.25, ['b1'], 'run');
    umpireCalls(land + 0.3);
    if (!homeBats) clap(land + 0.5);
    toBench(s.id, Math.min(safeAt, land + 1.5));
    backToPitcher(lf, land + 0.6);
    const lfHome = F(M(FIELD.lf));
    walk(lf, T, [lfHome], 'jog', facePlate(lfHome));
    // 5: three strikes, the third held by the catcher: out, and the side is out.
    s = up();
    caught(pitch(s, true)); caught(pitch(s, true));
    arr = pitch(s, true);
    const held = caught(arr, { third: true });
    umpireCalls(held + 0.4);
    if (!homeBats) clap(held + 0.8);
    toBench(s.id, held + 1.4);
    for (const id of Object.values(onBase)) toBench(id, held + 1.6);
    // The fielders come in; the catcher brings the ball.
    return comeIn(fld, held + 2.4, { ballWith: catcher }) + 3;
  }

  T = halfInning('visitors', 'home', T, false);
  T = halfInning('home', 'visitors', T, true);
  // Both nines are back at their benches as they stood at `loopFrom`, the umpire at his place:
  // the next lap begins there, the White Stockings going out to the field again.
  const loopS = r2(T + 2);
  for (const m of cast.values()) m.beats.sort((a, b) => a.t - b.t);
  const out = [...cast.values()].map(({ pos, free, seated, busy, hasBat, ...c }) => c);
  sounds.sort((a, b) => a.t - b.t); cheers.sort((a, b) => a.t - b.t);
  for (const l of lying.values()) bats.push({ ...l, t1: r2(loopS + 1) });
  bats.sort((a, b) => a.t0 - b.t0);
  return { stage: { loop_s: loopS, loop_from: loopFrom, cast: out }, flights, sounds, cheers, bats, loop: { from: loopFrom, to: loopS } };
}
