// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * garment-weather.js — T-4328 (People H43): each person's clothes take the weather by their own
 * cloth, their work and how long they have been out in it: damp, dust, mud and wear, and drying.
 *
 * BEFORE. A person's clothes took the town's one wetness (rain-wet.js chiWetP, every standard
 * material alike): in the rain every coat, shirt, hat and boot darkened by the same share at the
 * same moment, a man stood in a lamplit room indoors was as wet as one in the street, a felt hat
 * soaked like a linen shirt, and nobody's clothes ever carried mud or dust. Wear was fabric.js's
 * one static rubbed patch, the same on a navvy's coat and a banker's.
 *
 * AFTER. A small deterministic state for each built figure (`createFigureWeather`), kept on the
 * person, not on the body, so a change of level keeps it:
 *
 *   damp   each garment eases toward what the rain, the snow and the street's splash put on it,
 *          by its cloth (GW_MATERIALS: wool soaks slowly and holds it long, linen and straw are
 *          quick both ways, felt and leather shed it), by where it is worn (GW_SLOTS: a shirt
 *          under a coat takes a third of the rain, trousers and boots the splash), and dries by
 *          the warmth and the wind, slower in the damp air after rain and indoors by the stove;
 *   mud    the street's wet and standing water thrown up on a walker's hem and boots, by work
 *          (GW_JOBS: a labourer's far more than a gentleman's); it stays once the street dries
 *          and is only slowly brushed off (indoors faster), dark while wet, pale when dry;
 *   dust   a dry warm street's dust settling on clothes by work; rain and a wet street wash it down;
 *   wear   by work and cloth, fixed for the person (no clock), over fabric.js's own wear.
 *
 * Every change is a first-order ease in closed form (x -> target + (x - target) e^(-dt/tau)), so it
 * is the same at 30, 60 or 120 Hz and over one long step as over many short ones, and it never
 * jumps: no garment can change by more than dt/tau of the way in a frame (no popping). A person
 * first built (a new arrival, a jump in time) starts where their day would have left them: a
 * worker out all day in the rain soaked, a passerby part way, anyone in a room dry (the rain
 * never wets anyone indoors: indoors only dries, brushes and keeps the traces they came in with).
 *
 * PLACEMENT. Where a garment is damp first, where the splashes and the dust lie, comes from a
 * value noise in the garment's own bind-pose position offset by the person's own seed
 * (`figureSeed`, a hash of their id), so no two people carry the same stains in the same place.
 *
 * COST. No texture, no geometry, no attribute and no new program per person: one chained hook on
 * each garment's material, keyed like the hooks it sits under, that takes the place of the
 * town's generic wet step (chi_wet_fragment) in that program alone, and four vec4 uniforms. A
 * garment needs its own material for its own numbers, so any garment of the figure not already
 * its own clone (human-looks.js recolours most of them on clones) is cloned here and goes with
 * the figure (humans.js `looked`, disposed with the level): a few JS objects a figure, the same
 * compiled program. The state is a few numbers a garment, stepped once a frame by weather-view.js.
 *
 * The look is reconstructed, as rain-wet.js's is (liberty L-weather-auto-4035): how dark wet wool
 * goes, how high a hem's mud splashes, how fast a coat dries, are authoring choices read from
 * photographs of wet streets and working dress in general, not a record of these people's days.
 */
import * as THREE from 'three';

/**
 * Cloth by kind: `in_s`/`out_s` the e-fold times (s, on the same compressed clock as
 * rain-wet.js's ground) of soaking and drying; `hold` the share of the weather's wet it can take;
 * `darken` how much colour it loses fully damp; `gloss` how much smoother it reads wet; `mud`,
 * `dust` and `wear` how much of each shows on it; `rough` a nominal dry roughness, for the
 * distinction check.
 */
export const GW_MATERIALS = Object.freeze({
  wool: Object.freeze({ in_s: 45, out_s: 260, hold: 1, darken: .3, gloss: .05, mud: .9, dust: 1, wear: .8, rough: .9 }),
  cotton: Object.freeze({ in_s: 22, out_s: 150, hold: .95, darken: .36, gloss: .1, mud: .8, dust: .8, wear: 1, rough: .82 }),
  linen: Object.freeze({ in_s: 16, out_s: 100, hold: .9, darken: .26, gloss: .16, mud: .7, dust: .7, wear: 1, rough: .74 }),
  silk: Object.freeze({ in_s: 14, out_s: 80, hold: .6, darken: .2, gloss: .26, mud: .5, dust: .45, wear: .35, rough: .45 }),
  felt: Object.freeze({ in_s: 75, out_s: 320, hold: .7, darken: .24, gloss: .02, mud: .55, dust: 1.1, wear: .7, rough: .88 }),
  straw: Object.freeze({ in_s: 12, out_s: 55, hold: .45, darken: .16, gloss: .03, mud: .3, dust: .6, wear: .9, rough: .7 }),
  leather: Object.freeze({ in_s: 85, out_s: 200, hold: .45, darken: .32, gloss: .34, mud: 1, dust: .7, wear: .6, rough: .6 }),
});

/**
 * Where a garment is worn: `rain` its share of the rain (`covered` when a coat is over it),
 * `splash` its share of the street's splash, `mud` and `dust` their shares, `reach` how far up
 * it (a share of its own height, from its foot) the mud is thrown.
 */
