// T-4086. The Tribune (September 29, 1871) describes the woods, their 2:1 ratio,
// the four-foot dado, medallion carpet, crimson rep and painted dome. The repeats,
// carving and palette are reconstructions (L-1871-crosbys-interior-4086).
// One repeat is four feet square, in the same metre UVs as the underlying scans.
// Keep the weave, grain, relief and roughness from the kit. This layer dyes them.
export const REPEAT_M = 4 * 0.3048;
export const PATTERN = {
  plain: 0, parquet: 1, walnut: 2, wall: 3, black: 4, crimson: 5,
  pearl: 6, rep: 7, gilding: 8, fresco: 9, scenery: 10,
};

export function houseFinish(room) {
  if (room.kind === 'opera_box') return { floor: PATTERN.pearl };
  if (room.kind === 'auditorium' || room.kind === 'theatre_tier') return {
    floor: room.id === 'parquet' ? PATTERN.parquet : room.level ? PATTERN.crimson : PATTERN.black,
    wall: PATTERN.wall,
  };
  return null;
}

const TAU = 2 * Math.PI;
const frac = x => x - Math.floor(x);
const band = (d, width) => Math.max(0, 1 - Math.abs(d) / width);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const shade = (a, k) => a.map(v => v * k);
const gold = [235, 143, 42];

// A rosette, a pair of fine rules and a ring of leaves. Repeat at the
// corners as well as the centre for a staggered Brussels carpet figure.
function rosette(x, y) {
  const r = Math.hypot(x, y), a = Math.atan2(y, x);
  const leaf = Math.cos(8 * a), scallop = 0.205 + 0.018 * leaf;
  const petal = Math.max(0, leaf) * band(r - 0.12, 0.07);
  return Math.max(band(r, 0.055), band(r - 0.06, 0.012), petal, band(r - scallop, 0.015),
    band(r - 0.248, 0.012), Math.max(0, Math.cos(16 * a)) * band(r - 0.277, 0.025));
}

/** Prepared on the entry worker. No canvas, network fetch or per-frame noise. */
export function housePatterns() {
  const size = 128, depth = Object.keys(PATTERN).length;
  const data = new Uint8ClampedArray(size * size * depth * 4);
  let seed = 4086;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = (i + 0.5) / size, v = (j + 0.5) / size;
    const x = u - 0.5, y = v - 0.5;
    const put = (layer, rgb) => {
      const p = ((layer * size + j) * size + i) * 4;
      data[p] = rgb[0]; data[p + 1] = rgb[1]; data[p + 2] = rgb[2]; data[p + 3] = 255;
    };
    put(PATTERN.plain, [255, 255, 255]);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const fleck = seed / 4294967296 - 0.5;
    const wash = Math.sin(TAU * (2 * u + v)) * Math.cos(TAU * (3 * v - u))
      + 0.4 * Math.sin(TAU * (7 * u + 5 * v)) + 0.18 * Math.sin(TAU * (13 * v - 19 * u));
    const grain = 0.94 + 0.09 * Math.sin(TAU * 43 * u + 2 * wash) + 0.1 * fleck;
    const maple = [255, 214, 150], walnut = [101, 52, 32];
    const stripe = frac(3 * u);
    put(PATTERN.parquet, shade(stripe < 1 / 3 ? walnut : maple, grain * (frac(9 * u) < 0.045 ? 0.6 : 1)));
    const edge = Math.min(0.5 - Math.abs(x), 0.5 - Math.abs(y));
    const surround = edge > 0.065 && edge < 0.098;
    const bevel = 1 - 0.55 * band(edge - 0.115, 0.022) + 0.45 * band(edge - 0.14, 0.016);
    put(PATTERN.walnut, shade(surround ? maple : walnut, grain * bevel * (edge < 0.05 ? 0.55 : 1)));

    const flower = Math.max(rosette(x, y), rosette(Math.abs(x) - 0.5, Math.abs(y) - 0.5));
    const vine = band(Math.abs(x) - 0.25 - 0.093 * Math.cos(TAU * v), 0.016);
    const print = Math.max(flower, vine * 0.65);
    const nap = 0.94 + 0.18 * fleck + 0.04 * wash;
    for (const [layer, base] of [[PATTERN.black, [10, 9, 10]], [PATTERN.crimson, [103, 6, 9]], [PATTERN.pearl, [234, 213, 190]]]) {
      put(layer, shade(mix(base, gold, print), nap));
    }
    put(PATTERN.wall, shade(mix([245, 221, 187], [139, 93, 54], print * 0.65), nap));
    put(PATTERN.rep, shade([239, 211, 195], nap * (1 - 0.26 * print + 0.055 * Math.sin(TAU * 48 * v))));
    put(PATTERN.gilding, shade([252, 226, 173], 0.87 + 0.19 * wash + 0.24 * fleck));
    put(PATTERN.fresco, shade(mix([53, 118, 137], gold, print), nap));
    put(PATTERN.scenery, shade([225, 229, 207], 0.91 + 0.13 * wash + 0.17 * fleck - 0.13 * print));
  }
  return { size, depth, data: new Uint8Array(data.buffer) };
}
