// SPDX-License-Identifier: GPL-3.0-or-later
// Chicago Tribune, 18 June 1893, "How to Get on Board." The differing
// sill heights fix the levels. The layouts, colours and fittings are
// estimates. See docs/RESEARCH/worlds-fairs/1893/FERRIS-WHEEL.md.
import { Vector3 } from 'three';
import { lettering } from './fair-signs-1893.js';
import { TOWER } from './ferris-steel-1893.js';

export function ferrisStation({access,e,n,base,box,beam,face,turned,light,levels,gateLeaf}) {
  const steel=0x454141, brass=0x8d7b57, rail=0x564a3f, board=0x8f7b64;
  const ivory=0xe9dfc6, trim=0xa3957a, green=0x5d675c, navy=0x263031;
  const {footprints=[],decks=[]}=access;
  const pt=(x,z)=>[e+x,n-z];
  const rect=(x,z,w,d)=>[pt(x-w/2,z-d/2),pt(x+w/2,z-d/2),pt(x+w/2,z+d/2),pt(x-w/2,z+d/2)];
  let serial=0;
  const PLAIN=0xe0dccf; // whitewashed boards and canvas: fair-materials-1893.js lays no panel joints on this tint
  function barrier(x,z,w,d,h,part=0) {
    const id=part ? 'ferris_wheel:'+part : 'ferris_wheel:rail:'+(++serial);
    const fp=part && footprints.find(p=>p.id===id);
    const site={id,pts:rect(x,z,w,d),top:base+h};
    if (fp) Object.assign(fp,site);
    else footprints.push(site);
  }
  const rod=(x,y,z,a,b,c,size,color)=>beam(new Vector3(x,y,z),new Vector3(a,b,c),size,color);
  function floor(id,x,z,w,d,h) {
    box(x,h-.083,z,w,.166,d,board);
    if (!light) {
      const count=Math.max(1,Math.round(d/.23));
      for (let k=0;k<count;k++) {
        const p=z-d/2+(k+.5)*d/count;
        box(x,h-.009,p,w-.05,.026,d/count-.009,k%3 ? 0x978369 : 0x9f8b71);
      }
    }
    decks.push({id,pts:rect(x,z,w,d),y:base+h,kind:'stairs',noFall:true});
  }
  function title(sign,text,x,y,z,width,height,color,font='block') {
    lettering((tint,...quad)=>{
      const vertices=quad.map(([u,h,v])=>[x+sign*u,h,sign*v]);
      const [a,b,c]=vertices;
      if (sign*((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<0) vertices.reverse();
      face(tint,...vertices);
    },text,0,y,z,width,height,color,font);
  }

  // The registered part IDs stay on the outer shoes of each tower; the passage between its legs is free.
  for (const s of [-1,1]) for (const t of [-1,1]) {
    for (const z of [TOWER.near,TOWER.farBase]) {
      const x=t*TOWER.halfBase, near=z===TOWER.near, d=near ? .66 : 1.5;
      barrier(x,s*z,near ? .9 : 1.3,d,near ? 2.4 : 5.2,!near && t<0 ? (s>0 ? 1 : 2) : 0);
      box(x,.13,s*z,near ? 1.1 : 1.5,.3,d,steel);
      if (!light) for (const a of [-.55,.55]) for (const b of near ? [0] : [-.5,.5]) box(x+a*(near ? .8 : 1),.31,s*z+b,.1,.1,.1,steel);
    }
    // a plain picket rail closes the two side arches beside the stairs
    const x=t*TOWER.halfBase, from=5.7, to=19.6, mid=(from+to)/2;
    barrier(x,s*mid,.16,to-from,1.15);
    for (const y of [.32,1.02]) box(x,y,s*mid,.055,.09,to-from,board);
    const count=light ? 7 : 64;
    for (let i=0;i<=count;i++) {
      const post=light || i%8===0;
      box(x,post ? .6 : .62,s*(from+(to-from)*i/count),post ? .11 : .026,post ? 1.2 : .86,post ? .11 : .07,post ? rail : board);
    }
  }
  // Low central enclosure stays below the lowest point of a passing car.
  barrier(0,0,36,10.42,1.42,3);
  box(0,.65,0,36,1.46,10.42,0x72543f);
  box(0,1.38,0,36,.08,10.42,0x54483e);
  for (const s of [-1,1]) {
    for (const x of [-2.4384,2.4384]) {
      box(x,1.99,s*4.945,.37,2.01,.21,steel);
      box(x,2.85,s*4.97,.56,.46,.255,brass);
    }
    for (const h of [1.55,4.145]) box(0,h,s*4.572,5.04,.092,.192,steel);
    // Metal kick plates and gate leaves in front of each car. Doorways
    // remain closed to visitors while the carriages move through them.
    for (const t of [-1,1]) for (let j=0;j<levels.length;j++) {
      const {x:offset,floor:top}=levels[j];
      const x=t*(j===0 ? 2.57 : offset), center=t*offset;
      const w=[4.87,2.59,3.44][j], z=5.155;
      const id='ferris_wheel:platform:'+s+':'+t+':'+j;
      const count=Math.ceil(top/.171), rise=top/count;
      const landing=7.94, depth=(s>0 ? [.34,.29,.255] : [.385,.38,.36])[j];  // the street photograph shows sky where a longer south flight would stand
      const runs=Array.from({length:count},(_,k)=>depth+(j>0 && k===Math.floor(count/2) ? .72 : 0));
      const length=runs.reduce((a,b)=>a+b,0);
      // A solid line of deck polygons, exactly matching the tread noses.
      floor(id,x,s*(z+landing)/2,w,landing-z,top);
      barrier(x,s*(z+.097),w,.195,top+1.13);
      for (const side of [-1,1]) {
        const post=center+side*.703;
        const end=x+side*w/2;
        box(post,top+.575,s*(z+.1),.11,1.15,.145,steel);
        box(post,top+1.181,s*(z+.1),.138,.112,.166,brass);
        const width=Math.abs(post-end);
        for (const y of [.17,.62,1]) box((post+end)/2,top+y,s*(z+.12),width,.073,.076,green);
        gateLeaf(t<0 ? 2-j : 3+j, s, side, post, s*(z+.093), () => {
          box(center+side*.346,top+.48,s*(z+.093),.677,.87,.096,green);
          box(center+side*.346,top+.49,s*(z+.151),.529,.657,.026,trim);
          box(center+side*.346,top+.49,s*(z+.168),.462,.59,.022,ivory);
          box(center+side*.346,top+.965,s*(z+.137),.69,.079,.154,rail);
        });
      }
      let p=landing;
      const marks=[[z,top],[landing,top]];
      for (let k=0;k<count;k++) {
        const d=runs[k], h=top-(k+1)*rise;
        if (k<count-1) floor(id+':tread:'+k,x,s*(p+d/2),w,d,h);
        box(x,h+rise*.5,s*(p+.023),w,rise,.046,board);
        box(x,h+rise-.023,s*(p+.044),w,.046,.091,trim);
        p+=d;
        if ((k+1)%4===0 || k===count-1 || d>.5 || runs[k+1]>.5) marks.push([p,h]);
      }
      for (const side of [-1,1]) {
        const edge=x+side*(w/2-.064);
        barrier(edge,s*(z+(landing+length-z)/2),.158,landing+length-z,top+1.15);
        for (let k=0;k<marks.length;k++) {
          const [u,h]=marks[k];
          box(edge,(h+1.085)/2,s*u,.124,h+1.085,.124,steel);
          box(edge,h+1.115,s*u,.145,.08,.145,brass);
          if (!k) continue;
          const [v,b]=marks[k-1];
          for (const [dy,size,tint] of [[-.079,.19,board],[.53,.068,steel],[1.04,.104,rail]]) {
            rod(edge,h+dy,s*u,edge,b+dy,s*v,size,tint);
          }
          if (!light) for (let m=1;m<4;m++) {
            const level=h+(b-h)*m/4;
            box(edge,level+.49,s*(u+(v-u)*m/4),.052,1.04,.052,green);
          }
          if (h>1.12) rod(edge,.13,s*u,edge,b-.139,s*v,.081,steel);
        }
      }
    }
    floor("ferris_wheel:porch:"+s,0,s*15.41,10.3,5.7,.092);
    for (const t of [-1,1]) {
      const x=t*4.76;
      // Flanking gatehouses leave a central aisle and both lines open.
      // Recess the ticket sash into the gatehouse. The photo's temporary
      // screen hides the lower entrance, so these fittings are estimates.
      box(x,1.528,s*17.16,1.02,3.056,.87,green);
      for(const h of [-1,1]) box(x+h*.45,1.528,s*17.795,.12,3.056,.4,green);
      box(x,.735,s*17.795,.78,1.47,.4,green);
      box(x,2.88,s*17.795,.78,.352,.4,green);
      box(x,2.124,s*17.609,.786,1.18,.029,navy);
      box(x,1.487,s*17.902,1.132,.113,.632,trim);
      box(x,2.972,s*17.41,1.252,.209,1.687,rail);
      for(const offset of [-.414,.414]) {
        box(x+offset,2.124,s*18.015,.083,1.219,.115,trim);
      }
      box(x,2.509,s*17.888,.801,.064,.091,trim);
      box(x,2.109,s*17.888,.801,.043,.091,rail);
      for(const offset of [-.24,0,.24]) {
        const foot=offset===0 ? 2.11 : 1.538;
        box(x+offset,(foot+2.7)/2,s*17.875,.028,2.7-foot,.038,brass);
      }
      if(!light) {
        for(const y of [.26,1.39]) box(x,y,s*18.028,1.066,.062,.126,rail);
        for(const side of [-1,1]) {
          box(x+side*.39,.815,s*18.008,.054,1.071,.045,trim);
          for(const offset of [.08,.16,.32]) box(x+side*offset,2.313,s*17.879,.019,.39,.021,brass);
          rod(x+side*.354,1.512,s*18.163,x+side*.354,1.179,s*17.941,.057,rail);
        }
      }
      if (s<0) title(s,'50¢',x,.913,18.021,.753,.341,ivory);
      barrier(x,s*17.391,1.09,1.38,3.1);
    }
    for (const x of [-4,0,4]) {
      box(x,.571,s*17.29,.14,1.142,.139,steel);
      box(x,1.163,s*17.29,.175,.092,.175,brass);
      box(x,.751,s*15.83,.089,.102,2.92,steel);
      box(x,.407,s*15.83,.062,.074,2.92,green);
      box(x,.381,s*14.37,.113,.762,.11,steel);
      barrier(x,s*15.83,.18,3.058,1.214);
    }
  }

  // Louvred east engine enclosure. The newspaper places the engine
  // below grade. Its housing and the adjacent service booth are inferred.
  box(20.459,1.361,0,4.82,2.742,7.879,green);
  barrier(20.459,0,4.82,7.879,2.82);
  box(20.459,2.81,0,5.05,.169,8.16,steel);
  for (const s of [-1,1]) {
    box(20.459,1.46,s*3.973,3.913,1.746,.095,navy);
    for (let j=0;j<10;j++) box(20.459,.733+j*.164,s*4.04,3.95,.052,.176,trim);
  }
  for (const z of [-3.12,-1.55,0,1.55,3.12]) {
    box(22.89,1.524,z,.09,1.684,1.28,navy);
    for (let j=0;j<8;j++) box(22.959,.815+j*.196,z,.17,.055,1.307,trim);
  }

  // The striped canopy and dark, three-line board at the right of the
  // historical street photograph. Keep it off the diagonal fork.
  const x=20.97;
  barrier(x,9.57,5.178,5.284,3.43);
  box(x,1.605,9.57,5.178,3.21,5.284,0xd9c298);
  box(x,3.261,9.57,5.61,.164,5.68,rail);
  for (const sign of [-1,1]) {
    const p=x+sign*1.371;
    box(p,1.251,12.234,1.513,2.53,.121,rail);
    box(p,1.214,12.309,1.306,2.37,.064,green);
    box(p,2.07,12.35,1.091,.372,.021,navy);
  }
  for (let i=0;i<15;i++) {
    const p=x+(i-7)*.365, color=i%2?ivory:0xa84839;
    rod(p,3.11,12.21,p,2.662,13.37,.362,color);
    box(p,2.412,13.42,.365,.267,.082,color);
  }
  // The dark board stands on a slim pole just outside the fence, and reads over its cap. The plate fixes its
  // width (2.7 m) and height against the fence.
  {
    const q=24.62, m=7.45, k=.58;
    rod(m-1.2,0,q-.06,m-1.2,4.3,q-.06,.06,rail);
    box(m,3.57,q,2.68,1.44,.06,navy);
    const sign=(text,dx,y,w,h)=>title(1,text,m+dx,y,q+.04,w,h,ivory,'sans');
    sign('CLOSETS',0,3.77,3.9*k,.74*k); sign('AND',.1,3.47,.95*k,.28*k); sign('WASH ROOMS',0,2.97,4.2*k,.62*k);
  }
  // The street photograph sets a tall ornamental lamp behind the fence: a fluted iron post, a leafy
  // collar, a clear pear-shaped globe in its frame and a pale crown.
  {
    const lx=10.5, lz=23.5, sides=light?8:14;
    const turn=(rings,tint)=>turned(lx,lz,rings,sides,tint);
    const iron=0x8b9188, pearl=0xf3efdf;
    turn([[0,.34],[.18,.34],[.24,.27],[.95,.24],[1.02,.29],[1.12,.29],[1.2,.17],[1.5,.13],[6.02,.1]],iron);
    turn([[6.02,.1],[6.06,.19],[6.12,.19],[6.16,.11],[6.24,.11],[6.28,.17],[6.34,.17],[6.4,.11],[6.52,.13],[6.62,.25],[6.74,.2],[6.84,.27],[6.92,.17],[6.95,0]],iron);
    turn([[6.94,.07],[7.05,.15],[7.3,.25],[7.5,.27],[7.72,.22],[7.95,.13],[8.16,.11],[8.16,0]],pearl);
    for(let i=0;i<4;i++){ const a=(i+.5)*Math.PI/2, c=Math.sin(a), d=Math.cos(a);
      for(const [h0,r0,h1,r1] of [[6.86,.24,7.35,.34],[7.35,.34,7.9,.31],[7.9,.31,8.32,.24]]) rod(lx+c*r0,h0,lz+d*r0,lx+c*r1,h1,lz+d*r1,.032,iron); }
    turn([[8.28,0],[8.28,.27],[8.34,.38],[8.48,.38],[8.52,.33],[8.66,.35],[8.78,.45],[8.86,.45],[8.9,.36],[8.98,.2],[9.06,.05],[9.1,0]],ivory);
    barrier(lx,lz,.7,.7,1.1);
  }

  // The street fence on the south side, where riders came out: pale upright boards under a dark cap
  // with a row of lamps, and the painted hoarding. The photograph shows one unbroken wall with a single
  // narrow picket gate beside the hoarding. All six exit stairs come down behind it. Words the crowd or
  // the picture's edge cut off are completed from the parts that show.
  const z=24.4, pale=PLAIN, gate=[-2.2,-.7];
  function fence(x0,x1,z,sign) {
    const mid=(x0+x1)/2, w=x1-x0;
    barrier(mid,z,w,.16,2.55);
    box(mid,1.24,z,w,2.42,.05,pale);
    box(mid,2.5,z,w+.04,.13,.2,rail);
    box(mid,1.2,z+sign*.035,w,.05,.03,0xb3ab99);
    for (const y of [.5,2]) box(mid,y,z-sign*.06,w,.11,.07,rail);
    const posts=Math.max(1,Math.round(w/2.4));
    for (let i=0;i<=posts;i++) box(x0+w*i/posts,1.25,z-sign*.08,.1,2.5,.1,rail);
    if (light) return;
    for (let x=x0+.16;x<x1;x+=.16) { const q=z+sign*.029, p=[[x-.006*sign,.05,q],[x+.006*sign,.05,q],[x+.006*sign,2.43,q],[x-.006*sign,2.43,q]]; face(0xbfb8a8,...p); }
    for (let x=x0+.5;x<x1;x+=1.5) { box(x,2.62,z,.035,.12,.035,steel); box(x,2.73,z,.075,.1,.075,ivory); }
  }
  function hoarding(mid,z,sign,width) {
    box(mid,1.83,z+sign*.05,width,1.16,.03,ivory);
    const at=z+sign*.075, line=(text,y,w,h,font)=>lettering((tint,...quad)=>{
      const pts=quad.map(([u,g,v])=>[mid+sign*u,g,sign*v]);
      const [a,b,c]=pts;
      if (sign*((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<0) pts.reverse();
      face(tint,...pts);
    },text,0,y,Math.abs(at),w,h,0x322928,font);
    line('FERRIS WHEEL',1.8,width-.35,.54,'block');
    line('HEIGHT 264 FEET. 36 CARS SEATING CAPACITY',1.56,width-.35,.15,'sans');
    line('TWO 1000 HORSE POWER REVERSIBLE ENGINES',1.32,width-.35,.15,'sans');
  }
  fence(-22,gate[0],z,1); fence(gate[1],21.2,z,1);
  // the gate stands open, its leaf of white pickets folded back inside the fence
  {
    const hx=gate[1]-.06, leaf=1.32, t=1.25, dx=-Math.cos(t), dz=-Math.sin(t);
    for (const h of [.35,1.75]) rod(hx,h,z-.14,hx+dx*leaf,h,z-.14+dz*leaf,.07,ivory);
    for (let i=0;i<=(light?4:11);i++) { const u=leaf*i/(light?4:11); rod(hx+dx*u,.12,z-.14+dz*u,hx+dx*u,2.1,z-.14+dz*u,.055,ivory); }
    for (const q of gate) box(q,1.34,z,.16,2.68,.2,rail);
  }
  hoarding(-5.75,z,1,5.75);
  // Two long boards stand along the cap by the lamp, one lettered and one too pale to read. The
  // lettered one is cut by the lamp post; its last word is completed from the parts that show.
  box(11.1,2.83,z-.06,2.2,.5,.04,PLAIN); box(14.3,2.83,z-.06,4.1,.5,.04,PLAIN);
  title(1,'PARISIAN CONFECTIONS',11.1,2.72,z-.035,2.05,.24,navy,'sans');
  // Behind the boards, a gabled tent: broad stripes on its near slope at the north end, plain canvas
  // beyond, a white front with a dark opening, and a dark gable toward the street. The camera sets it
  // three metres farther east, where the last stair comes down; its back is ours.
  {
    const l=11.95, r=14.55, mid=(l+r)/2, n=12.3, f=19.5, eave=3.7, top=5.1, out=.22, stripe=0x77736a, black=0x2c2a27;
    barrier(mid,(n+f)/2,r-l,f-n,eave);
    box(mid,.06,(n+f)/2,r-l,.12,f-n,board);
    const both=(tint,...q)=>{ face(tint,...q); face(tint,...q.reverse()); };
    const wall=(tint,a,b,c,d)=>face(tint,a,b,c,d);
    const bays=light?8:16, step=(f-n)/bays;
    for (let i=0;i<bays;i++) {
      const a=n+i*step, b=a+step, k=Math.floor((a-n+.01)/.9), tint=a<n+4.4&&k%2 ? stripe : PLAIN, droop=.05*Math.sin(Math.PI*(i+.5)/bays);
      both(tint,[l-out,eave-.1-droop,a],[l-out,eave-.1-droop,b],[mid,top,b],[mid,top,a]);
      both(k%2&&a<n+4.4 ? stripe : PLAIN,[mid,top,a],[mid,top,b],[r+out,eave-.1,b],[r+out,eave-.1,a]);
      both(tint,[l-out,eave-.38-droop,a],[l-out,eave-.38-droop,b],[l-out,eave-.1-droop,b],[l-out,eave-.1-droop,a]);
    }
    // the front toward the fork: canvas walls either side of a counter
    for (const [a,b] of [[n,n+1.5],[n+3.1,f]]) wall(PLAIN,[l,.1,a],[l,.1,b],[l,eave,b],[l,eave,a]);
    wall(PLAIN,[l,.1,n+1.5],[l,.1,n+3.1],[l,1,n+3.1],[l,1,n+1.5]);
    wall(black,[l+.5,1,n+1.4],[l+.5,1,n+3.2],[l+.5,eave,n+3.2],[l+.5,eave,n+1.4]);
    box(l-.1,1.03,n+2.3,.5,.06,1.7,rail);
    wall(black,[l-.02,1.5,n+.45],[l-.02,1.5,n+.95],[l-.02,2.7,n+.95],[l-.02,2.7,n+.45]);
    for (const q of [n+.06,n+1.5,n+3.1,f-.06]) box(l+.02,eave/2,q,.1,eave,.1,rail);
    // ends and back
    wall(black,[l,.1,f],[r,.1,f],[r,eave,f],[l,eave,f]); face(black,[l,eave,f],[r,eave,f],[mid,top-.04,f]);
    wall(PLAIN,[r,.1,n],[l,.1,n],[l,eave,n],[r,eave,n]); face(PLAIN,[r,eave,n],[l,eave,n],[mid,top-.04,n]);
    wall(PLAIN,[r,.1,f],[r,.1,n],[r,eave,n],[r,eave,f]);
  }
  // the same board repeated by the ticket side, beyond the last stair
  fence(18.2,22.6,-21,-1);
  hoarding(20.4,-21,-1,4.25);
}
