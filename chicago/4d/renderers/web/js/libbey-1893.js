// SPDX-License-Identifier: GPL-3.0-or-later
import { roofFlag } from './roof-cloth-1893.js';
import { lettering } from './fair-signs-1893.js';

// Libbey Glass on the 1893 Midway. The Field Museum's GN90799d_CON_198w
// and the southeast Conkey photograph show the factory as built. Both
// show round lights and a tall stack in place of the design's arched wing.
export function drawLibbey(record, datum, bottom, {light, vertex, strip, slab, decks, walkEdges}) {
  const [lot]=record.parts;
  const [nw,sw,se]=lot.pts;
  const W=Math.hypot(se[0]-sw[0],se[1]-sw[1]);
  const D=Math.hypot(nw[0]-sw[0],nw[1]-sw[1]);
  const pi=Math.PI, signs=[-1,1], axis=17.18;
  const wall='#f3e6ca', trim='#fff6df', stone='#d3c5a9', shadow='#ab957b';
  const dark='#292522', sash='#5b5e56', bronze='#a37541', sky='#637980';
  const roof='#929991', seam='#697269', tile='#757e78', brick='#8b523f';
  const flagRed='#ad4437', blue='#32476a';

  // Looking north at the entrance, x runs east and z north. Rotating the
  // local frame lets the same openings return around each tower.
  let side=0;
  function xy(x,z) {
    const u=(side===0?x:side===1?W-z:side===2?W-x:z)/W;
    const v=(side===0?z:side===1?x:side===2?D-z:D-x)/D;
    return [sw[0]+u*(se[0]-sw[0])+v*(nw[0]-sw[0]),sw[1]+u*(se[1]-sw[1])+v*(nw[1]-sw[1])];
  }
  function put([x,z,y],tint) { vertex(xy(x,z),datum+y,tint); }
  function face(tint,p,q,r,s) {
    put(p,tint); put(q,tint); put(r,tint);
    if (s) { put(p,tint); put(r,tint); put(s,tint); }
  }
  function panel(l,r,z,y,h,tint) {
    strip(xy(l,z),xy(r,z),datum+y,datum+h,tint);
  }
  function shell(pts,y,h,tint,cover=tint) {
    pts.forEach((p,i)=>strip(p,pts[(i+1)%pts.length],datum+y,datum+h,tint));
    if (cover) slab(pts,datum+h,cover);
  }
  function block(l,r,f,t,y,h,tint,cover) {
    shell([xy(l,f),xy(r,f),xy(r,t),xy(l,t)],y,h,tint,cover);
    if (y>.01) face(tint,[l,f,y],[l,t,y],[r,t,y],[r,f,y]);
  }
  function glass(l,r,z,y,h,door=false,tint=sash) {
    const u=(door?113:1)/256,v=u+109/256;
    const p=xy(l,z), q=xy(r,z);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+y,tint,v,0);vertex(q,datum+h,tint,v,1);
    vertex(p,datum+y,tint,u,0);vertex(q,datum+h,tint,v,1);vertex(p,datum+h,tint,u,1);
  }
  function ring(x,z,r,n) {
    const row=[];
    for (let i=0;i<n;i++) {
      const theta=(2*i+1)*pi/n;
      row.push(xy(x+r*Math.cos(theta),z+r*Math.sin(theta)));
    }
    return row;
  }
  function profile(x,z,n,courses,cap=false) {
    let row;
    courses.forEach(([h,r,color],k)=>{
      const next=ring(x,z,r,n);
      if (row) for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(row[i],row[j],datum+courses[k-1][0],datum+h,color,next[j],next[i]);
      }
      row=next;
    });
    if (cap) slab(row,datum+courses.at(-1)[0],cap);
  }

  function opening(x,z,y,h,w,bar=true) {
    glass(x-w,x+w,z,y,h);
    panel(x-w-.09,x+w+.09,z-.04,y-.08,y+.045,trim);
    const hh=h-(h-y)*.29;
    panel(x-w,x+w,z-.056,hh-.044,hh+.042,stone);
    if (!light) {
      panel(x-w-.07,x+w+.07,z-.038,h,h+.078,shadow);
      for (const s of signs) {
        const edge=x+s*w;
        panel(edge-.049,edge+.049,z-.03,y,h,trim);
      }
      if (bar) panel(x-.042,x+.042,z-.06,y,h,stone);
    }
  }

  function sign(text,x,z,y,w,h,style) {
    const point=([u,v,d])=>[u,d,v];
    lettering((c,a,b,p,q)=>face(c,point(a),point(b),point(p),point(q)),
      text,x,y,z,w,h,dark,style);
  }

  // The narrow, widely spaced capitals on the central panel have their
  // own proportions. Coordinates follow the 50-unit cap height and the
  // letter positions on the Field Museum's straight-on view.
  function nameplate() {
    const p=(u,v)=>[axis+(u-123)*.029,.222,8.89+v*.03];
    const stroke=(l,r,b,t,dx=0)=>face(dark,p(l,b),p(r,b),p(r+dx,t),p(l+dx,t));
    stroke(0,5,0,50);
    stroke(5,27,0,5);
    stroke(41,46,0,50);
    for (const x of [70,119]) {
      stroke(x,x+5,0,50);
      for (const y of [0,22.5,45]) stroke(x+5,x+14,y,y+5);
      for (const center of [13.75,36.25]) {
        const n=light?6:10;
        const arc=(i,r)=>p(x+14+r*Math.sin(i*pi/n),center-r*Math.cos(i*pi/n));
        for (let i=0;i<n;i++) face(dark,arc(i,13.75),arc(i+1,13.75),arc(i+1,8.75),arc(i,8.75));
      }
    }
    stroke(170,175,0,50);
    for (const y of [0,22.5,45]) stroke(175,y===22.5?185:197,y,y+5);
    stroke(221,226,0,19);
    stroke(221,226,18,50,-11);
    stroke(221,226,18,50,11);
    stroke(241,247,0,6);
  }

  // In the Conkey photograph the lower sash pairs sit directly under
  // the circular lights. The continuous lettering turns the east corner.
  function wing(l,r,z,centers,label) {
    for(const [y,h,c] of [[.09,.62,stone],[.60,.74,trim],[3.94,4.16,stone],
      [4.12,4.23,trim],[7.86,7.94,shadow],[7.94,8.06,trim],[9.21,9.38,shadow],[9.38,9.52,trim]]) {
      panel(l,r,z-.10,y,h,c);
    }
    for (const x of centers) {
      for (const s of signs) opening(x+s*.79,z-.04,.82,3.81,.42,false);
      const n=light?9:16;
      const edge=(i,r,t)=>[x+r*Math.cos(2*pi*i/n),z-t,6.25+r*Math.sin(2*pi*i/n)];
      for(let i=0;i<n;i++) {
        face(dark,[x,z-.038,6.25],edge(i,.67,.038),edge(i+1,.67,.038));
        face(i<n/2?shadow:trim,edge(i+1,.67,.038),edge(i,.67,.038),
          edge(i,.77,.135),edge(i+1,.77,.135));
        if(!light) face(wall,edge(i+1,.77,.135),edge(i,.77,.135),edge(i,.85,.035),edge(i+1,.85,.035));
      }
    }
    if(label) {
      const width=r-l-1.12, at=t=>l+.56+width*t;
      sign('LIBBEY',at(.172),z-.05,8.25,width*.344,.77,'block');
      sign('GLASS',at(.589),z-.05,8.25,width*.304,.77,'block');
      sign('CO.',at(.916),z-.05,8.25,width*.168,.77,'roman');
      for(const x of [at(.39),at(.787)]) {
        const rim=i=>[x+.105*Math.cos(i*pi/4),z-.05,8.64+.112*Math.sin(i*pi/4)];
        for(let j=0;j<8;j++)face(dark,[x,z-.05,8.64],rim(j),rim(j+1));
      }
    }
  }

  // The original mapped polygon remains a continuous paved foundation.
  shell(lot.pts,bottom-datum,.076,stone,wall);
  block(.84,50.8,8.04,D-.61,8.92,9.45,wall,seam);
  block(.84,axis-4.1,8.04,D-.61,.06,8.92,wall);
  block(axis+4.1,50.8,8.04,D-.61,.06,8.92,wall);
  block(axis-4.1,axis+4.1,20.73,D-.61,.06,8.92,wall);
  block(.62,51.03,7.87,D-.44,9.34,9.52,trim,roof);
  wing(33.64,50.8,8.04,[36.74,41.83,46.96],true);
  side=1;
  wing(8.04,26.01,W-50.8,[10.75,14.52,18.65,22.98],true);
  side=0;

  // A low louvred roof behind the parapet, with the rest of the service
  // elevation inferred from the working factory rather than a public front.
  for (side of [1,2,3]) {
    const l=side===1?26.01:side===2?W-50.8:.61;
    const r=side===1?D-.61:side===2?W-.84:D-8.04;
    const z=side===1?W-50.8:side===2?.61:.84;
    const n=Math.round((r-l)/3.85);
    for(let i=0;i<n;i++){
      const x=l+(i+.5)*(r-l)/n;
      if(i===2)glass(x-1.1,x+1.1,z-.026,.12,3.93,true,'#876548');
      else glass(x-.83,x+.83,z-.026,1.01,3.81);
      opening(x,z-.035,5.08,7.93,.88);
    }
    panel(l,r,z-.084,4.06,4.23,stone);
    panel(l,r,z-.07,8.78,9.04,trim);
  }
  side=0;
  function ridge(l,r,z,w) {
    block(l,r,z-w,z+w,9.49,10.51,seam,dark);
    for (const s of signs) {
      const x0=s<0?l:r, x1=s<0?r:l;
      const f=z+s*w;
      panel(x0,x1,f+s*.036,9.91,10.39,dark);
      panel(x0,x1,f+s*.063,10.1,10.18,roof);
      if (!light) for(let i=0;i<8;i++) {
        const x=l+(r-l)*(i+.43)/8;
        panel(x,x-s*.11,f+s*.067,9.88,10.42,stone);
      }
      face(tile,[x0,f,10.47],[x1,f,10.47],[x1,z,11.63],[x0,z,11.63]);
      face(dark,[x1,z+s*w,10.49],[x1,z-s*w,10.49],[x1,z,11.63]);
    }
  }
  ridge(27.4,42.7,12.89,2.37);
  ridge(4.32,46.5,36.69,4.97);
  ridge(4.32,46.5,46.63,4.95);

  function rail(l,r,z,y,h,n) {
    panel(l,r,z+.069,y,y+h,dark);
    panel(l,r,z,y,y+.13,wall);
    panel(l,r,z-.046,y+h-.15,y+h,trim);
    for(let i=0;i<=n;i++) {
      const x=l+(r-l)*i/n, w=i%6===0?.23:.058;
      panel(x-w,x+w,z-.018,y+.11,y+h-.12,wall);
    }
  }
  function band(l,r,z,y) {
    panel(l,r,z,y-.114,y,shadow);
    panel(l,r,z-.06,y,y+.137,trim);
  }
  // Southern face, four sash bays on each side and operable awnings to
  // the west. A dark clerestory shows above the balustrade in both views.
  block(4.63,29.63,1.54,8.04,3.32,10.13,wall,seam);
  block(4.63,axis-2.1,1.54,8.04,.06,3.32,wall);
  block(axis+2.1,29.63,1.54,8.04,.06,3.32,wall);
  block(27.71,33.51,5.46,8.47,.06,10.31,wall,seam);
  block(.84,6.35,5.46,8.61,.06,10.31,wall,seam);
  for (const s of signs) {
    const x=axis+s*8.18,l=x-3.34,r=x+3.34;
    for(let i=0;i<4;i++) {
      const u=l+(i+.5)*(r-l)/4;
      opening(u,1.49,.73,3.77,.448,false);
      opening(u,1.48,5.08,7.74,.53,false);
      if(s<0&&i!==0) {
        const h=i===2?5.24:5.65;
        face(stone,[u-.52,.894,h],[u+.52,.894,h],[u+.52,1.46,6.57],[u-.52,1.46,6.57]);
        panel(u-.52,u+.52,.894,h-.08,h,shadow);
      }
    }
    for(const y of [.69,4.09]) band(l,r,1.42,y);
    // Shallow projecting signboards leave the final period of CUT GLASS.
    // visible past the tower in the southeast view.
    block(l+.024,r-.024,1.245,1.64,7.958,9.566,wall,stone);
    for(const y of [7.94,9.51]) band(l,r,1.17,y);
    sign(s<0?'AMERICAN':'CUT GLASS.',x-(s<0 ? .219 : .083),1.18,8.426,s<0?5.31:5.51,.784);
    rail(l,r,1.46,9.91,.96,20);
    for(let i=0;i<=3;i++) {
      const u=l+(r-l)*i/3;
      block(u-.121,u+.121,2.22,2.48,10.11,12.69,trim);
    }
  }

  // Flared arch. Recess each course to leave a visibly deep opening.
  // Lens-shaped reliefs echo the carved ornament beside the name panel.
  function portal() {
    const l=12.32,r=22.04, spring=3.91, n=light?14:24;
    block(l,r,.94,3.2,3.32,11.29,wall,seam);
    block(l,axis-2.1,.94,1.54,.05,3.32,wall);
    block(axis+2.1,r,.94,1.54,.05,3.32,wall);
    block(l,r,.29,2.4,8.44,11.41,wall,stone);
    for(const s of signs) {
      const x=s<0?l:axis+2.25;
      const w=s<0?axis-2.25:r;
      block(x,w,.32,1.13,.061,4.1,stone);
      for(let i=0;i<6;i++)panel(x,w,.29,.28+i*.606,.32+i*.606,shadow);
      band(x,w,.2,3.99);
    }
    panel(axis-2.22,axis+2.22,.91,3.19,spring,dark);
    panel(axis-2.29,axis+2.29,.78,3.16,3.31,trim);
    // The tents obscure the inscription on the lower fascia.
    panel(axis-2.23,axis+2.23,.78,3.81,3.91,trim);
    const edge=(i,r,z)=>[axis+r*Math.cos(pi*i/n),z,spring+r*Math.sin(pi*i/n)];
    const courses=light?[[2.16,.86],[2.53,.68],[2.92,.61],[3.36,.42],[3.87,.33],[4,.26]]:
      [[2.16,.86],[2.32,.83],[2.45,.72],[2.57,.74],[2.76,.63],[2.94,.64],
        [3.05,.58],[3.27,.52],[3.39,.45],[3.62,.44],[3.74,.37],[3.87,.33],[4,.26]];
    for(let i=0;i<n;i++){
      face(dark,[axis,.86,spring],edge(i,2.16,.86),edge(i+1,2.16,.86));
      for(let j=1;j<courses.length;j++) {
        const inner=k=>edge(k,...courses[j-1]), outer=k=>edge(k,...courses[j]);
        face([shadow,trim,stone,wall][j%4],inner(i+1),inner(i),outer(i),outer(i+1));
      }
      const a=edge(i,4,.26), b=edge(i+1,4,.26);
      face(wall,b,a,[a[0],.32,8.46],[b[0],.32,8.46]);
      if (!light) for (const [r,z] of [[2.71,.565],[3.6,.345]]) {
        face(trim,edge(i+.68,r-.073,z),edge(i+.29,r-.073,z),
          edge(i+.29,r+.073,z),edge(i+.68,r+.073,z));
      }
    }
    for (const s of signs) {
      const u=axis+4*s,v=u+s*.86;
      panel(Math.min(u,v),Math.max(u,v),.26,spring,8.46,wall);
      if (!light) for(let i=0;i<3;i++) {
        const a=axis+s*(3.67-.5*i), b=6.52+.47*i;
        // Approximate the paired sprays of relief beside the arch.
        const leaf=(j,r,z)=>[a+r*Math.cos(j*pi/4),z,b+r*Math.sin(j*pi/4)];
        for(let j=0;j<8;j++) {
          face(stone,leaf(j-.5,.134,.242),leaf(j,.371,.223),leaf(j+.5,.134,.242),leaf(j,.046,.178));
          face(trim,leaf(j,.137,.176),leaf(j,.36,.224),leaf(j+.5,.134,.215));
        }
      }
    }
    for(let i=-6;i<=6;i++) {
      const u=i*.318;
      panel(axis+u-.035,axis+u+.035,.815,3.95,spring+Math.sqrt(2.16**2-u*u),shadow);
    }
    for(let j=0;j<7;j++) {
      const h=.034+j*.307, w=Math.sqrt(2.16**2-h*h);
      panel(axis-w,axis+w,.795,spring+h,spring+h+.05,stone);
    }
    nameplate();
    for(const s of signs) {
      const x=axis+s*4.23, y=9.66;
      const at=(i,r,z)=>[x+r*Math.cos(i*pi/7),z,y+r*Math.sin(i*pi/7)];
      for(let i=0;i<14;i++) {
        face(i<7?trim:shadow,at(i+1,.38,.172),at(i,.38,.172),at(i,.48,.26),at(i+1,.48,.26));
        if(!light)face(i<7?shadow:trim,at(i+1,.324,.26),at(i,.324,.26),at(i,.38,.172),at(i+1,.38,.172));
      }
    }
    band(l,r,.21,8.54);
    block(l-.27,r+.27,.082,2.78,10.91,11.19,trim);
    if(!light)for(let i=0;i<16;i++) {
      const x=l+(i+.5)*(r-l)/16;
      block(x-.093,x+.093,.155,.32,10.69,10.93,stone);
    }
    rail(l+.21,r-.21,.31,11.19,1,26);
  }
  portal();

  // T-4684. See LIBBEY-VESTIBULE.md. Retain the full outline for map
  // selection. Visitors can approach both counters and the viewing rail.
  function vestibule() {
    const ebony='#292126', wood='#69402e', lid='#96603a', linen='#f0e1ba';
    const steel='#43454a', iron='#2b2a2c', silver='#bbe2ea', facet='#629ba7';
    const aisle=1.14, stop=6.84;
    const local=(x,z)=>xy(axis+x,z);
    const box=(x,w,...rest)=>block(axis+x-w/2,axis+x+w/2,...rest);
    const plinth=(x,z,courses,color)=>profile(axis+x,z,light?8:12,courses,color);
    const corners=[local(-aisle,0),local(aisle,0),local(aisle,stop),local(-aisle,stop)];
    decks.push({id:record.id+':vestibule',kind:'terrace',pts:corners,y:datum+.076,noFall:true});
    walkEdges(lot,[corners[0],corners[3],corners[2],corners[1]],
      [corners[1],se,lot.pts[3],nw,sw,corners[0]]);
    // The street side of the gate has folded leaves inside the arch.
    for(const s of signs) {
      box(s*1.24,.12,.85,1.32,.076,3.18,wood);
      box(s*1.67,.86,.88,.97,2.08,3.16,ebony);
      box(s*1.67,.86,.814,.88,2.17,2.53,linen);
      sign(s<0?'10¢':'SOUVENIRS',axis+s*1.67,.806,2.28,s<0?.46:.78,s<0?.176:.13,'roman');
      box(s*1.65,.9,.88,2.62,.076,1.018,wood);
      box(s*1.62,.96,.796,2.66,1.018,1.081,lid);
      box(s*1.65,.76,.865,.88,.26,.86,lid);
      box(s*1.62,.96,2.64,6.86,.076,.86,ebony);
      box(s*1.62,.96,2.64,2.76,.86,3.18,ebony);
      // A short return from the crystal room. Alternating pale and
      // blue-grey facets model reflected light on the cut sides.
      for (let tier=0;tier<3;tier++) {
        const y=.91+tier*.535;
        box(s*1.625,.95,2.76,6.86,y-.05,y,ebony);
        box(s*1.159,.026,2.76,6.86,y-.042,y-.025,bronze);
        for(let j=0;j<6;j++) {
          const x=1.46*s,z=3.12+j*.62;
          if((j+tier)%2) {
            plinth(x,z,[[y,.09],[y+.032,.11,silver],[y+.165,.127,facet],
              [y+.269,.047,silver],[y+.368,.046,facet],[y+.39,.065,trim]],sky);
            if(!light)plinth(x,z,[[y+.39,.028],[y+.431,.06,silver],[y+.471,.016,trim]],facet);
          } else {
            plinth(x,z,[[y,.104],[y+.038,.115,trim],[y+.09,.067,facet],
              [y+.155,.168,silver],[y+.248,.207,facet],[y+.27,.21,trim],
              [y+.27,.195,trim],[y+.154,.11,silver]],sky);
          }
        }
      }
      for(const z of [2.83,4.67,6.78])box(s*1.193,.074,z-.037,z+.037,.86,3.18,ebony);
      box(s*1.61,.96,2.76,6.84,2.62,2.75,ebony);
    }
    // Flinn's price includes the souvenir. No second fare at the return.
    box(-1.62,.41,1.03,1.33,1.081,1.164,wood);
    for(const x of [-1.72,-1.52])box(x,.155,1.07,1.27,1.164,1.2,linen);
    box(-1.6,.117,.876,.936,1.081,1.088,linen);
    for(const [x,z] of [[1.46,.98],[1.85,1.24],[1.5,1.46]]) {
      box(x,.293,z-.114,z+.114,1.081,1.234,'#d4b37b');
      box(x,.009,z-.115,z+.115,1.083,1.237,wood);
      box(x,.295,z-.005,z+.005,1.083,1.236,wood);
    }
    // The spectator rail with a clear view of the working side.
    for(let i=-4;i<=4;i++)box(i*.28,.038,stop,stop+.055,.076,1.08,iron);
    for(const y of [.26,1.074])box(0,2.3,stop,stop+.083,y,y+.059,bronze);
    // Keep the cone directly under the chimney. Show the heavy pipe
    // running above the metal casing as in the Furnace Room photograph.
    const z=15.63;
    box(0,8.2,20.6,20.72,.076,8.92,ebony);
    // Paved work floor and a dark lining behind the shelves. Offset the
    // lining from the return wall to keep the two surfaces distinct.
    box(0,8.18,8.05,20.59,.076,.092,'#856956');
    for(const s of signs) {
      box(s*2.05,.06,2.65,6.86,.86,2.75,wood);
      for(const d of [9.01,12.14,15.32,18.48]) {
        box(s*4,.18,d,d+.22,.092,8.92,wood);
        box(s*3.98,.22,d-.01,d+.23,.092,.61,steel);
      }
    }
    for(const d of [1.33,2.67,4.67,6.75])box(0,4.19,d,d+.116,3.16,3.32,wood);
    if(!light) {
      for(let i=0;i<14;i++)box(0,8.18,8.22+i*.9,8.231+i*.9,.092,.097,iron);
      for(let i=-4;i<=4;i++)box(i*.88,.012,8.05,20.59,.092,.098,iron);
    }
    profile(axis,z,light?16:32,[[.076,2.52],[.34,2.52,iron],[.38,2.46,steel],
      [2.51,2.46,'#716760'],[2.65,2.56,steel],[2.84,2.56,iron],
      [3,2.42,stone],[8.99,1.16,'#bc9976']]);
    for(const y of [.67,2.3,3.43]) {
      const r=y<3?2.5:2.38;
      profile(axis,z,light?16:32,[[y,r],[y+.073,r,steel],[y+.088,r-.15,iron]]);
    }
    for(const i of [-1,0,1]) {
      box(i*1.18,.81,12.995,13.91,.8,1.99,iron);
      box(i*1.18,.694,12.978,13.03,.86,1.87,steel);
      box(i*1.18,.286,12.93,12.98,1.28,1.34,iron);
      if(!light)for(const h of [.96,1.72])box(i*1.18,.732,12.966,12.98,h,h+.044,bronze);
    }
    box(0,6.3,12.05,12.27,2.32,2.54,steel);
    for(const x of [-2.85,2.85])plinth(x,12.16,[[.076,.084],[2.39,.084,iron]]);
    // Iron slab on a wooden frame, with blowing rods at rest.
    for(const x of [-1.96,-.68])for(const d of [10.74,11.33])box(x,.09,d,d+.09,.092,.86,wood);
    box(-1.32,1.59,10.64,11.51,.86,.929,steel);
    for(const d of [10.81,11,11.21])box(-1.21,1.74,d,d+.025,.929,.954,iron);
  }
  vestibule();


  function shaft(x,z,y,top,w) {
    profile(x,z,light?4:7,light?[[y,w*1.15],[top,w,trim]]:
      [[y,w*1.29],[y+.13,w*1.29,stone],[y+.22,w,trim],[top-.21,w*.82,wall],
        [top-.13,w*1.36,stone],[top,w*1.38,trim]]);
  }

  function balcony(x,z,visible) {
    // Conkey shows pale projecting imposts and a deep
    // shadow inside all three arches. Bring the surround forward of
    // the dark backing, with a short vault over each opening.
    const front=z-(visible ? .207 : .039);
    panel(x-1.49,x+1.49,z-.032,14.12,15.25,dark);
    for(let i=-1;i<=1;i++){
      const u=x+i*.92;
      const edge=(j,r,d=front)=>[u+r*Math.cos(j*pi/6),d,15.21+r*Math.sin(j*pi/6)];
      for(let j=0;j<6;j++) {
        face(dark,[u,z-.039,15.21],edge(j,.363,z-.039),edge(j+1,.363,z-.039));
        if(visible) face(shadow,edge(j,.363),edge(j+1,.363),
          edge(j+1,.363,z-.039),edge(j,.363,z-.039));
        face(trim,edge(j+1,.363),edge(j,.363),edge(j,.46),edge(j+1,.46));
      }
    }
    for(let i=0;i<4;i++) {
      const u=x+(i-1.5)*.92;
      if(visible) {
        panel(u-.1,u+.1,front,14.18,15.21,trim);
        strip(xy(u-.1,z-.032),xy(u-.1,front),datum+14.18,datum+15.21,stone);
        strip(xy(u+.1,front),xy(u+.1,z-.032),datum+14.18,datum+15.21,stone);
        if(light) panel(u-.16,u+.16,front-.04,15.12,15.29,stone);
        else block(u-.16,u+.16,front-.04,z,15.12,15.29,stone,trim);
      } else {
        panel(u-.1,u+.1,z-.096,14.18,15.27,trim);
        panel(u-.16,u+.16,z-.132,15.12,15.29,stone);
      }
      if (!light) {
        block(u-.16,u+.16,z-.59,z+.03,13.22,13.37,trim);
        for(const s of signs){
          const a=u+s*.098;
          const p=[a,z-.53,13.28],q=[a,z-.01,12.55],r=[a,z-.01,13.28];
          if(s===1)face(stone,p,q,r);
          else face(stone,q,p,r);
        }
      }
      if(!light||visible) {
        face(wall,[u-.10,z-.01,12.55],[u+.10,z-.01,12.55],
          [u+.10,z-.53,13.28],[u-.10,z-.53,13.28]);
      }
    }
    // The corner nearest the camera in Conkey has a raised band
    // beside the arcade. Approximate its unresolved carving with
    // low folded leaves between the two projecting courses.
    if(visible) for(const s of signs) {
      const u=x+s*1.98;
      band(u-.43,u+.43,z-.052,14.99);
      band(u-.43,u+.43,z-.052,13.4);
      if(!light) for(let j=0;j<4;j++) {
        const p=(i,r,d)=>[u+r*Math.cos(i*pi/2),z-d,15.53+r*Math.sin(i*pi/2)];
        const tip=p(j,.348,.086),c=p(j,0,.136);
        face(trim,c,p(j-.5,.162,.033),tip);
        face(stone,c,tip,p(j+.5,.162,.033));
      }
    }
    // Both photographs show two rows of small square openings.
    // Recess the dark core and carry the pale balustrade around
    // the sides of the four balconies facing the public walks.
    const l=x-1.7,r=x+1.7,nose=z-.66,back=z-.535;
    band(x-1.76,x+1.76,z-.69,14.1);
    if(!visible) {
      block(l,r,nose,z+.12,13.34,14.18,wall,trim);
      if(!light) for(let j=-5;j<=5;j++) {
        const u=x+j*.29;
        for(const y of [13.47,13.82])panel(u-.063,u+.063,z-.68,y,y+.146,shadow);
      }
      return;
    }
    block(l,r,nose,z+.12,13.34,13.47,trim);
    block(l,r,nose,z+.12,14,14.18,wall,trim);
    panel(l,r,back,13.47,14,dark);
    strip(xy(l,z),xy(l,nose),datum+13.47,datum+14,wall);
    strip(xy(r,nose),xy(r,z),datum+13.47,datum+14,wall);
    panel(l,r,nose,13.63,13.84,wall);
    face(trim,[l,nose,13.84],[r,nose,13.84],[r,back,13.84],[l,back,13.84]);
    face(shadow,[l,back,13.63],[r,back,13.63],[r,nose,13.63],[l,nose,13.63]);
    for(const y of [13.47,13.84]) {
      let from=l;
      for(let j=-5;j<=5;j++) {
        const u=x+j*.29,a=u-.08,b=u+.08;
        panel(from,a,nose,y,y+.16,wall);
        if(!light) {
          strip(xy(a,nose),xy(a,back),datum+y,datum+y+.16,stone);
          strip(xy(b,back),xy(b,nose),datum+y,datum+y+.16,stone);
        }
        from=b;
      }
      panel(from,r,nose,y,y+.16,wall);
    }
  }

  function tower(x) {
    const z=3.25;
    const base=(w,lo,hi,t)=>block(x-w,x+w,z-w,z+w,lo,hi,t);
    base(2.41,.061,16.68,wall);
    base(2.54,3.99,4.2,trim);
    base(2.52,15.96,16.37,stone);
    base(2.96,16.33,16.64,trim);
    base(3.12,16.63,16.89,stone);
    base(2.36,16.85,17.72,wall);
    for(side of [0,1,2,3]) {
      const u=side===0?x:side===1?z:side===2?W-x:D-z;
      const v=(side===0?z:side===1?W-x:side===2?D-z:x)-2.41;
      const visible=side===0||side===1&&x>axis||side===3&&x<axis;
      if(visible) {
        for(const s of signs) {
          opening(u+s*.88,v-.04,.68,3.84,.47,false);
          if(!light) {
            for (const k of [-1,1]) {
              const edge=u+s*.88+k*.57;
              panel(edge-.056,edge+.056,v-.07,.68,3.87,trim);
            }
          }
        }
        band(u-2.41,u+2.41,v-.037,.57);
        for (const y of [5.32,9.3]) {
          opening(u,v-.08,y,y+2.73,.65);
          if(!light) {
            for(const s of signs) {
              const t=u+s*.79;
              panel(t-.098,t+.098,v-.09,y-.13,y+2.91,stone);
              const m=u+s*.936;
              panel(m-.077,m+.077,v-.15,y-.16,y+2.96,trim);
            }
            band(u-.98,u+.98,v-.092,y+2.9);
            band(u-.95,u+.95,v-.10,y-.18);
          }
        }
        if(!light)for(let j=0;j<6;j++) {
          const h=.84+j*.52;
          for(const s of signs){
            const a=u+s*1.49,b=u+s*2.41;
            panel(Math.min(a,b),Math.max(a,b),v-.06,h,h+.033,shadow);
          }
        }
      }
      balcony(u,v,visible);
      rail(u-1.93,u+1.93,v-.054,16.89,1.04,14);
      if(!light) for(let j=0;j<9;j++) {
        const a=u+(j-4)*.54;
        block(a-.113,a+.113,v-.33,v+.04,16.01,16.35,trim);
      }
    }
    side=0;
    // The open octagonal lantern has an arch between each pair of shafts.
    // Inner and outer curves share spring points with the impost.
    const n=8;
    const place=(i,r)=>[x+r*Math.cos((2*i+1)*pi/n),z+r*Math.sin((2*i+1)*pi/n)];
    profile(x,z,n,[[17.66,1.93],[17.98,1.95,trim]],stone);
    for(let i=0;i<n;i++) {
      const p=place(i,1.77),q=place(i+1,1.77);
      shaft(...p,17.91,19.73,.145);
      const count=light?4:8;
      const left=.5-.428,right=.5+.428;
      const edge=(t,r,h)=>[x+((1-t)*p[0]+t*q[0]-x)*r,z+((1-t)*p[1]+t*q[1]-z)*r,h];
      const arc=(j,r)=>edge(left+(right-left)*(.5+.5*Math.cos(pi*j/count)),r,
        19.71+.81*Math.sin(pi*j/count));
      for(let j=0;j<count;j++) {
        const a=arc(j,1.065),b=arc(j+1,1.065);
        face(wall,b,a,[a[0],a[1],20.86],[b[0],b[1],20.86]);
        face(shadow,a,b,arc(j+1,.85),arc(j,.85));
        if(!light) {
          const c=arc(j,.85),d=arc(j+1,.85);
          face(stone,c,d,[d[0],d[1],20.86],[c[0],c[1],20.86]);
        }
      }
      for(const [lo,hi] of [[0,left],[right,1]])face(wall,edge(lo,1.065,19.69),edge(hi,1.065,19.69),
        edge(hi,1.065,20.87),edge(lo,1.065,20.87));
    }
    profile(x,z,n,[[20.79,1.91],[20.99,2.13,trim],[21.14,2.19,stone],
      [21.32,2.32,seam],[25.36,.066,tile]],bronze);
    for(let j=1;j<=(light?4:12);j++) {
      const t=j/(light?5:13);
      const y=21.32+t*4.04,r=2.32-2.254*t;
      profile(x,z,n,[[y,r+.03],[y+.049,r+.015,seam]]);
    }
    if(!light)for(let i=0;i<n;i++){
      // Tile joints taper between the ridges of each octagonal face.
      const join=(t,r,h)=>{
        const a=place(i,r),b=place(i+1,r);
        return [(1-t)*a[0]+t*b[0],(1-t)*a[1]+t*b[1],h];
      };
      for(let j=0;j<7;j++) {
        const t=j/7,w=j===0 ? .047 : .019;
        face(j===0?roof:seam,join(t,2.344,21.32),join(t+w,2.344,21.32),
          join(t+w,.29,25),join(t,.29,25));
      }
    }
  }
  tower(3.25);
  tower(31.1);
  // The blowing room is covered by the low ribbed dome. The tapered
  // chimney rises out of a separate glazed and louvred monitor. Below
  // the cap a light chevron runs all around the dark shaft in both views.
  function furnace() {
    const x=axis,z=15.63,n=light?24:48;
    const at=(a,r,h)=>[x+r*Math.cos(a),z+r*Math.sin(a),h];
    const arc=(a,b,r,y,h,c)=>{
      face(c,at(a,r,y),at(b,r,y),at(b,r,h),at(a,r,h));
    };
    // The drum sits behind the gallery. Its wall stops inside the entry.
    profile(x,z,n,[[9.43,13.72],[10.24,13.72,stone],[12.56,13.72,sash],
      [12.83,14.49,dark],[13.06,14.67,seam]]);
    for(let i=0;i<24;i++){
      const a=i*pi/12;
      const u=x+13.88*Math.cos(a),v=z+13.88*Math.sin(a);
      profile(u,v,4,[[9.47,.168],[12.72,.168,trim]]);
      if(!light) {
        const left=at(a,13.93,10.04),right=at(a+pi/12,13.93,10.04);
        for(const [p,q] of [[left,right],[right,left]]) {
          const hi=[q[0],q[1],12.6],lo=[p[0],p[1],10.08];
          const b=[...hi],d=[...lo];
          b[2]-=.135;d[2]+=.135;
          if (p===left)face(stone,lo,b,hi,d);
          else face(stone,d,hi,b,lo);
        }
      }
    }
    // T-4576: on Full the dome's swell passes through a course between
    // each pair of the measured ones, so the low dome reads as a curve
    // and not as four cones.
    const courses=light?[[13.03,14.71],[14.24,13.37],[15.87,11.24],[17.44,8.68],
      [18.82,5.16],[19.44,4.72]]:
      [[13.03,14.71],[13.61,14.09],[14.24,13.37],[15.03,12.38],[15.87,11.24],[16.67,10.05],
       [17.44,8.68],[18.14,6.98],[18.82,5.16],[19.44,4.72]];
    profile(x,z,n,courses.map(([y,r])=>[y,r,roof]));
    for(let i=0;i<12;i++) {
      const a=i*pi/6;
      for(let j=1;j<courses.length;j++){
        const point=(k,d)=>{
          const [h,r]=courses[k];
          return at(a+d/r,r+.061,h+.021);
        };
        face(seam,point(j-1,-.069),point(j-1,.069),point(j,.069),point(j,-.069));
      }
    }
    profile(x,z,n,[[19.4,4.76],[19.56,4.81,trim],[21.84,4.82,dark],
      [22.05,5.14,stone],[22.21,5.23,seam],[24.39,1.29,tile]]);
    for(let i=0;i<24;i++){
      const a=i*pi/12;
      arc(a-.012,a+.012,4.94,19.51,21.89,wall);
      if(!light) {
        for (const h of [19.96,20.34,20.69,21.03])arc(a,a+pi/12,4.89,h,h+.065,seam);
        face(seam,at(a,5.29,22.21),at(a+.026,5.29,22.21),at(a,1.39,24.4));
      }
    }
    const m=light?12:24;
    profile(x,z,m,[[23.96,1.45],[28.92,1.01,brick],[29.09,1.087,stone],[29.91,.985,brick],
      [30.03,1.04,stone],[30.22,1.11,brick],[30.35,1.06,seam],[30.48,.93,brick]],dark);
    for(let i=0;i<12;i++) {
      const a=i*pi/6;
      for(const s of signs) {
        const top=at(a,1.049,29.95), low=at(a+s*pi/12,1.094,29.23);
        const t=[top[0],top[1],29.81],b=[low[0],low[1],29.09];
        if(s>0)face(trim,t,b,low,top);
        else face(trim,b,t,top,low);
      }
    }
  }
  furnace();

  // The photograph shows striped flags over the sign and a plain flag
  // at the west turret. Stars are represented by a field of 44 flecks.
  function mast(x,z,y,top,length=0,striped=false) {
    profile(x,z,light?4:6,[[y,.062],[top,.039,bronze]],bronze);
    if(!length)return;
    roofFlag(vertex,xy(x,z),xy(x+length,z+length*.186),datum+top-.26,length*.54,light,striped
      ? {colors:[flagRed,trim],bands:13,canton:blue,split:.5,stars:true}
      : {colors:[flagRed]});
  }
  mast(3.25,3.25,25.26,32.09,5.07);
  mast(31.1,3.25,25.26,31.88);
  mast(13.27,.72,11.28,20.4,5.27,true);
  mast(21.46,.72,11.28,20.4,5.23,true);
  mast(50.27,8.62,9.43,16.13);
  mast(49.78,14.72,9.43,15.12);
  mast(49.78,21.23,9.43,14.42);
}
