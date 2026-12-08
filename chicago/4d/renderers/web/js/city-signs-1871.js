/**
 * city-signs-1871.js — T-3803: the signs over the 1871 shops round the jaunt stops
 * are the firms of October 1871, lettered at runtime.
 *
 * Kevin, 2026-11-27: "the signs above stores must need to be varied and be more
 * specific based on your research of the citizens and people and businesses in
 * 1871". data/context/1871/directory_fronts.json (tools/build_1871_directory_fronts.py)
 * holds the firms Edwards' 1871 directory lists on the faces round the stops, the
 * pre-1909 numbering that puts each on its block face and its place along it, and
 * the trades each street's classified listings carry. Here:
 *
 *  1. PLAN. Every shop front inside the detail rings is matched to the face it
 *     stands on (the street in front of it, the side, the block between two cross
 *     streets) and its place along that face in the direction the numbers run. The
 *     firm whose number falls on it takes it; a front no listed number reaches gets a
 *     trade of that street from the classified directory, never its neighbour's.
 *     An upstairs office (a "room" address, a lawyer, a photographer) at the same
 *     number is lettered between the upper windows.
 *  2. FORM. Each front's signs are chosen per front, as the period views show them
 *     (Carbutt's Lake and Clark Street stereographs, the Lake Street stereoview and
 *     the Library Hall slide in /1871-references): a long name board over the
 *     storefront, a board on the wall between the storefront and the first upper
 *     windows, the name lettered along the cornice frieze, a hanging board at right
 *     angles to the walk on an iron bracket, narrow boards on the iron piers, gilt
 *     letters on the plate glass, the name on the awning's valance. Faces: Roman,
 *     fat face, Egyptian (Clarendon) slab, a Tuscan-ornamented slab, condensed sans;
 *     grounds black, dark green, maroon, cream, white, blue-black; letters gilt,
 *     white, black, cream or vermilion, shaded or not. Every choice is reconstructed
 *     (docs/LIBERTIES.md L-1871-directory-signs).
 *  3. PAINT. The lettering is painted once into canvas atlases, packed cell by cell
 *     (one draw per detail cell), the texel density scaled down until every sign
 *     fits the tier's pages: full 3 x 2048², balanced 2 x 2048², light 1 x 2048 x 1024.
 *     Nothing is shipped but the period faces the 1835 signs already use.
 */
import * as THREE from 'three';
import { awningForm } from './city-fronts.js';
import { paintedOnce } from './canvas-release.js'; // T-4036: the canvas goes once uploaded, on a phone

const FACES = {
  roman: { family: '"Old Standard TT", Georgia, "Times New Roman", serif', weight: 700, scaleX: 1, track: 0.06 },
  fat: { family: '"Abril Fatface", Georgia, serif', weight: 400, scaleX: 1, track: 0.03 },
  egyptian: { family: '"Alfa Slab One", Rockwell, "Courier New", serif', weight: 400, scaleX: 0.94, track: 0.04 },
  tuscan: { family: '"Alfa Slab One", Rockwell, "Courier New", serif', weight: 400, scaleX: 0.86, track: 0.06, inline: true },
  condensed: { family: 'Anton, Impact, "Arial Narrow", sans-serif', weight: 400, scaleX: 0.92, track: 0.08 },
};
const TRADE_FACE = { family: '"Old Standard TT", Georgia, serif', weight: 700, scaleX: 1, track: 0.1 };
const ITALIC_FACE = { family: '"Old Standard TT", Georgia, serif', weight: 400, style: 'italic', scaleX: 1, track: 0.02 };
const FACE_KEYS = Object.keys(FACES);
const SIGN_FONTS = [
  ['Old Standard TT', 'sign-old-standard-700.woff2', '700', 'normal'],
  ['Old Standard TT', 'sign-old-standard-400.woff2', '400', 'normal'],
  ['Old Standard TT', 'sign-old-standard-400-italic.woff2', '400', 'italic'],
  ['Abril Fatface', 'sign-abril-fatface-400.woff2', '400', 'normal'],
  ['Alfa Slab One', 'sign-alfa-slab-one-400.woff2', '400', 'normal'],
  ['Anton', 'sign-anton-400.woff2', '400', 'normal'],
];
// Grounds and lettering, as painted boards of the period went (reconstructed).
const BOARDS = [
  { ground: '#141414', letter: 'gilt', shade: '#5a3a10' },
  { ground: '#1d3527', letter: 'gilt', shade: '#0b130d' },
  { ground: '#1d3527', letter: '#f1ead8', shade: '#08100a' },
  { ground: '#4e1a17', letter: 'gilt', shade: '#1e0806' },
  { ground: '#ede4cc', letter: '#1a1a1a', shade: '#8c2a1c' },
  { ground: '#f3efe4', letter: '#141414', shade: null },
  { ground: '#141414', letter: '#f3efe4', shade: '#7a1f17' },
  { ground: '#1b2333', letter: 'gilt', shade: '#0a0d14' },
  { ground: '#e9dfc6', letter: '#7a1a14', shade: '#1a1a1a' },
  { ground: '#2a2522', letter: '#e9dfc6', shade: null },
];
// Lettering straight on a wall or on glass: no ground.
const BARE = [
  { letter: 'gilt', shade: '#2a1a08' }, { letter: '#f3efe4', shade: '#1a1a1a' },
  { letter: '#141414', shade: null }, { letter: '#efe8d6', shade: '#5a1a12' },
];
// T-3870: the painted wall advertisements, as Carbutt's Lake Street view shows two: black
// letters on a whitewashed ground, and white letters on a dark one (reconstructed colours).
const WALLS = [
  { ground: '#e6dcc4', letter: '#1c1915', shade: null },
  { ground: '#e9e1cb', letter: '#1c1915', shade: '#7c2a1e' },
  { ground: '#2b2622', letter: '#ece3cc', shade: null },
  { ground: '#3a1d17', letter: '#eee5cf', shade: null },
];
const TIER = {
  full: { pages: 2, w: 2048, h: 2048, density: 110, secondaries: true, wallAds: 18 },
  balanced: { pages: 2, w: 2048, h: 2048, density: 90, secondaries: true, wallAds: 14 },
  light: { pages: 1, w: 2048, h: 1024, density: 64, secondaries: false, wallAds: 8 },
};

/** T-3843: the light tier's deeper name board over a stop's storefront, its foot just clear of
 * the awning's head (city-fronts.js hangs the board from the lintel down). */
export const FASCIA_BIG_M = 0.8;

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** The six period faces, loaded before anything is painted; false when any failed. */
async function loadFonts(problems) {
  if (typeof document === 'undefined' || typeof FontFace !== 'function' || !document.fonts) return false;
  const load = Promise.all(SIGN_FONTS.map(async ([family, file, weight, style]) => {
    const face = new FontFace(family, `url(${new URL(`../fonts/${file}`, import.meta.url)})`, { weight, style });
    await face.load();
    document.fonts.add(face);
  }));
  let timer;
  try {
    await Promise.race([load, new Promise((_, no) => { timer = setTimeout(() => no(new Error('timed out')), 8000); })]);
    return true;
  } catch (error) {
    problems.push(`1871 shop signs: the period faces did not load (${error.message}); lettered in fallback faces`);
    return false;
  } finally { clearTimeout(timer); }
}

