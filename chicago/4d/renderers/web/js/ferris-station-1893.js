// SPDX-License-Identifier: GPL-3.0-or-later
// Chicago Tribune, 18 June 1893, "How to Get on Board." The differing
// sill heights fix the levels. The layouts, colours and fittings are
// estimates. See docs/RESEARCH/worlds-fairs/1893/FERRIS-WHEEL.md.
import { Vector3 } from 'three';
import { lettering } from './fair-signs-1893.js';

export function ferrisStation({access,e,n,base,box,beam,face,light,levels,gateLeaf}) {
  const steel=0x454141, brass=0xb68b46, rail=0x583828, board=0x9a6b47;
  const ivory=0xf3e6c8, trim=0xb49c73, green=0x526758, navy=0x263031;
  const {footprints=[],decks=[]}=access;
  const pt=(x,z)=>[e+x,n-z];
  const rect=(x,z,w,d)=>[pt(x-w/2,z-d/2),pt(x+w/2,z-d/2),pt(x+w/2,z+d/2),pt(x-w/2,z+d/2)];
  let serial=0;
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
        box(x,h-.009,p,w-.05,.026,d/count-.009,k%3 ? 0xb1855a : 0xb78a62);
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

  // The survey rectangles include the space between tower legs. Keep
  // the registered part IDs on solid shoes and free the two passages.
  for (const s of [-1,1]) for (const x of [-7.62,7.62]) {
    for (const z of [5.25,17.442]) {
      const part=x<0 && z>17 ? (s>0 ? 1 : 2) : 0;
      barrier(x,s*z,1.54,1.54,1.11,part);
      box(x,1.072,s*z,1.24,.137,1.24,steel);
      if (!light) for (const a of [-.48,.48]) for (const b of [-.48,.48]) {
        box(x+a,1.197,s*z+b,.108,.122,.108,brass);
      }
    }
    barrier(x*.939,s*11.3,.92,10.89,5.2);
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
      const landing=7.94, depth=[.385,.38,.36][j];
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
    // Partition the arched galleries away from the sloping tower legs.
    for (const x of [-5.25,5.25]) barrier(x,s*11.4,.29,12,3.28);

    // The near photograph resolves radial iron ribs on a shallow arch
    // rising to an angular ridge. The opposite shelter is inferred.
    const fascia=(t,top)=>{
      const a=t*Math.PI/2;
      return top ? [6.33*t,6.91-2.23*Math.abs(t),s*17.587]
                 : [5.25*Math.sin(a),4.11+1.59*Math.cos(a),s*17.587];
    };
    const sections=light ? 10 : 18;
    for (let i=0;i<sections;i++) {
      const t=i*2/sections-1;
      const a=fascia(t,false), b=fascia(t+2/sections,false);
      const c=fascia(t+2/sections,true), d=fascia(t,true);
      const color=i%2 ? 0x8e9b88 : 0x9da88f;
      // Split into triangles at the outer fan where the panel turns.
      if (s>0) face(color,a,b,c,d);
      else face(color,b,a,d,c);
      rod(...a,...b,.097,steel);
      rod(...c,...d,.088,green);
      rod(...a,...d,.069,steel);
      if (!light) box((d[0]+a[0])*.5,(d[1]+a[1])*.5,s*17.634,.094,.097,.055,brass);
    }
    // Pale horizontal lining on the flanks of the two entrance aisles.
    if (!light) for (const t of [-1,1]) {
      for (const z of [6.7,10.4,14.3]) {
        const x=t*5.14;
        box(x,1.687,s*z,.043,2.33,3.21,ivory);
        box(x-t*.029,1.686,s*z,.03,2.218,3.12,0x667d70);
        for (let i=0;i<10;i++) box(x-t*.052,.718+.211*i,s*z,.015,.018,3.078,green);
      }
    }
    // The dark slab-serif inscription is legible in the ground view.
    // Move it from the temporary screen onto a framed admission board.
    box(0,4.57,s*17.645,9.49,1.066,.19,ivory);
    for (const y of [4.028,5.112]) box(0,y,s*17.695,9.71,.109,.237,green);
    for (const x of [-4.73,4.73]) box(x,4.57,s*17.69,.115,1.12,.236,green);
    title(s,'FERRIS WHEEL',0,4.208,17.756,8.503,.718,0x322928);
    for (const t of [-1,1]) {
      const x=t*4.76;
      // Flanking gatehouses leave a central aisle and both lines open.
      box(x,1.528,s*17.36,1.02,3.056,1.27,green);
      box(x,2.124,s*18.006,.786,1.12,.075,navy);
      box(x,1.487,s*18.066,1.132,.113,.304,trim);
      box(x,2.972,s*17.41,1.252,.209,1.687,rail);
      for (const offset of [-.414,.414]) {
        box(x+offset,2.124,s*18.047,.083,1.219,.115,trim);
      }
      if (!light) {
        box(x,2.509,s*18.086,.801,.06,.061,trim);
        for (const offset of [-.22,0,.22]) box(x+offset,2.176,s*18.072,.022,1.099,.031,brass);
        for (const y of [.26,1.39]) box(x,y,s*18.028,1.066,.062,.126,rail);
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
  box(x,4.184,12.083,4.265,1.959,.151,navy);
  for (const y of [3.22,5.155]) box(x,y,12.106,4.373,.091,.196,trim);
  title(1,'CLOSETS',x,4.424,12.177,3.429,.569,ivory,'sans');
  title(1,'AND',x,4.079,12.177,1.05,.242,ivory,'sans');
  title(1,'WASH ROOMS',x,3.397,12.177,3.829,.486,ivory,'sans');
}
