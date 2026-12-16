// Reconstructed flower shapes in units of head radius. Positions, colours,
// phenology and sizes come from the calling planting recipe. The two callbacks
// allow indexed timber and unindexed fair meshes to share exactly the same folds.
export function blossom(shape, centre, axis, radius, rank, vertex, triangle, twoSided = false, spent = 0, coarse = false) {
  const tau = Math.PI * 2;
  const [x, y, z] = axis;
  const d = Math.hypot(y, z);
  // Horizontal flowers can face due east or west on a trailing spray.
  const u = d ? [d, -x*y/d, -x*z/d] : [0,1,0];
  const v = d ? [0, -z/d, y/d] : [0,0,-x];
  const rose = shape === 'cup', head = shape === 'head';
  // Rose shoots do not all carry the same flush on one day. Use the
  // plant-local centre so adjacent heads can be at different stages
  // even while the seasonal opening envelope is at its maximum.
  const phase = Math.sin(centre[0]*52 + centre[1]*29 + centre[2]*63);
  // T-4286. The spiral belongs to the shoot. Using the opening rank
  // for its azimuth spun the entire flower as spring turned to summer.
  const roll = tau * (.5 + .5*phase);
  const delay = rose ? Math.max(0,phase)**8*(1-spent) : 0;
  const open = .19 + .81*Math.sqrt(rank)*(1-.91*delay);
  const put = (a, b, h, light, pollen = false, na = .75*a, nb = .75*b) => {
    const p = centre.map((c,i) => c + radius * (u[i] * a + v[i] * b + axis[i] * h));
    const n = axis.map((k,i) => k + (na*u[i] + nb*v[i]));
    const length = Math.hypot(...n);
    return vertex(p, n.map(k => k / length), light, pollen);
  };
  function face(a,b,c) {
    triangle(a,b,c);
    if (twoSided) triangle(c,b,a);
  }
  // At street distance keep the five outer petals, two faces per
  // side. Use the close flower's very same roll, delayed opening and
  // stalk socket. Each lip bends across the one beside it.
  if (rose && coarse) {
    const base=put(0,0,0,.29);
    for (let i=0;i<5;i++) {
      const angle=roll+tau*i/5, c=Math.cos(angle), s=Math.sin(angle);
      const turn=Math.sin(3*angle+phase);
      const width=(.23+.77*open)*(1-.61*spent)*(.95+.074*turn);
      const height=1.04-.55*open+.099*Math.sin(7*angle);
      const point=(x,y,h,k)=>put(width*(x*c-y*s),width*(x*s+y*c),h-.19*spent,k,
        false,(x-.8)*c+y*s,(x-.8)*s-y*c);
      const left=point(.62,-.61,.76*height,.79);
      const right=point(.53,.69,.84*height,1.08);
      const lip=point(.62+.38*open,.17+.09*turn,height-.13*open*turn,1.35);
      face(base,left,lip); face(base,lip,right);
    }
    return;
  }
  // Rose petals spiral inward. An umbel is a set of separate five-petalled
  // flowers. The florets of a hydrangea sit on an uneven dome.
  const count = rose ? 1 : head ? 11 : shape === 'single' ? 1 : 3;
  for (let j=0; j<count; j++) {
    const bearing = j * 2.399963 + roll;
    const spread = count === 1 ? 0 : .77 * Math.sqrt(j / count);
    const a = spread * Math.cos(bearing), b = spread * Math.sin(bearing);
    const h = count === 1 ? 0 : .34 - spread * spread * .61 + .06 * Math.cos(j * 5);
    const width = count === 1 ? 1 : head ? .36+.065*Math.sin(j*3+phase) : .55;
    // Outer florets open first. Successive rings can carry pollen, rolled
    // buds and papery bracts on the very same day.
    const lag = count===1 ? 0 : .5*Math.cos(phase+2.4*j) + .5 - spread;
    const unfolding = Math.max(.12, Math.min(1, open-.37*lag*(1-spent)));
    // The oldest cups have reflexed guard petals while late buds on
    // neighbouring shoots are still rolled. The season controls actual
    // shedding, so no extra flower opens before or after its window.
    const weathered = rose ? Math.max(0,-phase)**5 * open * (1-spent) : 0;
    const dry = Math.max(0, Math.min(1, spent-1.2*lag*spent*(1-spent)));
    const petals = rose ? 13 : head ? 4 : 5;
    const base = put(a,b,h,rose ? .34 : .68);
    // Connect each floret to its own umbel. A narrow pedicel never shares
    // a vertex with the face of the flower, keeping the pigments separate.
    if (count>1 && twoSided) {
      const c=Math.cos(bearing), s=Math.sin(bearing);
      face(put(-.034*s,.034*c,0,.62,'sepal'),put(.034*s,-.034*c,0,.62,'sepal'),
        put(a,b,h,.79,'sepal'));
    }
    for (let i=0; i<petals; i++) {
      // Petals detach in succession. Hydrangea's showy sterile sepals
      // instead stay on the dried head.
      if (!head && dry>.68+.29*(.5+.5*Math.cos(5*i+j))) continue;
      const angle = bearing + i * (rose ? 2.399963 : tau / petals) + .053*Math.sin(i*13+phase*7);
      const ca = Math.cos(angle), sa = Math.sin(angle);
      const layer = rose ? 1 - .86*(i / petals)**1.22 : 1;
      const r = width * (.95 + .08 * Math.sin(17*i + j)) * layer * (rose ? open : .26 + .74*unfolding);
      const rise = width * (rose ? .38 + .48*(1-open) + .38*(1-layer) + .065*Math.sin(i*7+phase) : .17 + .14*Math.sin(3*i+j) + .58*(1-unfolding));
      // The blade turns inward with depth and its rim folds back.
      // Different normals on the two flanks preserve the concave section
      // even on a side-lit rose. Damaged older edges sag independently.
      const twist = Math.sin(angle*3.1 + 2*j);
      const stretch=dry*(.36+.24*Math.sin(i*3+j));
      const point = (t, side, curl, gain) => {
        const axial=t;
        let sweep = side + .087*twist*t*t;
        let fold = 0;
        if (rose) {
          // The outer guard petals roll outward while the tighter inner
          // whorl cups the style. Keep their tips broad when seen in profile.
          const inner = 1-layer;
          // The outer lip turns back first. Carry its bend into the
          // normal so grazing light distinguishes the lip from the cup.
          fold = Math.max(0, (t-.62)/.38) * open * layer;
          const edge = fold * (.79+.21*twist+.21*side+.14*weathered);
          // Cup the two shoulders at different heights. Where one side
          // rolls over the next, darken the tucked margin. A side-lit
          // bloom shows the same crease below its silhouette.
          const seam = Math.sin(7*angle+phase);
          const raised = side*seam*t;
          const rim = Math.sin(8*side+angle*4);
          sweep += side*(.29+.48*inner)+(.49*inner+.085*seam)*t*t;
          curl += .13*inner*t*t + .042*twist*t - .15*edge*edge
            + .19*raised + fold*(.038*rim-.16*weathered);
          gain *= (.85+.09*twist+.22*t-.23*inner+.32*raised+.11*fold*rim)
            * (1-.26*dry*edge-.18*weathered*fold);
          fold += .36*raised+.22*weathered*layer*t;
          // Wrap the margins around a curved cup. Pull the tips of
          // closed buds inward without shortening their axial growth.
          t += (1-open)*t*(1.55-2.04*t)+inner*t*(.64-.84*t)+.09*weathered*layer*t
            - side*side*(.18+.55*inner);
        } else {
          // A crease runs up the showy sepals. Let alternating margins
          // buckle as the umbel dries, without shrinking a hydrangea.
          curl += (head?.105:.045)*twist*side*t + dry*.14*Math.sin(9*side+angle)*t;
        }
        const along = .63*t-.76*rise/width+.74*fold;
        return put(a + r*(t*ca-sweep*sa), b + r*(t*sa+sweep*ca),
          h + rise*axial + width*(curl-stretch*axial*axial+.07*twist*side) - .64*r*t*(a*ca+b*sa),
          gain*(.65+.35*layer),false, a+along*ca+side*sa, b+along*sa-side*ca);
      };
      const left = point(.58,-.48,.14,.87);
      const tip = point(rose?.986:1,0,rose ? .018 : .055,1.17);
      const right = point(.63,.49,.14,1.05);
      if (rose) {
        const mid=point(.58,0,.052,.84);
        const lipL=point(.91,-.354,.069,1.16), lipR=point(.892,.375,.066,1.22);
        face(base,left,mid); face(base,mid,right);
        face(left,lipL,mid); face(mid,lipR,right);
        if(i<6) {
          // A rolled rim divided at a shallow central notch.
          const l=point(.991,-.173,.033,1.22), q=point(.997,.182,.039,1.25);
          face(mid,lipL,l); face(mid,l,tip); face(mid,tip,q); face(mid,q,lipR);
        } else {
          face(mid,lipL,tip); face(mid,tip,lipR);
        }
      } else {
        face(base,left,tip);
        face(base,tip,right);
        face(tip,point(.91,.34,.085,1.22),right);
        face(left,point(.9,-.34,.083,1.16),tip);
      }
    }
    // Once the guard petals drop, use the calyx's fifteen triangles
    // for a closed receptacle with a five-pointed crown. The bottom
    // of the hip shares the end of the pedicel with the summer calyx.
    if (rose && twoSided && spent>=.8) {
      const neck = put(0,0,-.12,.46);
      const tip = put(0,0,.42,.81);
      const waist=[];
      for(let k=0;k<5;k++) {
        const t = bearing + tau*k/5;
        const w = .22 + .034*spent + .012*Math.cos(t*3);
        waist.push(put(w*Math.cos(t),w*Math.sin(t),.17,1.17));
      }
      for(let k=0;k<5;k++) {
        const t = bearing + tau*(k+.5)/5;
        const l=waist[k], q=waist[(k+1)%5];
        face(neck,q,l); face(l,q,tip);
        const bract = (w,y,r) => put(r*Math.cos(t)-w*Math.sin(t),
          r*Math.sin(t)+w*Math.cos(t),y,.46,'sepal');
        face(bract(-.074,.22,.115),bract(.074,.22,.115),bract(0,.46+.044*Math.sin(t),.24));
      }
    }
    // Narrow, upward sepals enclose buds. Anthers sit above open cups.
    if (rose && twoSided && spent<.8) for (let j=0;j<5;j++) {
      const t = bearing + tau*j/5, c=Math.cos(t), s=Math.sin(t);
      const sepal = (w,z,l) => put(l*c-w*s,l*s+w*c,z,.62,'sepal');
      const left=sepal(-.14,.04,.22), right=sepal(.14,.04,.22);
      face(sepal(0,-.12,0),right,left);
      face(left,right,sepal(0,.99-open,.23+.37*open));
      if (open>.67) {
        const stalk = (w,l,h) => put(l*c-w*s,l*s+w*c,h,1,true);
        const len=.56+.089*Math.sin(3*t+phase);
        const pollen=stalk(0,.21,len);
        face(stalk(-.027,0,0),stalk(.027,0,0),pollen);
        face(stalk(-.067,.232,len+.06),stalk(.062,.232,len+.072),pollen);
      }
    }
    if (rose && twoSided && open>.67 && spent<.8) {
      // The pale style rises inside the ring of golden anthers.
      const tip=put(0,0,.62,1.3);
      face(put(-.037,0,.04,.75),put(.037,0,.04,.75),tip);
      face(put(0,-.037,.04,.75),put(0,.037,.04,.75),tip);
      face(tip,put(-.057,.034,.659,1.49),put(.057,.029,.678,1.61));
    }
    if (!rose) {
      // A raised, lobed pollen cone. The remnant capsule darkens when
      // the pollen is shed. Share the ring vertices across facets.
      const fertile = unfolding>.5 && dry<.74;
      const w = width * (head ? .136 : .17) * (1+.21*dry);
      const style=put(a,b,h+width*(fertile?.38:.25+.25*dry),fertile?1.36:.68,fertile);
      const n=head?3:5, ring=[];
      for(let k=0;k<n;k++) {
        const t=bearing+k*tau/n;
        ring.push(put(a+w*Math.cos(t),b+w*Math.sin(t),h+.016*width,
          fertile?.98:.41,fertile));
      }
      for(let k=0;k<n;k++) {
        face(ring[k],ring[(k+1)%n],style);
        // On a spent umbel the capsule is the only remaining tissue
        // above the pedicel. Close it with the shed petals' faces.
        if (!head && dry>.97) face(ring[(k+1)%n],ring[k],base);
      }
    }
  }
}