/** A trade as a board says it: "hats, caps and furs" -> HATS, CAPS & FURS. */
export function tradeWords(trade) {
  if (!trade) return '';
  let t = String(trade).trim();
  const whole = /\(wholesale\)/i.test(t) || /^wholesale\b/i.test(t);
  t = t.replace(/\s*\((wholesale|retail|manufacturers|importers|jobbers)\)/ig, '')
    .replace(/,\s*(retail|wholesale)$/i, '').replace(/^wholesale\s+/i, '');
  t = t.replace(/\band\b/g, '&').replace(/\s+/g, ' ');
  return ((whole ? 'WHOLESALE ' : '') + t).toUpperCase();
}

/** A street's classified trade as a shop board names it ("Saloons" -> SALOON). */
function tradeSign(t) {
  const one = { Saloons: 'SALOON', Restaurants: 'RESTAURANT', Bankers: 'BANKING HOUSE', Banks: 'BANK',
    Trunks: 'TRUNKS', Druggists: 'DRUG STORE', Barbers: 'BARBER SHOP', Bands: 'MUSIC', Dentists: 'DENTIST',
    'Billiard Halls': 'BILLIARDS', Photographers: 'PHOTOGRAPHS', Furriers: 'FURS', Engravers: 'ENGRAVER' };
  return one[t] ?? tradeWords(t);
}

/** Which face of the directory a front stands on, and how far along it. */
function faceOf(faces, fe, fn, out) {
  let best = null;
  for (const f of faces) {
    const [ax, ay] = f.a, [bx, by] = f.b, dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
    const ux = dx / L, uy = dy / L;
    const along = (fe - ax) * ux + (fn - ay) * uy;
    const off = -(fe - ax) * uy + (fn - ay) * ux; // + left of a->b
    if (Math.abs(off) > f.half_m + 9 || Math.abs(off) < f.half_m - 4) continue;
    const side = Math.abs(dx) > Math.abs(dy) ? (fn > ay + uy * along ? 'n' : 's') : (fe > ax + ux * along ? 'e' : 'w');
    if (side !== f.side) continue;
    // The front must look at the street.
    const toStreet = [-uy * Math.sign(off), ux * Math.sign(off)];
    if (out[0] * toStreet[0] + out[1] * toStreet[1] > -0.7) continue;
    const t = (along - f.cross_half_m[0]) / (L - f.cross_half_m[0] - f.cross_half_m[1]);
    if (t < -0.03 || t > 1.03) continue;
    if (!best || Math.abs(off) < Math.abs(best.off)) best = { face: f, t: Math.max(0, Math.min(1, t)), off, ux, uy, L };
  }
  return best;
}

/**
 * The plan: for each shop row in the rings, the firm (or trade) and the signs it
 * carries, with their sizes in metres. `fronts` are buildFronts' own shop frames:
 * { r, w, h, gf, storeys, bays, bw, awning, out:[e,n], centre:[e,n], focus }.
 */
export function planSigns(doc, fronts, detail, { matched = false } = {}) {
  const tier = TIER[detail] ?? TIER.full;
  // T-3885: the city's own signs outside the rings (planFasciae) are matched in one pass with
  // these, so a firm is lettered on one front of its block face, never on two.
  const unplacedCount = matched ? fronts.filter(fr => !fr.face).length : matchFronts(doc, fronts);
  const plans = new Map();
  const census = { fronts: fronts.length, firms: 0, upstairs: 0, trades: 0, unplaced: unplacedCount, signs: 0, wallAds: 0 };
  const firmsByFace = new Map();
  for (const firm of doc.firms) {
    if (!firmsByFace.has(firm.face)) firmsByFace.set(firm.face, []);
    firmsByFace.get(firm.face).push(firm);
  }
  // T-3870: the walls lettered are the stops' own, nearest first, so many to a tier: the
  // painters' walls stood among bare ones, and the atlas spends no more than it must on them.
  // The advertisement painted on a front's bare party wall (city-fronts.js partyWallAd) is for
  // the firm on the front or, where the front has none, the listed street-floor firm nearest it
  // on the same block face that no other wall carries. A wall no listed firm reaches stays bare:
  // no name is made up. A name the OCR has cut short ("Machine Co.", "Stand") is not lettered.
  const adFirm = new Map(), adFirms = new Set(), perCell = new Map();
  const whole = f => f && !adFirms.has(f.id) && f.name.split(/\s+/).length >= 2 && !/^(machine|stand)\b/i.test(f.name);
  for (const fr of fronts.filter(f => f.wallAd && f.face).sort((p, q) => (p.near ?? 99) - (q.near ?? 99))) {
    if (adFirm.size >= tier.wallAds || (perCell.get(fr.cell) ?? 0) >= 2) continue; // spread over the stops
    const firm = whole(fr.firm) ? fr.firm
      : (firmsByFace.get(fr.face.id) ?? []).filter(f => f.floor === 'street' && whole(f))
        .sort((p, q) => Math.abs(p.along - fr.t) - Math.abs(q.along - fr.t))[0];
    if (!firm || Math.abs(firm.along - fr.t) >= 0.35) continue;
    adFirm.set(fr, firm); adFirms.add(firm.id); perCell.set(fr.cell, (perCell.get(fr.cell) ?? 0) + 1);
  }
  return planForms(fronts, tier, plans, census, adFirm);
}

/**
 * Match every front to its block face, the firm whose number falls on it, an upstairs office at
 * that number, and, where no listed number reaches, a trade of its street (never a neighbour's).
 * Writes fr.face, fr.t, fr.t0, fr.t1, fr.firm, fr.upper and fr.tradeOnly; returns how many fronts
 * stand on no listed face.
 */
/** How far along its face (a fraction) a firm may stand from its listed number when no front stands on it. */
const LOOSE_FIRM_SLACK = 0.2;

/** Choose a reproducible weighted generic trade. Exclude neighbouring visible
 * labels when possible; legacy data without counts remains uniformly sampled.
 * Counts describe classified observations, not verified occupancy of this front. */
export function chooseGenericTrade(id, trades, weights, excluded = new Set()) {
  const eligible = trades.filter(t => !excluded.has(tradeSign(t)));
  const pool = eligible.length ? eligible : trades;
  if (!pool.length) return null;
  const count = t => Number.isSafeInteger(weights?.[t]) && weights[t] > 0 ? weights[t] : 1;
  const total = pool.reduce((sum, t) => sum + count(t), 0);
  let draw = hash(`${id}:generic-trade`) / 4294967296 * total;
  for (const trade of pool) {
    draw -= count(trade);
    if (draw < 0) return tradeSign(trade);
  }
  return tradeSign(pool[pool.length - 1]);
}