export const GW_SLOTS = Object.freeze({
  outer: Object.freeze({ rain: 1, covered: 1, splash: .15, mud: .35, dust: 1, reach: .12 }),
  upper: Object.freeze({ rain: .9, covered: .3, splash: 0, mud: .08, dust: .7, reach: .05 }),
  lower: Object.freeze({ rain: .75, covered: .75, splash: .35, mud: 1, dust: .9, reach: .3 }),
  feet: Object.freeze({ rain: .85, covered: .85, splash: .5, mud: 1.2, dust: 1, reach: 1 }),
  hat: Object.freeze({ rain: 1, covered: 1, splash: 0, mud: 0, dust: .8, reach: 0 }),
  accessory: Object.freeze({ rain: .6, covered: .4, splash: 0, mud: .1, dust: .5, reach: .1 }),
});

/**
 * Work: `share` of the day out of doors (how far a person first built has gone toward the
 * weather's settled state), `moving` how much they stir up the street at work, and the most
 * `mud`, `dust` and `wear` their clothes carry.
 */
export const GW_JOBS = Object.freeze({
  labour: Object.freeze({ share: .95, moving: .7, mud: 1, dust: 1, wear: .75 }),
  carter: Object.freeze({ share: .9, moving: .3, mud: .6, dust: .9, wear: .55 }),
  trade: Object.freeze({ share: .6, moving: .4, mud: .5, dust: .5, wear: .45 }),
  domestic: Object.freeze({ share: .35, moving: .5, mud: .4, dust: .35, wear: .45 }),
  passerby: Object.freeze({ share: .45, moving: 1, mud: .45, dust: .4, wear: .3 }),
  gentry: Object.freeze({ share: .25, moving: 1, mud: .3, dust: .25, wear: .12 }),
});

/** Splashed mud's colour wet and dry, and the street dust's (linear RGB). */
export const GW_COLOURS = Object.freeze({ mudWet: [.07, .055, .04], mudDry: [.34, .29, .22], dust: [.5, .46, .38] });
/** Mud's ease in, and how slowly it is brushed off out of doors and indoors (s). */
export const GW_MUD = Object.freeze({ in_s: 120, out_s: 1500, indoor_s: 600 });
/** Dust's ease in and out (s), and how fast the rain washes it (s in a full downpour). */
export const GW_DUST = Object.freeze({ in_s: 300, out_s: 700, indoor_s: 900, wash_s: 90 });
/** Indoors a garment dries this much faster than out of doors in still, mild air (a stove). */
export const GW_INDOOR_DRY = 1.25;

/** A garment's slot and cloth by its material's name, or null for no garment (skin, hair, eyes). */
export function garmentClass(name = '') {
  const n = String(name);
  let slot = null;
  if (/^garment_outer__/.test(n)) slot = 'outer';
  else if (/^garment_upper__/.test(n)) slot = 'upper';
  else if (/^garment_lower__/.test(n)) slot = 'lower';
  else if (/^garment_/.test(n)) slot = 'outer';
  else if (/^(footwear__|shoes?__|boots?__)/.test(n)) slot = 'feet';
  else if (/^headwear__/.test(n) && !/plume|feather/.test(n)) slot = 'hat';
  else if (/^accessory__/.test(n) && /neckerchief|silk_tie|lapel_silk|silk_stock|cravat|shawl|scarf|apron/.test(n)) slot = 'accessory';
  if (!slot) return null;
  let material;
  if (slot === 'feet' || /deerskin|buckskin|leather|moccasin|boot|shoe/.test(n)) material = 'leather';
  else if (slot === 'hat') material = /straw|boater|sailor/.test(n) ? 'straw'
    : /silk|plush|toque|top_hat|band|ribbon/.test(n) ? 'silk'
    : /linen|cotton|maid_cap|head_cloth|handkerchief/.test(n) ? 'linen'
    : /tuque|knit|wool/.test(n) ? 'wool' : 'felt';
  else if (/silk|satin|velvet|lapel|cravat|stock/.test(n)) material = 'silk';
  else if (/wool|stroud|broadcloth|coat|waistcoat|vest|jacket|blanket|flannel|homespun/.test(n)) material = 'wool';
  else if (/linen|shirt|tow_/.test(n)) material = 'linen';
  else material = 'cotton';
  return { slot, material };
}

/** What a person's work does to their clothes, from what is known of them (task, role, trade, asset). */
export function jobOf({ task = null, role = null, occupation = null, asset = null } = {}) {
  const t = [task, role, occupation, asset].filter((x) => typeof x === 'string').join(' ').toLowerCase();
  if (/shovel|dig|haul|carry|load|build|brick|mason|lay|sweep|navvy|labou?r|porter|smith|dock|stevedore|carpent|lumber|wood|well|ditch|pav|fire|stoke|farm|hoe|plough|plow/.test(t)) return 'labour';
  if (/teamster|drive|driver|coach|carter|drayman|cab|groom|stable|hostler|omnibus|wagon/.test(t)) return 'carter';
  if (/vend|sell|shop|clerk|peddl|hawk|market|news|grocer|baker|butcher|keeper/.test(t)) return 'trade';
  if (/maid|servant|cook|laundr|nurse|housekeep|kitchen/.test(t)) return 'domestic';
  if (/lady|gentleman|banker|lawyer|merchant|physician|doctor|minister|mayor|judge|owner|officer|captain|glessner|pullman|kimball|field_marshall/.test(t)) return 'gentry';
  return 'passerby';
}

// A 32-bit hash of a string (FNV-1a, then a murmur finish): the person's own seed.
function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
/** The span of a person's stain offset in noise cells on each axis. */
export const SEED_SPAN = 211;
/**
 * A person's seed: `offset` (three numbers in [0, SEED_SPAN)) moves every stain noise for their
 * clothes, and `h`, `k` (0..1) vary how far their day has gone and their wear.
 */
