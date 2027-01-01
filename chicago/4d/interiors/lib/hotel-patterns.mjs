// T-4088. The proposed Sherman reception halls had marble tiles (Chicago Tribune,
// April 30, 1860). The first Palmer's drawing rooms had fitted carpets (Steuben
// Republican, October 12, 1870). The repeats, colours, panelling, dining floors
// and use of those materials in other hotels are reconstructions.
// Four feet square on the same metre UVs as the underlying scans (batched.mjs).
// T-4529: drawn at 256 texels a repeat (4.8 mm each): at 128 a carpet's outline
// was two texels wide and crawled in steps at walking distance.
import { servicePrint } from './tremont-service.mjs';
import { GUEST_PAPERS, guestScheme } from './hotel-guest-floor.mjs';

export const HOTEL_PATTERN = { plain: 0, marble: 1, panel: 2, paper: 3, carpet: 4, parquet: 5,
  // T-4089: the guest chambers' papers, the house's print on other grounds (GUEST_PAPERS 1..3)
  paper_sage: 6, paper_rose: 7, paper_grey: 8, linen: 9, china: 10 };
export const TREMONT_PATTERN = { ...HOTEL_PATTERN, shellfish: 11, counter: 12 };
// T-4895. The bank has no guest chambers. Use one of their paper slots for
// the uncut marble of its counter, keeping the bank's existing array size.
export const BANK_PATTERN = { plain: HOTEL_PATTERN.plain, marble: HOTEL_PATTERN.marble, counter: HOTEL_PATTERN.paper_grey };
const GUEST_PAPER = [HOTEL_PATTERN.paper, HOTEL_PATTERN.paper_sage, HOTEL_PATTERN.paper_rose, HOTEL_PATTERN.paper_grey];
const P = HOTEL_PATTERN;
const schemes = {
  palmer_house_1871:  { ground: [105, 8, 21], ink: [123, 49, 31], tile: [28, 43, 37], cuts: 4, petals: 8, lozenge: true },
  sherman_house_1871: { ground: [8, 44, 74], ink: [32, 75, 88], tile: [24, 29, 41], cuts: 2, petals: 6 },
  tremont_house_1871: { ground: [8, 59, 43], ink: [41, 78, 46], tile: [60, 40, 36], cuts: 4, petals: 4 },
  // T-4091: the First National Bank's banking room had a marble floor (Chicago Tribune, 18 August
  // 1868; its basement offices' were white and black tile). The black squares are reconstructed.
  first_national_bank_1871: { ground: [60, 52, 40], ink: [90, 70, 44], tile: [40, 30, 20], cuts: 2, petals: 4 },
};

// A guest chamber's window: the blind half down behind drapes hung in over the glass (T-4089).
const CHAMBER_WINDOWS = { blind: [0.15, 0.35], curtains: true, drapes: 0.2, drape_tint: [128, 44, 46] };

export function hotelFinish(room) {
  const wall = { panel: P.panel, wall: P.paper };
  // T-4089: the guest floors keep the house's paper and dado. Chambers are carpeted wall to wall;
  // corridors and stair halls stay boarded under a runner.
  // A chamber's drapes and its paper's ground go by its number (hotel-guest-floor.mjs guestScheme).
  if (room.id?.startsWith('guest_')) {
    if (room.kind !== 'chamber') return wall;
    const scheme = guestScheme(room.id);
    return { ...wall, wall: GUEST_PAPER[scheme?.paper ?? 0], floor: P.carpet, floorClass: 'textile',
      windows: scheme ? { ...CHAMBER_WINDOWS, drape_tint: scheme.drape } : CHAMBER_WINDOWS };
  }
  switch (room.kind) {
    case 'hotel_hall':
    case 'hotel_lobby':
      // The kit has no marble. Use its pale mineral ground and add veins and joints.
      return { ...wall, floor: P.marble, floorClass: 'lime_plaster' };
    case 'banking_room': return { floor: P.marble, floorClass: 'lime_plaster' };
    case 'hotel_parlor': return { ...wall, floor: P.carpet, floorClass: 'textile' };
    case 'hotel_dining': return { ...wall, floor: P.parquet, floorClass: 'pine_boards' };
    default: return null;
  }
}