export function matchFronts(doc, fronts) {
  const byFace = new Map();
  const unplaced = [];
  for (const fr of fronts) {
    const hit = faceOf(doc.faces, fr.centre[0], fr.centre[1], fr.out);
    if (!hit) { unplaced.push(fr); continue; }
    // The front's span along the face, as fractions.
    const half = fr.w / 2 / (hit.L - hit.face.cross_half_m[0] - hit.face.cross_half_m[1]);
    fr.face = hit.face; fr.t = hit.t; fr.t0 = hit.t - half; fr.t1 = hit.t + half;
    if (!byFace.has(hit.face.id)) byFace.set(hit.face.id, []);
    byFace.get(hit.face.id).push(fr);
  }
  const firmsByFace = new Map();
  for (const firm of doc.firms) {
    if (!firmsByFace.has(firm.face)) firmsByFace.set(firm.face, []);
    firmsByFace.get(firm.face).push(firm);
  }
  const assign = (list, frs, key) => {
    const used = new Set();
    for (const fr of frs) {
      let best = null, bd = Infinity;
      for (const firm of list) {
        if (used.has(firm.id)) continue;
        const d = firm.along < fr.t0 ? fr.t0 - firm.along : firm.along > fr.t1 ? firm.along - fr.t1 : 0;
        const slack = key === 'firm' ? 0.06 : 0.02;
        if (d <= slack && (d < bd || d === bd && Math.abs(firm.along - fr.t) < Math.abs(best.along - fr.t))) { best = firm; bd = d; }
      }
      if (best) { used.add(best.id); fr[key] = best; }
    }
  };
  for (const [fid, frs] of byFace) {
    frs.sort((p, q) => p.t - q.t);
    const firms = firmsByFace.get(fid) ?? [];
    assign(firms.filter(f => f.floor === 'street'), frs, 'firm');
    // T-3885: a listed firm whose number fell between the fronts (the fronts are generated, the
    // numbers are the directory's) takes the nearest front on its face no number reached, within
    // LOOSE_FIRM_SLACK of the face, rather than leaving its name off the block.
    const placed = new Set(frs.map(fr => fr.firm?.id).filter(Boolean));
    for (const firm of firms) {
      if (firm.floor !== 'street' || placed.has(firm.id)) continue;
      let best = null, bd = Infinity;
      for (const fr of frs) {
        if (fr.firm) continue;
        const d = firm.along < fr.t0 ? fr.t0 - firm.along : firm.along > fr.t1 ? firm.along - fr.t1 : 0;
        if (d <= LOOSE_FIRM_SLACK && d < bd) { best = fr; bd = d; }
      }
      if (best) { best.firm = firm; placed.add(firm.id); }
    }
    assign(firms.filter(f => f.floor === 'upstairs'), frs, 'upper');
    // A front no number reaches keeps a trade of its street, never its neighbours'.
    const street = frs[0].face.street;
    const local = doc.street_trades?.[street] ?? [];
    const trades = local.length ? local : Object.keys(doc.fallback_trade_weights ?? {});
    const weights = local.length ? doc.street_trade_weights?.[street] : doc.fallback_trade_weights;
    for (let i = 0; i < frs.length; i++) {
      const fr = frs[i];
      if (fr.firm || !trades.length) continue;
      const near = new Set([frs[i - 1], frs[i + 1]].filter(Boolean).map(x => x.firm ? tradeWords(x.firm.trade) : x.tradeOnly));
      fr.tradeOnly = chooseGenericTrade(fr.r.id, trades, weights, near);
    }
  }
  // Fronts off every listed face (an alley, a cross street the rings reach) keep a
  // trade from the whole list, still never their neighbours'.
  const all = doc.fallback_trade_weights ? Object.keys(doc.fallback_trade_weights)
    : [...new Set(Object.values(doc.street_trades ?? {}).flat())];
  // Off-face rows still have immediate neighbours. Index once by position,
  // then visit in stable ID order so nearby generic labels do not depend on
  // the input traversal order. Only same-facing, roughly collinear fronts
  // count; the other side of the street is not a neighbouring shop.
  if (all.length && unplaced.length) {
    const size = 30, bins = new Map();
    const cell = (fr) => fr.centre.map(x => Math.floor(x / size));
    for (const fr of fronts) {
      const key = cell(fr).join(',');
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(fr);
    }
    for (const fr of [...unplaced].sort((a,b) => String(a.r.id).localeCompare(String(b.r.id)))) {
      const [x,y] = cell(fr), excluded = new Set();
      for (let dx=-1; dx<=1; dx++) for (let dy=-1; dy<=1; dy++) {
        for (const other of bins.get([x+dx,y+dy].join(',')) ?? []) {
          if (other === fr) continue;
          const de=other.centre[0]-fr.centre[0], dn=other.centre[1]-fr.centre[1];
          const dot=fr.out[0]*other.out[0]+fr.out[1]*other.out[1];
          if (dot<0.9 || Math.abs(de*fr.out[0]+dn*fr.out[1])>4 ||
              Math.hypot(de,dn)>(fr.w+other.w)/2+5) continue;
          const label=other.firm ? tradeWords(other.firm.trade) : other.tradeOnly;
          if (label) excluded.add(label);
        }
      }
      fr.tradeOnly=chooseGenericTrade(fr.r.id, all, doc.fallback_trade_weights, excluded);
    }
  }
  return unplaced.length;
}

/**
 * Kevin 2026-12-07: the named blocks of block_names.json (tools/build_1871_block_names.py), each on
 * the front of its face that stands at its place: the corner its entry names, its number's share of
 * the face, the photograph's place, or (a block only "between" the face's ends) any front about the
 * middle. A front takes one block; a named building's front keeps its own lettering. Writes fr.block;
 * returns how many are placed.
 */
export function matchBlocks(blocks, fronts) {
  const order = { corner: 0, number: 0, photograph: 0, between: 1 };
  let placed = 0;
  for (const b of [...blocks].sort((p, q) => (order[p.placed_by] ?? 1) - (order[q.placed_by] ?? 1))) {
    const slack = b.placed_by === 'between' ? 0.25 : 0.04;
    let best = null, bd = Infinity;
    for (const fr of fronts) {
      if (fr.face?.id !== b.face || fr.block || fr.r.wall?.building || fr.storeys < 2) continue;
      const d = b.along < fr.t0 ? fr.t0 - b.along : b.along > fr.t1 ? b.along - fr.t1 : 0;
      const tie = best && d === bd && Math.abs(b.along - fr.t) < Math.abs(b.along - best.t);
      if (d <= slack && (d < bd || tie)) { best = fr; bd = d; }
    }
    if (best) { best.block = b; placed++; }
  }
  return placed;
}

/** A board as long as its lettering wants, never longer than the front (the painters' boards ran
 * to the words, and the atlas holds no blank board). */
function fitBoard(full, hM, ls, pad = 0.6) {
  const total = ls.reduce((a, l) => a + l.size, 0);
  const want = Math.max(...ls.map(l => l.text.length * l.size / total)) * hM * 0.46 + pad;
  return Math.max(Math.min(full, 1.6), Math.min(full, want));
}

