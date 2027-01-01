/**
 * life_walk.mjs: the sums behind life_export.mjs, with no page and no engine. The page loads it too, so it imports nothing.
 *
 *   node renderers/unreal/web_slice/life_walk.mjs --self-test
 *
 * A walker of the web's crowd goes to and fro along a line at one pace, rests at each end and turns round in the last
 * moment of the rest. `watch` works a walker's round out from where the crowd was seen to have them, `whereAt` says
 * where that round has them at any time, and `loop` closes a recorded movement so that its end meets its start.
 */

export const bearing = (a, b) => ((Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 360) % 360;
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const turned = (a, b) => ((b - a + 540) % 360) - 180;
const mod = (x, m) => ((x % m) + m) % m;

/** How far [e, n] lies from a line of points, metres. */
export function fromLine([e, n], line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], de = b[0] - a[0], dn = b[1] - a[1], L2 = de * de + dn * dn;
    const k = L2 ? Math.max(0, Math.min(1, ((e - a[0]) * de + (n - a[1]) * dn) / L2)) : 0;
    best = Math.min(best, Math.hypot(a[0] + de * k - e, a[1] + dn * k - n));
  }
  return best;
}

/**
 * One walker's round from `seen` [{ t, e, n, walk, heading }] over more than a whole round. `start` is where the web's
 * list puts them (within a step of one end of the line), `pace` and `turn_s` are the crowd's own. Null for one who never left their place.
 */
export function watch(seen, { start, pace, turn_s }) {
  const at = (s) => [s.e, s.n], rests = seen.filter((s) => !s.walk);
  if (!rests.length) throw new Error('never seen at rest: watch for longer');
  const P = at(rests[0]), other = rests.find((s) => apart(at(s), P) > 0.5);
  if (!other) { if (seen.some((s) => s.walk)) throw new Error('seen at one end only: watch for longer'); return null; }
  const Q = at(other), [A, B] = apart(P, start) <= apart(Q, start) ? [P, Q] : [Q, P], length = apart(A, B), go = length / pace, out = bearing(A, B);
  // When each leg set off: the time seen, less the ground already covered.
  const legs = [];
  for (const s of seen) if (s.walk) {
    const away = Math.abs(turned(out, s.heading)) < 90, t0 = s.t - apart(at(s), away ? A : B) / pace;
    if (!legs.length || Math.abs(legs[legs.length - 1].t0 - t0) > 0.01) legs.push({ away, t0 });
  }
  const i = legs.findIndex((l, k) => l.away && legs[k + 1] && legs[k + 2]);
  if (i < 0) throw new Error('not seen for a whole round: watch for longer');
  const [o, h, o2] = legs.slice(i, i + 3);
  if (h.away || !o2.away) throw new Error('two legs the same way: a rest was missed');
  const rest_to = h.t0 - o.t0 - go, rest_from = o2.t0 - h.t0 - go, round = o2.t0 - o.t0;
  // They turn at the end by way of their right or their left: seen in the last moment of a rest.
  let right = null;
  for (const s of seen) if (!s.walk) {
    const x = mod(s.t - o.t0, round), d = x < go + rest_to ? turned(out, s.heading) : turned((out + 180) % 360, s.heading);
    if (Math.abs(d) > 2 && Math.abs(d) < 178) { right = d > 0; break; }
  }
  if (right === null) throw new Error('never seen turning: watch in smaller steps');
  return { from: A, to: B, length_m: length, speed_m_s: pace, rest_at_to_s: rest_to, rest_at_from_s: rest_from, turn_s, turns: right ? 'right' : 'left', round_s: round, start_s: mod(-o.t0, round) };
}

/** Where a round has its walker `t` seconds after everybody set off: { e, n, s (metres from `from`), heading_deg, walk }. */
export function whereAt(p, t) {
  const go = p.length_m / p.speed_m_s, out = bearing(p.from, p.to);
  let x = mod(t + p.start_s, p.round_s), a = p.from, b = p.to, into = out, rest = p.rest_at_to_s, away = true;
  if (x >= go + rest) { x -= go + rest; [a, b, into, rest, away] = [p.to, p.from, (out + 180) % 360, p.rest_at_from_s, false]; }
  const k = Math.min(1, x / go), s = (away ? k : 1 - k) * p.length_m, u = Math.max(0, Math.min(1, (x - go - (rest - p.turn_s)) / p.turn_s)), w = u * u * (3 - 2 * u);
  return { e: a[0] + (b[0] - a[0]) * k, n: a[1] + (b[1] - a[1]) * k, s, heading_deg: mod(into + (p.turns === 'right' ? 180 : -180) * w, 360), walk: x < go ? 1 : 0 };
}

/** The fewest points [s, y] of the ground along a line that are nowhere more than `within` metres from the ones given. */
export function thin(rows, within = 0.01) {
  const keep = new Set([0, rows.length - 1]), todo = [[0, rows.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop(); let worst = within, at = -1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs(rows[k][1] - rows[i][1] - (rows[j][1] - rows[i][1]) * (rows[k][0] - rows[i][0]) / (rows[j][0] - rows[i][0])); if (d > worst) { worst = d; at = k; } }
    if (at > 0) { keep.add(at); todo.push([i, at], [at, j]); }
  }
  return [...keep].sort((a, b) => a - b).map((k) => rows[k]);
}

/** Between two poses [x,y,z, qx,qy,qz,qw, sx,sy,sz] of a bone: places and sizes along the line, the turn the short way round. */
function between(a, b, k) {
  const out = a.map((v, i) => v + (b[i] - v) * k), dot = a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6], s = dot < 0 ? -1 : 1;
  for (let i = 3; i < 7; i++) out[i] = a[i] + (s * b[i] - a[i]) * k;
  const L = Math.hypot(out[3], out[4], out[5], out[6]); for (let i = 3; i < 7; i++) out[i] /= L;
  return out;
}