export function figureSeed(key) {
  const s = String(key ?? '');
  const a = hash32(`${s}|gw-a`), b = hash32(`${s}|gw-b`), c = hash32(`${s}|gw-c`), d = hash32(`${s}|gw-d`);
  const u = (x) => x / 4294967296;
  return Object.freeze({ offset: Object.freeze([u(a) * SEED_SPAN, u(b) * SEED_SPAN, u(c) * SEED_SPAN]), h: u(d), k: u(hash32(`${s}|gw-e`)) });
}

/** The weather (weather.js decideWeather's answer) as what clothes feel. Null or none: a dry mild day. */
export function weatherEnv(w = null) {
  const falling = !!w?.falling, i = Math.min(1, Math.max(0, Number(w?.intensity) || 0));
  const tempF = Number.isFinite(w?.tempF) ? w.tempF : 60;
  return Object.freeze({
    rain: falling && w.precip === 'rain' ? i : 0,
    snow: falling && w.precip === 'snow' ? i : 0,
    wet: Math.min(1, Math.max(0, Number(w?.wet) || 0)),
    puddles: Math.min(1, Math.max(0, Number(w?.puddles) || 0)),
    tempF, windMps: Math.max(0, Number(w?.windMps) || 0),
  });
}
export const DRY_DAY = weatherEnv(null);

const clamp01 = (x) => Math.min(1, Math.max(0, x));
// How much faster than its own `out_s` a garment dries in this air (warmth, wind, the damp after rain).
export function dryRate(env, indoors = false) {
  if (indoors) return GW_INDOOR_DRY;
  const warm = Math.min(1.4, Math.max(.5, .6 + (env.tempF - 40) / 60));
  return warm * (1 + env.windMps / 12) * (1 - .4 * env.wet);
}

/**
 * Where one garment's damp, mud and dust are headed in this weather, and how fast (1/s).
 * `where` is { indoors, moving 0..1 }; `covered` whether a coat is worn over it.
 */
export function garmentTargets(cls, job, env, where, covered = false) {
  const m = GW_MATERIALS[cls.material], s = GW_SLOTS[cls.slot], J = GW_JOBS[job] ?? GW_JOBS.passerby;
  if (where.indoors) {
    return { damp: 0, dampK: dryRate(env, true) / m.out_s, mud: 0, mudK: 1 / GW_MUD.indoor_s, dust: 0, dustK: 1 / GW_DUST.indoor_s };
  }
  const moving = clamp01(where.moving ?? J.moving);
  const fall = (env.rain > 0 ? .45 + .55 * env.rain : 0) + (env.snow > 0 ? .3 * env.snow : 0);
  const splash = s.splash * env.wet * (.4 + .6 * moving);
  const dampTo = m.hold * clamp01(Math.max(fall * (covered ? s.covered : s.rain), splash));
  const street = clamp01(.5 * env.wet + .7 * env.puddles) * (.4 + .6 * moving);
  const mudTo = clamp01(J.mud * s.mud * m.mud * street);
  const dusty = (1 - env.wet) * (1 - env.snow) * (env.rain > 0 ? 0 : 1) * (env.tempF >= 34 ? 1 : .2);
  return {
    damp: dampTo, dampK: 0, // set by the caller from which way it goes
    dampIn: (.4 + .6 * Math.max(env.rain, env.snow, env.wet * .5)) / m.in_s,
    dampOut: dryRate(env) / m.out_s,
    mud: mudTo, mudIn: (.3 + .7 * env.puddles) / GW_MUD.in_s, mudOut: 1 / GW_MUD.out_s,
    dust: clamp01(J.dust * s.dust * m.dust * dusty), dustIn: 1 / GW_DUST.in_s, dustOut: 1 / GW_DUST.out_s,
  };
}
// One ease in closed form: exact for constant inputs over any dt.
const ease = (x, to, k, dt) => to + (x - to) * Math.exp(-k * dt);

/**
 * One person's clothes in the weather. `garments` are material names; `key` the person (their
 * seed); `job` a GW_JOBS key; `where()` -> { indoors, moving }. `settle(env)` puts them where
 * their day would have left them; `step(dt, env)` eases them on; `garment(name)` reads one.
 */
