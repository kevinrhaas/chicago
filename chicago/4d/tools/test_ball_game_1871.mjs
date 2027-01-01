#!/usr/bin/env node
// T-4175 (P6): the two nines at play on the White Stockings' game days (ball-game-1871.js,
// data/humans/ball_games_1871.json `players`). Pure checks, no browser:
//   - the file's diamond is the field's chalk lines (research.json) and its benches the grounds'
//     own (the sidecar); every source resolves, the liberty is written, every wear exists;
//   - a game day between the players' hours plans a game, and no other day or hour does;
//   - two nines of nine on the people rigs in their club's wear, an umpire, the cheering
//     spectators left to the desktop tiers; nothing built from primitives;
//   - the pitch is underhand from the pitcher's place with no mound (the ball let go below the
//     hip), every flight lands where a castmate stands to meet it, and the ball is in nobody's
//     hand and in the air at once only during a flight;
//   - the loop closes: at its end every castmate stands where, and holds what, he did at its
//     beginning; nobody walks through the stands.
//   Round two (Kevin, 2026-12-18): every player and the umpire named from the day's box score
//   (Retrosheet), each club's lettering on the breast, the waiting side sitting on its bench with a
//   striker on deck, the stand's claps and cheers and the far crowd's rise, the game's sounds.
//   node tools/test_ball_game_1871.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

const bg = await import(new URL('../renderers/web/js/ball-game-1871.js', import.meta.url).href);
const bc = await import(new URL('../renderers/web/js/ball-crowd-1871.js', import.meta.url).href);
const { castAt } = await import(new URL('../renderers/web/js/jaunt-stage.js', import.meta.url).href);
// (human-wear.js and human-fight.js load three.js and the rigs: read as text here; test_human_fight.mjs
// poses the motions on a body.)
const src = (name) => fs.readFileSync(new URL(`../renderers/web/js/${name}`, import.meta.url), 'utf8');
const wearSrc = src('human-wear.js'), fightSrc = src('human-fight.js');
const PITCH_RELEASE = Number(/\n  pitch: \{[\s\S]*?\n    release: ([\d.]+)/.exec(fightSrc)?.[1]);
const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const doc = read('data/humans/ball_games_1871.json');
const side = read('data/sidecars/1871/white_stockings_ball_grounds_1871.json');
const research = read('data/landmarks/research.json');
const pl = doc.players;
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const near = (a, b, tol, m) => ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol, `${m} (${a} vs ${b})`);

// ---- the file -------------------------------------------------------------------------------
for (const s of pl.sources) ok(fs.existsSync(new URL(`../data/sources/${s}.json`, import.meta.url)), `source ${s} resolves`);
ok(fs.readFileSync(new URL('../docs/LIBERTIES.md', import.meta.url), 'utf8').includes(pl.liberty), `${pl.liberty} in LIBERTIES.md`);
const find = (o) => (Array.isArray(o) ? o.map(find).find(Boolean) : o && typeof o === 'object'
  ? (o.id === 'white_stockings_ball_ground_field_1871' ? o : Object.values(o).map(find).find(Boolean)) : null);
