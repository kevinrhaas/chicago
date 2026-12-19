// T-4089. A hotel's guest floor generated from its street windows: a range of chambers along the
// front and a range along the side street, each partitioned between windows, with a corridor behind
// each range. The corner chamber is entered through its neighbour on the front, as a suite.
// The sources give the hotels' room counts, not their plans; every partition, door and corridor
// here is reconstructed (L-1871-hotel-guest-floors-4089).
//
// Plan frame: the front wall is z = F (windows along x), the side-street wall is x = X (windows
// along z); the front range runs from x = x0 to the corner, the side range from the corner to z = z1.

// What a first-class house put in a chamber and along its corridors (T-4089 review round): a
// carpeted chamber with its bedstead, bureau, washstand, wardrobe and chairs; a corridor with a
// settle and a hall table, dressed as a house's hall (runner, prints, glass, clock).
const CHAMBER_USE = { furnishing: ['bedstead', 'bureau', 'washstand', 'wardrobe', 'rocking_chair', 'chair'], dressing: 'chamber' };
const HALL_USE = { furnishing: ['hall_settle', 'hall_table'], dressing: 'house_hall' };

/** A room's gas: on the guest floors it burns for a visit, as the auditorium's house lights do
 * (light.mjs), so a chamber's globes are seen alight by day (Kevin, 2026-12-19). */
export const guestLampTags = (id) => (id.startsWith('guest_') ? ['gas', 'house_lights'] : ['gas']);

const r3 = (n) => Math.round(n * 1000) / 1000;
const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]].map((p) => p.map(r3));

/** Cut points between groups of `per` windows: midway between the last of one group and the first
 * of the next. `centres` run in increasing order. */
function cuts(centres, per) {
  const out = [];
  for (let i = per; i < centres.length; i += per) out.push((centres[i - 1] + centres[i]) / 2);
  return out;
}

/** The deepest corner that falls between windows: the midway point nearest `want` from the wall. */
function cornerDepth(centres, wall, want) {
  const mids = [];
  for (let i = 1; i < centres.length; i++) mids.push((centres[i - 1] + centres[i]) / 2);
  return r3(mids.map((m) => Math.abs(wall - m)).reduce((best, d) => (Math.abs(d - want) < Math.abs(best - want) ? d : best)));
}

/**
 * @param o.level        the guest floor's level index
 * @param o.F, o.X       the front wall's z and the side wall's x
 * @param o.x0, o.z1     the front range's far end (x) and the side range's far end (z)
 * @param o.front        window centres on the front (x), o.side window centres on the side (z)
 * @param o.perFront, o.perSide  windows to a chamber
 * @param o.depth        wanted chamber depth (m); the corner is set between windows nearest it
 * @param o.corridor     corridor width (m)
 * @param o.room(id, kind, label, polygon, use)   adds a room
 * @param o.door(a, b, edge, kind)                adds a portal between two rooms
 * @returns {{ hall: string, hallZ: number, rooms: string[] }} the front corridor's id and its back edge
 */
export function guestFloor(o) {
  const { level, F, X, x0, z1, perFront, perSide, corridor: c } = o;
  const front = [...o.front].filter((x) => x > x0 && x < X).sort((a, b) => a - b);
  const side = [...o.side].filter((z) => z > F && z < z1).sort((a, b) => a - b);
  const dS = cornerDepth(front, X, o.depth);       // the side range's depth, from x = X
  const dF = cornerDepth(side, F, o.depth);        // the front range's depth, from z = F
  const xc = r3(X - dS), zc = r3(F + dF);          // the corner chamber's inner corner
  const hallF = 'guest_hall', hallS = 'guest_hall_side';
  const n0 = level * 100;
  let n = 0;
  const label = () => `Room ${n0 + ++n}`;
  const chambers = [];
  const chamber = (poly) => {
    const id = `guest_${n0 + n + 1}`;
    o.room(id, 'chamber', label(), poly, CHAMBER_USE);
    chambers.push(id);
    return id;
  };
  // the front range, from the far end to the corner; doors midway on the corridor side
  const fx = [x0, ...cuts(front.filter((x) => x < xc), perFront).filter((x) => x > x0 + 2.2 && x < xc - 2.2), xc];
  let last = null;
  for (let i = 0; i < fx.length - 1; i++) {
    const a = r3(fx[i]), b = r3(fx[i + 1]), id = chamber(rect(a, F, b, zc)), m = r3((a + b) / 2);
    o.door(id, hallF, [[m - 0.45, zc], [m + 0.45, zc]], 'doorway');
    last = id;
  }
  const corner = chamber(rect(xc, F, X, zc));
  o.door(corner, last, [[xc, r3(F + dF / 2 - 0.45)], [xc, r3(F + dF / 2 + 0.45)]], 'doorway');
  // the corridors: along the front, then down the side; they meet in the corner square
  o.room(hallF, 'hotel_hall', 'Guest corridor', rect(x0, zc, xc, r3(zc + c)), HALL_USE);
  o.room(hallS, 'hotel_hall', 'Guest corridor', rect(r3(xc - c), r3(zc + c), xc, z1), HALL_USE);
  o.door(hallF, hallS, [[r3(xc - c), r3(zc + c)], [xc, r3(zc + c)]], 'archway');
  // the side range, from the corner to the far end; doors on x = xc, clear of the corridors' join
  const sz = [zc, ...cuts(side.filter((z) => z > zc), perSide).filter((z) => z > zc + 2.2 && z < z1 - 2.2), z1];
  for (let i = 0; i < sz.length - 1; i++) {
    const a = r3(sz[i]), b = r3(sz[i + 1]), id = chamber(rect(xc, a, X, b));
    // the first chamber may face the front corridor's end; the rest open on the side corridor
    const join = zc + c, m = b - 1.05 > join + 0.6 ? Math.max((a + b) / 2, join + 0.6) : zc + c / 2;
    o.door(id, m < join ? hallF : hallS, [[xc, r3(m - 0.45)], [xc, r3(m + 0.45)]], 'doorway');
  }
  return { hall: hallF, hallZ: r3(zc + c), rooms: chambers, corner: { xc, zc } };
}