export function createFigureWeather({ key, job = 'passerby', garments = [], where = () => ({ indoors: false }) } = {}) {
  const seed = figureSeed(key);
  // Where they are is asked of whichever tier draws them now (`api.where`, settable).
  const whereNow = () => api.where?.() ?? {};
  const J = GW_JOBS[job] ? job : 'passerby';
  const state = new Map();
  let hasOuter = false, settled = false;
  const add = (name) => {
    if (state.has(name)) return state.get(name);
    const cls = garmentClass(name);
    if (!cls) return null;
    if (cls.slot === 'outer') hasOuter = true;
    // Wear: the person's work, the cloth, and the person (a few tenths either way), never the clock.
    const wear = clamp01(GW_JOBS[J].wear * GW_MATERIALS[cls.material].wear * (.8 + .4 * seed.k));
    const g = { name, cls, damp: 0, mud: 0, dust: 0, wear };
    // A garment new to a person already out in the weather (a near level's piece the middle body
    // did not keep) takes up where its fellow in the same place is, by its own cloth, not a fresh
    // day's start (no jump at a hand-over); with none, where the day would have left it.
    const sib = settled ? [...state.values()].find((o) => o.cls.slot === cls.slot) : null;
    state.set(name, g);
    if (sib) {
      const a = GW_MATERIALS[sib.cls.material], b = GW_MATERIALS[cls.material];
      g.damp = clamp01(sib.damp * b.hold / a.hold); g.mud = clamp01(sib.mud * b.mud / a.mud); g.dust = clamp01(sib.dust * b.dust / a.dust);
    } else if (settled) settleOne(g, lastEnv);
    api.version++;
    return g;
  };
  let lastEnv = DRY_DAY;
  const covered = (g) => hasOuter && g.cls.slot === 'upper';
  function settleOne(g, env) {
    const w = whereNow();
    const share = GW_JOBS[J].share * (.85 + .15 * seed.h);
    if (w.indoors) {
      // Dry indoors; only what they came in with from a muddy street, brushed down.
      const out = garmentTargets(g.cls, J, env, { indoors: false, moving: w.moving }, covered(g));
      g.damp = 0; g.mud = .3 * out.mud * share; g.dust = .3 * out.dust * share;
      return;
    }
    const t = garmentTargets(g.cls, J, env, w, covered(g));
    g.damp = t.damp * share; g.mud = t.mud * share; g.dust = t.dust * share;
  }
  const api = {
    key, job: J, seed, garments: state, where,
    /** Bumped whenever a garment's numbers move (the crowd's cached colours read it). */
    version: 0,
    add,
    /** Settle every garment to this weather (a person first built, a jump in time). */
    settle(env = DRY_DAY) {
      lastEnv = env; settled = true;
      for (const g of state.values()) settleOne(g, env);
      api.version++;
      return api;
    },
    /** Ease on by `dt` seconds in this weather. */
    step(dt, env = DRY_DAY) {
      lastEnv = env;
      if (!settled) return api.settle(env);
      const t = Math.max(0, Number(dt) || 0);
      if (!t) return api;
      const w = whereNow();
      let moved = 0;
      for (const g of state.values()) {
        const d0 = g.damp, m0 = g.mud, s0 = g.dust;
        const T = garmentTargets(g.cls, J, env, w, covered(g));
        if (w.indoors) {
          g.damp = ease(g.damp, 0, T.dampK, t);
          g.mud = ease(g.mud, 0, T.mudK, t);
          g.dust = ease(g.dust, 0, T.dustK, t);
        } else {
          g.damp = ease(g.damp, T.damp, T.damp > g.damp ? T.dampIn : T.dampOut, t);
          g.mud = ease(g.mud, T.mud, T.mud > g.mud ? T.mudIn : T.mudOut, t);
          // Rain (and the wet street) washes dust down, faster than it settles off on its own.
          const dustK = T.dust > g.dust ? T.dustIn : T.dustOut + (env.rain + .5 * env.wet) / GW_DUST.wash_s;
          g.dust = ease(g.dust, T.dust, dustK, t);
        }
        moved = Math.max(moved, Math.abs(g.damp - d0), Math.abs(g.mud - m0), Math.abs(g.dust - s0));
      }
      if (moved > 1e-4) api.version++;
      return api;
    },
    garment(name) { return state.get(name) ?? null; },
  };
  for (const n of garments) add(n);
  return api;
}

/** One garment's shader numbers: [damp, dust, mud, wear], [darken, wet gloss, mud reach, splash colour wet]. */
export function garmentParams(g) {
  const m = GW_MATERIALS[g.cls.material], s = GW_SLOTS[g.cls.slot];
  return {
    state: [g.damp, clamp01(g.dust), g.mud, g.wear],
    look: [m.darken, m.gloss, s.reach, clamp01(g.damp * 1.4)],
  };
}