const field = find(research);
ok(field, 'the field record');
const [l1, l3] = field.lines;
assert.deepEqual(pl.diamond.home, l1.a); assert.deepEqual(pl.diamond.first_toward, l1.b); assert.deepEqual(pl.diamond.third_toward, l3.b); n += 3;
const benches = side.attributes.composition.value.benches;
ok(benches?.length === 2, 'the grounds have two benches');
assert.deepEqual(pl.benches.home, benches[0].line); assert.deepEqual(pl.benches.visitors, benches[1].line); n += 2;
for (const w of [...pl.home_wear.map((x) => x.wear), ...Object.values(pl.visitor_wear)]) ok(new RegExp(`\\n    ${w}: nine\\(`).test(wearSrc), `wear ${w} exists`);
for (const g of doc.games) ok(pl.visitor_wear[g.visitors], `${g.date}: the ${g.visitors}' wear is named`);
for (const a of ['pitch', 'swing', 'throw', 'catch', 'cheer', 'clap']) ok(new RegExp(`\\n  ${a}: \\{`).test(fightSrc) && new RegExp(`BALL_ACTS = [^\\n]*'${a}'`).test(fightSrc), `the ${a} motion`);
ok(PITCH_RELEASE === 0.85, 'the pitch lets go where ball-game-1871.js says');
// The nines are in flannel all over: every cloth they colour is one of the body's own materials, the
// waistcoat among them, and no piece is left off (the shirt is not modelled under the waistcoat, so a
// waistcoat left off showed the skin through the back; one named by a word the body lacks stayed grey).
{
  const glb = fs.readFileSync(new URL(`../assets/humans/${pl.body}.lod0.glb`, import.meta.url));
  const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8'));
  const materials = new Set(gltf.materials.map((m) => m.name));
  const nineSrc = /\nconst nine = [\s\S]*?\n\}\);/.exec(wearSrc)?.[0] ?? '';
  const coloured = [...(/colours: Object\.freeze\(\{([\s\S]*?)\}\)/.exec(nineSrc)?.[1] ?? '').matchAll(/(\w+):/g)].map((x) => x[1]);
  ok(coloured.length >= 4, 'the nines colour the body\'s cloth');
  for (const c of coloured) ok(materials.has(c), `the body has the cloth "${c}" (${[...materials].join(', ')})`);
  ok(coloured.includes('garment_outer__waistcoat_wool'), 'the waistcoat is flannel too');
  ok(!/\bhide:/.test(nineSrc), 'no piece of the body is left off');
  // The stockings and belt are bands by height on the body as made, read through the skin's bind
  // matrices: the web bodies' positions are quantized, and read raw they put the whole breeches below
  // the knee (Boston's breeches came out red).
  const looksSrc = src('human-looks.js');
  ok(/export function bindPoseHeight\(/.test(looksSrc) && /bandCloth\(next, banded, bindY\)/.test(looksSrc), 'the bands are laid by the bind-pose height');
  // Round two: the lettering is laid on the shirt and waistcoat the body has, by the bind-pose rows,
  // on the front only, in the club's face; the clubs the papers letter are lettered and no other.
  ok(/export function bindPoseRows\(/.test(looksSrc) && /letterCloth\(next, lettered, rows\)/.test(looksSrc) && /vChiBind\.z > 0\.03/.test(looksSrc), 'the lettering is laid on the breast by the bind-pose rows');
  ok(fs.existsSync(new URL('../renderers/web/fonts/ball-unifraktur-maguntia-400.woff2', import.meta.url)) && /ball-unifraktur-maguntia-400\.woff2/.test(fs.readFileSync(new URL('../renderers/web/fonts/LICENSE.md', import.meta.url), 'utf8')), 'the lettering face is here and licensed');
  const breastSrc = /\nconst BREAST = Object\.freeze\(\[([^\]]*)\]\)/.exec(wearSrc)?.[1] ?? '';
  for (const m of [...breastSrc.matchAll(/'(\w+)'/g)].map((x) => x[1])) ok(materials.has(m), `the lettering's cloth "${m}" is the body's`);
  const lettered = { ball_boston_1871: 'Boston', ball_mutual_1871: 'M', ball_kekionga_1871: 'K', ball_rockford_1871: 'F.C.', ball_cleveland_1871: 'FC', ball_chicago_spring_1871: 'C' };
  for (const w of [...wearSrc.matchAll(/\n    (ball_\w+): nine\([^\n]*\n([^\n]*)\)/g)]) {
    const text = /letters: breast\('([^']+)'/.exec(w[2])?.[1] ?? null;
    ok(text === (lettered[w[1]] ?? null), `${w[1]} lettered ${lettered[w[1]] ?? 'not at all'} (${text})`);
  }
}

// ---- when ------------------------------------------------------------------------------------
const at = (date, hm) => bg.planGame(doc, { date, minute: hm[0] * 60 + hm[1] });
ok(at('1871-09-29', [15, 30]), 'the last game before the fire is played at 3:30');
ok(!at('1871-09-29', [12, 0]), 'nobody on the field at noon');
ok(!at('1871-09-29', [17, 30]), 'nobody on the field after the game');
ok(!at('1871-09-28', [15, 30]), 'no game on a day with none');
ok(bg.wearsOn(pl, { date: '1871-05-08', visitors: 'Cleveland Forest Citys' }).home === 'ball_chicago_spring_1871', 'blue breeches in May');
ok(bg.wearsOn(pl, { date: '1871-07-04', visitors: 'Rockford Forest Citys' }).home === 'ball_chicago_1871', 'white throughout from July');