// The Tribune (July 8, 1861) gives marble for the Sherman's entrance flights
// and oak for the upper stairs. The other hotels' wood and all colours are
// estimates. Darker risers and a light worn lip separate steps in a dim hall.
// These are linear RGB multipliers on the same scans as the public floors.
export function hotelStairFinish(building, level) {
  if (building === 'sherman_house_1871' && level === 0) {
    return { cls: 'lime_plaster', riser: [122, 117, 114], tread: [217, 212, 199], lip: [255, 249, 228] };
  }
  return { cls: 'pine_boards', riser: [57, 54, 60], tread: [162, 156, 155], lip: [255, 244, 219] };
}

const tau = 2 * Math.PI;
const frac = x => x - Math.floor(x);
const seam = x => 0.5 - Math.abs(frac(x) - 0.5);
const band = (x, w) => Math.max(0, 1 - Math.abs(x) / w);
const white = [255, 255, 255], ivory = [244, 222, 181], ochre = [222, 131, 42];

// One array for the building, generated on entry. A plain white layer leaves
// the unpatterned parts of a shared material (e.g. ceilings, curtains) alone.
export function hotelPatterns(building, plan) {
  if (!Object.hasOwn(schemes, building)) return null;
  const { ground, ink, tile, cuts, petals, lozenge } = schemes[building];
  // The bank shares the marble but has no tables to lay.
  const dining = building !== 'first_national_bank_1871';
  const oysterBar = building === 'tremont_house_1871';
  const counter = !dining ? BANK_PATTERN.counter : oysterBar ? TREMONT_PATTERN.counter : null;
  const size = 256, depth = dining ? Object.keys(oysterBar ? TREMONT_PATTERN : P).length : P.linen;
  const data = new Uint8ClampedArray(size * size * depth * 4);
  let seed = 4088;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i + 0.5) / size, v = (j + 0.5) / size;
    const put = (layer, base, dye = base, t = 0, k = 1) => {
      const p = ((layer * size + j) * size + i) * 4;
      for (let c = 0; c < 3; c++) data[p + c] = k * (base[c] + t * (dye[c] - base[c]));
      data[p + 3] = 255;
    };
    put(P.plain, white);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const fleck = seed / 4294967296 - 0.5;
    const wash = Math.cos(tau * (2 * u + v)) + 0.43 * Math.sin(tau * (5 * v - 3 * u))
      + 0.18 * Math.cos(tau * (11 * u + 7 * v)) + 0.08 * Math.sin(tau * (23 * u - 17 * v));

    if (oysterBar) servicePrint(u, v, fleck, (base, dye, mix, light) => put(TREMONT_PATTERN.shellfish, base, dye, mix, light));
    if (dining) {
      // T-4837. Reconstructed damask, a repeat across one setting and down
      // the full width of the cloth. Its woven diamond is visible in raking views.
      const warp = seam(6 * u + 12 * v), weft = seam(6 * u - 12 * v);
      const weave = band(warp, 0.13) + band(weft, 0.13);
      const border = band(seam(v) - 0.038, 0.006) + band(seam(v) - 0.055, 0.01);
      // The 23 cm plate cuts off skylight immediately below its rim. Keep
      // this soft contact in the cloth print instead of a decal per setting.
      const dist = Math.hypot((u - 0.5) * 0.6, Math.abs(v - 0.5) * 1.15 - 0.38);
      const shade = Math.max(0, Math.min(1, (0.133 - dist) / 0.023));
      put(P.linen, [236, 231, 216], [155, 158, 148], border * 0.66,
        (0.944 + 0.066 * weave + 0.06 * fleck) * (1 - 0.46 * shade * shade));

      // A transfer-printed border between two narrow rules. A darker inner
      // bevel and a bright lip model the shallow well at the phone's mesh cost.
      const a = u - 0.5, b = v - 0.5, radius = 2 * Math.hypot(a, b);
      const sprigWave = Math.cos(24 * Math.atan2(b, a));
      const motif = band(radius - 0.84 - 0.04 * sprigWave, 0.046) * 0.85;
      const chinaInk = Math.max(band(radius - 0.93, 0.022), band(radius - 0.75, 0.019), motif);
      put(P.china, [251, 247, 232], [25, 57, 102], chinaInk,
        0.97 - 0.27 * band(radius - 0.68, 0.12) + 0.07 * band(radius - 0.98, 0.04));
    }

    // A seamless vein field. The shader cuts slabs from different parts of
    // this stone and lays the joints at screen resolution. Baking the joints
    // into 128 texels used to leave a staircase around each diagonal.
    const ridge = Math.sin(tau * (2 * u - v) + 1.2 * wash + 0.09 * fleck);
    const vein = 0.44 * band(ridge, 0.34) + 0.56 * band(ridge, 0.10);
    const cloud = 0.86 + 0.07 * wash + 0.04 * fleck;
    put(P.marble, white, [0, 0, 0], vein, cloud);
    // Both counters take the pale vein field without the floor's dark tiles and grout.
    if (counter !== null) put(counter, [244, 241, 232], [129, 133, 139], vein,
      0.96 + 0.034 * wash + 0.035 * fleck);

    // A pair of vertical panels between a foot rail and a moulded cap.
    const edge = Math.min(seam(2 * u) / 2, v - 0.06, 0.94 - v);
    const rebate = 0.76 - 0.6 * band(edge - 0.043, 0.018) + 0.24 * band(edge - 0.067, 0.016)
      - 0.44 * band(edge - 0.092, 0.012) - 0.42 * band(v - 0.956, 0.014);
    put(P.panel, [195, 225, 255], white, band(edge - 0.07, 0.016), rebate);

    // Ogee trellis and a small flower at each crossing. Both the paper and
    // carpet have staggered repeats, with a complete motif across the seams.
    const x = seam(2 * u), y = seam(2 * v);
    const ax = x + y > 0.5 ? 0.5 - x : x, ay = x + y > 0.5 ? 0.5 - y : y;
    const r = Math.hypot(ax, ay), angle = Math.atan2(ay, ax);
    const leaf = Math.cos(petals * angle);
    const lattice = band(x - 0.25 * (1 - Math.cos(tau * y)), 0.031);
    const flower = band(r - 0.067 - 0.034 * leaf, 0.039);
    put(P.paper, ivory, ink, Math.max(0.53 * lattice, flower, band(r, 0.04)), 0.96 + 0.06 * fleck);

    // Scalloped medallions with a double outline and contrasting pile.
    const d = r - 0.197 - 0.035 * leaf;
    const sprig = band(r - 0.309, 0.034) * Math.max(0, Math.cos(4 * angle));
    const gold = Math.max(flower, band(d, 0.019), band(d - 0.042, 0.015), band(r, 0.05), 0.7 * sprig);
    const nap = 0.93 + 0.19 * fleck + 0.04 * wash;
    put(P.carpet, d > 0 ? ground : ink, d < -0.025 ? ivory : ochre, gold, nap);

    // Basket weave in alternate directions, four boards to a square.
    const cross = (Math.floor(4 * u) + Math.floor(4 * v)) & 1;
    const along = cross ? u : v, across = cross ? v : u;
    const gap = Math.min(seam(4 * along), seam(16 * across) / 4);
    const grain = 0.92 + 0.05 * Math.sin(tau * 47 * across + wash) + 0.07 * fleck;
    // A tight joint, a few millimetres of shadow: at 0.023 of the repeat it was a 5 cm dark band
    // round every strip, and the floor read as a grid of tiles from across the room.
    put(P.parquet, [138, 104, 84], white, cross ? 0.61 : 0.26, grain * (1 - 0.5 * band(gap, 0.007)));

    // T-4089: the guest chambers' other papers are this texel of the house's paper on their grounds.
    for (let k = 1; k < GUEST_PAPER.length; k++) {
      if (GUEST_PAPER[k] === counter) continue;
      const from = ((P.paper * size + j) * size + i) * 4, to = ((GUEST_PAPER[k] * size + j) * size + i) * 4;
      for (let c = 0; c < 3; c++) data[to + c] = data[from + c] * GUEST_PAPERS[k][c] / 255;
      data[to + 3] = 255;
    }
  }
  // Each fitted carpet follows its parlor's actual footprint. Heights keep
  // a room upstairs from leaving an imprint on the carpet below it.
  const boxes = [], heights = [];
  for (const r of plan?.rooms ?? []) {
    if (r.kind !== 'hotel_parlor') continue;
    const x = r.polygon.map(p => p[0]), z = r.polygon.map(p => p[1]);
    if (r.polygon.length !== 4 || new Set(x).size !== 2 || new Set(z).size !== 2) continue;
    boxes.push(Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z));
    heights.push(plan.levels[r.level].floor_m);
  }
  return { size, depth, data: new Uint8Array(data.buffer),
    marble: { layer: P.marble, cuts, tile, lozenge, ivory },
    carpet: { layer: P.carpet, boxes, heights, ground, ochre }, parquet: P.parquet };
}