function planForms(fronts, tier, plans, census, adFirm = new Map()) {
  for (const fr of fronts) {
    const h0 = hash(String(fr.r.id));
    const pick = (n, salt) => (hash(`${fr.r.id}:${salt}`) % n);
    const name = fr.firm ? fr.firm.name.toUpperCase() : null;
    const trade = fr.firm ? tradeWords(fr.firm.trade) : fr.tradeOnly;
    if (!name && !trade) continue;
    if (fr.firm) census.firms++; else census.trades++;
    const face = FACE_KEYS[pick(FACE_KEYS.length, 'face')];
    const board = BOARDS[pick(BOARDS.length, 'board')];
    const signs = [];
    // A board is as long as its lettering wants, never longer than the front: the
    // painters' boards ran to the words, and the atlas holds no blank board.
    const fit = fitBoard;
    const add = (kind, wM, hM, spec) => signs.push({ kind, wM: ['fascia', 'band', 'frieze', 'valance', 'upper', 'block'].includes(kind) ? fit(wM, hM, spec.lines) : wM, hM, ...spec });
    const lines = name ? [{ text: name, face, size: 1 }, ...(trade ? [{ text: trade, face: 'trade', size: 0.5 }] : [])]
      : [{ text: trade, face, size: 1 }];
    const number = fr.firm ? fr.firm.numbers.join(' & ') : null;
    // The main sign.
    const forms = ['fascia', 'fascia', 'fascia', 'band', 'band'];
    if (fr.storeys >= 3 && fr.w >= 8) forms.push('frieze', 'frieze');
    if (fr.bays >= 3) forms.push('glassmain');
    let main = forms[h0 % forms.length];
    if (main === 'band' && fr.storeys < 2) main = 'fascia';
    // T-3843: on the light tier (the phone's) the stops' own fronts letter the name alone, and a
    // name board over the storefront runs deeper, down over the transom, so the lettering reads
    // at the phone's size: about twice the height it has in two lines on the shallow board.
    const big = !tier.secondaries && fr.focus;
    const mainLines = big ? [lines[0]] : lines, fasciaH = big ? FASCIA_BIG_M : 0.61;
    if (main === 'fascia') add('fascia', fr.w - 0.4, fasciaH, { lines: mainLines, board, number: big ? null : number, framed: true });
    else if (main === 'band') add('band', fr.w - 0.6, Math.min(0.85, fr.bandH), { lines: mainLines, board: BOARDS[(pick(BOARDS.length, 'band') + 3) % BOARDS.length], framed: true });
    else if (main === 'frieze') add('frieze', fr.w - 0.6, 0.46, { lines: [lines[0]], bare: BARE[pick(BARE.length, 'bare')] });
    else {
      add('fascia', fr.w - 0.4, fasciaH, { lines: [{ text: trade || name, face, size: 1 }], board, framed: true });
      if (name) add('glass', Math.min(fr.bw - 0.5, 3.2), 0.5, { lines: [{ text: name, face: 'roman', size: 1 }], bare: BARE[0], arch: true });
    }
    if (tier.secondaries) {
      const s = h0 >>> 8;
      if (main !== 'frieze' && fr.storeys >= 2 && s % 10 < 3) {
        add('hanging', 1.15, 0.62, { lines: [{ text: (fr.firm && trade && trade.length < 22 ? trade : (name ?? trade)), face: FACE_KEYS[(pick(5, 'hang') + 2) % 5], size: 1 }],
          board: BOARDS[(pick(BOARDS.length, 'hang') + 5) % BOARDS.length], framed: true, at: (s >>> 4) % 2 });
      }
      if (fr.bays >= 3 && trade && s % 7 < 2) {
        add('pier', 0.28, 1.5, { lines: [{ text: trade.split(/[,&]/)[0].trim().slice(0, 16), face: 'condensed', size: 1 }],
          board: BOARDS[(pick(BOARDS.length, 'pier') + 1) % BOARDS.length], vertical: true, framed: true });
      }
      if (main !== 'glassmain' && name && fr.bays >= 2 && s % 5 < 2) {
        add('glass', Math.min(fr.bw - 0.5, 3), 0.42, { lines: [{ text: name.length > 22 ? trade : name, face: 'roman', size: 1 }], bare: BARE[0], arch: s % 2 === 0 });
      }
      if (fr.awning && s % 3 === 0) {
        add('valance', fr.w - 0.4, 0.22, { lines: [{ text: name ?? trade, face: 'condensed', size: 1 }], bare: BARE[(pick(4, 'val') % 2) + 1] });
      }
    }
    if (fr.upper && fr.storeys >= 3) {
      add('upper', Math.min(fr.w - 0.8, 9), Math.min(0.7, fr.upperH), { lines: [{ text: fr.upper.name.toUpperCase(), face: FACE_KEYS[(pick(5, 'up') + 1) % 5], size: 1 },
        ...(fr.upper.trade ? [{ text: tradeWords(fr.upper.trade), face: 'trade', size: 0.55 }] : [])],
        board: BOARDS[[4, 5, 6, 0][pick(4, 'upb')]], framed: true });
      census.upstairs++;
    }
    // Kevin 2026-12-07: a named block's name painted across its front between the first and second
    // upper storeys, as SPEED'S BLOCK in the photograph of Dearborn Street (in the upstairs office's
    // place); on a front of two storeys, along its cornice frieze.
    if (fr.block) {
      const text = fr.block.lettering;
      const bare = /brick/i.test(String(fr.r.t?.material ?? '')) ? BARE[1] : BARE[2];
      if (fr.storeys >= 3 && fr.upperH > 0.3) {
        for (let i = signs.length - 1; i >= 0; i--) if (signs[i].kind === 'upper') signs.splice(i, 1);
        add('block', Math.min(fr.w - 0.6, 14), Math.min(0.95, fr.upperH + 0.2), { lines: [{ text, face: 'roman', size: 1 }], bare, landmark: true });
      } else {
        for (let i = signs.length - 1; i >= 0; i--) if (signs[i].kind === 'frieze') signs.splice(i, 1);
        add('frieze', fr.w - 0.6, 0.46, { lines: [{ text, face: 'roman', size: 1 }], bare, landmark: true });
      }
    }
    // T-3804: a named building's own name along its cornice frieze, once on each street it
    // fronts (street_walls.json `lettering`), in place of a firm's frieze lettering.
    const bld = fr.r.wall?.building;
    if (bld?.lettering && fr.storeys >= 2 && (fr.r.id === bld.rows?.[0] || String(fr.r.id).endsWith('_wing'))) {
      for (let i = signs.length - 1; i >= 0; i--) if (signs[i].kind === 'frieze') signs.splice(i, 1);
      add('frieze', fr.w - 0.6, 0.46, { lines: [{ text: bld.lettering, face: 'roman', size: 1 }], bare: BARE[0], landmark:true });
    }
    // T-3870: the front's party-wall advertisement, its firm chosen above.
    const firm = adFirm.get(fr);
    if (firm) {
      const where = `${firm.numbers.join(' & ')} ${String(fr.face.street ?? '').toUpperCase()}`.trim();
      signs.push({ kind: 'wall', wM: fr.wallAd.wM, hM: fr.wallAd.hM, firm: firm.id, board: WALLS[pick(WALLS.length, 'wall')], wall: true,
        lines: [{ text: firm.name.toUpperCase(), face: ['egyptian', 'roman', 'fat', 'condensed'][pick(4, 'wallface')], size: 1 },
          ...(firm.trade ? [{ text: tradeWords(firm.trade), face: 'trade', size: 0.62 }] : []), { text: where, face: 'roman', size: 0.42 }] });
      census.wallAds++;
    }
    census.signs += signs.length;
    plans.set(fr.r.id, { firm: fr.firm ?? null, upper: fr.upper ?? null, advertiser: firm ?? null, trade, face: fr.face?.id ?? null, signs, focus: fr.focus, near: fr.near ?? null });
  }
  return { plans, census };
}