// T-4567: the dates and viewing hours printed on the grounds must agree with the game.
{
  const { key } = read(`data/summaries/${doc.structure}.json`);
  const dates = key.filter(k => k.date);
  assert.deepEqual(dates.map(k => k.date), doc.games.map(g => g.date), 'each card link points at a home date');
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
  ok(pl.innings.from === '15:00' && pl.innings.to === '17:00', 'scoreboard hours on the card');
  assert.deepEqual(dates.map(k => [k.label, k.value]), doc.games.map(g => {
    const d = new Date(g.date);
    return [`${weekday.format(d)} ${d.getUTCDate()} ${month.format(d)} · 3–5 PM`, g.visitors];
  }));
  ok(key.some(k => k.value.includes('2:30–5:05 PM')) && pl.come === '14:30' && pl.end === '17:05', 'player hours on the card');
  ok(key.some(k => k.value.includes('29 September 1871 at 3:05 PM')), 'the documented last start is separate from the viewing hours');
}

// ---- who --------------------------------------------------------------------------------------
const plan = at('1871-09-29', [15, 30]);
const D = bg.diamond(pl);
const cast = plan.stage.cast;
const players = cast.filter((c) => /^ball_(home|visitors)_/.test(c.extra));
ok(players.length === 18, 'two nines');
const game = doc.games.find((g) => g.date === '1871-09-29');
const lineup = bg.lineupOf(game);
ok(lineup, 'the 29th has its box score');
for (const c of players) {
  ok(c.dress === pl.body && /^ball_/.test(c.wear) && !c.person, `${c.extra}: a figure on the people rigs in a club's wear`);
  const [, sideOf, pos] = /^ball_(home|visitors)_(\w+)$/.exec(c.extra);
  const row = game.nines[sideOf].find(([, p]) => p === pos);
  ok(row && c.name.startsWith(`${row[0]}, `) && /White Stockings|Red Stockings/.test(c.name), `${c.extra}: named ${row?.[0]} from the box score (${c.name})`);
  ok(/Retrosheet/.test(c.about ?? '') && /reconstructed/.test(c.about ?? ''), `${c.extra}: his card cites the box score and says what is reconstructed`);
  ok(['fair', 'light', 'ruddy'].includes(c.record?.looks?.complexion?.drawn) && c.record.sex === 'male' && c.record.photo_pool === 'european', `${c.extra}: drawn under his own seeded complexion (${c.record?.looks?.complexion?.drawn})`);
}
ok(players.some((c) => c.name.startsWith('Al Spalding, pitcher')) && players.some((c) => c.name.startsWith('Jimmy Wood, ')), 'Spalding pitches for Boston and Wood plays for Chicago');
const ump = cast.find((c) => c.extra === 'ball_umpire');
ok(ump && ump.name.startsWith(`${game.nines.umpire}, umpire`) && ump.record?.looks?.complexion, `the umpire is named (${ump?.name})`);
ok(/variationRecord: c\.record/.test(src('jaunt-stage.js')), 'the stage hands an extra his looks');
for (const g of doc.games) {
  ok(g.sources.includes('retrosheet_game_logs_1871') && bg.lineupOf(g), `${g.date}: nine and nine by position, from the box score`);
  for (const s of ['visitors', 'home']) ok(new Set(g.nines[s].map(([, p]) => p)).size === 9, `${g.date}: the ${s} fill nine places`);
}
// the waiting side sits on its bench; the next striker waits on deck with his bat
const posed = (c) => c.beats.filter((b) => b.pose === 'bench_feet').length;
ok(players.filter((c) => posed(c) > 0).length >= 12, `the waiting side sits (${players.filter((c) => posed(c) > 0).length} sit)`);
{
  const swings = cast.flatMap((c) => c.beats.filter((b) => b.act === 'swing').map((b) => { const s = castAt(c, b.t); return Math.hypot(...D.field([s.e, s.n])); }));
  ok(swings.some((r) => r > 8), `the man on deck swings his bat away from the plate (${swings.map((r) => r.toFixed(0)).join(' ')} m)`);
}
ok(cast.some((c) => c.beats.some((b) => b.act === 'clap')), 'the stand claps');
ok(players.filter((c) => c.wear === 'ball_boston_1871').length === 9, 'Boston in red stockings on the 29th');
ok(cast.some((c) => c.extra === 'ball_umpire'), 'an umpire');
const cheerers = cast.filter((c) => /^ball_cheer_/.test(c.extra));
ok(cheerers.length >= 6 && cheerers.every((c) => c.tier === 'desktop'), 'spectators cheering, left out on phones');
ok(cast.every((c) => c.beats.every((b, i, a) => i === 0 || a[i - 1].t <= b.t)), 'every castmate\'s beats in order');

