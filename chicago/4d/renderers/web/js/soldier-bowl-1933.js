// SPDX-License-Identifier: GPL-3.0-or-later
// The 1932 aerial shows light radial aisles crossing the dark seating. The
// field-side cuts at the two tangents and south axis come from Sanborn 1.
// The seat count, cross passage and dimensions between those controls are estimates.
const mix = ([e,n],[x,z],u) => [e+(x-e)*u,n+(z-n)*u];
const span = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const rows = 44, passage = 18, front = 1.219;
const plank = [0x886744,0x816347,0x917351,0x846648];
const nosing = 0xd6ccb5, stringer = 0xb3a994, shadow = 0x554a3e;

// Split the banks only where their section changes. The two halves of a
// curved aisle share a radial edge, even through the turn at the south end.
function sections(j, length) {
  const pieces = [];
  let start = 0;
  const add = (end, kind) => {
    if (end > start) pieces.push([start,end,kind]);
    start = end;
  };
  const long = j === 1 || j === 26;
  const end = station => {
    if (station === 0 || station === 26) return [0,'bank'];
    if (station === 1 || station === 13 || station === 25) return [2.65/length,'gate'];
    if (station%2 === 0) return [.78/length,'aisle'];
    return [0,'bank'];
  };
  const [left, first] = end(j-1), [right, last] = end(j);
  add(left,first);
  if (long) for (let k=0;k<16;k++) {
    const center=(k+.5)/16;
    add(center-.96/length,'bank');
    add(center+.96/length,'aisle');
  }
  add(1-right,'bank');
  add(1,last);
  return pieces;
}

export function drawBanks(inside, outside, top, {walk,wall,lid,covered,apron}) {
  const rise = (top-front)/rows;
  // The two colonnades occupy the outer part of the original footprint.
  // Pull the rear walk in front of them. The seats flare out at the open
  // north end and towards the centre of the south curve.
  function reach(s) {
    const t = Math.min(s,26-s);
    if (t < 1) return .64 + .29*Math.max(0,1-t/.52);
    return .64 + .29*Math.min(1,(t-1)/3);
  }
  for (let j=1;j<inside.length;j++) {
    const side = u => {
      const a=mix(inside[j-1],inside[j],u), b=mix(outside[j-1],outside[j],u);
      const rear=reach(j-1+u), dist=span(a,b);
      // Leave a flight at the field edge and a level lateral passage.
      const edge=2.12/dist, aisle=1.95/dist, step=(rear-edge-aisle)/rows;
      const at=v=>mix(a,b,v);
      return {
        foot:t=>at(edge*t),
        row:(r,after=r>=passage)=>at(edge+r*step+(after?aisle:0)),
        rim:v=>at(1-v/dist)
      };
    };
    const strips = sections(j,span(inside[j-1],inside[j]));
    for (let i=0;i<strips.length;i++) {
      const [u,v,kind]=strips[i], a=side(u), b=side(v);
      const stairs=kind==='aisle', gate=kind==='gate';
      const start=gate?12:0;
      const step=walk.flight([a.foot(0),b.foot(0),b.rim(0),a.rim(0)]);
      const deck=(quad,y,tint)=>{
        lid(...quad,y,tint);
        step(quad[0],quad[1],y);
      };
      const tread=(l,r,L,R,lo,y,tint)=>{
        wall(l,r,lo,y,stringer);
        deck([l,r,R,L],y,tint);
      };
      if (stairs) {
        for (let k=0;k<7;k++) {
          const y=front*(k+1)/7;
          tread(a.foot(k/7),b.foot(k/7),a.foot((k+1)/7),b.foot((k+1)/7),
            k===0?-.3:front*k/7,y,nosing);
        }
      } else if (gate) {
        // A short recessed entrance with its own jambs, lintel and dark back.
        // No through passage is inferred behind the wall.
        const l=a.row(start), r=b.row(start), y=front+start*rise;
        deck([a.foot(0),b.foot(0),r,l],.045,0xad9e86);
        wall(l,r,-.25,y-.42,0x302e29);
        wall(l,r,y-.42,y,0xc2b397);
        walk.wall([l,r]);
      } else {
        apron(a.foot(0),b.foot(0),front);
        walk.wall([a.foot(0),b.foot(0)]);
        deck([a.foot(0),b.foot(0),b.row(0),a.row(0)],front,0xc3b9a3);
      }
      // Side faces next to an aisle, field entrance or the open north end.
      const cheek=(s,reverse,other)=>{
        const panel=(l,r,lo,y)=>reverse?wall(r,l,lo,y,stringer):wall(l,r,lo,y,stringer);
        if (other==='aisle') {
          panel(s.foot(0),s.foot(1),-.15,front);
          return;
        }
        if (other==='gate'||!other) {
          const n=other?12:rows;
          panel(s.foot(0),s.foot(1),-1.2,front);
          for(let k=0;k<n;k++) {
            panel(s.row(k,k>passage),s.row(k+1,k>=passage),-1.2,front+(k+1)*rise);
          }
          if(!other) panel(s.row(rows),s.rim(0),-1.2,top);
          walk.wall([s.foot(0),other?s.row(n):s.rim(0)]);
        }
      };
      if (!stairs && !gate) {
        if (i>0 || j===1) cheek(a,true,strips[i-1]?.[2]);
        if (i<strips.length-1 || j===26) cheek(b,false,strips[i+1]?.[2]);
      }
      for (let k=start;k<rows;k++) {
        const lo=front+k*rise, y=lo+rise, upper=k>=passage;
        const l=a.row(k), r=b.row(k), L=a.row(k+1,upper), R=b.row(k+1,upper);
        if (k===passage) deck([a.row(k,false),b.row(k,false),r,l],lo,0xc5bca7);
        if (stairs) {
          const m=mix(l,L,.5), n=mix(r,R,.5);
          tread(l,r,m,n,lo,lo+rise/2,nosing);
          tread(m,n,L,R,lo+rise/2,y,nosing);
          wall(l,m,lo+rise/2,y,stringer);
          wall(n,r,lo+rise/2,y,stringer);
        } else {
          // Continuous bench planks with a dark setback under the front edge.
          // Leave the front of each concrete terrace exposed for the footway.
          tread(l,r,L,R,lo,y,0x9d9586);
          const f=mix(l,L,.57), g=mix(r,R,.57);
          const back=mix(l,L,.97), far=mix(r,R,.97);
          const tint=plank[(j*3+i+Math.floor(k/4))%plank.length];
          wall(f,g,y,y+.29,shadow);
          wall(f,g,y+.29,y+.355,0x684932);
          // Each .355 m bench face exceeds the walking step limit. The
          // walking surface blocks a shortcut through the planks and
          // leaves the concrete footway clear alongside the row.
          deck([f,g,far,back],y+.355,tint);
          step(back,far,y);
          wall(far,back,y+rise,y+.355,0x654f3a);
          wall(back,f,y,y+.355,0x73583d);
          wall(g,far,y,y+.355,0x73583d);
        }
      }
      const gallery=[a.row(rows),b.row(rows),b.rim(0),a.rim(0)];
      deck(gallery,top,0xc1b7a4);
      // Keep the upper passage open through the projecting porticos.
      if (!covered(mix(a.rim(.32),b.rim(.32),.5))) {
        const l=a.rim(.32),r=b.rim(.32);
        wall(l,r,top,top+.82,stringer);
        wall(b.rim(0),a.rim(0),top,top+.82,stringer);
        lid(l,r,b.rim(0),a.rim(0),top+.82,nosing);
        walk.wall([l,r]);
      }
    }
  }
}