// ---------------------------------------------------------------------------
// Painting.

function fontOf(f, px) { return `${f.style ?? 'normal'} ${f.weight} ${Math.max(4, Math.round(px))}px ${f.family}`; }

function textWidth(ctx, f, px, text) {
  ctx.font = fontOf(f, px);
  return ctx.measureText(text).width * f.scaleX + Math.max(0, text.length - 1) * f.track * px;
}

function giltGradient(ctx, y0, y1) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#f6e3a0'); g.addColorStop(0.35, '#d9ac4c'); g.addColorStop(0.55, '#a8761f');
  g.addColorStop(0.8, '#e2b95a'); g.addColorStop(1, '#8a5e18');
  return g;
}

function drawLine(ctx, f, px, text, cx, base, maxW, letter, shade, inline) {
  let size = px;
  let w = textWidth(ctx, f, size, text);
  if (w > maxW) { size *= maxW / w; w = maxW; }
  ctx.font = fontOf(f, size);
  ctx.textBaseline = 'alphabetic';
  const sx = Math.min(f.scaleX, f.scaleX * (maxW / Math.max(1, w)));
  const draw = (dx, dy, fill) => {
    ctx.save();
    ctx.translate(cx - w / 2 + dx, base + dy);
    ctx.scale(sx, 1);
    ctx.fillStyle = fill;
    let x = 0;
    for (const ch of text) {
      ctx.fillText(ch, x, 0);
      x += (ctx.measureText(ch).width + f.track * size / f.scaleX);
    }
    ctx.restore();
  };
  if (shade) draw(size * 0.06, size * 0.05, shade);
  draw(0, 0, letter === 'gilt' ? giltGradient(ctx, base - size * 0.8, base) : letter);
  if (inline) {
    // The Tuscan's inline: a thin light stroke through the letters' middle.
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = letter === 'gilt' ? 'rgba(255,248,220,.75)' : 'rgba(255,255,255,.55)';
    ctx.fillRect(cx - w / 2, base - size * 0.42, w, Math.max(1, size * 0.07));
    ctx.restore();
  }
}

/** T-3870: a sign painted on brick, after the lettering: the paint thinned and flaked off
 * the wall in a few years' weather (holes the brick shows through, by the sign material's
 * alpha test), streaked down by rain, the mortar courses reading through the ground. */