// ---- the play ----------------------------------------------------------------------------------
const pitches = cast.flatMap((c) => c.beats.filter((b) => b.act === 'pitch').map((b) => ({ c, b })));
ok(pitches.length >= 12, `pitches (${pitches.length})`);
for (const { c, b } of pitches) {
  const s = castAt(c, b.t);
  const [x, y] = D.field([s.e, s.n]);
  ok(Math.abs(x - y) < 0.5 && Math.hypot(x, y) > 13.7 && Math.hypot(x, y) < 15.6, `${c.extra} pitches from between the 45 and 51 ft lines (${Math.hypot(x, y).toFixed(1)} m)`);
  const f = plan.flights.find((q) => Math.abs(q.t0 - (b.t + PITCH_RELEASE)) < 0.02);
  ok(f && f.a[2] < 0.7, `${c.extra}'s pitch let go below the hip`);
}
ok(cast.some((c) => c.beats.some((b) => b.act === 'swing')), 'strikers swing');
ok(cheerers.every((c) => c.beats.some((b) => b.act === 'cheer' || b.act === 'clap')), 'the crowd cheers and claps');
ok(players.some((c) => c.beats.some((b) => b.act === 'cheer')), 'the bench rises to cheer its own');
// every flight lands in a hand: a castmate within reach of its end when it ends (or on the ground)
const castAtT = (t) => cast.map((c) => ({ c, s: castAt(c, t, { walkSpeed: 1.3 }) }));
let met = 0;
for (const f of plan.flights) {
  const end = f.t1;
  const who = castAtT(end).filter(({ s }) => !s.hidden && Math.hypot(s.e - f.b[0], s.n - f.b[1]) < 4.5);
  if (who.length) met++;
}
ok(met / plan.flights.length > 0.9, `flights end at someone (${met}/${plan.flights.length})`);
const mid = plan.flights[3];
const ball = bg.ballAt(plan, (mid.t0 + mid.t1) / 2);
ok(ball && ball.h > 0, 'the ball is in the air in its flight');
ok(bg.ballAt(plan, plan.stage.loop_from - 1) === null, 'no ball in the air before the game');

// T-4934: a grounder has two visible impacts. Exercise the actual sound
// timestamps, which the stage rounds to hundredths of a second.
for (const { date } of doc.games) {
  const game = at(date, [16, 0]);
  const grounders = game.flights.filter(f => f.ground);
  ok(grounders.length === 2, date + ' has a grounder for each side');
  for (const f of grounders) {
    const cues = game.sounds.filter(x => x.kind === 'bounce' && x.t > f.t0 && x.t < f.t1);
    ok(cues.length === 2, 'two audible skips');
    const pos = t => bg.ballAt(game, t);
    for (const cue of cues) {
      const hit = pos(cue.t);
      ok(Math.abs(hit.h - .037) < 1e-8, 'ball touches the turf at the sound');
      ok(Math.hypot(hit.e - cue.at[0], hit.n - cue.at[1]) < .01, 'bounce heard under the ball');
      for (const dt of [-.001, .001]) {
        const h = pos(cue.t + dt).h;
        ok(h > hit.h && h < hit.h + .005, 'continuous arc on both sides of the impact');
      }
    }
    ok(Math.abs(pos(f.t1).h - f.b[2]) < 1e-8, 'last hop reaches the receiving hand');
  }
}

