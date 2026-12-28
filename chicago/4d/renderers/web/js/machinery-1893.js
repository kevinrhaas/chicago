// SPDX-License-Identifier: GPL-3.0-or-later
import { drawHoseReels } from './hose-reel-1893.js';
import { hallInterior } from './hall-interiors-1893.js';
// Machinery Hall. See the 1893 research notes and Official Views, plates 22
// and 25. The two public fronts share a loggia but have different porches.
export function drawMachinery(record, datum, bottom, {light, strip, vertex, slab, peak}) {
  const [hall] = record.parts;
  const [a,b,,d] = hall.pts;
  const len = p => Math.hypot(p[0]-a[0],p[1]-a[1]);
  const W=len(b), D=len(d), base=bottom-datum, pi=Math.PI;
  const ivory=hall.wall, trim='#fff8e8', stone='#d4c5ac', line='#ac9981';
  const back='#82705c', dark='#403935', ochre='#946c41';
  const metal='#6d7067', roof=hall.roof, rib='#606157', zinc='#b2b5a9', sash='#9ea8a2';
  const signs=[-1,1];

  // Looking at the current elevation, x runs to the right and z runs
  // inward. The surveyed wall at the Court is the northern edge a–b.
  let side=0;
  function xy(x,z) {
    const u=(side===0?x:side===1?W-z:side===2?W-x:z)/W;
    const v=(side===0?z:side===1?x:side===2?D-z:D-x)/D;
    return [a[0]+u*(b[0]-a[0])+v*(d[0]-a[0]),a[1]+u*(b[1]-a[1])+v*(d[1]-a[1])];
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
  function ring(x,z,r,n,depth=1) {
    const row=[];
    for (let i=0;i<n;i++) {
      const theta=(2*i+1)*pi/n;
      row.push(xy(x+r*Math.cos(theta),z+r*depth*Math.sin(theta)));
    }
    return row;
  }
  function profile(x,z,n,courses,cap=false,depth=1) {
    let row;
    courses.forEach(([h,r,color],k)=>{
      const next=ring(x,z,r,n,depth);
      if (row) for (let i=0;i<n;i++) {
        const j=(i+1)%n;
        strip(row[i],row[j],datum+courses[k-1][0],datum+h,color,next[j],next[i]);
      }
      row=next;
    });
    if (cap) slab(row,datum+courses.at(-1)[0],cap);
  }
  function statue(x,z,y,h,wings=false,depth=1) {
    // A draped silhouette, wider through the shoulders and at the hem.
    // T-4576: it was a six-sided post. Turn it on ten sides, thinner
    // from front to back, under a round head, with an arm at each side.
    // Staff white: the trim colour wears masonry courses (fair-photo-1893.js).
    const n=light?6:10, rows=levels=>levels.map(([a,b])=>[y+h*a,h*b,ivory]);
    profile(x,z,n,rows(light?[[0,.19],[.3,.15],[.56,.118],[.77,.185],[.835,.05]]:
      [[0,.2],[.05,.208],[.3,.162],[.52,.128],[.62,.122],[.7,.156],[.775,.19],[.812,.118],[.838,.046]]),
      false,depth*.7);
    profile(x,z,n,rows(light?[[.835,.04],[.885,.066],[.95,.062],[1,.024]]:
      [[.838,.04],[.866,.04],[.884,.058],[.915,.07],[.948,.069],[.976,.051],[1,.02]]),ivory,depth);
    if (!light) for (const s of signs)
      profile(x+s*.168*h,z-.02*h*depth,6,rows([[.47,.03],[.62,.037],[.765,.045]]),false,depth);
    if (wings) for (const s of signs) {
      const p=[x+s*.11*h,z,y+.56*h], q=[x+s*.44*h,z+.06*h,y+.92*h];
      const r=[x+s*.24*h,z+.12*h,y+.81*h];
      face(line,p,q,r);face(stone,r,q,p);
    }
  }
  function column(x,z,y,h,r,grand=false) {
    // T-4576: the gallery shafts were five-sided on Full and square on
    // Light, the great orders eight-sided. Enough sides to shade round.
    const n=grand?(light?8:14):(light?6:10);
    const levels=light||!grand ? [[y,r*1.35],[y+.57,r,stone],[h-.52,r*.8,ivory],[h,r*1.46,trim]] :
      [[y,r*1.4],[y+r*.79,r*1.4,stone],[y+r*1.21,r,trim],[h-r*1.4,r*.84,ivory],
       [h-r*.98,r*1.08,stone],[h-r*.24,r*1.45,trim],[h,r*1.47,ivory]];
    profile(x,z,n,levels);
    if (grand&&!light) {
      block(x-r*1.34,x+r*1.34,z-r*1.34,z+r*1.34,y,y+r*.6,stone);
      block(x-r*1.44,x+r*1.44,z-r*1.44,z+r*1.44,h-r*.27,h,trim);
    }
  }
  // The three bays behind the pavilion columns in plate 25. Only the
  // middle opening has a curved hood, with a second light above it.
  function galleryBay(x,t,center) {
    const w=center ? .98 : .83;
    glass(x-w,x+w,t-.04,6.62,10.03,center,dark);
    for (const s of signs) {
      const u=x+s*(w+.15);
      panel(u-.16,u+.16,t-.21,6.62,10.38,stone);
      if (!light) {
        // The two side openings meet at right angles. A projecting
        // jamb there would cut across the return's glazing.
        if (center) {
          const a=xy(x+s*w,t-.04), b=xy(x+s*w,t-.21);
          strip(s>0?b:a,s>0?a:b,datum+6.62,datum+10.09,back);
        }
        panel(u-.045,u+.045,t-.24,6.62,10.38,trim);
      }
    }
    panel(x-w-.31,x+w+.31,t-.23,10.03,10.38,ivory);
    if (!center) panel(x-1.31,x+1.31,t-.29,10.34,10.56,stone);
    else if (light) panel(x-1.68,x+1.68,t-.42,10.34,10.56,stone);
    else block(x-1.68,x+1.68,t-.42,t,10.34,10.56,stone,trim);
    if (!center) return;
    glass(x-1.13,x+1.13,t-.04,12.62,15.24,false,dark);
    panel(x-1.29,x+1.29,t-.23,12.44,12.64,stone);
    if (!light) for (const s of signs) {
      const u=x+s*1.23;
      panel(u-.12,u+.12,t-.15,12.64,15.3,stone);
      panel(u-.25,u+.25,t-.27,12.39,12.71,trim);
    }
    const n=light?6:10;
    const arc=(j,r,d)=>[x+r*Math.cos(j*pi/n),t-d,10.55+r*Math.sin(j*pi/n)];
    for(let j=0;j<n;j++) {
      face(stone,arc(j,1.33,.27),arc(j,1.6,.43),arc(j+1,1.6,.43),arc(j+1,1.33,.27));
      if (!light) {
        face(line,arc(j,1.6,.43),arc(j,1.6,0),arc(j+1,1.6,0),arc(j+1,1.6,.43));
        face(trim,arc(j,1.17,.19),arc(j,1.33,.22),arc(j+1,1.33,.22),arc(j+1,1.17,.19));
      }
    }
    if (!light) {
      // A raised roundel in the tympanum.
      const rim=j=>[x+.42*Math.cos(j*pi/4),t-.18,11.09+.42*Math.sin(j*pi/4)];
      for(let j=0;j<8;j++) face(j<4?ivory:stone,rim(j),rim(j+1),[x,t-.36,11.09]);
    }
  }
  // Mirroring an ornament also reverses its winding. Keep the face
  // toward the viewer on each half of a swag or scroll.
  function relief(s,tint,p,q,r,t) {
    if (s>0) face(tint,p,q,r,t);
    else if (t) face(tint,t,r,q,p);
    else face(tint,r,q,p);
  }
  function galleryColumn(u,f) {
    // The six parapet posts align with the six shafts below. Two
    // adjoining galleries share a shaft and base at the corner.
    const z=1.65;
    if (u < (side%2?D:W)-z-.01) {
      column(u,z,light?6.49:7.24,16.56,.64);
      if(!light) {
        block(u-.68,u+.68,z-.68,z+.68,6.48,7.42,stone,trim);
        block(u-.70,u+.70,z-.70,z+.70,16.12,16.55,trim);
      }
    }
    profile(u,.64,4,light?[[20,.5],[20.84,.48,stone],[21.87,.05,trim]]:
      [[20,.51],[20.28,.52,trim],[20.42,.26,line],[21.04,.5,stone],
       [21.31,.25,ivory],[21.87,.06,trim]]);
    if(light) return;
    // Projecting swags and a pendant on each shaft.
    const p=(dx,d,h)=>[u+dx,z-.60+d,h];
    for(const s of signs) {
      const a=p(0,-.10,14.85), b=p(s*.37,.08,14.11), c=p(s*.51,.5,13.94);
      const lift=([x,z,h])=>[x,z,h+.29];
      relief(s,line,a,b,lift(b),lift(a));
      relief(s,line,b,c,lift(c),lift(b));
      relief(s,trim,lift(a),lift(b),p(s*.32,.22,14.53),p(0,.13,15.21));
      relief(s,stone,p(0,-.20,14.29),p(s*.11,.09,14.72),p(0,-.10,15.02));
      relief(-s,line,p(0,-.20,14.29),p(.25*s,.14,13.83),p(0,.11,13.18));
      relief(-s,trim,p(0,.12,15.49),p(.45*s,.34,15.13),p(0,-.21,14.78));
    }
    panel(u-.54,u+.54,f-.79,18.58,19.72,stone);
    panel(u-.45,u+.45,f-.83,18.69,19.63,trim);
    const rim=j=>[u+.36*Math.cos(j*pi/3),f-.87,19.15+.36*Math.sin(j*pi/3)];
    for(let j=0;j<6;j++) face(j<3?stone:line,rim(j),rim(j+1),[u,f-.99,19.15]);
  }
  function arcade(l,r,n,f,corner=false) {
    // T-4576: the long ground arcade turned each arch in six flats.
    const bay=(r-l)/n, t=5.25, count=corner?(light?6:14):(light?6:12);
    const shafts=corner?[l+.35,l+1.78,l+bay,r-bay,r-1.78,r-.35]:null;
    // Cut the arch through to a dark inner door. The outer fillet and
    // soffit follow the same curve. The raised gallery sits on its crown.
    panel(l,r,t,base,6.49,dark);
    panel(l,r,t,6.49,17.6,corner?'#a89987':'#5c5148');
    for (let i=0;i<n;i++) {
      const x=l+(i+.5)*bay, w=corner?(i===1?1.95:1.64):bay*.36, spring=corner?3.54:3.82;
      glass(x-w,x+w,t-.036,.04,4.72,true,'#82654a');
      if (corner) galleryBay(x,t,i===1);
      else glass(x-.99,x+.99,t-.04,7.01,12.64,false,'#847e6f');
      if (!light && !corner) {
        glass(x-1,x+1,t-.04,13.02,15.38,false,'#736c60');
        panel(x-1.13,x+1.13,t-.08,15.37,15.57,stone);
      }
      for (const s of signs) {
        const edge=x+s*w, end=x+s*bay/2;
        panel(Math.min(edge,end),Math.max(edge,end),f,base,6.20,ivory);
        strip(xy(edge,s<0?f:t),xy(edge,s<0?t:f),datum+base,datum+spring,back);
        if (!light) {
          panel(Math.min(edge,end),Math.max(edge,end),f-.065,spring-.12,spring+.12,trim);
          for (const level of [.81,1.64,2.45,4.49,5.22])
            panel(Math.min(edge,end),Math.max(edge,end),f-.025,level,level+.036,line);
        }
      }
      const at=(k,rr,z)=>[x+rr*Math.cos(pi*k/count),z,spring+rr*Math.sin(pi*k/count)];
      for (let j=0;j<count;j++) {
        const p=at(j,w,f),q=at(j+1,w,f);
        face(ivory,q,p,[p[0],f,6.2],[q[0],f,6.2]);
        face(back,p,q,at(j+1,w,t),at(j,w,t));
        if (!light) face(trim,q.map((v,k)=>k===1?v-.064:v),
          p.map((v,k)=>k===1?v-.064:v),at(j,w+.195,f-.064),at(j+1,w+.195,f-.064));
      }
      if (corner) {
        // Close-spaced balusters between the pedestals of each pair.
        const left=shafts[i+1]+.68, right=shafts[i+2]-.68;
        const posts=Math.round((right-left)/(light ? .52 : .29));
        for(let j=0;j<posts;j++) {
          const u=left+(j+.5)*(right-left)/posts;
          panel(u-.075,u+.075,f-.03,6.54,7.23,ivory);
          if(!light) panel(u-.11,u+.11,f-.06,6.62,6.83,stone);
        }
        if (!light) {
          // The upper band has dark fields of relief between the six
          // posts. Keep the paired scroll silhouettes, omit the carving.
          const mid=(left+right)/2, step=(right-left)/8;
          panel(left,right,f-.77,18.74,19.56,back);
          for (const s of signs) {
            const p=(du,h,d)=>[mid+s*du*step,f-d,h];
            relief(s,stone,p(0,19.13,.89),p(.99,18.77,.81),p(2.75,19.54,.82),p(1,19.53,.86));
            relief(s,ivory,p(1.28,18.77,.81),p(3.98,18.95,.8),p(3.26,19.56,.87),p(2.54,19.4,.9));
          }
          face(trim,[mid-.35,f-.91,19.16],[mid,f-.94,18.69],
            [mid+.35,f-.91,19.16],[mid,f-.94,19.61]);
          const crown=spring+w;
          face(stone,[x-.14,f-.09,crown+.04],[x+.14,f-.09,crown+.04],
            [x+.31,f-.16,6.15],[x-.31,f-.16,6.15]);
        }
      } else if (!light) {
        const left=l+i*bay;
        for(let j=0;j<6;j++){
          const xx=left+(j+.5)*bay/6;
          panel(xx-.06,xx+.06,f-.03,6.54,7.23,ivory);
        }
      }
    }
    if (corner) {
      // The outer pairs are close-set. The two free columns align with
      // the piers between the three arches below (plate 25).
      for (const u of shafts) galleryColumn(u,f);
      lettering('PALACE OF MECHANIC ARTS',11.9,.66,17.13,(u,y)=>[(l+r)/2+u,f-.22,y]);
    } else for (let i=0;i<=n;i++) {
      const u=l+i*bay;
      column(u,f+.63,6.39,16.56,.56);
      if (!light) {
        panel(u-.42,u+.42,f-.20,18.53,19.49,ivory);
        if (i%2) {
          panel(u-.33,u+.33,f-.23,17.16,17.81,line);
          panel(u-.21,u+.21,f-.26,17.27,17.70,ivory);
        }
        if (i>0 && i<n && !(i%2)) {
          profile(u,f+.07,4,[[19.22,.52],[19.93,.38,stone],[20.37,.23,trim],[22.67,.045,ochre]]);
        }
      }
    }
    // Readable portions of the north frieze in Goodyear 2226.
    if (!corner && side===0 && !light) {
      const west=l>W/2;
      const names=west?['JOULE','GIFFARD','MCCORMICK']:['FAIRBAIRN','MAUDSLAY'];
      names.forEach((name,j)=>{
        const u=(west?l:r)+(west?1:-1)*2*(j+1)*bay;
        lettering(name,name.length*.52,.66,17.16,(dx,h)=>[u+dx,f-.24,h]);
      });
    }
    block(l,r,f-.21,t,6.15,6.54,trim);
    panel(l,r,f-.23,7.17,7.31,ivory);
    block(l,r,f-.16,t,16.53,18.3,ivory);
    panel(l,r,f-.18,16.73,16.88,line);
    block(l,r,f-.35,t,18.24,18.56,trim);
    if (!corner) {
      panel(l,r,f-.10,18.56,19.46,stone);
      panel(l,r,f-.135,18.76,19.31,back);
      if (!light) for(let k=0;k<n*6;k++) {
        const x=l+(k+.5)*bay/6;
        panel(x-.092,x+.092,f-.17,18.75,19.33,ivory);
      }
      panel(l,r,f-.19,19.29,19.51,trim);
    }
  }

  // Each portal has two open belfries. Jackson's frontal view shows the
  // recessed arch, rustication, urns and tall taper ending in a figure.
  function belfry(x,z,north) {
    const pt=(k,r)=>[x+r*Math.cos(pi*k/4),z+r*Math.sin(pi*k/4)];
    const at=(a,b,j)=>[x+a*Math.cos(j*pi/2)-b*Math.sin(j*pi/2),
      z+a*Math.sin(j*pi/2)+b*Math.cos(j*pi/2)];
    const blockAt=(w,h,k,tint)=>block(x-w,x+w,z-w,z+w,h,k,tint);
    blockAt(4.11,26.5,27.43,ivory);
    blockAt(4.58,27.36,28.46,stone);
    // Four square piers leave a view through the first arch stage.
    for (const s of signs) for (const t of signs) {
      const u=x+s*2.67, v=z+t*2.67;
      block(u-1.25,u+1.25,v-1.25,v+1.25,28.43,36.2,ivory);
      if (!light) {
        for (let i=0;i<6;i++) {
          const y=28.8+i*1.11;
          block(u-1.34,u+1.34,v-1.34,v+1.34,y,y+.53,trim);
        }
      }
    }
    for (let i=0;i<4;i++) {
      const place=(a,b,h)=>[...at(a,b,i),h];
      const arc=(j,b)=>place(1.44*Math.cos(j*pi/6),b,33.44+1.44*Math.sin(j*pi/6));
      for (let j=0;j<6;j++) {
        const p=arc(j,-3.92),q=arc(j+1,-3.92);
        face(ivory,q,p,[p[0],p[1],36.23],[q[0],q[1],36.23]);
        face(line,p,q,arc(j+1,-2),arc(j,-2));
      }
      if (!light) {
        const rail=(a,h)=>place(a,-4.18,h);
        face(back,rail(-1.4,37.05),rail(1.4,37.05),rail(1.4,37.91),rail(-1.4,37.91));
        for(let j=-3;j<=3;j++) {
          const u=j*.38;
          strip(xy(...at(u-.094,-4.21,i)),xy(...at(u+.094,-4.21,i)),datum+37.04,datum+37.92,trim);
        }
      }
      if (!light) for (const s of signs) {
        const [u,v]=at(1.68*s,-4.09,i);
        column(u,v,28.44,33.61,.25);
      }
    }
    blockAt(4.26,35.95,36.42,line);
    blockAt(4.75,36.35,36.95,trim);
    blockAt(4.14,36.95,38.1,ivory);
    const n=8;
    if (!north) {
      blockAt(2.84,38.08,42.13,ivory);
      for (let j=0;j<4;j++) {
        strip(xy(...at(-.72,-2.88,j)),xy(...at(.72,-2.88,j)),datum+38.11,datum+40.7,dark);
        const [u,v]=at(3.13,3.13,j);
        if (light) profile(u,v,4,[[38,.26],[38.5,.45,stone],[39,.29,ivory],[39.8,.06,ochre]]);
        else {
          const p=(a,h)=>[...at(a,-2.96,j),h];
          face(trim,p(-1,40.6),p(1,40.6),p(0,41.46));
          block(u-.62,u+.62,v-.62,v+.62,38,42.44,stone);
          profile(u,v,6,[[42.42,.47],[43.48,.82,stone],[44.11,.39,trim],[45.09,.1,ochre]]);
        }
      }
      blockAt(3.24,42.1,42.55,trim);
    }
    const floor=north?38.08:42.52;
    const radius=north?3.03:2.38;
    for(let i=0;i<n;i++) {
      const [u,v]=pt(i,radius);
      const w=light?.59:.44;
      if (light) profile(u,v,4,[[floor,w],[46.3,w,ivory]]);
      else {
        column(u,v,floor,46.3,w);
        column(...pt(i+.32,radius),floor,46.3,.28);
      }
    }
    profile(x,z,n,light?[[46.12,3.29],[46.87,3.53,trim],[48.7,2.64,stone],
      [52.67,1.13,ivory],[56.07,.39,stone]] :
      [[46.12,3.29],[46.77,3.53,trim],[47.27,3.07,line],[48.02,3.12,ivory],
       [48.39,3.22,trim],[48.48,2.45,trim],[50.03,1.83,stone],[52.1,1.3,ivory],
       [52.54,1.67,line],[53,1.5,trim],[54.3,.80,stone],[55.26,.58,ivory],
       [55.62,.84,line],[56.13,.68,stone]],stone);
    if (!light) for(let i=0;i<n;i++) {
      const [u,v]=pt(i+.5,2.81);
      profile(u,v,5,[[48.17,.3],[48.97,.38,trim],[50.24,.042,stone]]);
    }
    statue(x,z,56.05,3.95,north);
  }

  // Stroke lettering follows the flat east lintel and the curved northern one.
  function lettering(text,width,h,y,locate) {
    if (light) return;
    const alphabet={
      A:'043064 1353',B:'04005061520252635404',C:'6100030464',D:'04004061634404',
      E:'60000464 0252',F:'600004 0252',H:'0004 0262 6064',I:'0060 3034 0464',
      G:'61001001131454636232',J:'0060 4043140302',K:'0004 600264',
      L:'000464',M:'0400326064',N:'04006460',O:'100103145463615010',P:'04005061625202',
      R:'04005061625202 3264',S:'600002626404',T:'0060 3034',U:'000314546360',
      W:'0014325460',X:'0064 0460',Y:'003260 3234',"'":'3021'
    };
    const pitch=width/text.length;
    for (let i=0;i<text.length;i++) {
      if (!alphabet[text[i]]) continue;
      for (const line of alphabet[text[i]].split(' ')) {
        const pos=k=>[(i+.155+.115*Number(line[k]))*pitch-width/2,y+h*(1-Number(line[k+1])/4)];
        for(let j=2;j<line.length;j+=2) {
          const [a,b]=pos(j-2),[c,d]=pos(j);
          const r=.035/Math.hypot(c-a,d-b), u=(b-d)*r, v=(c-a)*r;
          face(dark,locate(a-u,b-v),locate(c-u,d-v),locate(c+u,d+v),locate(a+u,b+v));
        }
      }
    }
  }
  function portico(x,north) {
    const center=north?11:12;
    const z=center-4.69;
    const width=20.5;
    block(x-width,x+width,z,z+12,9.47,26.54,ivory,roof);
    for(const [a,b] of [[x-width,x-1.64],[x+1.64,x+width]]) {
      block(a,b,z,z+.48,base,9.47,ivory);
      panel(Math.max(a,x-11.7),Math.min(b,x+11.7),z-.05,.28,9.47,dark);
    }
    // Leave the recessed aisle open between the two solid tower bases.
    for(const u of [x-width,x+10])
      block(u,u+10,z+.48,z+12,base,9.47,ivory);
    hallInterior('machinery',{vertex,light,xy,datum},x,.51,z,1.64,8.96);
    if (north) drawHoseReels({vertex,xy,datum,light},x,.51,z);
    for (const s of signs) {
      const u=x+s*(width-.27);
      block(u-.37,u+.37,5.16,z+.16,base,16.43,ivory);
    }
    panel(x-11.7,x+11.7,z-.05,9.47,16.02,dark);
    for (let j=-2;j<=2;j++) {
      const u=x+j*4.36;
      if(j) glass(u-1.64,u+1.64,z-.10,.36,9.47,true,'#8c633d');
      glass(u-1.58,u+1.58,z-.11,9.62,14.93,false,'#74695b');
    }
    block(x-width-.4,x+width+.4,z-.45,z+12.4,25.37,25.94,stone);
    block(x-width-.94,x+width+.94,z-.81,z+12.8,26.23,26.69,trim);
    panel(x-width,x+width,z-.17,26.65,27.72,ivory);
    panel(x-11.04,x+11.04,z-.19,26.71,27.54,back);
    if (!light) for (let j=-26;j<=26;j++) panel(x+j*.42-.11,x+j*.42+.11,z-.21,26.72,27.59,ivory);
    panel(x-11.35,x+11.35,z-.26,27.52,27.8,trim);
    if (!light) {
      // Medallions and the deep cornice shadow above the portal.
      const roundel=(u,y,r)=>{
        const p=(i,s,d)=>[u+r*s*Math.cos(i*pi/4),z-d,y+1.21*r*s*Math.sin(i*pi/4)];
        for(let j=0;j<8;j++) {
          face(stone,p(j,1,.06),p(j+1,1,.06),p(j+1,.69,.28),p(j,.69,.28));
          face(trim,p(j,.69,.28),p(j+1,.69,.28),[u,z-.095,y]);
        }
      };
      for(const s of signs) {
        roundel(x+s*19.1,22.22,1.27);
        if (!north) for(const d of [4.4,8.3,12.2]) roundel(x+s*d,22.84,.69);
      }
      panel(x-width,x+width,z-.51,25.19,25.43,line);
      panel(x-width,x+width,z-.24,24.05,24.23,stone);
      for(let j=-13;j<=13;j++) {
        const u=x+j*1.51;
        face(stone,[u-.7,z-.14,24.73],[u,z-.18,24.29],[u+.7,z-.14,24.73]);
        face(trim,[u-.64,z-.18,24.81],[u,z-.2,24.51],[u+.64,z-.18,24.81]);
      }
    }
    for (const sign of signs) belfry(x+sign*15.7,center,north);
    for (let i=-2;i<=2;i++) {
      const u=x+4.12*i;
      block(u-.66,u+.66,z-.37,z+.81,26.6,28.1,stone);
      statue(u,z+.12,28.06,3.57);
    }
    for (let i=0;i<3;i++) block(x-13.72+i*.18,x+13.72-i*.18,.12+i*.32,z-.13,i*.17,(i+1)*.17,stone,ivory);

    if (north) {
      const arc=(a,k)=>[x+11.35*Math.sin(a)*k,z-.22-5.42*Math.cos(a)*k];
      const n=light?12:24;
      const pts=k=>Array.from({length:n+1},(_,i)=>xy(...arc((i/n-.5)*pi,k)));
      for(let j=0;j<6;j++) column(...arc((j/5-.5)*pi,.92),.46,14.86,.77,true);
      shell(pts(1.02),14.78,15.26,trim);
      shell(pts(1),15.24,16.65,ivory);
      shell(pts(1.065),16.62,17,trim);
      shell(pts(.97),16.96,17.79,stone);
      shell(pts(1),17.72,18.02,trim);
      lettering("WORLD'S COLUMBIAN EXPOSITION",18.1,.82,15.56,
        (u,y)=>[...arc(Math.asin(u/11.35),1.014),y]);
      if (!light) {
        // Shallow ventilators peep above the parapet behind the names.
        for(const s of signs) for(const offset of [27.6,41.7]) {
          const u=x+s*offset;
          block(u-2.47,u+2.47,6,11.7,18.3,20.69,metal);
          panel(u-2.35,u+2.35,5.91,19.53,20.62,rib);
          for(let j=0;j<4;j++) panel(u-2.4,u+2.4,5.84,19.69+j*.26,19.75+j*.26,zinc);
          for (const t of signs) panel(u+t*.78-.09,u+t*.78+.09,5.8,19.53,20.65,stone);
          const rim=(w,f,b)=>[xy(u-w,f),xy(u+w,f),xy(u+w,b),xy(u-w,b)];
          const eaves=rim(2.6,5.81,11.8), cap=rim(1.26,6.56,11.06);
          for(let k=0;k<4;k++) {
            const m=(k+1)%4;
            strip(eaves[k],eaves[m],datum+20.69,datum+21.29,zinc,cap[m],cap[k]);
          }
          slab(cap,datum+21.29,zinc);
        }
        // Openwork on the curved balcony in Goodyear 2226.
        const p=(j,k,h)=>[...arc((j/42-.5)*pi,k),h];
        for (let j=0;j<42;j++) {
          face(line,p(j,1.008,15.33),p(j+1,1.008,15.33),p(j+1,1.008,15.41),p(j,1.008,15.41));
          face(stone,p(j,1.008,16.49),p(j+1,1.008,16.49),p(j+1,1.008,16.6),p(j,1.008,16.6));
          face(back,p(j,.982,17.1),p(j+1,.982,17.1),p(j+1,.982,17.73),p(j,.982,17.73));
          face(trim,p(j+.31,.998,17.05),p(j+.69,.998,17.05),p(j+.69,.998,17.79),p(j+.31,.998,17.79));
        }
      }
      let prev=pts(.85), level=18;
      for (let j=1;j<=5;j++){
        const t=j*pi/10;
        const high=18+3.25*Math.sin(t), next=pts(.85*Math.cos(t));
        if (j===5) peak(prev,datum+level,xy(x,z-.22),datum+high,zinc);
        else for (let i=0;i<n;i++) strip(prev[i],prev[i+1],datum+level,datum+high,
          i%2?ivory:stone,next[i+1],next[i]);
        prev=next;level=high;
      }
      for (let i=-2;i<=2;i++) statue(...arc(i*.62,.96),18.02,3.03);
    } else {
      for (let j=0;j<6;j++) column(x+(j-2.5)*4.55,1.89,.44,16.83,.78,true);
      block(x-13.03,x+13.03,.72,z,16.8,19.71,ivory);
      block(x-13.52,x+13.52,.37,z,19.55,20.02,trim);
      lettering('PALACE OF MECHANIC ARTS',20.19,.99,17.82,(u,y)=>[x+u,.68,y]);
      // The dated return is visible from the north, plate 22.
      lettering('MDCCCXCIII',5.77,.86,17.84,(u,y)=>[x+13.09,(z+.72)/2+u,y]);
      face(stone,[x-13.34,.62,19.87],[x+13.34,.62,19.87],[x,.62,25.10]);
      face(back,[x-11.4,.57,20.35],[x+11.4,.57,20.35],[x,.57,24.52]);
      for (const sign of signs) {
        const left=sign<0?x-13.34:x, right=sign<0?x:x+13.34;
        const lo=sign<0?20.02:25.1, hi=sign<0?25.1:20.02;
        face(metal,[left,.37,lo],[right,.37,hi],[right,z,hi],[left,z,lo]);
        face(trim,[left,.37,lo-.41],[right,.37,hi-.41],[right,.37,hi],[left,.37,lo]);
      }
      if (!light) for(let j=-6;j<=6;j++) statue(x+j*1.56,.50,20.02,4-.53*Math.abs(j),false,.38);
    }
  }

  // A low dome, arcaded drum and a little lantern at each end of the
  // public galleries. See the close view beside Administration, plate 25.
  function corner(x,z) {
    const n=light?12:20;
    block(x-9.55,x+9.55,z-9.55,z+9.55,18.47,19.83,ivory,stone);
    block(x-9.8,x+9.8,z-9.8,z+9.8,19.7,20.04,trim);
    // Arched windows around the drum with a finial over each pier.
    profile(x,z,n,[[20.02,8.85],[20.44,8.7,stone],[22.99,8.70,dark],[23.47,8.81,trim]],stone);
    for(let i=0;i<n;i++) {
      const a=(2*i+1)*pi/n;
      const u=x+8.73*Math.cos(a),v=z+8.73*Math.sin(a);
      profile(u,v,4,[[20.4,.49],[23.45,.49,ivory],[24.98,.051,stone]]);
      if (!light) {
        const t=a+pi/n;
        const p=(dx,h)=>[x+8.64*Math.cos(t)-dx*Math.sin(t),z+8.64*Math.sin(t)+dx*Math.cos(t),h];
        const at=j=>p(.88*Math.cos(j*pi/4),21.89+.88*Math.sin(j*pi/4));
        for (let j=0;j<4;j++) {
          face(ivory,at(j+1),at(j),p(.88*Math.cos(j*pi/4),23),p(.88*Math.cos((j+1)*pi/4),23));
        }
        for(const s of signs) {
          const dx=s*1.16;
          face(ivory,p(dx-.28,20.44),p(dx+.28,20.44),p(dx+.28,23),p(dx-.28,23));
        }
      }
    }
    let prev=ring(x,z,8.54,n),lo=23.44;
    const steps=light?4:7;
    for (let i=1;i<=steps;i++) {
      const t=i*1.38/steps;
      const curr=ring(x,z,8.54*Math.cos(t),n), hi=23.44+6.09*Math.sin(t);
      for (let j=0;j<n;j++) {
        const k=(j+1)%n;
        strip(prev[j],prev[k],datum+lo,datum+hi,ivory,curr[k],curr[j]);
      }
      prev=curr; lo=hi;
    }
    profile(x,z,8,[[lo-.03,1.8],[29.91,1.9,stone],[30.09,1.45,trim],[32.32,1.45,dark],
      [32.57,1.65,trim],[33.68,.92,roof],[34.04,.28,stone],[35.4,.08,ochre]]);
    for(let i=0;i<8;i++) {
      const a=pi*i/4;
      profile(x+1.45*Math.cos(a),z+1.45*Math.sin(a),4,[[30,.18],[32.45,.18,trim]]);
    }
    for (const u of signs) for (const v of signs) {
      const a=x+u*7.72,b=z+v*7.72;
      if (light) profile(a,b,4,[[20.01,1.7],[20.54,1.57,stone],[23.16,1.39,back],
        [23.56,1.84,trim],[25.68,.13,stone]]);
      else {
        // Four open rooftop kiosks on the square podium around the dome.
        profile(a,b,6,[[20.01,1.79],[20.67,1.79,ivory],[20.82,1.9,trim]],stone);
        for (let j=0;j<6;j++) {
          const t=pi*j/3;
          profile(a+1.39*Math.cos(t),b+1.39*Math.sin(t),4,[[20.79,.31],[23.28,.28,ivory]]);
        }
        profile(a,b,6,[[23.2,1.69],[23.53,1.89,trim],[23.91,1.51,stone],
          [24.71,.77,ivory],[25.09,.89,trim],[25.82,.18,stone]]);
      }
    }
  }

  // The three arched train-house roofs run east–west. The end screens
  // stand behind the court galleries, with a raised roof monitor above.
  function vault(x,w) {
    const start=12.5,end=W-5;
    const n=light?10:18;
    block(x-w,x+w,start,end,18.28,18.67,metal);
    function arch(i,z,r=1) {
      const t=pi*i/n;
      return [x+w*r*Math.cos(t),z,18.67+9.43*r*Math.sin(t)];
    }
    for(let i=0;i<n;i++) {
      const p=arch(i,start), q=arch(i+1,start);
      face(i%2?roof:metal,p,arch(i,end),arch(i+1,end),q);
      face('#aab4ae',[x,start,18.67],p,q);
      face(metal,[x,end,18.67],arch(i+1,end),arch(i,end));
      face(stone,arch(i,start-.095,.87),arch(i,start-.095,1.01),
        arch(i+1,start-.095,1.01),arch(i+1,start-.095,.87));
    }
    if (!light) for(let i=0;i<n;i++) {
      for(const r of [.865,1]) face(metal,arch(i,start-.13,r),arch(i,start-.13,r+.018),
        arch(i+1,start-.13,r+.018),arch(i+1,start-.13,r));
      const [u,z,h]=arch(i+.5,start-.15,.936);
      panel(u-.14,u+.14,z,h-.16,h+.16,rib);
    }
    const sections=light?14:22;
    for (let j=1;j<sections;j++) {
      const u=2*j/sections-1, high=18.67+9.43*Math.sqrt(1-u*u);
      const bar=j%3?.061:.164;
      panel(x+w*u-bar,x+w*u+bar,start-.06,18.67,high,rib);
    }
    for (const t of [.19,.44,.69,.91]) {
      const r=w*Math.sqrt(1-t*t), h=18.67+t*9.43;
      panel(x-r,x+r,start-.055,h-.07,h+.07,rib);
    }
    // Goodyear 2226 resolves the louvres under a short apron, a second
    // eave, then the pitched sheets. The skirt intersects the curved
    // vault, leaving its ends exposed on both sides of the crossing.
    const half=w*.939, eave=half-2.06, ridge=30.97;
    for (const [a,b] of [[23,W/2-32],[W/2+32,W-23]]) {
      for(const s of signs) {
        const front=s===1?a:b, rear=s===1?b:a;
        function course(u,h,v,k,color) {
          face(color,[x+s*u,front,h],[x+s*u,rear,h],[x+s*v,rear,k],[x+s*v,front,k]);
        }
        const bays=light?12:24;
        course(half,21.26,half,23.86,rib);
        course(half+.08,21.94,half+.08,22.19,zinc);
        course(half+.08,23.62,half+.08,23.89,zinc);
        if (!light) for(let j=1;j<=4;j++) {
          const h=22+j*.34;
          course(half+.06,h,half+.1,h+.083,sash);
        }
        for (let j=0;j<=bays;j++) {
          const z=a+.10+j*(b-a-.2)/bays, u=x+s*(half+.14);
          strip(xy(u,z-s*.10),xy(u,z+s*.10),datum+22.12,datum+23.71,zinc);
        }
        course(half+.31,23.85,eave,24.96,metal);
        course(eave,24.96,eave,25.72,zinc);
        course(eave+.2,25.65,0,ridge,'#929580');
        course(.17,ridge-.08,.17,ridge+.21,rib);
        for(let j=0;j<=12;j++) {
          const z=a+j*(b-a)/12,u=x+s*(eave+.24);
          face(rib,[u,z,25.71],[u,z+s*.19,25.71],[x,z+s*.19,ridge+.09],[x,z,ridge+.09]);
        }
        if (!light) for (let j=0;j<36;j++) {
          const z=a+j*(b-a)/36;
          face(metal,[x,z,ridge+.17],[x,z+s*.82,ridge+.17],[x,z+s*.41,ridge+.79]);
        }
      }
      for(const f of [a,b]) {
        const s=f===a?1:-1, r=s*half, u=s*eave;
        panel(x-r,x+r,f,21.26,23.85,stone);
        face(zinc,[x-r,f,23.85],[x+r,f,23.85],[x+u,f,24.96],[x-u,f,24.96]);
        panel(x-u,x+u,f,24.96,25.72,trim);
        face(ivory,[x-u,f,25.72],[x+u,f,25.72],[x,f,ridge]);
      }
    }
    // The crossing below each louvred lantern has a wide, canted
    // shoulder and projecting cornice (Official Views, plate 22).
    const nSides=light?8:20;
    profile(x,W/2,8,[[18.2,22.39],[28.91,22.39,ivory],[29.45,23.11,trim],
      [30.61,22.56,stone],[30.94,22.96,trim],[31.48,22.96,rib]],metal);
    profile(x,W/2,nSides,[[31.4,21.08],[35.49,8.55,zinc],[36.04,8.55,stone],
      [37.65,8.55,rib],[37.97,8.97,zinc],[40.86,.38,metal]]);
    for (let j=0;j<nSides;j++) {
      const a=(2*j+1)*pi/nSides;
      const p=(r,t,h)=>[x+r*Math.cos(t),W/2+r*Math.sin(t),h];
      face(stone,p(8.6,a-.019,35.93),p(8.6,a+.019,35.93),
        p(8.6,a+.019,37.81),p(8.6,a-.019,37.81));
      if (!light) face(metal,p(21.10,a-.007,31.46),p(21.10,a+.007,31.46),
        p(8.62,a+.007,35.53),p(8.62,a-.007,35.53));
    }
    statue(x,W/2,40.81,1.87,true);
  }

  // Return the core walls only as far as the two porticoes. The central
  // viewing aisles extend behind these walls into the otherwise solid hall.
  const inset=7.65;
  panel(inset,W/2-20,inset,base,16.39,ivory);
  panel(W/2+20,W-5.22,inset,base,16.39,ivory);
  strip(xy(inset,D-5.22),xy(inset,D/2+20),bottom,datum+16.39,ivory);
  strip(xy(inset,D/2-20),xy(inset,inset),bottom,datum+16.39,ivory);
  panel(W-5.22,inset,D-5.22,base,16.39,ivory);
  strip(xy(W-5.22,inset),xy(W-5.22,D-5.22),bottom,datum+16.39,ivory);
  block(5.22,W-5.22,5.22,D-5.22,16.37,18.35,ivory,metal);
  for (side of [1,2]) {
    const width=side===1?D:W, l=side===1?20:0, r=side===1?width:width-20;
    const n=Math.round((r-l)/5.45), step=(r-l)/n;
    block(l,r,.67,5.32,base,18.57,stone,metal);
    block(l,r,.48,5.32,17.84,18.26,ivory);
    for (let i=0;i<n;i++) {
      const x=l+(i+.5)*step;
      glass(x-1.73,x+1.73,.58,i%9===4?.2:1.42,6,i%9===4);
      glass(x-1.74,x+1.74,.57,7.04,16.96);
      if(!light) panel(l+i*step,l+i*step+.33,.54,.32,17.89,ivory);
    }
  }
  for (side of [0,3]) {
    const width=side===0?W:D, count=side===0?22:8;
    arcade(1.3,18.7,3,1.16,true);
    arcade(width-18.7,width-1.3,3,1.16,true);
    arcade(19.78,width/2-20.27,count,2.25);
    arcade(width/2+20.27,width-19.78,count,2.25);
    for (const x of [19.5,width-19.5]) block(x-.81,x+.81,1.28,5.37,base,18.55,ivory);
    portico(width/2,side===0);
  }
  side=0;
  for(const [x,z] of [[10,10],[W-10,10],[10,D-10]]) {
    corner(x,z);
    // End the square piers at the arcade roof so the outer shafts of
    // the six-column gallery remain visible from the court.
    for(const u of signs) for(const v of signs)
      block(x+u*8.61-.80,x+u*8.61+.80,z+v*8.61-.8,z+v*8.61+.8,base,6.22,ivory);
  }
  // Return the arcade onto the short side of each end pavilion.
  side=1;arcade(1.3,18.7,3,1.16,true);
  side=2;arcade(W-18.7,W-1.3,3,1.16,true);
  side=3;
  for(const center of [D/2-42.9,D/2,D/2+42.9]) vault(center,20.71);
}