// ── what a fragment does with them (the GLSL below, mirrored here so a test can run it) ─────────
const fr = (x) => x - Math.floor(x);
function gwHash(x, y, z) {
  let px = fr(x * .3183099 + .71) * 17, py = fr(y * .3183099 + .113) * 17, pz = fr(z * .3183099 + .419) * 17;
  return fr(px * py * pz * (px + py + pz));
}
/** The value noise the shader uses (gwNoise), in JS. */
export function gwNoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const h = (dx, dy, dz) => gwHash(ix + dx, iy + dy, iz + dz);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), fx), L(h(0, 1, 0), h(1, 1, 0), fx), fy),
    L(L(h(0, 0, 1), h(1, 0, 1), fx), L(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
}
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Noise cells per garment height: the damp's patches, the splashes and the dust's mottle. */
export const GW_SCALES = Object.freeze({ damp: 6, splash: 23, dust: 9, wear: 4 });
/**
 * What the shader does at one point of a garment: `q` the point over the garment's height (0 at
 * its foot, 1 at its head, the other two across, in the same units), `up` how much the face
 * looks up (0..1). Returns { damp, mud, dust, wear } covers 0..1 and `dim`, the colour's factor.
 */
export function gwTaps(seed, q) {
  const o = seed, S = GW_SCALES;
  return [gwNoise(q[0] * S.damp + o[0], q[1] * S.damp + o[1], q[2] * S.damp + o[2]),
    gwNoise(q[0] * S.splash + o[1], q[1] * S.splash + o[2], q[2] * S.splash + o[0]),
    gwNoise(q[0] * S.dust + o[2], q[1] * S.dust + o[0], q[2] * S.dust + o[1]),
    gwNoise(q[0] * S.wear + o[0] + 5.3, q[1] * S.wear + o[1], q[2] * S.wear + o[2])];
}
/** The same from a point's four noise taps (gwTaps), which do not change with the weather. */
export function gwCoverFrom(state, look, taps, q, up = .5) {
  const [damp, dust, mud, wear] = state, [darken, , reach] = look, [n, s, d, wn] = taps;
  // Damp spreads in patches from what faces the rain (and the hem's splash) until it is all wet.
  const wetC = smooth(n - .25, n + .25, damp * 1.3 + .3 * up - .15 * (1 - damp)) * smooth(0, .08, damp);
  const hem = reach > 0 ? 1 - smooth(0, reach, q[1]) : 0;
  const mudC = clamp01(smooth(1.05 - mud * 1.25, 1.2 - mud * 1.25, s * .55 + hem * .75)) * smooth(0, .05, mud);
  const dustC = dust * (.55 + .45 * d) * (.6 + .4 * Math.max(up, hem));
  const wearC = wear * smooth(.55, .85, wn);
  return { damp: wetC, mud: mudC, dust: dustC, wear: wearC, dim: 1 - darken * wetC };
}
export function gwCover(state, look, seed, q, up = .5) { return gwCoverFrom(state, look, gwTaps(seed, q), q, up); }

export const GW_PATCH = 'chicago-garment-weather-v1';
const GW_VERTEX = `
  vChiGwP = position;`;
const GW_PARS = /* glsl */`
uniform vec4 chiGw;       // damp, dust, mud, wear (the person's own, this garment)
uniform vec4 chiGwLook;   // darken, wet gloss, mud reach, mud wet
uniform vec4 chiGwSeed;   // the person's stain offset, and 0
uniform vec4 chiGwBand;   // the garment's foot and height (bind units), its centre x, z
varying vec3 vChiGwP;
float chiGwHash( vec3 p ) {
  p = fract( p * 0.3183099 + vec3( 0.71, 0.113, 0.419 ) ) * 17.0;
  return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float chiGwNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( chiGwHash( i ), chiGwHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
                   mix( chiGwHash( i + vec3( 0.0, 1.0, 0.0 ) ), chiGwHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
              mix( mix( chiGwHash( i + vec3( 0.0, 0.0, 1.0 ) ), chiGwHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
                   mix( chiGwHash( i + vec3( 0.0, 1.0, 1.0 ) ), chiGwHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ), f.z );
}
`;
const C = GW_COLOURS, f3 = (a) => `vec3( ${a.map((x) => x.toFixed(3)).join(', ')} )`;
// In place of the town's one wet (rain-wet.js chi_wet_fragment) in a garment's program: its own.
const GW_FRAGMENT = /* glsl */`
if ( chiGw.x + chiGw.y + chiGw.z + chiGw.w > 0.001 ) {
  mat3 chiGwV = transpose( mat3( viewMatrix ) );
  float up = clamp( ( chiGwV * normal ).y, 0.0, 1.0 );
  float hgt = max( chiGwBand.y, 1e-4 );
  vec3 q = vec3( ( vChiGwP.x - chiGwBand.z ) / hgt, ( vChiGwP.y - chiGwBand.x ) / hgt, ( vChiGwP.z - chiGwBand.w ) / hgt );
  vec3 o = chiGwSeed.xyz;
  float damp = chiGw.x, dust = chiGw.y, mud = chiGw.z, wear = chiGw.w;
  float n = chiGwNoise( q * ${GW_SCALES.damp.toFixed(1)} + o );
  float wetC = smoothstep( n - 0.25, n + 0.25, damp * 1.3 + 0.3 * up - 0.15 * ( 1.0 - damp ) ) * smoothstep( 0.0, 0.08, damp );
  float s = chiGwNoise( q * ${GW_SCALES.splash.toFixed(1)} + o.yzx );
  float hem = chiGwLook.z > 0.0 ? 1.0 - smoothstep( 0.0, chiGwLook.z, q.y ) : 0.0;
  float mudC = clamp( smoothstep( 1.05 - mud * 1.25, 1.2 - mud * 1.25, s * 0.55 + hem * 0.75 ), 0.0, 1.0 ) * smoothstep( 0.0, 0.05, mud );
  float d = chiGwNoise( q * ${GW_SCALES.dust.toFixed(1)} + o.zxy );
  float dustC = dust * ( 0.55 + 0.45 * d ) * ( 0.6 + 0.4 * max( up, hem ) );
  float wn = chiGwNoise( q * ${GW_SCALES.wear.toFixed(1)} + o + vec3( 5.3, 0.0, 0.0 ) );
  float wearC = wear * smoothstep( 0.55, 0.85, wn );
  // Wear: rubbed greyer and a little smoother (over fabric.js's own).
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ) * 1.08, wearC * 0.22 );
  roughnessFactor = clamp( roughnessFactor - wearC * 0.06, 0.05, 1.0 );
  // Dust: a pale film, matt.
  diffuseColor.rgb = mix( diffuseColor.rgb, ${f3(C.dust)}, clamp( dustC * 0.35, 0.0, 0.35 ) );
  roughnessFactor = mix( roughnessFactor, 1.0, dustC * 0.3 );
  // Damp: darker as water fills the fibres, a little smoother by the cloth's own measure.
  diffuseColor.rgb *= 1.0 - chiGwLook.x * wetC;
  roughnessFactor = mix( roughnessFactor, roughnessFactor * ( 1.0 - chiGwLook.y * 2.0 ), wetC );
  // Mud: dark and glossier while wet, pale and matt dry.
  vec3 mudRgb = mix( ${f3(C.mudDry)}, ${f3(C.mudWet)}, chiGwLook.w );
  diffuseColor.rgb = mix( diffuseColor.rgb, mudRgb, mudC * 0.85 );
  roughnessFactor = mix( roughnessFactor, mix( 0.95, 0.55, chiGwLook.w ), mudC * 0.8 );
}
`;

/**
 * Patch one garment material so it takes its person's weather, chained over any hook it has and
 * keyed by the chain. Returns its uniforms (its own, to be written by the person's state).
 */
const gwPatched = new WeakMap();
export function weatherMaterial(material) {
  if (!material || !material.isMeshStandardMaterial) return null;
  if (gwPatched.has(material)) return gwPatched.get(material);
  const uniforms = {
    chiGw: { value: new THREE.Vector4() }, chiGwLook: { value: new THREE.Vector4() },
    chiGwSeed: { value: new THREE.Vector4() }, chiGwBand: { value: new THREE.Vector4(0, 1, 0, 0) },
  };
  gwPatched.set(material, uniforms);
  const prior = material.onBeforeCompile;
  const hadKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  const priorKey = hadKey ? String(material.customProgramCacheKey())
    : (typeof prior === 'function' && prior !== THREE.Material.prototype.onBeforeCompile ? prior.toString() : '');
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    if (typeof prior === 'function') prior.call(this, shader, renderer);
    garmentWeatherShader(shader, uniforms);
  };
  material.customProgramCacheKey = () => `${priorKey}|${GW_PATCH}`;
  material.needsUpdate = true;
  return uniforms;
}
/** Write the garment step into a shader three is compiling. Idempotent. Returns whether it did. */
export function garmentWeatherShader(shader, uniforms) {
  if (shader.fragmentShader.includes('uniform vec4 chiGw;')) return false;
  const wet = '#include <chi_wet_fragment>', lights = '#include <lights_physical_fragment>';
  if (!shader.vertexShader.includes('#include <begin_vertex>') || !shader.fragmentShader.includes('void main() {')
    || !(shader.fragmentShader.includes(wet) || shader.fragmentShader.includes(lights))) return false;
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = 'varying vec3 vChiGwP;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${GW_VERTEX}`);
  let fs = shader.fragmentShader.replace('void main() {', `${GW_PARS}\nvoid main() {`);
  // The town's one wetness is not drawn on a garment: the person's own takes its place.
  fs = fs.includes(wet) ? fs.replace(wet, GW_FRAGMENT) : fs.replace(lights, `${GW_FRAGMENT}\n\t${lights}`);
  shader.fragmentShader = fs;
  return true;
}