function weatherWall(ctx, s, x, y, w, h) {
  let seed = hash(`${s.firm}:${w}x${h}`);
  const R = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const course = Math.max(2, h / (s.hM / 0.075)); // a brick course is 75 mm
  ctx.save();
  ctx.globalAlpha = 0.16; ctx.fillStyle = '#5b4434';
  for (let yy = y + course * R(); yy < y + h; yy += course * 4) ctx.fillRect(x, yy, w, Math.max(1, course * 0.18));
  ctx.globalAlpha = 0.14; ctx.fillStyle = '#3d3029';
  for (let k = 0; k < Math.round(w / 9); k++) { const sx = x + R() * w; ctx.fillRect(sx, y + R() * h * 0.3, Math.max(1, w * 0.004), h * (0.3 + R() * 0.7)); }
  // flaked off: cut through to the brick (alpha below the material's test)
  ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1;
  const flakes = Math.round(w * h / 260);
  for (let k = 0; k < flakes; k++) {
    const edge = R() < 0.55, fx = x + R() * w, fy = edge ? (R() < 0.5 ? y + R() * h * 0.12 : y + h - R() * h * 0.12) : y + R() * h;
    const r = (edge ? 0.6 + R() * 2.2 : 0.4 + R() * 1.2) * Math.max(1, course * 0.6);
    ctx.beginPath(); ctx.ellipse(fx, fy, r * (1 + R()), r, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function paintSign(ctx, s, x, y, w, h) {
  if (s.wall) {
    // the ground stops short of a ragged edge; the lettering wants the whole board
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = s.board.ground; ctx.fillRect(x, y, w, h);
    ctx.restore();
    paintSign(ctx, { ...s, wall: false, board: { ...s.board, ground: 'transparent' }, framed: false }, x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    weatherWall(ctx, s, x, y, w, h);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const bare = !!s.bare;
  const letter = bare ? s.bare.letter : s.board.letter;
  const shade = bare ? s.bare.shade : s.board.shade;
  if (!bare) {
    ctx.fillStyle = s.board.ground; ctx.fillRect(x, y, w, h);
    if (s.framed) {
      const m = Math.max(1, Math.min(w, h) * 0.07);
      ctx.strokeStyle = letter === 'gilt' ? '#b88a2e' : shade ?? letter;
      ctx.globalAlpha = 0.75; ctx.lineWidth = Math.max(1, m * 0.35);
      ctx.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m);
      ctx.globalAlpha = 1;
    }
  }
  const pad = Math.min(w, h) * (bare ? 0.05 : 0.16);
  if (s.vertical) {
    // A pier board: the trade reads up the board.
    ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-Math.PI / 2);
    const L = s.lines[0], f = FACES[L.face] ?? FACES.condensed;
    drawLine(ctx, f, w * 0.72, L.text, 0, w * 0.27, h - pad * 2, letter, shade, f.inline);
    ctx.restore();
    return;
  }
  const total = s.lines.reduce((a, l) => a + l.size, 0);
  const innerH = h - pad * 2;
  let yy = y + pad;
  for (const L of s.lines) {
    const f = L.face === 'trade' ? (s.lines[0].face === 'roman' ? ITALIC_FACE : TRADE_FACE) : FACES[L.face] ?? FACES.roman;
    const lh = innerH * L.size / total;
    const px = lh * (f === FACES.condensed ? 0.95 : 0.82);
    const base = yy + lh * 0.5 + px * 0.36;
    if (s.arch && L === s.lines[0]) {
      // Gilt letters set on an arc across the glass.
      let tw = textWidth(ctx, f, px, L.text);
      const size = px * Math.min(1, (w - pad * 2) / tw);
      tw = textWidth(ctx, f, size, L.text);
      const R = tw * 1.2;
      ctx.font = fontOf(f, size);
      let arc = -tw / 2;
      for (const ch of L.text) {
        const cw = ctx.measureText(ch).width * f.scaleX + f.track * size;
        ctx.save();
        ctx.translate(x + w / 2, base + R - size * 0.15);
        ctx.rotate((arc + cw / 2) / R);
        ctx.translate(0, -R);
        ctx.scale(f.scaleX, 1);
        if (shade) { ctx.fillStyle = shade; ctx.fillText(ch, -cw / 2 / f.scaleX + size * 0.05, size * 0.04); }
        ctx.fillStyle = letter === 'gilt' ? giltGradient(ctx, -size * 0.8, 0) : letter;
        ctx.fillText(ch, -cw / 2 / f.scaleX, 0);
        ctx.restore();
        arc += cw;
      }
    } else {
      drawLine(ctx, f, px, L.text, x + w / 2, base, w - pad * 2 - (s.number ? h * 1.1 : 0), letter, shade, f.inline);
    }
    yy += lh;
  }
  if (s.number) {
    // The street number at each end of the board, as the Lake Street boards carry it.
    const f = FACES.roman, px = h * 0.3;
    for (const cx of [x + h * 0.55, x + w - h * 0.55]) drawLine(ctx, f, px, s.number, cx, y + h * 0.62, h * 0.95, letter, null, false);
  }
  ctx.restore();
}

/**
 * Pack and paint every planned sign. Cells are packed in turn so a cell's signs share
 * a page (one draw a cell); the density is scaled down until all fit the tier.
 * Writes each sign's `uv` [u0, vTop, u1, vBottom] and `page`.
 */
export async function paintSigns(plans, cellOf, detail, problems = []) {
  const tier = TIER[detail] ?? TIER.full;
  await loadFonts(problems);
  const cells = new Map();
  for (const [rowId, plan] of plans) {
    const key = cellOf(rowId);
    if (!cells.has(key)) cells.set(key, []);
    for (const s of plan.signs) cells.get(key).push({ s, focus: plan.focus, near: plan.near });
  }
  const order = [...cells.keys()].sort();
  let density = tier.density;
  let placed;
  for (let tries = 0; tries < 12; tries++) {
    placed = pack(order, cells, tier, density);
    if (placed) break;
    density *= 0.86;
  }
  if (!placed) { problems.push('1871 shop signs: the signs did not fit the atlas'); return { pages: [], density: 0 }; }
  const pages = [];
  for (let p = 0; p < placed.pages; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = tier.w; canvas.height = tier.h;
    pages.push(canvas);
  }
  const ctxs = pages.map(c => c.getContext('2d'));
  for (const it of placed.items) {
    paintSign(ctxs[it.page], it.s, it.x, it.y, it.w, it.h);
    // Inset half a texel so mips never bleed a neighbour in.
    it.s.page = it.page;
    it.s.uv = [(it.x + 0.5) / tier.w, 1 - (it.y + 0.5) / tier.h, (it.x + it.w - 0.5) / tier.w, 1 - (it.y + it.h - 0.5) / tier.h];
  }
  const textures = pages.map(canvas => {
    const t = paintedOnce(new THREE.CanvasTexture(canvas));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  });
  return { textures, density: Math.round(density), pages: pages.length, bytes: pages.length * tier.w * tier.h * 4 * 4 / 3 };
}

function pack(order, cells, tier, density) {
  const items = [];
  let page = 0, x = 0, y = 0, row = 0;
  const gap = 4;
  for (const key of order) {
    const list = cells.get(key).map(({ s, focus, near }) => {
      // The stops themselves get the sharpest lettering. T-3843: the light tier's one page is
      // spent by distance from the stop's line: the fronts a phone can read (within 30 m) at
      // over twice the texels of those past 60 m, which it cannot read at any density.
      const share = !tier.secondaries && Number.isFinite(near) ? (near < 30 ? 2.2 : near < 60 ? 1 : 0.3) : focus ? 1.25 : 0.7;
      // T-3870: a wall's letters are a metre high, read from across the street: a third the texels
      const d = density * share * (s.kind === 'pier' || s.kind === 'hanging' ? 0.9 : s.kind === 'wall' ? (tier.secondaries ? 0.2 : 0.16) : 1);
      const w = Math.max(8, Math.round(s.wM * d)), h = Math.max(6, Math.round(s.hM * d));
      return { s, w: Math.min(w, tier.w - gap), h };
    }).sort((a, b) => b.h - a.h);
    const area = list.reduce((a, it) => a + (it.w + gap) * (it.h + gap), 0);
    // A cell starts a fresh page when it plainly will not fit what is left of this one.
    const left = (tier.h - y - row) * tier.w + (tier.w - x) * row;
    if (area > left && (x > 0 || y > 0) && area < tier.w * tier.h * 0.9) { page++; x = 0; y = 0; row = 0; }
    for (const it of list) {
      if (x + it.w > tier.w) { x = 0; y += row + gap; row = 0; }
      if (y + it.h > tier.h) { page++; x = 0; y = 0; row = 0; }
      if (page >= tier.pages) return null;
      items.push({ ...it, page, x, y });
      x += it.w + gap; row = Math.max(row, it.h);
    }
  }
  return { items, pages: page + 1 };
}

// ---------------------------------------------------------------------------
// T-3885: the city's own signs, outside the rings.
//
// The owner, 2026-11-29, against Davis's and Ruger's bird's-eye views: the business district's
// fronts outside the stops' rings carried no sign, so the directory's firms were lettered only
// round the nine stops. Each downtown shop front outside the rings now carries one flat name
// board over its storefront: the firm whose number falls on it (matched with the rings' fronts
// in one pass, matchFronts), else a trade of its street. One line, one atlas page at a modest
// density, one draw a cell: lettering a passer-by sees from the street, not the stops' detail.

/** The far boards' one page and texel density by tier (the packer lowers the density to fit). */
// T-4025: Full and Balanced letter the shop streets beyond the business district too (Clark and
// State north of the river, the river streets, the West Side's), so their page is twice as wide.
const FAR_TIER = {
  full: { pages: 1, w: 4096, h: 2048, density: 72, secondaries: true },
  balanced: { pages: 1, w: 4096, h: 2048, density: 56, secondaries: true },
  light: { pages: 1, w: 2048, h: 1024, density: 44, secondaries: true },
};
/** T-4025: the districts whose shop fronts carry far boards, by tier (the phone keeps downtown's). */
export const FAR_DISTRICTS = {
  full: ['central_business', 'mixed_neighborhood', 'river_industry'],
  balanced: ['central_business', 'mixed_neighborhood', 'river_industry'],
  light: ['central_business'],
};
/** T-4025: the canvas awnings let down over the far shop fronts' walks, painted into the far page's
 * last rows: plain duck and striped ticking, as Carbutt's Lake and Clark Street views show them
 * (colours reconstructed, L-1871-city-weathering-4025). Each [ground, stripe or null]. */
const AWNINGS = [['#d9cfb4', null], ['#c9bc98', null], ['#ece6d6', '#8c2b22'], ['#ece6d6', '#2c3f5c'],
  ['#e3dcc8', '#3d5a3a'], ['#c7b58f', '#6b4a2e']];
const AWNING_STRIP = 64;
/** The board's depth and where it hangs: as the rings' fascia, from just under the storefront's head. */
export const FAR_FASCIA_M = 0.61;
/** How far a cell's boards are drawn from the eye, and the cell side, metres. */
export const FAR_SHOW_M = { full: 520, balanced: 400, light: 260 };
export const FAR_CELL_M = 250;

/** One name board a front: { plans: Map(rowId -> plan), census }. */
export function planFasciae(fronts) {
  const plans = new Map();
  const census = { fronts: fronts.length, firms: 0, trades: 0, signs: 0 };
  for (const fr of fronts) {
    const text = fr.firm ? fr.firm.name.toUpperCase() : fr.tradeOnly;
    if (!text) continue;
    const pick = (n, salt) => (hash(`${fr.r.id}:${salt}`) % n);
    const lines = [{ text, face: FACE_KEYS[pick(FACE_KEYS.length, 'face')], size: 1 }];
    const sign = { kind: 'fascia', wM: fitBoard(fr.w - 0.4, FAR_FASCIA_M, lines), hM: FAR_FASCIA_M, lines,
      board: BOARDS[pick(BOARDS.length, 'board')], framed: true };
    if (fr.firm) census.firms++; else census.trades++;
    census.signs++;
    const signs = [sign];
    // T-4025: a tall front's bare party wall carries its own advertisement (farWallAds), as the
    // rings' do: the firm and its trade where the directory places one here, else the trade alone
    if (fr.wallAd) {
      const trade = fr.firm ? tradeWords(fr.firm.trade) : fr.tradeOnly;
      signs.push({ kind: 'wall', wM: fr.wallAd.wM, hM: fr.wallAd.hM, board: WALLS[pick(WALLS.length, 'wall')], wall: true, ad: fr.wallAd,
        lines: fr.firm ? [{ text: fr.firm.name.toUpperCase(), face: ['egyptian', 'roman', 'fat', 'condensed'][pick(4, 'wallface')], size: 1 },
          ...(trade ? [{ text: trade, face: 'trade', size: 0.62 }] : [])]
          : [{ text: trade, face: ['egyptian', 'roman', 'fat', 'condensed'][pick(4, 'wallface')], size: 1 }] });
      census.wallAds = (census.wallAds ?? 0) + 1;
    }
    plans.set(fr.r.id, { firm: fr.firm ?? null, upper: null, trade: fr.firm ? tradeWords(fr.firm.trade) : fr.tradeOnly,
      face: fr.face?.id ?? null, signs, focus: false, near: null, far: true });
  }
  return { plans, census };
}

/** Paint the far boards into one page; writes each sign's `uv` and `page`. */
export async function paintFasciae(plans, cellOf, detail, problems = []) {
  const tier = FAR_TIER[detail] ?? FAR_TIER.full;
  await loadFonts(problems);
  const cells = new Map();
  for (const [rowId, plan] of plans) {
    const key = cellOf(rowId);
    if (!cells.has(key)) cells.set(key, []);
    for (const s of plan.signs) cells.get(key).push({ s, focus: false, near: null });
  }
  const order = [...cells.keys()].sort();
  let density = tier.density, placed = null;
  // T-4025: the awnings' swatches take the page's last rows
  const packTier = { ...tier, h: tier.h - AWNING_STRIP };
  for (let tries = 0; tries < 14 && !placed; tries++) {
    placed = pack(order, cells, packTier, density);
    if (!placed) density *= 0.88;
  }
  if (!placed) { problems.push('1871 far signs: the boards did not fit the atlas'); return { textures: [], pages: 0, density: 0, bytes: 0 }; }
  const canvas = document.createElement('canvas');
  canvas.width = tier.w; canvas.height = tier.h;
  const ctx = canvas.getContext('2d');
  const awnings = [];
  AWNINGS.forEach(([ground, stripe], k) => {
    const x = 4 + k * 132, y = tier.h - AWNING_STRIP + 4, w = 124, h = AWNING_STRIP - 8;
    ctx.fillStyle = ground; ctx.fillRect(x, y, w, h);
    if (stripe) { ctx.fillStyle = stripe; for (let q = 0; q < w; q += 20) ctx.fillRect(x + q, y, 10, h); }
    // a season's weather on the duck: darker toward the valance, faint stains
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(40,30,20,0)'); g.addColorStop(1, 'rgba(40,30,20,0.22)');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    awnings.push([(x + 2) / tier.w, 1 - (y + 2) / tier.h, (x + w - 2) / tier.w, 1 - (y + h - 2) / tier.h]);
  });
  let n = 0;
  for (const it of placed.items) {
    paintSign(ctx, it.s, it.x, it.y, it.w, it.h);
    it.s.page = 0;
    it.s.uv = [(it.x + 0.5) / tier.w, 1 - (it.y + 0.5) / tier.h, (it.x + it.w - 0.5) / tier.w, 1 - (it.y + it.h - 0.5) / tier.h];
    // Give the page back to the frame now and then: a phone paints a thousand and more boards.
    if (++n % 250 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  const t = paintedOnce(new THREE.CanvasTexture(canvas));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return { textures: [t], pages: 1, density: Math.round(density), bytes: tier.w * tier.h * 4 * 4 / 3, awnings };
}

/**
 * The far boards as one mesh a cell, each board a quad just proud of its stand-in's front, its
 * foot just under the storefront's head. `frames` are farShopFrames' (city-fronts.js).
 * Returns { cells: [{ e, n, mesh }], meshes, setBurnt(test) }.
 */
export function buildFasciae(frames, plans, material, awnings = null) {
  const byCell = new Map();
  for (const fr of frames) {
    const plan = plans.get(fr.r.id);
    const s = plan?.signs?.[0];
    if (!s?.uv) continue;
    if (!byCell.has(fr.cell)) byCell.set(fr.cell, []);
    byCell.get(fr.cell).push({ fr, s });
  }
  const cells = [], meshes = [];
  for (const [key, list] of byCell) {
    // T-4025: a board is one quad; a shop's awning two more (its slope and its valance), after the boards
    const shades = awnings?.length ? list.filter(({ fr }) => fr.awning) : [];
    const ads = list.map(({ fr }) => ({ fr, s: plans.get(fr.r.id)?.signs?.find(x => x.kind === 'wall' && x.uv) })).filter(x => x.s);
    const quads = list.length + shades.length * 2 + ads.length;
    const p = new Float32Array(quads * 12), nrm = new Float32Array(quads * 12);
    const uv = new Float32Array(quads * 8), idx = [];
    const boards = [], shadeRanges = [];
    let ce = 0, cn = 0;
    list.forEach(({ fr, s }, i) => {
      const r = fr.r, c = r.cos, sn = r.sin, w = r.w, d = r.d;
      // The front frame (city-fronts.js buildFronts): a runs left to right as the street sees
      // the front, o out of the stand-in's face.
      const oe = r.e + c * w / 2 - sn * d / 2, on = r.n + sn * w / 2 + c * d / 2;
      const A = [-c, -sn], N = [-sn, c];
      const P = (a, y, o) => [oe + A[0] * a + N[0] * o, r.base + y, -(on + A[1] * a + N[1] * o)];
      const wM = Math.min(s.wM, w - 0.4), a0 = w / 2 - wM / 2, a1 = w / 2 + wM / 2;
      // T-3947-fronts: the kit's storefront now carries its own cornice (0.28 m out, to the
      // ground storey's top), so the board hangs on the wall just above it, under the first
      // floor's sills, where the detail fronts hang their band boards.
      const y0 = fr.gf + 0.06, y1 = y0 + s.hM, o = 0.1;
      const pts = [P(a0, y0, o), P(a1, y0, o), P(a1, y1, o), P(a0, y1, o)];
      const uvs = [[s.uv[0], s.uv[3]], [s.uv[2], s.uv[3]], [s.uv[2], s.uv[1]], [s.uv[0], s.uv[1]]];
      pts.forEach((q, k) => {
        p.set(q, (i * 4 + k) * 3);
        nrm.set([N[0], 0, -N[1]], (i * 4 + k) * 3);
        uv.set(uvs[k], (i * 4 + k) * 2);
      });
      // Wind the quad to face out of the front.
      const ux = pts[1][0] - pts[0][0], uz = pts[1][2] - pts[0][2], vx = pts[2][0] - pts[0][0], vy = pts[2][1] - pts[0][1], vz = pts[2][2] - pts[0][2];
      const nx = 0 * vz - uz * vy, nz = ux * vy - 0 * vx;
      const b = i * 4;
      if (nx * N[0] + nz * -N[1] >= 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      boards.push({ e: fr.centre[0], n: fr.centre[1], row:r, kind:'fascia', v0: i * 4, v1:i * 4 + 3, burnt: false });
      ce += fr.centre[0]; cn += fr.centre[1];
    });
    // T-4025: the awning: canvas from just under the storefront's head, its width the storefront's
    // less the piers; let down deep and steep with a deep valance, to the rings' fronts' own form
    // (city-fronts.js awningForm, Kevin's photograph of Dearborn Street north from Madison, 2026-12-07).
    shades.forEach(({ fr }, k) => {
      const r = fr.r, c = r.cos, sn = r.sin, w = r.w, d = r.d;
      const oe = r.e + c * w / 2 - sn * d / 2, on = r.n + sn * w / 2 + c * d / 2;
      const A = [-c, -sn], N = [-sn, c];
      const P = (a, y, o) => [oe + A[0] * a + N[0] * o, r.base + y, -(on + A[1] * a + N[1] * o)];
      const h0 = hash(`${r.id}:awning`), f = awningForm(fr.gf, h0, fr.kerbM);
      // plain duck on three in four, as the photograph's; ticking on the rest
      const sw = h0 % 4 ? awnings[(h0 >>> 4) % 2] : awnings[2 + (h0 >>> 4) % (awnings.length - 2)];
      // one shop's awning over two of the front's bays (Kevin, 2026-12-07: not the whole front's width)
      const bays = Math.max(1, fr.bays ?? 1), bw = w / bays, k0 = bays > 2 ? (h0 >>> 3) % (bays - 1) : 0;
      const a0 = Math.max(0.35, k0 * bw + (k0 ? 0.3 : 0)), a1 = Math.min(w - 0.35, (k0 + 2) * bw - (k0 + 2 < bays ? 0.3 : 0));
      const top = f.top, oIn = 0.3, out = f.out, low = f.low;
      const slope = [P(a0, top, oIn), P(a1, top, oIn), P(a1, low, out), P(a0, low, out)];
      const valance = [P(a0, low - f.valance, out), P(a1, low - f.valance, out), P(a1, low, out), P(a0, low, out)];
      const rise = top - low, run = out - oIn, L = Math.hypot(rise, run);
      const slopeN = [N[0] * rise / L, run / L, -N[1] * rise / L];
      [[slope, slopeN], [valance, [N[0], 0, -N[1]]]].forEach(([pts, nv], q) => {
        const j = list.length + k * 2 + q;
        // one swatch across the width (its stripes run down the slope); the swatch is the atlas's, it does not repeat
        const uvs = [[sw[0], sw[3]], [sw[2], sw[3]], [sw[2], sw[1]], [sw[0], sw[1]]];
        pts.forEach((pt, m) => { p.set(pt, (j * 4 + m) * 3); nrm.set(nv, (j * 4 + m) * 3); uv.set(uvs[m], (j * 4 + m) * 2); });
        const b = j * 4;
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
      });
      shadeRanges.push({ e: fr.centre[0], n: fr.centre[1], row: r, kind: 'awning', v0: (list.length + k * 2) * 4, v1: (list.length + k * 2) * 4 + 7, burnt: false });
    });
    // T-4025: the party walls' advertisements, a hand's breadth off the side wall, high above the neighbour
    ads.forEach(({ fr, s }, k) => {
      const r = fr.r, c = r.cos, sn = r.sin, ad = s.ad, j = list.length + shades.length * 2 + k;
      const x = ad.sx * (r.w / 2 + 0.03), side = [ad.sx * c, ad.sx * sn];
      const at = (along, y) => { const z = -r.d / 2 + along; return [r.e + c * x + sn * z, r.base + y, -(r.n + sn * x - c * z)]; };
      // seen from outside the side wall, `along` runs front to back on the +x side and back to front on the -x side
      const a0 = ad.ac - ad.wM / 2, a1 = ad.ac + ad.wM / 2, y0 = ad.top - ad.hM, y1 = ad.top;
      const [L, R] = ad.sx > 0 ? [a1, a0] : [a0, a1];
      const pts = [at(L, y0), at(R, y0), at(R, y1), at(L, y1)];
      const uvs = [[s.uv[0], s.uv[3]], [s.uv[2], s.uv[3]], [s.uv[2], s.uv[1]], [s.uv[0], s.uv[1]]];
      pts.forEach((pt, m) => { p.set(pt, (j * 4 + m) * 3); nrm.set([side[0], 0, -side[1]], (j * 4 + m) * 3); uv.set(uvs[m], (j * 4 + m) * 2); });
      const b = j * 4;
      const ux = pts[1][0] - pts[0][0], uz = pts[1][2] - pts[0][2], vy = pts[2][1] - pts[0][1];
      // the quad's facing (u x v) against the side's outward normal
      if ((-uz * vy) * side[0] + (ux * vy) * -side[1] >= 0) idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      else idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      boards.push({ e: fr.centre[0], n: fr.centre[1], row: r, kind: 'wall', v0: b, v1: b + 3, burnt: false });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('_confidence', new THREE.BufferAttribute(new Float32Array(quads * 4).fill(1), 1));
    g.setIndex(idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.name = `context:1871:far-signs:${key}`;
    mesh.receiveShadow = true; mesh.castShadow = false;
    mesh.userData = { layer: 'signs', confidence: 'reconstructed', triangles: idx.length / 3, boards: list.length, awnings: shades.length, signRanges:boards };
    meshes.push(mesh);
    cells.push({ key, e: ce / list.length, n: cn / list.length, mesh, boards, shades: shadeRanges, rest: p.slice() });
  }
  /** T-3885: a board the fire has been through is gone (`test(e, n)`; null: every board up). */
  const setBurnt = (test) => {
    let gone = 0;
    for (const cell of cells) {
      const pos = cell.mesh.geometry.attributes.position;
      let changed = false;
      for (const b of [...cell.boards, ...cell.shades]) {
        const now = !!(test && test(b.e, b.n));
        if (now && b.kind !== 'awning') gone++;
        if (now === b.burnt) continue;
        b.burnt = now; changed = true;
        for (let k = 0; k <= b.v1 - b.v0; k++) {
          const from = now ? b.v0 * 3 : (b.v0 + k) * 3;
          pos.array[(b.v0 + k) * 3] = cell.rest[from];
          pos.array[(b.v0 + k) * 3 + 1] = cell.rest[from + 1];
          pos.array[(b.v0 + k) * 3 + 2] = cell.rest[from + 2];
        }
      }
      if (changed) pos.needsUpdate = true;
    }
    return gone;
  };
  return { cells, meshes, setBurnt };
}
