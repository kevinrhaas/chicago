import { applyFairFinish } from './fair-materials-1933.js';
import { signWriter } from './exhibition-signs-1933.js';
import { skyService, fleet, panels, track, tail, trackHeight, cableDrop } from './sky-service-1933.js';
/** 1933 Sky Ride. Two surveyed towers, a loop of suspended cars and the
 * open span below them. The visitor guide gives 628 ft overall and a 200 ft ride level. Truss
 * proportions and observation decks follow the Kaufmann & Fabry view.
 * Crossed stays and the lattice over the tracks follow the profile in
 * the 1933 Official Guide, p. 120, credited to Robinson & Steinman.
 * The track and equipment follow Lohr, Fair Management pp. 172 and 232–233, and
 * Newberry cards 415525 and 417608. See LAGOON.md for uncertainties. */
import * as THREE from 'three';

export function createCustom(building, ground, confidence, detail) {
  const light = detail === 'light';
  const [west, east] = building.parts.map(({ pts, height_m: height }) => {
    const e = pts.reduce((t, p) => t + p[0], 0) / pts.length;
    const n = pts.reduce((t, p) => t + p[1], 0) / pts.length;
    return { e, n, height, base: Math.min(...pts.map(([x, y]) => ground(x, y))) };
  });
  const span = Math.hypot(east.e - west.e, east.n - west.n);
  const de = (east.e - west.e) / span, dn = (east.n - west.n) / span;
  const positions = [], colors = [], color = new THREE.Color();
  let local=false;
  const steel = 0x4a5662, pale = 0x98a3ae, cable = 0x373e47;
  const trim = 0xf4edd7, red = 0xb32f29, glass = 0x26405a;

  // Local axes along the ride, across it and up. Each strut has its own
  // cross-section, so the open steelwork stays visible from the lagoon.
  function point(x,y,z) {
    if(local) positions.push(x,z,-y);
    else positions.push(west.e + x * de - y * dn, z, -(west.n + x * dn + y * de));
    colors.push(color.r, color.g, color.b);
  }
  function face(p, i, j, k, l) {
    for (const id of l === undefined ? [i, j, k] : [i, j, k, i, k, l]) {
      const { x, y, z } = p[id];
      point(x,y,z);
    }
  }
  function beam(a, b, width, depth, tint, ends = false) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const d = end.clone().sub(start).normalize();
    const u = (Math.abs(d.z) > .98 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1))
      .cross(d).normalize();
    const v = d.clone().cross(u).multiplyScalar(depth * .5);
    u.multiplyScalar(width * .5);
    const p = [];
    for (const c of [start, end]) {
      p.push(c.clone().sub(u).sub(v), c.clone().add(u).sub(v),
        c.clone().add(u).add(v), c.clone().sub(u).add(v));
    }
    color.setHex(tint);
    for (let i = 0; i < 4; i++) face(p, i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4);
    if (ends) {
      face(p, 0, 3, 2, 1);
      face(p, 4, 5, 6, 7);
    }
  }
  function box(x, y, z, length, width, height, tint) {
    beam([x - length / 2, y, z], [x + length / 2, y, z], width, height, tint, true);
  }

  // Project the upper edge of the window ribbon as in the high view.
  // Sum the edge normals at each right-angle corner so that the glass
  // closes at the four re-entrant corners as well as the outer bays.
  const hangerDrop=12.85;
  function observatory(x, crown) {
    const roof = crown - 4.3;
    const outline = [[-7,-10],[7,-10],[7,-5],[10,-5],[10,5],[7,5],
      [7,10],[-7,10],[-7,5],[-10,5],[-10,-5],[-7,-5]];
    const edge=(i,d)=>{
      const n=outline.length;
      const p=outline[i], a=outline[(i+n-1)%n], b=outline[(i+1)%n];
      return [x+p[0]+Math.sign(b[1]-a[1])*d,p[1]-Math.sign(b[0]-a[0])*d];
    };
    for (const [i, a] of outline.entries()) {
      const k=(i+1)%outline.length, b=outline[k];
      const n=Math.round(Math.hypot(b[0]-a[0], b[1]-a[1]) / 1.48);
      const pt=(j,z,d=0)=>{
        const [u,v]=edge(i,d),[r,s]=edge(k,d);
        return [u+(r-u)*j/n,v+(s-v)*j/n,roof+z];
      };
      const rail=(z,d,w,h,tint)=>beam(pt(0,z,d),pt(n,z,d),w,h,tint,true);
      color.setHex(glass);
      face([pt(0,-2.38,.14),pt(n,-2.38,.14),pt(n,-.52,.72),pt(0,-.52,.72)]
        .map(p=>new THREE.Vector3(...p)),0,1,2,3);
      rail(-2.42,.09,.52,.2,pale);
      rail(-.45,.36,.99,.22,trim);
      rail(1,0,.11,.11,trim);
      if (!light) {
        rail(-1.41,.48,.105,.073,pale);
        rail(.51,0,.08,.08,steel);
      }
      for (let j=0;j<n;j+=light?2:1) {
        beam(pt(j,-2.38,.165),pt(j,-.52,.745),.11,.12,trim);
        beam(pt(j,0),pt(j,1),.09,.09,steel);
        if (!light) box(...pt(j,-3.12,.024),.125,.125,1.16,pale);
      }
    }
    for (const [z,h,tint] of [[-3.18,1.4,pale],[-.23,.48,trim]]) {
      box(x,0,roof+z,14,20,h,tint);
      for (const s of [-1,1]) box(x+s*8.5,0,roof+z,3,10,h,tint);
    }
    // Twin dark roof vents on the machinery house and glazed returns
    // on the small enclosures facing the promenade.
    box(x,0,crown-2.42,6,9,3.82,pale);
    box(x,0,crown-.52,6.3,9.3,.19,steel);
    for (const s of [-1,1]) {
      box(x+s*1.9,2*s,crown-.22,.23,.24,.44,steel);
      box(x+s*1.9,2*s,crown-.08,.47,.45,.16,cable);
      box(x+s*4.25,0,roof+1.24,2.6,4,2.48,steel);
      box(x+s*4.25,0,roof+2.52,2.86,4.26,.18,pale);
      box(x+s*5.57,0,roof+1.82,.08,3.18,.67,glass);
      for(const t of [-1,1]) {
        box(x+s*5.64,t*.53,roof+1.82,.095,.085,.72,pale);
        box(x+1.87*t,s*4.53,roof+2.56,.86,.12,1.18,trim);
        // Paired open anchor frames hang below the corners of the deck.
        const foot=[x+s*6.45,t*9.86,crown-hangerDrop];
        const strut=(u,h)=>[foot[0]+u,foot[1],foot[2]+h];
        for(const u of [-.54,.54]) {
          beam(strut(u,0),strut(u,5.1),.21,.23,steel);
          for(let i=0;i<2;i++)beam(strut(u,i*2.5),strut(-u,(i+1)*2.5),.13,.15,steel);
        }
        box(...foot,1.56,.52,.33,steel);
        beam(foot,[x+s*5,t*7.4,roof-3.6],.39,.39,steel);
      }
    }
  }

  const ride = 200 * .3048;

  // The uncaptioned entrance photograph reproduced by Chicagology shows
  // the four lift doors along the left of an open, covered queue. The
  // facing and dimensions within the two traced stations are estimates.
  function station(x, base, dir) {
    const local = (u,v,h) => [x+dir*u,dir*v,base+h];
    const block = (u,v,h,l,w,d,tint) => box(...local(u,v,h),l,w,d,tint);
    // The six landing slabs face the queue and the header over the lifts.
    for(let j=0;j<6;j++)block(8.18+1.25*j,7,.013,1.238,5.64,.052,j%2?0xbcb3a0:0xc5bdae);
    // Retain the low enclosure under the outboard side of the lift bank.
    // The canopy is carried through to the outer row of narrow columns.
    block(0,-4.41,1.8,15,13.98,5,trim);
    block(0,-4.41,.28,15.25,14.14,.62,steel);
    block(0,0,4.37,15.84,23.62,.32,steel);
    block(0,0,4.65,15.91,23.69,.25,pale);
    block(0,-11.46,2.64,11.6,.17,1.55,glass);
    for (const k of [-1,1]) {
      block(k*7.54,-5.68,2.64,.17,9.12,1.55,glass);
      block(k*7.64,-5.68,1.84,.32,9.3,.11,pale);
      if (!light) for (let j=-4;j<=4;j++)
        block(k*7.64,-5.68+j,2.64,.11,.08,1.64,pale);
    }
    if (!light) for (let j=-5;j<=5;j++) block(j*1.15,-11.56,2.64,.082,.11,1.64,pale);

    // Lift headers, recessed paired leaves and narrow numbered panels.
    // Face the doors toward +v, hence increasing letter x runs toward -u.
    const word=signWriter(base,{
      light,
      vertex([u,v],z,paint) {
        positions.push(west.e+u*de-v*dn,z,-(west.n+u*dn+v*de));
        color.set(paint);
        colors.push(color.r,color.g,color.b);
      }
    });
    const bank={xy:(t,d)=>[x-dir*t,dir*(3.07+d)]};
    const numbers={
      1:[[[.26,.79],[.46,.99],[.46,.02]],[[.23,.02],[.69,.02]]],
      2:[[[.12,.73],[.16,.89],[.3,.98],[.61,.98],[.75,.86],[.75,.66],[.11,.02],[.8,.02]]],
      3:[[[.12,.93],[.66,.93],[.8,.8],[.74,.58],[.34,.48],[.69,.47],[.82,.29],[.75,.1],[.55,.02],[.09,.02]]]
    };
    block(0,2.82,3.56,7.41,.45,1.35,trim);
    for (let i=0;i<4;i++) {
      const u=(1.5-i)*1.74;
      block(u,2.88,1.29,1.48,.1,2.47,cable);
      for (const k of [-1,1]) {
        block(u+k*.34,2.95,1.29,.657,.063,2.41,steel);
        block(u+k*.77,2.82,1.29,.175,.57,2.51,pale);
        if (!light) block(u+k*.704,3,1.29,.04,.24,2.43,cable);
      }
      block(u,2.93,2.71,1.74,.49,.39,0xefe8c8);
      block(u,3.046,3.14,1.32,.048,.45,pale);
      word(bank,String(i+1),-u-.118,3,.27,cable,{glyphs:numbers,depth:.026});
    }
    // The print has broad light panels separated by dark transverse
    // members. Only the sign, light panels and headers get a glass finish.
    block(0,6.92,4.17,15.34,8.76,.09,0xefe8c8);
    block(0,6.92,-.16,15.4,8.94,.48,pale);
    for (let j=-4;j<=4;j++) {
      block(j*1.88,6.98,4.09,.105,8.96,.13,steel);
      if (j%2===0 && j!==4) block(j*1.88,11.32,2.07,.15,.15,4.2,steel);
    }
    if(!light) for(const u of [-5.64,0,5.64]) {
      block(u,9.08,3.965,.09,.09,.17,steel);
      block(u,9.08,3.91,.32,.32,.1,0xefe8c8);
    }
    for (const v of [2.65,7.02,11.32]) {
      block(7.52,v,2.07,.116,.116,4.12,steel);
      block(0,v,4.04,15.39,.13,.1,steel);
    }
    // The entrance plane stays behind the walk boundary. The rails
    // terminate at the back, leaving turn pockets in alternate lanes.
    for (let i=0;i<5;i++) {
      const v=4.56+i*1.34, bend=i%2;
      const l=bend?-5.84:-4.2, r=bend?4.2:5.84;
      block((l+r)/2,v,1.06,r-l,.06,.06,pale);
      for (const u of [l,0,r]) block(u,v,.57,.061,.061,1.02,pale);
      if (!light) block((l+r)/2,v,.62,r-l,.035,.04,steel);
    }
    for (const v of [2.68,4.88,7.04,9.24,11.32]) block(7.56,v,.99,.067,.067,1.87,cable);
    for (const h of [.18,1.85]) block(7.56,7,h,.062,8.64,.063,cable);
    if (!light) {
      // Sparse expanded wire screen behind the top rail. Cut each
      // diagonal at the outer uprights and both horizontal boundaries.
      for (let i=0;i<33;i++) for (const d of [-1,1]) {
        const v=1.04+i*.32, a=Math.max(v,2.68), b=Math.min(v+1.63,11.32);
        if (a>=b) continue;
        const pt=t=>local(7.56,t,1.015+d*(t-v-.815));
        beam(pt(a),pt(b),.014,.014,steel);
      }
    }
    // The light board is just over half the height of the gate, measured
    // at both ends in the entrance photograph. See SKYLINE-VIEWS.md.
    const fascia={xy:(t,d)=>[x+dir*(7.81+d),dir*t]};
    block(7.63,7,5.245,.31,7.58,.99,steel);
    block(7.794,7,5.245,.032,7.4,.9,0xefe8c8);
    word(fascia,'SKYRIDE',3.55,4.88,.72,cable,{width:6.9,gap:.22,depth:.054,radius:.069});
  }

  // The east tower print shows three flared lower bays and a nearly
  // straight upper shaft. Leave the whole boarding level free of X braces.
  const ropes = [-1.25,-.94,.94,1.25];
  function tower(x, { base, height }) {
    const crown = base + height, deck = base + ride;
    const dir = x ? -1 : 1; // into the span
    const ring = z => {
      const r = 1 + .35 * Math.max(0,1-z/ride) - .05 * Math.max(0,z-ride)/(height-ride);
      return [[-5.4,-7.7],[5.4,-7.7],[5.4,7.7],[-5.4,7.7]].map(([i,j]) => [x+i*r,j*r,base+z]);
    };
    station(x, base, dir);
    const shaft = (ride+height)/2;
    box(x,0,base+(ride+4.4)/2,6.24,5.7,ride-4.4,pale);
    box(x,0,base+shaft,4.6,5.7,height-ride-2,steel);
    for (const s of [-1,1]) {
      // Reflective lower lift faces and the central mullions.
      box(x+s*3.12,0,base+ride/2+2.25, .12,5.6,ride-5,0xb7cad1);
      box(x+s*3.2,0,base+ride/2+2.25, .14,.19,ride-5,trim);
      box(x,s*2.86,base+ride/2+2.25,6.2,.12,ride-5,0xb7cad1);
      box(x,s*2.94,base+ride/2+2.25,.19,.14,ride-5,trim);
      if (!light) for (const k of [-1,1]) {
        box(x+s*3.12,k*2.86,base+ride/2+2.25,.31,.31,ride-5,pale);
        box(x+s*2.32,k*2.86,base+shaft,.31,.31,height-ride-2,pale);
      }
    }
    for (const [floor,top,bays] of [[4.7,ride-1,3],[ride-1,ride+8,1],[ride+8,height-7,7]]) {
      const foot=ring(floor), head=ring(top);
      for (let i=0;i<4;i++) beam(foot[i],head[i],.8,.8,steel);
      if (bays===1) continue;
      for (let j=0;j<bays;j++) {
        const lo=ring(floor+j*(top-floor)/bays);
        const hi=ring(floor+(j+1)*(top-floor)/bays);
        for (let i=0;i<4;i++) {
          const k=(i+1)%4;
          beam(lo[i],lo[k],.36,.5,pale);
          beam(lo[i],hi[k],.39,.4,steel);
          beam(lo[k],hi[i],.33,.32,steel);
        }
      }
    }
    box(x,0,deck-.55,24,19.6,1.1,steel);
    box(x,0,deck+.08,23.6,19.9,.2,trim);
    // The Koss panorama shows a narrow dark line beneath the boarding
    // level. Fit the projecting beams back to the shaft and two trusses.
    for(const j of [-2,-1,0,1,2]) {
      box(x+j*5.25,0,deck-1.26,.37,19.5,.38,steel);
      box(x+j*5.25,0,deck-1.45,.51,19.55,.095,pale);
    }
    box(x,0,deck+6.8,23,21,.55,pale);
    // Outboard platform brackets, rail and framed ends. A short open
    // truss continues each track beyond the edge towards the lagoon.
    for (const s of [-1,1]) {
      const y=s*9.74;
      for (const k of [-1,1]) {
        beam([x+k*5.8,s*8.1,deck-8],[x+k*11.5,y,deck-.8],.46,.5,steel);
        beam([x+k*5.8,s*8.1,deck-8],[x+k*6,y,deck-.8],.42,.5,steel);
        box(x+k*11.3,s*9.5,deck+3.34,.35,.35,6.67,steel);
        // Leave the bogie a slot through the transverse truss.
        for (const edge of [-1,1]) box(x+k*tail,s*track+edge*1.22,deck+5.63,.49,1.04,.21,steel);
      }
      box(x,y,deck+6.46,24,.21,.21,steel);
      for (const k of [-1,1]) box(x+k*7.45,y,deck+1.28,9.1,.21,.21,steel);
      for (let j=-4;j<=4;j++) if (j!==0) box(x+j*2.9,y,deck+3.31,.2,.2,6.5,steel);
      if (!light) {
        for (const k of [-1,1]) box(x+k*7.45,y,deck+.71,9.1,.096,.1,pale);
        for (let j=-7;j<=7;j++) if(Math.abs(j)>1) box(x+j*1.45,y,deck+.74,.1,.1,1.1,pale);
      }
      for (const p of [-10.5,0,10.5,24.25]) {
        box(x+dir*p,s*track,deck+7.65,.25,3.53,.23,steel);
        for (const k of [-1,1])
          box(x+dir*p,s*track+k*1.65,deck+6.59,.21,.21,2.1,steel);
      }
      for (const k of [-1,1]) {
        const pt=(j,h)=>[x+dir*(-11+j*2.35),s*track+k*1.65,deck+6+h];
        beam(pt(0,-.4),pt(15,-.4),.25,.32,steel,true);
        beam(pt(0,1.65),pt(15,1.65),.23,.22,pale,true);
        for (let j=0;j<15;j++)
          beam(pt(j,j%2?1.65:-.4),pt(j+1,j%2?-.4:1.65),.18,.18,steel);
      }
    }
    observatory(x,crown);
  }

  // Twin anchor heads on each bank, Sanborn 1 and 2. End the stays at
  // grade within those outlines, clear of the stadium approach. There is
  // no documented height for the buried foundations.
  function backstays(x, tower, dir) {
    for (const s of [-1,1]) {
      const ax=x+dir*(x?172:175), ay=s*(x?10:s>0?14.4:11.5);
      const base=ground(west.e+ax*de-ay*dn,west.n+ax*dn+ay*de);
      const shoe=[ax,ay,base];
      const cap=[x+dir*6.45,s*9.86,tower.base+tower.height-hangerDrop];
      // Lift the lower anchorage above the curve so the car can pass
      // underneath as it leaves the span. The arch height is inferred.
      const lower=[x+dir*tail,s*track,tower.base+ride+11.3];
      for(const edge of [-1,1])
        beam([x+dir*tail,s*track+edge*1.65,tower.base+ride+7.65],lower,.24,.24,pale);
      beam(shoe,cap,.26,.26,steel);
      beam(shoe,lower,.26,.26,steel);
      if (!light) {
        const shift=([u,v,w])=>[u,v-s*.48,w];
        beam(shift(shoe),shift(cap),.17,.17,cable);
        beam(shift(shoe),shift(lower),.17,.17,cable);
      }
      box(ax,ay-s*.24,base+.09,1.65,1.46,.31,steel);
    }
  }
  backstays(0,west,-1);
  backstays(span,east,1);
  tower(0, west);
  tower(span, east);

  // Lohr, p. 232. The cabins round the tower on a rigid track.
  // Carry the trolley shoes out to the curve and leave a continuous
  // central slot beneath the arched return for the roof hangers.
  function returnWay(x,base,dir) {
    const count=light?24:40;
    const z=base+trackHeight;
    // Collect the fan of return stays on the rear tower legs.
    box(x+dir*5.4,0,z+21,.44,15.7,.45,steel);
    const curve=(i,d,h)=>{
      const a=Math.PI*i/count;
      return [x+dir*(tail+(track+d)*Math.sin(a)),(track+d)*Math.cos(a),z+h];
    };
    for (const s of [-1,1]) {
      for(const d of ropes)
        box(x+dir*tail/2,s*(track+d),z-.046,tail,.13,.19,steel);
      for(let i=0;i<count;i++) {
        for(const dy of [.94,1.25])
          beam(curve(i,s*dy,-.046),curve(i+1,s*dy,-.046),.13,.19,steel);
        beam(curve(i,s*1.65,1.85),curve(i+1,s*1.65,1.85),.22,.28,pale);
        if(i%4===0) beam(curve(i,s*1.65,-.1),curve(i,s*1.65,1.85),.2,.2,pale);
      }
    }
    for(let i=0;i<=count;i+=4) {
      beam(curve(i,1.65,1.85),curve(i,-1.65,1.85),.24,.24,steel);
      if(i&&i<count)beam([x+dir*5.4,7.7*Math.cos(Math.PI*i/count),z+21],curve(i,0,1.85),.14,.14,steel);
    }
  }
  returnWay(0,west.base,-1);
  returnWay(span,east.base,1);

  const windowHalf=.57;
  // The broadside view shows a doorway on each level, a belt between
  // the two window ribbons and a sharply folded, symmetrical end panel.
  function rocket(x, y, z, number) {
    const mid = z - 3.045, silver = 0xbfc7c9, dark = 0x26323c;
    // Short bogie above the roof, clear of the two side braces.
    for (const s of [-1,1]) {
      // Four wheels per truck, one on each of the four ropes.
      const q=x+s*1.64;
      box(q,y,z+.27,.32,2.81,.18,steel);
      box(q,y,z+.11,.39,.46,.37,steel);
      for (const dy of ropes) {
        if (light) box(q,y+dy,z+.262,.42,.17,.42,cable);
        else {
          const rim=i=>[q+.19*Math.cos(i*Math.PI/4),y+dy,z+.242+.19*Math.sin(i*Math.PI/4)];
          for (let j=0;j<8;j++) beam(rim(j),rim(j+1),.11,.11,cable);
          box(q,y+dy,z+.242,.21,.22,.21,pale);
        }
      }
      beam([x+s*1.64,y,z+.1],[x+s*1.25,y,mid+2.59],.22,.24,dark);
    }
    box(x,y,z+.31,3.72,.33,.16,pale);
    box(x,y,z+.453,.59,.22,.157,steel);
    // Lohr describes outward benches on both floors. Leave the central
    // entrances clear and place the transparent sashes in a separate draw.
    box(x,y,mid-.20,6.5,3.02,.12,pale);
    for (const t of [-1,1]) {
      const floor=mid+(t>0?-.14:-2.535);
      for(const s of [-1,1]) {
        if(t>0) {
          box(x,y+s*1.48,mid,6.5,.1,1.04,red);
          if(!light) {
            // The night broadside shows a short bar and two escutcheons
            // in the centre bay, and a paired door on the lower deck.
            box(x,y+s*1.557,mid+.175,1.2,.081,.055,silver);
            for(const edge of [-1,1]) {
              box(x+edge*.25,y+s*1.548,mid+.318,.108,.073,.13,dark);
              box(x+edge*.081,y+s*1.56,mid-1.81,.052,.063,.28,dark);
            }
            box(x,y+s*1.53,mid-2.095,.045,.08,.875,trim);
          }
        }
        box(x,y+s*1.47,mid+t*2.12,6.5,.1,.92,silver);
        const bay=x+1.89*s;
        box(bay,y,floor+.61,2.44,.105,.86,0x64382a);
        for(const side of [-1,1]){
          box(bay,y+.32*side,floor+.45,2.44,.56,.095,0x975038);
          box(bay,y+.075*side,floor+.785,2.44,.08,.49,0x84452d);
          for(const end of [-1,1])box(bay+end*.88,y+.3*side,floor+.2,.064,.47,.4,steel);
        }
        if(!light) {
          box(bay,y,floor+1.07,2.49,.105,.08,pale);
          // Shallow pressed aluminium seams below the lights and on
          // the curved roof skirt. Leave the centre door unbroken.
          for(const level of [1.78,2.44])
            for(const side of [-1,1])
              box(bay,y+side*1.524,mid+level*t,2.48,.032,.023,pale);
          const ceiling=t>0?mid+2.535:mid-.26;
          for(const edge of [-1,1])box(bay+1.21*edge,y,(floor+ceiling)/2,.065,.065,ceiling-floor,pale);
        }
      }
      box(x,y,mid+t*2.58,6.52,3.1,.09,trim);
    }
    for (const s of [-1,1]) {
      const side = y+s*1.53;
      for (const t of [-1,1]) {
        const level = mid+t*(.52+windowHalf);
        for (const edge of [-1,1]) {
          box(x,side,level+edge*windowHalf,6.5,.095,.068,trim);
          beam([x+edge*2.12,side,level-windowHalf],
            [x+edge*1.61,side,level+windowHalf],.092,.08,trim);
        }
        for (const j of [-3.16,-.62,.62,3.16]) box(x+j,side,level,.085,.1,2*windowHalf+.03,trim);
        if (!light) {
          box(x,side,level,.05,.1,2*windowHalf+.02,trim);
          for (const j of [-.62,.62]) box(x+j,side,mid+t*2.09,.061,.073,.86,trim);
        }
      }
      // Fold each end over the longitudinal axis. The centre projects
      // furthest at the belt. The two smaller windows taper towards it.
      const tip = (h,w,d=0) => new THREE.Vector3(x+s*(3.25+.65*(1-Math.abs(h)/2.625)+d), y+w*s, mid+h);
      function end(h,k,w,v,tint,d=0) {
        color.setHex(tint);
        const panel = [tip(h,-w,d),tip(h,w,d),tip(k,v,d),tip(k,-v,d)];
        face(h<k ? panel : panel.reverse(),0,1,2,3);
      }
      for (const t of [-1,1]) {
        end(0,t*.52,1.52,1.52,red);
        end(t*.52,t*2.625,1.52,1.52,silver);
        end(t*.61,t*1.46,.51,.99,glass,.035);
        if (!light) {
          beam(tip(t*.58,0,.07).toArray(),tip(t*1.47,0,.07).toArray(),.084,.07,trim);
          for(const h of [.61,1.46]) {
            const w=h===.61?.51:.99;
            beam(tip(t*h,-w,.055).toArray(),tip(t*h,w,.055).toArray(),.048,.05,pale);
          }
        }
        for (const u of [-1,1]) {
          const a=tip(0,u*1.52), b=tip(t*2.625,u*1.52), c=tip(0,u*1.52);
          c.x=x+s*3.25;
          color.setHex(steel);
          face([a,b,c],0,u === t ? 2 : 1,u === t ? 1 : 2);
          if (!light) beam(tip(t*.52,u*.42,.05).toArray(),
            tip(t*2.58,u*1.5,.05).toArray(),.092,.082,trim);
        }
      }
      if (!light) {
        for (const h of [-.26,-.13,0,.13,.26]) for (const i of [-1,1])
          box(x+i*2.71,side,mid+h,.77,.09,.064,dark);
        // Circled car number on the belt. The front view identifies 6.
        const pt = (a,b) => [x+s*(3.93-.2476*Math.abs(b)),y+a*s,mid+b];
        for (let j=0; j<12; j++) {
          const rim = i=>pt(.298*Math.cos(i*Math.PI/6),.298*Math.sin(i*Math.PI/6));
          beam(rim(j),rim(j+1),.041,.041,trim);
        }
        const strokes = {
          1:[[-.08,.09],[0,.16],[0,-.16]],
          2:[[-.09,.09],[-.035,.16],[.04,.16],[.096,.1],[.095,.047],[-.09,-.15],[.1,-.15]],
          3:[[-.09,.15],[.09,.15],[-.016,.02],[.06,.003],[.103,-.065],[.074,-.135],[0,-.16],[-.088,-.12]],
          4:[[.067,-.17],[.067,.17],[-.106,-.04],[.12,-.04]],
          5:[[.093,.15],[-.071,.15],[-.081,.005],[.006,.029],[.096,-.037],[.08,-.122],[0,-.16],[-.09,-.116]],
          6:[[.08,.16],[-.008,.15],[-.092,.018],[-.092,-.112],[0,-.17],[.092,-.12],[.092,-.034],[0,.01],[-.09,-.025]],
          7:[[-.1,.16],[.098,.16],[-.055,-.17]],
          8:[[0,0],[.085,.05],[.08,.122],[0,.162],[-.08,.122],[-.085,.05],[.085,-.05],[.08,-.122],[0,-.162],[-.08,-.122],[-.085,-.05],[0,0]],
          9:[[-.07,-.16],[.01,-.15],[.088,-.02],[.088,.11],[0,.16],[-.09,.1],[-.09,.015],[0,-.018],[.088,.025]],
          10:[[.06,.15],[.145,.095],[.145,-.095],[.06,-.15],[-.011,-.095],[-.011,.095],[.06,.15]],
        }[number];
        if(number===10)beam(pt(-.116,.14),pt(-.116,-.14),.046,.046,trim);
        for (let j=1; j<strokes.length; j++) beam(pt(...strokes[j-1]),pt(...strokes[j]),.046,.046,trim);
      }
    }
  }
  for (const side of [-1, 1]) {
    // 219 feet at the tracks, 200 at the platform. The broadside
    // Newberry print shows very little fall over the open span.
    const cableAt = (t,dy=0,h=0) => [span*t,side*track+dy,
      west.base+(east.base-west.base)*t+trackHeight-cableDrop(t)+h];
    for (let i=0;i<panels;i++) {
      const t=i/panels, u=(i+1)/panels;
      for (const dy of ropes) beam(cableAt(t,dy),cableAt(u,dy),.105,.105,cable);
      beam(cableAt(t,0,.58),cableAt(u,0,.58),.089,.089,steel);
    }
    // The two long diagonal stays meet over midspan. The smaller
    // crossed members below them taper toward the two stations.
    const head=i=>[i?span-6.45:6.45,side*9.86,
      (i?east.base+east.height:west.base+west.height)-hangerDrop];
    const hanger=t=>cableAt(t,0,1.65);
    // Attach the crossing stays to the frames below the observatories.
    // Interpolate each lattice node on the actual diagonal from the
    // opposite tower so that its end cannot hang free in the air.
    const upperChord=t=>{
      const source=t<.5?1:0;
      const a=head(source),b=hanger(1-source);
      const f=(t*span-a[0])/(b[0]-a[0]);
      return a.map((v,i)=>v+(b[i]-v)*f);
    };
    beam(head(0),hanger(1),.25,.25,steel);
    beam(head(1),hanger(0),.25,.25,steel);
    for (let i = 0; i < panels; i++) {
      const t0 = i / panels, t1 = (i + 1) / panels;
      if (i > 0) beam(upperChord(t0), hanger(t1), .116, .116, pale);
      if (i + 1 < panels) beam(upperChord(t1), hanger(t0), .116, .116, pale);
    }
    for (const source of [0, 1]) {
      const start = head(source);
      for (const ratio of light ? [.10, .25, .40] : [.08, .11, .22, .25, .32, .39, .44]) {
        beam(start, upperChord(source ? 1 - ratio : ratio), .147, .147, steel);
      }
    }
    // Open-bottom overhead frames, with occasional transverse lattice
    // ties. The slot between the two lower shoes clears the car hanger.
    for (let i=1;i<panels;i++) {
      const [x,y,z]=cableAt(i/panels);
      box(x,y,z+1.65,.22,3.71,.21,steel);
      for (const s of [-1,1]) {
        box(x,y+s*1.65,z+.75,.18,.18,1.89,steel);
        box(x,y+s*1.25,z-.16,.48,.98,.2,steel);
        if (!light) beam([x,y+s*1.65,z+1.08],[x,y+s*.99,z+1.65],.11,.11,pale);
      }
      if (!light) {
        box(x,y,z+1.22,.1,.12,.85,steel);
        box(x,y,z+.8,.31,.44,.23,cable);
      }
      if (side>0 && i%4===2) {
        const reach=y-1.65;
        for (const h of [1.05,1.63]) box(x,0,z+h,.18,2*reach,.13,pale);
        const count=light?12:24;
        const joint=j=>[x,reach*(2*j/count-1),z+(j%2?1.05:1.63)];
        for (let j=0;j<count;j++) beam(joint(j),joint(j+1),.09,.09,steel);
      }
    }

  }
  // Each car has its own number and a small local bounding sphere.
  // The static mesh is never rewritten as the cars move.
  function finish(name,material,instances=0) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('_confidence', new THREE.Float32BufferAttribute(
      new Float32Array(positions.length / 3).fill(1), 1));
    geometry.computeVertexNormals();
    applyFairFinish(geometry, material, building.id);
    const mesh = instances ? new THREE.InstancedMesh(geometry,material,instances) : new THREE.Mesh(geometry, material);
    mesh.name = 'context:fair:sky-ride-1933'+name;
    mesh.castShadow = mesh.receiveShadow = true;
    positions.length=colors.length=0;
    return mesh;
  }
  const metal=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.76});
  const towers=finish('',metal);
  local=true;
  const shell=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.61,side:THREE.DoubleSide});
  const cars=Array.from({length:fleet},(_,i)=>{
    rocket(0,0,0,i+1);
    return finish(':rocket:'+(i+1),shell);
  });
  confidence?.patch(metal);
  confidence?.patch(shell);
  // A separate transparent draw keeps the lower window band open to
  // the panorama, including the far bank when seated inside the cabin.
  const glaze=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.24,
    transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
  glaze.forceSinglePass=true;
  color.setHex(glass);
  for (const s of [-1,1]) for(const t of [-1,1]) {
    const panel=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
      new THREE.Vector3(i*3.23,s*1.49,-3.045+t*(.52+windowHalf)+j*windowHalf));
    face(panel,0,1,2,3);
  }
  const windows=finish(':glazing',glaze,fleet);
  windows.castShadow=false;
  windows.boundingSphere=new THREE.Sphere(new THREE.Vector3((west.e+east.e)/2,west.base+trackHeight,-(west.n+east.n)/2),span/2+40);
  windows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  confidence?.patch(glaze);
  towers.fairService=skyService(west,east,span,ground,(i,e,n,z,yaw)=>{
    const car=cars[i];
    car.position.set(e,z,-n);
    car.rotation.y=yaw;
    car.updateMatrix();
    windows.setMatrixAt(i,car.matrix);
    if(i===fleet-1)windows.instanceMatrix.needsUpdate=true;
  });
  return [towers,...cars,windows];
}