// ── the people in the town ──────────────────────────────────────────────────────────────────
const LIVE = new Set();
/** One person's clothes in every tier: their state by their key, whoever draws them (T-4328 crowd). */
const PEOPLE = new Map();
let townEnv = DRY_DAY, frameNo = 0;
/** How many people's clothes are being kept (a test, the census). */
export const garmentWeatherCount = () => LIVE.size;
/**
 * Seconds between steps of a person nobody draws whole (the crowd's middle bodies and cards): a
 * slice of them is stepped each frame with the time since its last step, in closed form, so the
 * town's thousand far people cost a few hundred eases a frame, not thousands.
 */
export const CROWD_EVERY = 6;

/** The person a figure stands for: a crowd walker or stander built whole keeps the crowd's key. */
export function weatherKey(actor) {
  if (!actor) return null;
  if (actor.weatherKey) return actor.weatherKey;
  if (actor.personId) return actor.personId;
  const id = actor.id == null ? null : String(actor.id);
  return id ? id.replace(/^(walker|stander):/, '') : null;
}

// A tier holds a person (`token`) while `alive()` says so; the latest live holder says where they are.
function holdFigure(fig, token, alive, where) {
  fig.holds ??= new Map();
  fig.holds.delete(token);
  fig.holds.set(token, { alive, where });
  fig.where = () => {
    let w = null;
    for (const [t, h] of fig.holds) { if (h.alive()) w = h.where; else fig.holds.delete(t); }
    return w?.() ?? { indoors: false };
  };
  fig.alive = () => {
    for (const [t, h] of fig.holds) if (!h.alive()) fig.holds.delete(t);
    return fig.holds.size > 0;
  };
  if (!LIVE.has(fig)) { LIVE.add(fig); fig.slot = (fig.slot ?? Math.floor(fig.seed.h * CROWD_EVERY)) % CROWD_EVERY; fig.lag = 0; fig.settle(townEnv); }
  return fig;
}

/**
 * The person `key`'s clothes, shared by every tier that draws them: kept if any tier still holds
 * them, else made (`job`, `garments`) and settled to the weather in force. `token` holds them
 * while `alive()`; `where()` is where that tier has them.
 */
export function personWeather(key, { token, alive = () => true, where = () => ({ indoors: false }), job = 'passerby', garments = [] } = {}) {
  let fig = key != null ? PEOPLE.get(key) : null;
  if (fig && !LIVE.has(fig)) { PEOPLE.delete(key); fig = null; }
  if (!fig) {
    fig = createFigureWeather({ key, job, garments, where });
    if (key != null) PEOPLE.set(key, fig);
  } else for (const n of garments) fig.add(n);
  return holdFigure(fig, token ?? fig, alive, where);
}

