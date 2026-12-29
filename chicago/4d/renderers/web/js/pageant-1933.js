// SPDX-License-Identifier: GPL-3.0-or-later
import { facadeFrame } from './exhibition-facades-1933.js';

// Wings of a Century. April Sanborn images 4–5 and Official Guide pp. 46,
// 220. The open playing area and the tracks in front of it face the lake.
const cream='#f4ead4', pearl='#fff8e6', blue='#387d89', dark='#234955';
const ochre='#dfa537', wood='#855238', post='#624634', iron='#343b3b';
const mix=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));

export function drawPageant(record,datum,bottom,api) {
  const {strip,slab,vertex,light}=api;
  const frame=facadeFrame(datum,api);

  // Beam following a line in plan, with independently raised ends.
  function bar(a,b,width,y0,y1,h,tint) {
    const {xy,w}=frame(a,b);
    const p=xy(0,width/2), q=xy(w,width/2), r=xy(w,-width/2), s=xy(0,-width/2);
    const face=(l,m,n,o,u,v,z,t)=>{
      vertex(l,u,tint); vertex(m,v,tint); vertex(n,z,tint);
      vertex(l,u,tint); vertex(n,z,tint); vertex(o,t,tint);
    };
    face(p,q,q,p,y0,y1,y1+h,y0+h);
    face(r,s,s,r,y1,y0,y0+h,y1+h);
    face(p,q,r,s,y0+h,y1+h,y1+h,y0+h);
    if (!light) {
      face(s,r,q,p,y0,y1,y1,y0);
      strip(q,r,y1,y1+h,tint);
      strip(s,p,y0,y0+h,tint);
    }
  }

  function box({xy},x0,x1,d0,d1,lo,hi,tint,top=tint) {
    const p=xy(x0,d1), q=xy(x1,d1), r=xy(x1,d0), s=xy(x0,d0);
    strip(p,q,lo,hi,tint);
    strip(q,r,lo,hi,tint);
    strip(r,s,lo,hi,tint);
    strip(s,p,lo,hi,tint);
    slab([p,q,r,s],hi,top);
  }

  // The 1933 View Book depicts four vertical, striped banners on the west.
  // The drawing gives the layout. The length and folds are estimates.
  function banners(rear) {
    const {w,xy}=rear;
    const stripes=['#f4c033',cream,blue,cream,'#e1a634',dark,pearl,'#4585a7'];
    for (let k=0;k<4;k++) {
      const x=w/2+(k-1.5)*5.2;
      const height=datum+17;
      box(rear,x-.072,x+.072,.18,.324,bottom,height+.32,iron);
      box(rear,x-.102,x+.102,.15,.354,height+.16,height+.38,ochre);
      if (api.flags) {
        api.flags.fly(xy(x+.06,.25),height,1.42,.71*14,cream,{sheet:3+k,rail:xy(x+1.06,.25)});
        continue;
      }
      const point=(t,j)=>{
        const offset=.25+.18*Math.sin(5*t+k+j*.27)*t;
        const y=height-.71*j+.65*t;
        return [xy(x+.06+t*1.42,offset),y];
      };
      const columns=light ? 1 : 4;
      for (let j=0;j<14;j++) {
        const tint=stripes[(j+2*k)%stripes.length];
        for (let i=0;i<columns;i++) {
          const p=point(i/columns,j+1), q=point((i+1)/columns,j+1);
          const r=point((i+1)/columns,j), s=point(i/columns,j);
          for (const [pos,y] of [p,q,r,p,r,s,r,q,p,s,r,p]) vertex(pos,y,tint);
        }
      }
    }
  }

  // Keystone-Mast kt9q2nc3xc shows a light top rail and vertical stiles
  // on dark, framed seat backs. Keep a shared support along each bank.
  // The spacing approximates the rhythm, not a documented seat count.
  function seatBack(row,l,r,top) {
    const lo=top+.115, hi=top+.39, trim='#c5a16e';
    if(light) {
      strip(row.xy(l,-.19),row.xy(r,-.19),lo,hi,wood);
      strip(row.xy(r,-.25),row.xy(l,-.25),lo,hi,post);
      slab([row.xy(l,-.19),row.xy(r,-.19),row.xy(r,-.25),row.xy(l,-.25)],hi,trim);
    } else {
      box(row,l,r,-.25,-.19,lo,hi,wood,trim);
      strip(row.xy(r,-.265),row.xy(l,-.265),hi-.038,hi,trim);
      const count=Math.round((r-l)/.56);
      for(let k=0;k<count;k++) {
        const x=l+(r-l)*k/count;
        strip(row.xy(x+.035,-.26),row.xy(x,-.26),lo,hi-.038,trim);
        strip(row.xy(x,-.178),row.xy(x+.035,-.178),lo,hi,post);
      }
    }
    for(let k=0;k<=4;k++) {
      const x=l+.25+(r-l-.50)*k/4;
      // Extend from the bench through the bottom of the back panel.
      if(!light)box(row,x-.036,x+.036,-.225,-.125,top,lo,post);
      else {
        strip(row.xy(x-.036,-.19),row.xy(x+.036,-.19),top,lo,post);
        strip(row.xy(x+.036,-.19),row.xy(x-.036,-.19),top,lo,post);
      }
    }
  }

  function audience() {
    // Four contiguous, slightly skew strips run from lakeside to the back.
    // Carry each tier height through to its last seat. Aisles rise between
    // blocks of benches, leaving the open timber bents visible at both ends.
    let previous=.43;
    for (const [tier,{pts,height_m:h}] of record.parts.entries()) {
      const [a,b,c,d]=pts;
      const rows=tier===3 ? 6 : 8;
      const point=(t,u)=>mix(mix(a,d,t),mix(b,c,t),u);
      const height=t=>datum+previous+(h-previous)*t;
      // The three 1.30 m gaps between the four bench blocks are public
      // aisles. Keep the same thirty treads in both detail modes.
      const edge=(t,bank,side)=>{
        const start=point(t,0), end=point(t,1);
        return mix(start,end,bank/4+side*.65/Math.hypot(end[0]-start[0],end[1]-start[1]));
      };
      for(let bank=0;bank<4;bank++) {
        const l=t=>edge(t,bank,bank===0?0:1);
        const r=t=>edge(t,bank+1,bank===3?0:-1);
        api.walkEdges(record.parts[tier],[l(0),r(0),r(1),l(1),l(0)]);
      }
      if(tier===record.parts.length-1) api.walkEdges(record.parts[tier],[d,c]);
      for (let j=0;j<rows;j++) {
        const t=j/rows, next=(j+1)/rows;
        const p=point(t,0), q=point(t,1), r=point(next,1), s=point(next,0);
        const top=height(next), y=top-.42;
        const lip=tier===0 && j===0 ? bottom : height(t)-.42;
        strip(p,q,lip,y,post);
        slab([p,q,r,s],y,'#c8a77b');
        for(let aisle=1;aisle<=3;aisle++) {
          const pts=[edge(t,aisle,-1),edge(t,aisle,1),edge(next,aisle,1),edge(next,aisle,-1)];
          api.decks.push({id:record.id+':aisle:'+aisle+':'+tier+':'+j,kind:'step',pts,y});
        }
        strip(q,r,y-.24,y,wood);
        strip(s,p,y-.24,y,wood);
        if (!light) {
          vertex(p,y-.10,post); vertex(r,y-.10,post); vertex(q,y-.10,post);
          vertex(p,y-.10,post); vertex(s,y-.10,post); vertex(r,y-.10,post);
          if (tier<record.parts.length-1 || j<rows-1) strip(r,s,y-.26,y-.10,post);
        }
        // The last bench needs clearance from the solid rear screen.
        const setback=tier===record.parts.length-1 && j===rows-1 ? .50 : .23;
        const row=frame(point(next-setback/rows,0),point(next-setback/rows,1));
        for (let bank=0;bank<4;bank++) {
          const l=row.w*bank/4+.65, m=row.w*(bank+1)/4-.65;
          seatBack(row,l+.05,m-.05,top);
          if (light) {
            row.panel(l,m,top-datum-.14,top-datum,wood,.20);
            strip(row.xy(m,-.20),row.xy(l,-.20),top-.14,top,wood);
            strip(row.xy(l+.18),row.xy(m-.18),y,top-.11,post);
            slab([row.xy(l,.20),row.xy(m,.20),row.xy(m,-.20),row.xy(l,-.20)],top,'#c07b43');
          } else {
            box(row,l,m,-.18,.20,top-.085,top,wood,'#c68b54');
            for (let k=0;k<5;k++) {
              const x=l+.3+(m-l-.6)*k/4;
              strip(row.xy(x,-.13),row.xy(x,.13),y,top-.08,post);
              strip(row.xy(x,.13),row.xy(x,-.13),y,top-.08,post);
              strip(row.xy(x-.045,.13),row.xy(x+.045,.13),y,top-.08,post);
            }
          }
        }
      }
      for (const u of [0,1]) {
        const start=point(0,u), end=point(1,u);
        bar(start,end,.21,height(0)-.61,height(1)-.61,.25,post);
        bar(start,end,.09,height(0)+.36,height(1)+.36,.08,cream);
        if (!light) bar(start,end,.06,height(0),height(1),.06,cream);
        const side=frame(start,end);
        for (let k=0;k<3;k++) {
          const x=side.w*k/3, y=height(k/3);
          box(side,x-.08,x+.08,-.08,.08,bottom,y-.39,post);
          box(side,x-.04,x+.04,-.04,.04,y-.39,y+.41,cream);
        }
        if (tier>0) {
          bar(start,end,.11,datum+.08,height(1)-.83,.15,wood);
          bar(start,end,.11,height(0)-.81,datum+.08,.15,wood);
        }
      }
      if (!light && tier<record.parts.length-1) {
        const support=frame(d,c);
        for (let k=1;k<10;k++) {
          const x=support.w*k/10;
          box(support,x-.09,x+.09,-.13,.06,bottom,datum+h-.47,post);
        }
        bar(d,c,.19,datum+h-.70,datum+h-.70,.22,post);
      }
      previous=h;
    }

    // Official View Book, leaf 43. A green foot and gold band run across
    // the pale promenade screen. Each end has two stepped, dark eaves.
    const {pts,height_m:h}=record.parts.at(-1);
    const rear=frame(pts[2],pts[3]);
    const {w,panel,ledge}=rear;
    banners(rear);
    box(rear,0,w,-.16,0,bottom,datum+h+.44,cream);
    panel(0,w,0,1.02,'#306b53',.02);
    panel(0,w,1.02,2.34,ochre,.02);
    ledge(0,w,2.34,2.42,post,.045);
    ledge(0,w,h+.34,h+.47,dark,.08);
    if(!light) for(let k=1;k<12;k++) {
      const x=w*k/12;
      panel(x-.012,x+.012,2.42,h+.34,'#d4c9ac',.018);
    }
    const span=w*.23;
    for(const x of [0,w-span]) {
      ledge(x,x+span,0,2.38,'#edba42',.14);
      ledge(x,x+span,2.38,2.57,'#273039',.81);
      ledge(x+.38,x+span-.38,2.57,2.97,cream,.42);
      ledge(x+.25,x+span-.25,2.97,3.13,'#273039',.62);
      if(!light) {
        // The illustration resolves five short horizontal marks under
        // the near eave. Only suggest their outline on the yellow face.
        const bays=5;
        for(let k=0;k<bays;k++) {
          const t=x+span*(k+.5)/bays;
          panel(t-.56,t+.56,1.93,2.09,'#805830',.155);
          ledge(t-.58,t+.58,2.09,2.16,'#966b39',.31);
        }
      }
    }
  }

  function track() {
    // Straight run between the turnouts on images 4–5. One pair of rails
    // embedded in the foreground, independent of the raised playing floor.
    // Extend the image 5 alignment across the registration gap. The two
    // sheets disagree by about 3.8 m at the north end (see PAGEANT.md).
    const f=frame(...record.track.axis);
    const half=record.track.width_m/2;
    const h=datum+.10;
    box(f,0,f.w,-half,half,bottom,h,'#998573','#ad9981');
    const spacing=light ? 1.32 : .66;
    for (let x=.2;x<f.w-.21;x+=spacing) {
      slab([f.xy(x,1.21),f.xy(x+.2,1.21),f.xy(x+.2,-1.21),f.xy(x,-1.21)],h+.012,post);
    }
    for (const d of [-.75,.75]) {
      box(f,0,f.w,d-.079,d+.079,h,h+.04,iron);
      box(f,0,f.w,d-.033,d+.033,h+.04,h+.088,'#66544d','#c9c9bc');
    }
  }

  function stage({pts,height_m:h,roof}) {
    // Round the corners within the traced apron without moving its returns.
    const outline=[];
    pts.forEach((v,i)=>{
      if (![6,7,8,11,12].includes(i)) {
        outline.push(v);
        return;
      }
      const a=mix(v,pts[i-1],.42), b=mix(v,pts[i+1],.42);
      const segments=light ? 2 : 5;
      for (let j=0;j<=segments;j++) {
        const t=j/segments;
        outline.push(mix(mix(a,v,t),mix(v,b,t),t));
      }
    });
    slab(outline,datum+h,roof);
    outline.forEach((a,i)=>{
      const b=outline[(i+1)%outline.length];
      strip(a,b,bottom,datum+.21,dark);
      strip(a,b,datum+.21,datum+h-.19,blue);
      strip(a,b,datum+h-.19,datum+h-.11,ochre);
      strip(a,b,datum+h-.11,datum+h,cream);
      if (!light) {
        const {w,ledge}=frame(a,b);
        for (let x=.3;x<w-.1;x+=1.22) ledge(x,x+.07,.21,h-.19,'#6ba1a4',.05);
      }
    });
    if (!light) {
      const {w,xy}=frame(pts[0],pts[1]);
      for (let d=.26;d<7.9;d+=.26) {
        slab([xy(.25,-d),xy(w-.35,-d),xy(w-.35,-d-.014),xy(.25,-d-.014)],datum+h+.014,'#ae8f66');
      }
    }

    // The two lecture stands occupy the shoulders on either side of the apron.
    const edge=frame(pts[1],pts[0]);
    // A low pale band with upright joints sits below the waterline in
    // the stereo. Keep this interpretation below the lecterns and leave
    // the returns clear. The spacing and construction are estimates.
    const y0=datum+h;
    const start=1.4, end=edge.w-start;
    box(edge,start,end,.1,.29,y0,y0+.37,cream,pearl);
    box(edge,start,end,.09,.3,y0+.37,y0+.41,'#d9c7a3',pearl);
    const divisions=Math.round((end-start)/2.5);
    for(let i=1;i<divisions;i++) {
      const x=start+i*(end-start)/divisions;
      strip(edge.xy(x-.018,.302),edge.xy(x+.018,.302),y0,y0+.37,'#a7977f');
    }
    for (const x of [14.7,32.5]) {
      const f=frame(edge.xy(x-.8,10),edge.xy(x+.8,10));
      const y=datum+h;
      box(f,0,1.6,-.66,.66,y,y+.14,dark);
      box(f,.17,1.43,-.28,.44,y+.14,y+1.12,cream);
      f.panel(.28,1.32,h+.24,h+1.03,blue,.455);
      box(f,.08,1.52,-.38,.52,y+1.12,y+1.21,ochre);
      if (!light) {
        for (const z of [.44,.57,.70]) f.panel(.40,1.20,h+z,h+z+.05,cream,.47);
        box(f,.76,.80,-.10,-.06,y+1.21,y+1.56,iron);
        box(f,.71,.85,-.13,-.03,y+1.53,y+1.68,dark);
      }
    }
    // The guide lists a band alongside the two lecture stands. Leave
    // the apron open and the water visible above the music desks.
    for (const sign of [-1,1]) for (let k=0;k<5;k++) {
      const x=edge.w/2+sign*(3.5+k*1.27);
      const y=datum+h;
      const desk=frame(edge.xy(x-.29,2.2),edge.xy(x+.29,2.2));
      box(desk,.09,.49,-.14,.14,y,y+.05,iron);
      box(desk,.26,.32,-.026,.026,y+.05,y+.91,iron);
      box(desk,0,.58,-.034,.034,y+.90,y+1.22,dark);
      if(!light)box(desk,-.02,.60,-.076,.08,y+.89,y+.927,ochre);
    }
    track();
  }

  function wing({pts,height_m:h,wall,roof}) {
    // Low plasterboard structures flank the apron. Keep their central faces
    // clear for scenery and turn the access doors toward the outer ends.
    const outer=record.id==='pageant_stage_north' ? 1 : 3;
    slab(pts,datum+h,roof);
    pts.forEach((a,i)=>{
      const b=pts[(i+1)%pts.length];
      const {w,panel,ledge}=frame(a,b);
      strip(a,b,bottom,datum+.22,dark);
      strip(a,b,datum+.22,datum+h,wall);
      // View Book: dark capping to the long scenic faces, a pale
      // stepped reveal where each wing meets the central platform.
      ledge(0,w,h-.23,h,dark,.12);
      if(!light)panel(0,w,h-.3,h-.23,post,.035);
      if (i===0 || i===2) {
        // The illustrated inner section is greener than the far end.
        const split=record.id==='pageant_stage_north' ? .41 : .59;
        const innerLeft=i===0 ? outer===1 : outer===3;
        const mid=w*(i===0 ? split : 1-split);
        panel(.64,mid,.22,h-.3,innerLeft ? '#29776c' : '#367b98',.022);
        panel(mid,w-.64,.22,h-.3,innerLeft ? '#367b98' : '#29776c',.022);
        panel(.64,w-.64,.22,.38,dark,.033);
        ledge(.48,.66,.22,h-.17,pearl,.085);
        ledge(w-.66,w-.48,.22,h-.17,pearl,.085);
        if (!light) {
          for (let k=1;k<18;k++) {
            const x=.64+(w-1.28)*k/18;
            panel(x,x+.026,.38,h-.30,'#326876',.04);
          }
        }
      } else if (i===outer) {
        const m=w/2;
        panel(m-1.28,m+1.28,0,2.82,dark,.04);
        for (const side of [-1,1]) {
          const x=m+side*.61;
          panel(x-.58,x+.58,.08,2.71,blue,.056);
          if (!light) panel(x-.40,x+.40,1.55,2.48,dark,.078);
        }
        ledge(m-1.51,m+1.51,2.82,2.96,ochre,.56);
      } else {
        panel(0,w,.22,h-.23,cream,.02);
        for(const x of [0,w-.76]) {
          ledge(x,x+.76,.22,h-.23,pearl,.20,cream);
          ledge(x+.18,x+.58,.22,h-.23,cream,.31,pearl);
        }
      }
    });
  }

  if (record.id==='pageant_grandstand') audience();
  else if (record.id==='pageant_stage') stage(record.parts[0]);
  else wing(record.parts[0]);
}
