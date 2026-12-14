// Reconstructed flower shapes in units of head radius. Positions, colours,
// phenology and sizes come from the calling planting recipe. The two callbacks
// allow indexed timber and unindexed fair meshes to share exactly the same folds.
export function blossom(shape, centre, axis, radius, rank, vertex, triangle, twoSided = false) {
  const tau = Math.PI * 2;
  const [x, y, z] = axis;
  const d = Math.hypot(y, z) || 1;
  const u = [d, -x * y / d, -x * z / d], v = [0, -z / d, y / d];
  const rose = shape === 'cup', head = shape === 'head';
  const open = rank < .16 ? .32 + rank : .67 + .33 * rank;
  const put = (a, b, h, light, pollen = false) => {
    const p = centre.map((c,i) => c + radius * (u[i] * a + v[i] * b + axis[i] * h));
    const n = axis.map((k,i) => k + (.75 * a * u[i] + .75 * b * v[i]));
    const length = Math.hypot(...n);
    return vertex(p, n.map(k => k / length), light, pollen);
  };
  function face(a,b,c) {
    triangle(a,b,c);
    if (twoSided) triangle(c,b,a);
  }
  // Rose petals spiral inward. An umbel is a set of separate five-petalled
  // flowers. The florets of a hydrangea sit on an uneven dome.
  const count = rose ? 1 : head ? 10 : shape === 'single' ? 1 : 3;
  for (let j=0; j<count; j++) {
    const bearing = j * 2.399963 + rank * tau;
    const spread = count === 1 ? 0 : .77 * Math.sqrt(j / count);
    const a = spread * Math.cos(bearing), b = spread * Math.sin(bearing);
    const h = count === 1 ? 0 : .34 - spread * spread * .61 + .06 * Math.cos(j * 5);
    const width = count === 1 ? 1 : head ? .405 : .55;
    const petals = rose ? 13 : head ? 4 : 5;
    const base = put(a,b,h,rose ? .34 : .68);
    for (let i=0; i<petals; i++) {
      const angle = bearing + i * (rose ? 2.399963 : tau / petals);
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const layer = rose ? 1 - .87*i / petals : 1;
      const r = width * (.95 + .08 * Math.sin(17*i + j)) * layer * (rose ? open : .68 + .32*open);
      const rise = width * (rose ? .33 + .71*(1-open) + .42*(1-layer) : .19 + .14*Math.sin(3*i+j));
      const point = (t, side, curl, gain) => put(a + r*(t*ca-side*sa), b + r*(t*sa+side*ca),
        h + rise*t + width*curl - .64*r*t*(a*ca+b*sa), gain * (.65 + .35*layer));
      const left = point(.7,-.5, .16,.88);
      const tip = point(1,0,rose ? -.028 : .06,1.24);
      const right = point(.73,.48,.12,1.09);
      face(base,left,tip);
      face(base,tip,right);
      if (rose || shape === 'single') {
        const lip = point(.91,.35,.085,1.32);
        face(tip,lip,right);
      }
    }
    if (!rose && !head) {
      const w = width*.16;
      face(put(a-w,b-w,h+.05,1,true),put(a+w,b-w,h+.05,1,true),put(a,b+w,h+.11,1,true));
    }
  }
}