function bandOf(material, meshes) {
  const box = new THREE.Box3(), b = new THREE.Box3();
  for (const mesh of meshes) {
    const g = mesh.geometry;
    if (!g?.attributes?.position) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    b.copy(g.boundingBox); box.union(b);
  }
  if (box.isEmpty()) return [0, 1, 0, 0];
  return [box.min.y, Math.max(box.max.y - box.min.y, 1e-4), (box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
}

/**
 * T-4328: a built figure's garments take its person's weather. Call on the clone before fabric.js
 * clothes it (humans.js buildSteps). Any garment material not in `owned` (the figure's own
 * clones) is cloned for it and added to `owned`, so it goes with the figure. `actor` keeps the
 * state over its levels (`actor.garmentWeather`), and the person's state is the one the crowd
 * kept for them while they were a middle body or a card (`personWeather`, by `weatherKey`), so a
 * hand-over either way changes no shade. Returns the state, or null with no garment.
 */
export function weatherGarments(root, owned = [], actor = null) {
  if (!root) return null;
  const mine = new Set(owned), uses = new Map(), cloned = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    let changed = false;
    const next = list.map((m) => {
      if (!m?.isMeshStandardMaterial || !garmentClass(m.name)) return m;
      let use = m;
      if (!mine.has(m)) {
        if (!cloned.has(m)) {
          const c = m.clone();
          // A shared hat's band was measured on another figure's hat (fabric.js hatBand, T-4455):
          // the figure's own copy is banded on its own hat instead. human-finery.js puts finery
          // only on a figure's own clones, so on a shared material it can only be such a band.
          if (/^headwear__/.test(c.name) && c.userData?.chiFinery) { const { chiFinery, ...rest } = c.userData; c.userData = rest; }
          cloned.set(m, c); owned.push(c); mine.add(c);
        }
        use = cloned.get(m); changed = true;
      }
      if (!uses.has(use)) uses.set(use, []);
      uses.get(use).push(o);
      return use;
    });
    if (changed) o.material = Array.isArray(o.material) ? next : next[0];
  });
  if (!uses.size) return null;
  const inst = actor?.instance ?? null;
  const where = () => ({
    // In a room, or riding inside a closed cab (driven-assembly-loader.js passengers): no rain.
    indoors: !!(actor?.indoors || actor?.roomLight || actor?.sheltered),
    moving: actor?.state === 'walking' ? 1 : actor?.state === 'working' ? undefined : .25,
  });
  const job = jobOf({ task: actor?.task ?? null, role: actor?.identity?.role ?? inst?.role ?? null,
    occupation: actor?.person?.occupation ?? null, asset: inst?.appearance?.asset_id ?? null });
  const key = weatherKey(actor) ?? root.name;
  const fig = actor?.garmentWeather && LIVE.has(actor.garmentWeather)
    ? holdFigure(actor.garmentWeather, actor, () => !actor.disposed, where)
    : personWeather(key, { token: actor ?? root, alive: () => !actor?.disposed, where, job });
  if (actor) actor.garmentWeather = fig;
  fig.bound ??= new Map();
  for (const [m, meshes] of uses) {
    const g = fig.add(m.name);
    if (!g) continue;
    const u = weatherMaterial(m);
    u.chiGwBand.value.set(...bandOf(m, meshes));
    u.chiGwSeed.value.set(...fig.seed.offset, 0);
    fig.bound.set(m, { g, u });
    m.addEventListener?.('dispose', () => fig.bound.delete(m));
  }
  writeFigure(fig);
  return fig;
}
function writeFigure(fig) {
  for (const { g, u } of fig.bound?.values() ?? []) {
    const p = garmentParams(g);
    u.chiGw.value.set(...p.state);
    u.chiGwLook.value.set(...p.look);
  }
}

/**
 * Once a frame (weather-view.js): every kept person's clothes eased on by `dt` seconds in the
 * weather in force; `snap` (an arrival, a jump in time) settles them to it at once. A person
 * drawn whole is stepped every frame; one only the crowd draws, every CROWD_EVERY frames with the
 * time since (the same closed-form ease, so their numbers land where a frame-by-frame step would).
 */
export function stepGarmentWeather(dt, weather = null, { snap = false } = {}) {
  townEnv = weatherEnv(weather);
  frameNo = (frameNo + 1) % (CROWD_EVERY * 1000);
  const step = Math.max(0, Number(dt) || 0);
  for (const fig of LIVE) {
    if (!fig.alive()) { LIVE.delete(fig); if (PEOPLE.get(fig.key) === fig) PEOPLE.delete(fig.key); continue; }
    if (snap) { fig.lag = 0; fig.settle(townEnv); writeFigure(fig); continue; }
    if (fig.bound?.size) { fig.step(step + (fig.lag ?? 0), townEnv); fig.lag = 0; writeFigure(fig); continue; }
    fig.lag = (fig.lag ?? 0) + step;
    if (frameNo % CROWD_EVERY === (fig.slot ?? 0)) { fig.step(fig.lag, townEnv); fig.lag = 0; }
  }
}
/** Forget every kept person (a scene torn down; tests). */
export function resetGarmentWeather() { LIVE.clear(); PEOPLE.clear(); townEnv = DRY_DAY; frameNo = 0; }

// ── the crowd: a person's clothes as a middle body's slot colours and a card's ──────────────────
/*
 * The middle bodies (crowd.js, from about 28 m) and the cards past them draw a garment as one
 * colour, not the near figure's patches; and the cards are not lit by three's standard program,
 * so the town's wet never reached them at all. So each garment's colour is weathered here by the
 * SAME person's state, by the share of the garment the shader would cover on average (taken from
 * the shader's own port, gwCoverFrom, over a fixed sample of points, so what the eye averages at
 * 28 m is what the whole figure draws there): a coat as dark at the hand-over as just after it.
 */
