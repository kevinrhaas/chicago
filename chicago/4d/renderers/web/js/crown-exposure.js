// A horizontal approximation of sky access. Use the same broad skeleton at
// every distance and date, orienting its heavier side into the largest gap.
// Only unconstrained yaw can turn. No change to planting or crown dimensions.
export function orientCrowns(stems, footprints = []) {
  const cells = new Map(), size = 16;
  const key = (x,z) => Math.floor(x/size)*65536+Math.floor(z/size);
  function insert(x,z,h) {
    const k = key(x,z);
    if (!cells.has(k)) cells.set(k,[]);
    cells.get(k).push({x,z,h});
  }
  for (const s of stems) {
    if (!s.pool && s.h >= 3 && !s.kind.spec.dead && !s.kind.spec.form?.startsWith('vine')) insert(s.x,s.z,s.h);
  }
  // Sample the edges of roofs with a known top. Fence lines and unmeasured
  // walls never acquire an invented height in the historical record.
  for (const {pts,top} of footprints) {
    if (!Number.isFinite(top) || !pts?.length || top < 4) continue;
    for (let i=0; i<pts.length; i++) {
      const [x,n]=pts[i], [xx,nn]=pts[(i+1)%pts.length];
      const steps=Math.ceil(Math.hypot(x-xx,n-nn)/6);
      for(let j=0;j<steps;j++) insert(x+(xx-x)*j/steps,-n-(nn-n)*j/steps,top);
    }
  }
  for(const s of stems) {
    if(s.pool || s.fixedYaw || s.h<3 || s.kind.spec.dead || s.kind.spec.form?.startsWith('vine')) continue;
    let ex=0, ez=0;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const cell=cells.get(key(s.x+i*size,s.z+j*size));
      if(!cell) continue;
      for(const neighbor of cell) {
        const dx=s.x-neighbor.x, dz=s.z-neighbor.z;
        const d2=dx*dx+dz*dz;
        if(d2 < .01 || d2 >= size*size) continue;
        const w=(1-Math.sqrt(d2)/size)*Math.max(0,Math.min(1,neighbor.h/s.h-.26))/(1+d2);
        ex+=w*dx; ez+=w*dz;
      }
    }
    const bias=Math.min(.93, Math.hypot(ex,ez)*9);
    if(bias>0) s.exposure={angle:Math.atan2(ez,ex),bias};
  }
}

export function crownYaw(stem, bearing) {
  if(!stem.exposure || !Number.isFinite(bearing)) return stem.yaw;
  const delta=bearing-stem.exposure.angle-stem.yaw;
  return stem.yaw+stem.exposure.bias*Math.atan2(Math.sin(delta),Math.cos(delta));
}
