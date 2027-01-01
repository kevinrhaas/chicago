// T-4741: the review's old fixed easting (821.3) put both visitor and camera inside
// a shop. Use the same west footway as town-crowd-1871, on the block north of Madison.
export function stateStreetPassing(streets, anchor) {
  const n = anchor.local_n;
  const road = streets.find(s => s.name === 'State Street'
    && Math.min(s.a[1], s.b[1]) <= n + 10 && Math.max(s.a[1], s.b[1]) >= n + 40);
  if (!(road?.width_m > 0 && road.walk_m > 2)) throw Error('No west walk on State Street north of Madison');
  const { a, b, width_m, walk_m } = road;
  const slope = (b[0] - a[0]) / (b[1] - a[1]);
  function onWalk(north, fromKerb) {
    const center = a[0] + (north - a[1]) * slope;
    return { e: center - (width_m / 2 + fromKerb) * Math.hypot(1, slope), n: north };
  }
  return { cam: onWalk(n + 10, 1.1), look: onWalk(n + 40, walk_m / 2) };
}