// ---- the sounds and the crowd ----------------------------------------------------------------------
const kinds = new Set(plan.sounds.map((x) => x.kind));
for (const k of ['bat', 'catch', 'call', 'cheer', 'bounce', 'bat_down']) ok(kinds.has(k), `the game sounds a ${k}`);
ok(plan.sounds.every((x, i, a) => Number.isFinite(x.t) && Array.isArray(x.at) && (i === 0 || a[i - 1].t <= x.t)), 'the sounds are placed and in order');
for (const x of plan.sounds.filter((q) => q.kind === 'bat')) ok(cast.some((c) => c.beats.some((b) => b.act === 'swing' && Math.abs(b.t - x.t) < 1.2)), `the bat at ${x.t.toFixed(1)} s is a swing's`);
ok(plan.cheers.length >= 1 && plan.cheers.every((c) => c.s > 1), 'the crowd rises at a hit');
ok(bc.bounceAt(0.8, 500, 0) === 0, 'nobody rises without a cheer');
ok(bc.bounceAt(0.1, 500, 3.2) === 0, 'a few stay sitting through it');
const lift = Math.max(...Array.from({ length: 40 }, (_, i) => bc.bounceAt(0.8, i * 100, 3.2)));
ok(lift > 0.02 && lift <= bc.BOUNCE.up_m + 1e-9, `the far crowd rises on its toes at a cheer (${lift.toFixed(3)} m)`);
{
  const audio = src('city-audio.js');
  const modes = await import(new URL('../renderers/web/js/city-audio.js', import.meta.url).href).then((m) => m.BALL_MODES).catch(() => null);
  ok(modes ? Object.keys(modes).join() === 'bat,catch,call,cheer,bounce,bat_down' : /BALL_MODES = Object\.freeze\(\{ bat:/.test(audio), 'the city hears the ball game');
  const cat = read('renderers/web/audio/catalog.json');
  const rows = (cat.assets ?? cat.items ?? cat).filter?.((a) => /^ball-(bat|catch|call|cheer|bounce|bat-down)-1871$/.test(a.id)) ?? [];
  ok(rows.length === 6 && rows.every((a) => a.runtime_enabled && a.approved_eras?.includes('1871')), 'six ball sounds are in the catalogue for 1871');
  ok(Object.values(modes ?? {}).every((m) => rows.some((a) => a.scene_placement?.mode === m)), 'every ball sound mode has its recording');
}

// ---- the bats (T-4175 round three: "the runner's bat is not dropped") ---------------------------
{
  const bats = plan.bats ?? [];
  const strikers = cast.filter((c) => c.beats.some((b) => b.arm === 'bat'));
  ok(bats.length >= strikers.length, `every bat lies somewhere when no one holds it (${bats.length} lying spells)`);
  ok(bats.every((b) => b.t1 > b.t0 && Array.isArray(b.at) && Number.isFinite(b.yaw)), 'each lying bat has a spell, a place and a heading');
  const flung = bats.filter((b) => b.t0 > plan.stage.loop_from && b.t1 < plan.stage.loop_s);
  ok(flung.length >= 4, `strikers fling their bats down by the plate and take them up again (${flung.length})`);
  for (const b of flung) {
    // the man who takes it up crouches there
    const taker = cast.find((c) => c.beats.some((x) => x.arm === 'bat' && Math.abs(x.t - b.t1) < 0.01));
    ok(!!taker, `someone takes up the bat dropped at ${b.t0.toFixed(1)} s`);
    if (taker) ok(taker.beats.some((x) => x.pose === 'crouch' && Math.abs(x.t - b.t1) < 0.8), `${taker.extra} stoops for his bat`);
  }
  for (const c of strikers) {
    // no bat leaves his hands without being laid down, and none comes to them from nowhere
    let held = 'none';
    const arms = c.beats.filter((b) => b.arm).sort((a, b) => a.t - b.t).filter((b) => {
      const turn = (held === 'bat') !== (b.arm === 'bat');
      held = b.arm;
      return turn;
    });
    for (const a of arms) {
      const lie = bats.some((b) => (a.arm === 'none' ? Math.abs(b.t0 - a.t) < 0.3 : Math.abs(b.t1 - a.t) < 0.01));
      ok(lie, `${c.extra}'s bat ${a.arm === 'none' ? 'is laid down' : 'is taken up'} at ${a.t.toFixed(1)} s`);
    }
  }
  const down = bg.batsAt(plan, plan.stage.loop_from + 1);
  ok(down.length === 18, `before the inning all eighteen bats lie before the benches (${down.length})`);
  ok(plan.sounds.filter((x) => x.kind === 'bat_down').length === flung.length, 'each bat flung down is heard');
}

// ---- the scoreboard (T-4175 round three: "no score shown") -------------------------------------
{
  for (const g of doc.games) {
    ok(Array.isArray(g.line?.visitors) && g.line.visitors.length === 9 && g.line.home?.length === 9, `${g.date}: the game's line, nine innings a side`);
    ok(g.sources?.includes('retrosheet_game_logs_1871'), `${g.date}: its line is the game log's`);
  }
  const g0 = doc.games.find((g) => g.date === '1871-09-29');
  const sum = (a) => a.reduce((x, y) => x + (y ?? 0), 0);
  ok(sum(g0.line.visitors) === 8 && sum(g0.line.home) === 10, 'the last game before the fire: Boston 8, Chicago 10');
  ok(bg.boardAt(doc, { date: '1871-09-30', minute: 16 * 60 }) === null, 'no score on a day without a game');
  const early = bg.boardAt(doc, { date: '1871-09-29', minute: 14 * 60 + 50 });
  ok(early && early.home.every((x) => x === null) && early.visitors.every((x) => x === null), 'nothing hung before the first inning');
  const mid = bg.boardAt(doc, { date: '1871-09-29', minute: 16 * 60 });
  const hungV = mid.visitors.filter((x) => x !== null).length, hungH = mid.home.filter((x) => x !== null).length;
  ok(hungV >= 4 && hungV <= 5 && (hungH === hungV || hungH === hungV - 1), `at 4 o'clock the board stands in the middle innings (${hungV}/${hungH})`);
  const end = bg.boardAt(doc, { date: '1871-09-29', minute: 17 * 60 + 30 });
  ok(end.over && sum(end.home) === 10 && sum(end.visitors) === 8 && end.home.every((x) => x !== null), 'after the game the whole line stands');
  // T-4175 round four ("the board has no column for the runs in all"): the R frame
  ok(early.total && early.total.home === null && early.total.visitors === null, 'no runs in all before the first inning');
  ok(mid.total && mid.total.visitors === sum(mid.visitors) && mid.total.home === (hungH ? sum(mid.home) : null), `at 4 o'clock the R frame is the runs so far (${mid.total.visitors}/${mid.total.home})`);
  ok(end.total.home === 10 && end.total.visitors === 8, 'after the game the R frame holds the final score, 10 to 8');
  const sheet = read('data/landmarks/sheets/white_stockings_ball_grounds_1871.json').boards.scoreboard;
  ok(sheet.total === true && doc.players.scoreboard.total === true && sheet.innings === 9, 'the painted board has nine frames and an R frame, as the runs are hung');
  const struct = read('data/structures/white_stockings_ball_grounds_1871.json');
  let face = null;
  (function find(o) { if (!o || typeof o !== 'object' || face) return; if (o.board === 'scoreboard') { face = o; return; } for (const v of Object.values(o)) find(v); })(struct);
  ok(face && JSON.stringify(face.line) === JSON.stringify(doc.players.scoreboard.line) && JSON.stringify(face.z) === JSON.stringify(doc.players.scoreboard.z), 'the runs hang on the scoreboard the grounds have');
  const at = bg.boardPlace(doc);
  ok(at && Math.abs(at.w - 10) < 1e-6 && Math.abs(at.h - 3) < 1e-6, 'the board is ten metres by three');
  const toHome = doc.players.diamond.home;
  const hd = ((Math.atan2(toHome[0] - at.e, toHome[1] - at.n) * 180) / Math.PI + 360) % 360;
  const dh = Math.abs(((hd - at.heading + 540) % 360) - 180);
  ok(dh < 45, `the board faces the field (${dh.toFixed(0)} degrees off the plate)`);
}

// ---- the loop ---------------------------------------------------------------------------------
const { loop_from: L0, loop_s: L1 } = plan.stage;
ok(L1 - L0 > 120 && L0 > 30, `an inning loops (${L0}..${L1} s)`);
for (const c of cast) {
  const a = castAt(c, L0 - 0.001), b = castAt(c, L1 - 0.001);
  near([a.e, a.n], [b.e, b.n], 0.05, `${c.extra} ends the inning where he began it`);
  ok(a.arm === b.arm && a.hidden === b.hidden, `${c.extra} holds what he held (${a.arm} vs ${b.arm})`);
}
// nobody's way goes over a stand's rows
const decks = bc.tierDecks(doc);
const inside = ([e, n], pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > n) !== (yj > n) && e < ((xj - xi) * (n - yi)) / (yj - yi) + xi) c = !c; } return c; };
for (const c of cast) for (const b of c.beats) for (const p of b.walk ?? []) ok(!decks.some((d) => inside(p, d.pts)), `${c.extra} walks clear of the stands at ${p}`);

console.log(`ball game 1871: ${n} checks pass — ${players.length} players, ${pitches.length} pitches, ${plan.flights.length} flights, an inning of ${(L1 - L0).toFixed(0)} s`);