/** The middle body's row flag for a slot coloured by its person's weather (an own colour, 0.5..1.5). */
export const WEATHERED = 1.25;
const MEAN_N = 32;
let MEAN = null;
function meanTables() {
  if (MEAN) return MEAN;
  const pts = [];
  // Eight people's offsets, sixty-four points round a garment's height (most faces upright, some up).
  for (let k = 0; k < 8; k++) {
    const seed = figureSeed(`gw-mean-${k}`).offset;
    for (let j = 0; j < 64; j++) {
      const a = (j * 2.39996) % (2 * Math.PI), y = (j + .5) / 64;
      const q = [.18 * Math.cos(a), y, .14 * Math.sin(a)], up = j % 7 === 0 ? .85 : .12 * ((j * 5) % 3);
      pts.push({ q, up, taps: gwTaps(seed, q) });
    }
  }
  const mean = (f) => pts.reduce((s, p) => s + f(p), 0) / pts.length;
  const damp = [], mud = {}, dust = {};
  for (let i = 0; i <= MEAN_N; i++) damp.push(mean((p) => gwCoverFrom([i / MEAN_N, 0, 0, 0], [1, 0, 0, 0], p.taps, p.q, p.up).damp));
  for (const [slot, S] of Object.entries(GW_SLOTS)) {
    mud[slot] = [];
    for (let i = 0; i <= MEAN_N; i++) mud[slot].push(mean((p) => gwCoverFrom([0, 0, i / MEAN_N, 0], [0, 0, S.reach, 0], p.taps, p.q, p.up).mud));
    dust[slot] = mean((p) => gwCoverFrom([0, 1, 0, 0], [0, 0, S.reach, 0], p.taps, p.q, p.up).dust);
  }
  const wear = mean((p) => gwCoverFrom([0, 0, 0, 1], [0, 0, 0, 0], p.taps, p.q, p.up).wear);
  return (MEAN = { damp, mud, dust, wear });
}
const lookup = (tab, x) => {
  const f = clamp01(x) * MEAN_N, i = Math.min(MEAN_N - 1, Math.floor(f));
  return tab[i] + (tab[i + 1] - tab[i]) * (f - i);
};
/** The shares of a garment the shader covers on average, for one garment state (tests; the crowd). */
export function garmentMeanCover(g) {
  const T = meanTables();
  return { damp: lookup(T.damp, g.damp), mud: lookup(T.mud[g.cls.slot], g.mud), dust: clamp01(g.dust) * T.dust[g.cls.slot], wear: g.wear * T.wear };
}
/**
 * One garment's colour (linear RGB `rgb`, into `out` at `o`) as its weather leaves it on average,
 * by the same steps in the same order as the shader (GW_FRAGMENT): wear, dust, damp, mud.
 */
export function weatheredColour(g, rgb, out = [0, 0, 0], o = 0) {
  const c = garmentMeanCover(g), m = GW_MATERIALS[g.cls.material], C = GW_COLOURS;
  let r = rgb[0], gg = rgb[1], b = rgb[2];
  const lum = (.3 * r + .59 * gg + .11 * b) * 1.08, w = c.wear * .22;
  r += (lum - r) * w; gg += (lum - gg) * w; b += (lum - b) * w;
  const d = Math.min(c.dust * .35, .35);
  r += (C.dust[0] - r) * d; gg += (C.dust[1] - gg) * d; b += (C.dust[2] - b) * d;
  const dim = 1 - m.darken * c.damp;
  r *= dim; gg *= dim; b *= dim;
  const mw = clamp01(g.damp * 1.4), mk = c.mud * .85;
  const mr = C.mudDry[0] + (C.mudWet[0] - C.mudDry[0]) * mw, mg = C.mudDry[1] + (C.mudWet[1] - C.mudDry[1]) * mw, mb = C.mudDry[2] + (C.mudWet[2] - C.mudDry[2]) * mw;
  r += (mr - r) * mk; gg += (mg - gg) * mk; b += (mb - b) * mk;
  out[o] = r; out[o + 1] = gg; out[o + 2] = b;
  return out;
}

/**
 * A crowd person's slot colours in their weather. `slots` the body's slots ({ material, base }),
 * `own` their own colours (crowd.js dressSlots: rgb and a flag a slot, 1 own, 2 set down) or
 * null, `cloth` the shade a slot without an own colour is drawn in. Returns { slots, card }:
 * the middle body's row (every garment slot given its weathered colour, flag WEATHERED) and the card's
 * deltas from the body's colours for its first `cardSlots`; `width` the row's slots. Cached on
 * `cache` by the person's version, so a still day costs nothing.
 */
export function crowdSlotColours(fig, slots, own, { cloth = 1, cardSlots = 4, width = slots.length, cache = {} } = {}) {
  if (cache.version === fig.version && cache.slots && cache.own === own && cache.list === slots && cache.cloth === cloth) return cache;
  const n = Math.min(slots.length, width), row = cache.slots?.length === width * 4 ? cache.slots : new Float32Array(width * 4);
  row.fill(0);
  if (own) for (let i = 0; i < Math.min(row.length, own.length); i++) row[i] = own[i];
  const card = cache.card?.length === cardSlots * 3 ? cache.card : new Float32Array(cardSlots * 3);
  card.fill(0);
  const rgb = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    const sl = slots[k], flag = own ? own[k * 4 + 3] : 0;
    const hasOwn = flag > .5 && flag < 1.5;
    if (flag > 1.5) continue;
    const g = garmentClass(sl.material) ? fig.add(sl.material) : null;
    if (hasOwn) { rgb[0] = own[k * 4]; rgb[1] = own[k * 4 + 1]; rgb[2] = own[k * 4 + 2]; }
    else { rgb[0] = sl.base[0] * cloth; rgb[1] = sl.base[1] * cloth; rgb[2] = sl.base[2] * cloth; }
    if (!g) {
      if (k < cardSlots && hasOwn) for (let c = 0; c < 3; c++) card[k * 3 + c] = rgb[c] - sl.base[c];
      continue;
    }
    weatheredColour(g, rgb, row, k * 4);
    // An own colour to the middle body (0.5..1.5), marked as weathered here (crowd.js keeps the
    // town's one wet off it, as a whole figure's garment program does).
    row[k * 4 + 3] = WEATHERED;
    // The card's picture is drawn in the body's colours: its delta is the middle body's colour
    // less the body's, so a card and the middle body it crosses to are the same.
    if (k < cardSlots) for (let c = 0; c < 3; c++) card[k * 3 + c] = row[k * 4 + c] - sl.base[c];
  }
  return Object.assign(cache, { version: fig.version, slots: row, card, own, list: slots, cloth });
}
