// A horizontal approximation of sky access. Use the same broad skeleton at
// every distance and date, orienting its heavier side into the largest gap.
// Only unconstrained yaw can turn. No change to planting or crown dimensions.
const rays = Array.from({length:8}, (_,i)=>[Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);
export function orientCrowns(stems, footprints = [], waterAt = null) {
  const shade = new Float32Array(rays.length);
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
    // Opposing walls used to cancel out, making a narrow opening
    // indistinguishable from a clear site. Measure the sky by sector.
    shade.fill(0);
    let pressure=0;
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const cell=cells.get(key(s.x+i*size,s.z+j*size));
      if(!cell) continue;
      for(const neighbor of cell) {
        const dx=s.x-neighbor.x, dz=s.z-neighbor.z;
        const d2=dx*dx+dz*dz;
        if(d2 < .01 || d2 >= size*size) continue;
        const d=Math.sqrt(d2);
        const w=(1-d/size)*Math.max(0,Math.min(1,neighbor.h/s.h-.26))*d/(1+d2);
        if (!w) continue;
        pressure+=w;
        for (let k=0;k<rays.length;k++) {
          const [x,z]=rays[k];
          const toward=Math.max(0,-(x*dx+z*dz)/d);
          shade[k]+=w*toward*toward;
        }
      }
    }
    // A riverbank opens a corridor of sky. Sample inside one crown's
    // reach, on the existing water mask. Positive scene Z is south.
    const radius=Math.min(7,.4*s.h);
    let best=-Infinity, angle=0, water=0;
    for (let k=0;k<rays.length;k++) {
      const [x,z]=rays[k];
      const bank=waterAt?.(s.x+x*radius,-s.z-z*radius) ? .085 : 0;
      water=Math.max(water,bank);
      const light=.032*z+bank-.96*shade[k];
      // Prefer a gap opposite the obstruction to two equally bright
      // shoulders. Keep the precise azimuth within a sector variable.
      const score=light+.27*shade[(k+4)%8];
      if(score>best) {
        best=score;
        angle=k*Math.PI/4+((s.pick??.5)-.5)*.47;
      }
    }
    const bias=Math.min(.93,(pressure+water)*6);
    s.exposure=bias>0 ? {angle,bias} : null;
  }
}

export function crownYaw(stem, bearing) {
  if(!stem.exposure || !Number.isFinite(bearing)) return stem.yaw;
  const delta=bearing-stem.exposure.angle-stem.yaw;
  return stem.yaw+stem.exposure.bias*Math.atan2(Math.sin(delta),Math.cos(delta));
}