/**
 * `frames` (each a list of bones' poses, one equal step apart) hold `steps` steps of a movement and `over` more. The first
 * `over` steps are faded in from what came after the end, so the last pose runs on into the first: steps + 1 poses, the last
 * the same as the first. A walk's steps must be whole strides; then both halves of the fade have the same foot down.
 */
export function loop(frames, steps, over) {
  if (frames.length < steps + over + 1) throw new Error(`${frames.length} poses are too few for ${steps} steps and ${over} to fade`);
  const out = [];
  for (let i = 0; i < steps; i++) {
    if (i >= over) { out.push(frames[i]); continue; }
    const u = i / over, k = u * u * (3 - 2 * u); out.push(frames[i].map((bone, b) => between(frames[steps + i][b], bone, k)));
  }
  // The same turn can be written with either sign: one sign all the way, or a reader takes the long way round.
  for (let i = 1; i < steps; i++) out[i].forEach((p, b) => { const q = out[i - 1][b]; if (p[3] * q[3] + p[4] * q[4] + p[5] * q[5] + p[6] * q[6] < 0) out[i][b] = p.map((v, k) => (k > 2 && k < 7 ? -v : v)); });
  return [...out, out[0]];
}

/* ------------------------------------------------------------------ self test */
if (typeof process !== 'undefined' && process.argv?.[1] && process.argv[1].endsWith('life_walk.mjs') && process.argv.includes('--self-test')) {
  const bad = [], ok = (name, yes) => { console.log(`${yes ? 'ok   ' : 'FAIL '} ${name}`); if (!yes) bad.push(name); };
  const refuses = (name, f, why) => { try { f(); ok(name, false); } catch (e) { ok(name, e.message.includes(why)); } };
  const p = { from: [300, -101], to: [340, -131], length_m: 50, speed_m_s: 1.25, rest_at_to_s: 5, rest_at_from_s: 6.5, turn_s: 0.9, turns: 'left', round_s: 91.5, start_s: 30 };
  const look = (path, to, step) => Array.from({ length: Math.round(to / step) }, (_, i) => ({ t: i * step, ...whereAt(path, i * step) })).map((s) => ({ ...s, heading: s.heading_deg }));
  const got = watch(look(p, 200, 0.5), { start: [300.2, -101.1], pace: 1.25, turn_s: 0.9 });
  ok('a round is worked out from what was seen', Object.keys(p).every((k) => (Array.isArray(p[k]) ? apart(p[k], got[k]) < 1e-6 : typeof p[k] === 'string' ? p[k] === got[k] : Math.abs(p[k] - got[k]) < 1e-6)));
  const back = watch(look({ ...p, turns: 'right' }, 200, 0.5), { start: p.to, pace: 1.25, turn_s: 0.9 });
  ok('and from the other end, turning the other way', apart(back.from, p.to) < 1e-6 && back.turns === 'right' && Math.abs(mod(back.start_s - (30 - 45), 91.5)) < 1e-6);
  let far = 0, step = 0, was = whereAt(p, 0); for (let t = 0.01; t < 200; t += 0.01) { const now = whereAt(p, t); far = Math.max(far, apart([now.e, now.n], [was.e, was.n])); step = Math.max(step, Math.abs(turned(was.heading_deg, now.heading_deg))); was = now; }
  ok('a round has no jump: no faster than the pace, no turn in one frame', far < 1.2501 * 0.01 && step < 3.4);
  ok('one who never moves has no round', watch([{ t: 0, e: 1, n: 1, walk: 0, heading: 0 }, { t: 9, e: 1, n: 1, walk: 0, heading: 0 }], { start: [1, 1], pace: 1.25, turn_s: 0.9 }) === null);
  refuses('half a round is refused', () => watch(look(p, 50, 0.5), { start: p.from, pace: 1.25, turn_s: 0.9 }), 'longer');
  ok('a distance from a line', Math.abs(fromLine([5, 3], [[0, 0], [10, 0], [10, 10]]) - 3) < 1e-9 && Math.abs(fromLine([-3, -4], [[0, 0], [10, 0]]) - 5) < 1e-9);
  const kerb = Array.from({ length: 101 }, (_, i) => [i / 10, i < 40 ? 0 : 0.3]), few = thin(kerb);
  ok('flat ground and a kerb need four points', few.length === 4 && few[1][0] === 3.9 && few[2][0] === 4);
  const pose = (x) => [[Math.sin(x) + 0.05 * x, 0, 0, 0, Math.sin(Math.sin(x) / 2), 0, Math.cos(Math.sin(x) / 2), 1, 1, 1]], frames = Array.from({ length: 90 }, (_, i) => pose(i * 2 * Math.PI / 30)), closed = loop(frames, 60, 15);
  const jump = (list) => Math.max(...list.slice(1).map((f, i) => Math.abs(f[0][0] - list[i][0][0])));
  ok('a drifting movement is closed', closed.length === 61 && closed[60] === closed[0] && jump(closed) < 1.15 * jump(frames.slice(0, 61)) + 0.03 && Math.abs(frames[60][0][0] - frames[0][0][0]) > 0.5);
  ok('and keeps its turns whole', closed.every(([b]) => Math.abs(Math.hypot(b[3], b[4], b[5], b[6]) - 1) < 1e-9));
  refuses('too few poses are refused', () => loop(frames, 80, 15), 'too few');
  console.log(`${bad.length ? 'FAILED' : 'passed'}: life_walk self-test`); process.exit(bad.length ? 1 : 0);
}
